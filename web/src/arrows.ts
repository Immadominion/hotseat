/** The small things drawn over the panes: everybody's arrows, the time that is left, and names under the copies. */
import { inkOn, LIGHT, shine } from "./colours.ts";
import type { Rect } from "./panes.ts";
import { BORDER, grown, LENGTH, SHAPE, type Spot } from "./pointer.ts";

const RIM = grown(BORDER);
export const TYPE = "Flex, system-ui, sans-serif";

export interface Arrow {
  x: number;
  y: number;
  colour: string;
  /** The colour of the arrow itself, when that is not yet the colour of its name. */
  fill?: string;
  name: string;
  down: boolean;
  /** 0 to 1 */
  seen: number;
  /** How long it is, in pixels. */
  size: number;
  /** 0 to 1: how much of its name shows. */
  tag: number;
  /** What it moves over. Its name stays inside. */
  glass?: Rect;
  /** Only the name: the arrow is the browser's own. */
  bare?: boolean;
}

function trace(c: CanvasRenderingContext2D, shape: Spot[], x: number, y: number, s: number): void {
  c.beginPath();
  shape.forEach(([a, b], i) => (i ? c.lineTo(x + a * s, y + b * s) : c.moveTo(x + a * s, y + b * s)));
  c.closePath();
}
function arrow(c: CanvasRenderingContext2D, x: number, y: number, long: number, colour: string, dpr: number, soft: number): void {
  const s = long / LENGTH;
  c.save();
  c.shadowColor = `rgb(21 22 40 / ${0.3 * soft})`;
  c.shadowBlur = 5 * dpr * soft;
  c.shadowOffsetX = 0.5 * dpr * soft;
  c.shadowOffsetY = 2.5 * dpr * soft;
  trace(c, RIM, x, y, s);
  c.fillStyle = "#fff";
  c.fill();
  c.restore();
  trace(c, SHAPE, x, y, s);
  c.fillStyle = colour;
  c.fill();
}

/** The browser moves this one itself, so it is never late. */
export function cursor(colour: string, long: number): string {
  const [w, h, x, y] = [Math.ceil(long * 0.9 + 10), Math.ceil(long + 12), 5, 4];
  const at = (dpr: number) => {
    const e = document.createElement("canvas");
    [e.width, e.height] = [w * dpr, h * dpr];
    const c = e.getContext("2d")!;
    c.scale(dpr, dpr);
    arrow(c, x, y, long, colour, dpr, 1);
    return `url(${e.toDataURL("image/png")})`;
  };
  const [one, two] = [at(1), at(2)];
  const set = `image-set(${one} 1x, ${two} 2x) ${x} ${y}, auto`;
  return CSS.supports("cursor", set) ? set : CSS.supports("cursor", `-webkit-${set}`) ? `-webkit-${set}` : `${one} ${x} ${y}, auto`;
}

export class Arrows {
  readonly canvas: HTMLCanvasElement;
  readonly c: CanvasRenderingContext2D;
  #dpr = 1;
  #clean = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.c = canvas.getContext("2d")!;
  }
  size(w: number, h: number, dpr: number): void {
    this.#dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.#clean = true;
  }
  clear(): void {
    if (this.#clean) return;
    this.c.setTransform(1, 0, 0, 1, 0, 0);
    this.c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.#clean = true;
  }
  #begin(): CanvasRenderingContext2D {
    this.#clean = false;
    this.c.setTransform(this.#dpr, 0, 0, this.#dpr, 0, 0);
    return this.c;
  }

  draw(p: Arrow): void {
    if (p.seen < 0.01) return;
    const c = this.#begin();
    c.globalAlpha = p.seen;
    if (!p.bare) arrow(c, p.x, p.y, p.size * (p.down ? 0.9 : 1), p.fill ?? p.colour, this.#dpr, p.down ? 0.5 : 1);
    if (p.tag > 0.01) this.#tag(p);
    c.globalAlpha = 1;
  }
  #tag(p: Arrow): void {
    const c = this.c;
    c.globalAlpha = p.seen * p.tag;
    c.font = `560 13px ${TYPE}`;
    const w = c.measureText(p.name).width + 18;
    const right = p.x + p.size * 0.62;
    const g = p.glass ?? { x: 0, y: 0, w: this.canvas.width / this.#dpr, h: this.canvas.height / this.#dpr };
    const x = right + w + 8 > g.x + g.w ? p.x - w - 4 : right;
    const y = Math.min(p.y + p.size * 0.92, g.y + g.h - 32);
    c.fillStyle = "#fff";
    c.beginPath();
    c.roundRect(x - 1.5, y - 1.5, w + 3, 27, 13.5);
    c.fill();
    c.fillStyle = p.colour;
    c.beginPath();
    c.roundRect(x, y, w, 24, 12);
    c.fill();
    c.fillStyle = inkOn(p.colour);
    c.textBaseline = "middle";
    c.textAlign = "left";
    c.fillText(p.name, x + 9, y + 12.7);
  }

  /** The time that is left: a line that shortens, and the number at its end. At first it is drawn from the left, as far as `drawn`.
   *  The number is ours. The line is for whoever draws the glass, or it would lie over the hands. */
  time(bar: (a: [number, number], b: [number, number], colour: string | undefined, seen: number) => void, a: [number, number], b: [number, number], left: number, text: string, colour: string, seen: number, urge: number, drawn = 1): void {
    if (drawn <= 0) return;
    const c = this.#begin();
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const end = Math.max(0, Math.min(1, left));
    const line = (from: number, to_: number, how: string | undefined) => {
      const to = Math.min(to_, drawn);
      if (to > from) bar([a[0] + dx * from, a[1] + dy * from], [a[0] + dx * to, a[1] + dy * to], how, seen);
    };
    // The number stands in the line, where the colour ends.
    const f = 13 + 6 * urge;
    let hole = 0;
    if (text) {
      c.font = `580 ${f}px ${TYPE}`;
      (c as { fontVariantNumeric?: string }).fontVariantNumeric = "tabular-nums";
      hole = (Math.max(c.measureText("00").width, c.measureText(text).width) + 20) / Math.hypot(dx, dy);
    }
    const full = end * (1 - hole);
    line(full + hole, 1, undefined);
    if (end > 0) line(0, full, shine(colour));
    if (text && drawn > full) {
      c.globalAlpha = seen * Math.min(1, (drawn - full) / hole);
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillStyle = LIGHT;
      c.fillText(text, a[0] + dx * (full + hole / 2), a[1] + dy * (full + hole / 2) + 0.5);
    }
    c.globalAlpha = 1;
  }

  /** A name under a copy, with a dot in that person's colour. Says where it ends. */
  label(x: number, y: number, text: string, colour: string | undefined, seen: number, room: number): number {
    const c = this.#begin();
    c.globalAlpha = seen;
    c.font = `500 14px ${TYPE}`;
    c.textAlign = "left";
    c.textBaseline = "middle";
    let at = x;
    if (colour) {
      c.fillStyle = shine(colour);
      c.beginPath();
      c.arc(x + 5, y, 5, 0, 7);
      c.fill();
      at += 17;
    }
    let t = text;
    while (t.length > 2 && c.measureText(t).width > room - (at - x)) t = `${t.replace(/…$/, "").slice(0, -1)}…`;
    c.fillStyle = LIGHT;
    c.fillText(t, at, y + 0.5);
    c.globalAlpha = 1;
    return at + c.measureText(t).width;
  }
}
