/** One computer and everybody around it. */
import { randomUUID } from "node:crypto";
import { Full, type Box, type Cloud, type Moment, type Places } from "./cloud.ts";
import type { Program } from "./games.ts";
import { Pads } from "./pads.ts";
import { face, OURS } from "./people.ts";
import { Screen, type Picture } from "./screen.ts";
import { paid, Turns, type EndReason, type Rules, type Ticket } from "./turns.ts";
import { FULL, SMALL, TO_SEAT, TO_WEB } from "./wire.ts";

/** One open page. */
export interface Page {
  text(s: string): void;
  bytes(b: Buffer): void;
  /** Bytes not yet on their way. */
  waiting(): number;
  close(): void;
  small?: boolean;
  /** Is here, and is not shown anything. */
  blind?: boolean;
}

/** A room that is on the air has one more watcher: the mixer. */
export interface Air {
  changed(): void;
  picture(s: Screen, p: Picture): void;
  sound(s: Screen, at: Buffer, opus: Buffer): void;
  hands(list: { n: number; x: number; y: number; here: boolean; down: boolean }[]): void;
  won(n: number): void;
  gone(s: Screen): void;
}

interface Person {
  id: string;
  /** What others see. Never the id, which is theirs alone. */
  n: number;
  name: string;
  colour: string;
  /** The name they brought. Without one they go by their colour. */
  given?: string;
  pages: Map<Page, Map<string, "whole" | "flow">>;
  at?: { x: number; y: number; on: boolean };
  moved: boolean;
  /** Buttons and keys this person has down. */
  down: Set<string>;
  budget: number;
  filled: number;
  /** Where their own finger is, in a game that several play at once with one each: 0 to 65535 across the picture. */
  finger?: { x: number; y: number };
  /** Where they came from. */
  from: string;
  /** Only looks on, like the software somebody streams with. Nobody hears that they are here. */
  quiet?: boolean;
}

interface Place {
  n: number;
  state: "making" | "live" | "lost";
  box?: Box;
  screen?: Screen;
  who?: string;
  /** Everybody who has done something in it. */
  used: Set<string>;
}

interface Round {
  by: string;
  state: "freezing" | "trying" | "choosing" | "carrying";
  until: number;
  moment?: Moment;
  places: Place[];
}

export interface RoomOptions {
  tag: string;
  cloud: Cloud;
  /** A computer that has just opened and plays nothing yet. "Start over" is a copy of this, told the same game again. */
  fresh: Moment;
  program: Program;
  /** Whose computer it is. Nobody's, for the one on the front page. */
  owner?: string;
  rules?: Partial<Rules>;
  tryMs: number;
  /** The most copies in one round here, and what is left for everybody. */
  most: number;
  places: Places;
  /** While this says so, half of what is free is left to the others. */
  yields?(): boolean;
  log(line: string): void;
  /** May people other than the owner see and use it now? */
  open?(): boolean;
  /** May somebody take a turn without paying? */
  free?(): boolean;
  /** What the streamer has written on the note. */
  note?(): string;
  ended?(t: Ticket, why: EndReason, served: boolean, ms: number): void;
  /** Somebody did something to the computer. */
  used?(by: string): void;
  /** What else everybody in the room should know. */
  more?(): object;
}

const CHOOSE_MS = 25_000;
/** How long the first copies wait for the last. */
const LATE_MS = 1_500;
/** How long a copy that shows something has to get used to its memory. */
const WARM_MS = 700;
/** How long a copy has to show a picture. Of 640 made on a busy machine the slowest took 1.95 s, so after this it is dead and a new
 *  one is quicker than waiting. The last try gets longer, in case it is the machine that is slow. */
const PATIENCE = [2_500, 3_000, 8_000];
const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
/** A page this far behind stops getting pictures until it has caught up, then gets a whole one. */
const BEHIND = 1_200_000;
const PEOPLE_MAX = 300;
const QUIET_MAX = 12;
/** Free places in the line for one address. Nobody can fill it alone. */
const LINE_FROM_ONE = 3;
const INPUTS_A_SECOND = 220;
/** On the front page nobody has had the mouse for this long: it goes back to our own colour, and then to the beginning. */
const OURS_MS = 10_000;
const ANEW_MS = 60_000;
/** How long somebody who was removed stays out. */
const OUT_MS = 6 * 3600_000;

export class Room {
  readonly people = new Map<string, Person>();
  readonly turns: Turns;
  /** The same for a game that several play at once: who has which controller. */
  readonly pads: Pads;
  #o: RoomOptions;
  #main: { box: Box; screen: Screen } | undefined;
  #round: Round | undefined;
  /** Copies being cleared away, or cleared already. */
  #going = new WeakSet<Box>();
  #n = 0;
  #told = false;
  #toldAt = 0;
  #clocks: NodeJS.Timeout[] = [];
  #busy = false;
  /** Copies of ours that will be gone in a moment. */
  #leaving = 0;
  #downSince = 0;
  /** Has anybody done anything here since it was fresh, and since when has nobody had the mouse or waited for it? */
  #used = false;
  #aloneSince = 0;
  /** The computer before this one, until it is really gone. */
  #leaves: Promise<void> = Promise.resolve();
  #air: Air | undefined;
  #airGets = new Map<string, "whole" | "flow">();
  #warm: { name: string; colour: string } = { name: "", colour: OURS };
  /** Why the game stopped, in its own words. */
  #trouble = "";
  /** The most points of everybody who has had any here, by who they are. */
  #best = new Map<string, { name: string; colour: string; points: number }>();
  #won = 0;

  constructor(o: RoomOptions) {
    this.#o = o;
    this.turns = new Turns(
      {
        now: Date.now,
        present: (p) => (this.people.get(p)?.pages.size ?? 0) > 0,
        changed: () => this.tell(),
        started: (t) => {
          this.#warmth(t.person);
          this.#seated();
          o.log(`turn: ${this.#name(t)} starts (${t.source})`);
        },
        ended: (t, why, served, ms) => {
          this.#main?.screen.letGo();
          if (why !== "round") this.#seated(); // the moment everybody gets a copy of stays exactly as it was
          o.ended?.(t, why, served, ms);
          o.log(`turn: ${this.#name(t)} ends (${why})`);
        },
      },
      o.rules,
    );
    this.pads = new Pads(
      {
        now: Date.now,
        present: (p) => (this.people.get(p)?.pages.size ?? 0) > 0,
        changed: () => this.tell(),
        given: (port, id) => {
          const s = this.#main?.screen;
          if (id) this.#own(id);
          const p = id && this.people.get(id);
          s?.send(TO_SEAT.pad, Buffer.of(0, 0, 0, 0, port, 0, 0));
          s?.who(port, p ? p.colour : OURS, !!p, p ? p.name : "");
        },
        ended: (t, why, served, ms) => o.ended?.(t, why, served, ms),
      },
      () => ({ turnMs: this.turns.rules.turnMs, idleMs: 20_000, goneMs: this.turns.rules.goneMs, lineMax: this.turns.rules.lineMax }),
    );
    if (this.together) this.pads.size(o.program.players!);
    this.#clocks.push(setInterval(() => this.#tick(), 100), setInterval(() => this.#pointers(), 40));
  }

  #name = (t: Ticket) => this.people.get(t.person)?.name ?? t.name ?? "somebody";
  /** Who was shown the door, until when: by account or page, and by address. An address only keeps out people without an
   *  account, so nobody comes back by signing out, and nobody pays for a neighbour. */
  #out = new Map<string, number>();
  #seatShut = false;

  // ---- the computer ----

  /** Carry on with a computer that is already there, or make one: from this moment, or as if it had just opened. */
  async open(from?: Moment): Promise<void> {
    const next = await this.#o.cloud.find(`${this.#o.tag}-next`);
    const there = next ?? (await this.#o.cloud.find(this.#o.tag));
    if (next) await this.#o.cloud.name(next, this.#o.tag);
    // It may have been stopped in the middle of a round when we went down.
    if (there) await this.#o.cloud.still(there, false).catch(() => {});
    const box = there ?? (await this.#o.cloud.copy(from ?? this.#o.fresh, this.#o.tag));
    this.#use({ box, screen: this.#screen(box) });
  }

  get awake(): boolean {
    return !!this.#main;
  }
  /** Busy with something that must not be interrupted. */
  get busy(): boolean {
    return this.#busy || !!this.#round;
  }
  get inRound(): boolean {
    return !!this.#round;
  }

  /** This instant, kept. */
  async keep(): Promise<Moment | undefined> {
    if (!this.#main || this.busy) return undefined;
    this.#busy = true;
    try {
      return await this.#o.cloud.freeze(this.#main.box);
    } finally {
      this.#busy = false;
    }
  }

  /** Switch the computer off, if nobody has come in the meantime. `kept` is told the moment before anything is lost.
   *  Answers whether it is off. */
  async sleep(kept: (m: Moment) => Promise<void>, stillEmpty: () => boolean): Promise<boolean> {
    const m = this.#main;
    if (!m || this.busy) return false;
    this.#busy = true;
    try {
      const now = await this.#o.cloud.freeze(m.box);
      if (!stillEmpty() || this.#main !== m) {
        await this.#o.cloud.forget(now).catch(() => {});
        return false;
      }
      await kept(now);
      this.#main = undefined;
      this.#used = false;
      m.screen.close();
      this.tell();
      // One that will not go is tried again and again, but nobody waits for that.
      await Promise.race([this.#away(m.box), wait(5_000)]);
      return true;
    } finally {
      this.#busy = false;
    }
  }

  /** May this person do anything here at all? A room that is shut has only its owner in it. */
  #welcome(id: string): boolean {
    return id === this.#o.owner || this.#o.open?.() !== false;
  }

  /** Do several play this at once, each with a controller of their own? */
  get together(): boolean {
    return (this.#o.program.players ?? 1) > 1;
  }

  /** Another game, from now on. */
  async change(program: Program, fresh: Moment): Promise<boolean> {
    if (this.busy) return false;
    // While it is off there is nothing to swap: it opens with this one.
    if (this.#main) await this.#fresh(fresh, false, program);
    else this.#takes(program, fresh);
    return true;
  }
  #takes(program: Program, fresh: Moment): void {
    this.#o.program = program;
    this.#o.fresh = fresh;
    this.#best.clear();
    // Whoever waits goes on waiting, for the mouse or for a controller, whichever this one has.
    const wait = [...this.turns.moved(), ...this.pads.size(this.together ? program.players! : 0)];
    for (const t of wait) this.give(t);
    this.tell();
  }
  /** Go on from another moment. */
  async goTo(m: Moment): Promise<boolean> {
    if (this.busy || !this.#main) return false;
    await this.#fresh(m);
    return true;
  }

  get computers(): string[] {
    return [this.#main?.box.id, ...(this.#round?.places.map((p) => p.box?.id) ?? [])].filter((x) => x !== undefined);
  }

  #screen(box: Box): Screen {
    return new Screen(box.ip, this.#o.program, box.port);
  }

  #use(main: { box: Box; screen: Screen }): void {
    this.#main = main;
    this.#downSince = 0;
    main.screen.removeAllListeners();
    this.#listen(main.screen);
    this.#aim();
    this.tell();
  }

  #listen(s: Screen): void {
    s.on("news", (what, text) => this.#news(s, what, text));
    s.on("picture", (p) => this.#picture(s, p));
    s.on("sound", (at, b) => this.#sound(s, at, b));
    s.on("up", () => {
      if (s === this.#main?.screen) this.#seated();
      this.tell();
    });
    s.on("down", () => this.tell());
    s.on("slip", (why) => this.#o.log(`a computer picked up and then ${why}: dialled again`));
  }

  /** Put it back as it was when it had just opened. Whoever has the mouse keeps it. */
  async startOver(by: string): Promise<void> {
    if (this.#leads(by)) await this.#fresh(this.#o.fresh, true);
  }

  async #fresh(from = this.#o.fresh, goOn = false, program?: Program): Promise<void> {
    if (this.#busy || this.#round || !this.#main) return;
    this.#busy = true;
    try {
      if (!goOn) this.turns.takeBack("broken");
      // One at a time on its way out, or pressing "again" often enough would fill the machine with old computers.
      await this.#leaves;
      const box = await this.#o.cloud.copy(from, this.#o.tag);
      const old = this.#main;
      if (program) this.#takes(program, from);
      this.#trouble = "";
      this.#use({ box, screen: this.#screen(box) });
      this.#used = false;
      old.screen.close();
      this.#air?.gone(old.screen);
      // The new one is in use, whatever becomes of the old one.
      this.#leaves = this.#away(old.box);
    } finally {
      this.#busy = false;
    }
  }

  /** May this person decide for the room? The owner; on the front page, whoever has the mouse. */
  #leads(id: string): boolean {
    return this.#o.owner ? this.#o.owner === id : this.turns.may(id);
  }

  /** Ask for a free turn. */
  ask(id: string): void {
    const p = this.people.get(id);
    const own = id === this.#o.owner;
    // The mouse is the owner's whenever nobody else has it. A controller they take like everybody, and need not wait for it to be free of charge.
    if (!p || !this.#main || (own && !this.together) || !this.#welcome(id) || (!own && this.#o.free?.() === false)) return;
    const near = p.from && !own && this.line.filter((t) => t.person !== id && !paid(t) && this.people.get(t.person)?.from === p.from).length;
    if (near && near >= LINE_FROM_ONE) return this.say("Others on your network are waiting already. Try again in a minute.", id);
    this.give({ id: randomUUID(), person: id, source: own ? "owner" : "free" });
  }
  /** Somebody may play: with the mouse when it is their turn, or with a controller as soon as one is free. */
  give(t: Ticket): void {
    if (this.together) this.pads.ask(t);
    else if (t.source !== "owner" || t.person !== this.#o.owner) this.turns.ask(t);
  }
  /** The streamer clicked somebody: they are next. */
  next(by: string, n: number): void {
    const p = [...this.people.values()].find((x) => x.n === n);
    if (!p || by !== this.#o.owner || p.id === by || p.quiet || !this.#main || !p.pages.size) return;
    (this.together ? this.pads : this.turns).first({ id: randomUUID(), person: p.id, source: "free" });
  }
  /** Everybody who waits. */
  get line(): Ticket[] {
    return this.together ? this.pads.line : this.turns.line;
  }
  /** Is this very ticket waiting, called or being played? */
  carries(id: string): boolean {
    const s = this.turns.seat;
    return (s.state !== "free" && s.ticket.id === id) || this.line.some((t) => t.id === id) || this.pads.held.some((h) => h?.ticket.id === id);
  }
  owed(person: string): number {
    return this.turns.owed(person) + this.pads.owed(person);
  }
  leave(id: string): void {
    this.turns.leave(id);
    this.pads.leave(id);
  }
  /** This one ticket is not to be had any more. */
  drop(id: string): void {
    this.turns.drop(id);
    this.pads.drop(id);
  }
  /** Nobody plays and nobody waits. */
  clear(): void {
    this.turns.clear();
    this.pads.clear();
  }
  /** The owner's one switch: shut, nobody has the mouse but them; open, turns go on. */
  seat(open: boolean): void {
    this.#seatShut = !open;
    if (!open) this.turns.takeBack();
    this.turns.pause(!open || !!this.#round);
    this.pads.pause(!open);
  }
  get seatOpen(): boolean {
    return !this.#seatShut;
  }

  /** Something for one person, on every page they have open. */
  send(to: string, what: object): void {
    const s = JSON.stringify(what);
    for (const page of this.people.get(to)?.pages.keys() ?? []) page.text(s);
  }

  /** A few words for everybody, or for one of them. */
  say(text: string, to?: string): void {
    const s = JSON.stringify({ t: "said", text });
    for (const p of this.people.values()) if (to ? p.id === to : this.#welcome(p.id)) for (const page of p.pages.keys()) page.text(s);
  }

  // ---- everyone try ----

  /** How many copies a round here may have, when this many are free. */
  #share(free: number): number {
    return Math.max(0, Math.min(this.#o.most, this.#o.yields?.() ? Math.floor(free / 2) : free));
  }

  async everyone(by: string): Promise<void> {
    // Asked before anybody's turn is touched.
    const no = await this.#o.cloud.roomy().then(() => undefined, (e: Error) => e);
    if (no) return this.say(no.message, by);
    // Right after a round its copies are still on their way out. They are waited for.
    for (let i = 0; i < 150 && this.#leaving && this.#o.places.free < this.#o.most; i++) await wait(20);
    const main = this.#main;
    if (this.#round || !this.#leads(by)) return;
    if (this.together) return this.say("Everybody plays this one together already.", by);
    if (this.#busy || !main) return this.say("It is busy. Try again in a moment.", by);
    const count = this.#share(this.#o.places.free);
    if (count < 1) return this.say("All copies are in use. Try again in a minute.", by);
    this.#o.places.take(count);
    const round: Round = { by, state: "freezing", until: 0, places: Array.from({ length: count }, (_, i) => ({ n: i + 1, state: "making", used: new Set<string>() })) };
    this.#round = round;
    this.turns.pause(true);
    const seated = this.turns.seat;
    const had = seated.state === "free" ? [] : [seated.ticket.person];
    this.turns.takeBack("round");
    const seat = (n: number, id: string) => (this.#own(id), (round.places[n]!.who = id));
    seat(0, by);
    // Whoever was playing or is waiting has asked for the mouse already. They get a copy each, in that order, and keep their place in the line.
    const asked = [...new Set([...had, ...this.turns.line.map((t) => t.person)])].filter((id) => id !== by && this.people.get(id)?.pages.size && this.#welcome(id));
    for (const [i, id] of asked.slice(0, count - 1).entries()) seat(i + 1, id);
    const t0 = Date.now();
    try {
      main.screen.letGo();
      round.moment = await this.#o.cloud.freeze(main.box);
      const t1 = Date.now();
      // The original waits, so nobody is left watching an old moment.
      main.screen.still(true);
      const waits = this.#o.cloud.still(main.box, true);
      waits.catch(() => {}); // it is heard below, and until then a no must not end the whole server
      const all = Promise.all(round.places.map((p) => this.#makePlace(round, p)));
      // One slow copy does not keep everybody waiting. It joins when it comes.
      while (!round.places.some((p) => p.state === "live") && round.places.some((p) => p.state === "making")) await wait(20);
      await Promise.race([all, wait(LATE_MS)]);
      await waits;
      const first = round.places.find((p) => p.state === "live" && !p.who);
      if (first && round.places[0]!.who === by && round.places[0]!.state !== "live") {
        delete round.places[0]!.who;
        first.who = by;
        this.#hand(first.screen, by);
      }
      this.#o.log(`round: frozen in ${t1 - t0} ms, ${round.places.filter((p) => p.state === "live").length} of ${count} running in ${Date.now() - t0} ms`);
      if (!round.places.some((p) => p.state === "live")) throw new Error("no copy started");
      round.state = "trying";
      round.until = Date.now() + this.#o.tryMs;
      this.#aim();
      this.tell();
    } catch (e) {
      this.#o.log(`round: failed, ${(e as Error).message}`);
      this.say(e instanceof Full ? e.message : "That did not work. Nothing is lost, try again in a moment.", by);
      if (!round.moment) this.#o.places.give(count);
      await this.#endRound(undefined);
    }
  }

  async #makePlace(round: Round, p: Place): Promise<void> {
    const over = () => this.#round !== round || round.state === "carrying";
    try {
      const t0 = Date.now();
      let t1 = t0;
      for (const [i, patience] of PATIENCE.entries()) {
        const box = await this.#o.cloud.copy(round.moment!, "try").catch((e: Error) => {
          this.#o.places.give();
          throw e;
        });
        t1 = Date.now();
        // Until it is in the round it is ours alone to clear away, and from then on it is the round's.
        if (over()) return void (await this.#gone(box));
        p.box = box;
        const s = (p.screen = this.#screen(box));
        // Both sizes from the start, whoever looks: a copy fetches its memory as it touches it, and nothing in it moves meanwhile. After three
        // pictures it has all it needs, and only then does anybody get it. Before, the first press of a round was often lost on them.
        s.layers(true, true);
        s.on("slip", (why) => this.#o.log(`round: place ${p.n} picked up and then ${why}: dialled again`));
        const came = await new Promise<boolean>((ok) => {
          const late = setTimeout(() => ok(false), patience);
          const on = () => ok(true);
          s.once("up", () => (clearTimeout(late), setTimeout(on, WARM_MS)));
          let n = 0;
          s.on("picture", (q) => q.layer === FULL && ++n === 3 && on());
        });
        if (over()) return;
        if (came) break;
        this.#o.log(`round: place ${p.n} shows nothing after ${patience} ms (${s.trouble})`);
        // Now and then a copy starts without its network. It is taken out, and another made from the same moment.
        s.close();
        delete p.box;
        delete p.screen;
        const gone = this.#gone(box);
        if (i === PATIENCE.length - 1) throw new Error("no picture");
        // The new one starts at once if there is a place for it, and otherwise in the place the dead one leaves.
        if (this.#o.places.free < 1) await gone;
        if (over()) return;
        if (this.#o.places.free < 1) throw new Error("no place for another");
        this.#o.places.take(1);
      }
      const s = p.screen!;
      if (over()) return;
      p.state = "live";
      // Whoever asked for the round has a copy without sitting down at one. The others were copied from under a hand, and have none yet.
      if (p.who) this.#hand(s, p.who);
      else s.hand(this.#warm.colour, false, this.#warm.name);
      this.#o.log(`round: place ${p.n} copied in ${t1 - t0} ms, ready ${Date.now() - t1} ms later`);
      s.removeAllListeners("slip"), s.removeAllListeners("picture");
      this.#listen(s);
    } catch (e) {
      if (over()) return;
      p.state = "lost";
      const who = p.who;
      delete p.who;
      // Whoever it was for has another, if there is one.
      const other = who && round.places.find((q) => q.state !== "lost" && !q.who);
      if (other) {
        other.who = who;
        if (other.state === "live") this.#hand(other.screen, who);
      }
      this.#o.log(`round: place ${p.n} lost, ${(e as Error).message}`);
    }
    this.#aim();
    this.tell();
  }

  /** Sit down at a free copy. One each. */
  sit(id: string, n: number): void {
    const r = this.#round;
    if (!r || r.state !== "trying" || !this.people.has(id) || !this.#welcome(id)) return;
    const free = (q: Place | undefined) => q?.state === "live" && !q.who;
    let p = r.places[n - 1];
    // Somebody was quicker: the next free one will do, unless they have one already.
    if (p?.who && p.who !== id && !r.places.some((q) => q.who === id)) p = r.places.find(free);
    if (!p || !free(p)) return;
    for (const q of r.places)
      if (q.who === id) this.#rises(q, id);
    this.#own(id);
    p.who = id;
    this.#hand(p.screen, id);
    this.#aim();
    this.tell();
  }

  /** No two people who play at once have the same colour. Whoever comes second takes a free one, before anybody sees their hand. */
  #own(id: string): void {
    const p = this.people.get(id);
    const all = this.#round ? this.#round.places.map((q) => q.who) : this.pads.held.map((h) => h?.ticket.person);
    const others = all.flatMap((o) => (o && o !== id && this.people.get(o)) || []);
    if (!p || !others.some((o) => o.colour === p.colour)) return;
    const taken = new Set(others.map((o) => o.colour));
    Object.assign(p, face([...this.people.values()].filter((o) => o !== p), p.given, taken));
  }

  /** The seat keeps the colour of whoever sat in it last. */
  #warmth(id: string): void {
    const p = this.people.get(id);
    if (p) this.#warm = { name: p.name, colour: p.colour };
  }

  /** What is drawn takes on the colour of whoever draws it, and a win is called by their name. */
  #hand(s: Screen | undefined, id: string): void {
    const p = this.people.get(id);
    if (s && p) s.hand(p.colour, true, p.name);
  }
  /** Somebody gets up from a copy: nothing stays pressed, and it is nobody's again. */
  #rises(q: { who?: string; screen?: Screen }, id: string): void {
    delete q.who;
    q.screen?.letGo();
    const p = this.people.get(id) ?? this.#warm;
    q.screen?.hand(p.colour, false, p.name);
  }
  /** The computer knows whether anybody has its mouse, and who had it last: what they set going may still win.
   *  What runs on it may do something of its own while nobody has. */
  #seated(): void {
    this.noted();
    if (this.together)
      return this.pads.held.forEach((h, port) => {
        const p = h && this.people.get(h.ticket.person);
        if (p) this.#main?.screen.who(port, p.colour, true, p.name);
      });
    const seat = this.turns.seat;
    if (seat.state === "held") this.#hand(this.#main?.screen, seat.ticket.person);
    else this.#main?.screen.hand(this.#warm.colour, false, this.#warm.name);
  }

  /** What the note says, for a game that shows it. */
  noted(): void {
    this.#main?.screen.note(this.#o.note?.() ?? "");
  }

  /** Carry on from this copy. 0 goes back to the original. */
  async pick(by: string, n: number): Promise<void> {
    const r = this.#round;
    if (!r || r.by !== by || (r.state !== "trying" && r.state !== "choosing")) return;
    const p = r.places[n - 1];
    if (n !== 0 && p?.state !== "live") return;
    await this.#endRound(p);
  }

  async #endRound(winner: Place | undefined): Promise<void> {
    const r = this.#round;
    if (!r || r.state === "carrying") return;
    r.state = "carrying";
    const cloud = this.#o.cloud;
    const gone: Box[] = [];
    if (winner?.box && winner.screen && this.#main) {
      const old = this.#main;
      winner.screen.letGo();
      this.#round = undefined;
      if (winner.who) this.#warmth(winner.who);
      this.#use({ box: winner.box, screen: winner.screen });
      // If we went down at any point in here, open() would still find the right one.
      await cloud.name(winner.box, `${this.#o.tag}-next`).catch(() => {});
      await cloud.name(old.box, "old").catch(() => {});
      await cloud.name(winner.box, this.#o.tag).catch((e: Error) => this.#o.log(`round: could not name the winner, ${e.message}`));
      old.screen.close();
      this.#air?.gone(old.screen);
      gone.push(old.box);
      this.#o.log(`round: carrying on from place ${winner.n}`);
    } else {
      if (this.#main) {
        await cloud.still(this.#main.box, false).catch(() => {});
        this.#main.screen.still(false);
      }
      this.#round = undefined;
      this.#main?.screen.refresh(FULL);
      this.#o.log("round: back to the original");
    }
    for (const p of r.places)
      if (p !== winner) {
        p.screen?.close();
        if (p.screen) this.#air?.gone(p.screen);
        if (p.box) gone.push(p.box);
      }
    this.#aim();
    this.#o.used?.(winner?.who ?? "");
    this.turns.pause(this.#seatShut || !!this.#round); // the next one may have begun already
    const out = Promise.all(gone.map((b) => this.#gone(b)));
    this.#seated();
    await out;
    this.tell();
    if (r.moment) await cloud.forget(r.moment).catch(() => {});
  }

  /** Removes the computer we have just left. Not under our name any more, so that nobody can take it for the one in use. */
  async #away(box: Box): Promise<void> {
    await this.#o.cloud.name(box, "old").catch(() => {});
    for (let i = 0; i < 6; i++) {
      try {
        return await this.#o.cloud.drop(box);
      } catch (e) {
        this.#o.log(`could not remove ${box.id}: ${(e as Error).message}`);
        await new Promise((ok) => setTimeout(ok, 1000 * 2 ** i));
      }
    }
  }

  /** Removes a copy, and only then lets its place go to somebody else. */
  async #gone(box: Box): Promise<void> {
    // Once each: a place given back twice would let one more in than there is room for.
    if (this.#going.has(box)) return;
    this.#going.add(box);
    this.#leaving++;
    for (let i = 0; i < 6; i++) {
      try {
        await this.#o.cloud.drop(box);
        if (!i) this.#leaving--;
        return this.#o.places.give();
      } catch (e) {
        if (!i) this.#leaving--; // no longer soon
        this.#o.log(`could not remove ${box.id}: ${(e as Error).message}`);
        await new Promise((ok) => setTimeout(ok, 1000 * 2 ** i));
      }
    }
  }

  // ---- people ----

  /** `id` is a secret between us and that browser. */
  join(page: Page, id: string = randomUUID(), given?: string, from = "", quiet = false, sure = false): Person | "full" | "out" {
    // Only an account with Twitch says who somebody is. One of ours is a button away, so whoever was removed would be back at once.
    if (this.isOut(id) || (id !== this.#o.owner && !quiet && !/^tw:\d+$/.test(id) && this.isOut(from))) return "out";
    let p = this.people.get(id);
    if (!p) {
      // Only those who are here count, and there is always room for whoever it belongs to and whoever has paid.
      if (id !== this.#o.owner && !sure && !this.owed(id) && [...this.people.values()].filter((x) => x.pages.size && !x.quiet === !quiet).length >= (quiet ? QUIET_MAX : PEOPLE_MAX)) return "full";
      const seen = [...this.people.values()].filter((x) => !x.quiet);
      p = { id, n: ++this.#n, ...(quiet ? { name: "", colour: OURS, quiet } : face(seen, given)), given, pages: new Map(), moved: false, down: new Set(), budget: INPUTS_A_SECOND, filled: Date.now(), from };
      this.people.set(id, p);
    }
    p.pages.set(page, new Map());
    this.turns.touched(id);
    this.pads.touched(id);
    // Whoever comes in hears what is here before the first picture of it.
    page.text(this.#welcome(p.id) ? JSON.stringify(this.state()) : this.#outside(p));
    this.#aim();
    this.tell();
    return p;
  }

  /** How many are here who could play, and how many only look on. */
  get here(): number {
    return [...this.people.values()].filter((p) => p.pages.size && !p.quiet).length;
  }
  get looking(): number {
    return [...this.people.values()].filter((p) => p.pages.size && p.quiet).length;
  }

  /** They go by another name from now on. */
  rename(id: string, name: string): void {
    const p = this.people.get(id);
    if (!p) return;
    p.given = name;
    p.name = face([...this.people.values()].filter((o) => o !== p && !o.quiet), name).name;
    this.tell();
  }

  left(page: Page, id: string): void {
    const p = this.people.get(id);
    if (!p) return;
    p.pages.delete(page);
    if (p.pages.size) return;
    if (p.quiet) return void (this.people.delete(id), this.tell());
    delete p.at;
    p.moved = true;
    this.turns.gone(id);
    this.pads.gone(id);
    for (const q of this.#round?.places ?? []) if (q.who === id) q.screen?.letGo();
    // For a moment they can come back as who they were. In a crowd that is only for those who have something to come back to.
    const holds = this.turns.holder() === id || this.pads.port(id) >= 0 || this.owed(id) > 0 || this.#round?.by === id || this.#round?.places.some((q) => q.who === id);
    if (!holds && this.people.size > PEOPLE_MAX) this.people.delete(id);
    else setTimeout(() => {
      const again = this.people.get(id);
      if (!again || again.pages.size) return;
      for (const q of this.#round?.places ?? []) if (q.who === id) this.#rises(q, id);
      this.people.delete(id);
      this.tell();
    }, 8_000);
    this.tell();
  }

  /** They let go of whatever they hold here, the mouse or a copy. */
  release(id: string): void {
    this.leave(id);
    for (const q of this.#round?.places ?? []) if (q.who === id) this.#rises(q, id);
    this.#aim();
    this.tell();
  }
  /** Whoever only looks on is sent away. */
  dark(): void {
    for (const p of [...this.people.values()])
      if (p.quiet) {
        for (const page of [...p.pages.keys()]) page.close();
        this.people.delete(p.id);
      }
    this.#aim();
    this.tell();
  }

  /** Was this account shown the door? */
  isOut(id: string): boolean {
    return (this.#out.get(id) ?? 0) > Date.now();
  }

  /** Out, and not back under the same name. */
  remove(by: string, n: number): void {
    if (!this.#o.owner || this.#o.owner !== by) return;
    const p = [...this.people.values()].find((x) => x.n === n);
    if (!p || p.id === by) return;
    for (const x of [p.id, p.from]) if (x) this.#out.set(x, Date.now() + OUT_MS);
    this.turns.remove(p.id);
    this.pads.remove(p.id);
    this.#best.delete(p.id);
    for (const q of this.#round?.places ?? [])
      if (q.who === p.id || q.used.has(p.id)) {
        // What they did goes with them, off the wall and off the stream, whoever sits there now.
        delete q.who;
        q.screen?.letGo();
        if (this.#round!.state === "trying" || this.#round!.state === "choosing") q.state = "lost";
      }
    // Nor is their name called any more.
    if (this.#warm.name === p.name) {
      this.#warm = { ...this.#warm, name: "" };
      if (!this.#round) this.#seated();
    }
    for (const page of p.pages.keys()) page.close();
    this.people.delete(p.id);
    this.#aim();
    this.tell();
  }

  // ---- input ----

  /** Every single input comes through here, and here is where we ask whose hand it is. */
  input(id: string, b: Buffer): void {
    const p = this.people.get(id);
    if (!p || p.quiet || !b.length) return;
    const now = Date.now();
    p.budget = Math.min(INPUTS_A_SECOND, p.budget + ((now - p.filled) * INPUTS_A_SECOND) / 1000);
    p.filled = now;
    const type = b[0]!;
    const body = b.subarray(1);
    if (type === 9) {
      if (body.length !== 5) return;
      p.at = { x: body.readInt16LE(0), y: body.readInt16LE(2), on: body[4] === 1 };
      p.moved = true;
      return;
    }
    if (type === TO_SEAT.pad) return this.#pad(p, body);
    const right = { [TO_SEAT.move]: 8, [TO_SEAT.button]: 6, [TO_SEAT.wheel]: 6, [TO_SEAT.key]: 9 }[type];
    if (body.length !== right) return;
    if (type === TO_SEAT.key && !plain(body.readUInt32LE(4))) return;
    // A button must never be left held down, so letting go of one that is down always goes through.
    const press = type === TO_SEAT.button ? `b${body[4]}` : type === TO_SEAT.key ? `k${body.readUInt32LE(4)}` : undefined;
    const down = body[type === TO_SEAT.key ? 8 : 5] !== 0;
    const letsGo = press !== undefined && !down && p.down.delete(press);
    if (press && !down && !letsGo) return;
    if (!letsGo && p.budget < 1) return;
    p.budget = Math.max(0, p.budget - 1);
    if (this.together) return this.#finger(p, type, body, down);
    const s = this.#handOf(id);
    if (!s) return;
    if (type === TO_SEAT.key ? !s.program.keys : s.program.with && !s.program.with.includes("mouse")) return;
    if (press && down) {
      if (type === TO_SEAT.button && !s.open) return;
      if (p.down.size >= 12) return;
      p.down.add(press);
    }
    const place = this.#round?.places.find((q) => q.who === id);
    if (!place) this.turns.touched(id);
    else if (type !== TO_SEAT.move) place.used.add(id);
    this.#used = true;
    this.#o.used?.(id);
    s.send(type, body);
  }

  /** Where several play at once and the game takes a mouse, each has a finger of their own. Whose it is, is ours to say, never theirs. */
  #finger(p: Person, type: number, body: Buffer, down: boolean): void {
    const port = this.pads.port(p.id);
    const s = this.#welcome(p.id) && port >= 0 ? this.#main?.screen : undefined;
    if (!s?.program.with?.includes("mouse") || (type !== TO_SEAT.move && (type !== TO_SEAT.button || body[4] !== 1))) return;
    if (type === TO_SEAT.move) p.finger = { x: body.readUInt16LE(4), y: body.readUInt16LE(6) };
    else if (down) p.down.add("b1");
    if (!p.finger) return;
    this.pads.touched(p.id);
    this.#used = true;
    this.#o.used?.(p.id);
    const b = Buffer.allocUnsafe(10);
    body.copy(b, 0, 0, 4), (b[4] = port), (b[5] = p.down.has("b1") ? 1 : 0), b.writeUInt16LE(p.finger.x, 6), b.writeUInt16LE(p.finger.y, 8);
    s.send(TO_SEAT.point, b);
  }

  /** What somebody holds down on a controller. Which one that is on the computer is ours to say, never theirs. */
  #pad(p: Person, body: Buffer): void {
    if (body.length !== 6) return;
    const { id } = p;
    const port = this.together ? this.pads.port(id) : 0;
    const s = this.together ? (this.#welcome(id) && port >= 0 ? this.#main?.screen : undefined) : this.#handOf(id);
    const held = body.readUInt16LE(4);
    if (!s || (s.program.with && !s.program.with.includes("pad")) || held > 4095) return;
    // Letting go always goes through.
    if (p.budget < 1 && held) return;
    p.budget = Math.max(0, p.budget - 1);
    const place = this.#round?.places.find((q) => q.who === id);
    if (place) place.used.add(id);
    else this.turns.touched(id), this.pads.touched(id);
    this.#used = true;
    this.#o.used?.(id);
    s.send(TO_SEAT.pad, Buffer.concat([body.subarray(0, 4), Buffer.of(port), body.subarray(4)]));
  }

  /** What the game says of itself. It may be anybody's game, so it is believed about its own points and nothing else, and it is not
   *  heard more often than people can read. */
  #news(s: Screen, what: string, text: string): void {
    const place = this.#round?.places.find((p) => p.screen === s);
    if (what === "on") {
      if (s === this.#main?.screen) this.#trouble = "";
      return this.tell();
    }
    if (what === "trouble") {
      if (place || s !== this.#main?.screen) return;
      this.#trouble = text;
      this.#o.log(`the game stopped: ${text}`);
      return this.tell();
    }
    const [port = 0, points = 0] = text.split(" ").map(Number);
    if (!Number.isInteger(port) || port < 0 || port > 7) return;
    const id = place ? place.who : this.together ? this.pads.held[port]?.ticket.person : (this.turns.holder() ?? this.#o.owner);
    const p = id && this.people.get(id);
    if (!p) return;
    if (what === "win") {
      if (Date.now() - this.#won < 2_000) return;
      this.#won = Date.now();
      const all = JSON.stringify({ t: "won", who: p.n });
      for (const x of this.people.values()) if (this.#welcome(x.id)) for (const page of x.pages.keys()) page.text(all);
      this.#air?.won(p.n);
    } else if (what === "score" && Number.isFinite(points) && Math.abs(points) < 1e12) {
      const had = this.#best.get(p.id);
      if (had && had.points >= points) return;
      if (!had && this.#best.size >= 200) return;
      this.#best.set(p.id, { name: p.name, colour: p.colour, points });
      this.tell();
    }
  }

  /** The computer this person's hand is in right now, if any. */
  #handOf(id: string): Screen | undefined {
    if (!this.#welcome(id) || this.together) return undefined;
    const r = this.#round;
    if (r) return r.state === "trying" ? r.places.find((p) => p.who === id && p.state === "live")?.screen : undefined;
    // It is the owner's computer: whenever nobody has the seat, the mouse is theirs.
    if (id === this.#o.owner && this.turns.seat.state !== "held") return this.#main?.screen;
    return this.turns.may(id) ? this.#main?.screen : undefined;
  }

  // ---- pictures ----

  /** What each page should be getting, and so what each computer needs to draw. */
  #aim(): void {
    const r = this.#round;
    const need = new Map<Screen, { full: boolean; small: boolean }>();
    const want = (s: Screen | undefined, layer: 0 | 1, into: Map<string, "whole" | "flow">, had: Map<string, "whole" | "flow">) => {
      if (!s) return;
      const k = `${s.sid}:${layer}`;
      const was = had.get(k);
      into.set(k, was ?? "whole");
      const n = need.get(s) ?? { full: false, small: false };
      if (layer === FULL) n.full = true;
      else n.small = true;
      need.set(s, n);
      if (!was) s.refresh(layer);
    };
    const open = this.#o.open?.() !== false;
    for (const p of this.people.values())
      for (const [page, had] of p.pages) {
        const now = new Map<string, "whole" | "flow">();
        if (page.blind || (!open && p.id !== this.#o.owner)) {
          p.pages.set(page, now);
          continue;
        }
        const live = r?.places.filter((x) => x.state === "live") ?? [];
        if (r && live.length) {
          for (const x of live) want(x.screen, SMALL, now, had);
          const mine = live.find((x) => x.who === p.id);
          if (mine) want(mine.screen, FULL, now, had);
        } else want(this.#main?.screen, page.small ? SMALL : FULL, now, had);
        p.pages.set(page, now);
      }
    if (this.#air) {
      const now = new Map<string, "whole" | "flow">();
      const live = r?.places.filter((x) => x.state === "live") ?? [];
      if (live.length) for (const x of live) want(x.screen, SMALL, now, this.#airGets);
      else want(this.#main?.screen, FULL, now, this.#airGets);
      this.#airGets = now;
    }
    for (const s of [this.#main?.screen, ...(r?.places.map((p) => p.screen) ?? [])]) {
      if (!s) continue;
      const n = need.get(s);
      s.layers(n?.full ?? false, n?.small ?? false);
    }
  }

  #picture(s: Screen, p: Picture): void {
    const head = Buffer.allocUnsafe(9);
    head[0] = TO_WEB.video;
    head.writeUInt16LE(s.sid & 0xffff, 1);
    head[3] = p.layer;
    head[4] = p.key ? 1 : 0;
    head.writeUInt32LE(p.seq, 5);
    const whole = Buffer.concat([head, p.data]);
    const k = `${s.sid}:${p.layer}`;
    const air = this.#airGets.get(k);
    if (this.#air && air && (p.key || air === "flow")) {
      this.#airGets.set(k, "flow");
      this.#air.picture(s, p);
    } else if (this.#air && air) s.refresh(p.layer === FULL ? FULL : SMALL);
    for (const person of this.people.values())
      for (const [page, gets] of person.pages) {
        const how = gets.get(k);
        if (!how) continue;
        if (page.waiting() > BEHIND) gets.set(k, "whole");
        else if (p.key || how === "flow") {
          gets.set(k, "flow");
          page.bytes(whole);
        } else s.refresh(p.layer === FULL ? FULL : SMALL);
      }
  }

  #sound(s: Screen, at: Buffer, b: Buffer): void {
    if (this.#airGets.has(`${s.sid}:${FULL}`)) this.#air?.sound(s, at, b);
    let whole: Buffer | undefined;
    for (const person of this.people.values())
      for (const [page, gets] of person.pages) {
        if (!gets.has(`${s.sid}:${FULL}`) || page.waiting() > BEHIND / 4) continue;
        if (!whole) {
          const head = Buffer.allocUnsafe(3);
          head[0] = TO_WEB.sound;
          head.writeUInt16LE(s.sid & 0xffff, 1);
          whole = Buffer.concat([head, b]);
        }
        page.bytes(whole);
      }
  }

  #pointers(): void {
    const moved = [...this.people.values()].filter((p) => p.moved).slice(0, 80);
    if (!moved.length) return;
    this.#air?.hands(moved.map((p) => ({ n: p.n, x: (p.at?.x ?? 0) / 8192, y: (p.at?.y ?? 0) / 8192, here: !!p.at && p.at.x !== -32768, down: p.at?.on ?? false })));
    const b = Buffer.allocUnsafe(1 + moved.length * 7);
    b[0] = TO_WEB.pointers;
    moved.forEach((p, i) => {
      const o = 1 + i * 7;
      p.moved = false;
      b.writeUInt16LE(p.n & 0xffff, o);
      b.writeInt16LE(p.at?.x ?? 0, o + 2);
      b.writeInt16LE(p.at?.y ?? 0, o + 4);
      b[o + 6] = (p.at ? 1 : 0) | (p.at?.on ? 2 : 0);
    });
    for (const p of this.people.values()) if (this.#welcome(p.id)) for (const page of p.pages.keys()) if (page.waiting() < BEHIND / 8) page.bytes(b);
  }

  /** Puts this room on the air, or takes it off. */
  onAir(a: Air | undefined): void {
    this.#air = a;
    this.whole();
  }
  /** The mixer is new and has seen nothing yet. */
  whole(): void {
    this.#airGets.clear();
    this.#aim();
  }
  /** Who may see it has changed. */
  again(): void {
    this.#aim();
    this.tell();
  }

  // ---- telling ----

  /** Everybody hears about it, once, very soon. It names everybody to everybody, so in a crowd that keeps changing it is said less
   *  often: what that costs then grows with the crowd and not with its square. A single change is still heard at once. */
  tell(): void {
    if (this.#told) return;
    this.#told = true;
    const n = this.people.size;
    const rest = n < 40 ? 0 : this.#toldAt + n * 1.5 - Date.now();
    setTimeout(() => {
      this.#told = false;
      this.#toldAt = Date.now();
      this.#air?.changed();
      const all = JSON.stringify(this.state());
      let behind = false;
      for (const p of this.people.values())
        for (const page of p.pages.keys())
          if (page.waiting() > BEHIND) behind = true;
          else page.text(this.#welcome(p.id) ? all : this.#outside(p));
      if (behind) setTimeout(() => this.tell(), 500); // whoever could not keep up hears it a little later
    }, Math.min(500, Math.max(15, rest)));
  }

  /** What somebody at a shut door is told: whose door it is. Not who is in, nor what they are doing. */
  #outside(p: Person): string {
    const { den } = (this.#o.more?.() ?? {}) as { den?: { name: string; login: string } };
    return JSON.stringify({
      t: "room", main: 0, up: false, size: { w: 1280, h: 720 }, program: { name: "", keys: false }, turn: this.turns.rules.turnMs, places: 0,
      seat: { state: "free" }, warm: { name: "", colour: OURS }, owner: 0, waits: "", line: [], people: [{ n: p.n, name: p.name, colour: p.colour }],
      den: { name: den?.name, login: den?.login, air: "off", test: false, open: false, seat: false, free: true, stays: false, cost: 0, program: "", shelf: [], awake: false, waking: false, choice: false, paid: 0 },
    });
  }

  /** The copies worth showing: those with somebody in them or something done in them, and one more to sit down at.
   *  The others wait behind, and one of them comes out when that one is taken.
   *  When there is one to choose, only those that somebody did something in: the rest are all still the moment it began with. */
  #shown(r: Round): Set<Place> {
    const here = r.places.filter((p) => p.state !== "lost");
    const all = new Set(here.filter((p) => p.used.size || (p.who && r.state !== "choosing")));
    if (r.state !== "choosing" && ![...all].some((p) => !p.who)) all.add(here.find((p) => !all.has(p))!);
    if (!all.size) all.add(here[0]!);
    all.delete(undefined!);
    return all;
  }

  state() {
    const now = Date.now();
    const n = (id: string) => this.people.get(id)?.n ?? 0;
    const s = this.turns.seat;
    const r = this.#round;
    const shown = r && this.#shown(r);
    return {
      t: "room",
      main: (this.#main?.screen.sid ?? 0) & 0xffff,
      up: this.#main?.screen.up ?? false,
      size: this.#main?.screen.size ?? { w: 1280, h: 720 },
      program: this.#about(),
      /** It has its game, and that is on. Until then there is only a dark screen. */
      on: this.#main?.screen.playing ?? false,
      trouble: this.#trouble,
      ...(this.together ? { pads: this.pads.held.map((h) => (h ? n(h.ticket.person) : 0)) } : {}),
      best: [...this.#best.values()].sort((a, b) => b.points - a.points).slice(0, 5),
      turn: this.turns.rules.turnMs,
      places: this.#share(this.#o.places.free + this.#leaving),
      seat: s.state === "free" ? { state: s.state } : { state: s.state, who: n(s.ticket.person), left: Math.max(0, s.until - now), of: s.of },
      warm: this.#warm,
      owner: this.#o.owner ? n(this.#o.owner) : 0,
      /** Somebody who paid, whose turn it is, and who is not here yet. */
      waits: s.state === "free" ? (this.line.find((t) => t.name && !n(t.person))?.name ?? "") : "",
      ...this.#o.more?.(),
      line: this.line.map((t) => n(t.person)).filter(Boolean),
      people: [...this.people.values()].filter((p) => p.pages.size && !p.quiet).map((p) => ({ n: p.n, name: p.name, colour: p.colour })),
      round: r && {
        state: r.state,
        by: n(r.by),
        left: r.until ? Math.max(0, r.until - now) : 0,
        of: r.state === "choosing" ? CHOOSE_MS : this.#o.tryMs,
        places: r.places.map((p) => ({ n: p.n, state: p.state, sid: p.state === "live" ? p.screen!.sid & 0xffff : 0, who: p.who ? n(p.who) : 0, shown: shown!.has(p) })),
      },
    };
  }

  /** What a page has to know about the game. What the computer was told of it stays between us. */
  #about() {
    const { id = "", name, hint, keys, with: hands = ["mouse"], players = 1, labels } = this.#o.program;
    return { key: id, name, hint, keys, with: hands, players, labels };
  }

  #tick(): void {
    this.turns.tick();
    this.pads.tick();
    const r = this.#round;
    const now = Date.now();
    if (r?.state === "trying" && now >= r.until) {
      for (const p of r.places) p.screen?.letGo();
      // With one copy or none that anybody did something in, there is nothing to choose.
      const used = r.places.filter((p) => p.state === "live" && p.used.size);
      if (used.length < 2) void this.#endRound(this.people.has(r.by) ? used[0] : undefined);
      else {
        r.state = "choosing";
        r.until = now + CHOOSE_MS;
        this.tell();
      }
    } else if (r?.state === "choosing" && (now >= r.until || !this.people.has(r.by))) void this.#endRound(undefined);
    this.#mind(now);
  }

  /** A computer that has gone quiet for good is replaced by a fresh one. */
  #mind(now: number): void {
    const m = this.#main;
    if (this.#round || this.turns.seat.state !== "free" || this.line.length || this.pads.held.some(Boolean)) this.#aloneSince = 0;
    else this.#aloneSince ||= now;
    if (!m || this.#round || this.#busy) return;
    // Whoever comes to the front page next finds it as we made it.
    const alone = !this.#o.owner && this.#aloneSince ? now - this.#aloneSince : 0;
    if (alone > OURS_MS && (this.#warm.colour !== OURS || this.#warm.name)) {
      this.#warm = { name: "", colour: OURS };
      this.#seated();
      this.tell();
    }
    if (alone > ANEW_MS && this.#used)
      return void this.#fresh(undefined, true).catch((e: Error) => {
        this.#o.log(`could not start over: ${e.message}`);
        this.#aloneSince = Date.now() - ANEW_MS + 15_000; // and again in a quarter of a minute
      });
    if (m.screen.up) return void (this.#downSince = 0);
    this.#downSince ||= now;
    if (now - this.#downSince < 8_000) return;
    this.#o.log("the computer stopped answering, starting over");
    this.#fresh().catch((e: Error) => {
      this.#o.log(`could not start over: ${e.message}`);
      this.#downSince = Date.now();
    });
  }

  close(): void {
    this.#clocks.forEach(clearInterval);
    for (const p of this.people.values()) for (const page of p.pages.keys()) page.close();
    this.#main?.screen.close();
    this.#round?.places.forEach((p) => p.screen?.close());
    this.#round = undefined; // whatever is still being made for it is cleared away
  }
}

/** Letters, digits, marks, and the few keys that move or erase. Nothing that can call up a menu or switch windows. */
function plain(sym: number): boolean {
  if ((sym >= 0x20 && sym <= 0x7e) || (sym >= 0xa0 && sym <= 0xff)) return true;
  return [0xff08, 0xff09, 0xff0d, 0xff51, 0xff52, 0xff53, 0xff54, 0xffe1, 0xffe2, 0xffff].includes(sym);
}
