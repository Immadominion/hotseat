/** Where the panes of glass float and how they move. The page and the stream both use this, so they always look alike. */
import { mixed, tone, type Tone } from "./colours.ts";

/** A pane is exactly the live screen, so what is at a place on it is at that place in the computer. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** How wide a computer's screen is for its height. */
export const WIDE = 16 / 9;

/** Quick away, soft landing, never past the mark. */
export const glide = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - (1 - t) ** 4);
export const GLIDE_MS = 620;
/** The room leans towards somebody's colour in this time. */
export const LEAN_MS = 600;
/** Slow, quick, slow. */
export const lean = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** The corners of a pane this wide. */
export const cornerOf = (w: number): number => Math.max(7, Math.min(24, w * 0.0262));

export const middle = (w: number, cx: number, cy: number): Rect => ({ x: cx - w / 2, y: cy - w / WIDE / 2, w, h: w / WIDE });
/** The largest pane that fits in a box, in the middle of it. */
export function inside(b: Rect): Rect {
  const w = Math.max(16, Math.min(b.w, b.h * WIDE));
  return middle(w, b.x + b.w / 2, b.y + b.h / 2);
}
/** `n` panes side by side, as large as the box allows, with `foot` pixels under each for a name. Never one alone in a row under others,
 *  unless `only` says how many there are in each. */
export function shelf(n: number, b: Rect, gap: number, foot: number, only?: number): Rect[] {
  let best = { cols: 1, w: 0 };
  for (let cols = only ?? 1; cols <= (only ?? n); cols++) {
    if (!only && cols > 1 && n % cols === 1) continue;
    const rows = Math.ceil(n / cols);
    const w = Math.min((b.w - gap * (cols - 1)) / cols, ((b.h - gap * (rows - 1)) / rows - foot) * WIDE);
    if (w > best.w + 0.5) best = { cols, w };
  }
  const { cols, w } = best;
  const rows = Math.ceil(n / cols);
  const h = w / WIDE + foot;
  const top = b.y + (b.h - rows * h - (rows - 1) * gap) / 2;
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / cols);
    const here = row === rows - 1 ? n - row * cols : cols;
    const left = b.x + (b.w - here * w - (here - 1) * gap) / 2;
    return { x: left + (i % cols) * (w + gap), y: top + row * (h + gap), w, h: w / WIDE };
  });
}

/** How long is left, in as few signs as it takes: 48, or 2:05. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return s < 100 ? String(s) : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** How much of a shadow a pane throws. Panes on top of each other share one, and as they come apart each gets its own. */
export const shadowOf = (c: Rect, front: Rect, unit = 1) => (c === front ? 1 : Math.min(1, (Math.abs(c.x - front.x) + Math.abs(c.y - front.y) + Math.abs(c.w - front.w)) / (160 * unit)));

/** Somebody else's arrow comes after them on the glass. Off the glass it is nobody's business: it goes out where it was, and is
 *  there at once when they are back. Says whether it is on. */
export function follow(o: { x: number; y: number; sx: number; sy: number; seen: number }, k: number): boolean {
  if (o.x < 0 || o.y < 0 || o.x > 1 || o.y > 1) return false;
  if (o.seen < 0.05) k = 1;
  o.sx += (o.x - o.sx) * k;
  o.sy += (o.y - o.sy) * k;
  return true;
}

/** Where the others end when one is kept: behind it, a little smaller, so that nothing of them shows. */
export const behind = (r: Rect): Rect => ({ x: r.x + r.w * 0.06, y: r.y + r.h * 0.06, w: r.w * 0.88, h: r.h * 0.88 });

/** One pane's place, colour and light, on their way from one state to the next. */
export class Motion {
  rect: Rect;
  #from: Rect;
  #to: Rect;
  #t0 = 0;
  #ms = GLIDE_MS;
  /** 0 dark, 1 lit. */
  power = 0;
  wanted = 1;
  /** 0 gone, 1 here. */
  seen = 1;
  here = 1;
  /** 0 sharp, 1 out of focus. */
  blur = 0;
  blurTo = 0;
  dim = 0;
  dimTo = 0;
  /** 1 while it only shows itself, 0 while somebody plays: then the picture is exact. */
  gloss = 1;
  glossTo = 1;
  rippleAt = 0;
  ripple = { x: 0.5, y: 0.5 };
  colour: string;
  #was: Tone;
  #is: Tone;
  #toneAt = -1e9;
  tone: Tone;
  /** For people who asked for less motion: everything arrives at once. */
  readonly still: () => boolean;
  readonly now: () => number;
  /** 1 bent into the computer of the picture on the front page (bend.ts), 0 flat. */
  bend = 0;
  #bent: [number, number] = [0, 0];

  constructor(rect: Rect, colour: string, now: () => number, still: () => boolean = () => false) {
    this.rect = this.#from = this.#to = rect;
    this.colour = colour;
    this.now = now;
    this.still = still;
    this.#was = this.#is = this.tone = tone(colour);
  }

  get goal(): Rect {
    return this.#to;
  }
  go(to: Rect, ms = GLIDE_MS, wait = 0, bend = 0): void {
    if (Math.abs(to.x - this.#to.x) + Math.abs(to.y - this.#to.y) + Math.abs(to.w - this.#to.w) < 0.5 && bend === this.#bent[1]) return;
    this.#bent = [this.bend, bend];
    this.#from = this.rect;
    this.#to = to;
    this.#t0 = this.now() + wait;
    this.#ms = this.still() ? 1 : ms;
  }
  /** 1 where it belongs, 0 on its way. Its name and its buttons wait until it is there. */
  get landed(): number {
    const [a, b] = [this.rect, this.#to];
    return Math.max(0, 1 - (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.w - b.w)) / 24);
  }
  put(to: Rect, bend = 0): void {
    this.rect = this.#from = this.#to = to;
    this.bend = bend;
    this.#bent = [bend, bend];
  }
  paint(colour: string): void {
    if (colour === this.colour) return;
    this.#was = this.tone;
    this.#is = tone(colour);
    this.colour = colour;
    this.#toneAt = this.now();
  }
  splash(x: number, y: number): void {
    this.ripple = { x, y };
    this.rippleAt = this.now();
  }
  /** The ripple's age, 0 to 1, or -1 for none. */
  wave(t: number): number {
    const r = (t - this.rippleAt) / 900;
    return this.rippleAt && r >= 0 && r < 1 && !this.still() ? r : -1;
  }
  /** Moves on to this instant. True while there is more to come. */
  step(t: number, dt: number): boolean {
    const k = glide((t - this.#t0) / this.#ms);
    const [a, b] = [this.#from, this.#to];
    this.rect = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, w: a.w + (b.w - a.w) * k, h: a.h + (b.h - a.h) * k };
    this.bend = this.#bent[0] + (this.#bent[1] - this.#bent[0]) * k;
    const f = (t - this.#toneAt) / (this.still() ? 200 : LEAN_MS);
    this.tone = f >= 1 ? this.#is : mixed(this.#was, this.#is, lean(f));
    const s = 1 - Math.exp(-dt / 90);
    this.power += (this.wanted - this.power) * s;
    this.dim += (this.dimTo - this.dim) * s;
    this.gloss += (this.glossTo - this.gloss) * s;
    if (Math.abs(this.glossTo - this.gloss) < 0.004) this.gloss = this.glossTo;
    this.seen += (this.here - this.seen) * s;
    this.blur += (this.blurTo - this.blur) * (1 - Math.exp(-dt / 160));
    const far = (p: number, q: number) => Math.abs(p - q) > 0.004;
    return k < 1 || f < 1 || far(this.wanted, this.power) || far(this.dimTo, this.dim) || this.glossTo !== this.gloss || far(this.here, this.seen) || far(this.blurTo, this.blur) || t - this.rippleAt < 1000;
  }
}
