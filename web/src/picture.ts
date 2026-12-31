/** The picture on the front page, measured (art/scene/fit.py). Everything in pixels of the picture. */
export const SIZE: [number, number] = [1536, 1024];

/** The whole screen of the computer in it, with a page on it (site.ts). */
export const GLASS = {
  /** Where a flat screen of the same width would be. The bent one lies in it. */
  box: { x: 228.88, y: -28.1, w: 1048.05, h: 589.53 },
  /** Four by four points that say how it is bent, in widths and heights of the flat one. */
  bend: [0.0046, 0.2505, 0.3379, 0.0404, 0.6713, 0.0368, 1.0047, 0.2498, 0.0443, 0.5255, 0.3479, 0.3684, 0.6516, 0.3667, 0.9552, 0.5214, 0.0854, 0.7177, 0.3612, 0.5978, 0.6369, 0.5974, 0.9127, 0.7113, 0.1216, 0.8762, 0.3732, 0.7869, 0.6247, 0.7876, 0.8763, 0.8679],
};
/** The player on that page: the live computer. */
export const SCREEN = {
  /** The top of the frame, in the middle: the words end above it. */
  top: 8,
  box: { x: 300.16, y: 34.09, w: 683.4, h: 384.41 },
  bend: [-0.0627, 0.2468, 0.3047, 0.0274, 0.672, -0.0294, 1.0394, 0.0816, -0.0203, 0.5496, 0.3232, 0.3707, 0.6667, 0.3248, 1.0102, 0.4137, 0.0232, 0.7864, 0.3439, 0.639, 0.6647, 0.6018, 0.9854, 0.6734, 0.064, 0.986, 0.3639, 0.8654, 0.6638, 0.8354, 0.9637, 0.8923],
};

/** What moves in it, and how far around it the picture gives way. */
export const MOVES = [
  { is: "mouse", x: 990, y: 560, rx: 150, ry: 86 },
  { is: "left finger", x: 612, y: 622, rx: 60, ry: 46 },
  { is: "right finger", x: 908, y: 645, rx: 62, ry: 40 },
  { is: "left reach", x: 462, y: 722, rx: 118, ry: 112 },
  { is: "right reach", x: 1112, y: 745, rx: 118, ry: 112 },
  { is: "head", x: 754, y: 800, rx: 170, ry: 165 },
  { is: "left palm", x: 590, y: 775, rx: 80, ry: 92 },
  { is: "right palm", x: 932, y: 775, rx: 80, ry: 92 },
] as const;
