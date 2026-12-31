/** The desk as whoever sits at it sees it. The front page looks down on somebody at their computer; this is what is before their own eyes:
 *  the computer, and the few things on the desk that do something. It is a drawing with a hole where the glass is, and the glass behind
 *  it is the live computer. So the drawing always lies around the glass, and wherever the glass goes, the desk goes with it: moving
 *  the one is moving one's head. */
import type { Rect } from "./panes.ts";

/** Everything here is in pixels of the drawing (art/room/cut.py). */
const PICTURE = { w: 1536, h: 1075 };
const HOLE = { x: 286, y: 79, w: 965, h: 542.8 };

export type Thing = "games" | "invite" | "rules" | "everyone" | "robot" | "live";
export const THINGS: readonly Thing[] = ["games", "invite", "rules", "everyone", "robot", "live"];
interface Spot { x: number; y: number; w: number; h: number }
/** Where each stands on a wide desk, and how large it is there. */
const WIDE_AT: Record<Thing, Spot> = {
  games: { x: 34, y: 556, w: 284, h: 274 },
  invite: { x: 344, y: 634, w: 126, h: 217 },
  rules: { x: 522, y: 678, w: 192, h: 187 },
  everyone: { x: 806, y: 676, w: 214, h: 191 },
  robot: { x: 1050, y: 636, w: 156, h: 172 },
  live: { x: 1228, y: 592, w: 276, h: 178 },
};
/** The same on a phone, two rows of three under the computer. In parts of the page: the middle, and how wide. */
const TALL_AT: Record<Thing, [number, number, number]> = {
  games: [0.2, 0, 0.36],
  invite: [0.53, 0, 0.18],
  live: [0.82, 0, 0.32],
  rules: [0.2, 1, 0.29],
  everyone: [0.53, 1, 0.31],
  robot: [0.82, 1, 0.24],
};

export class Pov {
  readonly root: HTMLElement;
  readonly things = new Map<Thing, HTMLElement>();
  readonly #at = new Map<Thing, Spot>();
  readonly #lamp: HTMLElement;
  readonly #strip: HTMLElement;
  /** How much of the page the desk has at rest, and where it begins, in pixels of the drawing. */
  #s = 1;
  #tall = false;
  #page = { w: 0, h: 0 };
  #seen = -1;
  #where = "";

  constructor(root: HTMLElement) {
    this.root = root;
    this.#lamp = root.querySelector("#lamp")!;
    this.#strip = root.querySelector("#strip")!;
    for (const t of THINGS) this.things.set(t, root.querySelector(`#t-${t}`)!);
  }

  /** The size of the window has changed. Answers where the glass stands when nobody leans anywhere. */
  fit(w: number, h: number, tall: boolean): Rect {
    this.#page = { w, h };
    this.#tall = tall;
    this.root.classList.toggle("tall", tall);
    return tall ? this.#standing(w, h) : this.#lying(w, h);
  }

  #lying(w: number, h: number): Rect {
    // The whole width of the drawing, and no less of its height than the things need. A tall window sees less of the sides.
    const s = (this.#s = Math.max(w / PICTURE.w, Math.min(h / 940, w / 1300)));
    const [wide, high] = [w / s, h / s];
    const top = Math.min(46, Math.max(0, 872 - high));
    const down = high < 872 ? high + top - 872 : Math.min(150, (high - 872) * 0.8);
    const mid = PICTURE.w / 2;
    const near = Math.min(1, (wide - 44) / (PICTURE.w - 44));
    for (const t of THINGS) {
      const p = WIDE_AT[t];
      this.#put(t, { ...p, x: mid + (p.x + p.w / 2 - mid) * near - p.w / 2, y: p.y + down });
    }
    return this.#glass({ x: w / 2 - mid * s, y: -top * s, s });
  }

  #standing(w: number, h: number): Rect {
    const s = (this.#s = w / (HOLE.w + 44));
    const at = { x: w / 2 - (HOLE.x + HOLE.w / 2) * s, y: 74 - HOLE.y * s, s };
    const glass = this.#glass(at);
    // What is left under the computer, down to where the hands are.
    const from = glass.y + glass.h + 34;
    const row = Math.min(230, (h - from - 74) / 2);
    for (const t of THINGS) {
      const [x, down, part] = TALL_AT[t];
      const p = WIDE_AT[t];
      const k = Math.min((w * part) / p.w, (row - 46) / p.h);
      const [pw, ph] = [p.w * k, p.h * k];
      this.#put(t, { x: (w * x - pw / 2 - at.x) / s, y: (from + row * down + (row - 30 - ph) - at.y) / s, w: pw / s, h: ph / s });
    }
    return glass;
  }

  #glass(at: { x: number; y: number; s: number }): Rect {
    return { x: at.x + HOLE.x * at.s, y: at.y + HOLE.y * at.s, w: HOLE.w * at.s, h: HOLE.h * at.s };
  }
  #put(t: Thing, p: Spot): void {
    this.#at.set(t, p);
    const e = this.things.get(t)!;
    e.style.left = `${p.x}px`;
    e.style.top = `${p.y}px`;
    e.style.width = `${p.w}px`;
    e.style.height = `${p.h}px`;
  }

  /** Where the glass goes when somebody leans towards one of the things. */
  towards(t: Thing): Rect {
    const p = this.#at.get(t)!;
    const { w, h } = this.#page;
    const big = this.#tall ? Math.min((h * 0.21) / p.h, (w * 0.6) / p.w) : Math.min((h * 0.6) / p.h, (w * 0.36) / p.w, this.#s * 2.05);
    const right = p.x + p.w / 2 > PICTURE.w * 0.62;
    const [cx, cy] = this.#tall ? [w / 2, h * 0.19] : [w * (right ? 0.73 : 0.27), h * 0.52];
    let x = cx - (p.x + p.w / 2) * big;
    if (!this.#tall) x = Math.min(0, Math.max(w - PICTURE.w * big, x));
    return this.#glass({ x, y: cy - (p.y + p.h / 2) * big, s: big });
  }
  /** On which side of it there is room to write. */
  right(t: Thing): boolean {
    const p = this.#at.get(t)!;
    return p.x + p.w / 2 > PICTURE.w * 0.62;
  }

  /** Lay the desk around the glass. `seen`: 0 gone, 1 there. */
  place(glass: Rect, seen: number): void {
    if (seen !== this.#seen) {
      this.root.style.opacity = String(seen);
      this.root.classList.toggle("gone", seen < 0.01);
      this.#seen = seen;
    }
    if (seen < 0.01) return;
    const s = glass.w / HOLE.w;
    const where = `translate3d(${(glass.x - HOLE.x * s).toFixed(2)}px, ${(glass.y - HOLE.y * s).toFixed(2)}px, 0) scale(${s.toFixed(5)})`;
    if (where === this.#where) return;
    this.root.style.transform = this.#where = where;
    // On a page much wider than it is high the drawing ends before the page does. There it goes into the dark.
    this.root.classList.toggle("ends", !this.#tall && PICTURE.w * s < this.#page.w - 1);
  }
  /** Words on the desk stay as large as they are, however near one is. */
  steady(glass: Rect): void {
    this.root.style.setProperty("--s", String(glass.w / HOLE.w));
  }

  /** The one thing that comes next has the light. Nothing, and the whole desk has it. */
  light(t: Thing | undefined): void {
    this.root.dataset.lit = t ?? "";
    for (const [k, e] of this.things) e.classList.toggle("lit", k === t);
    const p = t && this.#at.get(t);
    this.#lamp.style.opacity = p ? "1" : "0";
    if (p) this.#lamp.style.transform = `translate(${p.x + p.w / 2}px, ${p.y + p.h * 0.62}px) translate(-50%, -50%)`;
  }

  /** The edge of the computer burns down while somebody has a turn. */
  time(part: number, colour: string): void {
    this.#strip.style.opacity = part > 0 ? "1" : "0";
    if (part <= 0) return;
    this.#strip.style.setProperty("--c", colour);
    (this.#strip.firstElementChild as HTMLElement).style.transform = `scaleX(${part.toFixed(4)})`;
  }
}
