/** A streamer's own room: their computer, their stream, and whoever paid for a turn. */
import { Full, Gone, type Cloud, type Moment, type Places } from "./cloud.ts";
import { randomBytes } from "node:crypto";
import { config } from "./config.ts";
import { newName } from "./names.ts";
import { OnAir } from "./onair.ts";
import { DISK, game, type Program } from "./games.ts";
import type { Bag, OwnRow } from "./own.ts";
import { Room, type Page } from "./room.ts";
import type { Account, RoomRow, Store } from "./store.ts";
import type { EndReason, Ticket } from "./turns.ts";
import type { Asked, Pay } from "./pay.ts";
import { MOST_CENTS, wallet } from "./pay.ts";
import { stills } from "./still.ts";
import { clean, Down, No, type Redeemed, type Twitch } from "./twitch.ts";
import { isWay, reach, read, WAYS, type Way } from "./ways.ts";
import { shortName } from "./wire.ts";

export interface World {
  cloud: Cloud;
  store: Store;
  /** Without it nobody goes live through us or pays with points. Everything else works. */
  twitch?: Twitch | undefined;
  /** Without it nobody pays from a wallet. */
  pay?: Pay | undefined;
  /** Copies, computers and streams this machine has room for. */
  copies: Places;
  rooms: Places;
  streams: Places;
  /** A computer that has just opened, from this disk. */
  fresh(disk: string): Promise<Moment>;
  /** Games that people brought. */
  bag: Bag;
  /** There is something to tell Twitch about a paid turn. */
  tell(): void;
  /** A streamer needs a computer and there is none left: takes one from a room that can do without. */
  makeRoom(): Promise<void>;
  log(line: string): void;
}

export const REWARD = "Grab the mouse";
/** Taken back sooner than this, and a paid turn does not count. */
const SHORT_MS = 30_000;
const LINE_LONG = 12;
const TAKEN = "Every computer is taken right now. Try again in a few minutes.";
/** Turns somebody may have paid for and not begun. What they pay beyond that goes straight back. */
const OWED_MAX = 2;
/** The shortest and the longest turn a streamer can choose, in seconds. */
export const TURN = { least: 10, most: 900 };
const GOAL_LONG = 60;

/** A room nobody has changed anything in yet. Others may come in as long as its owner is there. */
const blank = (owner: Account): RoomRow => ({
  owner: owner.id, program: config.program, stays: false, free: true, cost: 500, reward: "", power: "", live: false, touched: false,
  turn: 0, door: true, goal: "", salt: "", look: "", way: "", cents: 0, wallet: "", seen: Date.now(),
});
export const isGuest = (a: Account): boolean => a.id.startsWith("g");

export class Den {
  readonly owner: Account;
  readonly room: Room;
  #w: World;
  #row: RoomRow;
  #air: OnAir | undefined;
  #state: "off" | "going" | "live" | "down" = "off";
  #waking: Promise<void> | undefined;
  /** Nobody wakes a computer that is still being switched off. */
  #sleeping: Promise<boolean> = Promise.resolve(false);
  #program: string;
  /** What they dared people to do in the games that were on before. A dare belongs to its game, and is back when the game is. */
  readonly #dares = new Map<string, string>();
  /** Since when has nobody needed the computer, and the owner been gone? */
  #idle = 0;
  #away = 0;
  #polled = 0;
  #wrote = 0;
  #paused = false;
  /** When the owner was last here. */
  #last: number;
  /** Whether others could come in, when we last looked. */
  #was = false;
  /** They have been told that there is no computer left. */
  #toldFull = false;
  #chain: Promise<unknown> = Promise.resolve();

  static async make(owner: Account, w: World): Promise<Den> {
    const row = w.store.room(owner.id) ?? blank(owner);
    let what = Den.#find(w, owner, row.program);
    // One that is no longer on the wall, or on their shelf.
    if (!what) (what = game(config.program)!), (row.program = config.program), delete row.now, delete row.left;
    return new Den(owner, w, row, what, await w.fresh(what.disk ?? DISK));
  }

  static #find(w: World, owner: Account, id: string): Program | undefined {
    return game(id) ?? (id.startsWith("own-") ? w.bag.program(id, owner.id) : undefined);
  }

  private constructor(owner: Account, w: World, row: RoomRow, program: Program, fresh: Moment) {
    this.owner = owner;
    this.#w = w;
    this.#row = row;
    this.#last = row.seen;
    this.#program = row.program;
    this.room = new Room({
      tag: `den-${owner.id}`,
      cloud: w.cloud,
      fresh,
      program,
      owner: this.id,
      rules: { turnMs: row.turn ? row.turn * 1000 : config.turnMs },
      tryMs: config.tryMs,
      most: config.copies,
      places: w.copies,
      log: (l) => w.log(`${owner.login}: ${l}`),
      open: () => this.open,
      free: () => this.#row.free || (!this.price && !this.#air),
      note: () => this.#row.goal,
      ended: (t, why, served, ms) => this.#ended(t, why, served, ms),
      used: (by) => by !== this.id && !this.#row.touched && !this.#here && this.#set({ touched: true }),
      more: () => this.#more(),
    });
  }

  get id(): string {
    return `tw:${this.owner.id}`;
  }
  /** May others come in? */
  get open(): boolean {
    return !!this.#air || this.#row.stays || (this.#row.door && (this.#here || Date.now() - this.#last < config.awayMs));
  }
  /** What a turn costs in dollars, when that is how it is paid for, and whose wallet it goes to. */
  get price(): { cents: number; to: string } | undefined {
    const { free, cents, wallet: to } = this.#row;
    return this.#w.pay && !free && cents && to ? { cents, to } : undefined;
  }
  get #twitch(): Twitch {
    if (!this.#w.twitch) throw new No(409, "Twitch is not connected here yet.");
    return this.#w.twitch;
  }
  get #here(): boolean {
    return (this.room.people.get(this.id)?.pages.size ?? 0) > 0;
  }
  get live(): boolean {
    return !!this.#air;
  }
  /** Nobody is here, and nothing of it is running. */
  get empty(): boolean {
    return !this.#air && !this.room.awake && !this.#waking && !this.room.people.size;
  }
  /** Moments and computers that must not be cleared away. */
  static kept(r: RoomRow): string[] {
    return [r.now?.point, r.left?.point].filter((x) => x !== undefined);
  }
  get computers(): string[] {
    return this.room.computers;
  }

  /** What they brought. */
  get games(): OwnRow[] {
    return this.#w.bag.of(this.owner.id);
  }
  bring(file: string, b: Buffer, more: { name?: string } = {}): OwnRow {
    const g = this.#w.bag.add(this.owner.id, file, b, more);
    this.room.send(this.id, { t: "shelf" }); // their page fetches it again
    return g;
  }

  #more() {
    return { den: this.about() };
  }
  /** What everybody in the room should know about it. */
  about() {
    return {
      name: this.owner.name,
      login: this.owner.login,
      air: this.#state,
      test: !config.onAir,
      signed: this.#w.store.signed(this.owner.id),
      open: this.open,
      seat: this.room.seatOpen,
      free: this.#row.free,
      stays: this.#row.stays,
      cost: this.#row.cost,
      cents: this.price?.cents ?? 0,
      pays: !!this.#w.pay,
      way: this.#row.way,
      program: this.#program,
      awake: this.room.awake,
      waking: !!this.#waking,
      /** The owner is back, and others have been at it. */
      choice: !!this.#row.left && this.#row.touched && this.#here,
      paid: this.room.line.filter((t) => t.source === "points" || t.source === "bits").length,
      /** They have no account, and whether they could go live through us if they had. */
      guest: isGuest(this.owner),
      twitch: !!this.#w.twitch,
      goal: this.#row.goal,
      /** In how many places the link for OBS is open. */
      looking: this.room.looking,
      key: !!this.#row.salt,
    };
  }

  /** What only the streamer may know: which platforms they gave us a key for, and their wallet. Never a key itself. */
  mine() {
    return { t: "mine", ways: this.#w.store.ways(this.owner.id), wallet: this.#row.wallet, cents: this.#row.cents, earned: this.#w.store.earned(this.owner.id, 0), net: this.#w.pay?.net.name ?? "" };
  }

  /** Says whether it is written down already. */
  #set(x: Partial<RoomRow>): boolean {
    Object.assign(this.#row, x);
    const safe = this.#w.store.save(this.#row);
    this.room.tell();
    return safe;
  }

  /** One thing at a time: nobody goes live while the computer is being swapped. */
  #then<T>(go: () => Promise<T>): Promise<T | undefined> {
    const p = this.#chain.then(go).catch((e: Error) => {
      this.#w.log(`${this.owner.login}: ${e.message}`);
      this.room.say(e instanceof Down || e instanceof No || e instanceof Full ? e.message : "That did not work. Try again in a moment.", this.id);
      this.room.tell(); // Twitch may have signed them out, and then the button is another one
      return undefined;
    });
    this.#chain = p;
    return p;
  }

  // ---- in and out ----

  /** `word`: a turn that was paid for by somebody else. There is always room for whoever brings one. */
  join(page: Page, person: string, name: string | undefined, from: string, quiet = false, word = "") {
    const gift = !!word && !quiet && person !== this.id && this.#w.store.waits(this.owner.id, word);
    const p = this.room.join(page, person, name, from, quiet, gift);
    if (gift && typeof p === "object" && this.#w.store.claim(this.owner.id, word, person)) this.#serve();
    if (typeof p === "object" && (person === this.id || this.open)) {
      if (this.#toldFull && !this.room.awake) this.room.say(TAKEN, person);
      void this.wake();
    }
    return p;
  }

  wake(): Promise<void> {
    this.#idle = 0;
    if (this.room.awake) return Promise.resolve();
    this.#waking ??= (async () => {
      await this.#sleeping;
      this.room.tell();
      // Whoever it belongs to comes before the visitors of a room whose owner is away.
      if (this.#w.rooms.free < 1 && this.#here) await this.#w.makeRoom();
      if (this.#w.rooms.free < 1) {
        if (!this.#toldFull) this.room.say(TAKEN);
        this.#toldFull = true;
        return;
      }
      this.#toldFull = false;
      this.#w.rooms.take(1);
      try {
        await this.room.open(this.#row.now).catch(async (e) => {
          if (!(e instanceof Gone) || !this.#row.now) throw e;
          // Better the game from its beginning than a room that never opens again.
          this.#w.log(`${this.owner.login}: what was kept of their computer is gone, so it starts anew`);
          this.#set({ now: undefined });
          await this.room.open();
          this.room.say("We lost where you were. The game starts from the beginning.");
        });
      } catch (e) {
        this.#w.rooms.give();
        this.#w.log(`${this.owner.login}: could not wake, ${(e as Error).message}`);
        this.room.say(e instanceof Full ? "We are full right now. Trying again." : "The computer did not start. Trying again.");
      }
    })().finally(() => {
      this.#waking = undefined;
      this.room.tell();
    });
    return this.#waking;
  }

  /** Once a second: who is here, and what does that mean? */
  tick(now: number): void {
    const here = this.#here;
    if (here) (this.#away = 0), (this.#last = now);
    if (here && now - this.#row.seen > 3600_000) this.#set({ seen: now });
    // Back, and nobody else has touched it: there is nothing to go back to.
    if (here && this.#row.left && !this.#row.touched) void this.#then(() => this.#choose(false));
    else this.#away ||= now;
    // They have been gone too long, or are back. Shut means now, also for whoever has the mouse.
    if (this.open !== this.#was) {
      this.#was = this.open;
      if (!this.#was) this.room.clear();
      this.room.again();
    }
    // Software that only looks on keeps nothing awake: people leave it running for days.
    const needed = !!this.#air || here || (this.open && this.room.here > 0);
    if (needed) {
      this.#idle = 0;
      if (!this.room.awake && !this.#waking && now % 5_000 < 1_000) void this.wake();
    } else this.#idle ||= now;

    if (this.#air && this.#away && now - this.#away > config.awayMs) {
      this.#w.log(`${this.owner.login}: gone for too long, going off the air`);
      void this.stop();
    }
    // The moment the owner left it, so that they can have it back.
    if (!this.#air && this.#away && now - this.#away > 5_000 && this.room.awake && !this.#row.left && this.#row.stays && !this.room.busy) void this.#then(() => this.#mark());
    if (this.#idle && now - this.#idle > config.sleepMs && this.room.awake && !this.room.busy) void this.#then(() => this.#sleep());
    if (now % 3_000 < 1_000 && (this.price || this.#row.wallet)) this.#serve();
    if (this.#air && now - this.#polled > 15_000) {
      this.#polled = now;
      void this.#look();
    }
  }

  async #mark(): Promise<void> {
    if (this.#here || this.#row.left) return;
    // Before the moment is taken, not after: whatever happens from here on counts as somebody else's doing.
    this.#set({ touched: false });
    const t0 = Date.now();
    const left = await this.room.keep();
    if (!left) return;
    await this.#w.cloud.keepMoment(left, "kept");
    this.#set({ left });
    this.#w.log(`${this.owner.login}: how they left it is kept, in ${Date.now() - t0} ms`);
  }

  /** Awake only for visitors, and since when its owner has been away. */
  get spare(): number {
    return this.room.awake && !this.#air && this.#state === "off" && !this.#here && !this.room.busy ? this.#away : 0;
  }
  /** Their computer goes to sleep under its visitors, because a streamer needs the place. */
  yield(): Promise<unknown> {
    return this.#then(async () => {
      if (!this.spare) return;
      this.room.say("A streamer needs this computer now. It comes back when there is room.");
      this.#toldFull = true;
      await this.#sleep(() => !this.#here && !this.#air);
      if (!this.room.awake) this.room.clear();
    });
  }

  async #sleep(may = () => !!this.#idle): Promise<void> {
    if (!may() || this.room.busy || !this.room.awake) return;
    const before = this.#row.now;
    const asleep = this.room.sleep(
      async (now) => {
        await this.#w.cloud.keepMoment(now, "kept");
        if (this.#set({ now })) return;
        this.#set({ now: before });
        await this.#w.cloud.forget(now).catch(() => {});
        throw new Error("could not write down where it went to sleep, so it stays awake");
      },
      may,
    );
    this.#sleeping = asleep.catch(() => false);
    if (!(await asleep)) return;
    this.#w.rooms.give();
    if (before) await this.#w.cloud.forget(before).catch(() => {});
    this.#w.log(`${this.owner.login}: the computer is asleep`);
  }

  // ---- what the owner may do ----

  do(m: { t?: unknown; n?: unknown; on?: unknown; to?: unknown; at?: unknown; key?: unknown }): void {
    const on = m.on === true;
    const n = Number.isInteger(m.n) ? (m.n as number) : 0;
    switch (m.t) {
      case "live": return void this.#then(() => this.#go(isWay(m.to) ? m.to : undefined));
      case "mine": return this.room.send(this.id, this.mine());
      case "way": return void this.#then(async () => this.#way(m.to, m.at, m.key));
      case "forget":
        if (isWay(m.to)) this.#w.store.wayOut(this.owner.id, m.to);
        return this.room.send(this.id, this.mine());
      case "price": return void this.#then(async () => this.#ask(n, String(m.to ?? "")));
      case "next": return this.room.next(this.id, n);
      case "stop": return void this.stop();
      case "seat": return this.room.seat(on);
      case "out": return this.room.remove(this.id, n);
      case "stays":
        this.#set({ stays: on });
        if (!this.open) this.room.clear(); // shut means now, also for whoever has the mouse
        return this.room.again();
      case "free": return void this.#then(() => this.#sell(!on));
      case "cost":
        if (n >= 1 && n <= 1_000_000) void this.#then(() => this.#price(n));
        return;
      case "turn":
        if (n < TURN.least || n > TURN.most) return;
        this.room.turns.rules.turnMs = n * 1000;
        this.#set({ turn: n });
        if (this.#w.twitch && this.#air && this.#row.reward) void this.#then(() => this.#twitch.press(this.owner.id, "points", this.#row.reward, { prompt: this.#prompt() }));
        return;
      case "door":
        this.#set({ door: on });
        if (!this.open) this.room.clear();
        return this.room.again();
      case "goal": return this.#set({ goal: clean(String(m.to ?? "")).slice(0, GOAL_LONG) }), this.room.noted();
      case "name": return this.#call(String(m.to ?? ""));
      case "key":
        if (on || !this.#row.salt) this.#set({ salt: randomBytes(12).toString("hex") });
        if (on) this.room.release(`ai:${this.owner.id}`); // whoever had the old one lets go too
        return this.room.send(this.id, { t: "key", key: this.#w.store.key(this.owner.id, this.#row.salt) });
      case "look":
        // It got out. Another one, and everything that has the old one goes dark.
        if (!this.#set({ look: randomBytes(12).toString("hex") })) return;
        this.room.dark();
        return this.room.send(this.id, { t: "look", key: this.#w.store.peek(this.owner.id) });
      case "run": return void this.#then(() => this.#run(String(m.to)));
      case "keep": return void this.#then(() => this.#choose(false));
      case "back": return void this.#then(() => this.#choose(true));
    }
  }

  /** Whoever signed in goes by their name on Twitch. A guest may choose. */
  #call(to: string): void {
    const name = shortName(to);
    if (!name || !isGuest(this.owner)) return;
    this.#w.store.rename(this.owner.id, name);
    this.owner.name = name;
    this.room.rename(this.id, name);
  }

  async #run(p: string): Promise<void> {
    const what = Den.#find(this.#w, this.owner, p);
    if (!what || p === this.#program) return;
    if (this.room.busy) throw new No(409, "It is busy. Try again in a moment.");
    if (!(await this.room.change(what, await this.#w.fresh(what.disk ?? DISK)))) return;
    this.#dares.set(this.#program, this.#row.goal);
    this.#program = p;
    // What was kept was the other game: there is nothing to go back to.
    const { left, now } = this.#row;
    if (this.#set({ program: p, goal: this.#dares.get(p) ?? "", left: undefined, touched: false, ...(this.room.awake ? {} : { now: undefined }) })) for (const m of [left, this.room.awake ? undefined : now]) if (m) await this.#w.cloud.forget(m).catch(() => {});
    this.room.noted();
    this.#portrait(p);
  }

  #later: NodeJS.Timeout | undefined;
  /** What they brought themselves has no picture for the shelf. So once it has been going for a while, one is taken. */
  #portrait(id: string, tries = 3): void {
    clearTimeout(this.#later);
    // Only the one who brought it decides how it looks, not somebody who was given the link.
    if (!tries || !this.games.some((g) => g.id === id) || this.#w.bag.picture(id)) return;
    const take = async () => {
      if (this.#program !== id) return;
      const s = this.room.state();
      const got = this.#here && this.room.awake && !s.round ? await stills(this.room, this.id, false, [s.main]) : undefined;
      const [jpeg] = got?.values() ?? [];
      // A nearly empty one says less than its name does.
      if (!jpeg || jpeg.length < 12_000) return this.#portrait(id, tries - 1);
      this.#w.bag.paint(id, jpeg);
      this.room.send(this.id, { t: "shelf" });
    };
    this.#later = setTimeout(() => void take().catch((e: Error) => this.#w.log(`${this.owner.login}: no picture of their game: ${e.message}`)), 12_000).unref();
  }

  /** What the fans did stays, or it goes back to how the owner left it. */
  async #choose(back: boolean): Promise<void> {
    const left = this.#row.left;
    if (!left || !this.#here) return;
    const ok = !back || (await this.room.goTo(left).catch((e: Error) => {
      if (!(e instanceof Gone)) throw e;
      this.#set({ left: undefined, touched: false });
      throw new No(409, "How you left it is gone. It goes on as it is now.");
    }));
    if (!ok) throw new No(409, "It is busy. Try again in a moment.");
    // Thrown away only once that is written down. If not, the next start tidies it up.
    if (this.#set({ left: undefined, touched: false })) await this.#w.cloud.forget(left).catch(() => {});
  }

  face(at: Buffer, h264: Buffer): void {
    this.#air?.face(at, h264);
  }
  voice(at: Buffer, opus: Buffer): void {
    this.#air?.voice(at, opus);
  }

  // ---- on the air ----

  /** A stream takes a place among the streams, and leaves less of the machine for copies. */
  #onTheAir(on: boolean): void {
    if (on) this.#w.streams.take(1), this.#w.copies.take(config.streamCosts);
    else this.#w.streams.give(1), this.#w.copies.give(config.streamCosts);
    this.room.tell();
  }

  /** They paste what their platform gave them. It is looked at now, so that a mistake shows now and not when they go live. */
  async #way(kind: unknown, at: unknown, key: unknown): Promise<void> {
    if (!isWay(kind)) return;
    const what = read(kind, String(at ?? ""), String(key ?? ""));
    await reach(what);
    this.#w.store.wayIn(this.owner.id, kind, what);
    this.#set({ way: kind });
    this.room.send(this.id, this.mine());
  }
  /** Where to send the picture. What this answers holds a key: it goes to the mixer and nowhere else. */
  async #where(kind: Way): Promise<string> {
    const { store, twitch } = this.#w;
    const own = store.way(this.owner.id, kind);
    if (own) {
      const to = await reach(own);
      return kind === "twitch" && !config.onAir ? `${to}?bandwidthtest=true` : to;
    }
    if (kind === "twitch" && twitch && !isGuest(this.owner)) return twitch.way(this.owner.id); // it says so itself when they are signed out
    throw new No(409, `Paste the stream key ${WAYS[kind].name} gave you first.`);
  }

  async #go(kind: Way = isWay(this.#row.way) ? this.#row.way : "twitch"): Promise<void> {
    if (this.#air) return;
    const to = await this.#where(kind);
    const { twitch } = this.#w;
    /** Points and Bits are for a Twitch channel we may speak to. */
    const theirs = kind === "twitch" && !!twitch && this.#w.store.signed(this.owner.id);
    this.#set({ way: kind });
    this.#toldFull = false; // they asked, so they are told again
    await this.wake();
    if (!this.room.awake) return;
    await this.#choose(false); // going live with it as it is says it all
    if (this.#w.streams.free < 1) throw new No(503, "All our streams are in use. Try again in a few minutes.");
    this.#onTheAir(true);
    this.#state = "going";
    this.room.tell();
    let air: OnAir | undefined;
    try {
      air = new OnAir(this.room, config.stream, to, `${config.address}/${this.owner.login}`);
      await new Promise<void>((ok, no) => {
        const late = setTimeout(() => no(new Down(`${WAYS[kind].name === "the other side" ? "The other side" : WAYS[kind].name} did not pick up. Copy the address and the key again, and try once more.`)), 15_000);
        air!.once("live", () => (clearTimeout(late), ok()));
        air!.once("over", () => (clearTimeout(late), no(new Down("The stream did not start. Try again."))));
      });
    } catch (e) {
      this.#onTheAir(false);
      this.#state = "off";
      await air?.stop();
      this.room.tell();
      throw e;
    }
    const mine = air;
    this.#air = mine;
    this.#state = "live";
    mine.on("live", () => this.#is(mine, "live"));
    mine.on("wrong", (why) => this.#w.log(`${this.owner.login}: a picture could not be drawn: ${why}`));
    mine.on("down", () => this.#is(mine, "down"));
    mine.on("over", () => this.#air === mine && void this.stop());
    this.#set({ live: true });
    this.room.again();
    this.#w.log(`${this.owner.login}: on the air on ${kind}${theirs && !config.onAir ? " in test mode" : ""}`);
    if (!theirs) return;
    // Whoever paid before we went down is still in line.
    for (const p of this.#w.store.owed("waiting", this.owner.id)) if (p.source !== "usdc") this.#queue(p);
    if (!this.#row.free && !this.price) await this.#sell(true);
    if (twitch!.o.bits) {
      this.#set({ power: await twitch!.button(this.owner.id, "bits", this.#row.power, REWARD, config.bitsCost, this.#prompt()) });
      await twitch!.listen(this.owner.id, "bits");
    }
  }
  #is(air: OnAir, state: "live" | "down"): void {
    if (this.#air !== air) return;
    this.#state = state;
    this.room.tell();
  }

  /** The room must go on if the server was restarted under a live stream. */
  resume(): void {
    if (this.#row.live) void this.#then(() => this.#go()).then(() => this.#air || this.stop(true));
  }

  stop(even = false): Promise<unknown> {
    return this.#then(async () => {
      const air = this.#air;
      if (!air && !even) return;
      this.#air = undefined;
      this.#state = "off";
      // Off means off, whatever else goes wrong below.
      const ended = air?.stop().finally(() => this.#onTheAir(false));
      this.#set({ live: false });
      // First nobody new, then everybody who still waits gets their points back.
      const { twitch } = this.#w;
      const off = Promise.all(
        ([["points", this.#row.reward], ["bits", this.#row.power]] as const).map(async ([k, id]) => twitch?.press(this.owner.id, k, id, { is_enabled: false }).catch((e: Error) => this.#w.log(`${this.owner.login}: the button stays, ${e.message}`))),
      );
      this.room.clear();
      for (const p of this.#w.store.owed("waiting", this.owner.id)) if (p.source === "points") this.#w.store.settle(p.id, "back");
      this.#w.tell();
      await Promise.all([off, ended]);
      this.room.again();
      this.#w.log(`${this.owner.login}: off the air`);
    });
  }

  // ---- paid turns ----

  /** Twitch wants our terms linked wherever points are spent with us. */
  #prompt(): string {
    return `${this.room.turns.rules.turnMs / 1000} seconds with the mouse of this very stream. Then open the link in chat. Terms: ${config.address}/terms`.slice(0, 200);
  }

  // ---- paid from a wallet ----

  /** So much a turn, to this wallet. Nothing, and turns are free. */
  #ask(cents: number, to: string): void {
    if (!cents) return void (this.#set({ free: true, cents: 0 }), this.room.send(this.id, this.mine()));
    if (!this.#w.pay) throw new No(409, "Paid turns are not set up here.");
    const mine = to ? wallet(to) : this.#row.wallet;
    if (!mine) throw new No(400, "That is not a wallet address, or a letter in it is wrong. Copy it again.");
    if (cents < 1 || cents > MOST_CENTS) throw new No(400, "A turn costs between 1 cent and 100 dollars.");
    this.#set({ free: false, cents, wallet: mine });
    this.room.send(this.id, this.mine());
  }
  /** The bill for one turn, in the words of x402. */
  bill(error?: string): Asked | undefined {
    const p = this.price;
    return p && this.#w.pay!.asked({ cents: p.cents, to: p.to, url: `${config.address}/pay/${this.owner.login}`, for: `One turn in ${this.owner.name}'s room, ${this.room.turns.rules.turnMs / 1000} seconds` }, error);
  }
  /** Somebody pays. Everything that could keep them from their turn is asked before any money moves, because it cannot come back. */
  async paid(person: string, name: string, signed: unknown): Promise<{ tx: string; payer: string }> {
    const bill = this.bill();
    if (!bill) throw new No(409, "Turns are free here right now.");
    if (person === this.id) throw new No(409, "It is your own computer.");
    if (!this.open || !this.room.awake) throw new No(409, "The room is closed right now. Nothing was taken.");
    if (this.room.isOut(person)) throw new No(403, "You were taken out of this room.");
    if (!this.room.seatOpen) throw new No(409, "The streamer is playing right now. Try again in a moment.");
    if (this.room.owed(person) >= OWED_MAX) throw new No(409, "You have turns waiting already. Play those first.");
    if (this.room.line.length >= LINE_LONG) throw new No(409, "The line is full. Try again in a few minutes. Nothing was taken.");
    const c = await this.#w.pay!.check(bill, signed);
    // Written down first: the same payment sent twice at once must not be two turns, and a restart in between must not eat one.
    const p = { id: c.id, owner: this.owner.id, person, name, source: "usdc" as const, reward: String(this.price?.cents ?? 0), at: Date.now() };
    if (!this.#w.store.paid(p)) throw new No(409, "That payment was used already.");
    this.#moving.add(c.id);
    try {
      const tx = await c.move();
      this.#w.log(`${this.owner.login}: a turn was paid for (usdc)`);
      return { tx, payer: c.payer };
    } catch (e) {
      // Only "no" means no. When nobody can say, they have their turn.
      if (e instanceof No && e.status === 402) {
        this.#w.store.unpaid(c.id);
        throw e;
      }
      this.#w.log(`${this.owner.login}: a payment nobody can confirm counts as paid`);
      return { tx: "", payer: c.payer };
    } finally {
      this.#moving.delete(c.id);
      this.#serve();
      this.room.send(this.id, this.mine());
    }
  }
  #moving = new Set<string>();
  /** Turns that were paid for and are not in line: after a restart, a closed room, or somebody who had to go. */
  #serve(): void {
    if (!this.room.awake || !this.room.seatOpen) return;
    for (const p of this.#w.store.owed("waiting", this.owner.id))
      if (p.source === "usdc" && !this.#moving.has(p.id) && this.room.people.get(p.person)?.pages.size && !this.#resting.has(p.id) && !this.room.carries(p.id)) this.room.give({ id: p.id, person: p.person, source: "usdc", name: p.name });
  }
  /** Paid turns of people who were called and did not come. They wait until they say so, or their name would be called for ever. */
  #resting = new Set<string>();
  /** Somebody asks for a turn. If they have one that is paid for, that is the one. */
  grab(person: string): void {
    if (this.#resting.size) for (const p of this.#w.store.owed("waiting", this.owner.id)) if (p.person === person) this.#resting.delete(p.id);
    this.#serve();
    if (!this.room.owed(person)) this.room.ask(person);
  }

  /** Turns on the channel's button, or makes turns free. */
  async #sell(on: boolean): Promise<void> {
    if (on && isGuest(this.owner)) throw new No(409, "Channel points need Twitch. Sign in first.");
    if (!on) {
      this.#set({ free: true, cents: 0 });
      if (this.#air && this.#row.reward) await this.#twitch.press(this.owner.id, "points", this.#row.reward, { is_enabled: false });
      return;
    }
    if (this.#air)
      try {
        const reward = await this.#twitch.button(this.owner.id, "points", this.#row.reward, REWARD, this.#row.cost, this.#prompt());
        this.#paused = false;
        this.#set({ reward });
        // If Twitch cannot reach us we still ask it ourselves every few seconds.
        await this.#hear();
      } catch (e) {
        if (e instanceof No && e.status === 403) {
          this.#set({ free: true });
          throw new No(403, "This channel has no channel points yet, so turns are free.");
        }
        throw e;
      }
    this.#set({ free: false, cents: 0 });
  }
  async #price(cost: number): Promise<void> {
    if (this.#row.reward) await this.#twitch.press(this.owner.id, "points", this.#row.reward, { cost });
    this.#set({ cost });
  }

  #hear(): Promise<void> {
    return this.#twitch.listen(this.owner.id, "points").catch((e: Error) => this.#w.log(`${this.owner.login}: not listening, ${e.message}`));
  }
  /** Twitch has signed them out, and they have been told. */
  #out = false;
  /** Nothing is lost if a message never came: what was paid and not answered is still there to be read. */
  async #look(): Promise<void> {
    if (!this.#row.reward || this.#row.free) return;
    try {
      for (const r of await this.#twitch.waiting(this.owner.id, this.#row.reward)) this.redeemed(r);
      if (!this.#out) return;
      // They are back, and Twitch may have stopped telling us when they went.
      this.#out = false;
      await this.#hear();
    } catch (e) {
      if (!(e instanceof No) || e.status !== 401 || this.#out) return;
      this.#out = true;
      this.room.say(e.message, this.id);
      this.room.tell();
    }
  }

  redeemed(r: Redeemed): void {
    if (r.reward !== (r.source === "points" ? this.#row.reward : this.#row.power)) return; // another button of theirs
    if (!this.#w.store.paid(r)) return; // we know
    this.#w.log(`${this.owner.login}: a turn was paid for (${r.source})`);
    if (this.#air) return this.#queue(r);
    if (r.source === "points") {
      this.#w.store.settle(r.id, "back");
      this.#w.tell();
    }
  }

  #queue(r: { id: string; person: string; name: string; source: "points" | "bits" | "usdc" }): void {
    const person = `tw:${r.person}`;
    // Nobody pays for a turn they cannot have, and nobody fills the line alone.
    if (r.source === "points" && (this.room.isOut(person) || this.room.owed(person) >= OWED_MAX)) {
      this.#w.log(`${this.owner.login}: a turn too many, the points go back`);
      this.#w.store.settle(r.id, "back");
      return this.#w.tell();
    }
    this.room.give({ id: r.id, person, source: r.source, name: r.name });
    this.#rest();
    // They paid over there. Show them the way here.
    if ((this.room.people.get(person)?.pages.size ?? 0) === 0 && Date.now() - this.#wrote > 4_000) {
      this.#wrote = Date.now();
      this.#twitch.say(this.owner.id, `@${r.name} the mouse is yours. Take it here: ${config.address}/${this.owner.login}`).catch(() => {});
    }
  }

  /** The points went back on Twitch itself, by the streamer or a moderator: there is no turn for them here either. */
  returned(id: string): void {
    if (!this.#w.store.settle(id, "back")) return; // it was us, or the turn is over
    this.#w.store.settle(id, "told");
    this.#w.log(`${this.owner.login}: a turn was given back on Twitch`);
    this.room.drop(id);
    this.#rest();
  }

  /** Too many waiting: the button rests until the line is shorter. */
  #rest(): void {
    if (!this.#air || !this.#row.reward || this.#row.free) return;
    const n = this.room.line.filter((t) => t.source === "points").length;
    const want = this.#paused ? n > LINE_LONG / 2 : n >= LINE_LONG;
    if (want === this.#paused) return;
    this.#paused = want;
    this.#twitch.press(this.owner.id, "points", this.#row.reward, { is_paused: want }).catch(() => (this.#paused = !want));
  }

  #ended(t: Ticket, why: EndReason, served: boolean, ms: number): void {
    if (t.source !== "points" && t.source !== "bits" && t.source !== "usdc") return;
    if (why === "round" || why === "broken") return; // they go again
    if (t.source === "usdc") {
      // It cannot be given back, so a turn they have not had stays theirs, for whenever they are here again.
      if (!(served && !(why === "taken-back" && ms < SHORT_MS)) && !this.room.isOut(t.person)) {
        if (why === "missed") this.#resting.add(t.id), this.room.say("You were called three times. Your turn is kept. Click the screen when you are ready.", t.person);
        return;
      }
      this.#w.store.settle(t.id, "done");
      this.#w.store.settle(t.id, "told");
      return;
    }
    const had = served && !(why === "taken-back" && ms < SHORT_MS);
    // Bits cannot be given back, so a turn paid with them is kept for the next stream, unless they were shown the door.
    if (t.source === "bits" && !had && why !== "removed") return;
    this.#w.store.settle(t.id, had ? "done" : "back");
    if (why === "missed") this.room.say("You were called three times. Your points are back.", t.person);
    this.#w.tell();
    this.#rest();
  }

  close(): void {
    clearTimeout(this.#later);
    void this.#air?.stop();
    this.room.close();
  }
}

/** All streamers' rooms, and the one who answers Twitch for them. */
export class Dens {
  #w: Omit<World, "tell" | "makeRoom">;
  #all = new Map<string, Promise<Den>>();
  #telling = false;
  #late = 0;
  #again = false;
  #clocks: NodeJS.Timeout[];
  #making: Promise<unknown> = Promise.resolve();

  constructor(w: Omit<World, "tell" | "makeRoom">) {
    this.#w = w;
    this.#clocks = [
      setInterval(() => this.#tick().catch((e: Error) => this.#w.log(e.message)), 1000),
      setInterval(() => this.tell(), 15_000),
      setInterval(() => void this.tidy(config.guestDays).catch((e: Error) => this.#w.log(e.message)), 3600_000),
    ];
  }

  /** Their room plays this from now on. */
  async play(who: Account, id: string): Promise<void> {
    if (id) (await this.of(who)).do({ t: "run", to: id });
  }

  /** A room for somebody who has just pressed the button, with nothing to fill in first. */
  guest(play = ""): Promise<Account> {
    // One after the other, or many at once would each find the same free place, and clear away one room too many.
    const p = this.#making.then(() => this.#guest(play));
    this.#making = p.catch(() => {});
    return p;
  }
  async #guest(play: string): Promise<Account> {
    const all = this.#w.store.rooms().filter((r) => r.owner.startsWith("g"));
    if (all.length >= config.guests && !(await this.#space(all))) throw new No(503, "Every room is taken right now. Try again in a few minutes.");
    for (let i = 0; i < 20; i++) {
      const { login, name } = newName();
      const who = this.#w.store.guest(login, name);
      if (!who) continue;
      if (!this.#w.store.save({ ...blank(who), ...(game(play) || this.#w.store.game(play)?.shared ? { program: play } : {}) })) break;
      this.#w.log(`${login}: a new room`);
      return who;
    }
    throw new Error("could not make a room");
  }
  /** A room under the name they have already. */
  begin(who: Account): void {
    if (!this.#w.store.room(who.id)) this.#w.store.save(blank(who));
  }
  /** A place for one more when every room is taken. First go the rooms in which nothing ever happened. Then one and no more: the one left
   *  alone the longest, if that is a day or longer. So a heap of new rooms costs its own kind first, and nobody theirs overnight. */
  async #space(all: RoomRow[]): Promise<boolean> {
    const left = all.filter((r) => Date.now() - r.seen > 3600_000).sort((a, b) => a.seen - b.seen);
    let gone = 0;
    for (const r of left) if (!r.now && !r.left && !r.touched && (await this.#clear(r))) gone++;
    if (!gone) for (const r of left) if (Date.now() - r.seen > 24 * 3600_000 && (await this.#clear(r))) return true;
    return gone > 0;
  }
  /** One guest's room, with what was kept of it, unless somebody is in it. */
  async #clear(r: RoomRow): Promise<boolean> {
    const d = await this.#all.get(r.owner)?.catch(() => undefined);
    if (d && !d.empty) return false;
    this.#all.delete(r.owner);
    d?.close();
    this.#w.bag.forget(r.owner);
    this.#w.store.forget(r.owner);
    for (const m of [r.now, r.left]) if (m) await this.#w.cloud.forget(m).catch(() => {});
    return true;
  }
  /** Clears away the rooms of guests who have not been there for so many days. Answers how many. */
  async tidy(days: number): Promise<number> {
    let gone = 0;
    for (const r of this.#w.store.rooms()) if (r.owner.startsWith("g") && Date.now() - r.seen >= days * 24 * 3600_000 && (await this.#clear(r))) gone++;
    if (gone) this.#w.log(`cleared away ${gone} rooms nobody came back to`);
    return gone;
  }

  of(owner: Account): Promise<Den> {
    let d = this.#all.get(owner.id);
    if (!d) {
      d = Den.make(owner, { ...this.#w, tell: () => this.tell(), makeRoom: () => this.#makeRoom() });
      this.#all.set(owner.id, d);
      d.catch(() => this.#all.delete(owner.id));
    }
    return d;
  }

  /** Puts one computer to sleep that is awake only for visitors: the one whose owner has been away the longest. */
  async #makeRoom(): Promise<void> {
    const all = (await Promise.all([...this.#all.values()].map((d) => d.catch(() => undefined)))).filter((d) => d?.spare);
    await all.reduce((a, b) => (b!.spare < a!.spare ? b : a), all[0])?.yield();
  }

  /** Is anybody on the air? */
  get live(): boolean {
    return this.#w.streams.free < this.#w.streams.most;
  }

  async #tick(): Promise<void> {
    const now = Date.now();
    const late = this.#w.store.retry();
    if (late && !this.#late) this.#w.log("the disk is full or broken: what cannot be written waits in memory");
    this.#late = late;
    for (const d of this.#all.values()) (await d.catch(() => undefined))?.tick(now);
  }

  /** Something changed that every room shows. */
  async tellAll(): Promise<void> {
    for (const d of this.#all.values()) (await d.catch(() => undefined))?.room.tell();
  }
  /** Everything that belongs to somebody, and must not be cleared away. */
  async kept(): Promise<string[]> {
    return [...(await Promise.all(this.#all.values())).flatMap((d) => d.computers), ...this.#w.store.rooms().flatMap((r) => Den.kept(r))];
  }

  /** Everybody who was live when we went down goes live again. */
  async resume(): Promise<void> {
    for (const r of this.#w.store.rooms()) {
      const who = this.#w.store.account(r.owner);
      const on = (await this.#w.cloud.find(`den-${r.owner}`)) ?? (await this.#w.cloud.find(`den-${r.owner}-next`));
      if (!who || !(r.live || on)) continue;
      const d = await this.of(who);
      if (on) await d.wake(); // or what was done in it since it last slept would be lost
      d.resume();
    }
  }

  async redeemed(r: Redeemed): Promise<void> {
    const who = this.#w.store.account(r.owner);
    if (who) (await this.of(who)).redeemed(r);
  }

  async returned(owner: string, id: string): Promise<void> {
    const who = this.#w.store.account(owner);
    if (who) (await this.of(who)).returned(id);
  }

  /** Tells Twitch how each paid turn ended, and keeps at it until Twitch has heard. */
  tell(): void {
    if (this.#telling) return void (this.#again = true);
    this.#telling = true;
    void (async () => {
      do {
        this.#again = false;
        for (const state of ["done", "back"] as const)
          for (const p of this.#w.store.owed(state)) {
            try {
              if (p.source === "points") await this.#w.twitch?.answer(p.owner, p.reward, p.id, state === "done");
              this.#w.store.settle(p.id, "told");
            } catch (e) {
              // Twitch says it is settled already, or the streamer took their consent back: nothing more to be done.
              if (e instanceof No && e.status !== 401) this.#w.store.settle(p.id, "told");
              else if (Date.now() - p.at > 7 * 24 * 3600_000) this.#w.store.settle(p.id, "told");
            }
          }
      } while (this.#again);
    })()
      .catch((e: Error) => this.#w.log(e.message))
      .finally(() => {
        this.#telling = false;
        if (this.#again) this.tell(); // somebody asked just as we finished
      });
  }

  async close(): Promise<void> {
    this.#clocks.forEach(clearInterval);
    for (const d of this.#all.values()) (await d.catch(() => undefined))?.close();
  }
}
