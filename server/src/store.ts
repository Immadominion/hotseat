/** What must outlive a restart: who signed in, whose room is how, and every turn somebody paid for. */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { Moment } from "./cloud.ts";
import type { OwnRow } from "./own.ts";

export interface Tokens {
  access: string;
  refresh: string;
  /** When the first one runs out. */
  until: number;
}
export interface Account {
  /** Twitch's number for them. Their name can change, this cannot. Whoever began without Twitch has one of ours, and that begins with a g. */
  id: string;
  login: string;
  name: string;
}
export interface RoomRow {
  owner: string;
  program: string;
  /** May others use it when the owner is away? */
  stays: boolean;
  /** May anybody take a turn without paying while it is live? */
  free: boolean;
  cost: number;
  /** The buttons on their channel: for channel points, and for Bits. */
  reward: string;
  power: string;
  live: boolean;
  /** How the computer is now, and how the owner left it. */
  now?: Moment | undefined;
  left?: Moment | undefined;
  /** Has anybody else used it since the owner left? */
  touched: boolean;
  /** How long a turn is here, in seconds. */
  turn: number;
  /** May others come in while the owner is here, whether we stream it or not? */
  door: boolean;
  /** What everybody is asked to do. */
  goal: string;
  /** What the assistant's key is made with. Another one, and the old key is worth nothing. Nothing, and there is none. */
  salt: string;
  /** The same for the link that shows the stream. */
  look: string;
  /** Where they stream to, or streamed to last. */
  way: string;
  /** What a turn costs in cents, when people pay from their wallet, and whose wallet it goes to. */
  cents: number;
  wallet: string;
  /** When the owner was last here. */
  seen: number;
}
/** waiting: not yet had. done / back: had, or to be returned, and Twitch still has to be told. told: finished. */
export type PaidState = "waiting" | "done" | "back" | "told";
export interface Paid {
  id: string;
  owner: string;
  person: string;
  name: string;
  source: "points" | "bits" | "usdc";
  reward: string;
  state: PaidState;
  at: number;
}

const WEEK = 7 * 24 * 3600_000;
const hash = (s: string) => createHash("sha256").update(s).digest("hex");

export class Store {
  #db: DatabaseSync;
  #seal: Buffer;

  constructor(folder: string) {
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    const key = join(folder, "seal");
    if (!existsSync(key)) writeFileSync(key, randomBytes(32), { mode: 0o600, flag: "wx" });
    chmodSync(key, 0o600);
    this.#seal = readFileSync(key);
    const file = join(folder, "hotseat.db");
    this.#db = new DatabaseSync(file);
    chmodSync(file, 0o600);
    this.#db.exec(`
      pragma journal_mode = wal; pragma synchronous = normal; pragma busy_timeout = 2000;
      create table if not exists accounts (id text primary key, login text not null, name text not null, tokens blob);
      create table if not exists sessions (hash text primary key, account text not null, at integer not null);
      create table if not exists rooms (owner text primary key, program text not null, stays integer not null default 0, free integer not null default 1,
        cost integer not null default 500, reward text not null default '', power text not null default '', live integer not null default 0, now text, left_ text, touched integer not null default 0);
      create table if not exists paid (id text primary key, owner text not null, person text not null, name text not null, source text not null,
        reward text not null, state text not null, at integer not null);
      create index if not exists paid_state on paid (state, owner);
      create table if not exists games (id text primary key, owner text not null, name text not null, what text not null, shared integer not null default 0, at integer not null);
      create index if not exists games_owner on games (owner, at);
      create table if not exists ways (owner text not null, kind text not null, what blob not null, primary key (owner, kind));`);
    // What came later. A folder from before gets it now.
    const has = new Set((this.#db.prepare("pragma table_info(rooms)").all() as { name: string }[]).map((c) => c.name));
    for (const [name, how] of [["turn", "integer not null default 0"], ["door", "integer not null default 1"], ["goal", "text not null default ''"], ["salt", "text not null default ''"], ["look", "text not null default ''"], ["seen", "integer not null default 0"], ["way", "text not null default ''"], ["cents", "integer not null default 0"], ["wallet", "text not null default ''"]] as const)
      if (!has.has(name)) this.#db.exec(`alter table rooms add column ${name} ${how}`);
  }

  /** What could not be written, by what it is about. A full disk passes, and what somebody paid for is not forgotten meanwhile. */
  #late = new Map<string, () => void>();
  #surely(about: string, write: () => void): boolean {
    try {
      write();
      return this.#late.delete(about), true;
    } catch {
      this.#late.set(about, write);
      return false;
    }
  }
  /** Tries again what could not be written. Answers how much still cannot. */
  retry(): number {
    for (const [about, write] of [...this.#late]) this.#surely(about, write);
    return this.#late.size;
  }

  /** What Twitch signs its messages with. Our own, and the same after a restart. */
  get hook(): string {
    return createHash("sha256").update("hook").update(this.#seal).digest("hex");
  }

  // ---- who ----

  #shut(s: string): Buffer {
    const iv = randomBytes(12);
    const c = createCipheriv("aes-256-gcm", this.#seal, iv);
    return Buffer.concat([iv, c.update(s, "utf8"), c.final(), c.getAuthTag()]);
  }
  #open(b: Uint8Array): string {
    const d = createDecipheriv("aes-256-gcm", this.#seal, b.subarray(0, 12));
    d.setAuthTag(b.subarray(-16));
    return Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString("utf8");
  }

  account(id: string): Account | undefined {
    return this.#db.prepare("select id, login, name from accounts where id = ?").get(id) as Account | undefined;
  }
  /** A streamer, by the name in their address. One whom Twitch has signed out (a new password is enough) still is one, and their room still is there. */
  byLogin(login: string): Account | undefined {
    return this.#db.prepare("select id, login, name from accounts where login = ? and (tokens is not null or id in (select owner from rooms))").get(login.toLowerCase()) as Account | undefined;
  }
  /** Without tokens it only learns their name; tokens they gave before are kept. */
  welcome(a: Account, tokens?: Tokens): void {
    // A login can move to somebody else on Twitch. Whoever has it now is the one it belongs to.
    this.#db.prepare("update accounts set login = '' where login = ? and id != ?").run(a.login.toLowerCase(), a.id);
    this.#db.prepare("insert into accounts (id, login, name) values (?, ?, ?) on conflict (id) do update set login = excluded.login, name = excluded.name").run(a.id, a.login.toLowerCase(), a.name);
    if (tokens) this.keep(a.id, tokens);
  }
  keep(id: string, t: Tokens): void {
    this.#db.prepare("update accounts set tokens = ? where id = ?").run(this.#shut(JSON.stringify(t)), id);
  }
  tokens(id: string): Tokens | undefined {
    const r = this.#db.prepare("select tokens from accounts where id = ?").get(id) as { tokens: Uint8Array | null } | undefined;
    return r?.tokens ? (JSON.parse(this.#open(r.tokens)) as Tokens) : undefined;
  }
  /** Can we still speak to Twitch for them? */
  signed(id: string): boolean {
    return !!this.#db.prepare("select 1 from accounts where id = ? and tokens is not null").get(id);
  }
  /** Somebody begins without Twitch: a name of ours, and nothing else about them. Nothing if that name is taken. */
  guest(login: string, name: string): Account | undefined {
    const id = `g${randomBytes(8).toString("hex")}`;
    if (this.#db.prepare("select 1 from accounts where login = ?").get(login)) return undefined;
    this.#db.prepare("insert into accounts (id, login, name) values (?, ?, ?)").run(id, login, name);
    return { id, login, name };
  }
  rename(id: string, name: string): void {
    this.#db.prepare("update accounts set name = ? where id = ?").run(name, id);
  }
  /** A guest has signed in. The room they get now is set up like the one they had. */
  adopt(from: string, to: string): void {
    if (from.startsWith("g")) this.gamesTo(from, to);
    const had = from.startsWith("g") && this.room(from);
    if (!had || this.room(to)) return;
    const { program, stays, turn, goal } = had;
    this.save({ owner: to, program, stays, free: true, cost: had.cost, reward: "", power: "", live: false, touched: false, turn, door: true, goal, salt: "", look: "", way: had.way, cents: had.cents, wallet: had.wallet, seen: Date.now() });
    this.#db.prepare("update or ignore ways set owner = ? where owner = ?").run(to, from);
    this.#db.prepare("update paid set owner = ? where owner = ?").run(to, from);
  }
  /** A guest's room, and with it everything we knew about them. */
  forget(id: string): void {
    if (!id.startsWith("g")) return;
    for (const what of ["rooms where owner", "ways where owner", "sessions where account", "accounts where id"]) this.#db.prepare(`delete from ${what} = ?`).run(id);
  }
  /** They took their consent back on Twitch. */
  drop(id: string): void {
    this.#db.prepare("update accounts set tokens = null where id = ?").run(id);
  }

  /** A new sign-in. What is returned goes into their cookie; only its hash stays here. */
  session(account: string): string {
    const s = randomBytes(32).toString("base64url");
    this.#db.prepare("delete from sessions where at < ?").run(Date.now() - 4 * WEEK);
    this.#db.prepare("insert into sessions values (?, ?, ?)").run(hash(s), account, Date.now());
    return s;
  }
  who(session: string | undefined): Account | undefined {
    if (!session) return undefined;
    const r = this.#db.prepare("select account from sessions where hash = ? and at > ?").get(hash(session), Date.now() - 4 * WEEK) as { account: string } | undefined;
    // Whoever keeps coming stays signed in. For a guest this is the only key to their room.
    if (r) this.#db.prepare("update sessions set at = ? where hash = ? and at < ?").run(Date.now(), hash(session), Date.now() - WEEK / 7);
    return r && this.account(r.account);
  }
  leave(session: string): void {
    this.#db.prepare("delete from sessions where hash = ?").run(hash(session));
  }

  // ---- the streamer's own links ----

  /** What stands at the end of the link for OBS. Without it anybody could take the few places there are for looking on, and the stream would go dark. */
  peek(owner: string): string {
    return createHmac("sha256", this.#seal).update(`view:${owner}:${this.room(owner)?.look ?? ""}`).digest("base64url").slice(0, 16);
  }
  peeks(owner: string, said: unknown): boolean {
    return typeof said === "string" && /^[\w-]{16}$/.test(said) && timingSafeEqual(Buffer.from(this.peek(owner)), Buffer.from(said));
  }


  /** The key an assistant runs one room with. It is worked out from what is written down here, so it is not written down itself. */
  key(owner: string, salt: string): string {
    return `${owner}.${createHmac("sha256", this.#seal).update(`assistant:${owner}:${salt}`).digest("base64url").slice(0, 32)}`;
  }
  /** Whose room this key opens, if it opens any. */
  byKey(key: string): Account | undefined {
    const owner = /^([a-z0-9]{1,30})\.[\w-]{32}$/.exec(key)?.[1];
    const salt = owner && this.room(owner)?.salt;
    if (!owner || !salt) return undefined;
    return timingSafeEqual(Buffer.from(this.key(owner, salt)), Buffer.from(key)) ? this.account(owner) : undefined;
  }

  // ---- rooms ----

  room(owner: string): RoomRow | undefined {
    const r = this.#db.prepare("select * from rooms where owner = ?").get(owner) as Record<string, string | number | null> | undefined;
    if (!r) return undefined;
    const m = (x: string | number | null | undefined) => (typeof x === "string" ? (JSON.parse(x) as Moment) : undefined);
    return { owner, program: String(r.program), stays: !!r.stays, free: !!r.free, cost: Number(r.cost), reward: String(r.reward), power: String(r.power), live: !!r.live, now: m(r.now), left: m(r.left_), touched: !!r.touched,
      turn: Number(r.turn), door: !!r.door, goal: String(r.goal), salt: String(r.salt), look: String(r.look), way: String(r.way), cents: Number(r.cents), wallet: String(r.wallet), seen: Number(r.seen) };
  }
  // ---- games people brought ----

  #game = (r: Record<string, string | number>): OwnRow => ({ ...(JSON.parse(String(r.what)) as OwnRow), id: String(r.id), owner: String(r.owner), name: String(r.name), shared: !!r.shared, at: Number(r.at) });
  games(owner: string): OwnRow[] {
    return (this.#db.prepare("select * from games where owner = ? order by at desc").all(owner) as Record<string, string | number>[]).map(this.#game);
  }
  game(id: string): OwnRow | undefined {
    const r = this.#db.prepare("select * from games where id = ?").get(id) as Record<string, string | number> | undefined;
    return r && this.#game(r);
  }
  gameIn({ id, owner, name, shared, at, ...what }: OwnRow): void {
    this.#db.prepare("insert or replace into games (id, owner, name, what, shared, at) values (?, ?, ?, ?, ?, ?)").run(id, owner, name, JSON.stringify(what), Number(shared), at);
  }
  gameOut(id: string): void {
    this.#db.prepare("delete from games where id = ?").run(id);
  }
  /** What a guest brought is theirs when they sign in. */
  gamesTo(from: string, to: string): void {
    this.#db.prepare("update games set owner = ? where owner = ?").run(to, from);
  }

  /** Says whether it is really written down. If not, it is tried again, and nothing it replaces may be thrown away yet. */
  save(r: RoomRow): boolean {
    const m = (x: Moment | undefined) => (x ? JSON.stringify(x) : null);
    return this.#surely(`room ${r.owner}`, () =>
      this.#db
        .prepare("insert or replace into rooms (owner, program, stays, free, cost, reward, power, live, now, left_, touched, turn, door, goal, salt, look, seen, way, cents, wallet) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .run(r.owner, r.program, Number(r.stays), Number(r.free), r.cost, r.reward, r.power, Number(r.live), m(r.now), m(r.left), Number(r.touched), r.turn, Number(r.door), r.goal, r.salt, r.look, r.seen, r.way, r.cents, r.wallet),
    );
  }
  // ---- where they stream to ----

  /** The address and the key they were given there. Sealed, and only ever read to go on the air. */
  wayIn(owner: string, kind: string, what: { to: string; key: string }): void {
    this.#db.prepare("insert or replace into ways (owner, kind, what) values (?, ?, ?)").run(owner, kind, this.#shut(JSON.stringify(what)));
  }
  way(owner: string, kind: string): { to: string; key: string } | undefined {
    const r = this.#db.prepare("select what from ways where owner = ? and kind = ?").get(owner, kind) as { what: Uint8Array } | undefined;
    return r && (JSON.parse(this.#open(r.what)) as { to: string; key: string });
  }
  ways(owner: string): string[] {
    return (this.#db.prepare("select kind from ways where owner = ?").all(owner) as { kind: string }[]).map((r) => r.kind);
  }
  wayOut(owner: string, kind: string): void {
    this.#db.prepare("delete from ways where owner = ? and kind = ?").run(owner, kind);
  }

  rooms(): RoomRow[] {
    return (this.#db.prepare("select owner from rooms").all() as { owner: string }[]).map((r) => this.room(r.owner)!);
  }

  // ---- what was paid ----

  /** True the first time only, however often Twitch says it. */
  paid(p: Omit<Paid, "state">): boolean {
    return this.#db.prepare("insert or ignore into paid values (?, ?, ?, ?, ?, ?, 'waiting', ?)").run(p.id, p.owner, p.person, p.name, p.source, p.reward, p.at).changes === 1;
  }
  /** Somebody else paid for whoever has this word: an AI agent, for the person it belongs to. We only keep what the word comes to. */
  static gift = (word: string): string => `gift:${hash(word)}`;
  /** Is there still a turn behind this word? */
  waits(owner: string, word: string): boolean {
    return !!this.#db.prepare("select 1 from paid where owner = ? and person = ? and state = 'waiting'").get(owner, Store.gift(word));
  }
  /** Whoever comes with it first has the turn, and after that it is only a word. */
  claim(owner: string, word: string, person: string): boolean {
    return this.#db.prepare("update paid set person = ? where owner = ? and person = ? and state = 'waiting'").run(person, owner, Store.gift(word)).changes > 0;
  }
  /** The money did not move after all. */
  unpaid(id: string): void {
    this.#db.prepare("delete from paid where id = ? and state = 'waiting'").run(id);
  }
  /** What came in from wallets since then, in cents, and for how many turns. */
  earned(owner: string, since: number): { cents: number; turns: number } {
    const r = this.#db.prepare("select coalesce(sum(cast(reward as integer)), 0) as cents, count(*) as turns from paid where owner = ? and source = 'usdc' and at > ?").get(owner, since) as { cents: number; turns: number };
    return { cents: r.cents, turns: r.turns };
  }
  /** Moves on, and never back: a turn once had or returned stays so. */
  settle(id: string, to: PaidState): boolean {
    if (this.#late.has(`turn ${id}`)) return false; // decided already, and not written down yet
    const from = to === "told" ? "('done', 'back')" : "('waiting')";
    let moved = true;
    this.#surely(`turn ${id}`, () => (moved = this.#db.prepare(`update paid set state = ? where id = ? and state in ${from}`).run(to, id).changes === 1));
    return moved;
  }
  owed(state: PaidState, owner?: string): Paid[] {
    const all = (owner ? this.#db.prepare("select * from paid where state = ? and owner = ? order by at").all(state, owner) : this.#db.prepare("select * from paid where state = ? order by at").all(state)) as unknown as Paid[];
    return all.filter((p) => !this.#late.has(`turn ${p.id}`));
  }

  close(): void {
    this.#db.close();
  }
}
