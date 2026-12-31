/** One visitor without a browser: the same messages a page sends, and nothing drawn. For the live checks. */
import WebSocket from "ws";

export interface RoomState {
  main: number;
  up: boolean;
  seat: { state: "free" | "called" | "held"; who?: number; left?: number };
  line: number[];
  people: { n: number; name: string; colour: string }[];
  places: number;
  round?: { state: string; by: number; left: number; places: { n: number; state: string; sid: number; who: number }[] };
}

export const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

export class Person {
  readonly ws: WebSocket;
  n = 0;
  id = "";
  room: RoomState | undefined;
  /** Pictures by screen and size: how many, how many bytes, and the last. */
  pictures = new Map<string, { count: number; bytes: number; at: number; keys: number; whole: number }>();
  delays: number[] = [];
  /** Which screens our input has shown up on. */
  on = new Set<number>();
  closed: number | undefined;
  #sent = new Map<number, number>();
  /** Everybody counts from their own million, so a picture says whose input it has seen. */
  static #people = 0;
  #base = ++Person.#people * 1_000_000;
  #seq = this.#base;
  #watching: ((r: RoomState) => void)[] = [];

  constructor(url: string, id?: string) {
    this.ws = new WebSocket(url, { perMessageDeflate: false });
    this.ws.on("open", () => this.say({ t: "hello", id }));
    this.ws.on("close", (c) => (this.closed = c));
    this.ws.on("error", () => {});
    this.ws.on("message", (d: Buffer, binary) => (binary ? this.#bytes(d) : this.#text(JSON.parse(d.toString()))));
  }

  #text(m: { t: string; id?: string; n?: number }): void {
    if (m.t === "you") [this.n, this.id] = [m.n!, m.id!];
    if (m.t === "room") {
      this.room = m as unknown as RoomState;
      this.#watching.forEach((f) => f(this.room!));
    }
  }

  #bytes(b: Buffer): void {
    if (b[0] !== 1) return;
    const k = `${b.readUInt16LE(1)}:${b[3]}`;
    const seq = b.readUInt32LE(5);
    const p = this.pictures.get(k) ?? { count: 0, bytes: 0, at: 0, keys: 0, whole: 0 };
    p.count++;
    p.bytes += b.length - 9;
    p.keys += b[4]!;
    if (b[4]) p.whole = b.length - 9;
    p.at = performance.now();
    this.pictures.set(k, p);
    if (seq < this.#base || seq >= this.#base + 1_000_000) return;
    for (const [s, at] of this.#sent)
      if (s <= seq) {
        this.delays.push(p.at - at);
        this.on.add(b.readUInt16LE(1));
        this.#sent.delete(s);
      }
  }

  say(m: object): void {
    this.ws.send(JSON.stringify(m));
  }

  until(what: string, ok: (r: RoomState) => boolean, ms = 10_000): Promise<RoomState> {
    if (this.room && ok(this.room)) return Promise.resolve(this.room);
    return new Promise((yes, no) => {
      const late = setTimeout(() => no(new Error(`waited ${ms} ms for: ${what}\n${JSON.stringify(this.room)}`)), ms);
      const f = (r: RoomState) => {
        if (!ok(r)) return;
        clearTimeout(late);
        this.#watching = this.#watching.filter((x) => x !== f);
        yes(r);
      };
      this.#watching.push(f);
    });
  }

  #input(type: number, rest: number[]): void {
    const b = Buffer.alloc(5 + rest.length);
    b[0] = type;
    b.writeUInt32LE(++this.#seq, 1);
    b.set(rest, 5);
    this.#sent.set(this.#seq, performance.now());
    this.ws.send(b);
  }
  /** x and y from 0 to 1 across the glass. */
  move(x: number, y: number): void {
    const a = Math.round(x * 65535);
    const c = Math.round(y * 65535);
    this.#input(1, [a & 255, a >> 8, c & 255, c >> 8]);
  }
  /** Where their pointer is on the page. 0 to 1 is the glass. */
  hand(x: number, y: number, down = false): void {
    const b = Buffer.alloc(6);
    b[0] = 9;
    b.writeInt16LE(Math.round(x * 8192), 1);
    b.writeInt16LE(Math.round(y * 8192), 3);
    b[5] = down ? 1 : 0;
    this.ws.send(b);
  }
  button(down: boolean): void {
    this.#input(2, [1, down ? 1 : 0]);
  }
  async line(points: [number, number][], ms = 300): Promise<void> {
    this.move(...points[0]!);
    this.button(true);
    const steps = Math.max(2, Math.round(ms / 16));
    for (let i = 1; i <= steps; i++) {
      const at = (i / steps) * (points.length - 1);
      const k = Math.min(points.length - 2, Math.floor(at));
      const [a, b] = [points[k]!, points[k + 1]!];
      this.move(a[0] + (b[0] - a[0]) * (at - k), a[1] + (b[1] - a[1]) * (at - k));
      await wait(16);
    }
    this.button(false);
  }
  forgetDelays(): void {
    this.delays = [];
    this.on.clear();
    this.#sent.clear();
  }
  /** Bytes of picture so far. A screen where something happens needs far more than a pointer moving over nothing. */
  got(sid: number, layer = 0): number {
    return this.pictures.get(`${sid}:${layer}`)?.bytes ?? 0;
  }
  /** How big the last whole picture was. A blank screen is a few hundred bytes. */
  whole(sid: number, layer = 0): number {
    return this.pictures.get(`${sid}:${layer}`)?.whole ?? 0;
  }
  seen(sid: number, layer = 0): number {
    return this.pictures.get(`${sid}:${layer}`)?.count ?? 0;
  }
  leave(): void {
    this.ws.close();
  }
}

export const pct = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] ?? NaN;
