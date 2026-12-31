/** What goes out on somebody's stream, and where it stands. Thought out on a picture 1920 wide and 1080 high. The mixer's director draws
 *  it for a stream that goes through us, and the page for OBS draws the same: so both always look alike. */
import type { Crowd } from "./crowd.ts";
import { clock, shelf, type Rect } from "./panes.ts";

export const WIDTH = 1920;
export const HEIGHT = 1080;
/** The one computer, and how wide its frame is. The frame is always ours: people know the computer by it, whatever it shows. */
export const GLASS: Rect = { x: 62, y: 114, w: 1440, h: 810 };
export const FRAME = 14;
export const PERI = "#6466ed";
const HOT = "#ff5136";
/** What is beside it. */
const X = 1552;
const WIDE = 320;
const LAST = X + WIDE;
export const FACE: Rect = { x: X, y: 712, w: WIDE, h: WIDE };
/** The hands stand between here and here, and one of them is so wide. */
export const DESK = { from: 40, to: 1510, wide: 150, most: 12 };

/** The part of what a room says that this needs. */
export interface OnAir extends Crowd {
  up: boolean;
  turn: number;
  program: { name: string };
  seat: { state: string; who?: number; left?: number; of?: number };
  best?: { name: string; colour: string; points: number }[];
  round?: { state: string; by: number; places: { shown: boolean }[] };
  den?: { name: string; open: boolean; seat: boolean; goal?: string; cents?: number; free?: boolean; cost?: number; air?: string };
}

/** Something written, a line that gets shorter, or what a phone reads. `id` is the same thing from one moment to the next. */
export type Item =
  | { k: "words"; id: string; x: number; y: number; size: number; room: number; anchor: 0 | 1 | 2; bold?: boolean; soft?: number; ink?: string; dot?: string; text: string }
  | { k: "line"; id: string; x: number; y: number; w: number; left: number; wide: number; colour: string; text?: string; size?: number }
  | { k: "code"; id: string; x: number; y: number; size: number };

const cut = (s: string, n: number) => ([...s].length > n ? `${[...s].slice(0, n - 1).join("").trimEnd()}…` : s);
/** How near the end is: 0, and then up to 1 over the last five seconds. */
export const urge = (left: number) => Math.min(1, Math.max(0, (5_000 - left) / 900));

/** Many computers, one for each of `n` people. */
export const many = (n: number, face: boolean): Rect[] => shelf(n, { x: 48, y: 108, w: WIDTH - 96 - (face ? WIDE + 32 : 0), h: 868 }, 30, 74);

/** Under one of many: whose it is, and how long is left. `k` is where it is right now. */
export function beneath(n: number, state: string, who: { name: string; colour: string } | undefined, k: Rect, left: number, of: number): Item[] {
  const text = who?.name ?? (state === "freezing" ? "" : state === "choosing" ? "Nobody" : "Free");
  const all: Item[] = [{ k: "words", id: `who${n}`, x: k.x, y: k.y + k.h + 56, size: 28, room: k.w, anchor: 0, bold: true, dot: who?.colour, text }];
  if (who && state === "trying") all.push({ k: "line", id: `left${n}`, x: k.x + 4, y: k.y + k.h + 25, w: k.w - 8, left: Math.min(1, left / of), wide: 6, colour: who.colour, text: clock(left), size: 28 * (1 + 0.35 * urge(left)) });
  return all;
}
/** How wide the frame of a pane of this width is. */
export const frameOf = (w: number) => Math.max(6, (FRAME * w) / GLASS.w);

/** Over the glass: what this is all about, and where to join in. */
export function top(s: OnAir, address: string): Item[] {
  const r = s.round;
  const by = r && s.people.find((p) => p.n === r.by)?.name;
  const said = r ? (r.state === "choosing" ? `${by ?? ""} picks the one we keep.` : "Same moment, a copy each.") : s.den?.goal || s.program.name;
  const all: Item[] = [{ k: "words", id: "about", x: GLASS.x, y: 54, size: 44, room: 900, anchor: 0, bold: true, text: said }];
  if (address) all.push({ k: "words", id: "join", x: LAST, y: 54, size: 40, room: 880, anchor: 2, bold: true, text: `Join in: ${address}` });
  return all;
}

/** Beside the glass: who plays and for how long, who comes next, the best so far, and a code for whoever has a phone in their hand.
 *  `gone` is how long ago the room said all this. */
export function beside(s: OnAir, gone: number, face: boolean, address: string): Item[] {
  const all: Item[] = [];
  const d = s.den;
  const who = (n: number | undefined) => s.people.find((p) => p.n === n);
  const words = (id: string, y: number, size: number, text: string, more: Partial<Extract<Item, { k: "words" }>> = {}) => all.push({ k: "words", id, x: X, y, size, room: WIDE, anchor: 0, text, ...more });
  /** Two short lines, as large as they go. */
  const large = (a: string, b: string) => (words("large", 146, 60, a, { bold: true }), words("large2", 214, 60, b, { bold: true }), 250);
  let end = 100;
  const next = s.line.map((n) => who(n)?.name).filter(Boolean) as string[];
  const seat = s.seat;
  const p = who(seat.who);

  if (!s.up) end = large("One", "moment.");
  else if (d && !d.open) end = 100;
  else if (s.pads) {
    const on = s.pads.map(who).filter((x) => !!x);
    const free = s.pads.length - on.length;
    if (!on.length) end = large(`${free} seats`, "are free.");
    else {
      on.forEach((x, i) => words(`seat${i}`, 136 + i * 48, 34, x.name, { bold: true, dot: x.colour }));
      end = 136 + on.length * 48;
      if (free) words("free", end, 28, free === 1 ? "1 seat is free" : `${free} seats are free`, { soft: 0.3 });
      else if (next.length) words("then", end, 28, `then ${cut(next[0]!, 12)}${next.length > 1 ? ` +${next.length - 1}` : ""}`, { soft: 0.3 });
      end += 30;
    }
  } else if (seat.state === "held" && p) {
    const of = seat.of || s.turn;
    const left = Math.min(of, Math.max(0, (seat.left ?? 0) - gone));
    words("name", 136, 44, p.name, { bold: true, dot: p.colour });
    words("clock", 246, 150, clock(left), { bold: true, ink: urge(left) > 0 ? HOT : undefined });
    all.push({ k: "line", id: "time", x: X + 4, y: 336, w: WIDE - 8, left: left / of, wide: 8, colour: p.colour });
    if (next.length) words("then", 384, 28, `then ${cut(next[0]!, 12)}${next.length > 1 ? ` +${next.length - 1}` : ""}`, { soft: 0.25 });
    end = next.length ? 416 : 356;
  } else if (seat.state === "called" && p) {
    words("name", 136, 44, p.name, { bold: true, dot: p.colour });
    words("up", 192, 44, "is next.", { bold: true });
    end = 230;
  } else if (d && !d.seat) end = large(cut(d.name, 10), "is playing.");
  else {
    end = large("The mouse", "is free.");
    const live = d?.air === "live" || d?.air === "down";
    const costs = d?.cents ? `$${(d.cents / 100).toFixed(2).replace(/\.00$/, "")} a turn` : d && !d.free && d.cost && live ? `${d.cost} points a turn` : "";
    if (costs) words("costs", end + 22, 28, costs, { soft: 0.25 }), (end += 50);
  }

  // At the foot of it their face, if they show it, and the code wherever there is still room.
  const foot = face ? FACE.y - 24 : HEIGHT - 48;
  const size = face ? 200 : 264;
  const code = !!address && (!d || d.open) && foot - size - end > 20;
  if (code) {
    all.push({ k: "code", id: "code", x: X, y: foot - size, size });
    if (!face) words("scan", foot - size - 32, 30, "Scan to play", { bold: true });
  }
  const best = s.best ?? [];
  const from = Math.max(end + 44, 450);
  const rows = Math.min(best.length, 3, Math.floor(((code ? foot - size - 60 : foot) - from - 40) / 44));
  if (rows > 0) {
    words("best", from, 28, "Best so far", { soft: 0.3 });
    for (const [i, b] of best.slice(0, rows).entries()) {
      const points = b.points.toLocaleString("en");
      const y = from + 48 + i * 44;
      words(`best${i}`, y, 32, b.name, { dot: b.colour, room: WIDE - 20 - points.length * 19 });
      words(`points${i}`, y, 32, points, { x: LAST, anchor: 2, bold: true });
    }
  }
  return all;
}
