/* @name The Claw
   @hint Point, press, hold your breath
   @players 1
   @controls mouse */
(() => {
"use strict";
const W = 1280, H = 720, PI = Math.PI, TAU = PI * 2;
const { sin, cos, abs, min, max, sqrt, hypot, atan2, floor, ceil, round, random, pow, exp, sign } = Math;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t)), outC = (t) => 1 - pow(1 - clamp(t, 0, 1), 3), outB = (t) => ((t = clamp(t, 0, 1) - 1), 1 + t * t * (2.7 * t + 1.7));
const board = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c.getContext("2d"); };
const g = hotseat.canvas.getContext("2d"), me = hotseat.players[0];
const dice = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const hex = (s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
const css = (c, a) => (a === undefined ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`);
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const disc = (c, x, y, rx, ry = rx, t = 0) => { c.beginPath(); c.ellipse(x, y, rx, ry, t, 0, TAU); c.fill(); };
const poly = (c, ...p) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) i ? c.lineTo(p[i], p[i + 1]) : c.moveTo(p[0], p[1]); c.closePath(); };
const pill = (c, x, y, w, h, r) => { r = min(r, w / 2, h / 2); c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.arc(x + w - r, y + r, r, -PI / 2, 0); c.lineTo(x + w, y + h - r); c.arc(x + w - r, y + h - r, r, 0, PI / 2); c.lineTo(x + r, y + h); c.arc(x + r, y + h - r, r, PI / 2, PI); c.lineTo(x, y + r); c.arc(x + r, y + r, r, PI, PI * 1.5); c.closePath(); };
const down = (c, y0, y1, ...s) => { const q = c.createLinearGradient(0, y0, 0, y1); for (let i = 0; i < s.length; i += 2) q.addColorStop(s[i], s[i + 1]); return q; };
const across = (c, x0, x1, ...s) => { const q = c.createLinearGradient(x0, 0, x1, 0); for (let i = 0; i < s.length; i += 2) q.addColorStop(s[i], s[i + 1]); return q; };

// ---------- the family. A soft body each, drawn round (0, 0) with radius 1 ----------
const DARK = hex("#3a1d2b"), WARM = hex("#ffe9c4"), INK = "#2a141d";
/** A furry edge: the outline goes in and out in small tufts. */
const fur = (f, n, d, seed) => { const r = dice(seed), o = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, k = f(a) * (1 + (i % 2 ? -d : d) * (0.6 + r() * 0.8)); o.push(cos(a + (i % 2 ? 0.03 : 0)) * k, sin(a + (i % 2 ? 0.03 : 0)) * k); } return o; };
const egg = (w, h, low = 0) => (a) => { const c = cos(a) / w, s = sin(a) / h; return (1 / sqrt(c * c + s * s)) * (1 + low * max(0, sin(a)) * abs(cos(a))); };
const blob = (c, p) => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.fill(); };
const leaf = (c, x, y, l, w, a) => { const dx = cos(a), dy = sin(a); c.beginPath(); c.moveTo(x - dy * w * 0.6, y + dx * w * 0.6); c.quadraticCurveTo(x + dx * l * 0.55 - dy * w * 1.3, y + dy * l * 0.55 + dx * w * 1.3, x + dx * l, y + dy * l); c.quadraticCurveTo(x + dx * l * 0.55 + dy * w * 1.3, y + dy * l * 0.55 - dx * w * 1.3, x + dy * w * 0.6, y - dx * w * 0.6); c.closePath(); c.fill(); };
const both = (f) => (c, k) => { f(c, k, -1); f(c, k, 1); };
const KIND = [
  { // Mossop: a hill with horns and one tooth
    name: "Mossop", pts: 10, size: 0.98, col: hex("#7fae4b"), two: hex("#cfdc7a"), f: egg(1.0, 0.92, 0.1), eye: [0.33, -0.16, 0.21], mouth: [0.2, 0.3], tooth: 1,
    back: both((c, k, s) => { c.fillStyle = css(WARM); leaf(c, s * 0.42, -0.72, 0.52, 0.15, -PI / 2 + s * 0.34); c.fillStyle = css(mix(WARM, DARK, 0.18)); leaf(c, s * 0.45, -0.72, 0.5, 0.06, -PI / 2 + s * 0.42); }),
    mark: (c, k) => { c.fillStyle = css(k.two); disc(c, 0, 0.62, 0.62, 0.46); c.fillStyle = css(mix(k.col, DARK, 0.18)); for (const [x, y, r] of [[-0.66, -0.3, 0.12], [-0.8, 0.02, 0.08], [0.72, -0.34, 0.1], [0.5, -0.66, 0.07]]) disc(c, x, y, r); },
  },
  { // Pomelo: a long-eared peach
    name: "Pomelo", pts: 10, size: 0.94, col: hex("#f29a76"), two: hex("#ffe0c2"), f: egg(0.96, 0.96, 0.12), eye: [0.3, -0.06, 0.17], mouth: [0.24, 0.16], nose: "#7d3340", cheek: "#e8604f",
    back: both((c, k, s) => { c.fillStyle = css(k.col); leaf(c, s * 0.4, -0.7, 1.05, 0.25, -PI / 2 + s * 0.95); c.fillStyle = css(k.two); leaf(c, s * 0.5, -0.78, 0.78, 0.13, -PI / 2 + s * 0.98); }),
    mark: (c, k) => { c.fillStyle = css(k.two); disc(c, 0, 0.34, 0.46, 0.36); disc(c, 0, 0.84, 0.5, 0.3); },
  },
  { // Quill: one big eye, two feelers
    name: "Quill", pts: 10, size: 0.9, col: hex("#86bfe0"), two: hex("#e4f3f5"), f: egg(0.94, 1.0, 0.06), eye: [0, -0.14, 0.38], mouth: [0.44, 0.2], one: true, cheek: "#f08a78",
    back: both((c, k, s) => { c.strokeStyle = css(mix(k.col, DARK, 0.45)); c.lineWidth = 0.07; c.lineCap = "round"; c.beginPath(); c.moveTo(s * 0.26, -0.8); c.quadraticCurveTo(s * 0.3, -1.2, s * 0.6, -1.3); c.stroke(); c.fillStyle = css(hex("#e8502f")); disc(c, s * 0.62, -1.3, 0.15); c.fillStyle = "rgba(255,255,255,.5)"; disc(c, s * 0.58, -1.35, 0.05); }),
    mark: (c, k) => { c.fillStyle = css(k.two); for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(0, 0.62 + i * 0.16, 0.7 - i * 0.12, 0.05, 0, 0, TAU); c.fill(); } },
  },
  { // Tealeaf: an owl that is not an owl
    name: "Dumbo", pts: 10, size: 1.0, col: hex("#3f9c96"), two: hex("#d8efd4"), f: egg(0.98, 0.98, 0.14), eye: [0.31, -0.14, 0.25], mouth: [0.12, 0.13], beak: "#f0a13a", ring: "#d8efd4",
    back: both((c, k, s) => { c.fillStyle = css(k.col); leaf(c, s * 0.56, -0.58, 0.72, 0.23, -PI / 2 + s * 0.42); c.fillStyle = css(mix(k.col, DARK, 0.3)); leaf(c, s * 0.95, 0.12, 0.62, 0.26, PI / 2 + s * 0.12); }),
    mark: (c, k) => { c.fillStyle = css(k.two); disc(c, 0, 0.66, 0.6, 0.5); c.fillStyle = css(mix(k.col, k.two, 0.35)); for (let j = 0; j < 3; j++) for (let i = -2; i <= 2; i++) { const x = (i + (j % 2) * 0.5) * 0.22, y = 0.42 + j * 0.17; if (abs(x) < 0.5 - j * 0.08) { c.beginPath(); c.arc(x, y, 0.085, 0, PI); c.fill(); } } },
  },
  { // Biscuit: a loaf with a fringe
    name: "Fringe", pts: 25, size: 1.02, col: hex("#f4e3c6"), two: hex("#ffffff"), f: egg(1.02, 0.9, 0.12), rough: 0.055, eye: [0.27, 0.05, 0.16], mouth: [0.36, 0.17], nose: "#4a2a33", cheek: "#f09a86",
    back: both((c, k, s) => { c.fillStyle = css(mix(k.col, hex("#c78d58"), 0.75)); disc(c, s * 0.68, -0.6, 0.27); c.fillStyle = css(hex("#f0b79a")); disc(c, s * 0.68, -0.57, 0.15); }),
    mark: (c, k) => { c.fillStyle = css(mix(k.col, hex("#c78d58"), 0.6)); disc(c, 0.62, 0.5, 0.42, 0.34, 0.5); },
    over: (c, k) => { c.fillStyle = css(mix(k.col, hex("#c78d58"), 0.75)); for (const [x, l, a] of [[-0.34, 0.5, 2.15], [-0.14, 0.62, 1.78], [0.08, 0.64, 1.45], [0.3, 0.5, 1.02]]) leaf(c, x, -0.9, l, 0.17, a); },
  },
  { // Skitter: red, on many small feet
    name: "Skitter", pts: 25, size: 0.96, col: hex("#dd4f3a"), two: hex("#ffc39c"), f: egg(1.0, 0.86, 0.04), eye: [0.36, -0.2, 0.22], mouth: [0.22, 0.24], cheek: "#ffb08c", feet: 6,
    back: both((c, k, s) => { c.fillStyle = css(k.col); c.save(); c.translate(s * 0.98, -0.1); c.rotate(s * 0.4); disc(c, 0, 0, 0.3, 0.24); c.fillStyle = css(mix(k.col, DARK, 0.35)); c.beginPath(); c.moveTo(s * 0.04, -0.02); c.lineTo(s * 0.34, -0.17); c.lineTo(s * 0.34, 0.04); c.fill(); c.restore(); }),
    mark: (c, k) => { c.fillStyle = css(k.two); for (const [x, y, r] of [[-0.6, -0.42, 0.13], [-0.32, -0.66, 0.09], [0.62, -0.44, 0.11], [0.3, -0.68, 0.13], [0.02, -0.74, 0.07]]) disc(c, x, y, r); },
  },
  { // Nox: night, with moons for eyes
    name: "Nox", pts: 60, size: 0.92, col: hex("#4a3b56"), two: hex("#8f7a98"), f: egg(0.98, 0.94, 0.12), eye: [0.35, -0.1, 0.3], mouth: [0.34, 0.12], white: "#ffe88f", fang: 1,
    back: both((c, k, s) => { c.fillStyle = css(k.col); leaf(c, s * 0.52, -0.55, 0.9, 0.3, -PI / 2 + s * 0.5); c.fillStyle = css(hex("#c9708a")); leaf(c, s * 0.58, -0.66, 0.6, 0.15, -PI / 2 + s * 0.5); }),
    mark: (c, k) => { c.fillStyle = css(k.two); disc(c, 0, 0.74, 0.5, 0.36); c.fillStyle = "#ffe88f"; c.beginPath(); c.arc(0, 0.68, 0.17, 0.3, PI * 1.35); c.arc(0.07, 0.64, 0.15, PI * 1.25, 0.35, true); c.fill(); },
  },
  { // The golden one
    name: "Majesty", pts: 250, gold: true, size: 0.96, col: hex("#fdb913"), two: hex("#fff3b8"), f: egg(1.0, 0.94, 0.12), eye: [0.32, -0.08, 0.2], mouth: [0.26, 0.24], cheek: "#f0703a", nose: "#a24a1f",
    back: (c) => { c.fillStyle = "#fff0a8"; poly(c, -0.46, -0.72, -0.6, -1.42, -0.27, -1.08, 0, -1.56, 0.27, -1.08, 0.6, -1.42, 0.46, -0.72); c.fill(); c.fillStyle = "#e8482f"; disc(c, 0, -1.5, 0.11); disc(c, -0.58, -1.38, 0.09); disc(c, 0.58, -1.38, 0.09); c.fillStyle = "#e79a1f"; poly(c, -0.48, -0.72, -0.5, -0.92, 0.5, -0.92, 0.48, -0.72); c.fill(); },
    mark: (c, k) => { c.fillStyle = css(k.two); disc(c, 0, 0.6, 0.56, 0.44); c.fillStyle = "rgba(255,255,255,.55)"; for (const [x, y, s] of [[-0.68, -0.28, 0.13], [0.7, 0.1, 0.1], [0.46, -0.6, 0.09], [-0.5, 0.52, 0.08]]) { c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, r = i % 2 ? s * 0.3 : s * 1.3; c.lineTo(x + cos(a) * r, y + sin(a) * r); } c.fill(); } },
  },
];
KIND[3].name = "Hoolet";
KIND.forEach((k, i) => { k.n = i; k.skin = fur(k.f, 72, k.rough || 0.028, 11 + i * 7); k.light = mix(k.col, [255, 246, 214], 0.42); k.shade = mix(k.col, DARK, 0.55); });

const ROUGH = fur(() => 1, 60, 0.035, 99);
/** One of them. `m` is the mood; a the way it lies; sq and sa how much it is squashed, and which way; pupils only if asked for. */
const plush = (c, k, x, y, r, a = 0, m = "calm", o = {}) => {
  const sq = o.sq || 0, sa = o.sa || 0; c.save(); c.translate(x, y); c.scale(r, r);
  if (sq) { c.rotate(sa); c.scale(1 - sq, 1 + sq * 0.55); c.rotate(-sa); }
  c.save(); c.rotate(a);
  k.back(c, k);
  const foot = mix(k.col, DARK, 0.24); c.fillStyle = css(foot);
  if (k.feet) for (let i = 0; i < k.feet; i++) { const u = (i / (k.feet - 1) - 0.5) * 1.5; disc(c, u, 0.8 - abs(u) * 0.22, 0.15, 0.2, -u * 0.5); }
  else { disc(c, -0.44, 0.88, 0.28, 0.17, 0.12); disc(c, 0.44, 0.88, 0.28, 0.17, -0.12); }
  c.fillStyle = css(k.col); blob(c, k.skin);
  c.globalCompositeOperation = "source-atop"; k.mark(c, k);
  c.restore(); c.globalCompositeOperation = "source-atop";
  // light from above and the left, always, whichever way it lies
  c.fillStyle = css(k.light, 0.5); c.save(); c.translate(-0.3, -0.42); c.scale(0.56, 0.44); blob(c, ROUGH); c.restore();
  c.fillStyle = css(k.light, 0.55); c.save(); c.translate(-0.36, -0.52); c.scale(0.32, 0.22); blob(c, ROUGH); c.restore();
  for (const [dx, dy, rr, al] of [[-0.2, -0.26, 1.06, 0.3], [-0.36, -0.46, 1.16, 0.34]]) { c.fillStyle = css(k.shade, al); c.beginPath(); c.rect(-2, -2, 4, 4); c.moveTo(dx + rr, dy); c.ellipse(dx, dy, rr, rr * 0.98, 0, 0, TAU); c.fill("evenodd"); }
  if (o.dim) { c.fillStyle = css(DARK, o.dim); c.fillRect(-2, -2, 4, 4); }
  c.globalCompositeOperation = "source-over";
  c.rotate(a);
  c.strokeStyle = css(k.light, 0.55); c.lineWidth = 0.028; c.setLineDash([0.07, 0.06]); c.beginPath(); c.moveTo(0, 0.46); c.quadraticCurveTo(0.03, 0.7, 0, 0.88); c.stroke(); c.setLineDash([]);
  face(c, k, m, o);
  k.over?.(c, k);
  // small arms, that go up when it is glad or afraid
  const up = m === "joy" || m === "wow" ? 1 : m === "ooh" ? 0.5 : 0; c.fillStyle = css(mix(k.col, DARK, 0.12));
  if (!k.feet) for (const s of [-1, 1]) { const ax = s * lerp(0.86, 1.02, up), ay = lerp(0.36, -0.18, up); disc(c, ax, ay, 0.17, 0.27, s * lerp(-0.7, 0.75, up)); }
  c.restore();
};
const EYES = { calm: [1, 0], ooh: [1.08, 0], wow: [1.25, 0], sad: [0.95, 0], squish: [0, 1], sleep: [0, 2], joy: [0, 3], held: [1.15, 0] };
const face = (c, k, m, o) => {
  const [ex, ey, er] = k.eye, sd = k.one ? [0] : [-1, 1], [big, shut] = o.blink ? [0, 2] : EYES[m] || EYES.calm; c.lineCap = c.lineJoin = "round";
  if (k.cheek) { c.fillStyle = k.cheek; c.globalAlpha = 0.6; for (const s of [-1, 1]) disc(c, s * (k.one ? 0.52 : ex + 0.3), ey + er + 0.12, 0.15, 0.1); c.globalAlpha = 1; }
  for (const s of sd) {
    const x = s * ex;
    if (k.ring) { c.fillStyle = k.ring; disc(c, x, ey, er * 1.36); }
    if (shut) { c.strokeStyle = INK; c.lineWidth = 0.075; c.beginPath(); const w = er * 0.8; if (shut === 1 && k.one) { c.moveTo(-w * 1.15, ey - w * 0.25); c.quadraticCurveTo(0, ey + w * 0.7, w * 1.15, ey - w * 0.25); for (const u of [-0.75, 0, 0.75]) { c.moveTo(u * w, ey + (abs(u) < 0.1 ? 0.24 : 0.02) * w); c.lineTo(u * w * 1.35, ey + (abs(u) < 0.1 ? 0.72 : 0.45) * w); } } else if (shut === 1) { const d = s || 1; c.moveTo(x - w * d, ey - w * 0.7); c.lineTo(x + w * 0.5 * d, ey); c.lineTo(x - w * d, ey + w * 0.7); } else if (shut === 2) { c.moveTo(x - w, ey); c.quadraticCurveTo(x, ey + w * 0.8, x + w, ey); } else { c.moveTo(x - w, ey + w * 0.4); c.quadraticCurveTo(x, ey - w * 1.1, x + w, ey + w * 0.4); } c.stroke(); continue; }
    c.fillStyle = css(k.shade, 0.8); disc(c, x, ey, er * big * 1.1); c.fillStyle = k.white || "#fffdf4"; disc(c, x, ey, er * big);
    if (o.look) { const [px, py] = pupilAt(k, s, m, o.look[0], o.look[1]); c.fillStyle = INK; disc(c, px, py, er * PUP(m)); c.fillStyle = "#fff"; disc(c, px - er * 0.2, py - er * 0.24, er * 0.19); }
    if (m === "sad" || m === "wow" || m === "held") { c.strokeStyle = css(k.shade); c.lineWidth = 0.07; c.beginPath(); const u = m === "sad" ? 0.12 : 0.05; if (k.one) { c.moveTo(-0.3, ey - er - 0.12); c.quadraticCurveTo(0, ey - er - 0.26, 0.3, ey - er - 0.12); } else { c.moveTo(x - s * 0.17, ey - er * big - 0.1 - u); c.lineTo(x + s * 0.17, ey - er * big - 0.1 + u); } c.stroke(); }
  }
  if (m === "sad" && !o.blink) { c.fillStyle = "#bfe8ee"; disc(c, (k.one ? 0.2 : ex) + 0.08, ey + er + 0.1, 0.06, 0.1); }
  const [my, mw] = k.mouth;
  if (k.nose) { c.fillStyle = k.nose; disc(c, 0, my - 0.12, 0.1, 0.07); }
  if (k.beak) { c.fillStyle = k.beak; const w = m === "wow" || m === "ooh" || m === "joy" ? 0.12 : 0; poly(c, -0.13, my - 0.08, 0.13, my - 0.08, 0, my + 0.13); c.fill(); if (w) { c.fillStyle = css(mix(hex(k.beak), DARK, 0.4)); poly(c, -0.1, my + 0.06, 0.1, my + 0.06, 0, my + 0.13 + w); c.fill(); } return; }
  c.strokeStyle = INK; c.lineWidth = 0.065;
  if (m === "wow" || m === "ooh" || m === "held") { const q = m === "wow" ? 0.16 : 0.09; c.fillStyle = "#5e1f2c"; disc(c, 0, my + 0.08, q, q * 1.25); if (m === "wow") { c.fillStyle = "#e8705f"; disc(c, 0, my + 0.17, q * 0.62, q * 0.45); } }
  else if (m === "joy") { c.fillStyle = "#5e1f2c"; c.beginPath(); c.moveTo(-mw * 1.15, my); c.quadraticCurveTo(0, my + 0.44, mw * 1.15, my); c.closePath(); c.fill(); c.fillStyle = "#f0806c"; disc(c, 0, my + 0.15, mw * 0.5, 0.06); }
  else if (m === "sad") { c.beginPath(); c.moveTo(-mw * 0.7, my + 0.13); c.quadraticCurveTo(0, my - 0.04, mw * 0.7, my + 0.13); c.stroke(); }
  else if (m === "squish") { c.beginPath(); c.moveTo(-mw * 0.8, my + 0.05); c.quadraticCurveTo(-mw * 0.4, my - 0.06, 0, my + 0.05); c.quadraticCurveTo(mw * 0.4, my + 0.16, mw * 0.8, my + 0.05); c.stroke(); }
  else { c.beginPath(); c.moveTo(-mw, my); c.quadraticCurveTo(0, my + mw * 0.8, mw, my); c.stroke(); }
  if (k.tooth && m !== "wow") { c.fillStyle = "#fffdf4"; poly(c, 0.03, my + 0.05, 0.16, my + 0.04, 0.1, my - 0.1); c.fill(); }
  if (k.fang && m !== "wow" && m !== "ooh") { c.fillStyle = "#fffdf4"; for (const s of [-1, 1]) { poly(c, s * 0.1, my + 0.03, s * 0.2, my + 0.01, s * 0.15, my + 0.14); c.fill(); } }
};
const PUP = (m) => (m === "wow" ? 0.36 : m === "held" ? 0.42 : 0.6);
/** Where a pupil sits, on its own round body. */
const pupilAt = (k, s, m, lx, ly) => { const [ex, ey, er] = k.eye, b = (EYES[m] || EYES.calm)[0], q = er * (b - PUP(m)) * 0.86; return [s * ex + lx * q, ey + ly * q]; };

// ---------- looking into the box: x to the right, d away from us, z up ----------
const BW = 10.2, BD = 4.2, FAR = 11, S0 = 96, EYE = 5.48, HY = 84;
const CX = 2.2, CD = 2.05, CH = 1.95;                             // the chute, front left, and how high its walls are
const sc = (d) => (S0 * FAR) / (FAR + d), px = (x, d) => 640 + (x - BW / 2) * sc(d), py = (z, d) => HY + (EYE - z) * sc(d);
const wall = (c, ...p) => { c.beginPath(); for (let i = 0; i < p.length; i += 3) { const x = px(p[i], p[i + 1]), y = py(p[i + 2], p[i + 1]); i ? c.lineTo(x, y) : c.moveTo(x, y); } c.closePath(); };
const P = { red: hex("#d93a2b"), red2: hex("#a92322"), red3: hex("#6f1620"), cream: hex("#fff0d2"), teal: hex("#1f6f6c"), teal2: hex("#2b8681"), deep: hex("#103c42"), gold: hex("#f2b53c"), ink: hex("#33121c") };
const WX0 = 128, WX1 = 1152, WY0 = 104, WY1 = 586;                // the glass

const SOFT = board(256, 256);                                    // one soft dark spot, for every shadow
{ const q = SOFT.createRadialGradient(128, 128, 0, 128, 128, 128); for (const [t, a] of [[0, 1], [0.25, 0.86], [0.5, 0.5], [0.75, 0.16], [1, 0]]) q.addColorStop(t, `rgba(20,8,20,${a})`); SOFT.fillStyle = q; SOFT.fillRect(0, 0, 256, 256); }
const shadow = (c, x, y, rx, ry, a) => { c.globalAlpha = a; c.drawImage(SOFT.canvas, x - rx, y - ry, rx * 2, ry * 2); c.globalAlpha = 1; };

/** Chrome, seen edge on: a run of light and dark. */
const chrome = (c, x, y, w, h, up) => { const s = [0, "#5b5560", 0.12, "#f6f3ee", 0.3, "#b9b4ba", 0.46, "#4d4753", 0.55, "#8d8790", 0.78, "#fffdf6", 1, "#6d6670"]; c.fillStyle = up ? across(c, x, x + w, ...s) : down(c, y, y + h, ...s); c.fillRect(x, y, w, h); };
const star = (c, x, y, r, n = 5, k = 0.42, t = -PI / 2) => { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = t + (i / (n * 2)) * TAU, q = i % 2 ? r * k : r; c.lineTo(x + cos(a) * q, y + sin(a) * q); } c.closePath(); c.fill(); };

const BACK = board(W, H), FRONT = board(W, H), BULBS = [];
const inner = () => {
  const c = BACK, r = dice(5); c.fillStyle = css(P.deep); c.fillRect(0, 0, W, H);
  // the back wall: a painted morning
  c.save(); wall(c, 0, BD, 0, BW, BD, 0, BW, BD, 5.6, 0, BD, 5.6); c.clip();
  c.fillStyle = css(P.teal); c.fillRect(0, 0, W, H); const ox = 640, oy = py(1.1, BD);
  for (let i = 0; i < 26; i += 2) { const a = PI + (i / 26) * PI, b = PI + ((i + 1) / 26) * PI; c.fillStyle = css(P.teal2); poly(c, ox, oy, ox + cos(a) * 900, oy + sin(a) * 900, ox + cos(b) * 900, oy + sin(b) * 900); c.fill(); }
  for (const [q, col] of [[172, mix(P.teal2, P.gold, 0.28)], [138, P.gold], [104, hex("#f7cf74")], [70, P.cream]]) { c.fillStyle = css(col); disc(c, ox, oy, q); }
  c.fillStyle = css(P.cream, 0.8); for (let i = 0; i < 26; i++) { const x = 300 + r() * 680, y = 140 + r() * 180; if (hypot(x - ox, y - oy) > 215) star(c, x, y, 3 + r() * 6, 4, 0.3, 0); }
  c.fillStyle = down(c, py(5.4, BD), py(0, BD), 0, "rgba(255,226,160,.32)", 0.35, "rgba(255,226,160,0)", 0.6, "rgba(12,30,40,0)", 1, "rgba(12,24,36,.72)"); c.fillRect(0, 0, W, H); c.restore();
  // the side walls, and the floor
  for (const s of [0, BW]) { const q = s ? 1 : 0, x0 = px(s, 0), x1 = px(s, BD); wall(c, s, 0, 0, s, BD, 0, s, BD, 5.6, s, 0, 5.6); c.fillStyle = across(c, x0, x1, 0, css(mix(P.deep, P.teal, 0.25)), 1, css(mix(P.teal, P.deep, 0.35))); c.fill();
    for (let i = 0; i < 4; i++) { const d0 = 0.35 + i * 1.0, d1 = d0 + 0.72; wall(c, s, d0, 1.2, s, d1, 1.2, s, d1, 4.7, s, d0, 4.7); c.fillStyle = css(mix(P.teal2, P.deep, 0.3 + (q ? 0.0 : 0.12)), 0.7); c.fill(); c.strokeStyle = css(P.gold, 0.45); c.lineWidth = 1.5; c.stroke(); }
    c.fillStyle = down(c, 110, 610, 0, "rgba(255,226,160,.2)", 0.4, "rgba(255,226,160,0)", 0.6, "rgba(8,20,30,0)", 1, "rgba(8,20,30,.8)"); wall(c, s, 0, 0, s, BD, 0, s, BD, 5.6, s, 0, 5.6); c.fill(); }
  wall(c, 0, 0, 0, BW, 0, 0, BW, BD, 0, 0, BD, 0); c.fillStyle = css(hex("#0f2c33")); c.fill();
  c.strokeStyle = css(P.gold, 0.7); c.lineWidth = 2.5; for (const s of [0, BW]) { c.beginPath(); c.moveTo(px(s, BD), py(0, BD)); c.lineTo(px(s, BD), py(5.6, BD)); c.stroke(); }
  // two long lamps at the top, and what they do to the wall
  for (const x of [2.6, 7.6]) { const a = px(x - 1.5, BD), b = px(x + 1.5, BD), y = py(4.72, BD); shadow(c, (a + b) / 2, y, 0, 0, 0); c.fillStyle = "rgba(255,240,196,.10)"; for (const k of [58, 40, 24, 13]) { pill(c, a - k, y - k, b - a + k * 2, k * 2 + 8, k + 4); c.fill(); } pill(c, a, y, b - a, 8, 4); c.fillStyle = "#fffbe6"; c.fill(); }
  // the rails it runs on
  for (const d of [BD - 0.15]) { const y = py(5.1, d); chrome(c, px(0, d), y - 5, px(BW, d) - px(0, d), 10); }
};
const bulb = (x, y, r = 8, k = 0) => BULBS.push([x, y, r, k]);
const lettering = (c, s, x, y, h, w) => {                         // fairground letters: taller in the middle, with a thick side
  c.font = "100px Anton"; c.textAlign = "center"; c.textBaseline = "alphabetic"; const ws = [...s].map((q) => c.measureText(q).width + (q === " " ? 6 : 9)), all = ws.reduce((a, b) => a + b, 0), k = w / all; let u = -all / 2;
  const L = [...s].map((q, i) => { const m = u + ws[i] / 2; u += ws[i]; const t = m / (all / 2); return [q, x + m * k, 1 - t * t * 0.32]; });
  const each = (f) => { for (const [q, X, t] of L) { c.save(); c.translate(X, y); c.scale(k, (h / 86) * t); f(q); c.restore(); } };
  c.lineJoin = "round"; for (let i = 7; i > 0; i--) { c.save(); c.translate(i * 0.75, i * 0.95); each((q) => { c.strokeStyle = c.fillStyle = css(P.red3); c.lineWidth = 9; c.strokeText(q, 0, 0); c.fillText(q, 0, 0); }); c.restore(); }
  each((q) => { c.strokeStyle = css(P.cream); c.lineWidth = 8; c.strokeText(q, 0, 0); }); each((q) => { c.fillStyle = css(P.red); c.fillText(q, 0, 0); });
  c.save(); c.beginPath(); c.rect(x - w, y - h * 1.3, w * 2, h * 0.86); c.clip(); each((q) => { c.fillStyle = "#ef5a3c"; c.fillText(q, 0, 0); }); c.restore();
};
const SLOT = (i) => [418 + i * 83, 652];
const outer = () => {
  const c = FRONT; c.clearRect(0, 0, W, H);
  const enamel = (x, y, w, h, v) => { c.fillStyle = v ? across(c, x, x + w, 0, css(P.red3), 0.12, css(P.red2), 0.34, css(P.red), 0.42, "#f26a4d", 0.5, css(P.red), 0.86, css(P.red2), 1, css(P.red3)) : down(c, y, y + h, 0, css(P.red), 0.2, "#ea5038", 0.5, css(P.red), 1, css(P.red2)); c.fillRect(x, y, w, h); };
  // posts left and right
  for (const x of [0, WX1 + 14]) { enamel(x, 0, 114, H, true); c.strokeStyle = css(P.cream, 0.9); c.lineWidth = 3; for (const u of [17, 97]) { c.beginPath(); c.moveTo(x + u, 108); c.lineTo(x + u, 600); c.stroke(); } c.lineWidth = 1.2; for (const u of [23, 91]) { c.beginPath(); c.moveTo(x + u, 112); c.lineTo(x + u, 596); c.stroke(); } }
  // the head board
  enamel(0, 0, W, 106); c.fillStyle = down(c, 0, 106, 0, "#fff7e2", 0.6, css(P.cream), 1, "#efd2a0"); c.beginPath(); c.moveTo(214, 0); c.lineTo(1066, 0); c.lineTo(1066, 40); for (let i = 0; i < 12; i++) { const a = 1066 - i * 71; c.quadraticCurveTo(a - 4, 92 + sin(((i + 0.5) / 12) * PI) * 12, a - 35.5, 90 + sin(((i + 0.5) / 12) * PI) * 12); c.quadraticCurveTo(a - 67, 92 + sin(((i + 0.5) / 12) * PI) * 12, a - 71, 62); } c.lineTo(214, 0); c.fill();
  for (let i = -9; i <= 9; i++) { if (abs(i) < 4) continue; c.fillStyle = css(P.gold, 0.75); const a = -PI / 2 + i * 0.147; poly(c, 640 + cos(a) * 250, 150 + sin(a) * 150, 640 + cos(a - 0.03) * 560, 150 + sin(a - 0.03) * 400, 640 + cos(a + 0.03) * 560, 150 + sin(a + 0.03) * 400); c.save(); c.clip(); c.beginPath(); c.rect(214, 0, 852, 60); c.fill(); c.restore(); }
  lettering(c, "THE CLAW", 636, 80, 70, 470);
  // chrome round the glass
  chrome(c, WX0 - 14, WY0 - 4, 14, WY1 - WY0 + 10, true); chrome(c, WX1, WY0 - 4, 14, WY1 - WY0 + 10, true); chrome(c, WX0 - 14, WY0 - 8, WX1 - WX0 + 28, 12); chrome(c, 0, WY1, W, 15);
  // the desk below
  enamel(0, WY1 + 15, W, H - WY1 - 15); c.fillStyle = down(c, WY1 + 15, WY1 + 40, 0, "rgba(40,6,16,.6)", 1, "rgba(40,6,16,0)"); c.fillRect(0, WY1 + 15, W, 30);
  // a cream plate, for everybody who has won
  c.fillStyle = css(P.red3); pill(c, 366, 612, 690, 100, 26); c.fill(); c.fillStyle = down(c, 610, 706, 0, "#fff8e6", 1, "#f6dcae"); pill(c, 364, 608, 690, 98, 24); c.fill(); c.strokeStyle = css(P.gold); c.lineWidth = 3; pill(c, 371, 615, 676, 84, 19); c.stroke();
  for (let i = 0; i < 8; i++) { const [x, y] = SLOT(i); c.fillStyle = "rgba(190,120,60,.16)"; disc(c, x, y, 29); c.strokeStyle = "rgba(170,90,50,.45)"; c.lineWidth = 2; c.setLineDash([5, 6]); c.beginPath(); c.arc(x, y, 29, 0, TAU); c.stroke(); c.setLineDash([]); c.fillStyle = "rgba(190,110,50,.3)"; star(c, x, y + 1, 12); }
  // the way out
  c.fillStyle = "#2c0a12"; pill(c, 138, 608, 204, 124, 20); c.fill(); chrome(c, 150, 616, 180, 7); chrome(c, 146, 618, 8, 110, true); chrome(c, 326, 618, 8, 110, true); c.fillStyle = down(c, 623, 720, 0, "#120308", 1, "#3a1018"); c.fillRect(154, 623, 172, 110);
  // glass: what the room leaves on it
  c.save(); c.beginPath(); c.rect(WX0, WY0 + 4, WX1 - WX0, WY1 - WY0 - 4); c.clip(); for (const [x, w, a] of [[250, 92, 0.085], [362, 26, 0.07], [940, 150, 0.06], [1108, 22, 0.06]]) { c.fillStyle = down(c, WY0, WY1, 0, `rgba(255,250,230,${a * 1.5})`, 0.7, `rgba(255,250,230,${a * 0.4})`, 1, "rgba(255,250,230,0)"); poly(c, x, WY0, x + w, WY0, x + w - 210, WY1, x - 210, WY1); c.fill(); }
  c.fillStyle = across(c, WX0, WX0 + 46, 0, "rgba(10,10,20,.5)", 1, "rgba(10,10,20,0)"); c.fillRect(WX0, WY0, 46, 500); c.fillStyle = across(c, WX1 - 46, WX1, 0, "rgba(10,10,20,0)", 1, "rgba(10,10,20,.5)"); c.fillRect(WX1 - 46, WY0, 46, 500); c.fillStyle = down(c, WY0, WY0 + 34, 0, "rgba(10,10,20,.55)", 1, "rgba(10,10,20,0)"); c.fillRect(WX0, WY0, 1100, 34); c.restore();
  for (let i = 0; i < 9; i++) { bulb(57, 146 + i * 54, 9, i); bulb(W - 57, 146 + i * 54, 9, i); } for (let i = 0; i < 6; i++) { bulb(36 + i * 34, 28 + (i % 2) * 40, 8, 9 + i); bulb(W - 36 - i * 34, 28 + (i % 2) * 40, 8, 9 + i); }
  for (const [x, y, r] of BULBS) { c.fillStyle = "rgba(60,8,18,.55)"; disc(c, x + 1, y + 3, r + 6); c.fillStyle = "#cfc6c2"; disc(c, x, y, r + 4); c.fillStyle = "#7d3a2e"; disc(c, x, y, r + 1.5); c.fillStyle = "#c98a4c"; disc(c, x, y, r); c.fillStyle = "#e8b878"; disc(c, x - r * 0.25, y - r * 0.3, r * 0.5); }
};
const LAMP = board(64, 64);
{ const q = LAMP.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [t, a] of [[0, 0.85], [0.28, 0.5], [0.5, 0.17], [1, 0]]) q.addColorStop(t, `rgba(255,214,120,${a})`); LAMP.fillStyle = q; LAMP.fillRect(0, 0, 64, 64); LAMP.fillStyle = "#ffe49a"; disc(LAMP, 32, 32, 9); LAMP.fillStyle = "#fffdf0"; disc(LAMP, 31, 30, 6); }

// ---------- the heap: fat soft balls with weight, that push, rub and roll ----------
const GR = 17, SOFTLY = 0.93, STEP = 1 / 120, heap = [], hits = [];
let serial = 0;
const body = (k, x, d, z) => ({ id: serial++, k, r: k.size * 0.785 * (0.96 + random() * 0.09), x, d, z, vx: 0, vd: 0, vz: 0, ox: 0, od: 0, oz: 0, a: (random() - 0.5) * 1.6, w: 0, nx: 0, nz: 0, press: 0, sq: 0, sa: 0, calm: 0, asleep: false, held: false, load: 1, mood: "calm", moodT: 0, blink: 0, nap: 0, over: 0, cv: null, drawn: null });
const pickKind = () => { const u = random(); return u < 0.18 ? 0 : u < 0.36 ? 1 : u < 0.54 ? 2 : u < 0.7 ? 3 : u < 0.81 ? 4 : u < 0.92 ? 5 : 6; };
const wake = (b) => { b.asleep = false; b.calm = 0; };
const inChute = (b) => b.x < CX && b.d < CD;
/** Pushes b out of a ball that nothing can move. */
const shove = (b, x, d, z, r) => { const dx = b.x - x, dd = b.d - d, dz = b.z - z, q = b.r * SOFTLY + r, l2 = dx * dx + dd * dd + dz * dz; if (l2 >= q * q || l2 < 1e-9) return 0; const l = sqrt(l2), m = (q - l) * 0.7; b.x += (dx / l) * m; b.d += (dd / l) * m; b.z += (dz / l) * m; b.press += m; b.nx += ((dx * dx - dz * dz) / l2) * m; b.nz += ((2 * dx * dz) / l2) * m; if (m > 0.004) wake(b); return m; };
const settle = (dt, hard) => {
  const n = heap.length; hits.length = 0; let busy = false;
  for (const b of heap) { b.ox = b.x; b.od = b.d; b.oz = b.z; if (b.asleep && !b.held) continue; b.press *= 0.86; b.nx *= 0.86; b.nz *= 0.86; busy = true; if (!b.held) b.vz -= GR * dt; b.x += b.vx * dt; b.d += b.vd * dt; b.z += b.vz * dt; }
  if (!busy && !hard.length) return;
  for (let i = 0; i < n; i++) { const p = heap[i]; for (let j = i + 1; j < n; j++) { const q = heap[j]; if (p.asleep && q.asleep) continue; const dx = q.x - p.x, m = p.r + q.r; if (dx > m || dx < -m) continue; const dd = q.d - p.d; if (dd > m || dd < -m) continue; const dz = q.z - p.z; if (dx * dx + dd * dd + dz * dz < m * m) hits.push(p, q); } }
  for (let it = 0; it < 4; it++) {
    for (let i = 0; i < hits.length; i += 2) {
      const p = hits[i], q = hits[i + 1], dx = q.x - p.x, dd = q.d - p.d, dz = q.z - p.z, l = sqrt(dx * dx + dd * dd + dz * dz) || 0.01, o = (p.r + q.r) * SOFTLY - l; if (o <= 0) continue;
      const wp = p.held ? 0.15 : p.asleep ? 0.25 : 1, wq = q.held ? 0.15 : q.asleep ? 0.25 : 1, m = (o * 0.62) / (wp + wq) / l, ax = dx * m, ad = dd * m, az = dz * m;
      p.x -= ax * wp; p.d -= ad * wp; p.z -= az * wp; q.x += ax * wq; q.d += ad * wq; q.z += az * wq;
      if (it === 0) { const u = o * 0.35; p.press += u; q.press += u; const c2 = ((dx * dx - dz * dz) / (l * l)) * u, s2 = ((2 * dx * dz) / (l * l)) * u; p.nx += c2; p.nz += s2; q.nx += c2; q.nz += s2; if (o > 0.02) { if (p.asleep && hypot(q.vx, q.vd, q.vz) > 0.7) wake(p); if (q.asleep && hypot(p.vx, p.vd, p.vz) > 0.7) wake(q); } }
    }
    for (const b of heap) {
      if (b.asleep && it) continue;
      const r = b.r * SOFTLY;
      if (b.x < r) b.x = r; else if (b.x > BW - r) b.x = BW - r; if (b.d < r) b.d = r; else if (b.d > BD - r) b.d = BD - r;
      if (inChute(b)) {
        const f = (dx, ax) => { const z = min(b.z, CH), dz = b.z - z, l = hypot(dx, dz) || 0.01; if (l < r) { const m = (r - l) / l; b[ax] += dx * m * 0.8; b.z += dz * m * 0.8; } }; f(b.x - CX, "x"); f(b.d - CD, "d"); if (b.z < CH - 0.3) { b.x = min(b.x, max(r, CX - r)); b.d = min(b.d, max(r, CD - r)); }
      } else {
        if (b.z < r) { if (it === 0) { const u = (r - b.z) * 0.35; b.press += u; b.nx -= u; } b.z = r; b.onFloor = true; }
        const cx = min(b.x, CX), cd = min(b.d, CD), cz = min(b.z, CH), dx = b.x - cx, dd = b.d - cd, dz = b.z - cz, l = hypot(dx, dd, dz); if (l < r && l > 1e-6) { const m = (r - l) / l; b.x += dx * m; b.d += dd * m; b.z += dz * m; }
      }
      for (const s of hard) shove(b, s[0], s[1], s[2], s[3]);
    }
  }
  for (const b of heap) {
    if (b.asleep) { b.x = lerp(b.x, b.ox, 0.5); b.d = lerp(b.d, b.od, 0.5); b.z = lerp(b.z, b.oz, 0.5); continue; }
    b.vx = (b.x - b.ox) / dt; b.vd = (b.d - b.od) / dt; b.vz = (b.z - b.oz) / dt; const h = hypot(b.vx, b.vd); if (h > 4) { b.vx *= 4 / h; b.vd *= 4 / h; } b.vz = clamp(b.vz, -14, max(1.5, b.up || 0)); b.up = 0;
  }
  for (let i = 0; i < hits.length; i += 2) {                     // they rub along each other, and that turns them
    const p = hits[i], q = hits[i + 1], dx = q.x - p.x, dd = q.d - p.d, dz = q.z - p.z, l = sqrt(dx * dx + dd * dd + dz * dz) || 0.01; if (l > (p.r + q.r) * 0.96) continue;
    const nx = dx / l, nd = dd / l, nz = dz / l, rx = p.vx - q.vx, rd = p.vd - q.vd, rz = p.vz - q.vz, vn = rx * nx + rd * nd + rz * nz, k = 0.055, tx = (rx - vn * nx) * k, td = (rd - vn * nd) * k, tz = (rz - vn * nz) * k;
    if (!p.asleep && !p.held) { p.vx -= tx; p.vd -= td; p.vz -= tz; } if (!q.asleep && !q.held) { q.vx += tx; q.vd += td; q.vz += tz; }
    const slide = -rx * nz + rz * nx - (p.w * p.r + q.w * q.r) * 1; if (!p.asleep) p.w += slide * 0.05; if (!q.asleep) q.w += slide * 0.05;
  }
  for (const b of heap) {
    if (b.asleep) continue;
    if (b.onFloor) { b.onFloor = false; b.vx *= 0.95; b.vd *= 0.95; b.w += (b.vx / b.r - b.w) * 0.12; } b.w += -sin(b.a) * 5 * dt; b.w *= 0.985; b.a += b.w * dt * (b.held ? 0.3 : 1); if (b.a > PI) b.a -= TAU; if (b.a < -PI) b.a += TAU;
    const v = hypot(b.vx, b.vd, b.vz); if (v < 0.16 && abs(b.w) < 0.4 && !b.held && !inChute(b)) { b.calm += dt; b.vx *= 0.9; b.vd *= 0.9; b.w *= 0.9; if (b.calm > 0.35) { b.asleep = true; b.vx = b.vd = b.vz = b.w = 0; } } else b.calm = 0;
  }
};

// ---------- the claw ----------
const TOPZ = 4.22, RAIL = 4.93, GOAL = [1.12, 1.02], claw = { x: 5.6, d: 2.2, z: TOPZ, vx: 0, vd: 0, vz: 0, tx: 5.6, td: 2.2, sx: 0, sd: 0, wx: 0, wd: 0, open: 0.55, st: "aim", t: 0, q: 0, slip: 0, got: null, who: null, reach: 0.9, jolt: 0, sway: 1, T: 0, calm: 1 };
const hx = () => claw.x + claw.sx + claw.sway * 0.2 * sin(claw.T), hd = () => claw.d + claw.sd + claw.sway * 0.13 * sin(claw.T * 1.37 + 1);
/** Where the end of a finger is. Two in front, one at the back. */
const DIRS = [[-0.82, -0.57], [0.82, -0.57], [0, 1]], tipR = () => lerp(0.13, 1.02, claw.open), tipZ = () => claw.z - lerp(1.42, 1.12, claw.open);
const solid = () => { const o = [], x = hx(), d = hd(); if (claw.st === "drop" || claw.st === "close" || claw.st === "lift") { o.push([x, d, claw.z, 0.3]); if (claw.st !== "lift") for (const [a, b] of DIRS) o.push([x + a * tipR(), d + b * tipR(), tipZ() + 0.1, 0.13]); } return o; };
const under = (x, d) => { let z = 0; for (const b of heap) { const h = hypot(b.x - x, b.d - d); if (h < b.r && abs(b.vz) < 1.2) z = max(z, b.z + sqrt(b.r * b.r - h * h)); } return z; };
let say = () => {};                                              // everything that is heard or seen of it
const to = (s) => { claw.st = s; claw.t = 0; };
const lose = (why) => { const b = claw.got; if (!b) return; b.held = false; wake(b); b.vx = claw.vx * 0.8; b.vd = claw.vd * 0.8; b.w = (random() - 0.5) * 5; claw.got = null; claw.miss = 0; say(why, b); };
const drive = (dt) => {
  const c = claw; c.t += dt; c.jolt *= exp(-dt * 9);
  // along the rails, and how it swings below them
  const fast = c.st === "carry" ? 3.4 : 7.5, kx = c.st === "carry" ? 14 : 60, ux = clamp((c.tx - c.x) * kx - c.vx * (c.st === "carry" ? 6 : 13), -30, 30), ud = clamp((c.td - c.d) * kx - c.vd * (c.st === "carry" ? 6 : 13), -30, 30), still = c.st === "drop" || c.st === "close" || c.st === "lift" || c.st === "wind";
  const ax = still ? -c.vx * 20 : ux, ad = still ? -c.vd * 20 : ud; c.vx = clamp(c.vx + ax * dt, -fast, fast); c.vd = clamp(c.vd + ad * dt, -fast, fast); c.x += c.vx * dt; c.d += c.vd * dt;
  const l = RAIL - c.z + 0.6, om = 30 / l, dm = 2.3, tight = c.st === "wind" || c.st === "drop" || c.st === "close";
  // it is never quite still while one aims; pressing winds it tight, just where it hangs at that moment
  if (c.st === "aim") { c.T += dt * 2.7; c.sway += (1 - c.sway) * dt * 1.6; } else if (c.st === "go" && c.far) c.sway += (0.3 - c.sway) * dt * 5; else if (!tight) c.sway += (0 - c.sway) * dt * 5;
  if (tight) c.wx = c.wd = 0; else { c.wx += (-om * c.sx - dm * c.wx - ax * 0.17) * dt; c.wd += (-om * c.sd - dm * c.wd - ad * 0.17) * dt; c.sx = clamp(c.sx + c.wx * dt, -0.8, 0.8); c.sd = clamp(c.sd + c.wd * dt, -0.6, 0.6); }
  if (c.st === "aim") { c.open += (0.55 - c.open) * dt * 6; c.z += (TOPZ - c.z) * dt * 7; }
  else if (c.st === "go") { if (c.t < dt * 1.5) c.far = hypot(c.tx - c.x, c.td - c.d) > 0.35; if (!c.far || (hypot(c.tx - c.x, c.td - c.d) < 0.05 && hypot(c.sx, c.sd) < 0.2 && hypot(c.vx, c.vd) < 0.6) || c.t > 1.1) { to("wind"); say("wind"); } }
  else if (c.st === "wind") { c.open += (1 - c.open) * dt * 14; c.z += ((c.t < 0.2 ? 0.14 : 0) + TOPZ - c.z) * dt * 14; if (c.t > 0.34) { to("drop"); say("drop"); c.vz = 0; } }
  else if (c.st === "drop") {
    c.vz = max(-5.6, c.vz - 26 * dt); c.z += c.vz * dt; const x = hx(), d = hd(); let stop = c.z < 1.75;
    for (const b of heap) { const h = hypot(b.x - x, b.d - d); if (h < b.r * 0.86 && c.z - 0.36 < b.z + sqrt(b.r * b.r - h * h) * 0.86) stop = true; }
    if (stop) { c.vz = 0; to("close"); say("touch"); c.pick = null; c.jolt = 0.6; let e0 = 1e9; for (const b of heap) { if (inChute(b)) continue; const e = hypot(b.x - x, (b.d - d) * 0.8), v = c.z - b.z; if (e < b.r * 0.98 && v > 0.2 && v < 2.1 && e < e0) (e0 = e), (c.pick = b); }
      const b = c.pick; if (b) { let top = 0; for (const o of heap) if (o !== b && o.z > b.z + 0.25 && hypot(o.x - b.x, o.d - b.d, o.z - b.z) < (o.r + b.r) * 1.0) top++; c.q = clamp(0.98 * (1 - pow(min(1, e0 / (b.r * 0.76)), 1.1)) * (b.k.gold ? 0.93 : 1) - top * 0.09, 0, 1); c.ex = (b.x - x) * 0.75; c.ed = (b.d - d) * 0.75; } }
  }
  else if (c.st === "close") {
    const b = c.pick, goal = b && c.q > 0.12 ? clamp((b.r * 0.8 - 0.13) / 0.89, 0, 1) : 0; c.open += (goal - c.open) * min(1, dt * 11);
    if (b && c.q > 0.12) { const x = hx() + c.ex, d = hd() + c.ed; b.x = lerp(b.x, x, dt * 7); b.d = lerp(b.d, d, dt * 7); wake(b); }
    if (c.t > 0.5) { if (b && c.q > 0.12) { c.got = b; b.held = true; c.slip = 0; c.gap = clamp(c.z - b.z, 0.5, 0.4 + b.r * 0.9); say("grip", b); } else say("empty"); to("lift"); for (const o of heap) if (hypot(o.x - hx(), o.d - hd()) < 2.4) wake(o); }
  }
  else if (c.st === "lift") {
    c.vz += (2.7 * ease(c.t / 0.4) * clamp((TOPZ - c.z) * 7 + 0.15, 0, 1) - c.vz) * min(1, dt * 16); c.z += c.vz * dt;
    if (!c.got && c.t > 0.3) c.open += (0 - c.open) * dt * 8;
    if (c.z > TOPZ - 0.03) { c.z = TOPZ; c.vz = 0; c.jolt = 1; if (c.got) { to("carry"); c.tx = GOAL[0]; c.td = GOAL[1]; say("top"); } else { to("aim"); say("back"); } }
  }
  else if (c.st === "carry") { if (!c.got) { c.miss += dt; c.tx = c.x + c.vx * 0.1; c.td = c.d + c.vd * 0.1; if (c.miss > 0.5) { to("aim"); say("back"); } } else if (hypot(c.tx - hx(), c.td - hd()) < 0.12 && hypot(c.wx, c.wd) < 0.5 || c.t > 5) { to("let"); say("let"); } }
  else if (c.st === "let") { c.open += (1 - c.open) * dt * 13; if (c.got && c.t > 0.1) { const b = c.got; b.held = false; b.free = true; c.got = null; wake(b); b.vx = c.wx * 0.4; b.vd = c.wd * 0.4; b.vz = 0; } if (c.t > 0.75) { to("aim"); say("back"); } }
  // how well it holds: it depends on where it took hold, how heavy that is, and how much it is shaken
  const b = c.got;
  if (b) {
    const shake = (hypot(ax, ad) * (still ? 0 : 0.0085)) + c.jolt * 0.26 + hypot(c.wx, c.wd) * 0.03, pull = (b.k.gold ? 0.8 : 0.7) + (b.r - 0.755) * 0.5 + (c.st === "lift" && c.t < 0.5 ? 0.06 : 0) + shake;
    if (c.q < pull) c.slip += (pull - c.q) * 2.5 * dt; c.reach = c.slip / (b.r * 0.78);
    const s = clamp(c.slip / b.r, 0, 0.95); c.open += (clamp((b.r * 0.8 * sqrt(1 - s * s) - 0.13) / 0.89, 0, 1) - c.open) * min(1, dt * 12);
    const x = hx() + c.ex * (1 + s * 0.4), d = hd() + c.ed, z = c.z - c.gap - c.slip, u = 0.35; b.vx = b.vd = b.vz = 0; b.x += (x - b.x) * u; b.d += (d - b.d) * u; b.z += (z - b.z) * u; b.w += ((-c.sx * 0.9 + sin(c.t * 9) * s * 0.12) - b.a * 0.0) * 0.02;
    if (c.reach > 1) lose("lost");
  }
};

// ---------- pictures of the moving parts ----------
const SZ = 264, SHADE = board(SZ, SZ); shadow(SHADE, SZ / 2 + 5, SZ / 2 + 12, 118, 112, 0.62);
const spare = []; const lend = () => spare.pop() || board(SZ, SZ);
const back = (b) => { if (b.cv) spare.push(b.cv); b.cv = null; b.drawn = null; };
/** A creature is painted onto a small canvas of its own, and only again when it has turned or changed its face. */
const paintBody = (b) => {
  if (!b.cv) b.cv = lend(); const c = b.cv, s = sc(b.d), r = b.r * s, m = b.look, o = b.drawn ||= {};
  o.a = b.a; o.sq = b.sq; o.sa = b.sa; o.m = m; o.s = s; o.bl = b.blink > 0; o.dim = b.dim;
  c.clearRect(0, 0, SZ, SZ); plush(c, b.k, SZ / 2, SZ / 2, r, b.a, m, { sq: b.sq, sa: b.sa, blink: o.bl, dim: b.dim });
  c.globalCompositeOperation = "destination-over"; const q = (r / 78) * SZ; c.drawImage(SHADE.canvas, (SZ - q) / 2, (SZ - q) / 2, q, q); c.globalCompositeOperation = "source-over";
};
const stale = (b) => { const o = b.drawn; if (!b.cv || !o) return 9; let k = abs(b.a - o.a) * 9 + abs(b.sq - o.sq) * 12 + abs(sc(b.d) - o.s) * 0.35 + (b.sq > 0.05 ? abs(b.sa - o.sa) * 1.2 : 0) + abs(b.dim - o.dim) * 5; if (o.m !== b.look) k += 4; if (o.bl !== b.blink > 0) k += 3; return k; };
const drawBody = (b) => {
  if (!b.cv) paintBody(b); const s = sc(b.d), x = px(b.x, b.d), y = py(b.z, b.d), see = 1 - (b.fade || 0); if (see < 0.99) g.globalAlpha = see; const e2 = min(SZ / 2, ceil(b.drawn.s * b.r * (b.k.n === 1 ? 1.82 : b.k.gold ? 1.7 : 1.56))); g.drawImage(b.cv.canvas, SZ / 2 - e2, SZ / 2 - e2, e2 * 2, e2 * 2, round(x - e2), round(y - e2), e2 * 2, e2 * 2);
  const k = b.k, m = b.drawn.m, e = EYES[m] || EYES.calm; if (e[1] || b.drawn.bl) { g.globalAlpha = 1; return; }
  // eyes that follow the claw
  const o = b.drawn, r = b.r * o.s, lx = px(hx(), hd()) - x, ly = py(claw.z - 0.5, hd()) - y, l = hypot(lx, ly) || 1, ca = cos(o.a), sa = sin(o.a), ux = ((lx / l) * ca + (ly / l) * sa) * min(1, l / 60), uy = (-(lx / l) * sa + (ly / l) * ca) * min(1, l / 60), er = k.eye[2] * r;
  for (const q of k.one ? [0] : [-1, 1]) { const p = pupilAt(k, q, m, ux, uy); let X = p[0] * ca - p[1] * sa, Y = p[0] * sa + p[1] * ca; if (o.sq) { const c = cos(o.sa), n = sin(o.sa), u = (X * c + Y * n) * (1 - o.sq), v = (-X * n + Y * c) * (1 + o.sq * 0.55); X = u * c - v * n; Y = u * n + v * c; } X = x + X * r; Y = y + Y * r; g.fillStyle = INK; disc(g, X, Y, er * PUP(m)); g.fillStyle = "#fff"; disc(g, X - er * 0.2, Y - er * 0.24, er * 0.2); }
  g.globalAlpha = 1;
};

/** The golden one glitters. */
const glitter = (b) => { const s = sc(b.d) * b.r, x = px(b.x, b.d), y = py(b.z, b.d); for (let i = 0; i < 5; i++) { const t = (clock * 0.55 + i * 0.37) % 1, n = floor(clock * 0.55 + i * 0.37) * 7 + i * 13, a = n * 2.4, q = s * (0.55 + (n % 5) * 0.13), r = sin(t * PI) * (9 + (n % 3) * 4); if (r < 1) continue; const X = x + cos(a) * q, Y = y - abs(sin(a)) * q * 0.9; g.fillStyle = "#fffbe0"; star(g, X, Y, r * 1.5, 4, 0.16, t * 0.6); } };

// the claw
let TINT = hex(me.color || "#ff5136"), plateOf = ""; const PLATE = board(190, 44), SPOT = board(256, 128);
const cut = (c, s, w) => { if (c.measureText(s).width <= w) return s; const a = [...s]; while (a.length > 1 && c.measureText(a.join("") + "…").width > w) a.pop(); return a.join("").trimEnd() + "…"; };
const lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
/** A name on something, in one size or a smaller one; a star if these letters cannot be drawn here. */
const named = (c, s, x, y, w, big, small, ink) => { c.textAlign = "center"; c.textBaseline = "middle"; c.font = `700 ${big}px Fredoka`; const l = c.measureText(s).width; if (l > w) c.font = `700 ${max(small, (big * w) / l)}px Fredoka`; const t = cut(c, s, w), x0 = floor(x - w / 2), y0 = floor(y - big * 0.6), before = c.getImageData(x0, y0, w | 0, big | 0).data; c.fillStyle = ink; c.fillText(t, x, y); const after = c.getImageData(x0, y0, w | 0, big | 0).data; let n = 0; for (let i = 0; i < after.length; i += 8) if (after[i] !== before[i] || after[i + 1] !== before[i + 1]) n++; if (n < 8) star(c, x, y, big * 0.42); };
const plate = () => {
  const key = me.name + me.color; if (key === plateOf) return; plateOf = key; TINT = hex(me.color || "#ff5136"); const c = PLATE; c.clearRect(0, 0, 190, 44); c.fillStyle = "#2a1019"; pill(c, 2, 3, 186, 40, 11); c.fill(); chrome(c, 6, 3, 178, 5); c.fillStyle = down(c, 6, 42, 0, css(mix(TINT, [255, 255, 255], 0.22)), 0.5, css(TINT), 1, css(mix(TINT, DARK, 0.25))); pill(c, 5, 7, 180, 33, 8); c.fill(); c.fillStyle = "#f3ece2"; for (const x of [14, 176]) disc(c, x, 23, 3); named(c, me.name || "The Claw", 95, 24.5, 142, 27, 16, lum(TINT) > 150 ? "#33141c" : "#fff8ea");
  const q = SPOT; q.clearRect(0, 0, 256, 128); const l = mix(TINT, [255, 255, 255], 0.35); for (const [k, a] of [[1, 0.2], [0.86, 0.26], [0.7, 0.32]]) { q.fillStyle = css(l, a); disc(q, 128, 64, 126 * k, 62 * k); } for (const [c1, w1] of [["rgba(50,14,28,.55)", 13], [css(mix(TINT, [255, 255, 255], 0.86)), 7.5]]) { q.strokeStyle = c1; q.lineWidth = w1; q.lineCap = "round"; for (let i = 0; i < 4; i++) { q.beginPath(); q.ellipse(128, 64, 92, 45, 0, i * PI / 2 + 0.24, (i + 1) * PI / 2 - 0.24); q.stroke(); } }
};
const finger = (i) => {
  const x = hx(), d = hd(), z = claw.z, [a, b] = DIRS[i], t = tipR(), lean = claw.sx * 0.25, P3 = (r, h) => [px(x + a * r - lean * (z - h), d + b * r), py(h, d + b * r)], u = sc(d) / 96;
  const p = P3(0.24, z - 0.3), q = P3(max(t * 1.12, 0.62) + 0.12, z - 0.55), e = P3(max(t, 0.5) + 0.16, tipZ() + 0.42), f = P3(t, tipZ());
  const curve = () => { g.beginPath(); g.moveTo(p[0], p[1]); g.bezierCurveTo(q[0], q[1], e[0], e[1], f[0], f[1]); };
  g.lineCap = "round"; g.strokeStyle = "#2c2430"; g.lineWidth = 15 * u; curve(); g.stroke(); g.strokeStyle = i === 2 ? "#7c7682" : "#a9a3ac"; g.lineWidth = 10.5 * u; curve(); g.stroke(); g.save(); g.translate(-1.8 * u, -1.6 * u); g.strokeStyle = i === 2 ? "#a8a2ab" : "#f7f3ec"; g.lineWidth = 3.6 * u; curve(); g.stroke(); g.restore();
  g.fillStyle = "#2c2430"; disc(g, f[0], f[1], 10.5 * u, 11.5 * u); g.fillStyle = "#e8482f"; disc(g, f[0], f[1], 8 * u, 9 * u); g.fillStyle = "#ff9a78"; disc(g, f[0] - 2.4 * u, f[1] - 3 * u, 2.8 * u);
  g.fillStyle = "#4a4350"; disc(g, p[0], p[1], 6.5 * u); g.fillStyle = "#e9e4dd"; disc(g, p[0] - 1, p[1] - 1, 3 * u);
};
const head = (t) => {
  const x = px(hx(), hd()), y = py(claw.z, hd()), u = sc(hd()) / 96, tx = px(claw.x, claw.d), ty = py(RAIL, claw.d);
  // the cable
  const mx = lerp(tx, x, 0.5) + claw.wx * 5, my = lerp(ty, y, 0.55); g.lineCap = "round"; for (const [w, c] of [[8, "#2a2029"], [4.6, "#8f8a93"], [1.7, "#f4efe6"]]) { g.strokeStyle = c; g.lineWidth = w * u; g.beginPath(); g.moveTo(tx, ty + 14); g.quadraticCurveTo(mx, my, x, y - 26 * u); g.stroke(); }
  // the trolley, with a name on it
  const w = 190 * u * 0.94, h = 44 * u * 0.94; g.fillStyle = "#231821"; g.fillRect(tx - 13 * u, ty + h * 0.5, 26 * u, 20 * u); chrome(g, tx - 10 * u, ty + h * 0.5, 20 * u, 26 * u, true); g.drawImage(PLATE.canvas, tx - w / 2, ty - h * 0.36, w, h);
  // the bell of the claw, tipped a little by its swing
  g.save(); g.translate(x, y); g.rotate(claw.sx * 0.5); g.scale(u, u); const sq = claw.jolt * 0.12 * sin(t * 40); g.scale(1 + sq, 1 - sq);
  g.fillStyle = "#2c2430"; g.beginPath(); g.moveTo(-13, -31); g.quadraticCurveTo(-40, -22, -46, 14); g.lineTo(46, 14); g.quadraticCurveTo(40, -22, 13, -31); g.closePath(); g.fill();
  g.fillStyle = across(g, -42, 42, 0, "#6b6470", 0.16, "#d9d4d6", 0.3, "#fffdf6", 0.44, "#bdb7bd", 0.62, "#6a6370", 0.78, "#8c8691", 0.92, "#e6e0de", 1, "#7a7480"); g.beginPath(); g.moveTo(-11, -28); g.quadraticCurveTo(-36, -20, -42, 10); g.lineTo(42, 10); g.quadraticCurveTo(36, -20, 11, -28); g.closePath(); g.fill();
  const on = 0.5 + 0.5 * sin(t * (claw.st === "aim" ? 3 : 16)); g.fillStyle = css(mix(TINT, DARK, 0.4)); g.beginPath(); g.moveTo(-43, 0); g.lineTo(-46, 14); g.quadraticCurveTo(0, 23, 46, 14); g.lineTo(43, 0); g.quadraticCurveTo(0, 9, -43, 0); g.fill(); for (let i = -2; i <= 2; i++) { g.fillStyle = css(mix(TINT, [255, 255, 255], (i + (t * 6 | 0)) % 2 ? 0.75 * on : 0.2)); disc(g, i * 16.5, 9.4 - i * i * 0.8, 4.6, 4); }
  g.fillStyle = "#57505c"; disc(g, 0, -30, 13, 6); g.fillStyle = "#efeae2"; disc(g, -2, -31.5, 8, 3); g.restore();
};
// the clear walls of the chute
const chuteBack = () => {
  g.fillStyle = "#0a0b12"; wall(g, 0, 0, 0, CX, 0, 0, CX, CD, 0, 0, CD, 0); g.fill(); g.fillStyle = "rgba(240,180,70,.16)"; wall(g, 0, CD, 0, CX, CD, 0, CX, CD, CH, 0, CD, CH); g.fill();
  const x = px(CX / 2, CD * 0.55), y = py(0.42, CD * 0.55), k = 1.1 + 0.08 * sin(clock * 5); g.fillStyle = "#ffd05a"; g.save(); g.translate(x, y + 4 * sin(clock * 5)); g.scale(k, k); poly(g, -11, -22, 11, -22, 11, 0, 26, 0, 0, 26, -26, 0, -11, 0); g.fill(); g.restore();
  g.strokeStyle = "#ffe9b4"; g.lineWidth = 3.5; g.beginPath(); g.moveTo(px(0, CD), py(CH, CD)); g.lineTo(px(CX, CD), py(CH, CD)); g.stroke();
};
const chuteSide = () => { wall(g, CX, 0, -0.3, CX, CD, 0, CX, CD, CH, CX, 0, CH); g.fillStyle = "rgba(255,214,130,.17)"; g.fill(); wall(g, CX, 0.4, 0, CX, 0.8, 0, CX, 0.8, CH, CX, 0.4, CH); g.fillStyle = "rgba(255,250,230,.14)"; g.fill(); g.strokeStyle = "#ffe9b4"; g.lineWidth = 4; g.lineCap = "round"; g.beginPath(); g.moveTo(px(CX, CD), py(0.3, CD)); g.lineTo(px(CX, CD), py(CH, CD)); g.lineTo(px(CX, -0.2), py(CH, -0.2)); g.stroke(); };

/** Stick and button on the desk: they do what the player does. */
const desk = () => {
  const lx = clamp((ptr.x - 640) / 520, -1, 1), ly = clamp((ptr.y - 360) / 260, -1, 1), sx = 1098, sy = 676, jx = sx + lx * 15, jy = sy - 47 + ly * 6; g.fillStyle = "#3a0c16"; disc(g, sx, sy + 6, 31, 20); g.fillStyle = "#cfc8c6"; disc(g, sx, sy + 2, 28, 17); g.fillStyle = "#2b1f28"; disc(g, sx, sy, 19, 11); g.lineCap = "round"; g.strokeStyle = "#2c2430"; g.lineWidth = 11; g.beginPath(); g.moveTo(sx, sy); g.lineTo(jx, jy); g.stroke(); g.strokeStyle = "#d8d3d5"; g.lineWidth = 6; g.beginPath(); g.moveTo(sx, sy - 2); g.lineTo(jx, jy); g.stroke(); g.fillStyle = "#4a0f1a"; disc(g, jx, jy, 18.5); g.fillStyle = css(TINT); disc(g, jx, jy - 1, 16.5); g.fillStyle = "rgba(255,255,255,.6)"; disc(g, jx - 5, jy - 7, 5.5, 4);
  const bx = 1181, by = 668; g.fillStyle = "#3a0c16"; disc(g, bx, by + 9, 46, 30); g.fillStyle = "#cfc8c6"; disc(g, bx, by + 4, 42, 27); g.fillStyle = "#8a1e1c"; disc(g, bx, by + 2, 34, 21); const dn = press > 0 ? 8 : claw.st === "aim" ? 1.5 + 1.5 * sin(clock * 4) : 5; g.fillStyle = "#a8841f"; disc(g, bx, by - 3 + dn, 33, 20); g.fillStyle = claw.st === "aim" ? "#ffcf4a" : "#e3ab35"; disc(g, bx, by - 10 + dn, 33, 20); g.fillStyle = "#fff0b4"; disc(g, bx - 8, by - 15 + dn, 15, 6.5);
};

// ---------- small things that fly ----------
const bits = [], bit = (o) => { if (bits.length > 220) bits.shift(); bits.push(o); };
const confetti = (x, y, n, up, cols) => { for (let i = 0; i < n; i++) bit({ k: i % 5 === 0 ? 1 : 0, x, y, vx: (random() - 0.5) * 620 * up, vy: -220 * up - random() * 470 * up, g: 620, q: 1.3, t: 0, d: 1.5 + random() * 1.1, s: 5 + random() * 6, a: random() * TAU, w: (random() - 0.5) * 13, c: cols[(random() * cols.length) | 0] }); };
const fluff = (x, y, n, col) => { for (let i = 0; i < n; i++) bit({ k: 2, x: x + (random() - 0.5) * 40, y: y + (random() - 0.5) * 20, vx: (random() - 0.5) * 130, vy: -random() * 110, g: 60, q: 2.4, t: 0, d: 0.8 + random() * 0.8, s: 3 + random() * 5, a: random() * TAU, w: 3, c: css(mix(col, [255, 255, 255], 0.35 + random() * 0.3), 0.85) }); };
const flyBits = (dt) => { let n = 0; for (const p of bits) { p.t += dt; if (p.t >= p.d) continue; p.vy += p.g * dt; const k = 1 - p.q * dt; p.vx *= k; p.vy *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.w * dt; bits[n++] = p; } bits.length = n; };
const drawBits = () => { for (const p of bits) { const k = min(1, (p.d - p.t) * 3); g.fillStyle = p.c; if (p.k === 1) star(g, p.x, p.y, p.s * k * 1.1, 5, 0.45, p.a); else if (p.k === 2) { disc(g, p.x, p.y, p.s * k, p.s * 0.7 * k, p.a); } else { const f = abs(cos(p.a * 1.6)) * 0.8 + 0.2, c = cos(p.a) * p.s * k, s = sin(p.a) * p.s * k; poly(g, p.x - c - s * f * 0.6, p.y - s + c * f * 0.6, p.x + c - s * f * 0.6, p.y + s + c * f * 0.6, p.x + c + s * f * 0.6, p.y + s - c * f * 0.6, p.x - c + s * f * 0.6, p.y - s - c * f * 0.6); g.fill(); } } };

// ---------- sound: a few voices that are used again and again ----------
const AC = new AudioContext(), at0 = () => AC.currentTime, out0 = AC.createGain(), room = AC.createGain(); out0.gain.value = 1.2; out0.connect(AC.destination); room.gain.value = 0.5;
{ const a = AC.createDelay(1), b = AC.createDelay(1), f = AC.createBiquadFilter(), k = AC.createGain(), w = AC.createGain(), p = AC.createStereoPanner(), q = AC.createStereoPanner(); a.delayTime.value = 0.071; b.delayTime.value = 0.127; f.frequency.value = 2600; k.gain.value = 0.42; w.gain.value = 0.5; p.pan.value = -0.6; q.pan.value = 0.6; room.connect(a); a.connect(f); f.connect(b); b.connect(k); k.connect(a); a.connect(p); b.connect(q); p.connect(w); q.connect(w); w.connect(out0); }
const voices = Array.from({ length: 48 }, (_, i) => { const v = { f: AC.createBiquadFilter(), g: AC.createGain(), p: AC.createStereoPanner(), end: -1, from: 0, vol: 0 }; v.g.gain.value = 0; v.g.connect(v.f); v.f.connect(v.p); v.p.connect(out0); if (i % 2) v.p.connect(room); return v; });
const hiss = (() => { const b = AC.createBuffer(1, 48000, 48000), d = b.getChannelData(0); for (let i = 0; i < 48000; i++) d[i] = random() * 2 - 1; return b; })();
// One that still rings is never taken: its filter would burst if it were tuned anew. If all are busy, one small sound is left out.
const voice = (wet) => { const t = at0() - 0.08; for (let i = wet ? 1 : 0; i < voices.length; i += 2) if (voices[i].end < t) return voices[i]; return null; };
/** When much is heard already, what is new comes in lower: it never shouts. */
const fit = (t, vol) => { let sum = 0; for (const v of voices) if (v.end > t && v.from < t + 0.1) sum += v.vol * clamp((v.end - t) / (v.end - v.from), 0, 1); return vol * min(1, 0.4 / (0.12 + sum)); };
const shape = (v, t, vol, a, d, pan, type, f, q) => { vol = fit(t, vol); v.vol = vol; v.from = t; v.end = t + a + d; v.f.type = type; v.f.frequency.value = f; v.f.Q.value = q; v.p.pan.value = clamp(pan, -0.8, 0.8); const p = v.g.gain; p.value = 0; p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(vol, t + a); p.exponentialRampToValueAtTime(0.0002, t + a + d); p.setValueAtTime(0, t + a + d + 0.01); };
const tone = (f, d, vol, o = {}) => { const t = at0() + (o.in || 0), v = voice(o.wet); if (!v) return; const s = AC.createOscillator(); shape(v, t, vol, o.a || 0.002, d, o.pan || 0, o.band ? "bandpass" : "lowpass", o.cut || 9000, o.band || 0.5); s.type = o.type || "sine"; s.frequency.value = f; s.frequency.setValueAtTime(f, t); if (o.via) s.frequency.exponentialRampToValueAtTime(o.via, t + (o.a || 0) + d * 0.3); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || (o.a || 0) + d)); s.connect(v.g); s.start(t); s.stop(t + (o.a || 0) + d + 0.03); };
const puff = (f, q, d, vol, o = {}) => { const t = at0() + (o.in || 0), v = voice(o.wet); if (!v) return; const s = AC.createBufferSource(); shape(v, t, vol, o.a || 0.001, d, o.pan || 0, o.type || "bandpass", f, q); if (o.to) { v.f.frequency.setValueAtTime(f, t); v.f.frequency.exponentialRampToValueAtTime(o.to, t + d); } s.buffer = hiss; s.start(t, random() * 0.6); s.stop(t + (o.a || 0) + d + 0.03); s.connect(v.g); };
const motor = (() => { const s = AC.createOscillator(), s2 = AC.createOscillator(), f = AC.createBiquadFilter(), k = AC.createGain(); s.type = "sawtooth"; s2.type = "triangle"; s.frequency.value = 70; s2.frequency.value = 141; f.type = "lowpass"; f.frequency.value = 520; k.gain.value = 0; s.connect(f); s2.connect(f); f.connect(k); k.connect(out0); s.start(); s2.start(); return { s, s2, f, k }; })();
const hum = (() => { const k = AC.createGain(); k.gain.value = 0.011; k.connect(out0); for (const [f, d] of [[60, 0], [120, 4], [180, -3]]) { const o = AC.createOscillator(); o.type = "triangle"; o.frequency.value = f; o.detune.value = d; o.connect(k); o.start(); } return k; })();
const bell = (f, vol, o = {}) => { tone(f, 1.0, vol, { ...o, wet: 1 }); tone(f * 2.76, 0.3, vol * 0.3, o); tone(f * 5.4, 0.1, vol * 0.14, o); };
// a small slow waltz from a music box, somewhere behind the wall
const TUNE = [[174.6, [440, 523.3, 659.3]], [146.8, [440, 523.3, 698.5]], [196, [466.2, 587.3, 698.5]], [130.8, [466.2, 523.3, 659.3]], [220, [523.3, 659.3, 784]], [146.8, [440, 587.3, 698.5]], [196, [466.2, 587.3, 784]], [130.8, [440, 523.3, 587.3]]], LEAD = [880, 784, 698.5, 659.3, 587.3, 523.3, 698.5, 1046.5];
let beatAt = 0.3, beatN = 0; const BEAT = 0.52;
const bed = () => { const t = at0(); while (beatAt < t + 0.1) { const w = max(0, beatAt - t), bar = TUNE[floor(beatN / 3) % 8], b = beatN % 3; if (b === 0) tone(bar[0], 0.9, 0.05, { in: w, type: "triangle", cut: 420, a: 0.01 }); else for (const f of [bar[1][0], bar[1][b]]) { tone(f, 0.42, 0.011, { in: w, pan: 0.25, wet: 1 }); } if (random() < (b === 0 ? 0.6 : 0.25)) { const f = LEAD[(random() * 8) | 0]; bell(f * (random() < 0.2 ? 2 : 1), 0.013 + random() * 0.008, { in: w, pan: -0.25 }); } beatN++; beatAt += BEAT; } if (beatAt < t - 1) beatAt = t; };
/** What they say. Bigger ones speak lower. */
const eep = (b, m, vol = 1, wait = 0) => { const f = (b.k.gold ? 760 : 980 - b.r * 460) * (0.9 + random() * 0.2) * 1.0, p = (px(b.x, b.d) - 640) / 700; if (m === "up") { tone(f, 0.16, 0.13 * vol, { via: f * 1.5, to: f * 1.25, pan: p, in: wait, a: 0.015, wet: 1 }); tone(f * 2, 0.12, 0.04 * vol, { to: f * 2.8, pan: p, in: wait }); } else if (m === "down") { tone(f * 1.25, 0.42, 0.13 * vol, { via: f * 1.35, to: f * 0.6, pan: p, in: wait, a: 0.03, wet: 1 }); tone(f * 2.5, 0.3, 0.03 * vol, { to: f * 1.2, pan: p, in: wait, a: 0.03 }); } else { tone(f, 0.07, 0.1 * vol, { to: f * 0.7, pan: p, in: wait }); puff(f * 1.4, 4, 0.06, 0.16 * vol, { pan: p, in: wait }); } };
const SND = {
  press: () => { puff(1500, 2, 0.03, 0.55); tone(320, 0.06, 0.3, { to: 180, type: "triangle" }); tone(660, 0.09, 0.12, { in: 0.03, to: 880, wet: 1 }); },
  wind: () => { tone(210, 0.2, 0.18, { to: 340, type: "triangle", a: 0.03 }); puff(2600, 3, 0.05, 0.3); puff(2100, 3, 0.05, 0.3, { in: 0.09 }); },
  drop: () => { tone(420, 0.5, 0.1, { to: 150, type: "triangle", cut: 900 }); puff(900, 0.8, 0.45, 0.16, { to: 300, a: 0.05 }); },
  touch: () => { puff(260, 0.8, 0.13, 0.75, { wet: 1 }); tone(130, 0.13, 0.34, { to: 70 }); puff(1700, 2, 0.04, 0.3); },
  grip: () => { puff(3100, 3, 0.05, 0.5, { wet: 1 }); tone(1240, 0.12, 0.1, { wet: 1 }); tone(1870, 0.09, 0.06); puff(700, 1.2, 0.09, 0.5, { in: 0.02 }); tone(220, 0.1, 0.25, { to: 150, type: "triangle" }); },
  empty: () => { puff(3300, 3, 0.05, 0.6, { wet: 1 }); tone(1500, 0.2, 0.12, { wet: 1 }); tone(2210, 0.14, 0.07); tone(294, 0.28, 0.13, { in: 0.35, to: 277, type: "triangle", a: 0.02, wet: 1 }); tone(233, 0.5, 0.14, { in: 0.65, to: 196, type: "triangle", a: 0.02, wet: 1 }); },
  top: () => { puff(500, 1.4, 0.07, 0.7, { wet: 1 }); tone(160, 0.12, 0.34, { to: 90, type: "triangle" }); tone(980, 0.14, 0.05, { wet: 1 }); },
  creak: () => { const f = 500 + random() * 260; tone(f, 0.13, 0.055, { to: f * 1.22, type: "sawtooth", cut: 1500, a: 0.02, wet: 1 }); },
  let: () => { puff(2400, 3, 0.05, 0.5); tone(700, 0.1, 0.14, { to: 1100, wet: 1 }); },
  bump: (v, p) => { const k = min(1, v / 7); puff(230, 0.8, 0.12, 0.25 + k * 0.55, { pan: p }); tone(120, 0.12, 0.1 + k * 0.24, { to: 62, pan: p }); },
  chute: () => { for (let i = 0; i < 4; i++) { puff(420 - i * 60, 2, 0.08, 0.7 - i * 0.12, { in: i * 0.1, pan: -0.5, wet: 1 }); tone(170 - i * 18, 0.1, 0.3 - i * 0.05, { in: i * 0.1, to: 80, pan: -0.5 }); } },
  aww: () => { for (let i = 0; i < 7; i++) { const f = 210 * [1, 1.26, 1.5, 1.89, 2, 0.75, 1.12][i] * (0.98 + random() * 0.04); tone(f, 0.95, 0.075, { in: 0.05 + random() * 0.09, via: f * 1.06, to: f * 0.66, type: "sawtooth", cut: 760, band: 1.1, a: 0.12, pan: i / 3.5 - 0.9, wet: i % 2 }); } },
  gasp: () => { puff(1300, 1, 0.24, 0.3, { to: 2600, a: 0.12, wet: 1 }); for (let i = 0; i < 4; i++) { const f = 380 + i * 90; tone(f, 0.2, 0.035, { to: f * 1.35, a: 0.06, pan: i / 2 - 0.7 }); } },
  fanfare: (big) => { const q = 0.115, N = big ? [[0, 392], [1, 523.3], [2, 659.3], [3, 784], [4.5, 659.3], [5.5, 784], [7, 1046.5], [9, 880], [10, 1046.5], [11.5, 1318.5]] : [[0, 523.3], [1, 659.3], [2, 784], [3.6, 1046.5]]; for (const [b, f] of N) { const l = b === N[N.length - 1][0] ? 0.9 : 0.2; tone(f, l, 0.085, { in: b * q, type: "square", cut: 2300, a: 0.012 }); tone(f / 2, l, 0.075, { in: b * q, type: "sawtooth", cut: 1300, a: 0.012, wet: 1 }); } const end = N[N.length - 1][0] * q; for (const f of big ? [523.3, 659.3, 784, 1318.5] : [523.3, 659.3, 784]) tone(f, 1.1, 0.07, { in: end, type: "triangle", a: 0.02, wet: 1 }); tone(130.8, 0.9, 0.17, { in: end, type: "triangle" }); for (let i = 0; i < (big ? 18 : 8); i++) tone([1046.5, 1318.5, 1568, 2093][(i * 3) % 4], 0.5, 0.05, { wet: i % 2, in: end + 0.08 + i * 0.07, pan: random() - 0.5 }); puff(6000, 0.7, 0.7, 0.13, { in: end, wet: 1 }); },
  pop: () => { tone(300, 0.1, 0.35, { to: 900 }); puff(900, 1, 0.08, 0.6, { wet: 1 }); },
  stamp: () => { puff(500, 1, 0.07, 0.8); tone(150, 0.1, 0.4, { to: 70 }); bell(1568, 0.1, { in: 0.05 }); },
  hatch: () => { puff(1100, 1.5, 0.12, 0.5, { pan: 0.2, wet: 1 }); tone(240, 0.16, 0.2, { to: 420, type: "triangle", wet: 1 }); },
};

// ---------- the round ----------
let clock = 0, last = 0, acc = 0, idle = 0, slow = 1, slowTo = 1, shake = 0, flash = 0, press = 0, demo = null, demoAt = 7, topUp = [], gold = 6, total = 0, creakAt = 0, wasSlip = 0, glad = 0, count = 0;
const ptr = { x: 700, y: 400 }, cam = { x: 640, y: 360, k: 1, tx: 640, ty: 360, tk: 1 }, shown = [], won = [];
/** What one points at: a creature, if there is one there, and the place behind it otherwise. */
const target = (X, Y) => {
  let best = null, key = 1e9; for (const b of heap) { if (inChute(b)) continue; const s = sc(b.d), k = b.d - b.z * 0.25; if (k < key && hypot(px(b.x, b.d) - X, py(b.z, b.d) - Y) < b.r * s * 0.93) (best = b), (key = k); }
  let x, d; if (best) { const s = sc(best.d); d = best.d + ((py(best.z, best.d) - Y) / s) * 0.8; x = best.x + (X - px(best.x, best.d)) / s; }
  else { d = clamp((FAR * S0 * (EYE - 1.3)) / max(40, Y - HY) - FAR, 0.8, BD - 0.9); x = (X - 640) / sc(d) + BW / 2; }
  return [clamp(x, 0.6, BW - 0.6), clamp(d, 0.6, BD - 0.6), best];
};
const aimAt = (X, Y) => { const [x, d] = target(X, Y); claw.tx = x; claw.td = d; };
const awake = () => { idle = 0; if (demo) { if (claw.got) lose("oops"); if (claw.st !== "aim") { to("aim"); claw.vz = 0; } demo = null; } demoAt = 8; };
const canvas = hotseat.canvas;
canvas.addEventListener("pointermove", (e) => { if (hypot(e.offsetX - ptr.x, e.offsetY - ptr.y) > 1.5) awake(); ptr.x = e.offsetX; ptr.y = e.offsetY; });
canvas.addEventListener("pointerdown", (e) => { if (e.button) return; awake(); ptr.x = e.offsetX; ptr.y = e.offsetY; press = 1; SND.press(); if (claw.st === "aim") go(); });
canvas.addEventListener("pointerup", () => { press = min(press, 0.6); });
const go = () => { aimAt(ptr.x, ptr.y); claw.who = { name: me.name, color: me.color, show: !!demo, at: clock }; to("go"); };
hotseat.on("join", (p) => { if (p.n === 0) total = 0; }); hotseat.on("leave", (p) => { if (p.n === 0) total = 0; });

const feel = (b, m, t) => { b.mood = m; b.moodT = t; b.nap = 0; };
say = (what, b) => {
  SND[what]?.(); const X = px(hx(), hd());
  if (what === "touch") { shake = 5; for (const o of heap) if (hypot(o.x - hx(), o.d - hd()) < 1.3) { feel(o, "squish", 0.5); } const o = claw.pick; if (o) { eep(o, "short"); fluff(X, py(o.z + 0.6, o.d), 7, o.k.col); } }
  if (what === "grip") { eep(b, "up", 1, 0.08); shake = 3; wasSlip = 0; }
  if (what === "empty") { for (const o of heap) if (hypot(o.x - hx(), o.d - hd()) < 1.6) feel(o, "joy", 1.2); }
  if (what === "let" && claw.got) { feel(claw.got, "wow", 1.2); eep(claw.got, "up", 1.1); }
  if (what === "lost" || what === "oops") { const near = hypot(b.x - GOAL[0], b.d - GOAL[1]); feel(b, "wow", 0.7); b.sorry = true; eep(b, "down", 1.2); if (what === "lost") { SND.aww(); for (const o of heap) if (o !== b && random() < 0.75) feel(o, "sad", 1.1 + random()); } slowTo = near < 2.4 ? 0.32 : 0.6; slowFor = near < 2.4 ? 0.55 : 0.3; if (near < 2.6) (cam.tk = 1.32), (cam.tx = px(b.x, b.d)), (cam.ty = min(400, py(b.z - 0.6, b.d))); }
};
let slowFor = 0;

/** It is out. The flap opens, and there it stands. */
const prize = (b) => { const w = claw.who && !claw.who.show && clock - claw.who.at < 9 ? claw.who : { name: "", color: "#e8482f", show: true }; back(b); SND.chute(); const o = ({ k: b.k, t: -0.55, name: w.name, color: w.color, free: w.show }); const at = won.findIndex((p) => p.t < -0.5 && p.k.pts < o.k.pts); if (at < 0) won.push(o); else won.splice(at, 0, o); if (w.name === me.name && !w.show) { total += b.k.pts; hotseat.score(me, total); if (b.k.gold) hotseat.win(me); } if (b.k.gold) gold = 40; for (const o of heap) feel(o, "joy", 1.6 + random()); };
const TINY = board(90, 90);
const badge = (c, p, x, y, s = 1) => { c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = "rgba(90,30,20,.35)"; disc(c, 2, 4, 32); c.fillStyle = p.k.gold ? "#ffd75e" : "#fff9ea"; disc(c, 0, 0, 32); c.fillStyle = p.k.gold ? "#e8482f" : css(mix(p.k.col, [255, 255, 255], 0.72)); disc(c, 0, 0, 28); c.restore(); TINY.clearRect(0, 0, 90, 90); plush(TINY, p.k, 45, 48, 21 * s, 0, "joy"); c.drawImage(TINY.canvas, round(x - 45), round(y - 45)); };
const label = (c, p, x, y) => { const col = hex(p.color || "#e8482f"); c.fillStyle = css(col); pill(c, x - 39, y - 9, 78, 18, 9); c.fill(); named(c, p.name || " ", x, y + 0.5, 66, 13, 10, lum(col) > 150 ? "#33141c" : "#fff8ea"); };
const SHELF = board(690, 100); let shelfN = 0;
const shelve = () => { const c = SHELF; c.clearRect(0, 0, 690, 100); shown.forEach((p, i) => { const [x, y] = SLOT(i); badge(c, p, x - 364, y - 606 - 3); label(c, p, x - 364, y - 606 + 33); }); };
const steps = (p) => {
  const t = p.t, x0 = 240, y0 = 690; let x = x0, y = y0, r = 0, m = "joy";
  if (t < 0.5) { const u = clamp(t / 0.5, 0, 1); x = lerp(x0, 262, u); y = y0 - 240 * outC(u); r = 40 + 70 * outB(u); } else if (t < p.hold) { const u = t - 0.5; x = 262; y = 450 - abs(sin(u * 7)) * 30 * exp(-u * 0.6); r = 110; p.sq = 0.14 * exp(-u * 1.5) * cos(u * 14); } else { const u = ease((t - p.hold) / 0.45), [sx, sy] = p.free ? [560, -120] : SLOT(p.slot); x = lerp(262, sx, u); y = lerp(450, sy - 3, u) - sin(u * PI) * 90; r = lerp(110, p.free ? 62 : 21, u); }
  return [x, y, r, m];
};
const prizes = (dt) => {
  const p = won[0]; if (!p) return; const was = p.t; p.t += dt; p.hold ??= p.k.gold ? 3.1 : 1.75;
  if (was < 0 && p.t >= 0) { SND.pop(); if (p.free) { eep({ k: p.k, r: 0.7, x: 1, d: 0 }, "up"); p.hold = 1.3; } else SND.fanfare(p.k.gold); shake = 6; flash = p.free ? 0 : p.k.gold ? 3 : 1.4; confetti(240, 640, p.free ? 8 : p.k.gold ? 120 : 46, p.k.gold ? 1.35 : 1, ["#fff0d2", "#f2b53c", "#e8482f", "#2b9a92", "#f29a76", p.color || "#e8482f"]); }
  if (p.free && p.t > p.hold + 0.45) { won.shift(); drop(p.k); return; }
  if (was < p.hold && p.t >= p.hold && !p.free) { if (shown.length > 7) { shown.shift(); shelve(); } p.slot = shown.length; }
  if (p.t > p.hold + 0.45) { shown.push(p); shelve(); SND.stamp(); shake = 2.5; const [x, y] = SLOT(p.slot); confetti(x, y, 9, 0.4, ["#f2b53c", "#e8482f", "#fff0d2"]); won.shift(); }
};
const drawPrize = () => {
  const p = won[0]; if (!p || p.t < 0) return; const [x, y, r, m] = steps(p), big = clamp((r - 40) / 60, 0, 1);
  if (big > 0 && !p.free) { g.save(); g.translate(x, y); g.rotate(clock * 0.5); g.fillStyle = p.k.gold ? "rgba(255,215,94,.85)" : "rgba(255,240,210,.8)"; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, q = (i % 2 ? 1.75 : 2.05) * r * big; poly(g, cos(a - 0.12) * r * 0.5, sin(a - 0.12) * r * 0.5, cos(a - 0.1) * q, sin(a - 0.1) * q, cos(a + 0.1) * q, sin(a + 0.1) * q, cos(a + 0.12) * r * 0.5, sin(a + 0.12) * r * 0.5); g.fill(); } g.restore(); }
  if (p.t > p.hold && !p.free) { g.fillStyle = p.k.gold ? "#ffd75e" : "#fff9ea"; disc(g, x, y, r * 1.5 * (1 - big)); }
  if (!PC.of || PC.of !== p) { PC.of = p; } stand(p, x, y, r, m);
  const u = outB((p.t - 0.45) / 0.35) * (1 - ease((p.t - p.hold) / 0.2)); if (u > 0.01 && !p.free) { const col = hex(p.color || "#e8482f"), w = 250 * u; g.save(); g.translate(x, y + 128); g.rotate(-0.035); g.fillStyle = "#5e1420"; pill(g, -w / 2 + 3, -23 * u + 5, w, 46 * u, 23 * u); g.fill(); g.fillStyle = css(col); pill(g, -w / 2, -23 * u, w, 46 * u, 23 * u); g.fill(); if (u > 0.8) { if (!p.tag) { p.tag = TAG; TAG.clearRect(0, 0, 240, 50); named(TAG, p.name || " ", 120, 26, 212, 31, 19, lum(col) > 150 ? "#33141c" : "#fff8ea"); } g.drawImage(TAG.canvas, -120, -25); } g.restore(); g.font = `${58 * u}px Anton`; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.lineJoin = "round"; g.strokeStyle = "#5e1420"; g.lineWidth = 10; g.strokeText(`+${p.k.pts}`, x + 118, y - 74); g.fillStyle = p.k.gold ? "#ffd75e" : "#fff6df"; g.fillText(`+${p.k.pts}`, x + 118, y - 74); }
};
const PC = { of: null }, TAG = board(240, 50), PB = board(420, 420);
const stand = (p, x, y, r, m) => { PB.clearRect(0, 0, 420, 420); plush(PB, p.k, 210, 220, r, sin(p.t * 9) * 0.09, m, { sq: abs(p.sq || 0), sa: (p.sq || 0) > 0 ? PI / 2 : 0 }); g.drawImage(PB.canvas, round(x - 210), round(y - 220)); };

// ---------- more of them, from above ----------
const refill = (dt) => {
  const n = heap.length + topUp.length; gold -= dt; if (n < 26 && !claw.got && claw.st === "aim") { const q = 4 + ((random() * 3) | 0); SND.hatch(); for (let i = 0; i < q; i++) topUp.push(0.2 + i * 0.32); }
  for (let i = topUp.length - 1; i >= 0; i--) if ((topUp[i] -= dt) <= 0) { topUp.splice(i, 1); drop(); }
};
const drop = (k) => { const rich = heap.some((b) => b.k.gold), b = body(k || KIND[!rich && gold <= 0 ? 7 : pickKind()], 4.4 + random() * 4.9, 1.1 + random() * 2, 6.6); b.vz = -2; b.w = (random() - 0.5) * 4; feel(b, "wow", 1.1); heap.push(b); eep(b, "up", 0.8); };
const moods = (dt) => {
  const x = hx(), d = hd(), low = claw.st === "drop" || claw.st === "close"; let near = null, n0 = 0.9; if (claw.st === "aim" || claw.st === "go") for (const b of heap) { const h = hypot(b.x - x, b.d - d); if (h < n0 && b.z > 1) (n0 = h), (near = b); }
  for (const b of heap) {
    b.moodT -= dt; b.blink -= dt; if (b.blink < -2 - (b.id % 7) && random() < dt) b.blink = 0.12; b.nap = idle > 5 && !demo && b.asleep && b.id % 4 === 1 ? min(1, b.nap + dt * 0.4) : max(0, b.nap - dt * 2);
    if (b.sorry && (b.asleep || b.calm > 0.05 || abs(b.vz) < 0.4) && b.moodT < 0.1) { b.sorry = false; feel(b, "sad", 2.4); }
    const want = clamp((b.press - 0.02) * 1.5, 0, 0.2), sa = -0.5 * atan2(b.nz, b.nx); if (!b.asleep || b.sq < 0.001) { b.sq += (want - b.sq) * min(1, dt * 14); let q = sa - b.sa; while (q > PI / 2) q -= PI; while (q < -PI / 2) q += PI; b.sa += q * min(1, dt * 9); }
    b.dim = round(clamp((b.d - 0.8) * 0.055 + (1.9 - b.z) * 0.1, 0, 0.3) * 20) / 20;
    { const hide = (low || (claw.st === "lift" && claw.t < 0.9)) && !b.held && b !== claw.pick && b.d < d - 0.25 && abs(px(b.x, b.d) - px(x, d)) < 105 && py(b.z, b.d) - py(claw.z - 0.9, d) < 95 ? 0.62 : 0; b.fade = (b.fade || 0) + (hide - (b.fade || 0)) * min(1, dt * 11); }
    b.look = b.held ? (claw.reach > 0.55 ? "wow" : hx() < 3.6 && claw.st === "carry" ? "joy" : "held") : b.moodT > 0 ? b.mood : low && hypot(b.x - x, b.d - d) < 1.6 ? "wow" : b === near ? "ooh" : b.nap > 0.5 ? "sleep" : b.press > 0.26 && !b.asleep ? "squish" : "calm";
    // a little life while nothing happens
    if (b.asleep && idle > 3 && random() < dt * 0.05) { wake(b); b.vz = b.up = 1.9; b.w = (random() - 0.5) * 3; b.vx = (random() - 0.5) * 0.6; }
  }
};
// ---------- the machine shows how, when nobody plays: a paper hand points, and presses ----------
const demoing = (dt) => {
  if (!demo) { if (idle > demoAt && claw.st === "aim" && !won.length && !topUp.length) { const L = heap.filter((b) => !inChute(b) && b.asleep && b.x > 3.6 && b.x < 8.6).sort((a, b) => b.z - a.z), b = L[(random() * min(5, L.length)) | 0]; if (b) demo = { b, t: 0, x: ptr.x, y: ptr.y, fx: 900, fy: 330, hit: 0, tap: 0 }; } return; }
  const o = demo; o.t += dt; const X = px(o.b.x, o.b.d) + 5, Y = py(o.b.z, o.b.d) + 4, u = ease(o.t / 1.5); o.hx = lerp(o.fx, X, u); o.hy = lerp(o.fy, Y, u); if (claw.st === "aim" && !o.hit) aimAt(o.hx, o.hy);
  if (!o.hit && o.t > 2.0) { o.hit = 1; ptr.x = X; ptr.y = Y; go(); } if (o.hit) o.tap = min(1, o.tap + dt * 4);
  if (claw.got && claw.st === "carry" && claw.x < 4.4) claw.q = min(claw.q, 0.1);
  if (o.hit && o.t > 3 && claw.st === "aim") { demo = null; demoAt = idle + 7; }
};
const hand = () => { const o = demo; if (!o || o.t > 2.6) return; const a = min(1, o.t * 3) * (1 - ease((o.t - 2.3) / 0.28)), k = 1 - 0.16 * sin(clamp((o.t - 1.85) / 0.35, 0, 1) * PI); if (o.hit) { g.strokeStyle = `rgba(255,246,223,${a * (1 - o.tap)})`; g.lineWidth = 6 * (1 - o.tap) + 1; g.beginPath(); g.arc(o.hx, o.hy, 14 + 46 * o.tap, 0, TAU); g.stroke(); } g.save(); g.globalAlpha = a; g.translate(o.hx, o.hy); g.rotate(-0.22); g.scale(k * 1.25, k * 1.25); const f = (c, d) => { g.fillStyle = c; pill(g, -8 - d, -4 - d, 16 + d * 2, 50 + d * 2, 8 + d); g.fill(); pill(g, -10 - d, 26 - d, 44 + d * 2, 36 + d * 2, 13 + d); g.fill(); pill(g, 6 - d, 20 - d, 13 + d * 2, 20 + d * 2, 6 + d); g.fill(); pill(g, 18 - d, 22 - d, 13 + d * 2, 20 + d * 2, 6 + d); g.fill(); g.save(); g.translate(-10, 42); g.rotate(-0.7); pill(g, -7 - d, -20 - d, 14 + d * 2, 32 + d * 2, 7 + d); g.fill(); g.restore(); }; f("#5e1420", 3.5); f("#fffaf0", 0); g.fillStyle = "#e8482f"; pill(g, -7, 62, 38, 13, 4); g.fill(); g.restore(); };

// ---------- one picture ----------
const start = () => { heap.length = 0; for (let i = 0; i < 31; i++) heap.push(body(KIND[i === 0 ? 7 : i === 20 ? 6 : pickKind()], i === 0 ? 6.9 : 3.3 + random() * 6.1, i === 0 ? 0.8 : 0.9 + random() * 2.4, i === 0 ? 0.8 : 1 + i * 0.42)); for (let t = 0; t < 9; t += STEP) { settle(STEP, []); for (const b of heap) if (inChute(b) || b.z < 0) { b.x = 4 + random() * 4; b.z = 5; b.vx = b.vz = 0; } if (t > 3 && heap.every((b) => b.asleep)) break; } for (const b of heap) b.moodT = 0; };
inner(); outer(); start();
let bumped = 0, ringZ = 1;
const frame = (t) => {
  requestAnimationFrame(frame);
  const dt = clamp((t - last) / 1000, 0, 0.05); last = t; clock += dt; idle += dt; press = max(0, press - dt * 3); shake *= exp(-dt * 10); flash = max(0, flash - dt); count++;
  if (slowFor > 0) { slowFor -= dt; if (slowFor <= 0) { slowTo = 1; cam.tk = 1; } } slow += (slowTo - slow) * min(1, dt * 16);
  plate(); if (claw.st === "aim" && !demo) aimAt(ptr.x, ptr.y); demoing(dt);
  acc += dt * slow; while (acc >= STEP) { acc -= STEP; drive(STEP); settle(STEP, solid()); }
  for (let i = heap.length - 1; i >= 0; i--) { const b = heap[i]; const v = -b.vz; if (b.fell > 3.2 && v < b.fell * 0.4 && clock > bumped) { bumped = clock + 0.09; SND.bump(b.fell, (px(b.x, b.d) - 640) / 700); } b.fell = v; if (b.z < -1.4) { heap.splice(i, 1); prize(b); } }
  if (claw.got && claw.slip > wasSlip + 0.07) { wasSlip = claw.slip; SND.creak(); if (claw.reach > 0.6 && !claw.got.gasp) { claw.got.gasp = 1; SND.gasp(); } }
  moods(dt); refill(dt); prizes(dt); flyBits(dt * slow); bed();
  const v = hypot(claw.vx, claw.vd) + abs(claw.vz) * 0.9, n = at0(); motor.k.gain.setTargetAtTime(min(0.05, v * 0.013), n, 0.04); motor.s.frequency.setTargetAtTime(62 + v * 14 - claw.vz * 5, n, 0.05); motor.s2.frequency.setTargetAtTime(126 + v * 29 - claw.vz * 10, n, 0.05); motor.f.frequency.setTargetAtTime(380 + v * 90, n, 0.05);
  // where we look from
  const e = min(1, dt * (slowFor > 0 ? 7 : 3.4)), far = slowFor > 0, grab = claw.st === "drop" || claw.st === "close" || (claw.st === "lift" && claw.t < 0.35); if (grab && !far) (cam.tk = 1.2), (cam.tx = px(hx(), hd())), (cam.ty = 400); else if (!far) (cam.tx = 640), (cam.ty = 360), (cam.tk = 1); cam.k += (cam.tk - cam.k) * e; cam.x += (cam.tx - cam.x) * e; cam.y += (cam.ty - cam.y) * e; if (cam.tk === 1 && abs(cam.k - 1) < 0.004) (cam.k = 1), (cam.x = 640), (cam.y = 360);
  // Thirty pictures a second are sent, so thirty are painted. The steps between them paint anew those who have turned or changed their face.
  if (count % 2 && count > 1) { let left = 6; const need = []; for (const b of heap) { if (b.z > 7.4) continue; const s = stale(b); if (s > 0.3) need.push([s, b]); } need.sort((a, b) => b[0] - a[0]); for (const [s, b] of need) { if (left-- <= 0 && s < 8) break; paintBody(b); } return; }
  const mx = W / 2 / cam.k, my = H / 2 / cam.k; let ox = W / 2 - clamp(cam.x, mx, W - mx) * cam.k, oy = H / 2 - clamp(cam.y, my, H - my) * cam.k; if (cam.k === 1) (ox = 0), (oy = 0); let jx = 0, jy = 0; if (shake > 0.4) { jx = round((random() - 0.5) * shake); jy = round((random() - 0.5) * shake); ox += jx; oy += jy; }
  g.setTransform(cam.k, 0, 0, cam.k, ox, oy); g.drawImage(BACK.canvas, 0, 0);
  const list = [[CD + 0.001, chuteBack], [CD - 0.4, chuteSide]]; for (const b of heap) if (b.z < 7.4) list.push([inChute(b) ? CD - 0.2 : b.d - b.z * 0.25, b.k.gold ? () => { drawBody(b); glitter(b); } : () => drawBody(b)]);
  const kd = hd(), kz = claw.z * 0.25, low = claw.st !== "aim" && claw.st !== "go"; list.push([kd + 0.55 - kz, () => finger(2)], [kd - 0.35 - kz, () => { head(clock); finger(0); finger(1); }]); if (claw.got) { const b = claw.got; for (const q of list) if (q[0] === b.d - b.z * 0.25) q[0] = kd - 0.1 - kz; }
  list.sort((a, b) => b[0] - a[0]); for (const q of list) q[1]();
  if ((claw.st === "aim" && claw.t > 0.3) || claw.st === "go" || claw.st === "wind") { const x = hx(), d = hd(), h = (ringZ += (under(x, d) - ringZ) * 0.4), s = sc(d), k = 1 + 0.05 * sin(clock * 6) - (claw.st === "go" ? 0.2 : 0), X = px(x, d), Y = py(h + 0.02, d), y1 = py(claw.z - 1.2, d); g.fillStyle = css(mix(TINT, [255, 255, 255], 0.6), 0.75); for (let i = 0; i < 9; i++) { const u = ((i + clock * 1.6) % 9) / 9; disc(g, X, lerp(y1, Y, u), 1.8 + u); } const q = claw.st === "aim" ? min(1, (claw.t - 0.3) * 5) * k : k; g.drawImage(SPOT.canvas, X - s * 0.95 * q, Y - s * 0.4 * q, s * 1.9 * q, s * 0.8 * q); }
  g.setTransform(1, 0, 0, 1, jx, jy); g.drawImage(FRONT.canvas, 0, 0); if (shown.length) g.drawImage(SHELF.canvas, 364, 606);
  // the flap
  const p = won[0], f = p ? (p.t < 0 ? 0.12 * abs(sin(p.t * 30)) : 1 - ease((p.t - 0.5) / 0.3)) : 0; g.fillStyle = f > 0.5 ? "#8d2620" : "#c43a2a"; const fy = 623 + 100 * (1 - f); poly(g, 156, 623, 324, 623, 324 + f * 12, fy, 156 - f * 12, fy); g.fill(); if (f < 0.5) { g.fillStyle = "#e8604a"; g.fillRect(156, 623, 168, 5); g.fillStyle = "#fff0d2"; star(g, 240, 672 - f * 40, 24); }
  desk();
  // bulbs, that run round, and all together when somebody has won
  const run = floor(clock * (flash > 0 ? 9 : 2.4)); for (const [x, y, , k] of BULBS) if (flash > 0 ? run % 2 === 0 || (k + run) % 3 === 0 : (k + run) % 3 !== 0) g.drawImage(LAMP.canvas, x - 32, y - 32);
  drawPrize(); drawBits(); hand();
};
for (const b of heap) b.blink = -random() * 6;
moods(0); for (const b of heap) paintBody(b);
requestAnimationFrame(frame);
})();
