/** The one arrow of this place: the cursor, the thing the hand holds, and everybody's pointer. Its tip is at 0,0 and it is a little over one long. */
export type Spot = [number, number];
export const SHAPE: Spot[] = [[0, 0], [0, 1], [0.27, 0.76], [0.44, 1.14], [0.61, 1.065], [0.445, 0.69], [0.77, 0.69]];
export const LENGTH = 1.14;
/** How wide its white border is. */
export const BORDER = 0.085;
/** Where the hand holds it. */
export const GRIP: Spot = [0.5, 0.58];

/** The same shape, wider by `d` all round, as the solid one was made (art/hand/6-light.py). */
export function grown(d: number): Spot[] {
  const n = SHAPE.length;
  return SHAPE.map((b, i) => {
    const [a, e] = [SHAPE[(i + n - 1) % n]!, SHAPE[(i + 1) % n]!];
    const way = ([x0, y0]: Spot, [x1, y1]: Spot): Spot => [(y0 - y1) / Math.hypot(x1 - x0, y1 - y0), (x1 - x0) / Math.hypot(x1 - x0, y1 - y0)];
    const [m, o] = [way(a, b), way(b, e)];
    const k: Spot = [m[0] + o[0], m[1] + o[1]];
    const f = d / Math.max(0.35, k[0] * m[0] + k[1] * m[1]);
    return [b[0] + k[0] * f, b[1] + k[1] * f];
  });
}
