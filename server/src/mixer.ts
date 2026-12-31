/** One running mixer: the native program that draws, encodes and sends a stream. See mixer/mixer.cpp for the bytes. */
import { spawn, type ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import { join } from "node:path";

const HERE = join(import.meta.dirname, "../..");
const TO = { start: 1, scene: 2, picture: 3, face: 4, sound: 5, voice: 6, stop: 7, forget: 8 } as const;

const PICTURE_MAX = 2_000_000;
const SOUND_MAX = 4_000;

export interface Pulse {
  at: number;
  frames: number;
  drew: number;
  skipped: number;
  /** Thousandths of a second to make a frame: typical, and the worst of the last second. */
  ms: number;
  worst: number;
  /** Of that, the drawing. */
  draw: number;
  sent: number;
  /** Kilobytes not yet away. */
  waiting: number;
  lost: number;
  dials: number;
  live: boolean;
  jumps: number;
}
interface Events {
  live: [];
  down: [string];
  pulse: [Pulse];
  over: [boolean];
}
export interface Shape {
  w: number;
  h: number;
  fps: number;
  kbps: number;
}

export class Mixer extends EventEmitter<Events> {
  #child: ChildProcess;
  #over = false;
  get pid(): number | undefined {
    return this.#child.pid;
  }
  /** Pictures given up because the mixer could not take them in time. */
  missed = 0;

  /** `to` holds the key to somebody's channel. It goes down the pipe and nowhere else: never an argument, never a log. */
  constructor(shape: Shape, to: string) {
    super();
    const c = (this.#child = spawn(join(HERE, "mixer/mixer"), [join(HERE, "guest/fonts"), join(HERE, "mixer/art")], {
      stdio: ["pipe", "pipe", "ignore"],
      env: { PATH: process.env.PATH ?? "", OMP_NUM_THREADS: "3", OMP_WAIT_POLICY: "passive", MALLOC_ARENA_MAX: "1", MALLOC_MMAP_THRESHOLD_: "33554432", MALLOC_TRIM_THRESHOLD_: "2000000000", HOTSEAT_ANYWHERE: process.env.HOTSEAT_ANYWHERE ?? "" },
    }));
    let rest = "";
    c.stdout!.setEncoding("utf8").on("data", (s: string) => {
      const lines = (rest + s).split("\n");
      rest = lines.pop()!.slice(-4096);
      for (const l of lines) {
        try {
          const m = JSON.parse(l) as { t: string; why?: string };
          if (m.t === "live") this.emit("live");
          else if (m.t === "down") this.emit("down", m.why ?? "");
          else if (m.t === "pulse") this.emit("pulse", m as unknown as Pulse);
        } catch {}
      }
    });
    c.stdin!.on("error", () => {});
    c.on("error", () => this.#end(false));
    c.on("exit", (code) => this.#end(code === 0));
    const b = Buffer.alloc(7 + Buffer.byteLength(to));
    b.writeUInt16LE(shape.w, 0);
    b.writeUInt16LE(shape.h, 2);
    b[4] = shape.fps;
    b.writeUInt16LE(shape.kbps, 5);
    b.write(to, 7);
    this.#send(TO.start, b);
  }

  #end(well: boolean): void {
    if (this.#over) return;
    this.#over = true;
    this.emit("over", well);
  }

  #send(type: number, ...parts: Uint8Array[]): void {
    const pipe = this.#child.stdin!;
    if (this.#over || !pipe.writable) return;
    const head = Buffer.allocUnsafe(5);
    head.writeUInt32LE(1 + parts.reduce((n, p) => n + p.length, 0), 0);
    head[4] = type;
    pipe.cork();
    pipe.write(head);
    for (const p of parts) pipe.write(p);
    pipe.uncork();
  }
  /** True if this may go down. Nothing real is ever that big, and a mixer that has stopped reading must not fill our memory. */
  #room(b: Uint8Array, most: number): boolean {
    if (b.length <= most && this.#child.stdin!.writableLength < 4_000_000) return true;
    this.missed++;
    return false;
  }

  scene(b: Uint8Array): void {
    if (this.#room(b, 64_000)) this.#send(TO.scene, b);
  }
  /** `at` is the computer's own eight bytes of time. */
  picture(sid: number, at: Uint8Array, h264: Uint8Array): void {
    if (this.#room(h264, PICTURE_MAX)) this.#send(TO.picture, u16(sid), at, h264);
  }
  sound(sid: number, at: Uint8Array, opus: Uint8Array): void {
    if (this.#room(opus, SOUND_MAX)) this.#send(TO.sound, u16(sid), at, opus);
  }
  face(at: Uint8Array, h264: Uint8Array): void {
    if (this.#room(h264, PICTURE_MAX)) this.#send(TO.face, at, h264);
  }
  voice(at: Uint8Array, opus: Uint8Array): void {
    if (this.#room(opus, SOUND_MAX)) this.#send(TO.voice, at, opus);
  }
  forget(sid: number): void {
    this.#send(TO.forget, u16(sid));
  }

  async stop(): Promise<void> {
    if (this.#over) return;
    const gone = new Promise<void>((ok) => this.once("over", () => ok()));
    this.#send(TO.stop);
    const late = setTimeout(() => this.#child.kill("SIGKILL"), 8_000);
    await gone;
    clearTimeout(late);
  }
}

function u16(n: number): Buffer {
  const b = Buffer.allocUnsafe(2);
  b.writeUInt16LE(n & 0xffff);
  return b;
}
