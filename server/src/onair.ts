/** A room that is on the air: its pictures and sounds go to a mixer, and a director says what the mixer shows. */
import { EventEmitter } from "node:events";
import { Director, type Hand } from "./director.ts";
import { Mixer, type Pulse, type Shape } from "./mixer.ts";
import type { Air, Room } from "./room.ts";
import type { Picture, Screen } from "./screen.ts";

interface Events {
  /** A picture that could not be drawn. */
  wrong: [why: string];
  live: [];
  down: [string];
  over: [];
}

export class OnAir extends EventEmitter<Events> implements Air {
  readonly director: Director;
  readonly #room: Room;
  readonly #make: () => Mixer;
  #mixer: Mixer;
  #clock: NodeJS.Timeout;
  #known = new Set<number>();
  #wrong = "";
  #last: Buffer | undefined;
  #off = false;
  #faceAt = 0;
  #falls: number[] = [];
  pulse: Pulse | undefined;
  live = false;
  get pid(): number | undefined {
    return this.#mixer.pid;
  }

  constructor(room: Room, shape: Shape, to: string, address: string) {
    super();
    this.#room = room;
    this.director = new Director(shape.w, shape.h, address);
    this.#make = () => {
      const m = new Mixer(shape, to);
      m.on("live", () => ((this.live = true), this.emit("live")));
      m.on("down", (why) => ((this.live = false), this.emit("down", why)));
      m.on("pulse", (p) => (this.pulse = p));
      m.on("over", () => {
        if (this.#off) return;
        this.live = false;
        this.emit("down", "the mixer stopped");
        // It holds nothing that cannot be sent again. But if it keeps falling over, say so and stop.
        const now = Date.now();
        this.#falls = [...this.#falls.filter((t) => now - t < 60_000), now];
        if (this.#falls.length > 4) return void this.stop();
        setTimeout(() => {
          if (this.#off) return;
          this.#mixer = this.#make();
          this.#known.clear();
          this.#last = undefined;
          room.whole();
        }, 300);
      });
      return m;
    };
    this.#mixer = this.#make();
    this.director.hear(room.state());
    room.onAir(this);
    // Twice as often as the mixer looks, so that what moves moves evenly.
    this.#clock = setInterval(() => {
      if (this.director.face && Date.now() - this.#faceAt > 3_000) this.director.face = false;
      let f: Buffer | undefined;
      try {
        f = this.director.frame();
      } catch (e) {
        // One room's picture that cannot be drawn is one picture less, never the end of the server.
        if (this.#wrong !== String(e)) this.emit("wrong", (this.#wrong = String(e)));
      }
      if (!f || (this.#last && f.equals(this.#last))) return;
      this.#last = f;
      this.#mixer.scene(f);
    }, 1000 / (shape.fps * 2));
  }

  // what the room says
  changed(): void {
    this.director.hear(this.#room.state());
  }
  hands(list: Hand[]): void {
    this.director.hands(list);
  }
  picture(s: Screen, p: Picture): void {
    this.#known.add(s.sid);
    this.#mixer.picture(s.sid, p.at, p.data);
  }
  sound(s: Screen, at: Buffer, opus: Buffer): void {
    this.#known.add(s.sid);
    this.#mixer.sound(s.sid, at, opus);
  }
  won(n: number): void {
    this.director.won(n);
  }
  gone(s: Screen): void {
    // The wall still shows its last picture for a moment.
    setTimeout(() => this.#known.delete(s.sid) && this.#mixer.forget(s.sid), 1_500);
  }

  // what the streamer's own browser sends
  face(at: Buffer, h264: Buffer): void {
    this.#faceAt = Date.now();
    this.director.face = true;
    this.#mixer.face(at, h264);
  }
  voice(at: Buffer, opus: Buffer): void {
    this.#mixer.voice(at, opus);
  }

  async stop(): Promise<void> {
    if (this.#off) return;
    this.#off = true;
    clearInterval(this.#clock);
    this.#room.onAir(undefined);
    await this.#mixer.stop();
    this.live = false;
    this.emit("over");
  }
}
