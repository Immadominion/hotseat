/** Everybody brings a light: the colour of their hand, and the light that goes with it. */
export const COLOURS = [
  { name: "Blue", hex: "#143cf0", light: "#ffb48c" },
  { name: "Coral", hex: "#ff4b3a", light: "#ffc08a" },
  { name: "Marigold", hex: "#ffa800", light: "#d9ccff" },
  { name: "Leaf", hex: "#0e9f5b", light: "#ffc9d6" },
  { name: "Plum", hex: "#8a1e6b", light: "#ffd2a8" },
  { name: "Teal", hex: "#0892b0", light: "#ffd6c2" },
  { name: "Rose", hex: "#e83ca2", light: "#ffd2dc" },
  { name: "Ink", hex: "#1b2440", light: "#cdbcff" },
] as const;
export const OURS = COLOURS[0].hex;
export const INK = "#15161c";
/** What is written on the dark room. */
export const LIGHT = "#f6f2fc";

export type Rgb = [number, number, number];
export const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb;
export const hexOf = (c: Rgb): string => `#${c.map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("")}`;
export const blend = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** What one person's turn does to the room: their hand, the light from below, and the sky across from it. */
export interface Tone {
  hand: Rgb;
  light: Rgb;
  warm: Rgb;
  sky: Rgb;
}
const SKIES: Record<string, string> = { "#143cf0": "#c4e1ff", "#ff4b3a": "#ffcfc2", "#ffa800": "#ffe3a0", "#0e9f5b": "#b9edce", "#8a1e6b": "#f2c4e6", "#0892b0": "#b8ebf2", "#e83ca2": "#ffc9e6", "#1b2440": "#bccaf4" };
const WARMS: Record<string, string> = { "#143cf0": "#ffcfa8", "#ff4b3a": "#bfe3ff", "#0892b0": "#ffcfa8", "#e83ca2": "#ffdcae", "#1b2440": "#ffe08c" };
export function tone(hex: string): Tone {
  const c = COLOURS.find((x) => x.hex === hex) ?? COLOURS[0];
  return { hand: rgb(c.hex), light: rgb(c.light), warm: rgb(WARMS[c.hex] ?? c.light), sky: rgb(SKIES[c.hex]!) };
}
export const mixed = (a: Tone, b: Tone, k: number): Tone => ({ hand: blend(a.hand, b.hand, k), light: blend(a.light, b.light, k), warm: blend(a.warm, b.warm, k), sky: blend(a.sky, b.sky, k) });

const lum = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** White or ink: whichever is easier to read on this colour. */
export const inkOn = (hex: string): string => (1.05 / (lum(hex) + 0.05) >= (lum(hex) + 0.05) / (lum(INK) + 0.05) ? "#ffffff" : INK);
/** The same colour, light enough to be seen on the dark room. */
export const shine = (hex: string): string => {
  let c = rgb(hex);
  while (lum(hexOf(c)) < 0.2) c = blend(c, [0.8, 0.82, 1], 0.12);
  return hexOf(c);
};
