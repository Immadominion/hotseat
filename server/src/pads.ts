/** Who holds which controller, in a game that several play at once. The line and the tickets are the same as for the mouse; only here
 *  there are as many seats as the game has players, and nobody is sent away while there is one free. */
import { paid, type EndReason, type Ticket } from "./turns.ts";

export interface Held {
  ticket: Ticket;
  since: number;
  touched: number;
  goneAt?: number;
}
export interface PadHooks {
  now(): number;
  present(person: string): boolean;
  changed(): void;
  /** Somebody else holds this controller from now on, or nobody. */
  given(port: number, person: string | undefined): void;
  ended(ticket: Ticket, reason: EndReason, served: boolean, ms: number): void;
}
export interface PadRules {
  /** After this long somebody gives way, if others wait. */
  turnMs: number;
  idleMs: number;
  goneMs: number;
  lineMax: number;
}

export class Pads {
  held: (Held | undefined)[] = [];
  line: Ticket[] = [];
  paused = false;
  readonly #h: PadHooks;
  readonly #r: () => PadRules;

  constructor(h: PadHooks, rules: () => PadRules) {
    this.#h = h;
    this.#r = rules;
  }

  /** So many controllers from now on. Everybody puts theirs down. Answers who had one and who waited, in that order: they go on. */
  size(n: number): Ticket[] {
    const all = [...this.held.flatMap((h) => (h ? [h.ticket] : [])), ...this.line];
    this.line = [];
    this.held.forEach((h, i) => h && this.#h.given(i, undefined));
    this.held = Array.from({ length: n }, () => undefined);
    return all;
  }
  port(person: string): number {
    return this.held.findIndex((h) => h?.ticket.person === person);
  }
  has(person: string): boolean {
    return this.port(person) >= 0 || this.line.some((t) => t.person === person);
  }
  owed(person: string): number {
    return this.line.filter((t) => t.person === person && paid(t)).length;
  }

  ask(t: Ticket): "playing" | "in-line" | "already" | "full" {
    if (this.has(t.person) && !paid(t)) return "already";
    if (!paid(t) && this.line.length >= this.#r().lineMax) return "full";
    const at = paid(t) ? this.line.findIndex((x) => !paid(x)) : -1;
    if (t.source === "owner") this.#way(t);
    else if (at < 0) this.line.push(t);
    else this.line.splice(at, 0, t);
    this.#next();
    this.#h.changed();
    return this.port(t.person) >= 0 ? "playing" : "in-line";
  }
  /** It is the streamer's room: they need not wait in it. Whoever has had theirs the longest hands it over, and is next. */
  #way(t: Ticket): void {
    if (this.held.every(Boolean)) {
      const i = this.held.reduce((k, h, j) => (paid(h!.ticket) || (k >= 0 && this.held[k]!.since <= h!.since) ? k : j), -1);
      const h = this.held[i];
      if (h) {
        this.held[i] = undefined;
        this.#h.given(i, undefined);
        const at = this.line.findIndex((x) => !paid(x));
        this.line.splice(at < 0 ? this.line.length : at, 0, h.ticket);
      }
    }
    this.line.unshift(t);
  }
  /** The streamer says who is next. */
  first(t: Ticket): void {
    if (this.port(t.person) >= 0) return;
    const had = this.line.find((x) => x.person === t.person);
    this.line = this.line.filter((x) => x !== had);
    const at = this.line.findIndex((x) => !paid(x));
    this.line.splice(at < 0 ? this.line.length : at, 0, had ?? t);
    this.#next();
    this.#h.changed();
  }
  touched(person: string): void {
    const h = this.held[this.port(person)];
    if (h) (h.touched = this.#h.now()), delete h.goneAt;
  }
  leave(person: string): void {
    this.line = this.line.filter((t) => t.person !== person || paid(t));
    const i = this.port(person);
    if (i >= 0) this.#end(i, "left");
    this.#next();
    this.#h.changed();
  }
  gone(person: string): void {
    const h = this.held[this.port(person)];
    if (h) h.goneAt = this.#h.now();
    this.line = this.line.filter((t) => t.person !== person || paid(t));
  }
  remove(person: string): void {
    const out = this.line.filter((t) => t.person === person);
    this.line = this.line.filter((t) => t.person !== person);
    const i = this.port(person);
    if (i >= 0) this.#end(i, "removed");
    for (const t of out) this.#h.ended(t, "removed", false, 0);
    this.#next();
    this.#h.changed();
  }
  /** This one ticket is not to be had any more. */
  drop(id: string): void {
    this.line = this.line.filter((t) => t.id !== id);
    this.#h.changed();
  }
  clear(): void {
    const line = this.line;
    this.line = [];
    this.held.forEach((h, i) => h && this.#end(i, "taken-back"));
    for (const t of line) this.#h.ended(t, "removed", false, 0);
    this.#h.changed();
  }
  /** While shut nobody but the owner is given one, and those who have one put it down. */
  pause(on: boolean): void {
    this.paused = on;
    if (on) this.held.forEach((h, i) => h && h.ticket.source !== "owner" && this.#end(i, "taken-back"));
    this.#next();
    this.#h.changed();
  }

  tick(): void {
    const now = this.#h.now();
    const r = this.#r();
    let hit = false;
    const waits = this.line.some((t) => this.#h.present(t.person));
    this.held.forEach((h, i) => {
      if (!h) return;
      const why: EndReason | undefined = h.goneAt !== undefined && now - h.goneAt >= r.goneMs ? "gone" : waits && !paid(h.ticket) && now - h.touched >= r.idleMs ? "idle" : undefined;
      if (why) this.#end(i, why), (hit = true);
    });
    // Somebody waits and all are taken: whoever has had theirs the longest gives way, one for each who waits.
    if (waits && !this.paused && this.held.every(Boolean)) {
      const old = this.held.map((h, i) => ({ h: h!, i })).filter(({ h }) => h.ticket.source !== "owner" && now - h.since >= r.turnMs).sort((a, b) => a.h.since - b.h.since);
      for (const { i } of old.slice(0, this.line.filter((t) => this.#h.present(t.person)).length)) this.#end(i, "time"), (hit = true);
    }
    if (this.#next() || hit) this.#h.changed();
  }

  #end(i: number, why: EndReason): void {
    const h = this.held[i];
    if (!h) return;
    this.held[i] = undefined;
    this.#h.given(i, undefined);
    // It was cut short, and not by them.
    if (paid(h.ticket) && (why === "round" || why === "broken")) this.line.unshift(h.ticket);
    this.#h.ended(h.ticket, why, true, this.#h.now() - h.since);
  }
  #next(): boolean {
    let some = false;
    for (let i = 0; i < this.held.length; i++) {
      if (this.held[i]) continue;
      const k = this.line.findIndex((t) => (!this.paused || t.source === "owner") && this.#h.present(t.person) && this.port(t.person) < 0);
      if (k < 0) break;
      const [t] = this.line.splice(k, 1);
      const now = this.#h.now();
      this.held[i] = { ticket: t!, since: now, touched: now };
      this.#h.given(i, t!.person);
      some = true;
    }
    return some;
  }
}
