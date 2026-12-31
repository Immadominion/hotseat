/** A stand-in for Twitch, for trying ours without the real one. It answers the same calls with the same shapes, checks what it is
 *  sent, and takes the stream. Everything under /test is for the person doing the trying: redeem, send twice, forge, go down.
 *    PORT=8097 node test/twitch.ts            TWITCH_AUTH=http://localhost:8097/oauth2  TWITCH_API=http://localhost:8097/helix
 *                                             TWITCH_INGESTS=http://localhost:8097/ingests */
import { spawn, type ChildProcess } from "node:child_process";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { existsSync, statSync } from "node:fs";
import { createServer, type IncomingMessage } from "node:http";

const PORT = Number(process.env.PORT ?? 8097);
const RTMP = Number(process.env.RTMP ?? 19351);
const CLIENT = "standin-client";
const SECRET = "standin-secret";
const PEOPLE = [
  { id: "1001", login: "mirabel", display_name: "Mirabel" },
  { id: "1002", login: "ada", display_name: "Ada" },
  { id: "1003", login: "ben", display_name: "Ben" },
  { id: "1004", login: "chidi", display_name: "Chidi" },
  { id: "1005", login: "dewi", display_name: "Dewi" },
];
interface Reward { id: string; broadcaster_id: string; title: string; cost: number; prompt: string; is_enabled: boolean; is_paused: boolean; bits: boolean }
interface Redemption { id: string; broadcaster_id: string; user_id: string; user_name: string; reward: string; status: "UNFULFILLED" | "FULFILLED" | "CANCELED"; redeemed_at: string }

const codes = new Map<string, { user: string; scope: string[]; redirect: string }>();
const tokens = new Map<string, { user: string; scope: string[]; until: number }>();
const refreshes = new Map<string, { user: string; scope: string[] }>();
const rewards = new Map<string, Reward>();
const redeemed = new Map<string, Redemption>();
const subs: { id: string; type: string; owner: string; callback: string; secret: string; ok: boolean }[] = [];
const chat: { from: string; message: string }[] = [];
const calls: string[] = [];
let down = false;
let noPoints = false;
let life = 14_000;

// ---- the stream ----

let receiver: ChildProcess | undefined;
let took = 0;
const file = () => `/tmp/standin-${took}.flv`;
function listen(): void {
  took++;
  receiver = spawn("ffmpeg", ["-v", "error", "-y", "-listen", "1", "-i", `rtmp://127.0.0.1:${RTMP}/app/live_1001_key`, "-c", "copy", file()], { stdio: ["ignore", "ignore", "ignore"] });
  receiver.on("exit", () => setTimeout(listen, 100));
}
listen();
process.on("exit", () => receiver?.kill("SIGKILL"));
for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, () => process.exit(0));
let grew = { size: 0, at: 0 };
setInterval(() => {
  const size = existsSync(file()) ? statSync(file()).size : 0;
  if (size !== grew.size) grew = { size, at: Date.now() };
}, 500);

// ---- saying things ----

const sign = (secret: string, id: string, at: string, body: string) => `sha256=${createHmac("sha256", secret).update(id + at + body).digest("hex")}`;
async function post(s: (typeof subs)[number], type: string, body: string, o: { id?: string; at?: string; signature?: string } = {}): Promise<{ status: number; text: string }> {
  const id = o.id ?? randomUUID();
  const at = o.at ?? new Date().toISOString();
  const r = await fetch(s.callback, {
    method: "POST",
    headers: { "content-type": "application/json", "twitch-eventsub-message-id": id, "twitch-eventsub-message-timestamp": at, "twitch-eventsub-message-type": type, "twitch-eventsub-message-signature": o.signature ?? sign(s.secret, id, at, body) },
    body,
  });
  return { status: r.status, text: await r.text() };
}

// ---- answering ----

const no = (status: number, message: string) => ({ status, body: { error: "", status, message } });
const yes = (body: unknown, status = 200) => ({ status, body });
type Answer = { status: number; body?: unknown; html?: string; to?: string };

function whose(req: IncomingMessage, scope: string): { user: string } | Answer {
  if (req.headers["client-id"] !== CLIENT) return no(401, "Client ID and OAuth token do not match");
  const t = tokens.get(String(req.headers.authorization ?? "").replace(/^Bearer /, ""));
  if (!t || t.until < Date.now()) return no(401, "Invalid OAuth token");
  if (scope && !t.scope.includes(scope)) return no(401, `Missing scope: ${scope}`);
  return { user: t.user };
}

async function answer(req: IncomingMessage, url: URL, raw: string): Promise<Answer> {
  const p = url.pathname;
  const q = url.searchParams;
  const m = req.method ?? "GET";
  if (p.startsWith("/test/")) return trying(p.slice(6), q);
  if (down) return { status: 503, body: { message: "down" } };
  calls.push(`${m} ${p}`);
  if (p === "/oauth2/authorize") {
    if (q.get("client_id") !== CLIENT || q.get("response_type") !== "code") return no(400, "invalid client");
    const back = q.get("redirect_uri") ?? "";
    const give = (user: string) => {
      const code = randomBytes(12).toString("hex");
      codes.set(code, { user, scope: (q.get("scope") ?? "").split(" ").filter(Boolean), redirect: back });
      return `${back}?${new URLSearchParams({ code, scope: q.get("scope") ?? "", state: q.get("state") ?? "" })}`;
    };
    const as = PEOPLE.find((x) => x.login === q.get("as"));
    if (as) return { status: 302, to: give(as.id) };
    const scopes = q.get("scope")?.split(" ").filter(Boolean) ?? [];
    return {
      status: 200,
      html: `<!doctype html><meta name=viewport content="width=device-width"><title>Stand-in for Twitch</title><body style="font:18px system-ui;max-width:26em;margin:10vh auto;padding:0 20px"><h1 style="font-size:22px">This stands in for Twitch</h1><p>Asked for: ${scopes.length ? scopes.join(", ") : "only the name"}</p>${PEOPLE.map((x) => `<p><a href="${give(x.id).replaceAll("&", "&amp;")}">I am ${x.display_name}</a></p>`).join("")}<p><a href="${back}?error=access_denied&amp;state=${encodeURIComponent(q.get("state") ?? "")}">No thanks</a></p>`,
    };
  }
  const f = new URLSearchParams(raw);
  if (p === "/oauth2/token" && m === "POST") {
    if (f.get("client_id") !== CLIENT || f.get("client_secret") !== SECRET) return no(403, "invalid client secret");
    const make = (user: string, scope: string[]) => {
      const [a, r] = [randomBytes(15).toString("hex"), randomBytes(20).toString("hex")];
      tokens.set(a, { user, scope, until: Date.now() + life * 1000 });
      if (user) refreshes.set(r, { user, scope });
      return yes({ access_token: a, expires_in: life, token_type: "bearer", ...(user ? { refresh_token: r, scope } : {}) });
    };
    if (f.get("grant_type") === "client_credentials") return make("", []);
    if (f.get("grant_type") === "refresh_token") {
      const r = refreshes.get(f.get("refresh_token") ?? "");
      if (!r) return no(400, "Invalid refresh token");
      refreshes.delete(f.get("refresh_token")!); // each works once, as some of theirs do
      return make(r.user, r.scope);
    }
    const c = codes.get(f.get("code") ?? "");
    codes.delete(f.get("code") ?? "");
    if (!c || c.redirect !== f.get("redirect_uri")) return no(400, "Invalid authorization code");
    return make(c.user, c.scope);
  }
  if (p === "/oauth2/revoke" && m === "POST") return tokens.delete(f.get("token") ?? "") ? { status: 200 } : no(400, "Invalid token");
  if (p === "/ingests") return yes({ ingests: [{ _id: 1, name: "Stand-in", default: true, url_template: `rtmp://127.0.0.1:${RTMP}/app/{stream_key}`, priority: 1 }] });

  const json = raw ? (JSON.parse(raw) as Record<string, never>) : ({} as Record<string, never>);
  const as = (scope: string) => {
    const w = whose(req, scope);
    return "user" in w ? w.user : (w as Answer);
  };
  const owns = (scope: string): string | Answer => {
    const u = as(scope);
    if (typeof u !== "string") return u;
    return u === (q.get("broadcaster_id") ?? "") ? u : no(401, "The broadcaster_id must match the user");
  };
  if (p === "/helix/users") {
    const u = as("");
    return typeof u === "string" ? yes({ data: PEOPLE.filter((x) => x.id === u) }) : u;
  }
  if (p === "/helix/streams/key") {
    const u = owns("channel:read:stream_key");
    return typeof u === "string" ? yes({ data: [{ stream_key: `live_${u}_key` }] }) : u;
  }
  if (p === "/helix/streams") {
    const u = as("");
    return typeof u === "string" ? yes({ data: Date.now() - grew.at < 2_000 ? [{ user_id: q.get("user_id"), type: "live" }] : [] }) : u;
  }
  if (p === "/helix/chat/messages" && m === "POST") {
    const u = as("user:write:chat");
    if (typeof u !== "string") return u;
    if (json.sender_id !== u) return no(401, "not you");
    chat.push({ from: u, message: String(json.message) });
    return yes({ data: [{ message_id: randomUUID(), is_sent: true }] });
  }
  const bits = p === "/helix/bits/custom_power_ups";
  if (p === "/helix/channel_points/custom_rewards" || bits) {
    const u = owns(bits ? "channel:manage:power_ups" : "channel:manage:redemptions");
    if (typeof u !== "string") return u;
    if (noPoints) return no(403, "The broadcaster must have partner or affiliate status.");
    if (m === "GET") return yes({ data: [...rewards.values()].filter((r) => r.broadcaster_id === u && r.bits === bits) });
    if (m === "POST") {
      if ([...rewards.values()].some((r) => r.broadcaster_id === u && r.bits === bits && r.title === json.title)) return no(400, "CREATE_CUSTOM_REWARD_DUPLICATE_REWARD");
      const j = json as unknown as Reward;
      if (bits) j.cost = Number(json.bits);
      if (!j.title || j.title.length > 45 || !(j.cost >= 1) || (j.prompt ?? "").length > 200) return no(400, "bad reward");
      const r: Reward = { id: randomUUID(), broadcaster_id: u, title: j.title, cost: j.cost, prompt: j.prompt, is_enabled: true, is_paused: false, bits };
      rewards.set(r.id, r);
      return yes({ data: [r] });
    }
    const r = rewards.get(q.get("id") ?? "");
    if (!r) return no(404, "The custom reward was not found");
    Object.assign(r, json);
    return yes({ data: [r] });
  }
  if (p === "/helix/channel_points/custom_rewards/redemptions") {
    const u = owns("channel:manage:redemptions");
    if (typeof u !== "string") return u;
    if (m === "GET")
      return yes({ data: [...redeemed.values()].filter((x) => x.broadcaster_id === u && x.reward === q.get("reward_id") && x.status === q.get("status")).map((x) => ({ ...x, reward: { id: x.reward } })) });
    const x = redeemed.get(q.get("id") ?? "");
    if (!x || x.reward !== q.get("reward_id")) return no(404, "not found");
    if (x.status !== "UNFULFILLED") return no(400, "The redemption must be UNFULFILLED");
    x.status = json.status as never;
    return yes({ data: [x] });
  }
  if (p === "/helix/eventsub/subscriptions" && m === "POST") {
    const w = whose(req, "");
    if (!("user" in w)) return w;
    if (w.user) return no(400, "webhooks need an app token");
    const j = json as unknown as { type: string; condition: { broadcaster_user_id: string }; transport: { callback: string; secret: string } };
    if (subs.some((s) => s.type === j.type && s.owner === j.condition.broadcaster_user_id && s.callback === j.transport.callback)) return no(409, "subscription already exists");
    if (j.transport.secret.length < 10 || j.transport.secret.length > 100) return no(400, "secret length");
    const s = { id: randomUUID(), type: j.type, owner: j.condition.broadcaster_user_id, callback: j.transport.callback, secret: j.transport.secret, ok: false };
    subs.push(s);
    setTimeout(async () => {
      const challenge = randomUUID();
      const r = await post(s, "webhook_callback_verification", JSON.stringify({ challenge, subscription: { type: s.type } })).catch(() => undefined);
      s.ok = r?.status === 200 && r.text === challenge;
      if (!s.ok) subs.splice(subs.indexOf(s), 1);
    }, 50);
    return yes({ data: [{ id: s.id, status: "webhook_callback_verification_pending" }] }, 202);
  }
  return no(404, `the stand-in does not know ${m} ${p}`);
}

/** /test/redeem?owner=mirabel&user=ada[&times=2][&quiet=1]   /test/refund?id=...   /test/forge?...   /test/down?on=1   /test/state   /test/life?s=5 */
async function trying(what: string, q: URLSearchParams): Promise<Answer> {
  const who = (k: string) => PEOPLE.find((x) => x.login === q.get(k));
  if (what === "state") return yes({ rewards: [...rewards.values()], redemptions: [...redeemed.values()], chat, listening: subs.filter((s) => s.ok).map((s) => `${s.type} ${s.owner}`), live: Date.now() - grew.at < 2_000, file: file(), calls });
  if (what === "clean") return redeemed.clear(), (chat.length = 0), yes({ clean: true });
  if (what === "down") return (down = q.get("on") === "1"), yes({ down });
  if (what === "nopoints") return (noPoints = q.get("on") === "1"), yes({ noPoints });
  if (what === "life") return (life = Number(q.get("s") ?? 14_000)), tokens.forEach((t) => (t.until = Math.min(t.until, Date.now() + life * 1000))), yes({ life });
  if (what === "cut") return receiver?.kill("SIGKILL"), yes({});
  if (what === "revoke") return refreshes.forEach((r, k) => r.user === who("owner")?.id && refreshes.delete(k)), tokens.forEach((r, k) => r.user === who("owner")?.id && tokens.delete(k)), yes({});
  if (what === "refund") {
    // As when the streamer says no in Twitch's own list.
    const x = redeemed.get(q.get("id") ?? "");
    if (!x || x.status !== "UNFULFILLED") return no(400, "nothing to give back");
    x.status = "CANCELED";
    const s = subs.find((s) => s.ok && s.owner === x.broadcaster_id && s.type.endsWith(".update"));
    const body = JSON.stringify({ subscription: { id: "s", type: s?.type, version: "1", condition: { broadcaster_user_id: x.broadcaster_id } }, event: { id: x.id, broadcaster_user_id: x.broadcaster_id, user_id: x.user_id, user_name: x.user_name, status: "canceled", reward: { id: x.reward }, redeemed_at: x.redeemed_at } });
    return yes({ said: s && (await post(s, "notification", body)).status });
  }
  const owner = who("owner");
  const user = who("user");
  const withBits = q.has("bits");
  const reward = [...rewards.values()].find((r) => r.broadcaster_id === owner?.id && r.bits === withBits);
  if (!owner || !user) return no(400, "who?");
  const event = (x: Redemption) =>
    JSON.stringify({
      subscription: { id: "s", type: withBits ? "channel.custom_power_up_redemption.add" : "channel.channel_points_custom_reward_redemption.add", version: "1", condition: { broadcaster_user_id: owner.id } },
      event: { id: x.id, broadcaster_user_id: owner.id, broadcaster_user_login: owner.login, user_id: x.user_id, user_login: user.login, user_name: x.user_name, status: withBits ? "fulfilled" : "unfulfilled", [withBits ? "custom_power_up" : "reward"]: { id: x.reward, title: reward?.title, cost: reward?.cost }, redeemed_at: x.redeemed_at },
    });
  const sub = subs.find((s) => s.ok && s.owner === owner.id && s.type.endsWith(".add") && s.type.includes("power_up") === withBits);
  if (what === "redeem") {
    // What a person sees: the button is only there when it is switched on.
    if (!reward?.is_enabled || reward.is_paused) return no(409, "there is no button to press");
    const x: Redemption = { id: randomUUID(), broadcaster_id: owner.id, user_id: user.id, user_name: user.display_name, reward: reward.id, status: "UNFULFILLED", redeemed_at: new Date().toISOString() };
    if (!withBits) redeemed.set(x.id, x);
    const said = [];
    if (!q.has("quiet") && sub) {
      const id = randomUUID();
      const at = new Date().toISOString();
      for (let i = 0; i < Number(q.get("times") ?? 1); i++) said.push((await post(sub, "notification", event(x), q.has("fresh") ? {} : { id, at })).status);
    }
    return yes({ id: x.id, said });
  }
  if (what === "forge") {
    const x: Redemption = { id: randomUUID(), broadcaster_id: owner.id, user_id: user.id, user_name: user.display_name, reward: reward?.id ?? "x", status: "UNFULFILLED", redeemed_at: new Date().toISOString() };
    const s = sub ?? { id: "", type: "", owner: owner.id, callback: q.get("callback") ?? "", secret: "", ok: true };
    const old = new Date(Date.now() - 11 * 60_000).toISOString();
    return yes({
      unsigned: (await post(s, "notification", event(x), { signature: "" })).status,
      wrong: (await post(s, "notification", event(x), { signature: `sha256=${"0".repeat(64)}` })).status,
      guessed: (await post({ ...s, secret: "standin-secret" }, "notification", event(x))).status,
      old: (await post(s, "notification", event(x), { at: old })).status,
    });
  }
  return no(404, "?");
}

createServer((req, res) => {
  void (async () => {
    const parts: Buffer[] = [];
    for await (const b of req as AsyncIterable<Buffer>) parts.push(b);
    const url = new URL(req.url ?? "/", "http://x");
    let a: Answer;
    try {
      a = await answer(req, url, Buffer.concat(parts).toString());
    } catch (e) {
      a = no(500, (e as Error).message);
    }
    if (a.to) return void res.writeHead(a.status, { location: a.to }).end();
    if (a.html) return void res.writeHead(a.status, { "content-type": "text/html" }).end(a.html);
    res.writeHead(a.status, { "content-type": "application/json" }).end(a.body === undefined ? "" : JSON.stringify(a.body));
  })();
}).listen(PORT, "127.0.0.1", () => console.log(`standing in for Twitch on ${PORT}`));
