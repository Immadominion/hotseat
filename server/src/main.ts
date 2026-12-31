import { randomBytes, randomUUID } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { isIPv6 } from "node:net";
import { extname, join, normalize } from "node:path";
import type { Duplex } from "node:stream";
import { promisify } from "node:util";
import zlib, { brotliCompress } from "node:zlib";
import { WebSocketServer, type WebSocket } from "ws";
import { Assistants } from "./assistant.ts";
import { Places, virtax, type Moment } from "./cloud.ts";
import { config } from "./config.ts";
import { Dens, isGuest, type Den } from "./den.ts";
import { cover, DISK, game, WALL } from "./games.ts";
import { PAY, ROOM, VIEW, VISIT } from "./names.ts";
import { Bag, FILE_MAX, type OwnRow } from "./own.ts";
import { Room, type Page } from "./room.ts";
import { Screen } from "./screen.ts";
import { Store, type Account } from "./store.ts";
import { Pay } from "./pay.ts";
import { Down, No, Twitch } from "./twitch.ts";
import { FULL } from "./wire.ts";

const log = (line: string) => console.log(`${new Date().toISOString().slice(0, 19)}Z ${line}`);
// One answer nobody waited for must not end everybody's stream.
process.on("unhandledRejection", (e) => log(`nobody was listening: ${e instanceof Error ? e.stack : String(e)}`));
const cloud = await virtax({ cpus: config.cpus, memory: config.memoryMiB * 1024 * 1024, disk: config.disk, spare: config.spareGiB * 1024 ** 3 });

/** A computer as it is a moment after it has opened, from one of our disks. Made once, then copied for ever. */
async function make(disk: string): Promise<Moment> {
  const tag = `fresh-${disk}`;
  const kept = await cloud.findMoment(tag);
  if (kept) return kept;
  log(`${disk}: making the one that all others are copied from`);
  const box = await cloud.start(await cloud.disk(`${config.golden}-${disk}`), "making");
  const s = new Screen(box.ip, { name: disk, hint: "", keys: false }, box.port);
  let whole = 0;
  s.on("picture", (p) => p.key && p.layer === FULL && (whole = p.data.length));
  await new Promise<void>((ok) => s.once("up", () => ok()));
  await new Promise((ok) => setTimeout(ok, 6_000)); // until the program has drawn itself and gone quiet
  s.refresh(FULL);
  await new Promise((ok) => setTimeout(ok, 500));
  s.close();
  // A black screen packs into a few hundred bytes. Never copy one for ever.
  if (whole < 1_000) {
    await cloud.drop(box);
    throw new Error(`${disk} drew nothing (${whole} bytes)`);
  }
  log(`${disk} is up, ${whole} bytes a whole picture`);
  const m = await cloud.freeze(box);
  await cloud.keepMoment(m, tag);
  await cloud.drop(box);
  return m;
}
let dens: Dens;
const moments = new Map<string, Promise<Moment>>();
/** Disks there is a computer from. What needs another is not on the wall. */
const ready = new Set<string>();
function fresh(disk: string): Promise<Moment> {
  let m = moments.get(disk);
  if (!m) moments.set(disk, (m = make(disk)));
  m.then(() => ready.add(disk), () => moments.delete(disk));
  return m;
}
const first = game(config.program)!;

const copies = new Places(config.copies);
// The house computer outlives a restart, but not a new disk: what we mend in there has to reach the one everybody sees.
if (!(await cloud.findMoment(`fresh-${first.disk ?? DISK}`))) {
  const old = await cloud.find("house");
  if (old) await cloud.drop(old);
}
const house = new Room({
  tag: "house",
  cloud,
  fresh: await fresh(first.disk ?? DISK),
  program: first,
  rules: { turnMs: config.turnMs },
  tryMs: config.houseTryMs,
  most: config.houseCopies,
  places: copies,
  yields: () => (dens as Dens | undefined)?.live ?? false,
  log,
});
await house.open();

const store = new Store(config.data);
const bag = new Bag(store, config.data);
const twitch = config.twitch && new Twitch({ ...config.twitch, address: config.address, hook: store.hook, test: !config.onAir, bits: config.bits }, store);
const pay = config.pay && new Pay(config.pay.net, config.pay.to);
dens = new Dens({ cloud, store, twitch, pay, copies, rooms: new Places(config.rooms), streams: new Places(config.streams), fresh, bag, log });
await dens.resume();
void dens.tidy(config.guestDays).catch((e: Error) => log(e.message));
const swept = await cloud.clear([...house.computers, ...(await dens.kept()), ...(await Promise.all(moments.values())).map((m) => m.point)]);
if (swept) log(`cleared ${swept} computers left over from before`);
for (const g of new Set(WALL.map((g) => game(g.id)!.disk ?? DISK))) void fresh(g).catch((e: Error) => log(e.message));

// ---- pages ----

const WEB = join(import.meta.dirname, "../../web/dist");
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".avif": "image/avif",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".bin": "application/octet-stream",
  ".mp4": "video/mp4",
};
/** Worth making smaller on the way. Pictures and type already are. */
const SQUEEZE = new Set([".html", ".js", ".css", ".svg", ".txt", ".bin"]);
const squeeze = promisify(brotliCompress);
/** Files under /a/ never change, so each is squeezed once, as hard as it goes. */
const squeezed = new Map<string, Promise<Buffer>>();
const SAFE = {
  "content-security-policy": "default-src 'self'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; object-src 'none'; form-action 'self'",
  "permissions-policy": "camera=(self), microphone=(self), geolocation=(), display-capture=(), usb=(), payment=()",
  "x-content-type-options": "nosniff",
  "referrer-policy": "same-origin",
  "strict-transport-security": "max-age=31536000",
};

const server = createServer((req, res) => void answer(req, res).catch((e) => (res.headersSent ? res.end() : res.writeHead(e instanceof URIError ? 400 : 500).end())));
// Longer than any browser or proxy in front keeps one, so nobody ever asks on a line we have just hung up.
server.keepAliveTimeout = 330_000;

/** Pages with nothing live on them. */
const PLAIN: Record<string, string> = { "/making": "../../games/MAKING.md", "/llms.txt": "../../web/llms.txt" };
const PAPER: Record<string, string> = { "/terms": "terms.html", "/docs": "docs.html", "/credits": "credits.html" };
/** An assistant's address may carry its key, for the many that take an address and nothing else. */
const HELP = /^\/mcp(?:\/([a-z0-9]{1,30}\.[\w-]{32}))?$/;
const helpers = new Assistants({
  house,
  den: async (key) => {
    const who = store.byKey(key);
    return who && dens.of(who);
  },
  room: async (login) => {
    const who = store.byLogin(login);
    return who && dens.of(who);
  },
  ours: (req) => near(req),
  log,
});
const plainly = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Who made what is on the wall. It comes from the games themselves, so nobody is left out when one is added. */
const CREDITS = WALL.map((g) => `  <tr><td>${g.link ? `<a href="${plainly(g.link)}">${plainly(g.name)}</a>` : plainly(g.name)}</td><td>${plainly(g.by)}</td><td>${plainly(g.licence)}</td></tr>`).join("\n");
/** And what each is, for whoever is choosing. */
const SHELF = WALL.map((g) => `  <tr><td>${plainly(g.name)}</td><td>${plainly(g.line)}</td><td>${(g.players ?? 1) > 1 ? `${g.players} at once` : "One at a time"}</td></tr>`).join("\n");
const RAW: Record<string, string> = { credits: CREDITS, shelf: SHELF };
/** What a page is told before it runs, and what a link to it says wherever somebody pastes it: a room's shows its own challenge.
 *  All in one go, so nothing a streamer wrote is ever read as one of our own marks. */
function fill(page: string, room: string | undefined): string {
  const owner = room && store.byLogin(room);
  const goal = owner && store.room(owner.id)?.goal;
  const says: Record<string, string> = {
    name: config.name, twitch: twitch ? "yes" : "", room: room ? "yes" : "", address: config.address, pay: config.pay ? "yes" : "", contact: config.contact,
    title: owner ? goal || `Come and play with ${owner.name}` : "Let your viewers control your stream",
    line: owner ? `${goal ? `You are invited to ${owner.name}’s stream. ` : ""}Open it on your phone or laptop and play. No account needed.` : "They play with you, answer your quiz, draw on your screen or take on your sponsor’s challenge, live from their own phone. No app, no sign-up.",
  };
  return page.replace(/\{\{(\w+)\}\}/g, (mark, k: string) => RAW[k] ?? (k in says ? plainly(says[k]!) : mark));
}

async function answer(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(`http://x${req.url?.startsWith("/") ? req.url : "/"}`);
  const path = decodeURIComponent(url.pathname);
  if (path === "/health") return void res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ up: house.state().up }));
  if (path.startsWith("/twitch/")) return door(req, res, url);
  if (path === "/start") return start(req, res, url.searchParams.get("play") ?? "");
  const pays = PAY.exec(path);
  if (pays) return till(req, res, pays[1]!);
  const visits = VISIT.exec(path);
  if (visits) return helpers.answer(req, res, undefined, whence(req), visits[1]!);
  if (path === "/games" || path.startsWith("/games/")) return games(req, res, url, path);
  const help = HELP.exec(path);
  if (help) return helpers.answer(req, res, help[1] ?? /^Bearer (\S+)$/i.exec(req.headers.authorization ?? "")?.[1], whence(req));
  if (req.method !== "GET" && req.method !== "HEAD") return void res.writeHead(405).end();
  const plain = PLAIN[path];
  if (plain) {
    // For whoever writes a game or comes to play, which is mostly somebody's AI. Plain, so that both can read it.
    const body = (await readFile(new URL(plain, import.meta.url), "utf8")).replaceAll("{{address}}", config.address);
    return void res.writeHead(200, { ...SAFE, "content-type": "text/plain; charset=utf-8", "cache-control": "no-cache" }).end(req.method === "HEAD" ? undefined : body);
  }
  let file = normalize(join(WEB, path === "/" ? "index.html" : path));
  let status = 200;
  const paper = PAPER[path];
  if (paper) file = join(WEB, paper);
  const view = paper ? null : VIEW.exec(path);
  const room = paper ? undefined : (ROOM.exec(path) ?? view)?.[1];
  if (view) {
    // Whoever has not got it from the streamer sees the room like everybody else.
    const whose = store.byLogin(view[1]!);
    if (whose && !store.peeks(whose.id, view[2])) return void res.writeHead(303, { ...SAFE, location: `/${whose.login}`, "cache-control": "no-store" }).end();
  }
  if (room) {
    file = join(WEB, "index.html");
    if (!store.byLogin(room)) status = 404; // the page says so in its own words
  }
  if (!file.startsWith(WEB) || !(await stat(file).catch(() => undefined))?.isFile()) return void res.writeHead(404, SAFE).end("Not here.");
  let body: Buffer = await readFile(file);
  if (file.endsWith(".html")) body = Buffer.from(fill(body.toString(), room));
  const small = SQUEEZE.has(extname(file)) && /\bbr\b/.test(String(req.headers["accept-encoding"] ?? ""));
  if (small) {
    const hard = (q: number) => squeeze(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: q, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: body.length } });
    if (!path.startsWith("/a/")) body = await hard(5);
    else {
      if (!squeezed.has(file)) squeezed.set(file, hard(11));
      body = await squeezed.get(file)!;
    }
  }
  res.writeHead(status, {
    ...SAFE,
    ...(SQUEEZE.has(extname(file)) ? { vary: "accept-encoding" } : {}),
    ...(small ? { "content-encoding": "br" } : {}),
    "content-type": TYPES[extname(file)] ?? "application/octet-stream",
    "cache-control": path.startsWith("/a/") ? "public, max-age=31536000, immutable" : "no-cache",
  });
  res.end(req.method === "HEAD" ? undefined : body);
}

// ---- a room of one's own ----

/** As long as a browser keeps anything. Whoever stays away for four weeks is signed out all the same. */
const YEARS = 400 * 24 * 3600;
/** New rooms in a day from one address. A browser keeps the one it has, so nobody needs many. */
const ROOMS = 10;
const began = new Map<string, number>();
setInterval(() => began.clear(), 24 * 3600_000);
/** One press, and there is a room: their own if they have one, and else a new one. Nothing to fill in, and nothing we know about them. */
async function start(req: IncomingMessage, res: ServerResponse, play = ""): Promise<void> {
  // A page without a script of its own sends a form, and wants to end up in the room.
  const form = /\btext\/html\b/.test(String(req.headers.accept ?? ""));
  const say = (status: number, body: { at?: string; why?: string }, more: Record<string, string> = {}) =>
    form
      ? void res.writeHead(body.at ? 303 : status, { ...SAFE, ...(body.at ? { location: `/${body.at}` } : {}), "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", ...more }).end(body.why)
      : void res.writeHead(status, { ...SAFE, "content-type": "application/json", "cache-control": "no-store", ...more }).end(JSON.stringify(body));
  if (req.method !== "POST") return void res.writeHead(303, { location: "/" }).end();
  if (!near(req)) return void res.writeHead(403).end();
  const who = store.who(crumb(req, "hs"));
  if (who) return dens.begin(who), await dens.play(who, play), say(200, { at: who.login });
  const from = known(whence(req));
  if (from && (began.get(from) ?? 0) >= ROOMS) return say(429, { why: "That is a lot of new rooms for one day. Try again tomorrow." });
  // Counted before it is made, or a hundred at once would all be the first.
  if (from) began.set(from, (began.get(from) ?? 0) + 1);
  try {
    const guest = await dens.guest(play);
    return say(200, { at: guest.login }, { "set-cookie": cookie("hs", store.session(guest.id), "/", YEARS) });
  } catch (e) {
    if (from) began.set(from, Math.max(0, (began.get(from) ?? 0) - 1));
    log(`start: ${(e as Error).message}`);
    return say(503, { why: e instanceof No ? e.message : "That did not work. Try again in a moment." });
  }
}

// ---- paying ----

/** A turn, bought the x402 way. Asked without a payment it answers with the bill; asked again with the bill signed, there is a turn.
 *  Whoever has the room open on a page says which one, and the turn is theirs there. Anybody else gets a link that has the turn in it. */
async function till(req: IncomingMessage, res: ServerResponse, login: string): Promise<void> {
  const code = (x: object) => Buffer.from(JSON.stringify(x)).toString("base64");
  const say = (status: number, body: object, more: Record<string, string> = {}) =>
    void res.writeHead(status, { ...SAFE, "content-type": "application/json", "cache-control": "no-store", ...(status === 402 ? { "payment-required": code(body) } : {}), ...more }).end(JSON.stringify(body));
  if (req.method !== "POST" && req.method !== "GET") return void res.writeHead(405, SAFE).end();
  // A program sends no origin. A page has to be one of ours.
  if (req.headers.origin !== undefined && !near(req)) return say(403, { error: "Not from this page." });
  const owner = store.byLogin(login);
  if (!owner) return say(404, { error: "There is no such room." });
  const den = await dens.of(owner);
  const bill = den.bill();
  if (!bill) return say(200, { free: true, play: `${config.address}/${owner.login}` });
  const signed = req.headers["payment-signature"];
  if (typeof signed !== "string") return say(402, bill);
  const from = whence(req);
  tries.set(from, (tries.get(from) ?? 0) + 1);
  if (tries.get(from)! > 30) return say(429, { error: "Slow down a little." });
  const who = store.who(crumb(req, "hs"));
  const page = String(req.headers["x-hotseat"] ?? "");
  const own = who ? `tw:${who.id}` : /^[0-9a-f-]{36}$/.test(page) ? page : undefined;
  // An AI agent pays for somebody else. They get a word for it that works once, never a name to go by.
  const word = randomBytes(24).toString("base64url");
  const person = own ?? Store.gift(word);
  try {
    const { tx, payer } = await den.paid(person, who?.name ?? "A player", signed);
    return say(200, { paid: true, transaction: tx, ...(own ? {} : { play: `${config.address}/${owner.login}#turn=${word}` }) }, { "payment-response": code({ success: true, transaction: tx, network: bill.accepts[0]!.network, payer }) });
  } catch (e) {
    if (!(e instanceof No)) log(`pay: ${(e as Error).message}`);
    const why = e instanceof No ? e.message : "That did not work. Try again in a moment.";
    return e instanceof No && e.status === 402 ? say(402, den.bill(why) ?? { error: why }) : say(e instanceof No ? e.status : 500, { error: why });
  }
}

// ---- games ----

/** What a page is told about a game somebody brought. */
const shown = (g: OwnRow) => ({ id: g.id, name: g.name, line: g.hint, kind: "Yours", core: g.core, with: g.with, players: g.players, size: g.size, shared: g.shared, pictured: !!bag.picture(g.id) });
/** The wall, what is on it, and what people bring to it themselves. */
async function games(req: IncomingMessage, res: ServerResponse, url: URL, path: string): Promise<void> {
  const say = (status: number, body: object, more: Record<string, string> = {}) => void res.writeHead(status, { ...SAFE, "content-type": "application/json", "cache-control": "no-store", ...more }).end(JSON.stringify(body));
  const [, , id = "", what = ""] = path.split("/");
  const who = store.who(crumb(req, "hs"));
  if (req.method === "GET" || req.method === "HEAD") {
    if (!id) {
      const wall = WALL.filter((g) => ready.has(game(g.id)!.disk ?? DISK));
      const other = url.searchParams.get("play");
      const brought = other ? store.game(other) : undefined;
      return say(200, { wall, mine: who ? bag.of(who.id).map(shown) : [], ...(brought?.shared ? { play: { ...shown(brought), by: store.account(brought.owner)?.name ?? "" } } : {}) });
    }
    const theirs = what === "cover.jpg" ? store.game(id) : undefined;
    const file = theirs ? (theirs.shared || theirs.owner === who?.id ? bag.picture(id) : undefined) : cover(id, what);
    const is = file ? await stat(file).catch(() => undefined) : undefined;
    if (!file || !is?.isFile()) return void res.writeHead(404, SAFE).end("Not here.");
    // A film is asked for in pieces.
    const all = await readFile(file);
    // A picture of somebody's own game is for them, and for whoever they share it with. Nothing on the way may keep it.
    const head = { ...SAFE, "content-type": TYPES[extname(file)]!, "cache-control": theirs ? "private, no-cache" : "public, max-age=3600", ...(theirs ? { vary: "cookie" } : {}), "accept-ranges": "bytes" };
    const [, a = "", b = ""] = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "") ?? [];
    if (!a && !b) return void res.writeHead(200, { ...head, "content-length": all.length }).end(req.method === "HEAD" ? undefined : all);
    const from = a ? Number(a) : Math.max(0, all.length - Number(b));
    const to = Math.min(all.length - 1, a && b ? Number(b) : all.length - 1);
    if (from > to) return void res.writeHead(416, { ...head, "content-range": `bytes */${all.length}` }).end();
    return void res.writeHead(206, { ...head, "content-range": `bytes ${from}-${to}/${all.length}`, "content-length": to - from + 1 }).end(req.method === "HEAD" ? undefined : all.subarray(from, to + 1));
  }
  if (!near(req) || !who) return say(403, { why: "Start your room first." });
  try {
    if (req.method === "POST" && !id) {
      const name = decodeURIComponent(String(req.headers["x-name"] ?? "")).slice(0, 200);
      const parts: Buffer[] = [];
      let size = 0;
      for await (const b of req as AsyncIterable<Buffer>) {
        if ((size += b.length) > FILE_MAX) throw new No(413, "That file is too big. 40 MB is the most.");
        parts.push(b);
      }
      await cloud.roomy();
      const called = decodeURIComponent(String(req.headers["x-called"] ?? "")).slice(0, 200);
      return say(200, { game: shown(bag.add(who.id, name, Buffer.concat(parts), called ? { name: called } : {})) });
    }
    if (req.method === "DELETE") return say(bag.remove(who.id, id) ? 200 : 404, {});
    if (req.method === "PATCH") {
      const players = Number(url.searchParams.get("players"));
      const shared = url.searchParams.get("shared");
      const g = bag.change(who.id, id, { ...(players >= 1 && players <= 8 ? { players: Math.floor(players) } : {}), ...(shared ? { shared: shared === "yes" } : {}) });
      return g ? say(200, { game: shown(g) }) : say(404, {});
    }
  } catch (e) {
    if (!(e instanceof No)) log(`games: ${(e as Error).message}`);
    // What is still coming is not read, so the line cannot be used again.
    return say(e instanceof No ? e.status : e instanceof Error && e.name === "Full" ? 503 : 500, { why: e instanceof No || (e as Error).name === "Full" ? (e as Error).message : "That did not work. Try again in a moment." }, { connection: "close" });
  }
  res.writeHead(405, SAFE).end();
}

// ---- Twitch ----

const SECURE = config.address.startsWith("https:") ? "; Secure" : "";
const cookie = (name: string, value: string, path: string, secs: number) => `${name}=${value}; Path=${path}; Max-Age=${secs}; HttpOnly; SameSite=Lax${SECURE}`;
function crumb(req: IncomingMessage, name: string): string | undefined {
  for (const c of String(req.headers.cookie ?? "").split(";")) {
    const i = c.indexOf("=");
    if (c.slice(0, i).trim() === name) return c.slice(i + 1).trim();
  }
  return undefined;
}
const tries = new Map<string, number>();
setInterval(() => tries.clear(), 60_000);

async function door(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  const go = (to: string, ...cookies: string[]) => void res.writeHead(303, { location: to, "cache-control": "no-store", "referrer-policy": "no-referrer", ...(cookies.length ? { "set-cookie": cookies } : {}) }).end();
  if (!twitch) return go("/?no=twitch");
  if (url.pathname === "/twitch/events" && req.method === "POST") {
    const parts: Buffer[] = [];
    let size = 0;
    for await (const b of req as AsyncIterable<Buffer>) {
      if ((size += b.length) > 64_000) return void res.writeHead(413).end();
      parts.push(b);
    }
    const m = twitch.hear(req.headers, Buffer.concat(parts));
    if (m.kind === "bad") return void res.writeHead(403).end();
    if (m.kind === "check") return void res.writeHead(200, { "content-type": "text/plain", "content-length": Buffer.byteLength(m.challenge) }).end(m.challenge);
    // Written down before we say so: if that fails, Twitch says it again. However often it does, a turn counts once.
    if (m.kind === "redeemed")
      try {
        await dens.redeemed(m.redeemed);
      } catch (e) {
        log((e as Error).message);
        return void res.writeHead(503).end();
      }
    if (m.kind === "returned") await dens.returned(m.owner, m.id);
    return void res.writeHead(204).end();
  }
  if (url.pathname === "/twitch/out" && req.method === "POST") {
    if (!near(req)) return void res.writeHead(403).end();
    const s = crumb(req, "hs");
    if (s) store.leave(s);
    return go("/", cookie("hs", "", "/", 0));
  }
  if (req.method !== "GET") return void res.writeHead(405).end();
  const from = whence(req);
  tries.set(from, (tries.get(from) ?? 0) + 1);
  if (tries.get(from)! > 30) return void res.writeHead(429).end("Slow down a little.");
  if (url.pathname === "/twitch/in") {
    // Where they go afterwards is a room's name or nothing, so nobody can be sent elsewhere.
    const room = ROOM.exec(`/${url.searchParams.get("to") ?? ""}`)?.[1]?.toLowerCase() ?? "";
    const state = randomBytes(18).toString("base64url");
    return go(twitch.door(state, !room), cookie("hs_in", `${state}.${room}`, "/twitch", 600));
  }
  if (url.pathname === "/twitch/back") {
    const [state, room = ""] = (crumb(req, "hs_in") ?? "").split(".");
    const done = cookie("hs_in", "", "/twitch", 0);
    const code = url.searchParams.get("code");
    if (!state || state !== url.searchParams.get("state")) return go("/?no=old", done);
    if (!code) return go(`/${room}?no=refused`, done);
    try {
      const { account, tokens, streams } = await twitch.signIn(code);
      if (!room && !streams) return go("/?no=refused", done);
      store.welcome(account, room ? undefined : tokens);
      const was = store.who(crumb(req, "hs"));
      if (was && !room) store.adopt(was.id, account.id);
      if (room) void twitch.giveBack(tokens);
      return go(`/${room || account.login}`, done, cookie("hs", store.session(account.id), "/", YEARS));
    } catch (e) {
      log(`sign-in: ${(e as Error).message}`);
      return go(`/${room}?no=${e instanceof Down ? "down" : "old"}`, done);
    }
  }
  res.writeHead(404, SAFE).end("Not here.");
}
/** Does this come from one of our own pages? */
const near = (req: IncomingMessage) => req.headers.origin !== undefined && req.headers.origin.replace(/^https?:\/\//, "") === req.headers.host;

// ---- live ----

const FROM_ONE_PLACE = 24;
const live = new Map<string, number>();
/** New lines in a minute from one address. */
const CALLS = 240;
const calls = new Map<string, number>();
setInterval(() => calls.clear(), 60_000);
const wss = new WebSocketServer({ noServer: true, maxPayload: 1_024, perMessageDeflate: false });

/** Where somebody is. Only what our own proxies wrote is believed, and they write at the end. */
let warned = false;
function whence(req: IncomingMessage): string {
  const said = String(req.headers["x-forwarded-for"] ?? "").split(",");
  if (!config.proxies && said[0] && !warned) {
    warned = true;
    log("a proxy stands in front of us and HOTSEAT_PROXIES is 0: all visitors look like one, and few can come in");
  }
  return street((config.proxies && said.at(-config.proxies)?.trim()) || (req.socket.remoteAddress ?? ""));
}
/** One household has one address, or, the newer way, as many as it likes that all begin the same. */
function street(at: string): string {
  const old = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(at)?.[1];
  if (old || !isIPv6(at)) return old ?? at;
  const [l = "", r] = at.split("::").map((x) => (x ? x.split(":") : [])) as [string[], string[]?];
  return [...l, ...(r ? [...Array<string>(Math.max(0, 8 - l.length - r.length)).fill("0"), ...r] : [])].slice(0, 4).map((x) => parseInt(x, 16).toString(16)).join(":");
}
/** The same, or nothing when it says nothing about them: people on this very machine, or behind a proxy we were not told of. */
const known = (from: string) => (/^(127\.|0:0:0:0$)/.test(from) ? "" : from);

server.on("upgrade", (req, sock, head) => {
  const from = whence(req);
  const ours = req.headers.origin === undefined || near(req);
  if (!ours) return void sock.destroy();
  if (req.url === "/cam") return void camera(req, sock, head);
  if (req.url !== "/live" || (live.get(from) ?? 0) >= FROM_ONE_PLACE) return void sock.destroy();
  calls.set(from, (calls.get(from) ?? 0) + 1);
  if (known(from) && calls.get(from)! > CALLS) return void sock.destroy();
  wss.handleUpgrade(req, sock, head, (ws) => {
    live.set(from, (live.get(from) ?? 0) + 1);
    ws.on("close", () => {
      const n = (live.get(from) ?? 1) - 1;
      if (n) live.set(from, n);
      else live.delete(from);
    });
    welcome(ws, store.who(crumb(req, "hs")), known(from));
  });
});

/** The streamer's own camera and microphone, already packed by their browser. */
const cams = new WebSocketServer({ noServer: true, maxPayload: 600_000, perMessageDeflate: false });
const filming = new Map<string, WebSocket>();
function camera(req: IncomingMessage, sock: Duplex, head: Buffer): void {
  const who = store.who(crumb(req, "hs"));
  if (!who || !near(req) || !store.byLogin(who.login)) return void sock.destroy();
  cams.handleUpgrade(req, sock, head, (ws) => {
    filming.get(who.id)?.close(4003, "elsewhere"); // one camera each: the newest
    filming.set(who.id, ws);
    ws.on("error", () => {});
    ws.on("close", () => filming.get(who.id) === ws && filming.delete(who.id));
    let budget = 2_000_000;
    let filled = Date.now();
    void dens.of(who).then((den) =>
      ws.on("message", (data, binary) => {
        const b = data as Buffer;
        if (!binary || b.length < 10) return ws.close(4000);
        const now = Date.now();
        budget = Math.min(2_000_000, budget + (now - filled) * 600) - b.length; // 4.8 Mbit/s, which is more than it ever needs
        filled = now;
        if (budget < 0) return;
        if (b[0] === 1) den.face(b.subarray(1, 9), b.subarray(9));
        else if (b[0] === 2) den.voice(b.subarray(1, 9), b.subarray(9));
      }),
    ).catch((e: Error) => (log(e.message), ws.close(1011)));
  });
}

function welcome(ws: WebSocket, who: Account | undefined, from: string): void {
  let me: string | undefined;
  let room: Room = house;
  let den: Den | undefined;
  let coming = false;
  /** Only looks on: the software a streamer shows this with. */
  let quiet = false;
  let alive = true;
  let words = 20;
  let said = Date.now();
  const page: Page = {
    text: (s) => ws.readyState === ws.OPEN && ws.send(s),
    bytes: (b) => ws.readyState === ws.OPEN && ws.send(b),
    waiting: () => ws.bufferedAmount,
    close: () => bye(4001, "removed"),
  };
  const beat = setInterval(() => {
    if (!alive) return ws.terminate();
    alive = false;
    ws.ping();
  }, 4_000);
  ws.on("pong", () => (alive = true));
  ws.on("error", () => {});
  ws.on("close", () => {
    clearInterval(beat);
    if (me) room.left(page, me);
  });

  // Said in words first: a browser can take seconds to notice that a line was hung up.
  const bye = (code: number, why: string) => {
    me = undefined; // nothing they still say is heard
    ws.send(JSON.stringify({ t: "bye", text: why }), () => {});
    ws.close(code, why);
  };
  async function hello(m: Words): Promise<void> {
    coming = true;
    if (typeof m.room === "string" && m.room) {
      const owner = ROOM.test(`/${m.room}`) ? store.byLogin(m.room) : undefined;
      if (!owner) return bye(4004, "nobody");
      den = await dens.of(owner);
      room = den.room;
    }
    quiet = m.view !== undefined && !!den;
    if (quiet && !store.peeks(den!.owner.id, m.view)) return bye(4004, "nobody");
    const id = quiet ? `view:${randomUUID()}` : who ? `tw:${who.id}` : typeof m.id === "string" && /^[0-9a-f-]{36}$/.test(m.id) ? m.id : randomUUID();
    page.small = m.small === true;
    if (ws.readyState !== ws.OPEN) return;
    const word = typeof m.turn === "string" && /^[\w-]{32}$/.test(m.turn) ? m.turn : "";
    const p = den ? den.join(page, id, who?.name, from, quiet, word) : room.join(page, id, who?.name, from);
    if (p === "full") return bye(4002, "full");
    if (p === "out") return bye(4001, "removed");
    me = p.id;
    if (quiet) return page.text(JSON.stringify({ t: "you", n: p.n }));
    page.text(JSON.stringify({ t: "you", ...(who ? {} : { id: p.id }), n: p.n, account: who && { login: who.login, name: who.name, streams: !!store.byLogin(who.login), guest: isGuest(who) }, owner: den?.id === me, ...(den?.id === me ? { view: store.peek(den!.owner.id) } : {}) }));
  }

  ws.on("message", (data, binary) => {
    const b = data as Buffer;
    if (binary) return me ? room.input(me, b) : undefined;
    const now = Date.now();
    words = Math.min(20, words + ((now - said) * 5) / 1000) - 1;
    said = now;
    if (words < -40) return ws.close(4000); // nobody presses buttons this fast
    if (words < 0) return;
    let m: Words;
    try {
      m = JSON.parse(b.toString()) as typeof m;
    } catch {
      return ws.close(4000);
    }
    if (typeof m !== "object" || m === null) return ws.close(4000);
    if (m.t === "hello" && !coming) return void hello(m).catch((e: Error) => (log(e.message), ws.close(1011)));
    const n = Number.isInteger(m.n) ? (m.n as number) : 0;
    if (m.t === "ping") return page.text(JSON.stringify({ t: "pong", n }));
    if (!me || quiet) return;
    switch (m.t) {
      case "grab": return den ? den.grab(me) : room.ask(me);
      case "take": return void room.turns.take(me);
      case "leave": return room.leave(me);
      case "everyone": return void room.everyone(me);
      case "sit": return room.sit(me, n);
      case "pick": return void room.pick(me, n);
      case "over": return void room.startOver(me).catch((e: Error) => log(e.message));
    }
    // The rest is for the owner alone, and who that is comes from their cookie, never from what the page says.
    if (den && den.id === me) den.do(m);
  });
}
interface Words {
  t?: unknown;
  /** A turn somebody else paid for. */
  turn?: unknown;
  id?: unknown;
  n?: unknown;
  on?: unknown;
  to?: unknown;
  room?: unknown;
  small?: unknown;
  view?: unknown;
  at?: unknown;
  key?: unknown;
}

server.listen(config.port, config.listen, () => log(`${config.name} is on ${config.port}`));
for (const sig of ["SIGINT", "SIGTERM"] as const)
  process.on(sig, () => {
    log("stopping; the computers stay on");
    server.close();
    for (const c of wss.clients) c.close(1012);
    setTimeout(() => process.exit(0), 300);
  });
