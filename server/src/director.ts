/** Decides what the stream shows: which computers, where, whose colour, whose arrows. It draws nothing itself.
 *  What it says and where that stands is in web/src/onair.ts, and the panes move just as they do on the page, by the same code. */
import { generate } from "lean-qr";
import { blend, inkOn, LIGHT, rgb, shine, type Rgb } from "../../web/src/colours.ts";
import { doings, KINDS, stand, type Doing } from "../../web/src/crowd.ts";
import { beneath, beside, DESK, FACE, frameOf, GLASS, HEIGHT, many, PERI, top, WIDTH, type Item, type OnAir as Said } from "../../web/src/onair.ts";
import { behind, follow, cornerOf, Motion, shadowOf, type Rect } from "../../web/src/panes.ts";
import type { Room } from "./room.ts";

type State = ReturnType<Room["state"]>;
export interface Hand {
  n: number;
  x: number;
  y: number;
  here: boolean;
  down: boolean;
}

const HANDS_MAX = 14;
/** An arrow that lies still this long, and does not hold the mouse, is no longer shown. */
const REST_MS = 3_000;
/** How far up the desk a hand comes: the tips of the fingers, and all of it for whoever plays. */
const UP: Record<Doing | "gone", number> = { gone: -0.35, watching: 0.38, waiting: 0.56, next: 0.74, playing: 0.9 };
/** Whoever has just come is said by name for this long. */
const NEW_MS = 5_000;
const CHEER_MS = 2_400;

class Pen {
  #b = Buffer.allocUnsafe(16384);
  #at = 0;
  #room(n: number): void {
    if (this.#at + n > this.#b.length) this.#b = Buffer.concat([this.#b], this.#b.length * 2);
  }
  u8(...v: number[]): this {
    this.#room(v.length);
    for (const x of v) this.#b[this.#at++] = x;
    return this;
  }
  u16(...v: number[]): this {
    this.#room(v.length * 2);
    for (const x of v) this.#at = this.#b.writeUInt16LE(x & 0xffff, this.#at);
    return this;
  }
  f(...v: number[]): this {
    this.#room(v.length * 4);
    for (const x of v) this.#at = this.#b.writeFloatLE(x, this.#at);
    return this;
  }
  rgb(...v: Rgb[]): this {
    for (const c of v) this.u8(...c.map((x) => Math.round(x * 255)));
    return this;
  }
  text(s: string): this {
    const b = Buffer.from(s);
    return this.bytes(b.length > 200 ? Buffer.from(b.subarray(0, 200).toString().replace(/\uFFFD+$/, "")) : b);
  }
  bytes(b: Buffer): this {
    this.#room(1 + b.length);
    this.#b[this.#at++] = b.length;
    b.copy(this.#b, this.#at);
    this.#at += b.length;
    return this;
  }
  done(): Buffer {
    return this.#b.subarray(0, this.#at);
  }
}

class Computer extends Motion {
  readonly key: number;
  sid = 0;
  /** What it showed when it was copied, until its own picture arrives. */
  born = 0;
  place = 0;
  leaving = 0;
  static #next = 1;
  constructor(rect: Rect, colour: string, now: () => number) {
    super(rect, colour, now);
    this.key = Computer.#next++ & 0xffff;
  }
}

const ease = (dt: number, ms: number) => 1 - Math.exp(-dt / ms);

/** An address as a phone reads it: how many squares each way, and a bit for each. */
function code(link: string): { n: number; bits: Buffer } | undefined {
  try {
    const c = generate(link, { maxVersion: 5 });
    const bits = Buffer.alloc(Math.ceil((c.size * c.size) / 8));
    for (let y = 0; y < c.size; y++) for (let x = 0; x < c.size; x++) if (c.get(x, y)) bits[(y * c.size + x) >> 3]! |= 1 << ((y * c.size + x) & 7);
    return { n: c.size, bits };
  } catch {
    return undefined; // longer than anybody would read out
  }
}

export class Director {
  readonly w: number;
  readonly h: number;
  /** Where people go to take the mouse, as it is written. */
  readonly address: string;
  readonly #code: { n: number; bits: Buffer } | undefined;
  face = false;
  /** Everything is thought out on a picture 1920 by 1080, and this makes it fit: so much smaller, and so far from the edges. */
  readonly #u: number;
  readonly #o: [number, number];
  #now: () => number;
  #main: Computer | undefined;
  #wall: Computer[] = [];
  #state: State | undefined;
  #heard = 0;
  #last = 0;
  #hands = new Map<number, Hand & { sx: number; sy: number; seen: number; moved: number }>();
  /** The hands at the edge of the desk, those that go down again too. */
  #crowd = new Map<number, { x: number; up: number; name: string; colour: string; came: number; named: number }>();
  #seen = 0;
  #said = 0;
  #foot = 1;
  #holder = 0;
  #won: { name: string; colour: string; at: number } | undefined;

  constructor(w: number, h: number, link: string, now: () => number = () => performance.now()) {
    this.w = w;
    this.h = h;
    this.#u = Math.min(w / WIDTH, h / HEIGHT);
    this.#o = [(w - WIDTH * this.#u) / 2, (h - HEIGHT * this.#u) / 2];
    this.address = link.replace(/^https?:\/\//, "");
    this.#code = link ? code(link.includes("://") ? link : `https://${link}`) : undefined;
    this.#now = now;
  }

  /** From the picture we think in to the one we make. */
  #to(r: Rect): Rect {
    const u = this.#u;
    return { x: this.#o[0] + r.x * u, y: this.#o[1] + r.y * u, w: r.w * u, h: r.h * u };
  }
  #alone(): Rect {
    return this.#to(GLASS);
  }
  #many(n: number): Rect[] {
    return many(n, this.face).map((r) => this.#to(r));
  }

  /** Somebody won, and everybody's hands go up. */
  won(n: number): void {
    const p = this.#state?.people.find((x) => x.n === n);
    if (p) this.#won = { name: p.name, colour: p.colour, at: this.#now() };
  }

  hear(s: State): void {
    const before = this.#state;
    this.#state = s;
    this.#heard = this.#now();
    const colour = s.warm.colour;
    const main = (this.#main ??= Object.assign(new Computer(this.#alone(), colour, this.#now), { sid: s.main }));
    const r = s.round;
    if (r && !before?.round) this.#wall = [];
    if (r) {
      if (!this.#wall.length)
        this.#wall = r.places.map((p) => Object.assign(new Computer(main.rect, main.colour, this.#now), { place: p.n, born: main.sid, power: 1 }));
      for (const p of r.places) {
        const c = this.#wall[p.n - 1];
        if (!c) continue;
        c.sid = p.sid;
        c.wanted = p.state === "lost" ? 0 : 1;
        c.here = p.shown ? 1 : 0;
        if (!before?.round) c.seen = c.here;
        const who = s.people.find((x) => x.n === p.who);
        if (who) c.paint(who.colour);
      }
    } else if (before?.round) {
      const won = this.#wall.find((c) => c.sid && c.sid === s.main);
      if (won) {
        this.#main = won;
        won.dimTo = 0;
        this.#wall = this.#wall.filter((c) => c !== won);
      }
      // The one that is kept comes forward, and the others go in behind it.
      for (const c of this.#wall) (c.leaving = this.#now()), (c.dimTo = 1), c.go(behind(this.#alone()));
    }
    const m = this.#main!;
    if (!r && m.sid !== s.main) {
      m.sid = s.main;
      m.power = 0;
    }
    if (!r) (m.wanted = 1), (m.blurTo = s.up ? 0 : 1);
    m.paint(colour);
    const holder = s.seat.state === "held" ? s.seat.who! : 0;
    if (holder && holder !== this.#holder && !r) {
      const o = this.#hands.get(holder);
      m.splash(o ? Math.min(1, Math.max(0, o.x)) : 0.5, o ? Math.min(1, Math.max(0, o.y)) : 0.5);
    }
    this.#holder = holder;
    for (const n of this.#hands.keys()) if (!s.people.some((p) => p.n === n)) this.#hands.delete(n);
  }

  hands(list: Hand[]): void {
    for (const h of list) {
      const o = this.#hands.get(h.n);
      if (o) {
        if (o.seen < 0.02) (o.sx = h.x), (o.sy = h.y);
        Object.assign(o, h, { moved: this.#now() });
      } else if (this.#hands.size < 200) this.#hands.set(h.n, { ...h, sx: h.x, sy: h.y, seen: 0, moved: this.#now() });
    }
  }

  /** The next picture, as a list for the mixer. Nothing if there is nothing to show yet. */
  frame(): Buffer | undefined {
    const s = this.#state;
    if (!s || !this.#main) return undefined;
    const t = this.#now();
    const dt = Math.min(100, t - (this.#last || t));
    this.#last = t;
    const r = s.round;
    const { w: W, h: H } = this;
    if (r) {
      const on = r.places.filter((p) => p.shown);
      const at = this.#many(on.length);
      on.forEach((p, i) => this.#wall[p.n - 1]?.go(at[i]!, undefined, i * 28));
      // The others wait behind the last one, and come out from there.
      for (const p of r.places) if (!p.shown) this.#wall[p.n - 1]?.go(behind(at.at(-1) ?? this.#alone()));
    } else this.#main.go(this.#alone());
    for (const c of new Set([this.#main, ...this.#wall])) c.step(t, dt);
    this.#wall = this.#wall.filter((c) => !c.leaving || t - c.leaving < 780);
    this.#seen += (Number(this.face) - this.#seen) * ease(dt, 160);

    const one = !r && !this.#wall.length;
    // What stands beside one computer goes before many come, and comes back after them.
    this.#foot += (Number(one) - this.#foot) * ease(dt, one ? 170 : 60);
    this.#said += (Number(!!r) - this.#said) * ease(dt, r ? 170 : 60);

    const pen = new Pen();
    const tone = this.#main.tone;
    pen.u8(1).rgb(tone.hand);
    const all = r ? [...this.#wall] : [...this.#wall, this.#main];
    all.sort((a, b) => Number(a === this.#main) - Number(b === this.#main) || a.rect.w - b.rect.w);
    for (const [i, c] of all.entries()) {
      // One that stands exactly behind another is not there to be seen.
      if (c.seen < 0.004 || all.some((d, j) => j > i && Math.abs(d.rect.x - c.rect.x) + Math.abs(d.rect.y - c.rect.y) + Math.abs(d.rect.w - c.rect.w) < 0.5)) continue;
      const k = c.rect;
      const wide = k.w / this.#u;
      const place = r?.places[c.place - 1];
      // One computer has our frame. A copy has the colour of whoever plays on it.
      const frame = c === this.#main && !r ? rgb(PERI) : place && !place.who ? blend(rgb(PERI), [0.09, 0.09, 0.13], 0.55) : blend(rgb(PERI), c.tone.hand, this.#said);
      pen.u8(2).u16(c.key, c.sid, c.born).f(k.x, k.y, k.w, k.h, cornerOf(wide) * 0.45 * this.#u, frameOf(wide) * this.#u).rgb(frame);
      pen.f(c.power, c.seen, c.blur, c.dim, c.ripple.x, c.ripple.y, c.wave(t), c.leaving ? shadowOf(k, c.goal, 3 * this.#u) : shadowOf(k, all.at(-1)!.rect, this.#u));
    }
    this.#people(pen, t, dt);
    this.#point(pen, dt);
    // The face: nobody's arrow lies on it.
    if (this.#seen > 0.01) {
      const b = this.#to(FACE);
      const p = 1 - (1 - this.#seen) ** 2;
      pen.u8(6).f(b.x, b.y + (1 - p) * 40 * this.#u, b.w, b.h, 26 * this.#u, 0).rgb(rgb(PERI)).f(this.#seen);
    }
    this.#write(pen);
    this.#cheer(pen, t);
    return pen.done();
  }

  /** Everybody who is here, as a hand at the edge of the desk. */
  #people(pen: Pen, t: number, dt: number): void {
    const s = this.#state!;
    const u = this.#u;
    const cheer = !!this.#won && t - this.#won.at < CHEER_MS;
    // When many play they fill the picture, and there is only room for fingers.
    const low = s.round ? 0.5 : 1;
    const to = s.round && !this.face ? WIDTH - 40 : DESK.to;
    const here = stand(doings(s as unknown as Said), DESK.most);
    const first = !this.#crowd.size; // nobody has just come: we have
    for (const { p, x } of here) {
      const o = this.#crowd.get(p.n) ?? { x, up: UP.gone, name: p.name, colour: p.colour, came: first ? -NEW_MS : t, named: 0 };
      this.#crowd.set(p.n, Object.assign(o, { name: p.name, colour: p.colour }));
    }
    let said = -1; // where the last name stands, so that none lies on another
    for (const [n, o] of [...this.#crowd].sort((a, b) => a[1].x - b[1].x)) {
      const on = here.find(({ p }) => p.n === n);
      const doing = on?.p.doing ?? "gone";
      const k = ease(dt, doing === "gone" ? 130 : 190);
      if (on) o.x += (on.x - o.x) * ease(dt, 260);
      o.up += ((on ? (cheer ? 0.95 : UP[doing] * low) : UP.gone) - o.up) * k;
      if (!on && o.up < UP.gone + 0.03) {
        this.#crowd.delete(n);
        continue;
      }
      // They sway, whoever is next most of all. A name is said when somebody comes.
      const quick = cheer ? 5 : doing === "next" ? 3.1 : 1.15;
      const lean = Math.sin((t / 1000) * quick + n * 2.4) * (cheer ? 0.12 : doing === "next" ? 0.07 : 0.035);
      const say = !!on && !s.round && !cheer && t - o.came < NEW_MS && doing !== "playing" && o.x - said > 0.17;
      if (say) said = o.x;
      o.named += (Number(say) - o.named) * ease(dt, 140);
      const at = this.#to({ x: DESK.from + (to - DESK.from) * o.x, y: HEIGHT - o.up * DESK.wide, w: DESK.wide, h: 0 });
      pen.u8(7).f(at.x, at.y, at.w, lean, 1).u8(n % KINDS).rgb(rgb(shine(o.colour))).f(o.named).text(o.name);
    }
    if (this.#crowd.size > 40) this.#crowd.clear();
  }

  /** Whose turn it is, how long is left, and where to join in. */
  #write(pen: Pen): void {
    const s = this.#state!;
    const said = s as unknown as Said;
    const u = this.#u;
    const gone = this.#now() - this.#heard;
    const who = (n: number | undefined) => s.people.find((p) => p.n === n);
    const r = s.round;
    const words = (text: string, x: number, y: number, size: number, room: number, seen: number, how: { anchor?: number; bold?: boolean; ink?: string; dot?: string } = {}) =>
      pen.u8(4).f(x, y, size, room).u8((how.anchor ?? 0) | (how.dot ? 4 : 0) | (how.bold ? 8 : 0)).rgb(rgb(how.ink ?? LIGHT), rgb(how.dot ? shine(how.dot) : LIGHT)).f(seen).text(text);
    const line = (x0: number, y: number, x1: number, left: number, wide: number, size: number, colour: string, seen: number, text: string) =>
      pen.u8(3).f(x0, y, x1, Math.max(0, Math.min(1, left)), wide, size).rgb(rgb(shine(colour))).f(seen).text(text);
    const put = (i: Item, seen: number) => {
      const at = this.#to({ x: i.x, y: i.y, w: 0, h: 0 });
      if (i.k === "words") words(i.text, at.x, at.y, i.size * u, i.room * u, seen * (1 - (i.soft ?? 0)), i);
      else if (i.k === "line") line(at.x, at.y, at.x + i.w * u, i.left, i.wide * u, (i.size ?? 28) * u, i.colour, seen, i.text ?? "");
      else if (this.#code) pen.u8(8).f(at.x, at.y, i.size * u, seen).u8(this.#code.n).bytes(this.#code.bits);
    };
    for (const i of top(said, this.address)) put(i, i.id === "join" ? 1 : r ? this.#said : this.#foot);
    if (!r) {
      if (this.#foot > 0.01) for (const i of beside(said, gone, this.face, this.#code ? this.address : "")) put(i, this.#foot);
      return;
    }
    const left = Math.max(0, r.left - gone);
    for (const p of r.places) {
      const c = this.#wall[p.n - 1];
      if (!c) continue;
      const seen = this.#said * c.landed * c.seen; // never over another pane on the way
      if (seen < 0.01) continue;
      const k = c.rect;
      for (const i of beneath(p.n, r.state, who(p.who), { x: (k.x - this.#o[0]) / u, y: (k.y - this.#o[1]) / u, w: k.w / u, h: k.h / u }, left, r.of)) put(i, seen);
    }
  }

  /** On the lower edge of the screen, for a moment: who won. The game's own ending stays in sight. */
  #cheer(pen: Pen, t: number): void {
    const w = this.#won;
    if (!w) return;
    const age = t - w.at;
    if (age > CHEER_MS) return void (this.#won = undefined);
    const g = this.#main!.rect;
    const text = `${w.name} wins!`;
    const seen = Math.min(1, age / 140, (CHEER_MS - age) / 260);
    const size = Math.min(g.w * 0.062, (g.w * 1.45) / [...text].length) * (1 + 0.16 * Math.exp(-age / 110));
    const x = g.x + g.w / 2;
    const y = g.y + g.h * 0.975;
    pen.u8(9).f(x, y, size, g.w * 0.94, seen).rgb(rgb(w.colour), rgb(inkOn(w.colour))).text(text);
  }

  #point(pen: Pen, dt: number): void {
    const s = this.#state!;
    const u = this.#u;
    const r = s.round;
    let left = HANDS_MAX;
    const mine = (n: number) => (r ? r.places.some((p) => p.who === n) : s.seat.state === "held" && s.seat.who === n);
    // Where everybody has a finger of their own, the game shows whose is where.
    const own = (n: number) => !r && !!s.program.with?.includes("mouse") && !!s.pads?.includes(n);
    // Whoever has the mouse comes last, and so on top, and is never the one left out.
    const all = [...this.#hands.values()].sort((a, b) => Number(mine(b.n)) - Number(mine(a.n)));
    const shown: (() => void)[] = [];
    for (const o of all) {
      const p = s.people.find((x) => x.n === o.n);
      if (!p) continue;
      const place = r?.places.find((x) => x.who === o.n);
      const c = r ? this.#wall[(place?.n ?? 0) - 1] : this.#main;
      const on = follow(o, ease(dt, 45));
      const want = o.here && c && on && !own(o.n) && left > 0 && (mine(o.n) || this.#last - o.moved < REST_MS) ? (mine(o.n) ? 1 : 0.6) : 0;
      if (want) left--;
      o.seen += (want - o.seen) * ease(dt, 80);
      if (!c || o.seen < 0.01) continue;
      const g = c.rect;
      const size = Math.max(26 * u, Math.min(50 * u, g.w * 0.045)) * (mine(o.n) ? 1 : 0.8);
      shown.unshift(() => pen.u8(5).f(g.x + o.sx * g.w, g.y + o.sy * g.h, size, o.seen, g.x + g.w, g.y + g.h).u8((o.down ? 1 : 0) | (r ? 0 : 2)).rgb(rgb(p.colour)).text(p.name));
    }
    for (const draw of shown) draw();
  }
}
