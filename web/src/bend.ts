/** How the screen of the computer in the picture lies in it: seen from above through a fisheye, so every edge is a curve.
 *  A flat screen and a bent one are the same sheet; `k` says how far it is bent, 1 as in the picture and 0 not at all. */
import { GLASS, SCREEN } from "./picture.ts";
import type { Rect } from "./panes.ts";

export type Point = [number, number];

const four = (t: number): [number, number, number, number] => {
  const s = 1 - t;
  return [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
};
/** On the sheet as it lies in the picture, in widths and heights of the flat one. */
function bent(u: number, v: number, to: number[]): Point {
  const [cu, cv] = [Math.min(1, Math.max(0, u)), Math.min(1, Math.max(0, v))];
  const [a, b] = [four(cu), four(cv)];
  let [x, y] = [u - cu, v - cv];
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 4; i++) {
      const k = a[i]! * b[j]!;
      x += to[(j * 4 + i) * 2]! * k;
      y += to[(j * 4 + i) * 2 + 1]! * k;
    }
  return [x, y];
}
/** Where a place on a pane, 0 to 1 across and down, is on the page. */
export function onPage(r: Rect, k: number, u: number, v: number, to = SCREEN.bend): Point {
  if (k <= 0) return [r.x + u * r.w, r.y + v * r.h];
  const [x, y] = bent(u, v, to);
  return [r.x + (u + (x - u) * k) * r.w, r.y + (v + (y - v) * k) * r.h];
}
/** And back: which place on the pane a place on the page is. */
export function onPane(r: Rect, k: number, x: number, y: number): Point {
  let [u, v] = [(x - r.x) / r.w, (y - r.y) / r.h];
  if (k <= 0) return [u, v];
  const [tx, ty] = [x, y];
  // The bend is gentle enough that going back by what is left over gets there in a few steps.
  for (let i = 0; i < 12; i++) {
    const [px, py] = onPage(r, k, u, v);
    u += ((tx - px) / r.w) * 0.8;
    v += ((ty - py) / r.h) * 0.8;
  }
  return [u, v];
}
/** Where the whole screen of the computer in the picture is, when the live one in it is here. */
export function glassOf(live: Rect): Rect {
  const s = live.w / SCREEN.box.w;
  return { x: live.x + (GLASS.box.x - SCREEN.box.x) * s, y: live.y + (GLASS.box.y - SCREEN.box.y) * s, w: GLASS.box.w * s, h: GLASS.box.h * s };
}
