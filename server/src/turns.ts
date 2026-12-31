/** Whose hand is on the mouse. Nothing here knows about sockets, screens or Twitch.
 *
 *  One person holds the seat at a time. Everybody else waits in line. A turn ends by the clock,
 *  whatever the holder's page is doing, because the clock is here and not in their page. */

export type Source = "free" | "points" | "bits" | "usdc" | "owner";

export interface Ticket {
  id: string;
  person: string;
  source: Source;
  /** Who it is for, when they have paid and are not here yet. */
  name?: string;
  /** How often they were called and did not take the mouse, and whether they have been let start again. */
  missed?: number;
  again?: boolean;
}

export type EndReason = "time" | "left" | "gone" | "taken-back" | "removed" | "idle" | "missed" | "round" | "broken";

export interface Rules {
  turnMs: number;
  /** On top of every turn: the second in which the big hand on the page brings the arrow in and lets go of it. The mouse
   *  works from the first moment, and the time everybody sees starts when the hand has let go. */
  handMs: number;
  /** How long somebody who was called has to take the mouse. */
  callMs: number;
  /** The same, for a ticket somebody paid for. */
  paidCallMs: number;
  /** A holder who stops touching anything gives way after this long, but only if somebody waits. */
  idleMs: number;
  /** A holder whose connection drops has this long to come back. */
  goneMs: number;
  /** A line that drops this soon after a paid turn began has cost them nothing. Once: or closing the page would make turns free. */
  dropMs: number;
  /** Somebody who paid is called this often. After that the turn is over and what they paid goes back. */
  calls: number;
  lineMax: number;
}

export const RULES: Rules = { turnMs: 60_000, handMs: 1_000, callMs: 10_000, paidCallMs: 45_000, idleMs: 12_000, goneMs: 5_000, dropMs: 10_000, calls: 3, lineMax: 50 };

export type Seat =
  | { state: "free" }
  /** `of`: how long they have altogether. The rules may change while somebody plays, and that turn stays as it began. */
  | { state: "called"; ticket: Ticket; until: number; of: number }
  | { state: "held"; ticket: Ticket; since: number; until: number; of: number; touched: number; goneAt?: number };

export interface Hooks {
  now(): number;
  /** Is this person here, with a page open? */
  present(person: string): boolean;
  changed(): void;
  started(ticket: Ticket): void;
  /** Always called before anybody else can start. `served` is false when they never touched the seat, and `ms` is how long they had it.
   *  When the reason is "round" or "broken", a ticket that was paid for is not over: it goes back to the front of the line.
   *  A line that dropped right at the start counts as broken too. */
  ended(ticket: Ticket, reason: EndReason, served: boolean, ms: number): void;
}

export const paid = (t: Ticket) => t.source === "points" || t.source === "bits" || t.source === "usdc";

export class Turns {
  seat: Seat = { state: "free" };
  line: Ticket[] = [];
  /** While paused nobody is called and nobody can grab. Tickets keep their place. */
  paused = false;
  readonly rules: Rules;
  readonly #h: Hooks;

  constructor(h: Hooks, rules: Partial<Rules> = {}) {
    this.#h = h;
    this.rules = { ...RULES, ...rules };
  }

  /** Ask for the mouse. If the seat is free you are called at once, and the clock starts when you take it. */
  ask(t: Ticket): "called" | "in-line" | "already" | "full" {
    if (this.seat.state !== "free" && this.seat.ticket.id === t.id) return "already";
    if (this.line.some((x) => x.id === t.id)) return "already";
    if (!paid(t)) {
      if (this.seat.state !== "free" && this.seat.ticket.person === t.person) return "already";
      if (this.line.some((x) => x.person === t.person)) return "already";
      if (this.line.length >= this.rules.lineMax) return "full";
    }
    this.#put(t);
    this.#next();
    this.#h.changed();
    return this.seat.state === "called" && this.seat.ticket.id === t.id ? "called" : "in-line";
  }

  /** Paid tickets go ahead of free ones, and never ahead of each other. */
  #put(t: Ticket): void {
    if (!paid(t)) return void this.line.push(t);
    const at = this.line.findIndex((x) => !paid(x));
    if (at < 0) this.line.push(t);
    else this.line.splice(at, 0, t);
  }

  /** The streamer says who is next. Nobody who paid is passed over. */
  first(t: Ticket): void {
    if (this.seat.state !== "free" && this.seat.ticket.person === t.person) return;
    const had = this.line.find((x) => x.person === t.person);
    this.line = this.line.filter((x) => x !== had);
    const at = this.line.findIndex((x) => !paid(x));
    this.line.splice(at < 0 ? this.line.length : at, 0, had ?? t);
    this.#next();
    this.#h.changed();
  }

  /** Somebody who was called takes the mouse. */
  take(person: string): boolean {
    if (this.seat.state !== "called" || this.seat.ticket.person !== person) return false;
    this.#start(this.seat.ticket);
    this.#h.changed();
    return true;
  }

  /** May this person's hand move the mouse right now? Every input asks. */
  may(person: string): boolean {
    const s = this.seat;
    return s.state === "held" && s.ticket.person === person && this.#h.now() < s.until;
  }

  touched(person: string): void {
    if (this.seat.state === "held" && this.seat.ticket.person === person) {
      this.seat.touched = this.#h.now();
      delete this.seat.goneAt;
    }
  }

  holder(): string | undefined {
    return this.seat.state === "held" ? this.seat.ticket.person : undefined;
  }

  /** Give up the seat, or the place in line. */
  leave(person: string): void {
    const theirs = this.seat.state !== "free" && this.seat.ticket.person === person;
    if (!theirs && !this.line.some((t) => t.person === person && !paid(t))) return;
    this.line = this.line.filter((t) => t.person !== person || paid(t));
    if (this.seat.state === "held" && this.seat.ticket.person === person) this.#end("left");
    else if (this.seat.state === "called" && this.seat.ticket.person === person) this.#end("left");
    this.#next();
    this.#h.changed();
  }

  /** Their last page closed. A holder gets a moment to come back; a free place in line does not wait. */
  gone(person: string): void {
    if (this.seat.state === "held" && this.seat.ticket.person === person) this.seat.goneAt = this.#h.now();
    this.line = this.line.filter((t) => t.person !== person || paid(t));
    this.#h.changed();
  }

  /** The owner takes the mouse back, now. */
  takeBack(reason: EndReason = "taken-back"): void {
    if (this.seat.state !== "free") this.#end(reason);
    this.#h.changed();
  }

  /** Out of the seat and out of the line. A ticket they paid for ends here too, and `ended` says so. */
  remove(person: string): void {
    const out = this.line.filter((t) => t.person === person);
    this.line = this.line.filter((t) => t.person !== person);
    if (this.seat.state !== "free" && this.seat.ticket.person === person) this.#end("removed");
    for (const t of out) this.#h.ended(t, "removed", false, 0);
    this.#next();
    this.#h.changed();
  }

  /** This one ticket is not to be had any more. Whoever has the mouse by now keeps it. */
  drop(id: string): void {
    this.line = this.line.filter((t) => t.id !== id);
    if (this.seat.state === "called" && this.seat.ticket.id === id) this.seat = { state: "free" };
    this.#next();
    this.#h.changed();
  }

  /** Every turn this person has paid for and not begun. */
  owed(person: string): number {
    const s = this.seat;
    return this.line.filter((t) => t.person === person && paid(t)).length + Number(s.state === "called" && s.ticket.person === person && paid(s.ticket));
  }

  /** The stream is over: nobody waits for a turn that will not come. */
  clear(): void {
    const all = this.line;
    this.line = [];
    if (this.seat.state !== "free") this.#end("taken-back");
    for (const t of [...all, ...this.line]) this.#h.ended(t, "removed", false, 0);
    this.line = [];
    this.#h.changed();
  }

  /** Everybody who waits, to go on waiting somewhere else. */
  moved(): Ticket[] {
    const all = this.line;
    this.line = [];
    if (this.seat.state === "called") all.unshift(this.seat.ticket), (this.seat = { state: "free" });
    return all;
  }

  pause(on: boolean): void {
    this.paused = on;
    if (!on) this.#next();
    this.#h.changed();
  }

  /** Called often. Everything that ends by the clock ends here. */
  tick(): void {
    const now = this.#h.now();
    const s = this.seat;
    let hit = false;
    if (s.state === "held") {
      let why: EndReason | undefined;
      if (now >= s.until) why = "time";
      else if (s.goneAt !== undefined && now - s.goneAt >= this.rules.goneMs) why = "gone";
      else if (!paid(s.ticket) && this.line.some((t) => this.#h.present(t.person)) && now - s.touched >= this.rules.idleMs) why = "idle";
      if (why) {
        this.#end(why);
        hit = true;
      }
    } else if (s.state === "called" && now >= s.until) {
      const t = s.ticket;
      this.seat = { state: "free" };
      hit = true;
      t.missed = (t.missed ?? 0) + 1;
      // They paid: they keep a place, but behind everybody else who did. Two who never look would otherwise take turns being called for ever.
      if (paid(t) && t.missed < this.rules.calls) this.#put(t);
      else this.#h.ended(t, "missed", false, 0);
    }
    if (this.#next() || hit) this.#h.changed();
  }

  #start(t: Ticket): void {
    const now = this.#h.now();
    this.seat = { state: "held", ticket: t, since: now, until: now + this.rules.turnMs + this.rules.handMs, of: this.rules.turnMs, touched: now };
    this.#h.started(t);
  }

  #end(reason: EndReason): void {
    const s = this.seat;
    if (s.state === "free") return;
    this.seat = { state: "free" };
    if (paid(s.ticket) && reason === "gone" && s.state === "held" && !s.ticket.again && (s.goneAt ?? Infinity) - s.since < this.rules.dropMs) {
      s.ticket.again = true;
      reason = "broken";
    }
    // It was cut short, and not by them. Whoever paid starts again as soon as the seat is back.
    if (paid(s.ticket) && (reason === "round" || reason === "broken")) this.line.unshift(s.ticket);
    this.#h.ended(s.ticket, reason, s.state === "held", s.state === "held" ? this.#h.now() - s.since : 0);
  }

  /** Call the first person in line who is here. People who paid and are not here yet keep their place. */
  #next(): boolean {
    if (this.paused || this.seat.state !== "free") return false;
    const i = this.line.findIndex((t) => this.#h.present(t.person));
    if (i < 0) return false;
    const [t] = this.line.splice(i, 1);
    const of = paid(t!) ? this.rules.paidCallMs : this.rules.callMs;
    this.seat = { state: "called", ticket: t!, until: this.#h.now() + of, of };
    return true;
  }
}
