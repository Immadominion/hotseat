/** One computer's screen, sound and mouse, as seen from outside it. We dial in; it can dial nothing. */
import { EventEmitter } from "node:events";
import { connect, type Socket } from "node:net";
import type { Load, Program } from "./games.ts";
import { Cutter, FROM_SEAT, FULL, handTo, PART, SMALL, TO_SEAT, toSeat } from "./wire.ts";

export interface Picture {
  layer: number;
  key: boolean;
  /** The last input this picture could have seen. */
  seq: number;
  /** The computer's own clock, eight bytes, as they came. */
  at: Buffer;
  /** H.264, Annex B. */
  data: Buffer;
}

interface Events {
  up: [];
  down: [];
  picture: [Picture];
  /** When, by the computer's own clock, and one Opus packet. */
  sound: [Buffer, Buffer];
  /** What the game itself has to say: that it is on, why it stopped, who won, how many points somebody has. */
  news: [string, string];
  /** The line was open and dead, so we dialled again. Says where it had got to. */
  slip: [string];
}

const REFRESH_EVERY = 200;
/** How long a computer may take to say hello, to show its first picture, and to say nothing at all. */
const HELLO_MS = 400;
/** Twice as long each time it has not, up to this many times: a busy one would otherwise be hung up on for ever, just before it speaks. */
const PATIENCE = 8;
const PICTURE_MS = 2_000;
const QUIET_MS = 4_000;
/** What a computer may say in a second: many times what any of them needs. Somebody may have got at the program inside, and one that
 *  never stops talking would slow the server for everybody. */
const SAYS = 1_200;
const BYTES = 8_000_000;
/** And at once, when it has been held still and catches up. */
const BURST = 3;

export class Screen extends EventEmitter<Events> {
  /** Names this screen to browsers. Never used twice. */
  readonly sid: number;
  readonly host: string;
  /** What runs in there, and with it what may be done to it. */
  readonly program: Program;
  readonly port: number;
  size = { w: 1280, h: 720 };
  up = false;
  #sock: Socket | undefined;
  #closed = false;
  #knocks = 0;
  #mask = 1;
  #asked = [0, 0];
  #owed: [NodeJS.Timeout | undefined, NodeJS.Timeout | undefined] = [undefined, undefined];
  /** When it picked up, whether it has said hello, and when we last heard anything. */
  #since = 0;
  #hello = false;
  /** Has it been given its game, and is that on? Until then it shows a quiet dark screen. */
  playing = false;
  #giving = false;
  #heardAt = 0;
  #waits = false;
  /** How the last knock ended, for the log. */
  #answer = "";
  #patience = 1;
  #says = SAYS * BURST;
  #bytes = BYTES * BURST;
  #filled = Date.now();
  #loud = false;
  #watch = setInterval(() => this.#look(Date.now()), 200);
  static #next = 1;

  constructor(host: string, program: Program, port = 7000) {
    super();
    this.host = host;
    this.program = program;
    this.port = port;
    this.sid = Screen.#next++;
    this.#dial();
  }

  /** Where the pointer in there is, as it was last sent. Not known until somebody has moved it over this very line. */
  #at: { x: number; y: number } | undefined;

  /** May a button go down where the pointer is now? Not where its program has a menu that would end what everybody has built. */
  get open(): boolean {
    const { shut } = this.program;
    if (!shut) return true;
    if (!this.#at) return false;
    // To the pixel as the seat works it out.
    const on = (v: number, size: number) => Math.floor((v * (size - 1) + 32767) / 65535);
    const [x, y] = [on(this.#at.x, this.size.w), on(this.#at.y, this.size.h)];
    return !shut.some(([l, t, w, h]) => x >= l && x <= l + w && y >= t && y <= t + h);
  }

  get trouble(): string {
    return `${this.#knocks} knocks, ${this.#answer || "picked up"}`;
  }

  #dial(): void {
    if (this.#closed) return;
    const s = connect({ host: this.host, port: this.port, noDelay: true });
    this.#sock = s;
    const cut = new Cutter();
    // A copy that has only just woken loses the first knock, so knock again soon rather than wait on it.
    const slow = setTimeout(() => ((this.#answer = "no answer"), s.destroy()), 30 + 15 * Math.min(this.#knocks++, 20));
    s.on("connect", () => {
      clearTimeout(slow);
      this.#since = this.#heardAt = Date.now();
      this.#hello = false;
      s.write(toSeat(TO_SEAT.layers, Uint8Array.of(this.#mask)));
    });
    s.on("data", (chunk) => {
      const now = (this.#heardAt = Date.now());
      this.#says = Math.min(SAYS * BURST, this.#says + ((now - this.#filled) * SAYS) / 1000);
      this.#bytes = Math.min(BYTES * BURST, this.#bytes + ((now - this.#filled) * BYTES) / 1000) - chunk.length;
      this.#filled = now;
      try {
        for (const m of cut.feed(chunk)) {
          if (--this.#says < 0 || this.#bytes < 0) throw new Error("too much");
          this.#heard(m.type, m.body);
        }
      } catch (e) {
        if (!this.#loud && (e as Error).message === "too much") (this.#loud = true), this.emit("slip", "said too much");
        s.destroy();
      }
    });
    s.on("error", (e: NodeJS.ErrnoException) => (this.#answer = e.code ?? e.message));
    s.on("close", () => {
      clearTimeout(slow);
      if (this.#sock !== s) return;
      this.#sock = undefined;
      this.#at = undefined; // the last moves may never have arrived
      if (this.up) {
        this.up = false;
        this.emit("down");
      }
      if (!this.#closed) setTimeout(() => this.#dial(), this.#says < 0 || this.#bytes < 0 ? 1_000 : 10);
    });
  }

  /** A copy that is only just waking can pick up and then lose the line without either end being told. So can one that has
   *  stopped. Neither says so: it is the silence that tells. */
  #look(now: number): void {
    const s = this.#sock;
    if (!s || s.connecting || this.#waits) return;
    const quiet = now - this.#heardAt;
    const why =
      !this.#hello && now - this.#since > HELLO_MS * this.#patience ? "no hello"
      : this.#hello && !this.up && this.#mask && now - this.#since > PICTURE_MS * Math.min(2, this.#patience) ? "no picture"
      : quiet > QUIET_MS ? "silence"
      : "";
    if (why) {
      if (why !== "silence") this.#patience = Math.min(PATIENCE, this.#patience * 2);
      this.emit("slip", why);
      s.destroy();
    } else if (quiet > 1_000) this.send(TO_SEAT.ping, Uint8Array.of(1));
  }

  /** While the computer is held still it cannot answer, and nothing is wrong. */
  still(on: boolean): void {
    this.#waits = on;
    this.#since = this.#heardAt = Date.now();
  }

  #heard(type: number, b: Buffer): void {
    if (type === FROM_SEAT.video) {
      this.#alive();
      this.emit("picture", { layer: b[0]!, key: b[1] === 1, seq: b.readUInt32LE(2), at: b.subarray(6, 14), data: b.subarray(14) });
    } else if (type === FROM_SEAT.sound) this.emit("sound", b.subarray(0, 8), b.subarray(8));
    else if (type === FROM_SEAT.news) {
      // Whatever plays in there wrote this, and that may be anybody's.
      const [, what, text] = /^(on|trouble|win|score) (.*)$/su.exec(b.subarray(0, 500).toString()) ?? [];
      if (what === "on" || what === "trouble") this.playing = true;
      if (what) this.emit("news", what, text!.replace(/\p{C}/gu, " ").trim().slice(0, 240));
    } else if (type === FROM_SEAT.hello) {
      this.#hello = true;
      this.#knocks = 0;
      try {
        const h = JSON.parse(b.toString()) as { w: number; h: number; loaded?: boolean };
        if (h.w > 0 && h.h > 0) this.size = { w: h.w, h: h.h };
        // One that has only just opened plays nothing yet. A copy of one that plays goes on with that, and is told nothing.
        if (h.loaded === false && this.program.load) void this.#give(this.program.load);
        else this.playing = true;
      } catch {}
      // With nobody watching no picture will come, so its word has to do.
      if (!this.#mask) this.#alive();
    }
  }

  #alive(): void {
    if (this.up) return;
    this.up = true;
    this.#patience = 1;
    this.emit("up");
  }

  async #give(load: Load): Promise<void> {
    const s = this.#sock;
    if (!s || this.#giving) return;
    this.#giving = true;
    s.once("close", () => (this.#giving = false)); // and then from the beginning, when it says hello again
    const part = (n: number, b: Uint8Array = Buffer.alloc(0)) => toSeat(TO_SEAT.game, Buffer.concat([Buffer.of(n), b]));
    s.write(part(PART.words, Buffer.from(load.cart)));
    for (const { name, bytes } of load.files?.() ?? []) {
      s.write(part(PART.file, Buffer.from(name)));
      for (let i = 0; i < bytes.length; i += 32_000) {
        // Never more on the line than it takes: somebody's hand goes over the same one.
        if (!s.write(part(PART.bytes, bytes.subarray(i, i + 32_000)))) await new Promise<void>((ok) => (s.once("drain", ok), s.once("close", ok)));
        if (s.destroyed) return;
      }
    }
    s.write(part(PART.go));
  }

  send(type: number, payload?: Uint8Array): void {
    const s = this.#sock;
    if (!s || s.connecting || !s.writable) return;
    if (s.writableLength > 256_000) return void s.destroy(); // it has stopped reading; dial again
    s.write(toSeat(type, payload));
    if (type === TO_SEAT.move && payload) {
      const b = Buffer.from(payload.buffer, payload.byteOffset, payload.byteLength);
      this.#at = { x: b.readUInt16LE(4), y: b.readUInt16LE(6) };
    }
  }

  letGo(): void {
    this.send(TO_SEAT.letgo);
  }

  /** Whose hand it is from now on, or that it is nobody's. */
  hand(colour: string, here: boolean, name = ""): void {
    this.send(TO_SEAT.hand, handTo(colour, here, name));
  }

  /** Who holds this controller, or that nobody does. */
  who(port: number, colour: string, here: boolean, name = ""): void {
    this.send(TO_SEAT.who, Buffer.concat([Buffer.of(port), handTo(colour, here, name)]));
  }

  /** What the streamer has written on the note. A game may show it. */
  note(text: string): void {
    this.send(TO_SEAT.note, Buffer.from(text));
  }

  /** Which sizes to draw. Nobody watching a size means nobody pays for it. */
  layers(full: boolean, small: boolean): void {
    const m = (full ? 1 : 0) | (small ? 2 : 0);
    if (m === this.#mask) return;
    this.#mask = m;
    this.send(TO_SEAT.layers, Uint8Array.of(m));
  }

  /** Ask for a whole picture. Many people arriving together share one. */
  refresh(layer: typeof FULL | typeof SMALL): void {
    const now = Date.now();
    const wait = this.#asked[layer]! + REFRESH_EVERY - now;
    if (wait <= 0) {
      this.#asked[layer] = now;
      this.send(TO_SEAT.refresh, Uint8Array.of(layer));
    } else
      this.#owed[layer] ??= setTimeout(() => {
        this.#owed[layer] = undefined;
        this.refresh(layer);
      }, wait);
  }

  close(): void {
    this.#closed = true;
    clearInterval(this.#watch);
    this.#sock?.destroy();
    this.#owed.forEach((t) => clearTimeout(t));
    this.removeAllListeners();
  }
}
