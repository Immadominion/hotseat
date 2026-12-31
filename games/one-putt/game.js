/* @name One Putt
   @hint Pull back and let go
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

// ---------- colour and light. The sun is low, on the left. ----------
const hex = (s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
const css = (c, a) => (a === undefined ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`);
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const SUN = [1.12, 1.02, 0.84], SHADE = [0.36, 0.4, 0.58];
const lit = (c, l) => { const m = mix(SHADE, SUN, clamp(l, 0, 1)); return [min(255, c[0] * m[0]), min(255, c[1] * m[1]), min(255, c[2] * m[2])]; };
const sunX = -0.515, sunY = 0.441, sunZ = 0.735, KX = 0.7, KY = -0.6;   // where the sun is, and how far a shadow falls for each unit of height
const glow = (nx, ny, nz) => clamp(0.13 + 1.0 * max(0, nx * sunX + ny * sunY + nz * sunZ), 0, 1), TOP = glow(0, 0, 1);
const C = { turf1: hex("#b3c94a"), turf2: hex("#8fb23f"), rough: hex("#6d8f36"), rough2: hex("#86a542"), cream: hex("#fff0cf"), honey: hex("#e79b4e"), soil: hex("#7a4a2f"), clay: hex("#cf7f4c"), sand: hex("#eabb7c"), rock: hex("#a98474"), deep: hex("#7c6266"), water: hex("#2c8f91"), brick: hex("#d9573a"), teal: hex("#2f7f7a"), gold: hex("#f2b53c"), ink: hex("#3a2a2c") };

// ---------- the view: a slanted look at a small world. x runs down to the right, y down to the left, z up ----------
const SP = 0.6, CP = 0.8, R2 = Math.SQRT1_2;
let V = { A: 45, B: 27, C: 50, cx: 640, cy: 200, S: 64 };
const X = (x, y) => V.cx + (x - y) * V.A, Y = (x, y, z) => V.cy + (x + y) * V.B - z * V.C;
const plane = (c, z = 0, gx = 0, gy = 0, k = 1) => c.setTransform(V.A * k, (V.B - gx * V.C) * k, -V.A * k, (V.B - gy * V.C) * k, V.cx * k, (V.cy - z * V.C) * k);
const flat = (c, k = 1) => c.setTransform(k, 0, 0, k, 0, 0);
const path = (c, p, open) => { c.beginPath(); for (let i = 0; i < p.length; i++) i ? c.lineTo(p[i][0], p[i][1]) : c.moveTo(p[i][0], p[i][1]); if (!open) c.closePath(); };
const quad = (c, ax, ay, bx, by, cx, cy, dx, dy) => { c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.lineTo(cx, cy); c.lineTo(dx, dy); c.closePath(); c.fill(); };
const disc = (c, x, y, rx, ry = rx, t = 0) => { c.beginPath(); c.ellipse(x, y, rx, ry, t, 0, TAU); c.fill(); };

// ---------- shapes on the ground ----------
/** Corners with a radius each, as a line of points. */
const rounded = (p, open) => {
  const o = [], n = p.length;
  p.forEach((q, i) => {
    const r = q[2] || 0, a = p[(i + n - 1) % n], b = p[(i + 1) % n];
    if (!r || (open && (i === 0 || i === n - 1))) return void o.push([q[0], q[1]]);
    const la = hypot(a[0] - q[0], a[1] - q[1]), lb = hypot(b[0] - q[0], b[1] - q[1]);
    const ux = (a[0] - q[0]) / la, uy = (a[1] - q[1]) / la, vx = (b[0] - q[0]) / lb, vy = (b[1] - q[1]) / lb;
    const th = Math.acos(clamp(ux * vx + uy * vy, -1, 1)), l = min(r / Math.tan(th / 2), la * 0.5, lb * 0.5), k = l * Math.tan(th / 2), m = hypot(ux + vx, uy + vy) || 1, d = k / sin(th / 2);
    const cx = q[0] + ((ux + vx) / m) * d, cy = q[1] + ((uy + vy) / m) * d;
    let s = atan2(q[1] + uy * l - cy, q[0] + ux * l - cx), e = atan2(q[1] + vy * l - cy, q[0] + vx * l - cx), t = e - s;
    while (t > PI) t -= TAU; while (t < -PI) t += TAU;
    const steps = max(2, ceil((abs(t) * k) / 0.22));
    for (let j = 0; j <= steps; j++) o.push([cx + cos(s + (t * j) / steps) * k, cy + sin(s + (t * j) / steps) * k]);
  });
  return o;
};
const ring = (x, y, r, n = 40, ry = r) => Array.from({ length: n }, (_, i) => [x + cos((i / n) * TAU) * r, y + sin((i / n) * TAU) * ry]);
const area = (p) => { let s = 0; for (let i = 0, n = p.length; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const inside = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const dense = (p, step, open) => { const o = []; for (let i = 0, n = p.length; i < n - (open ? 1 : 0); i++) { const a = p[i], b = p[(i + 1) % n], l = hypot(b[0] - a[0], b[1] - a[1]), k = max(1, ceil(l / step)); for (let j = 0; j < k; j++) o.push([lerp(a[0], b[0], j / k), lerp(a[1], b[1], j / k)]); } if (open) o.push(p[p.length - 1]); return o; };
/** The same line, moved sideways. */
const beside = (p, d, open) => p.map((q, i) => {
  const n = p.length, a = open && i === 0 ? null : p[(i + n - 1) % n], b = open && i === n - 1 ? null : p[(i + 1) % n];
  let x1 = 0, y1 = 0, x2 = 0, y2 = 0;
  if (a) { const l = hypot(q[0] - a[0], q[1] - a[1]) || 1; x1 = (q[1] - a[1]) / l; y1 = -(q[0] - a[0]) / l; }
  if (b) { const l = hypot(b[0] - q[0], b[1] - q[1]) || 1; x2 = (b[1] - q[1]) / l; y2 = -(b[0] - q[0]) / l; }
  if (!a) (x1 = x2), (y1 = y2); if (!b) (x2 = x1), (y2 = y1);
  const mx = x1 + x2, my = y1 + y2, k = (2 * d) / max(0.5, mx * mx + my * my);
  return [q[0] + mx * k, q[1] + my * k];
});
const hull = (p) => { p = p.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = (q) => { const o = []; for (const v of q) { while (o.length > 1 && (o[o.length - 1][0] - o[o.length - 2][0]) * (v[1] - o[o.length - 2][1]) - (o[o.length - 1][1] - o[o.length - 2][1]) * (v[0] - o[o.length - 2][0]) <= 0) o.pop(); o.push(v); } o.pop(); return o; }; return half(p).concat(half(p.reverse())); };
const wave1 = (() => { const r = dice(77), t = Array.from({ length: 256 }, r); return (x) => { const i = floor(x), f = x - i, a = t[i & 255], b = t[(i + 1) & 255]; return a + (b - a) * f; }; })();

// ---------- grass ----------
const grain = (n, lo, hi, a, b, seed) => {
  const c = board(256, 256), r = dice(seed);
  c.lineWidth = 1.2; c.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const x = r() * 256, y = r() * 256, l = lo + r() * (hi - lo), k = (r() - 0.35) * l * 0.5;
    c.strokeStyle = r() < 0.5 ? a : b;
    for (const ox of [0, 256]) { c.beginPath(); c.moveTo(x - (x > 200 ? ox : 0), y); c.lineTo(x - (x > 200 ? ox : 0) + k, y - l); c.stroke(); }
  }
  return g.createPattern(c.canvas, "repeat");
};
const LAWN = grain(2600, 2, 4, "rgba(255,246,170,.17)", "rgba(28,74,36,.17)", 5), MEADOW = grain(2300, 4, 9, "rgba(255,226,120,.24)", "rgba(24,60,38,.26)", 9);

// ---------- things to stand on the land ----------
const VL = [-0.676, -0.62, 0.4];                                 // the sun, as the picture sees it
/** A ball of leaves: a hundred small dabs, each with the light it gets. */
const leaves = (c, x, y, R, col, r, ry = R) => {
  c.fillStyle = css(lit(col, 0.02)); disc(c, x, y, R * 0.97, ry * 0.97);
  const n = (R * ry) / 4.6 | 0;
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = sqrt((i + 0.5) / n), nx = cos(a) * d, ny = sin(a) * d, nz = sqrt(max(0, 1 - d * d));
    const l = nx * VL[0] + ny * VL[1] + nz * VL[2], s = R * (0.1 + r() * 0.1) + 1;
    c.fillStyle = css(mix(lit(col, 0.12 + 1.0 * l + (r() - 0.5) * 0.24), [255, 214, 120], l > 0.6 ? (l - 0.6) * 0.8 : 0));
    disc(c, x + nx * R * 0.95, y + ny * ry * 0.95, s, s * 0.62, a);
  }
};
/** A round thing standing up: a post, a tower, a cone. */
const turned = (c, x, y, z0, r0, z1, r1, col, top = col, bend = 0) => {
  const S = V.S, sx = X(x, y), y0 = Y(x, y, z0), y1 = Y(x, y, z1), a = r0 * S, b = r1 * S;
  const q = c.createLinearGradient(sx - max(a, b), 0, sx + max(a, b), 0);
  q.addColorStop(0, css(lit(col, 0.72))); q.addColorStop(0.3, css(lit(col, 0.86))); q.addColorStop(0.62, css(lit(col, 0.32))); q.addColorStop(1, css(lit(col, 0.04)));
  c.fillStyle = q; c.beginPath(); c.moveTo(sx - b, y1); c.quadraticCurveTo(sx - (a + b) / 2 + bend * S, (y0 + y1) / 2, sx - a, y0); c.ellipse(sx, y0, a, a * SP, 0, PI, 0, true); c.quadraticCurveTo(sx + (a + b) / 2 - bend * S, (y0 + y1) / 2, sx + b, y1); c.closePath(); c.fill();
  if (b > 0.5) { c.fillStyle = css(lit(top, TOP)); disc(c, sx, y1, b, b * SP); }
};
const block = (c, x0, y0, z0, x1, y1, z1, col, top = col) => {
  c.fillStyle = css(lit(col, glow(0, 1, 0))); quad(c, X(x0, y1), Y(x0, y1, z1), X(x1, y1), Y(x1, y1, z1), X(x1, y1), Y(x1, y1, z0), X(x0, y1), Y(x0, y1, z0));
  c.fillStyle = css(lit(col, glow(1, 0, 0))); quad(c, X(x1, y0), Y(x1, y0, z1), X(x1, y1), Y(x1, y1, z1), X(x1, y1), Y(x1, y1, z0), X(x1, y0), Y(x1, y0, z0));
  c.fillStyle = css(lit(top, TOP)); quad(c, X(x0, y0), Y(x0, y0, z1), X(x1, y0), Y(x1, y0, z1), X(x1, y1), Y(x1, y1, z1), X(x0, y1), Y(x0, y1, z1));
};
const KINDS = {
  // round tree
  oak: { h: 2.5, w: 1.15, r: 0.14, make(c, x, y, z, k, col, r) { const S = V.S * k; turned(c, x, y, z, 0.13 * k, z + 1.1 * k, 0.07 * k, hex("#8a5a3c")); const sx = X(x, y), sy = Y(x, y, z + 1.45 * k); leaves(c, sx + 0.42 * S, sy + 0.12 * S, 0.42 * S, col, r); leaves(c, sx - 0.36 * S, sy + 0.16 * S, 0.46 * S, col, r); leaves(c, sx + 0.04 * S, sy - 0.2 * S, 0.6 * S, col, r); } },
  // a cypress
  spire: { h: 2.7, w: 0.6, r: 0.16, make(c, x, y, z, k, col, r) { const S = V.S * k; turned(c, x, y, z, 0.08 * k, z + 0.3 * k, 0.07 * k, hex("#8a5a3c")); const sx = X(x, y), sy = Y(x, y, z); for (let i = 0; i < 7; i++) { const t = i / 6; leaves(c, sx, sy - (0.42 + t * 1.75) * S, (0.36 - t * t * 0.27) * S, col, r, (0.42 - t * 0.12) * S); } } },
  // trimmed into balls
  topiary: { h: 2.1, w: 0.6, r: 0.13, make(c, x, y, z, k, col, r) { const S = V.S * k; turned(c, x, y, z, 0.22 * k, z + 0.28 * k, 0.26 * k, C.brick, hex("#5a3a2a")); turned(c, x, y, z + 0.2 * k, 0.05 * k, z + 1.7 * k, 0.04 * k, hex("#8a5a3c")); const sx = X(x, y), sy = Y(x, y, z); leaves(c, sx, sy - 0.72 * S, 0.38 * S, col, r); leaves(c, sx, sy - 1.42 * S, 0.27 * S, col, r); } },
  bush: { h: 0.9, w: 0.6, r: 0.3, make(c, x, y, z, k, col, r) { const S = V.S * k, sx = X(x, y), sy = Y(x, y, z); leaves(c, sx - 0.2 * S, sy - 0.2 * S, 0.27 * S, col, r); leaves(c, sx + 0.2 * S, sy - 0.18 * S, 0.24 * S, col, r); leaves(c, sx, sy - 0.32 * S, 0.3 * S, col, r); } },
  rock: { h: 0.6, w: 0.6, r: 0.3, make(c, x, y, z, k, col, r) { const n = 7, p = [], S = V.S * k, sx = X(x, y), sy = Y(x, y, z); for (let i = 0; i < n; i++) { const a = (i / n) * TAU; p.push([cos(a) * 0.42 * (0.8 + r() * 0.35), sin(a) * 0.26 * (0.8 + r() * 0.35)]); } const t = [-0.06, -0.42]; for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; c.fillStyle = css(lit(col, clamp(0.5 - m[0] * 1.1 - m[1] * 0.7, 0.03, 1))); quad(c, sx + a[0] * S, sy + a[1] * S, sx + b[0] * S, sy + b[1] * S, sx + (t[0] + b[0] * 0.4) * S, sy + (t[1] + b[1] * 0.4) * S, sx + (t[0] + a[0] * 0.4) * S, sy + (t[1] + a[1] * 0.4) * S); } c.fillStyle = css(lit(col, 0.92)); c.beginPath(); p.forEach((q, i) => c[i ? "lineTo" : "moveTo"](sx + (t[0] + q[0] * 0.42) * S, sy + (t[1] + q[1] * 0.42) * S)); c.fill(); } },
  lamp: { h: 2.3, w: 0.75, r: 0.06, make(c, x, y, z, k) { const S = V.S * k, sx = X(x, y); turned(c, x, y, z, 0.12, z + 0.12, 0.09, C.ink); turned(c, x, y, z, 0.04, z + 1.5, 0.03, C.ink); const sy = Y(x, y, z + 1.62); const q = c.createRadialGradient(sx, sy, 1, sx, sy, 0.6 * S); q.addColorStop(0, "rgba(255,226,140,.75)"); q.addColorStop(1, "rgba(255,200,110,0)"); c.fillStyle = q; disc(c, sx, sy, 0.6 * S); c.fillStyle = "#fff3c4"; disc(c, sx, sy, 0.13 * S); turned(c, x, y, z + 1.74, 0.16, z + 1.9, 0.02, C.ink); } },
  bench: { h: 0.8, w: 0.9, r: 0.2, make(c, x, y, z) { block(c, x - 0.5, y - 0.18, z + 0.26, x + 0.5, y - 0.12, z + 0.62, C.brick); block(c, x - 0.42, y - 0.12, z, x - 0.34, y + 0.12, z + 0.2, C.ink); block(c, x + 0.34, y - 0.12, z, x + 0.42, y + 0.12, z + 0.2, C.ink); block(c, x - 0.5, y - 0.14, z + 0.2, x + 0.5, y + 0.16, z + 0.27, C.brick); } },
};
/** What the shadow of something standing at (x, y) covers: from height a to height b, so wide. */
const cast = (c, x, y, a, b, r) => { c.lineWidth = r * 2; c.lineCap = "round"; c.beginPath(); c.moveTo(x + a * KX, y + a * KY); c.lineTo(x + b * KX + 0.001, y + b * KY); c.stroke(); };
const SHADOWS = {
  oak: (c, x, y, k) => { cast(c, x, y, 0, 1.4 * k, 0.07 * k); cast(c, x, y, 1.25 * k, 1.75 * k, 0.56 * k); }, spire: (c, x, y, k) => { cast(c, x, y, 0.2 * k, 1.4 * k, 0.3 * k); cast(c, x, y, 1.2 * k, 2.3 * k, 0.14 * k); },
  topiary: (c, x, y, k) => { cast(c, x, y, 0, 0.3 * k, 0.24 * k); cast(c, x, y, 0, 1.6 * k, 0.05 * k); cast(c, x, y, 0.62 * k, 0.82 * k, 0.34 * k); cast(c, x, y, 1.35 * k, 1.5 * k, 0.24 * k); }, bush: (c, x, y, k) => cast(c, x, y, 0.1, 0.45 * k, 0.36 * k),
  rock: (c, x, y, k) => cast(c, x, y, 0.05, 0.3 * k, 0.32 * k), lamp: (c, x, y) => { cast(c, x, y, 0, 1.8, 0.035); cast(c, x, y, 1.55, 1.75, 0.13); }, bench: (c, x, y) => { c.beginPath(); hull([[x - 0.5, y + 0.1], [x + 0.5, y + 0.1], [x - 0.5 + 0.6 * KX, y - 0.15 + 0.6 * KY], [x + 0.5 + 0.6 * KX, y - 0.15 + 0.6 * KY], [x - 0.5 + 0.6 * KX, y + 0.6 * KY], [x + 0.5, y - 0.15]]).forEach((p, i) => c[i ? "lineTo" : "moveTo"](p[0], p[1])); c.fill(); },
};

// ---------- what lies buried in the cut of an island ----------
const BURIED = [
  (c, l) => { for (const [x, y] of [[0, 0], [0.22, 0.05], [0.1, -0.17]]) { c.fillStyle = css(lit([250, 246, 236], l)); disc(c, x, y, 0.11); c.fillStyle = css(lit([190, 180, 176], l)); disc(c, x + 0.03, y + 0.03, 0.07); c.fillStyle = css(lit([255, 252, 244], l + 0.1)); disc(c, x - 0.015, y - 0.015, 0.075); } },   // lost balls
  (c, l) => { c.strokeStyle = css(lit([250, 232, 200], l)); c.lineWidth = 0.05; c.beginPath(); for (let i = 0; i < 60; i++) { const a = i * 0.24, r = 0.02 + i * 0.0045; c.lineTo(cos(a) * r, sin(a) * r); } c.stroke(); },                                                                                                    // a snail of stone
  (c, l) => { c.fillStyle = css(lit([246, 232, 206], l)); c.lineWidth = 0.09; c.strokeStyle = c.fillStyle; c.lineCap = "round"; c.beginPath(); c.moveTo(-0.24, 0.06); c.lineTo(0.24, -0.06); c.stroke(); for (const s of [-1, 1]) { disc(c, s * 0.27, -s * 0.12, 0.075); disc(c, s * 0.29, -s * 0.0, 0.075); } },               // a bone
  (c, l) => { c.fillStyle = css(lit([120, 70, 40], l)); c.fillRect(-0.24, -0.1, 0.48, 0.28); c.beginPath(); c.ellipse(0, -0.1, 0.24, 0.13, 0, PI, TAU); c.fill(); c.fillStyle = css(lit(C.gold, l + 0.2)); c.fillRect(-0.24, -0.12, 0.48, 0.045); c.fillRect(-0.045, -0.16, 0.09, 0.12); c.fillRect(-0.17, -0.2, 0.035, 0.38); c.fillRect(0.13, -0.2, 0.035, 0.38); },  // somebody's gold
  (c, l) => { c.strokeStyle = css(lit([236, 130, 120], l + 0.1)); c.lineWidth = 0.075; c.lineCap = "round"; c.beginPath(); c.moveTo(-0.3, 0.05); c.bezierCurveTo(-0.15, -0.2, -0.05, 0.2, 0.1, 0); c.quadraticCurveTo(0.2, -0.12, 0.3, 0.02); c.stroke(); c.fillStyle = css(C.ink); disc(c, 0.28, 0, 0.016); },               // a worm
  (c, l) => { c.fillStyle = css(lit([226, 214, 196], l)); c.beginPath(); c.ellipse(0, -0.02, 0.26, 0.19, 0, 0, TAU); c.fill(); c.beginPath(); c.moveTo(0.1, -0.12); c.lineTo(0.56, 0.02); c.lineTo(0.54, 0.14); c.lineTo(0.05, 0.17); c.fill(); c.fillStyle = css(lit(C.ink, 0.5)); disc(c, 0.02, -0.05, 0.065); disc(c, 0.44, 0.04, 0.02); c.fillStyle = css(lit([226, 214, 196], l)); for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(0.14 + i * 0.08, 0.14); c.lineTo(0.18 + i * 0.08, 0.24); c.lineTo(0.22 + i * 0.08, 0.14); c.fill(); } },  // something with teeth
];

// ---------- an island, cut out of the ground with a clean knife ----------
const LAYERS = [[0, C.soil, 0], [0.3, C.clay, 0.1], [0.66, C.sand, 0.13], [0.86, C.clay, 0.12], [1.02, C.rock, 0.16]];
/** The edges of a shape that we can see, as lines of points with where they face. */
const facing = (p) => {
  const n = p.length, s = area(p) > 0 ? 1 : -1, e = p.map((a, i) => { const b = p[(i + 1) % n], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [((b[1] - a[1]) / l) * s, (-(b[0] - a[0]) / l) * s]; });
  const seen = e.map((q) => q[0] + q[1] > 0.02), o = [];
  for (let i = 0; i < n; i++) if (seen[i] && !seen[(i + n - 1) % n]) { const run = { p: [p[i]], n: [] }; for (let j = i; seen[j % n] && run.n.length < n; j++) run.p.push(p[(j + 1) % n]), run.n.push(e[j % n]); o.push(run); }
  return o.sort((a, b) => a.p[0][0] + a.p[0][1] - b.p[0][0] - b.p[0][1]);
};
function* cliff(c, shape, z, deep, seed, haze, fog, rough, cut) {
  const r = dice(seed);
  for (const run of facing(dense(shape, 0.16))) {
    const s = [0]; run.p.forEach((q, i) => i && s.push(s[i - 1] + hypot(q[0] - run.p[i - 1][0], q[1] - run.p[i - 1][1])));
    const end = s.map((v) => cut ? deep : deep + (wave1(v * 1.7 + seed) - 0.5) * 0.5 + (wave1(v * 5 + seed * 3) - 0.5) * 0.22 + (wave1(v * 0.6 + seed * 7) - 0.4) * 0.5);
    // straight parts in one piece
    for (let i = 0; i < run.n.length;) {
      let j = i; while (j < run.n.length && run.n[j][0] * run.n[i][0] + run.n[j][1] * run.n[i][1] > 0.9995) j++;
      const l = glow(run.n[i][0], run.n[i][1], 0), more = j < run.n.length;
      const at = (k, d) => [X(run.p[k][0], run.p[k][1]), Y(run.p[k][0], run.p[k][1], z - d)], over = (X(run.p[j][0], run.p[j][1]) > X(run.p[i][0], run.p[i][1]) ? 1.3 : -1.3) * (more ? 1 : 0.4);
      for (const [k, [from, col, wob]] of LAYERS.entries()) {
        if (rough && k < 4) continue;
        const t0 = rough ? 0 : from;
        c.fillStyle = css(mix(lit(col, l + 0.03), fog, haze + (rough ? 0 : k * 0.035))); c.beginPath();
        for (let q = i; q <= j; q++) { const a = at(q, t0 + (wave1(s[q] * 1.3 + k * 31 + seed) - 0.5) * wob * 2); q === i ? c.moveTo(a[0], a[1]) : c.lineTo(a[0] + (q === j ? over : 0), a[1]); }
        const [d2, , w2] = LAYERS[k + 1] || []; for (let q = j; q >= i; q--) { const a = at(q, d2 === undefined || rough ? end[q] : min(end[q], d2 + (wave1(s[q] * 1.3 + (k + 1) * 31 + seed) - 0.5) * w2 * 2 + 0.02)); c.lineTo(a[0] + (q === j ? over : 0), a[1]); }
        c.fill();
      }
      const long = s[j] - s[i];
      if (long > 0.9) {
        const a = run.p[i], b = run.p[j], tx = (b[0] - a[0]) / long, ty = (b[1] - a[1]) / long;
        c.setTransform((tx - ty) * V.A, (tx + ty) * V.B, 0, V.C, X(a[0], a[1]), Y(a[0], a[1], z));
        for (let q = 0; q < long * 9; q++) { const d = rough ? 0.3 + r() * deep * 0.5 : 0.1 + r() * (deep - 0.35), k = LAYERS[rough || d > 1.02 ? 4 : d > 0.66 ? 2 : d > 0.32 ? 1 : 0][1], w = 0.02 + r() * 0.06; c.fillStyle = css(mix(lit(mix(k, r() < 0.5 ? [255, 236, 200] : [70, 40, 40], 0.3), l), fog, haze)); disc(c, r() * (long - 0.1) + 0.05, d, w, w * 0.62, r()); }
        if (!rough && !cut) for (let u = 0.7 + r() * 0.8; u < long - 0.6; u += 1.5 + r() * 1.6) { c.save(); c.translate(u, 0.5 + r() * (deep - 1.05)); c.rotate((r() - 0.5) * 0.9); const f = 0.85 + r() * 0.3; if (tx - ty < 0) c.scale(-f, f); else c.scale(f, f); BURIED[(r() * BURIED.length) | 0](c, l); c.restore(); }
        if (!rough) for (let q = 0; q < long * 1.6; q++) { const u = r() * long; c.strokeStyle = css(lit([92, 58, 40], l)); c.lineWidth = 0.022; c.beginPath(); c.moveTo(u, 0.05); c.quadraticCurveTo(u + (r() - 0.5) * 0.3, 0.2, u + (r() - 0.5) * 0.5, 0.3 + r() * 0.35); c.stroke(); }
        flat(c);
      }
      i = j;
    }
    yield;
    if (rough) continue;
    // roots and stones that hang on underneath
    c.lineCap = "round";
    if (!cut) for (let q = 2; q < run.p.length - 2; q += 3 + (r() * 9 | 0)) { const a = run.p[q], x = X(a[0], a[1]), y = Y(a[0], a[1], z - end[q]) - 3, l = 8 + r() * 26; c.strokeStyle = css(mix(lit(C.soil, 0.35), fog, haze + 0.15)); c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + (r() - 0.5) * 14, y + l * 0.5, x + (r() - 0.5) * 20, y + l); c.stroke(); }
    // the grass hangs over the edge
    for (let i = 0; i < run.n.length; i++) {
      const a = run.p[i], b = run.p[i + 1], l = glow(run.n[i][0], run.n[i][1], 0.25);
      for (let k = 0; k < 2; k++) {
        const t = (k + r() * 0.5) / 2, x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), w = 3 + r() * 2.4, d = 5 + r() * 9;
        c.fillStyle = css(lit(r() < 0.5 ? C.rough : C.rough2, l)); c.beginPath(); c.moveTo(X(x, y) - w, Y(x, y, z) - 1.5); c.quadraticCurveTo(X(x, y) - w * 0.8, Y(x, y, z) + d * 0.7, X(x, y) + (r() - 0.5) * 3, Y(x, y, z) + d); c.quadraticCurveTo(X(x, y) + w * 0.8, Y(x, y, z) + d * 0.7, X(x, y) + w, Y(x, y, z) - 1.5); c.fill();
      }
    }
    yield;
  }
}

// ---------- laying out a hole ----------
const HW = 0.1, RAIL = 0.25;                                     // half the width of a wooden edge, and its height
const zOf = (l, x, y) => (l.fn ? l.fn(x, y) : l.z + (l.gx || 0) * x + (l.gy || 0) * y);
/** Everything about a hole that can be worked out beforehand: outlines, edges, how large it is drawn. */
const survey = (h) => {
  h.segs = []; h.rails = []; h.posts = []; h.movers = []; h.feats ||= [];
  for (const f of h.feats) { if (f.lane) h.lanes.push(f.lane); if (f.segs) h.segs.push(...f.segs); if (f.mover) h.movers.push(boxed(f.mover)); }
  for (const l of h.lands) { l.o = rounded(l.p); if (area(l.o) < 0) l.o.reverse(); l.z ||= 0; l.ponds = (l.ponds || []).map((p) => ({ p: rounded(p) })); boxed(l); if (l.up) { const e = dense(l.o, 0.3); e.forEach((a, i) => { const b = e[(i + 1) % e.length], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; if (!h.lanes.some((q) => q.solid && inside(q.p, mx, my + 0.12))) h.segs.push([a[0], a[1], b[0], b[1], l.z, l.z, 0.02, -1]); }); } }
  for (const l of h.lanes) {
    const n = l.p.length, open = l.open || [], s = area(l.p) > 0 ? 1 : -1;
    l.z ||= 0;
    if (l.skip) { boxed(l); continue; }
    l.o = rounded(l.p.map((q, i) => (open.includes(i) || open.includes((i + n - 1) % n) ? [q[0], q[1], 0] : q)));
    boxed(l); if (l.bare) continue;
    const chains = [];
    if (!open.length) chains.push([l.p, false]);
    for (const e of open) { const o = []; for (let i = e + 1; ; i++) { o.push(l.p[i % n]); if (open.includes(i % n)) break; } if (o.length > 1) chains.push([o, true]); }
    for (const [p, op] of chains) {
      const q = dense(rounded(p, op), 0.95, op), I = q, O = beside(q, s * 2 * HW, op), M = beside(q, s * HW, op), m = q.length;
      if (op) for (const e of [0, m - 1]) h.posts.push([M[e][0], M[e][1], zOf(l, M[e][0], M[e][1])]);
      for (let i = 0; i < m - (op ? 1 : 0); i++) {
        const j = (i + 1) % m, dx = q[j][0] - q[i][0], dy = q[j][1] - q[i][1], d = hypot(dx, dy) || 1;
        const za = zOf(l, q[i][0], q[i][1]), zb = zOf(l, q[j][0], q[j][1]);
        h.rails.push({ i0: I[i], i1: I[j], o0: O[i], o1: O[j], za, zb, nx: (dy / d) * s, ny: (-dx / d) * s, l });
        h.segs.push([M[i][0], M[i][1], M[j][0], M[j][1], za + RAIL, zb + RAIL, HW, min(za, zb) - 0.5]);
      }
    }
  }
  for (const s of h.extra || []) h.segs.push(s);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const l of h.lands) for (const [x, y] of l.o) { const u = (x - y) * R2, v = (x + y) * R2 * SP - l.z * CP; x0 = min(x0, u); x1 = max(x1, u); y0 = min(y0, v - (h.tall ?? 1.1) * CP); y1 = max(y1, v + (l.deep || 1.5) * CP + 0.35); }
  const S = min(1150 / (x1 - x0), 640 / (y1 - y0), 78);
  h.at = { x: h.cup[0], y: h.cup[1], z: 0 }; { ground(h, h.cup[0], h.cup[1], 9); h.at.z = GZ; ground(h, h.tee[0], h.tee[1], 9); h.tz = GZ; }
  h.V = { S, A: R2 * S, B: R2 * SP * S, C: CP * S, cx: 640 - ((x0 + x1) / 2) * S + (h.dx || 0), cy: 372 - ((y0 + y1) / 2) * S + (h.dy || 0) };
};

// ---------- painting it ----------
const scene = () => ({ I: board(W, H), P: board(1400, 900), occ: [], rails: [], h: null, done: false });
const MASK = board(W / 2, H / 2), DARK = "rgb(92,112,158)";
const railPiece = (c, a) => {
  const out = a.nx + a.ny > 0, p = out ? a.o0 : a.i0, q = out ? a.o1 : a.i1, l = out ? glow(a.nx, a.ny, 0) : glow(-a.nx, -a.ny, 0), za = a.za, zb = a.zb, h = RAIL;
  const x0 = X(p[0], p[1]), x1 = X(q[0], q[1]), y0 = Y(p[0], p[1], za), y1 = Y(q[0], q[1], zb), e = x1 > x0 ? 0.6 : -0.6, H1 = h * V.C;
  c.fillStyle = css(lit(C.honey, l + 0.04)); quad(c, x0 - e, y0 - H1, x1 + e, y1 - H1, x1 + e, y1, x0 - e, y0);
  c.fillStyle = css(lit([150, 84, 50], l), 0.55); quad(c, x0 - e, y0 - H1 * 0.2, x1 + e, y1 - H1 * 0.2, x1 + e, y1, x0 - e, y0);
  const T = (v, z) => [X(v[0], v[1]), Y(v[0], v[1], z + h)], A = T(a.i0, za), B = T(a.i1, zb), D = T(a.o1, zb), E = T(a.o0, za);
  c.fillStyle = css(lit(a.l.edge || C.cream, 0.97)); quad(c, A[0] - e * 0, A[1], B[0], B[1], D[0], D[1], E[0], E[1]);
  c.lineWidth = 1; c.lineCap = "butt";
  c.strokeStyle = "rgba(190,120,60,.45)"; c.beginPath(); c.moveTo(lerp(A[0], E[0], 0.36), lerp(A[1], E[1], 0.36)); c.lineTo(lerp(B[0], D[0], 0.36), lerp(B[1], D[1], 0.36)); c.stroke();
  if (a.joint) { c.strokeStyle = "rgba(120,66,36,.6)"; c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(E[0], E[1]); c.stroke(); }
  c.strokeStyle = "rgba(255,252,232,.95)"; c.lineWidth = 1.3; c.beginPath(); const u = a.nx * sunX + a.ny * sunY > 0 ? [E, D] : [A, B]; c.moveTo(...u[0]); c.lineTo(...u[1]); c.stroke();
};
const railShape = (a) => { const out = a.nx + a.ny > 0, p = out ? a.o0 : a.i0, q = out ? a.o1 : a.i1, f = (v, z) => [X(v[0], v[1]), Y(v[0], v[1], z)]; return { p: hull([f(p, a.za), f(q, a.zb), f(a.i0, a.za + RAIL), f(a.i1, a.zb + RAIL), f(a.o0, a.za + RAIL), f(a.o1, a.zb + RAIL)]), x: p[0], y: p[1], nx: out ? a.nx : -a.nx, ny: out ? a.ny : -a.ny, top: max(a.za, a.zb) + RAIL }; };
const postAt = (c, [x, y, z]) => { turned(c, x, y, z, 0.15, z + 0.36, 0.13, C.honey, C.cream); const s = V.S, X0 = X(x, y), Y0 = Y(x, y, z + 0.46), q = c.createRadialGradient(X0 - 0.05 * s, Y0 - 0.06 * s, 1, X0, Y0, 0.15 * s); q.addColorStop(0, "#fff"); q.addColorStop(0.5, css(lit(C.cream, 0.8))); q.addColorStop(1, css(lit(C.honey, 0.4))); c.fillStyle = q; disc(c, X0, Y0, 0.14 * s); };

/** One hole, a little at a time, so that the game goes on while the next one is being painted. */
function* paint(h, sc) {
  const c = sc.I, r = dice(h.n * 97 + 11), fog = mood(h.n / 8).haze;
  sc.h = h; sc.done = false; sc.occ = []; sc.rails = []; flat(c); c.clearRect(0, 0, W, H); flat(sc.P); sc.P.clearRect(0, 0, 1400, 900);
  let ax = 0, ay = 0, row = 0;
  const lands = h.lands.map((l) => { const b = l.o.reduce((a, q) => [a[0] + q[0], a[1] + q[1]], [0, 0]); return [l, l.up ? 1e3 : (b[0] + b[1]) / l.o.length]; }).sort((a, b) => a[1] - b[1]).map((a) => a[0]);
  for (const land of lands) {
    const mid = land.o.reduce((a, q) => [a[0] + q[0] / land.o.length, a[1] + q[1] / land.o.length], [0, 0]), z = land.z, deep = land.deep || 1.35;
    const lanes = h.lanes.filter((l) => !l.skip && (l.on !== undefined ? h.lands[l.on] === land : inside(land.o, l.p.reduce((a, q) => a + q[0], 0) / l.p.length, l.p.reduce((a, q) => a + q[1], 0) / l.p.length)));
    // underneath: what it was torn out of
    if (!land.up) for (const [k, d, f] of [[0.46, 1.5, 0.5], [0.72, 0.85, 0.3]]) { yield* cliff(c, land.o.map((q) => [lerp(mid[0], q[0], k), lerp(mid[1], q[1], k)]), z - deep * d, deep * 0.75, h.n * 9 + k * 10, f, fog, true); }
    yield* cliff(c, land.o, z, deep, h.n * 13 + 3, 0.0, fog, false, land.up);
    // the meadow on top
    plane(c, z); path(c, land.o); c.fillStyle = css(lit(C.rough, TOP)); c.fill(); flat(c); c.fillStyle = MEADOW; c.fill();
    c.save(); c.clip(); for (let i = 0; i < 26; i++) { const q = land.o[(r() * land.o.length) | 0], t = r(), x = lerp(mid[0], q[0], t), y = lerp(mid[1], q[1], t); c.fillStyle = r() < 0.5 ? "rgba(214,196,80,.13)" : "rgba(40,86,52,.13)"; disc(c, X(x, y), Y(x, y, z), 20 + r() * 50, 9 + r() * 18); } c.restore();
    plane(c, z); path(c, land.o); flat(c); c.strokeStyle = "rgba(255,240,150,.55)"; c.lineWidth = 1.6; c.stroke();
    yield;
    for (const p of land.ponds) {
      plane(c, z); path(c, p.p); flat(c); c.fillStyle = css(lit(C.soil, 0.7)); c.fill(); c.save(); c.clip();
      plane(c, z - 0.17); path(c, p.p); flat(c); const xs = p.p.map((q) => X(q[0], q[1])), ys = p.p.map((q) => Y(q[0], q[1], z)), xa = min(...xs), xb = max(...xs), ya = min(...ys), yb = max(...ys), q = c.createLinearGradient(xa, ya, xb, yb);
      q.addColorStop(0, "#ffe2a0"); q.addColorStop(0.24, "#f3c98c"); q.addColorStop(0.46, "#6fb7a2"); q.addColorStop(1, "#1d6f78"); c.fillStyle = q; c.fill(); c.clip();
      for (let i = 0; i < 60; i++) { const x = lerp(xa, xb, r()), y = lerp(ya, yb, r()), k = (x - xa) / (xb - xa), w = 8 + r() * 46; c.fillStyle = r() < 0.5 ? `rgba(255,240,196,${0.34 - k * 0.24})` : "rgba(16,82,92,.16)"; disc(c, x, y, w, 0.8 + r() * 1.6); }
      c.strokeStyle = "rgba(16,60,70,.4)"; c.lineWidth = 7; plane(c, z - 0.02); path(c, p.p); flat(c); c.stroke(); c.restore();
      const e = dense(p.p, 0.3); for (const q of e) if (r() < 0.62) { const x = q[0] + (r() - 0.5) * 0.12, y = q[1] + (r() - 0.5) * 0.12, w = 4 + r() * 5, X0 = X(x, y), Y0 = Y(x, y, z); c.fillStyle = css(lit(C.rock, 0.2)); disc(c, X0 + 1, Y0 + 1.5, w, w * 0.62); c.fillStyle = css(lit(mix(C.rock, C.cream, 0.3), 0.8)); disc(c, X0 - 0.5, Y0 - 1, w * 0.86, w * 0.5); }
      yield;
    }
    // flowers, where nobody plays
    for (let i = 0; i < 150; i++) {
      const q = land.o[(r() * land.o.length) | 0], t = 0.3 + r() * 0.67, x = lerp(mid[0], q[0], t), y = lerp(mid[1], q[1], t);
      if (lanes.some((l) => inside(l.o, x, y)) || land.ponds.some((p) => inside(p.p, x, y))) continue;
      const X0 = X(x, y), Y0 = Y(x, y, z);
      if (i % 3) { c.strokeStyle = r() < 0.5 ? css(lit(C.rough2, 1)) : css(lit(C.rough, 0.3)); c.lineWidth = 1.5; c.lineCap = "round"; for (const k of [-3, 0, 3]) { c.beginPath(); c.moveTo(X0 + k * 0.5, Y0); c.lineTo(X0 + k, Y0 - 5 - r() * 4); c.stroke(); } }
      else { const k = ["#fff6dc", "#ffd35c", "#ff8f6b"][(r() * 3) | 0]; for (let j = 0; j < 3; j++) { const a = X0 + (r() - 0.5) * 20, b = Y0 + (r() - 0.5) * 11; c.fillStyle = "rgba(24,60,38,.35)"; disc(c, a + 1.5, b + 1.5, 2.4, 1.6); c.fillStyle = k; disc(c, a, b - 1.5, 2.5, 2); c.fillStyle = "rgba(160,90,20,.8)"; disc(c, a, b - 1.3, 0.8); } }
    }
    yield;
    // the green itself, mown in stripes
    for (const l of lanes) {
      if (l.paint) { yield* l.paint(c, l, r); continue; }
      if (l.solid) for (const e of facing(l.o)) for (let i = 0; i < e.n.length; i++) { const a = e.p[i], b = e.p[i + 1]; c.fillStyle = css(lit(C.honey, glow(e.n[i][0], e.n[i][1], 0) * 0.8)); quad(c, X(...a), Y(...a, zOf(l, ...a)), X(...b), Y(...b, zOf(l, ...b)), X(...b), Y(...b, 0), X(...a), Y(...a, 0)); }
      const a = l.dir || 0, ux = cos(a), uy = sin(a), w = l.band || 0.62;
      plane(c, l.z, l.gx, l.gy); path(c, l.o); c.fillStyle = css(lit(C.turf1, TOP)); c.fill(); c.save(); c.clip();
      const pr = l.o.map((q) => q[0] * ux + q[1] * uy); c.fillStyle = css(lit(C.turf2, TOP));
      for (let k = floor(min(...pr) / w / 2) * 2 * w; k < max(...pr); k += 2 * w) { const f = 40; path(c, [[ux * k - uy * f, uy * k + ux * f], [ux * (k + w) - uy * f, uy * (k + w) + ux * f], [ux * (k + w) + uy * f, uy * (k + w) - ux * f], [ux * k + uy * f, uy * k - ux * f]]); c.fill(); }
      path(c, l.o); for (const [lw, al] of [[0.7, 0.05], [0.44, 0.06], [0.24, 0.09], [0.1, 0.14]]) { c.lineWidth = lw; c.strokeStyle = `rgba(20,66,52,${al})`; if (!l.bare) c.stroke(); }
      path(c, l.o); flat(c); c.fillStyle = LAWN; c.fill(); c.restore(); flat(c);
      if (l.bare) { plane(c, l.z, l.gx, l.gy); path(c, l.o); flat(c); c.strokeStyle = "rgba(255,246,190,.5)"; c.lineWidth = 1.5; c.stroke(); }
      yield;
    }
    for (const f of h.feats) if (f.under && h.lands[f.on || 0] === land) { f.under(c, r); yield; }
    // shadows: all of them on one sheet, then laid over the ground at once
    const m = MASK, own = h.rails.filter((a) => lanes.includes(a.l)), props = (h.props || []).filter((p) => (h.lands[p.on || 0]) === land), posts = h.posts.filter((p) => inside(land.o, p[0], p[1]) || lanes.some((l) => hypot(p[0] - l.p[0][0], p[1] - l.p[0][1]) < 30 && abs(p[2] - l.z) < 0.01));
    flat(m); m.clearRect(0, 0, W / 2, H / 2); m.fillStyle = m.strokeStyle = DARK;
    m.save(); plane(m, z, 0, 0, 0.5); path(m, land.o); m.clip();
    for (const a of own) { const k = RAIL + a.za - z; path(m, hull([a.i0, a.i1, a.o0, a.o1, ...[a.i0, a.i1, a.o0, a.o1].map((q) => [q[0] + k * KX, q[1] + k * KY])])); m.fill(); }
    for (const p of props) SHADOWS[p.k]?.(m, p.x, p.y, p.s || 1);
    for (const p of posts) cast(m, p[0], p[1], 0, 0.6, 0.13);
    for (const f of h.feats) if (f.shade && h.lands[f.on || 0] === land) f.shade(m);
    m.restore(); flat(m);
    yield;
    c.globalCompositeOperation = "multiply"; c.drawImage(m.canvas, 0, 0, W, H); c.globalCompositeOperation = "source-over";
    yield;
    // everything that stands up, the far ones first
    const items = [];
    own.forEach((a, i) => { a.joint = i % 2 === 0 && hypot(a.i1[0] - a.i0[0], a.i1[1] - a.i0[1]) > 0.5; items.push([(a.i0[0] + a.i0[1] + a.i1[0] + a.i1[1]) / 2, () => railPiece(c, a)]); sc.rails.push(railShape(a)); });
    for (const p of posts) items.push([p[0] + p[1] + 0.1, () => postAt(c, p)]);
    const stand = (x, y, wide, high, low, make, behind) => {
      const w = ceil(wide * V.S * 2) + 6, t = ceil(high * V.S) + 6, b = ceil(low * V.S) + 4;
      if (ax + w > 1400) (ax = 0), (ay += row + 2), (row = 0);
      const X0 = round(X(x, y) - w / 2), Y0 = round(Y(x, y, z)) - t, was = V, o = { d: x + y, x: X0, y: Y0, w, h: t + b, ax, ay, bx: x, by: y, behind };
      V = { ...was, cx: was.cx - X0 + ax, cy: was.cy - Y0 + ay }; sc.P.save(); sc.P.beginPath(); sc.P.rect(ax, ay, w, t + b); sc.P.clip(); make(sc.P); sc.P.restore(); V = was;
      ax += w + 2; row = max(row, t + b); sc.occ.push(o); c.drawImage(sc.P.canvas, o.ax, o.ay, w, o.h, X0, Y0, w, o.h);
    };
    for (const p of props) { const K = KINDS[p.k], k = p.s || 1; items.push([p.x + p.y, () => stand(p.x, p.y, K.w * k, K.h * k * 0.95, 0.35 * k, (q) => K.make(q, p.x, p.y, z, k, hex(p.c || "#8aa53c"), r))]); }
    for (const f of h.feats) if (f.stand && h.lands[f.on || 0] === land) items.push([f.depth ?? f.x + f.y, () => f.stand(c, stand, r)]);
    items.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < items.length; i++) { items[i][1](); if (i % 5 === 4) yield; }
    yield;
  }
  // the last warmth of the day over all of it
  const q = c.createLinearGradient(120, 60, 1100, 640); q.addColorStop(0, "rgba(255,206,110,.20)"); q.addColorStop(0.45, "rgba(255,190,110,.05)"); q.addColorStop(1, "rgba(70,50,110,.14)");
  c.globalCompositeOperation = "source-atop"; c.fillStyle = q; c.fillRect(0, 0, W, H); c.globalCompositeOperation = "source-over";
  // how high everything is, so that the ball can go behind it
  const N = h.map = { x: 1e9, y: 1e9, w: 0, h: 0 }; let xa = -1e9, ya = -1e9; for (const l of h.lands) { N.x = min(N.x, l.x0); N.y = min(N.y, l.y0); xa = max(xa, l.x1); ya = max(ya, l.y1); }
  N.w = ceil((xa - N.x) * 8) + 1; N.h = ceil((ya - N.y) * 8) + 1; N.d = new Float32Array(N.w * N.h);
  for (let j = 0; j < N.h; j++) { for (let i = 0; i < N.w; i++) { ground(h, N.x + i / 8, N.y + j / 8, 9); N.d[j * N.w + i] = GM ? -99 : GZ; } if (j % 8 === 7) yield; }
  for (const f of h.feats) if (f.before) yield* f.before(r);
  sc.done = true;
}
const hgt = (x, y) => { const N = hole.map; if (!N) return 0; const i = round((x - N.x) * 8), j = round((y - N.y) * 8); return i < 0 || j < 0 || i >= N.w || j >= N.h ? -99 : N.d[j * N.w + i]; };

// ---------- the sky ----------
const MOODS = [
  { sky: ["#7fbdb3", "#cfdcb8", "#fbe3ae", "#fbbd7c", "#f0936a"], haze: "#f6bd8b", cloud: "#fff1d6", under: "#eea184", ink: "#fff6df", far: "#e9a585" },
  { sky: ["#5f9fae", "#b9cdb9", "#fbd9a4", "#f8a873", "#e2745f"], haze: "#f2a580", cloud: "#ffe9cc", under: "#dc8274", ink: "#fff1d8", far: "#d98775" },
  { sky: ["#1f4f63", "#5f8b8a", "#e9b27c", "#f38a55", "#c94f45"], haze: "#dd8262", cloud: "#ffd2a6", under: "#b85c5c", ink: "#ffe9c8", far: "#a9565a" },
].map((m) => ({ sky: m.sky.map(hex), haze: hex(m.haze), cloud: hex(m.cloud), under: hex(m.under), ink: hex(m.ink), far: hex(m.far) }));
const mood = (t) => { t = clamp(t, 0, 1) * 2; const i = min(1, floor(t)), a = MOODS[i], b = MOODS[i + 1], f = t - i, o = { sky: a.sky.map((c, k) => mix(c, b.sky[k], f)) }; for (const k of ["haze", "cloud", "under", "ink", "far"]) o[k] = mix(a[k], b[k], f); return o; };
const heavens = () => ({ S: board(W, H), F: board(1600, 260), N: board(1600, 270), t: -1 });
/** A heap of cloud with a flat foot: many rounds, dark ones first, the light ones up and to the left. */
const cloud = (c, x, y, w, h, m, r, a = 1) => {
  const p = []; for (let i = 0; i < 15; i++) { const t = i / 14, q = sin(t * PI); p.push([x + (t - 0.5) * w, y - q * h * (0.25 + r() * 0.5), (0.16 + q * 0.24 + r() * 0.08) * h * 1.25]); }
  for (const [d, k] of [[0, 0], [0.1, 0.35], [0.2, 0.7], [0.32, 1]]) { c.fillStyle = css(mix(m.under, m.cloud, k), a); for (const q of p) disc(c, q[0] - q[2] * d * 0.9, q[1] - q[2] * d * 1.1, q[2] * (1 - d * 0.85)); }
};
function* sky(h, s) {
  const t = h.n / 8, m = mood(t), r = dice(41 + h.n), c = s.S;
  s.t = t; s.m = m; flat(c);
  let q = c.createLinearGradient(0, 0, 0, H); m.sky.forEach((k, i) => q.addColorStop([0, 0.26, 0.52, 0.78, 1][i], css(k))); c.fillStyle = q; c.fillRect(0, 0, W, H);
  // the sun, large and low
  const sx = 150, sy = 300 + t * 120; q = c.createRadialGradient(sx, sy, 30, sx, sy, 620); q.addColorStop(0, "rgba(255,244,206,.95)"); q.addColorStop(0.16, "rgba(255,226,160,.55)"); q.addColorStop(1, "rgba(255,190,120,0)"); c.fillStyle = q; c.fillRect(0, 0, W, H);
  c.fillStyle = "#fffbe8"; disc(c, sx, sy, 62);
  yield;
  if (t > 0.6) for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(255,244,220,${(t - 0.6) * (0.4 + r())})`; disc(c, r() * W, r() * 230, 0.7 + r() * 1.1); }
  // long thin clouds, high up
  for (let i = 0; i < 9; i++) { const x = r() * W, y = 40 + r() * 250, w = 120 + r() * 300; c.fillStyle = css(m.cloud, 0.10 + r() * 0.12); for (let k = 0; k < 4; k++) disc(c, x + (r() - 0.5) * w * 0.7, y + (r() - 0.5) * 12, w * (0.3 + r() * 0.3), 2.5 + r() * 5); }
  // other islands, far away
  for (const [x, y, k] of [[1196, 452, 1], [905, 165, 0.42], [70, 505, 0.72], [330, 150, 0.42], [1010, 560, 0.5]]) {
    const w = 78 * k, f = css(mix(m.far, m.sky[2], 0.45 - k * 0.2)), l = css(mix(m.cloud, m.far, 0.35)); c.fillStyle = f; c.beginPath(); c.moveTo(x - w, y); for (let i = 0; i <= 10; i++) c.lineTo(x - w + (i / 10) * 2 * w, y + (12 + sin((i / 10) * PI) * 44 + r() * 12) * k); c.lineTo(x + w, y); c.fill();
    disc(c, x, y, w, 9 * k); for (let i = 0; i < 5; i++) { const a = x + (r() - 0.5) * w * 1.3, b = (12 + r() * 16) * k; c.beginPath(); c.ellipse(a, y - b, 7 * k, b, 0, 0, TAU); c.fill(); }
    c.fillStyle = l; disc(c, x - w * 0.25, y - 1.5 * k, w * 0.66, 4 * k);
  }
  yield;
  for (const [cc, w, hh, n, size, a] of [[s.F, 1600, 260, 13, 105, 0.75], [s.N, 1600, 270, 11, 118, 1]]) {
    flat(cc); cc.clearRect(0, 0, w, hh);
    const mm = a < 1 ? { cloud: mix(m.cloud, m.sky[3], 0.3), under: mix(m.under, m.sky[4], 0.4) } : m, base = hh - size * 0.35, list = [];
    for (let i = 0; i < n; i++) list.push([(i + r() * 0.6) * (w / n), base + (r() - 0.3) * 26, size * (1.7 + r() * 1.1), size * (0.5 + r() * 0.42)]);
    for (const [x, y, cw, ch] of list) { const s0 = (r() * 1e6) | 1; for (const o of [-w, 0, w]) if (x + o + cw > 0 && x + o - cw < w) cloud(cc, x + o, y, cw, ch, mm, dice(s0), 1); yield; }
    q = cc.createLinearGradient(0, hh - 90, 0, hh); q.addColorStop(0, css(mm.under, 0)); q.addColorStop(1, css(mix(mm.under, m.sky[4], 0.3), 1)); cc.fillStyle = q; cc.fillRect(0, hh - 90, w, 90);
    yield;
  }
}

// ---------- the ball and what it meets ----------
const G0 = 22, R = 0.2, CUP = 0.35, ROLL = 2.5;
let hole = null, T = 0;                                          // the hole being played, and its own clock
let GZ = 0, GX = 0, GY = 0, GK = 0, GM = null, GF = false;                   // the ground under a point: height, slope, kind (1 green, 2 meadow, 3 water), and what carries it
const boxed = (l) => { l.x0 = min(...l.o.map((p) => p[0])); l.x1 = max(...l.o.map((p) => p[0])); l.y0 = min(...l.o.map((p) => p[1])); l.y1 = max(...l.o.map((p) => p[1])); return l; };
const within = (l, x, y) => x >= l.x0 && x <= l.x1 && y >= l.y0 && y <= l.y1 && inside(l.o, x, y);
const ground = (h, x, y, z) => {
  GZ = -99; GX = GY = 0; GK = 0; GM = null; GF = false;
  const top = z + 0.24;
  for (const l of h.lanes) { if (!within(l, x, y)) continue; const q = zOf(l, x, y); if (q <= top && q > GZ) { GZ = q; GK = 1; if (l.fn) { GF = true; GX = (l.fn(x + 0.01, y) - q) * 100; GY = (l.fn(x, y + 0.01) - q) * 100; } else { GX = l.gx || 0; GY = l.gy || 0; } } }
  for (const m of h.movers) { const u = x - m.x, v = y - m.y; if (!within(m, u, v)) continue; const q = m.z + (m.fn ? m.fn(u, v) : 0); if (q <= top && q > GZ) { GZ = q; GK = 1; GM = m; GX = GY = 0; if (m.fn) { GX = (m.fn(u + 0.01, v) - m.fn(u, v)) * 100; GY = (m.fn(u, v + 0.01) - m.fn(u, v)) * 100; } } }
  for (const l of h.lands) if (!GF && l.z <= top && l.z > GZ + 0.001 && within(l, x, y)) { let wet = false; for (const p of l.ponds) wet ||= inside(p.p, x, y); if (wet) { if (GZ < l.z - 1) GK = 3; } else { GZ = l.z; GK = 2; GX = GY = 0; GM = null; } }
};
const newBall = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, n: [0.5, -0.3, 0.8], on: false, still: true, rest: 0, by: null, t: 0, in: 0, wet: 0, sq: 0 });
/** Off a wall that faces (nx, ny). Gives back how hard it was. */
const bounce = (b, nx, ny, e) => { const v = b.vx * nx + b.vy * ny; if (v >= 0) return 0; b.vx -= (1 + e) * v * nx; b.vy -= (1 + e) * v * ny; const t = b.vx * -ny + b.vy * nx; b.vx -= -ny * t * 0.03; b.vy -= nx * t * 0.03; return -v; };
/** The ball goes on for a moment. What it says to `ev` is what we hear and see. */
const roll = (h, b, dt, ev) => {
  if (b.by) return b.by.run(b, dt, ev);
  if (b.free > 0) b.free -= dt;
  b.vz -= G0 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  for (const s of h.segs) {
    const [ax, ay, bx, by, za, zb, w, low] = s, q = R + w;
    if (b.x < min(ax, bx) - q || b.x > max(ax, bx) + q || b.y < min(ay, by) - q || b.y > max(ay, by) + q) continue;
    const dx = bx - ax, dy = by - ay, t = clamp(((b.x - ax) * dx + (b.y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1), nx = b.x - ax - dx * t, ny = b.y - ay - dy * t, d = hypot(nx, ny);
    if (d >= q || d < 1e-6 || b.z > lerp(za, zb, t) - 0.03 || b.z < low - 0.2) continue;
    b.x += (nx / d) * (q - d); b.y += (ny / d) * (q - d);
    const v = bounce(b, nx / d, ny / d, 0.74); if (v > 0.25) ev?.("wall", v, b, nx / d, ny / d);
  }
  for (const f of h.feats) if (f.touch && f.touch(b, dt, ev)) return;
  const c = h.at, dx = b.x - c.x, dy = b.y - c.y, d = hypot(dx, dy) || 1e-6;
  if (d < CUP && b.z < c.z + 0.35 && (b.in || b.z > c.z - 0.3) && !c.shut) {
    const ux = dx / d, uy = dy / d, up = b.z + R - c.z;
    b.on = false; b.rest = 0;
    if (d < 0.05 + R && b.z > c.z - 0.3 && !b.pole) { const v = bounce(b, ux, uy, 0.12); b.pole = true; b.vx *= 0.75; b.vy *= 0.75; if (v > 0.8) ev?.("pole", v, b); }
    if (up > 0) {                                                // over the edge: it leans on the rim, falls in, or climbs out
      const ex = d - CUP, q = hypot(ex, up);
      if (q < R) { const nx = (ex / q) * ux, ny = (ex / q) * uy, nz = up / q; b.x += nx * (R - q); b.y += ny * (R - q); b.z += nz * (R - q); const v = b.vx * nx + b.vy * ny + b.vz * nz; if (v < 0) { const e = v < -0.8 ? 0.3 : 0; b.vx -= (1 + e) * v * nx; b.vy -= (1 + e) * v * ny; b.vz -= (1 + e) * v * nz; if (v < -0.9) ev?.("rim", -v, b); } }
    } else {
      if (!b.in) b.in = 1e-6;
      if (d > CUP - R * 0.94) { b.x = c.x + ux * (CUP - R * 0.94); b.y = c.y + uy * (CUP - R * 0.94); const v = bounce(b, -ux, -uy, 0.55); if (v > 0.35) ev?.("rattle", v, b); }
      if (b.z < c.z - 0.62) { b.z = c.z - 0.62; if (b.vz < -0.7) ev?.("bottom", -b.vz, b); b.vz = b.vz < -0.7 ? -b.vz * 0.42 : 0; b.vx *= 0.72; b.vy *= 0.72; }
    }
    if (b.in) b.in += dt;
    spin(b, dt); return;
  }
  b.pole = false;
  ground(h, b.x, b.y, b.z);
  if (GK === 0) for (const l of h.lands) if (!l.up && b.z < l.z - 0.24 && b.z > l.z - 2.6 && within(l, b.x, b.y)) {  // into the side of an island
    const px = b.x - b.vx * dt * 1.5, py = b.y - b.vy * dt * 1.5, sx = !within(l, px, b.y), sy = !within(l, b.x, py), v = hypot(b.vx, b.vy); b.x = px; b.y = py; if (sx || !sy) b.vx *= -0.35; if (sy || !sx) b.vy *= -0.35; ev?.("cliff", v, b); break;
  }
  const was = b.on;
  if (b.z <= GZ + 0.004) {
    const l = sqrt(1 + GX * GX + GY * GY), nx = -GX / l, ny = -GY / l, nz = 1 / l, mx = GM ? GM.vx : 0, my = GM ? GM.vy : 0;
    b.z = GZ; b.vx -= mx; b.vy -= my;
    const v = b.vx * nx + b.vy * ny + b.vz * nz;
    if (v < 0) { const hard = v < -1.5, e = hard ? (GK === 2 ? 0.2 : 0.4) : 0; b.vx -= (1 + e) * v * nx; b.vy -= (1 + e) * v * ny; b.vz -= (1 + e) * v * nz; if (hard) { const q = was ? 1 : 1 - 0.5 * min(1, -v / 9); b.vx *= q; b.vy *= q; ev?.("land", -v, b); } b.on = !hard; } else b.on = true;
    const s = hypot(b.vx, b.vy), f = (GK === 2 ? 11 : ROLL + s * 0.09) * dt, steep = hypot(GX, GY) * G0;
    if (s <= f && steep < ROLL) (b.vx = b.vy = 0), b.vz = 0; else if (s > 0) { const k = max(0, s - f) / s; b.vx *= k; b.vy *= k; }
    b.kind = GK; b.car = GM;
    b.rest = s < 0.07 && b.on ? b.rest + dt : 0;
    if (s > 0.02) spin(b, dt);
    b.vx += mx; b.vy += my;
  } else { b.on = false; b.rest = 0; b.car = null; if (was && b.z > GZ + 0.05) ev?.("fly", 0, b); spin(b, dt); if (GK === 3 && b.z < h.lands[0].z - 0.16) b.wet = 1; }
};
const spin = (b, dt) => { const s = hypot(b.vx, b.vy); if (s < 0.01) return; const a = (s * dt) / R, ax = -b.vy / s, ay = b.vx / s, n = b.n, k = cos(a), q = sin(a), d = (ax * n[0] + ay * n[1]) * (1 - k); b.n = [n[0] * k + ay * n[2] * q + ax * d, n[1] * k - ax * n[2] * q + ay * d, n[2] * k + (ax * n[1] - ay * n[0]) * q]; };

// ---------- the things that make nine holes nine ideas ----------
const seg = (ax, ay, bx, by, top, w = 0.02, low = -1, tb = top) => [ax, ay, bx, by, top, tb, w, low];
const vert = (c, x, y, z) => c.transform(V.A, V.B, 0, -V.C, X(x, y), Y(x, y, z));      // an upright sheet facing us on the left: across and up
const tint = (a) => `rgba(38,52,86,${a})`;

/** A wooden ramp: from (x, y), so long, so wide, so high. */
const ramp = (x, y, ang, len, wid, hi, on) => {
  const dx = cos(ang), dy = sin(ang), at = (u, v) => [x + dx * u - dy * v, y + dy * u + dx * v], w = wid / 2, k = hi / len, p = [at(0, -w), at(len, -w), at(len, w), at(0, w)], z = -k * (dx * x + dy * y);
  return {
    x: at(len / 2, 0)[0], y: at(len / 2, 0)[1], on, lane: { p, o: p, bare: true, skip: true, gx: k * dx, gy: k * dy, z },
    segs: [seg(...p[0], ...p[1], 0, 0.02, -1, hi), seg(...p[3], ...p[2], 0, 0.02, -1, hi), seg(...p[1], ...p[2], hi, 0.02, -1)],
    shade(m) { path(m, hull([...p, [p[1][0] + hi * KX, p[1][1] + hi * KY], [p[2][0] + hi * KX, p[2][1] + hi * KY]])); m.fill(); },
    stand(c, stand) {
      const o = this, zt = [0, hi, hi, 0];
      stand(o.x, o.y, len * 0.75 + 0.2, hi + len * 0.6, len * 0.62, (q) => {
        for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) % 4], l = hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l; if (nx + ny <= 0) continue; q.fillStyle = css(lit(C.brick, glow(nx, ny, 0) + 0.05)); quad(q, X(...a), Y(...a, zt[i]), X(...b), Y(...b, zt[(i + 1) % 4]), X(...b), Y(...b, 0), X(...a), Y(...a, 0)); }
        q.save(); q.transform(dx * V.A - dy * V.A, dx * V.B + dy * V.B - k * V.C, -(dx + dy) * V.A, (dx - dy) * V.B, X(x, y), Y(x, y, 0));
        q.fillStyle = css(lit(C.cream, 1)); q.fillRect(0, -w, len, wid); q.strokeStyle = "rgba(170,100,50,.5)"; q.lineWidth = 0.018; for (let i = 1; i < 8; i++) { q.beginPath(); q.moveTo((len * i) / 8, -w); q.lineTo((len * i) / 8, w); q.stroke(); }
        q.fillStyle = css(lit(C.brick, 0.95)); for (let i = 0; i < 3; i++) { const u = len * (0.12 + i * 0.29); q.beginPath(); q.moveTo(u, -w * 0.62); q.lineTo(u + 0.24, 0); q.lineTo(u, w * 0.62); q.lineTo(u + 0.14, w * 0.62); q.lineTo(u + 0.38, 0); q.lineTo(u + 0.14, -w * 0.62); q.fill(); }
        q.restore(); q.strokeStyle = "rgba(255,252,232,.9)"; q.lineWidth = 1.4; q.beginPath(); q.moveTo(X(...p[1]), Y(...p[1], hi)); q.lineTo(X(...p[2]), Y(...p[2], hi)); q.stroke();
      }, (b) => !inside(p, b.x, b.y) && b.z < hi && b.x + b.y < o.x + o.y);
    },
  };
};

/** The mill: its sails sweep the way through. */
const mill = (x, y) => {
  const hz = 2.72, L = 2.5, fy = y + 1.12, at = (t) => t * 0.86;
  return {
    x, y, depth: x + y + 1, phase: 0,
    segs: [seg(x - 1.15, y + 0.86, x - 0.66, y + 0.86, 3, 0.1), seg(x + 0.66, y + 0.86, x + 1.15, y + 0.86, 3, 0.1), seg(x - 0.76, y + 0.86, x - 0.76, y - 0.9, 3, 0.1), seg(x + 0.76, y + 0.86, x + 0.76, y - 0.9, 3, 0.1), seg(x - 1.1, y - 0.86, x - 0.7, y - 0.86, 3, 0.1), seg(x + 0.7, y - 0.86, x + 1.1, y - 0.86, 3, 0.1)],
    shade(m) { cast(m, x, y, 0, 2.6, 0.95); cast(m, x, y, 2.6, 3.4, 0.6); },
    stand(c, stand) {
      stand(x, y, 1.5, 4.4, 1.25, (q) => {
        turned(q, x, y, 0, 1.18, 0.35, 1.12, hex("#b98f78")); turned(q, x, y, 0.3, 1.08, 2.85, 0.76, hex("#f6e3c4"));
        const S = V.S, sx = X(x, y); q.strokeStyle = "rgba(120,72,48,.75)"; q.lineWidth = 2.2; for (const z of [1.75, 2.8]) { const k = lerp(1.08, 0.76, (z - 0.3) / 2.55) * S; q.beginPath(); q.ellipse(sx, Y(x, y, z), k, k * SP, 0, 0.05, PI - 0.05); q.stroke(); }
        q.save(); vert(q, x, y + 1.06, 0); q.beginPath(); q.moveTo(-0.78, 0); q.lineTo(-0.78, 0.72); q.quadraticCurveTo(-0.74, 1.36, 0, 1.42); q.quadraticCurveTo(0.74, 1.36, 0.78, 0.72); q.lineTo(0.78, 0); q.closePath(); q.fillStyle = css(lit(C.brick, 0.62)); q.fill();
        q.beginPath(); q.moveTo(-0.62, 0); q.lineTo(-0.62, 0.7); q.quadraticCurveTo(-0.58, 1.18, 0, 1.22); q.quadraticCurveTo(0.58, 1.18, 0.62, 0.7); q.lineTo(0.62, 0); q.closePath(); q.fillStyle = "#4a2c2a"; q.fill(); q.clip(); q.fillStyle = css(lit(C.turf2, 0.35)); q.beginPath(); q.moveTo(-0.62, 0); q.lineTo(0.62, 0); q.lineTo(0.9, 0.42); q.lineTo(-0.1, 0.42); q.fill(); q.fillStyle = "rgba(255,206,120,.5)"; q.beginPath(); q.moveTo(0.3, 0.42); q.lineTo(0.62, 0.42); q.lineTo(0.62, 1.1); q.lineTo(0.3, 1.2); q.fill(); q.restore();
        q.save(); vert(q, x - 0.05, y + 0.92, 2.0); q.fillStyle = css(lit(C.honey, 0.6)); q.fillRect(-0.22, -0.02, 0.44, 0.5); q.fillStyle = "#ffdf8a"; q.fillRect(-0.16, 0.04, 0.32, 0.38); q.fillStyle = css(lit(C.honey, 0.6)); q.fillRect(-0.02, 0.04, 0.04, 0.38); q.fillRect(-0.16, 0.2, 0.32, 0.04); q.restore();
        turned(q, x, y, 2.82, 0.98, 3.0, 0.95, C.honey); turned(q, x, y, 2.95, 0.96, 4.05, 0.03, C.brick, C.brick, -0.08); q.strokeStyle = "rgba(90,30,24,.35)"; q.lineWidth = 1.3; for (let i = 1; i < 6; i++) { const k = (1 - i / 6) * 0.93 * S, yy = Y(x, y, 2.95 + (i / 6) * 1.1); q.beginPath(); q.ellipse(sx, yy, k, k * SP, 0, 0.1, PI - 0.1); q.stroke(); }
      }, (b) => b.y < y + 0.9 && b.x > x - 1.2);
    },
    touch(b, dt, ev) {
      const pre = b.y - fy; if (abs(pre) > R + 0.07 || b.z > hz + L) return false;
      const a = at(T);
      for (let i = 0; i < 4; i++) {
        const q = a + (i * PI) / 2, ux = sin(q), uz = -cos(q), px = b.x - x, pz = b.z + R - hz, along = px * ux + pz * uz, across = px * uz - pz * ux;
        if (along > 0.3 && along < L + R * 0.6 && abs(across) < 0.2 + R) { const s = pre > 0 ? 1 : -1, v = -b.vy * s; if (v > 0) { b.vy = s * (v * 0.62 + 0.6); b.vx += -0.86 * along * uz * 0.45; ev?.("sail", v, b); } b.y = fy + s * (R + 0.08); }
      }
      return false;
    },
    draw(list) {
      list.push([x + fy + 0.9, () => {
        const a = at(T); g.save(); vert(g, x, fy, hz);
        g.fillStyle = tint(0.2); for (let i = 0; i < 4; i++) { const q = a + (i * PI) / 2, s = sin(q), k = -cos(q), P = (u, v) => [s * u + k * v + 0.2, k * u - s * v - 0.28]; if (abs(P(1.2, 0)[0]) < 1) { path(g, [P(0.4, -0.05), P(1.7, -0.05), P(1.7, 0.42), P(0.4, 0.42)]); g.fill(); } }
        for (let i = 0; i < 4; i++) {
          const q = a + (i * PI) / 2, s = sin(q), k = -cos(q), P = (u, v) => [s * u + k * v, k * u - s * v], l = 0.62 + 0.3 * abs(k);
          g.fillStyle = css(lit(i % 2 ? C.cream : C.brick, l)); path(g, [P(0.42, 0.02), P(L, 0.02), P(L - 0.06, 0.44), P(0.5, 0.4)]); g.fill();
          g.strokeStyle = css(lit(C.honey, 0.55)); g.lineWidth = 0.035; g.beginPath(); for (let j = 0; j < 6; j++) { const u = 0.5 + j * 0.385; g.moveTo(...P(u, -0.03)); g.lineTo(...P(u, 0.43)); } g.moveTo(...P(0.5, 0.22)); g.lineTo(...P(L, 0.23)); g.stroke();
          g.lineWidth = 0.09; g.strokeStyle = css(lit(C.honey, 0.8)); g.beginPath(); g.moveTo(0, 0); g.lineTo(...P(L + 0.05, 0)); g.stroke();
        }
        g.fillStyle = css(lit(C.gold, 0.6)); disc(g, 0, 0, 0.17); g.fillStyle = css(lit(C.gold, 1)); disc(g, -0.03, 0.03, 0.11); g.restore();
      }]);
    },
  };
};

/** Round and over. In at y0, out again at y1. */
const loop = (x, y0, y1) => {
  const r = 1.24, pull = 8, w = 0.46, pt = (a, o = 0, q = r) => { const t = a / TAU, y = y0 + (y1 - y0) * ease(t) + o; return [x + sin(a) * q, y, r - cos(a) * q]; };
  const N = 40, xy = (p) => [X(p[0], p[1]), Y(p[0], p[1], p[2])];
  // which sleepers lie in front of the ball: those on the right and on top, seen from behind
  const near = (a) => sin(a) * CP * R2 - cos(a) * SP > 0.05;
  const bit = (c, i, half) => {
    const a = (i / N) * TAU, b = ((i + 1) / N) * TAU, p = xy(pt(a, -w)), q = xy(pt(a, w)), p2 = xy(pt(b, -w)), q2 = xy(pt(b, w)), l = clamp(0.5 - sin(a) * 0.42 + (near(a) ? 0.1 : 0.05), 0.08, 1);
    if (half && !near(a + 0.08)) { c.fillStyle = css(lit(i % 4 < 2 ? C.turf1 : C.turf2, clamp(0.62 - sin(a) * 0.5, 0.1, 1))); c.strokeStyle = c.fillStyle; c.lineWidth = 0.8; c.beginPath(); c.moveTo(...p); c.lineTo(...q); c.lineTo(...q2); c.lineTo(...p2); c.closePath(); c.fill(); c.stroke(); return; }
    if (half) { if (i % 2 === 0) { const m = xy(pt(a + 0.09, -w * 1.12)), n = xy(pt(a + 0.09, w * 1.12)), m2 = xy(pt(a - 0.05, -w * 1.12)), n2 = xy(pt(a - 0.05, w * 1.12)); c.fillStyle = css(lit(i % 4 ? C.cream : C.brick, l)); quad(c, ...m, ...n, ...n2, ...m2); } return; }
    for (const [u, v] of [[p, p2], [q, q2]]) { c.lineCap = "round"; c.strokeStyle = css(lit(C.gold, l * 0.45)); c.lineWidth = 8.5; c.beginPath(); c.moveTo(...u); c.lineTo(...v); c.stroke(); c.strokeStyle = css(lit(C.gold, l)); c.lineWidth = 5.4; c.beginPath(); c.moveTo(u[0] - 0.8, u[1] - 0.8); c.lineTo(v[0] - 0.8, v[1] - 0.8); c.stroke(); }
  };
  return {
    x, y: (y0 + y1) / 2, depth: x + y0 - 1.4, flash: 0,
    segs: [seg(x - 1.7, (y0 + y1) / 2, x + 1.7, (y0 + y1) / 2, 0.25, 0.1), seg(x + 1.6, (y0 + y1) / 2 + 0.05, x + 1.6, y0 + 0.75, 0.25, 0.1), seg(x - 1.6, (y0 + y1) / 2 - 0.05, x - 1.6, y1 - 0.75, 0.25, 0.1)],
    shade(m) { m.lineCap = "round"; m.lineWidth = 0.12; for (const o of [-w, w]) { m.beginPath(); for (let i = 0; i <= N; i++) { const p = pt((i / N) * TAU, o); m.lineTo(p[0] + p[2] * KX, p[1] + p[2] * KY); } m.stroke(); } m.lineWidth = 0.17; for (let i = 0; i < N; i += 2) { const p = pt((i / N) * TAU, -w), q = pt((i / N) * TAU, w); m.beginPath(); m.moveTo(p[0] + p[2] * KX, p[1] + p[2] * KY); m.lineTo(q[0] + q[2] * KX, q[1] + q[2] * KY); m.stroke(); } },
    under(c) { const m = (y0 + y1) / 2; block(c, x - 1.7, m - 0.1, 0, x + 1.7, m + 0.1, 0.25, C.honey, C.cream); block(c, x + 1.5, m + 0.1, 0, x + 1.7, y0 + 0.7, 0.25, C.honey, C.cream); block(c, x - 1.7, y1 - 0.7, 0, x - 1.5, m - 0.1, 0.25, C.honey, C.cream); },
    stand(c, stand, rr) {
      stand(x, y0 - 0.3, 2.4, 3.3, 1.2, (q) => { for (const h of [1, 0]) for (let i = 0; i < N; i++) if (!near(((i + 0.5) / N) * TAU)) bit(q, i, h); }, () => false);
      stand(x, y0 + 0.02, 2.4, 3.3, 1.2, (q) => { for (const h of [1, 0]) for (let i = 0; i < N; i++) if (near(((i + 0.5) / N) * TAU)) bit(q, i, h); }, (b) => b.by === this || (b.z > 0.3 && b.x < x + 1.5 && b.y < y0 + 0.4));
    },
    touch(b, dt, ev) {
      if (b.z > 0.2 || abs(b.y - y0) > w + 0.05 || abs(b.x - x) > 0.14 || b.vx < 0.8) return false;
      b.by = this; b.a = 0.01; b.v = b.vx; b.vy0 = b.vy * 0.8 + (b.y - y0) * 1.5; b.vy = 0; b.y0 = b.y - y0; ev?.("loop", b.v, b); return true;
    },
    run(b, dt, ev) {
      b.v -= pull * sin(b.a) * dt + 0.35 * dt * sign(b.v); const was = b.a; b.a += (b.v / (r - R)) * dt;
      const p = pt(clamp(b.a, 0, TAU), b.y0 * (1 - b.a / TAU), r - R); b.x = p[0]; b.y = p[1]; b.z = p[2] - R; 
      const vx = cos(b.a) * b.v, vz = sin(b.a) * b.v; b.vx = vx; b.vz = vz; { const s = b.v; b.vx = s; b.vy = 0; spin(b, dt); b.vx = vx; }
      if (floor((was / TAU) * 10) !== floor((b.a / TAU) * 10)) ev?.("tick", abs(b.v), b);
      if (cos(b.a) < -0.05 && b.v * b.v < -cos(b.a) * pull * (r - R)) { b.by = null; b.vy = (y1 - y0) * 0.3; b.z = max(b.z, 0.05); ev?.("off", 1, b); return; }
      if (b.a >= TAU) { b.by = null; b.x = x + 0.16; b.y = y1 + b.y0 * 0.4; b.z = 0; b.vx = b.v; b.vy = b.vy0; b.vz = 0; ev?.("looped", b.v, b); }
      else if (b.a <= 0) { b.by = null; b.x = x - 0.16; b.z = 0; b.vx = -abs(b.v); b.vy = b.vz = 0; }
    },
  };
};

/** Moles. Whoever feeds one gets the ball back somewhere better, if the mole has aimed well. */
const moles = (spots, out, to) => {
  const beat = 2.3, up = (i) => { const n = spots.length, t = (T / beat) % n; if (floor(t) !== i) return 0; const f = t - i; return min(ease(f / 0.13), ease((0.92 - f) / 0.13)); };
  return {
    spots, out, got: null, st: 0, tt: 0, from: 0, spit: 0,
    under(c) {
      for (const [x, y] of [...spots, out]) {
        const z = x === out[0] && y === out[1] ? out[2] : 0, X0 = X(x, y), Y0 = Y(x, y, z), s = V.S;
        c.fillStyle = tint(0.35); disc(c, X0 + 7, Y0 + 2, 0.62 * s, 0.36 * s); const r = dice(9 + (x * 100 | 0));
        for (let i = 0; i < 46; i++) { const a = r() * TAU, d = 0.36 + r() * 0.26, k = 3 + r() * 5; c.fillStyle = css(lit(r() < 0.3 ? C.clay : C.soil, 0.75 - cos(a) * 0.5)); disc(c, X0 + cos(a) * d * s, Y0 + sin(a) * d * s * 0.6 - 2, k, k * 0.7); }
        c.fillStyle = "#2e1a18"; disc(c, X0, Y0, 0.34 * s, 0.2 * s); c.fillStyle = "#1c0f10"; disc(c, X0 + 2, Y0 + 3, 0.29 * s, 0.155 * s);
      }
    },
    touch(b, dt, ev) {
      for (let i = 0; i < spots.length; i++) { const [x, y] = spots[i], d = hypot(b.x - x, b.y - y); if (d < 0.62 && b.z < 0.7 && up(i) > 0.45) { if (this.got || !ev) return false; b.by = this; this.got = b; this.st = 0; this.tt = 0; this.from = i; ev("mole", 1, b); return true; } }
      return false;
    },
    run(b, dt, ev) {
      const o = this, f = spots[o.from]; o.tt += dt; b.vx = b.vy = b.vz = 0;
      if (o.st === 0) { b.x = lerp(b.x, f[0], dt * 12); b.y = lerp(b.y, f[1], dt * 12); b.z = 0.55; if (o.tt > 0.45) (o.st = 1), (o.tt = 0), ev?.("dig", 1, b); }
      else if (o.st === 1) { const t = o.tt / 1.3; b.x = lerp(f[0], out[0], ease(t)); b.y = lerp(f[1], out[1], ease(t)); b.z = -1; if (t >= 1) (o.st = 2), (o.tt = 0), ev?.("pop", 1, b); }
      else { b.x = out[0]; b.y = out[1]; b.z = out[2] + 0.6; if (o.tt > 0.5) { const a = atan2(to[1] - out[1], to[0] - out[0]) + ((floor(T * 240) % 11) - 5) * 0.042, v = 5.1; b.x += cos(a) * 0.5; b.y += sin(a) * 0.5; b.z = out[2] + 0.35; b.vx = cos(a) * v; b.vy = sin(a) * v; b.vz = 1.6; b.by = null; o.got = null; o.spit = 0.6; b.free = 0; ev?.("spit", 1, b); } }
    },
    draw(list, dt) {
      const o = this; o.spit = max(0, o.spit - dt);
      if (o.st === 1 && o.got) { const b = o.got, X0 = X(b.x, b.y), Y0 = Y(b.x, b.y, hgt(b.x, b.y)); list.push([b.x + b.y - 0.3, () => { g.fillStyle = css(lit(C.soil, 0.3)); disc(g, X0 + 3, Y0, 21, 11); g.fillStyle = css(lit(C.clay, 0.7)); disc(g, X0 - 1, Y0 - 5 + sin(T * 40) * 1.5, 17, 10); g.fillStyle = css(lit(C.turf2, 0.9)); disc(g, X0 - 3, Y0 - 9 + sin(T * 40) * 1.5, 10, 5); if (random() < 0.4) crumbs(X0, Y0 - 6, 1, C.soil); }]); }
      const all = spots.map((s, i) => [s[0], s[1], 0, o.got ? (o.st === 0 && o.from === i ? 1 - ease((o.tt - 0.3) / 0.15) : 0) : up(i), o.got && o.from === i]);
      all.push([out[0], out[1], out[2], o.got && o.st === 2 ? ease(o.tt / 0.12) : ease(o.spit / 0.2), o.got && o.st === 2]);
      for (const [x, y, z, u, holds] of all) if (u > 0.01) list.push([x + y, () => mole(X(x, y), Y(x, y, z), u, holds)]);
    },
  };
};
const mole = (x, y, u, holds) => {
  const s = V.S * 0.92, b = ball && !ball.by ? clamp((X(ball.x, ball.y) - x) / 200, -1, 1) : 0, wob = sin(T * 9) * 0.6;
  g.save(); g.beginPath(); g.rect(x - s, y - 2 * s, 2 * s, 2 * s); g.ellipse(x, y, 0.33 * s, 0.19 * s, 0, 0, PI); g.clip(); y += (1 - u) * s * 1.1;
  const q = g.createLinearGradient(x - 0.36 * s, 0, x + 0.36 * s, 0); q.addColorStop(0, "#9b7164"); q.addColorStop(0.4, "#7c574f"); q.addColorStop(1, "#46303a"); g.fillStyle = q;
  g.beginPath(); g.moveTo(x - 0.33 * s, y + 0.3 * s); g.bezierCurveTo(x - 0.38 * s, y - 0.5 * s, x - 0.3 * s, y - 0.98 * s, x + wob, y - 0.98 * s); g.bezierCurveTo(x + 0.3 * s, y - 0.98 * s, x + 0.38 * s, y - 0.5 * s, x + 0.33 * s, y + 0.3 * s); g.fill();
  g.fillStyle = "#e9c3a2"; disc(g, x + b * 3, y - 0.12 * s, 0.2 * s, 0.24 * s);
  const fx = x + b * 6; g.fillStyle = "#f3cdb4"; disc(g, fx, y - 0.5 * s, 0.2 * s, 0.14 * s); g.fillStyle = "#ff7f73"; disc(g, fx + b * 2, y - 0.58 * s, 0.1 * s, 0.075 * s); g.fillStyle = "rgba(255,255,255,.8)"; disc(g, fx - 0.03 * s, y - 0.6 * s, 0.03 * s);
  g.fillStyle = "#fffaf0"; g.fillRect(fx - 0.06 * s, y - 0.44 * s, 0.055 * s, 0.1 * s); g.fillRect(fx + 0.005 * s, y - 0.44 * s, 0.055 * s, 0.1 * s);
  // spectacles, thick ones
  for (const k of [-1, 1]) { g.fillStyle = "#fffdf4"; disc(g, x + k * 0.13 * s + b * 4, y - 0.72 * s, 0.115 * s); g.strokeStyle = "#f2b53c"; g.lineWidth = 2.4; g.beginPath(); g.arc(x + k * 0.13 * s + b * 4, y - 0.72 * s, 0.115 * s, 0, TAU); g.stroke(); g.fillStyle = "#2a1c22"; disc(g, x + k * 0.13 * s + b * 7, y - 0.71 * s, 0.05 * s); }
  if (holds) { g.fillStyle = "#cfc4c4"; disc(g, x, y - 0.18 * s, 0.215 * s); g.fillStyle = "#fffdf6"; disc(g, x - 1.5, y - 0.2 * s, 0.19 * s); }
  g.fillStyle = "#f0a898"; const p = holds ? 0.14 : 0.27; for (const k of [-1, 1]) disc(g, x + k * p * s, y - (holds ? 0.15 : 0.08) * s, 0.09 * s, 0.075 * s);
  g.restore();
};

/** Planks that fly to and fro over nothing. */
const raft = (x0, x1, y, wid, swing, speed, phase, on) => {
  const m = { x: (x0 + x1) / 2, y, z: 0, vx: 0, vy: 0, o: [[(x0 - x1) / 2, -wid / 2], [(x1 - x0) / 2, -wid / 2], [(x1 - x0) / 2, wid / 2], [(x0 - x1) / 2, wid / 2]] }; boxed(m);
  return {
    mover: m, tick(dt) { const a = T * speed + phase; m.y = y + sin(a) * swing; m.vy = cos(a) * swing * speed; m.z = 0; },
    draw(list) {
      const a = m.x + m.x0, b = m.x + m.x1, c = m.y + m.y0, d = m.y + m.y1;
      list.push([a + c - 1.5, () => {
        for (const px of [lerp(a, b, 0.24), lerp(a, b, 0.76)]) { const X0 = X(px, m.y), Y0 = Y(px, m.y, -0.62), k = abs(sin(T * 31 + px)); g.fillStyle = css(lit(C.ink, 0.5)); g.fillRect(X0 - 2, Y0 - 24, 4, 24); g.fillStyle = `rgba(255,226,170,${0.24})`; disc(g, X0, Y0, 34, 11); g.fillStyle = css(lit(C.gold, 0.9)); disc(g, X0, Y0, 6 + 26 * k, 3.5); g.fillStyle = css(lit(C.gold, 0.4)); disc(g, X0, Y0 + 1, 5, 4); }
        block(g, a, c, -0.22, b, d, 0, C.honey, C.cream);
        const n = 7; g.strokeStyle = "rgba(170,100,50,.55)"; g.lineWidth = 1.3; g.beginPath(); for (let i = 1; i < n; i++) { const u = lerp(a, b, i / n); g.moveTo(X(u, c), Y(u, c, 0)); g.lineTo(X(u, d), Y(u, d, 0)); g.moveTo(X(u, d), Y(u, d, 0)); g.lineTo(X(u, d), Y(u, d, -0.22)); } g.stroke();
        g.fillStyle = css(lit(C.brick, TOP)); for (const [e, f] of [[c, c + 0.12], [d - 0.12, d]]) quad(g, X(a, e), Y(a, e, 0), X(b, e), Y(b, e, 0), X(b, f), Y(b, f, 0), X(a, f), Y(a, f, 0));
        g.strokeStyle = "rgba(255,252,232,.9)"; g.lineWidth = 1.4; g.beginPath(); g.moveTo(X(a, d), Y(a, d, 0)); g.lineTo(X(b, d), Y(b, d, 0)); g.stroke();
      }]);
    },
  };
};

/** The gun: it swings by itself, and goes off a moment after it has been fed. */
const cannon = (x, y, on) => {
  const el = 0.62, yaw = (t) => sin(t * 1.3) * 0.24;
  return {
    x, y, on, got: null, tt: 0, kick: 0,
    segs: [],
    under(c) { const S = V.S; c.fillStyle = tint(0.3); disc(c, X(x, y) + 9, Y(x, y, 0) + 3, 0.95 * S, 0.57 * S); turned(c, x, y, 0, 0.95, 0.1, 0.92, C.honey, hex("#8a5a44")); c.strokeStyle = css(lit(C.honey, 0.9)); c.lineWidth = 3; for (const k of [0.8, 0.5]) { c.beginPath(); c.ellipse(X(x, y), Y(x, y, 0.1), k * S, k * SP * S, 0, 0, TAU); c.stroke(); } },
    touch(b, dt, ev) { if (!ev || this.got || hypot(b.x - x, b.y - y) > 0.62 || b.z > 0.6 || b.free > 0) return false; b.by = this; this.got = b; this.tt = 0; ev("load", 1, b); return true; },
    run(b, dt, ev) {
      const o = this; o.tt += dt; b.x = x; b.y = y; b.z = 0.3; b.vx = b.vy = b.vz = 0; b.hid = true;
      if (floor(o.tt * 14) !== floor((o.tt - dt) * 14)) ev?.("fuse", o.tt, b);
      if (o.tt > 1.15) { const a = yaw(T), v = 9.9; b.x = x + cos(a) * cos(el) * 1.55; b.y = y + sin(a) * cos(el) * 1.55; b.z = 0.5 + sin(el) * 1.55; b.vx = cos(a) * cos(el) * v; b.vy = sin(a) * cos(el) * v; b.vz = sin(el) * v; b.by = null; b.hid = false; o.got = null; o.kick = 1; b.free = 0; ev?.("boom", 1, b); }
    },
    draw(list, dt) {
      const o = this; o.kick = max(0, o.kick - dt * 2.4);
      list.push([x + y + 0.3, () => {
        const a = yaw(T), ce = cos(el), se = sin(el), S = V.S, back = -o.kick * o.kick * 0.35, sw = o.got ? 1 + 0.1 * sin(o.tt * 40) * o.tt + 0.12 * ease((o.tt - 0.9) / 0.25) : 1 + o.kick * 0.12;
        const P = (u) => { u += back; return [X(x + cos(a) * ce * u, y + sin(a) * ce * u), Y(x + cos(a) * ce * u, y + sin(a) * ce * u, 0.62 + se * u)]; };
        for (const s of [-1]) wheel(x - sin(a) * 0.42 * s + cos(a) * back, y + cos(a) * 0.42 * s + sin(a) * back, a, S);
        const rr = (u) => (u < 0 ? 0.42 : u > 1.42 ? 0.35 : lerp(0.42, 0.29, u / 1.42)) * sw;
        for (const [d, l] of [[0, 0.08], [0.1, 0.35], [0.22, 0.66], [0.36, 0.95]]) { g.fillStyle = css(lit(C.gold, l)); for (let i = 0; i <= 15; i++) { const u = -0.45 + (i / 15) * 2.0, p = P(u), q = rr(u) * S * (i === 0 ? 0.8 : 1); disc(g, p[0] - q * d * 0.9, p[1] - q * d, q * (1 - d * 1.05)); } }
        for (const u of [0.0, 0.55, 1.1]) { const p = P(u), q = rr(u) * S; g.strokeStyle = css(lit(C.gold, 0.25)); g.lineWidth = 3; g.beginPath(); g.ellipse(p[0], p[1], q * 1.04, q * 0.72, atan2(P(1)[1] - P(0)[1], P(1)[0] - P(0)[0]) + PI / 2, 0, PI); g.stroke(); }
        const p = P(1.58), t = atan2(P(1)[1] - P(0)[1], P(1)[0] - P(0)[0]) + PI / 2, q = 0.35 * S * sw; g.fillStyle = css(lit(C.gold, 0.95)); disc(g, p[0], p[1], q * 1.06, q * 0.78, t); g.fillStyle = "#2b181c"; disc(g, p[0], p[1], q * 0.78, q * 0.56, t);
        for (const s of [1]) wheel(x - sin(a) * 0.42 * s + cos(a) * back, y + cos(a) * 0.42 * s + sin(a) * back, a, S);
        const f = P(-0.3), fy = f[1] - 0.4 * S, len = o.got ? 1 - o.tt / 1.15 : 1; g.strokeStyle = "#5a3a34"; g.lineWidth = 2.5; g.beginPath(); g.moveTo(f[0], fy + 6); g.quadraticCurveTo(f[0] - 4, fy - 12 * len, f[0] - 14 * len, fy - 13 * len); g.stroke();
        if (o.got) { const u = f[0] - 14 * len, w = fy - 13 * len; g.fillStyle = "rgba(255,214,110,.5)"; disc(g, u, w, 11 + random() * 5); g.fillStyle = "#fff6d0"; disc(g, u, w, 4 + random() * 2.5); if (random() < 0.7) spark(u, w); }
      }]);
    },
  };
};
const wheel = (x, y, a, S) => { const X0 = X(x, y), Y0 = Y(x, y, 0.44), q = 0.36 * S; g.save(); g.transform(cos(a), (cos(a) + sin(a)) * SP * 0.71, 0, 1, X0, Y0); g.fillStyle = css(lit(C.brick, 0.12)); disc(g, 0, 0, q); g.strokeStyle = css(lit(C.brick, 0.2)); g.lineWidth = 8; g.beginPath(); g.arc(2.5, 1, q, 0, TAU); g.stroke(); g.strokeStyle = css(lit(C.brick, 0.75)); g.lineWidth = 6; g.beginPath(); g.arc(0, 0, q, 0, TAU); g.stroke(); g.lineWidth = 3.2; g.strokeStyle = css(lit(C.cream, 0.8)); g.beginPath(); for (let i = 0; i < 4; i++) { const t = (i * PI) / 4 + a * 2; g.moveTo(cos(t) * q * 0.9, sin(t) * q * 0.9); g.lineTo(-cos(t) * q * 0.9, -sin(t) * q * 0.9); } g.stroke(); g.fillStyle = css(lit(C.gold, 0.9)); disc(g, 0, 0, q * 0.24); g.restore(); };

/** A rounded piece of ground painted as many small tiles, each with its own light: hills and bowls. */
function* mound(c, fn, x, y, r, z, look) {
  const st = 0.125, n = ceil(r / st);
  for (let s = -2 * n; s <= 2 * n; s++) {
    for (let i = -n; i <= n; i++) {
      const j = s - i; if (j < -n || j > n) continue;
      const a = x + i * st, b = y + j * st, m = hypot(a + st / 2 - x, b + st / 2 - y); if (m > r) continue;
      const p = fn(a, b), q = fn(a + st, b), t = fn(a + st, b + st), u = fn(a, b + st), gx = (q + t - p - u) / (2 * st), gy = (u + t - p - q) / (2 * st), l = 1 / sqrt(1 + gx * gx + gy * gy);
      c.fillStyle = css(look(m, atan2(b - y, a - x), glow(-gx * l, -gy * l, l), (p + t) / 2)); const e = 0.4;
      quad(c, X(a, b), Y(a, b, p) - e, X(a + st, b) + e, Y(a + st, b, q), X(a + st, b + st), Y(a + st, b + st, t) + e, X(a, b + st) - e, Y(a, b + st, u));
    }
    if (s % 6 === 0) yield;
  }
}
const lawn = (k) => (k ? C.turf1 : C.turf2);
/** The hill with a hole at the top that smokes. */
const volcano = (x, y) => {
  const RB = 2.95, RT = 0.86, hi = 1.55, dip = 0.42, fn = (a, b) => { const r = hypot(a - x, b - y); if (r >= RB) return 0; if (r <= RT) { const t = r / RT; return hi - dip * (1 - t * t); } const t = (r - RT) / (RB - RT); return hi * (0.5 + 0.5 * cos(PI * t)); };
  return {
    x, y, fn, puff: 0,
    *patch(c, l, r) {
      plane(c, 0); path(c, l.o); c.save(); c.clip(); for (let k = 12; k > 0; k--) { c.fillStyle = css(lit(lawn(k % 2), TOP)); disc(c, x, y, k * 0.58 + 0.02); }
      path(c, l.o); for (const [lw, al] of [[0.7, 0.05], [0.44, 0.06], [0.24, 0.09], [0.1, 0.14]]) { c.lineWidth = lw; c.strokeStyle = `rgba(20,66,52,${al})`; c.stroke(); } flat(c);
      // the hill's own shadow, long and soft
      c.fillStyle = "rgba(36,66,84,.10)"; plane(c, 0); for (let i = 0; i < 6; i++) { path(c, hull([...ring(x, y, 1.9 - i * 0.12, 20), ...ring(x + 1.5 * KX, y + 1.5 * KY, 1.1 - i * 0.1, 20)])); c.fill(); }
      flat(c); path(c, l.o.map((q) => [X(q[0], q[1]), Y(q[0], q[1], 0)])); c.fillStyle = LAWN; c.fill(); c.restore(); flat(c);
      yield* mound(c, fn, x, y, RB, 0, (m, a, l) => (m < RT - 0.1 ? lit(mix(C.clay, C.soil, 1 - m / RT), l + 0.1) : m < RT + 0.09 ? lit(mix(C.rock, C.clay, 0.4), l + 0.12) : lit(lawn(floor(m / 0.58) % 2 === 0), l)));
      const q = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU; q.push([X(x + cos(a) * RB, y + sin(a) * RB), Y(x + cos(a) * RB, y + sin(a) * RB, 0)]); } for (let i = 0; i < 24; i++) { const a = PI + (i / 24) * PI, b = -PI * 0.75 + (i / 23) * PI; q.push([X(x + cos(b) * RT, y + sin(b) * RT), Y(x + cos(b) * RT, y + sin(b) * RT, hi)]); }
      path(c, hull(q)); c.fillStyle = LAWN; c.fill();
      for (let i = 0; i < 24; i++) { const a = r() * TAU, m = RT + (r() - 0.5) * 0.12, X0 = X(x + cos(a) * m, y + sin(a) * m), Y0 = Y(x + cos(a) * m, y + sin(a) * m, hi - 0.02), w = 4 + r() * 6; c.fillStyle = css(lit(C.rock, 0.12)); disc(c, X0 + 1.5, Y0 + 1.5, w, w * 0.62); c.fillStyle = css(lit(mix(C.rock, C.clay, r() * 0.5), 0.6 - cos(a - 2.3) * -0.3)); disc(c, X0 - 0.5, Y0 - 1, w * 0.86, w * 0.5); }
    },
    draw(list, dt) { this.puff -= dt; if (this.puff < 0) { this.puff = 0.5; smoke(X(x, y) + (random() - 0.5) * 20, Y(x, y, hi - 0.1), 0.5, [255, 226, 200], 14); } const o = this; list.push([x + y - 1, () => { const k = 0.35 + 0.12 * sin(T * 3); for (let i = 3; i > 0; i--) { g.fillStyle = `rgba(255,120,50,${k * 0.3})`; disc(g, X(x, y), Y(x, y, hi - dip), i * 0.27 * V.S, i * 0.16 * V.S); } }]); },
  };
};

/** Mushrooms that kick. */
const shroom = (x, y, s, col) => ({
  x, y, s, sq: 0, sv: 0, r: 0.52 * s,
  shade(m) { cast(m, x, y, 0, 0.5 * s, 0.24 * s); cast(m, x, y, 0.5 * s, 0.86 * s, 0.6 * s); },
  touch(b, dt, ev) {
    const dx = b.x - x, dy = b.y - y, d = hypot(dx, dy), q = 0.5 * s + R; if (d >= q || b.z > 0.95 * s || !d) return false;
    const nx = dx / d, ny = dy / d; b.x = x + nx * q; b.y = y + ny * q; const v = bounce(b, nx, ny, 1);
    if (v > 0.3) { const k = 2.6 + v * 0.06; b.vx += nx * k; b.vy += ny * k; const t = hypot(b.vx, b.vy); if (t > 13) (b.vx *= 13 / t), (b.vy *= 13 / t); if (ev) (this.sv = 9), ev("shroom", v, b, s); } return false;
  },
  draw(list, dt) {
    const o = this; o.sv += (-o.sq * 260 - o.sv * 9) * dt; o.sq += o.sv * dt;
    list.push([x + y, () => {
      const S = V.S * s, X0 = X(x, y), Y0 = Y(x, y, 0), k = clamp(o.sq, -0.35, 0.5), wx = 1 + k * 0.7, hy = 1 - k * 0.75, cy = Y0 - 0.5 * S * hy, a = 0.74 * S * wx, b = 0.62 * S * hy;
      let q = g.createLinearGradient(X0 - 0.24 * S, 0, X0 + 0.26 * S, 0); q.addColorStop(0, "#fff2d6"); q.addColorStop(0.45, "#f3d9b4"); q.addColorStop(1, "#8d7480"); g.fillStyle = q;
      g.beginPath(); g.moveTo(X0 - 0.2 * S, cy); g.quadraticCurveTo(X0 - 0.17 * S, Y0 - 0.1 * S, X0 - 0.3 * S, Y0); g.ellipse(X0, Y0, 0.3 * S, 0.15 * S, 0, PI, 0, true); g.quadraticCurveTo(X0 + 0.17 * S, Y0 - 0.1 * S, X0 + 0.2 * S, cy); g.fill();
      g.fillStyle = css(lit(col, 0.1)); disc(g, X0, cy, a, 0.3 * S); g.fillStyle = css(lit([255, 226, 190], 0.35)); disc(g, X0, cy + 1, a * 0.86, 0.22 * S);
      q = g.createRadialGradient(X0 - a * 0.42, cy - b * 0.72, 2, X0 - a * 0.1, cy - b * 0.2, a * 1.15); q.addColorStop(0, css(mix(lit(col, 1), [255, 244, 210], 0.45))); q.addColorStop(0.35, css(lit(col, 0.92))); q.addColorStop(0.72, css(lit(col, 0.45))); q.addColorStop(1, css(lit(col, 0.08))); g.fillStyle = q;
      g.beginPath(); g.moveTo(X0 - a, cy); g.bezierCurveTo(X0 - a, cy - b * 1.32, X0 + a, cy - b * 1.32, X0 + a, cy); g.ellipse(X0, cy, a, 0.2 * S, 0, 0, PI); g.fill();
      g.strokeStyle = css(lit(C.cream, 0.95), 0.9); g.lineWidth = 0.055 * S; for (const [t, w] of [[0.3, 0.88], [0.72, 0.5]]) { g.beginPath(); g.ellipse(X0, cy - b * t * 0.92, a * w, 0.2 * S * w * 1.15, 0, 0.12, PI - 0.12); g.stroke(); }
    }]);
  },
});

/** Nobody knows where it came from. There is a green on its back, and it blows. */
const WH = board(760, 470);
const whale = (x, y, tee) => {
  const U = 2.35, Wd = 1.0, bow = 0.95, fn = (u, v) => -0.02 * u * u - 0.05 * (v / Wd) * (v / Wd) - (hypot(u - bow, v) < 0.62 ? 0.12 * (1 - (hypot(u - bow, v) / 0.62) ** 2) : 0);
  const m = { x, y, z: -0.08, vx: 0, vy: 0, fn, o: ring(0, 0, U, 36, Wd) }; boxed(m);
  const o = {
    x, y, mover: m, got: null, tt: 0, spray: 0, bx: 0, by: 0,
    tick(dt) { const a = T * 0.8; m.y = y + sin(a) * 0.9; m.vy = cos(a) * 0.9 * 0.8; m.z = -0.08 + (o.got ? -0.14 * ease(o.tt / 0.5) : 0); },
    touch(b, dt, ev) { if (!ev || o.got || b.free > 0) return false; const u = b.x - m.x - bow, v = b.y - m.y; if (hypot(u, v) > 0.42 || b.z > m.z + 0.2 || hypot(b.vx, b.vy - m.vy) > 9.5) return false; b.by = o; o.got = b; o.tt = 0; ev("inhale", 1, b); return true; },
    run(b, dt, ev) { o.tt += dt; b.x = lerp(b.x, m.x + bow, dt * 14); b.y = m.y; b.z = m.z - 0.1 + sin(o.tt * 50) * 0.012 * o.tt; b.vx = b.vy = b.vz = 0; if (o.tt > 1.0) { b.by = null; o.got = null; o.spray = 1; b.free = 0.6; b.vx = 4.42; b.vy = (hole.at.y - m.y) * 0.45; b.vz = 11.4; b.z += 0.2; ev?.("spout", 1, b); } },
    *before(r) { yield* paintWhale(WH, r); },
    draw(list, dt) {
      o.spray = max(0, o.spray - dt * 0.8);
      const X0 = X(m.x, m.y), Y0 = Y(m.x, m.y, m.z);
      list.push([x + y - 3.4, () => {
        g.drawImage(WH.canvas, X0 - 380, Y0 - 250); if (o.got || o.spray > 0) { g.fillStyle = "#23414f"; const p = [X(m.x + bow, m.y), Y(m.x + bow, m.y, m.z - 0.08)]; disc(g, p[0], p[1], 13 + (o.got ? o.tt * 5 : 0), 8 + (o.got ? o.tt * 3 : 0)); }
        const f = sin(T * 1.6) * 0.32, P = (u, v, k = 0) => [X(m.x + u, m.y + v), Y(m.x + u, m.y + v, m.z + 0.42 + k)];   // the flukes, slowly up and down
        for (const s of [-1, 1]) { const a = P(-3.15, 0.1 * s), b = P(-3.5, 0.9 * s, f * 0.6), c = P(-4.35, 1.75 * s, f), d = P(-3.75, 0.7 * s, f * 0.4), e = P(-3.95, 0, f * 0.1); g.fillStyle = css(lit([84, 138, 156], s < 0 ? 0.62 : 0.34)); g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(...b, ...c); g.quadraticCurveTo(...d, ...e); g.closePath(); g.fill(); g.strokeStyle = css(lit([84, 138, 156], s < 0 ? 0.98 : 0.6)); g.lineWidth = 2; g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(...b, ...c); g.stroke(); }
      }]);
      if (o.spray > 0.35 && random() < 0.95) for (let i = 0; i < 3; i++) drop(X(m.x + bow, m.y), Y(m.x + bow, m.y, m.z), 200 + 380 * o.spray);
      else if (random() < 0.02) drop(X(m.x + bow, m.y), Y(m.x + bow, m.y, m.z), 90);
    },
  };
  return o;
};
function* paintWhale(c, r) {
  flat(c); c.clearRect(0, 0, 760, 470); const was = V; V = { ...V, cx: 380, cy: 250 }; const own = V; /* It is painted in turns, and between them V belongs to the hole that is played. */ const S = V.S, SK = [84, 138, 156];
  const body = [], n = 64; for (let i = 0; i <= n; i++) { const t = i / n, u = lerp(-3.7, 3.55, t), q = t < 0.62 ? lerp(0.16, 1.42, pow(sin((t / 0.62) * PI * 0.5), 1.25)) : 1.42 * pow(max(0.02, 1 - pow((t - 0.62) / 0.4, 2.4)), 0.5), top = u < -2.2 ? 0.05 + (-2.2 - u) * 0.36 : u > 2.4 ? -0.06 - (u - 2.4) * 0.32 : 0.02; body.push([X(u, 0), Y(u, 0, top - q * 0.86), q * S * 0.98]); }
  const k = (list, l, dx, dy, s, col) => { c.fillStyle = css(lit(col, l)); for (const [x, y, q] of list) if (q * s > 0.4) disc(c, x + dx * q, y + dy * q, q * s); };
  // a flipper on the far side, then the body from dark to light, then its pale belly
  k(body, 0.02, 0, 0, 1, SK); yield; V = own; k(body, 0.16, -0.05, -0.07, 0.92, SK); k(body, 0.32, -0.1, -0.13, 0.84, SK); yield; V = own; k(body, 0.5, -0.14, -0.2, 0.74, SK); k(body, 0.68, -0.18, -0.27, 0.62, SK); k(body, 0.84, -0.2, -0.34, 0.48, SK); yield; V = own;
  const full = () => { c.beginPath(); for (const [x, y, q] of body) { c.moveTo(x + q, y); c.arc(x, y, q, 0, TAU); } };
  c.save(); full(); c.clip(); c.fillStyle = css(lit([246, 226, 204], 0.66)); c.beginPath(); c.moveTo(X(4.6, 0), Y(4.6, 0, -0.9)); c.bezierCurveTo(X(3, 0), Y(3, 0, -1.3), X(2.2, 0), Y(2.2, 0, -1.62), X(1.2, 0), Y(1.2, 0, -1.5)); c.bezierCurveTo(X(-0.2, 0), Y(-0.2, 0, -1.6), X(-1.6, 0), Y(-1.6, 0, -1.25), X(-3, 0), Y(-3, 0, -0.55)); c.lineTo(X(-2, 0), Y(-2, 0, -5)); c.lineTo(X(5, 0), Y(5, 0, -5)); c.fill();
  for (const [d, al] of [[0, 0.12], [0.25, 0.14], [0.5, 0.16]]) { c.fillStyle = `rgba(60,56,96,${al})`; c.beginPath(); c.moveTo(X(4.8, 0), Y(4.8, 0, -1.5 - d)); c.bezierCurveTo(X(2.6, 0), Y(2.6, 0, -2.5 - d), X(-0.4, 0), Y(-0.4, 0, -2.45 - d), X(-3, 0), Y(-3, 0, -1.0 - d)); c.lineTo(X(-2, 0), Y(-2, 0, -6)); c.lineTo(X(6, 0), Y(6, 0, -6)); c.fill(); }
  c.strokeStyle = "rgba(120,86,96,.5)"; c.lineWidth = 2; for (let i = 0; i < 7; i++) { c.beginPath(); c.moveTo(X(3.35 - i * 0.14, 0), Y(3.35 - i * 0.14, 0, -1.24 - i * 0.16)); c.quadraticCurveTo(X(1.6, 0), Y(1.6, 0, -1.72 - i * 0.2), X(-0.4 + i * 0.12, 0), Y(-0.4 + i * 0.12, 0, -1.84 - i * 0.12)); c.stroke(); }
  for (let i = 0; i < 40; i++) { const u = lerp(-3, 3, r()), z = -0.5 - r() * 0.8; c.fillStyle = r() < 0.6 ? "rgba(255,244,214,.22)" : "rgba(30,60,80,.22)"; disc(c, X(u, 0) + (r() - 0.5) * 40, Y(u, 0, z), 2 + r() * 5, 1.5 + r() * 3); }
  c.restore(); yield; V = own;
  // mouth, and an eye that has seen things
  c.strokeStyle = css(lit(SK, 0.02)); c.lineWidth = 3; c.lineCap = "round"; c.beginPath(); c.moveTo(X(3.62, 0), Y(3.62, 0, -1.0)); c.bezierCurveTo(X(2.7, 0), Y(2.7, 0, -1.35), X(2.0, 0), Y(2.0, 0, -1.5), X(1.45, 0), Y(1.45, 0, -1.18)); c.stroke();
  const ex = X(1.9, 0) - 8, ey = Y(1.9, 0, -1.12); c.fillStyle = css(lit(SK, 0.12)); disc(c, ex, ey, 14.5, 13.5); c.fillStyle = "#fff7e4"; disc(c, ex + 0.5, ey + 0.5, 11.5, 10.8); c.fillStyle = "#2a1c22"; disc(c, ex + 3, ey - 0.5, 7.4); c.fillStyle = "#fff"; disc(c, ex + 0.6, ey - 3.4, 2.7); disc(c, ex + 5, ey + 2.4, 1.3); c.strokeStyle = css(lit(SK, 0.05)); c.lineWidth = 2.4; c.beginPath(); c.arc(ex, ey - 1, 17, PI * 1.2, PI * 1.75); c.stroke();
  c.fillStyle = "rgba(255,150,120,.4)"; disc(c, ex - 14, ey + 14, 9, 6);
  // the near flipper
  const fl = (dx, dy, k) => { const a = X(0.5, 0) + dx, b = Y(0.5, 0, -1.55) + dy; c.beginPath(); c.moveTo(a + 26 * k, b - 6); c.bezierCurveTo(a - 6, b + 26, a - 50, b + 74, a - 112 * k, b + 78); c.bezierCurveTo(a - 92, b + 44, a - 62, b + 8, a - 24 * k, b - 10); c.closePath(); c.fill(); };
  c.fillStyle = "rgba(50,46,86,.28)"; fl(10, 10, 1); c.fillStyle = css(lit(SK, 0.1)); fl(0, 0, 1); c.fillStyle = css(lit(SK, 0.42)); fl(-3, -4, 0.94); c.fillStyle = css(lit(SK, 0.72)); fl(-7, -9, 0.8);
  // moss, then the green, mown like any other
  const g0 = (s) => ring(0, 0, 2.35 + s, 60, 1 + s).map(([u, v]) => { const w = 1 + (s > 0.05 ? (wave1(u * 5 + v * 9 + 40) - 0.5) * 0.16 : 0); return [u * w, v * w]; }), zf = (u, v) => -0.02 * u * u - 0.16 * v * v, P = (p) => p.map(([u, v]) => [X(u, v), Y(u, v, zf(u, v))]);
  path(c, P(g0(0.3))); c.fillStyle = css(lit(C.rough, 0.3)); c.save(); c.translate(1, 6); c.fill(); c.restore(); path(c, P(g0(0.3))); c.fillStyle = css(lit(C.rough, TOP)); c.fill(); c.fillStyle = MEADOW; c.fill();
  for (let i = 0; i < 46; i++) { const a = r() * TAU, [u, v] = [cos(a) * 2.56, sin(a) * 1.24], d = 4 + r() * 9; if (u + v < -0.6) continue; c.fillStyle = css(lit(r() < 0.5 ? C.rough : C.rough2, 0.5)); const x = X(u, v), y = Y(u, v, zf(u, v)); c.beginPath(); c.moveTo(x - 4, y - 2); c.quadraticCurveTo(x - 2, y + d, x, y + d + 2); c.quadraticCurveTo(x + 3, y + d * 0.6, x + 4, y - 2); c.fill(); }
  path(c, P(g0(0))); c.fillStyle = css(lit(C.turf1, TOP)); c.fill(); c.save(); c.clip(); c.fillStyle = css(lit(C.turf2, TOP)); for (let u = -2.4; u < 2.4; u += 0.96) { path(c, P([[u, -1.3], [u + 0.48, -1.3], [u + 0.48, 0], [u + 0.48, 1.3], [u, 1.3], [u, 0]])); c.fill(); } path(c, P(g0(0))); c.fillStyle = LAWN; c.fill(); c.restore(); path(c, P(g0(0))); c.strokeStyle = "rgba(255,246,190,.6)"; c.lineWidth = 1.6; c.stroke();
  const b = [X(0.95, 0), Y(0.95, 0, -0.06)]; c.fillStyle = css(lit(SK, 0.75)); disc(c, b[0], b[1], 0.44 * S, 0.27 * S); c.fillStyle = css(lit(SK, 0.3)); disc(c, b[0] + 1, b[1] + 1, 0.36 * S, 0.21 * S); c.fillStyle = css(lit(SK, 0.0)); disc(c, b[0] + 1, b[1] + 2, 0.24 * S, 0.135 * S);
  V = was;
}

// ---------- nine holes ----------
const HOLES = [
  { // round the pond, off the corner; or straight over it
    lands: [{ p: [[0, 0, 1.3], [11, 0, 1.3], [11, 7.2, 1.5], [0, 7.2, 1.5]], ponds: [[[1.6, 1.2, 1], [7.3, 0.8, 1.1], [7.5, 4, 0.8], [4.6, 4.2, 1], [1.8, 3.9, 1]]] }],
    lanes: [{ p: [[0.6, 4.7, 0.4], [8.3, 4.7, 0.35], [8.3, 0.6, 0.7], [10.3, 0.6, 0.7], [10.3, 5.35], [8.95, 6.7], [0.6, 6.7, 0.7]] }],
    feats: [ramp(2.75, 5.28, -0.489, 1.25, 1, 0.66)],
    props: [{ k: "oak", x: 0.95, y: 0.95, c: "#e98a3a", s: 1.05 }, { k: "spire", x: 0.8, y: 3.4, c: "#3f7d5a" }, { k: "spire", x: 1.5, y: 2.9, c: "#4c8a58", s: 0.75 }, { k: "oak", x: 5.6, y: 0.38, c: "#c7b23a", s: 0.75 }, { k: "bush", x: 10.7, y: 6.5, c: "#d96a45", s: 0.8 }, { k: "topiary", x: 7.9, y: 3.9, c: "#6f9d3c", s: 0.8 }],
    sheep: [[7.9, 0.6], [3.4, 0.55], [2.5, 0.75], [9.9, 6.75]], tee: [1.55, 5.7], cup: [9.3, 1.6],
  },
  { // through the mill
    lands: [{ p: [[0, 0, 1.6], [6, 0, 1.6], [6, 13, 1.4], [0, 13, 1.4]] }], tall: 1.6,
    lanes: [{ p: [[1.1, 0.6, 1.1], [5, 0.6, 1.1], [5, 3.9, 0.8], [3.9, 4.6, 0.3], [3.9, 12.4, 0.7], [2.1, 12.4, 0.7], [2.1, 4.6, 0.3], [1.1, 3.9, 0.8]], dir: PI / 2 }],
    feats: [mill(3, 7)],
    props: [{ k: "oak", x: 0.75, y: 1.6, c: "#e07b3c", s: 0.95 }, { k: "oak", x: 0.9, y: 4.6, c: "#d9a53a", s: 0.7 }, { k: "bush", x: 1, y: 9.4, c: "#7fa040", s: 0.8 }, { k: "spire", x: 5.4, y: 5.4, c: "#3f7d5a", s: 0.8 }, { k: "rock", x: 5.2, y: 11.6, c: "#b59a8c", s: 0.8 }, { k: "bench", x: 5.1, y: 9.4 }],
    sheep: [[5.2, 10.4], [1.1, 10.8], [1.3, 11.6], [5.4, 4.6]], tee: [3, 11.5], cup: [3.35, 1.7],
  },
  { // over the top
    lands: [{ p: [[0, 1.6, 1.2], [9.2, 1.6, 0.5], [9.2, 6.4, 0.5], [0, 6.4, 1.2]] }, { p: [[10.7, 1.4, 0.5], [15.6, 1.4, 1.5], [15.6, 6.2, 1.5], [10.7, 6.2, 0.5]], z: -0.75 }], tall: 1.7,
    lanes: [{ p: [[0.6, 2.3, 0.5], [9.2, 2.3], [9.2, 3.9], [7.2, 3.9, 0.3], [7.2, 5.6, 0.4], [0.6, 5.6, 0.5]], open: [1] }, { p: [[10.7, 2, 0], [13.6, 2, 0.3], [15, 2, 1.2], [15, 5.6, 1.2], [13.3, 5.6, 0.8], [12.6, 4.3, 0.5], [10.7, 4.3, 0]], open: [6], z: -0.75 }],
    feats: [loop(4.9, 4.75, 3.1)],
    props: [{ k: "spire", x: 0.6, y: 1.95, c: "#4c8a58", s: 0.7 }, { k: "oak", x: 1.6, y: 1.95, c: "#e07b3c", s: 0.75 }, { k: "oak", x: 11.6, y: 5.4, on: 1, c: "#d9a53a", s: 0.8 }, { k: "bush", x: 6.9, y: 6.1, c: "#d96a45", s: 0.6 }, { k: "lamp", x: 15.2, y: 1.8, on: 1 }],
    sheep: [[8.3, 5.1], [3, 6.05], [3.9, 6.1], [12.2, 4.9, 1]], tee: [1.5, 4.75], cup: [13.9, 4.15],
  },
  { // feed the mole
    lands: [{ p: [[0, 0, 1.2], [9.2, 0, 1.2], [9.2, 8.6, 1.6], [0, 8.6, 1.6]] }, { p: [[0.3, 0.3, 1], [8.9, 0.3, 1], [8.9, 3.3, 0.3], [0.3, 3.3, 0.3]], z: 0.75, deep: 0.75, up: true }], tall: 1.5,
    lanes: [{ p: [[0.7, 4.9, 0.8], [6, 4.9], [7.5, 4.9], [8.5, 4.9, 0.6], [8.5, 8, 1.2], [0.7, 8, 1.2]], open: [1] }, { p: [[0.85, 0.8, 0.7], [8.3, 0.8, 0.7], [8.3, 2.95, 0.4], [7.5, 2.95], [7.5, 3.3], [6, 3.3], [6, 2.95], [0.85, 2.95, 0.7]], open: [4], z: 0.75, on: 1 }, { p: [[6, 3.3], [7.5, 3.3], [7.5, 4.9], [6, 4.9]], open: [0, 2], z: 0.75 + 0.46875 * 3.3, gy: -0.46875, on: 1, solid: true, dir: PI / 2 }],
    feats: [moles([[2.9, 6.1], [5.4, 7.1], [7.2, 6.3]], [1.9, 1.9, 0.75], [6.7, 1.75])],
    props: [{ k: "oak", x: 1, y: 4, c: "#e07b3c", s: 0.7 }, { k: "bush", x: 4.7, y: 4.1, c: "#d96a45", s: 0.7 }, { k: "spire", x: 8.7, y: 4.3, c: "#3f7d5a", s: 0.7 }, { k: "topiary", x: 0.75, y: 0.75, c: "#7fa040", s: 0.7, on: 1 }],
    sheep: [[2.6, 4.2], [3.5, 3.9], [8.8, 7.6], [5.3, 0.5, 1]], tee: [1.7, 7.1], cup: [6.75, 1.75],
  },
  { // three islands and two planks
    lands: [{ p: [[0, 0, 1], [3.3, 0, 0.2], [3.3, 5.2, 0.2], [0, 5.2, 1]] }, { p: [[5.7, 0, 0.2], [8.1, 0, 0.2], [8.1, 5.2, 0.2], [5.7, 5.2, 0.2]] }, { p: [[10.5, -0.3, 0.2], [14.6, -0.3, 1.4], [14.6, 5.5, 1.4], [10.5, 5.5, 0.2]] }],
    lanes: [{ p: [[0.5, 0.5, 0.6], [3.3, 0.5], [3.3, 4.7], [0.5, 4.7, 0.6]], open: [1] }, { p: [[5.7, 0.5], [8.1, 0.5], [8.1, 4.7], [5.7, 4.7]], open: [1, 3] }, { p: [[10.5, 0.4], [14, 0.4, 1.3], [14, 4.8, 1.3], [10.5, 4.8]], open: [3] }],
    feats: [raft(3.22, 5.78, 2.6, 2.05, 1.05, 1.1, 0), raft(8.02, 10.58, 2.6, 2.05, 1.05, 1.1, -1.3)],
    props: [{ k: "spire", x: 14.1, y: 0.2, on: 2, c: "#3f7d5a", s: 0.7 }, { k: "bush", x: 0.5, y: 4.95, c: "#d96a45", s: 0.5 }, { k: "lamp", x: 0.3, y: 0.3 }, { k: "oak", x: 14, y: 5, on: 2, c: "#e07b3c", s: 0.7 }],
    sheep: [[6.2, 0.25, 1], [7.4, 0.25, 1], [11.4, 0.05, 2], [12.3, 5.15, 2]], tee: [1.4, 2.6], cup: [12.7, 2.6],
  },
  { // the gun
    lands: [{ p: [[0, 1, 1.2], [6.4, 1, 1.2], [6.4, 6.2, 1.2], [0, 6.2, 1.2]] }, { p: ring(12.6, 3.6, 3.15, 40), on: 1 }], tall: 1.4,
    lanes: [{ p: [[0.5, 1.6, 0.6], [3, 1.6, 0.7], [4.5, 2.75, 0.3], [6, 2.75, 0.8], [6, 4.45, 0.8], [4.5, 4.45, 0.3], [3, 5.6, 0.7], [0.5, 5.6, 0.6]] }, { p: ring(12.6, 3.6, 2.75, 40), bare: true, on: 1, bowl: [12.6, 3.6, 1.25, 2.6, 0.72] }],
    feats: [cannon(5.15, 3.6)],
    props: [{ k: "oak", x: 5.5, y: 1.75, c: "#e07b3c", s: 0.8 }, { k: "spire", x: 0.5, y: 1.35, c: "#4c8a58", s: 0.6 }, { k: "rock", x: 5.6, y: 5.5, c: "#b59a8c" }, { k: "bush", x: 4.5, y: 5.6, c: "#d96a45", s: 0.7 }],
    sheep: [[4.6, 1.7], [3.9, 5.75], [12.2, 0.75, 1], [13.2, 0.8, 1]], tee: [1.4, 3.6], cup: [12.95, 3.35],
  },
  { // up, and not too hard
    lands: [{ p: ring(4.9, 4.9, 4.9, 56) }], tall: 1.1,
    lanes: [{ p: ring(4.9, 4.9, 4.3, 56), hill: true }],
    feats: [volcano(5.25, 4.55)],
    props: [], sheep: [[8.9, 2.6], [1.7, 1.7], [2.3, 1.15], [8.2, 8.1]], tee: [1.9, 7.4], cup: [5.25, 4.55],
  },
  { // things that kick
    lands: [{ p: [[0, 0, 1.6], [9, 0, 1.6], [9, 9, 1.8], [0, 9, 1.8]] }], tall: 0.7,
    lanes: [{ p: [[0.7, 0.7, 1.3], [8.3, 0.7, 1.3], [8.3, 8.3, 1.4], [0.7, 8.3, 1.4]], dir: PI / 4 }],
    feats: [shroom(3.5, 5.9, 1, hex("#ef7d3b")), shroom(5.7, 6.8, 0.85, hex("#2f8f86")), shroom(2.1, 4, 0.85, hex("#f0b63e")), shroom(4.75, 3.95, 1.15, hex("#d9553f")), shroom(7.1, 4.9, 0.9, hex("#f0b63e")), shroom(3.3, 1.9, 0.8, hex("#2f8f86")), shroom(7.3, 2.6, 0.7, hex("#ef7d3b"))],
    props: [{ k: "spire", x: 0.45, y: 0.6, c: "#3f7d5a", s: 0.7 }, { k: "bush", x: 8.6, y: 8.5, c: "#d96a45", s: 0.6 }],
    sheep: [[0.4, 7.6], [8.65, 6.7], [8.6, 1.3]], tee: [1.9, 7.2], cup: [6, 1.6],
  },
  { // the last one is alive
    lands: [{ p: [[0, 2, 1.2], [3.5, 2, 0.4], [3.5, 7.2, 0.4], [0, 7.2, 1.2]] }, { p: [[10.2, 1.9, 0.4], [14.9, 1.9, 1.5], [14.9, 7.3, 1.5], [10.2, 7.3, 0.4]] }], tall: 1.3,
    lanes: [{ p: [[0.5, 2.6, 0.6], [3.5, 2.6], [3.5, 6.6], [0.5, 6.6, 0.6]], open: [1] }, { p: [[10.2, 2.5], [14.3, 2.5, 1.3], [14.3, 6.7, 1.3], [10.2, 6.7]], open: [3] }],
    feats: [whale(6.85, 4.6)],
    props: [{ k: "lamp", x: 0.35, y: 2.35 }, { k: "oak", x: 14.3, y: 2.4, on: 1, c: "#e07b3c", s: 0.8 }],
    sheep: [[1.6, 2.25], [2.4, 2.3], [11.6, 2.15, 1], [14.6, 5.4, 1]], tee: [1.4, 4.6], cup: [12.4, 4.6],
  },
];
HOLES.forEach((h, i) => {
  h.n = i;
  for (const l of h.lanes) {
    if (l.hill) { const f = h.feats[0]; l.fn = f.fn; l.paint = (c, a, r) => f.patch(c, a, r); }
    if (l.bowl) {
      const [x, y, a, b, d] = l.bowl; l.fn = (u, v) => { const r = hypot(u - x, v - y); return r >= b ? 0 : r <= a ? -d : -d * (0.5 + 0.5 * cos((PI * (r - a)) / (b - a))); };
      l.paint = function* (c) { plane(c, 0); path(c, l.o); c.fillStyle = css(lit(C.turf1, TOP)); c.fill(); flat(c); yield* mound(c, l.fn, x, y, 2.72, 0, (m, t, k) => lit(lawn(floor(m / 0.45) % 2 === 0), k + (m > 2.55 ? 0 : -0.02))); plane(c, 0); path(c, l.o); flat(c); c.fillStyle = LAWN; c.fill(); c.strokeStyle = "rgba(255,246,190,.65)"; c.lineWidth = 2; c.stroke(); };
    }
  }
  survey(h);
});

// ---------- sound: a few voices that are used again and again ----------
const AC = new AudioContext(), at0 = () => AC.currentTime;
const out0 = AC.createGain(); out0.gain.value = 0.66; out0.connect(AC.destination);
const room = AC.createGain(); room.gain.value = 0.5;
{ // a small room: two echoes that feed each other, darker each time
  const a = AC.createDelay(1), b = AC.createDelay(1), f = AC.createBiquadFilter(), k = AC.createGain(), w = AC.createGain(), p = AC.createStereoPanner(), q = AC.createStereoPanner();
  a.delayTime.value = 0.113; b.delayTime.value = 0.187; f.frequency.value = 2100; k.gain.value = 0.46; w.gain.value = 0.55; p.pan.value = -0.5; q.pan.value = 0.5;
  room.connect(a); a.connect(f); f.connect(b); b.connect(k); k.connect(a); a.connect(p); b.connect(q); p.connect(w); q.connect(w); w.connect(out0);
}
const voices = Array.from({ length: 48 }, (_, i) => { const v = { f: AC.createBiquadFilter(), g: AC.createGain(), p: AC.createStereoPanner(), end: -1 }; v.g.gain.value = 0; v.g.connect(v.f); v.f.connect(v.p); v.p.connect(out0); if (i % 2) v.p.connect(room); return v; });
const hiss = (() => { const b = AC.createBuffer(1, 48000, 48000), d = b.getChannelData(0); for (let i = 0; i < 48000; i++) d[i] = random() * 2 - 1; return b; })();
// One that still rings is never taken: its filter would burst if it were tuned anew. If all are busy, one small sound is left out.
const voice = (wet) => { const t = at0() - 0.08; for (let i = wet ? 1 : 0; i < voices.length; i += 2) if (voices[i].end < t) return voices[i]; return null; };
const shape = (v, t, vol, a, d, pan, type, f, q) => { v.end = t + a + d; v.f.type = type; v.f.frequency.value = f; v.f.Q.value = q; v.p.pan.value = clamp(pan, -0.8, 0.8); const p = v.g.gain; p.value = 0; p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(vol, t + a); p.exponentialRampToValueAtTime(0.0002, t + a + d); p.setValueAtTime(0, t + a + d + 0.01); };
/** A note: how high, how long, how loud, and what it is made of. */
const tone = (f, d, vol, o = {}) => { const t = at0() + (o.in || 0), v = voice(o.wet); if (!v) return; const s = AC.createOscillator(); shape(v, t, vol, o.a || 0.002, d, o.pan || 0, "lowpass", o.cut || 9000, 0.5); s.type = o.type || "sine"; s.frequency.value = f; if (o.to) { s.frequency.setValueAtTime(f, t); s.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || d)); } s.connect(v.g); s.start(t); s.stop(t + (o.a || 0) + d + 0.03); };
const puff = (f, q, d, vol, o = {}) => { const t = at0() + (o.in || 0), v = voice(o.wet); if (!v) return; const s = AC.createBufferSource(); shape(v, t, vol, o.a || 0.001, d, o.pan || 0, o.type || "bandpass", f, q); if (o.to) { v.f.frequency.setValueAtTime(f, t); v.f.frequency.exponentialRampToValueAtTime(o.to, t + d); } s.buffer = hiss; s.start(t, random() * 0.6); s.stop(t + (o.a || 0) + d + 0.03); s.connect(v.g); };
// what lies underneath: the ball on the grass, the wind, and slow warm chords
const turf = (() => { const s = AC.createBufferSource(), f = AC.createBiquadFilter(), k = AC.createGain(); s.buffer = hiss; s.loop = true; f.type = "bandpass"; f.frequency.value = 500; f.Q.value = 0.8; k.gain.value = 0; s.connect(f); f.connect(k); k.connect(out0); s.start(); return { f, k }; })();
const wind = (() => { const s = AC.createBufferSource(), f = AC.createBiquadFilter(), k = AC.createGain(); s.buffer = hiss; s.loop = true; s.playbackRate.value = 0.5; f.type = "lowpass"; f.frequency.value = 420; k.gain.value = 0.02; s.connect(f); f.connect(k); k.connect(out0); s.start(); return { f, k }; })();
const CHORDS = [[146.8, 220, 277.2, 329.6], [123.5, 185, 220, 293.7], [98, 196, 246.9, 293.7], [110, 164.8, 246.9, 277.2]], PENTA = [293.7, 329.6, 370, 440, 493.9, 587.3, 659.3, 740];
const pads = (() => { const f = AC.createBiquadFilter(), k = AC.createGain(); f.frequency.value = 620; k.gain.value = 0.024; f.connect(k); k.connect(out0); k.connect(room); return [0, 1, 2, 3].map((i) => { const a = AC.createOscillator(); a.type = "triangle"; a.frequency.value = CHORDS[0][i]; a.detune.value = i * 5 - 7; a.connect(f); a.start(); return a; }); })();
let chord = 0, chordAt = 0, pluckAt = 1.2, birdAt = 3;
const bed = () => {
  const t = at0();
  if (t > chordAt) { chordAt = t + 7.5; chord = (chord + 1) % 4; pads.forEach((p, i) => p.frequency.setTargetAtTime(CHORDS[chord][i], t, 0.5)); wind.k.gain.setTargetAtTime(0.012 + random() * 0.02, t, 2); }
  if (t > pluckAt) { pluckAt = t + [0.47, 0.94, 0.94, 1.88, 2.82][(random() * 5) | 0]; const f = random() < 0.4 ? CHORDS[chord][1 + ((random() * 3) | 0)] * 2 : PENTA[(random() * 8) | 0]; const v = 0.018 + random() * 0.014, p = random() - 0.5; tone(f, 1.3, v, { wet: 1, pan: p }); tone(f * 3.01, 0.25, v * 0.35, { pan: p }); }
  if (t > birdAt) { birdAt = t + 4 + random() * 9; const f = 2300 + random() * 1300, n = 2 + ((random() * 3) | 0), p = random() * 1.4 - 0.7; for (let i = 0; i < n; i++) tone(f * (1 + random() * 0.1), 0.09, 0.007, { in: i * 0.13, to: f * (0.8 + random() * 0.5), wet: 1, pan: p, a: 0.02 }); }
};
const bell = (f, vol, o = {}) => { tone(f, 1.1, vol, { ...o, wet: 1 }); tone(f * 2.76, 0.35, vol * 0.32, o); tone(f * 5.4, 0.12, vol * 0.16, o); };
const SND = {
  putt: (k) => { puff(2600, 1.2, 0.03, 0.5 * (0.4 + k)); tone(1150, 0.05, 0.3 * (0.4 + k), { to: 700 }); tone(330 + k * 60, 0.11, 0.34 * (0.4 + k), { to: 190, type: "triangle" }); puff(420, 1, 0.09, 0.4 * k); },
  wall: (v, p) => { const k = min(1, v / 9); puff(1500 + k * 900, 2, 0.045, 0.16 + k * 0.42, { pan: p }); tone(480 + random() * 40, 0.085, 0.13 + k * 0.3, { to: 350, type: "triangle", pan: p, wet: 1 }); tone(1230, 0.03, 0.05 + k * 0.12, { pan: p }); },
  land: (v, p) => { const k = min(1, v / 9); puff(300, 0.8, 0.1, 0.12 + k * 0.4, { pan: p }); tone(150, 0.1, 0.1 + k * 0.25, { to: 80, pan: p }); },
  pole: (v, p) => { const k = min(1, v / 8); for (const [f, d, a] of [[1870, 0.5, 0.13], [2930, 0.35, 0.09], [4710, 0.2, 0.06]]) tone(f, d, a * (0.4 + k), { pan: p, wet: 1 }); puff(3800, 1, 0.02, 0.35 * k, { pan: p }); },
  rim: (v, p) => { const k = min(1, v / 5); puff(1350, 5, 0.05, 0.3 + k * 0.5, { pan: p }); tone(620, 0.07, 0.12 + k * 0.18, { to: 540, pan: p }); },
  rattle: (v, p, n) => { const k = min(1, v / 4); puff(880 + n * 90, 7, 0.07, 0.6 + k * 0.7, { pan: p, wet: n & 1 }); tone(410 + n * 28, 0.075, 0.17 + k * 0.2, { to: 360 + n * 28, pan: p }); },
  bottom: (v, p) => { const k = min(1, v / 5); tone(196, 0.2, 0.2 + k * 0.38, { to: 92, pan: p }); puff(620, 4, 0.06, 0.5 * (0.3 + k), { pan: p, wet: 1 }); tone(392, 0.09, 0.12 * k, { pan: p }); },
  sink: (ace) => { const c = CHORDS[chord], n = [c[1], c[2], c[3], c[1] * 2, c[2] * 2, c[3] * 2]; n.slice(0, ace ? 6 : 4).forEach((f, i) => bell(f * 2, 0.1 + i * 0.012, { in: 0.12 + i * (ace ? 0.075 : 0.09), pan: (i % 2) * 0.5 - 0.25 })); tone(c[0], 1.4, 0.16, { in: 0.12, type: "triangle", cut: 700 }); if (ace) { for (let i = 0; i < 10; i++) bell(PENTA[(i * 3) % 8] * 2, 0.045, { in: 0.8 + i * 0.09, pan: random() - 0.5 }); puff(5200, 0.7, 0.9, 0.12, { in: 0.6, a: 0.05, wet: 1 }); tone(c[0] / 2, 1.8, 0.24, { in: 0.6, to: c[0] / 2, type: "triangle", cut: 500 }); } },
  near: () => { tone(330, 0.3, 0.09, { to: 233, type: "triangle", wet: 1, a: 0.02 }); tone(262, 0.42, 0.09, { in: 0.2, to: 175, type: "triangle", wet: 1, a: 0.02 }); },
  fall: () => { tone(1250, 0.85, 0.07, { to: 260, wet: 1, a: 0.03 }); tone(1262, 0.85, 0.05, { to: 255, a: 0.03 }); },
  splash: (p) => { puff(900, 0.7, 0.4, 0.55, { to: 300, pan: p, wet: 1 }); puff(3200, 0.6, 0.25, 0.3, { pan: p }); for (let i = 0; i < 4; i++) tone(300 + random() * 300, 0.1, 0.12, { in: 0.1 + i * 0.07, to: 900 + random() * 400, pan: p }); },
  poof: () => { puff(420, 0.6, 0.35, 0.34, { to: 160, wet: 1 }); },
  chute: () => { puff(700, 0.8, 0.22, 0.4, { to: 1900, wet: 1 }); tone(520, 0.2, 0.08, { to: 880, wet: 1 }); },
  pop: () => { tone(420, 0.07, 0.24, { to: 950 }); puff(1800, 1, 0.04, 0.3); },
  sail: () => { puff(500, 0.8, 0.13, 0.7); tone(210, 0.13, 0.3, { to: 120, type: "triangle" }); puff(2400, 1, 0.05, 0.3); },
  tick: (v, i) => { tone(900 + i * 120, 0.03, 0.09); puff(2600, 3, 0.02, 0.22); },
  loop: () => { puff(500, 0.7, 0.9, 0.24, { to: 2600, a: 0.3, wet: 1 }); },
  mole: () => { tone(300, 0.09, 0.26, { to: 620, type: "square", cut: 1300 }); tone(620, 0.12, 0.2, { in: 0.1, to: 380, type: "square", cut: 1200 }); puff(900, 2, 0.06, 0.6, { in: 0.05 }); },
  dig: () => { for (let i = 0; i < 9; i++) puff(260 + random() * 260, 1.2, 0.09, 0.5, { in: i * 0.14 }); },
  spit: () => { puff(700, 1.1, 0.12, 0.7, { to: 1900 }); tone(240, 0.16, 0.3, { to: 720, type: "triangle" }); },
  load: () => { tone(180, 0.22, 0.36, { to: 110, type: "triangle", wet: 1 }); tone(720, 0.3, 0.1, { wet: 1 }); puff(900, 3, 0.08, 0.6); },
  fuse: (k) => { puff(4200 + k * 1500, 1.5, 0.05, 0.12 + k * 0.12); },
  boom: () => { tone(120, 0.55, 0.62, { to: 34 }); puff(260, 0.5, 0.5, 0.95, { to: 70, wet: 1 }); puff(1700, 0.6, 0.16, 0.55, { to: 500 }); tone(64, 0.8, 0.35, { to: 30, in: 0.03 }); },
  shroom: (v, s) => { const f = 330 / s; tone(f, 0.24, 0.32, { to: f * 1.9, wet: 1 }); tone(f * 2, 0.16, 0.12, { to: f * 3.6 }); puff(700, 1.2, 0.05, 0.4); },
  inhale: () => { puff(320, 1.2, 1.0, 0.4, { to: 1300, a: 0.8, wet: 1 }); tone(70, 1.0, 0.26, { to: 105, a: 0.4 }); },
  spout: () => { puff(1100, 0.6, 1.0, 0.45, { to: 2600, wet: 1 }); tone(180, 0.5, 0.3, { to: 420 }); tone(96, 1.6, 0.2, { in: 0.15, to: 62, a: 0.2, wet: 1 }); tone(192, 1.6, 0.08, { in: 0.15, to: 124, a: 0.2, wet: 1 }); },
  whoosh: () => { puff(380, 0.7, 0.8, 0.26, { to: 1500, a: 0.35, wet: 1 }); },
  slide: () => { for (let i = 0; i < 5; i++) tone(500 + i * 90, 0.07, 0.13, { in: i * 0.11, to: 640 + i * 90, type: "triangle" }); },
  bolt: () => { tone(740, 0.09, 0.12); },
};

// ---------- small things that fly ----------
const bits = [];
const bit = (o) => { if (bits.length > 240) bits.shift(); bits.push(o); };
const crumbs = (x, y, n, col) => { for (let i = 0; i < n; i++) bit({ k: 0, x, y, vx: (random() - 0.5) * 150, vy: -60 - random() * 130, g: 520, t: 0, d: 0.4 + random() * 0.3, s: 1.6 + random() * 2.6, c: css(lit(col, 0.4 + random() * 0.6)) }); };
const spark = (x, y) => bit({ k: 0, x, y, vx: (random() - 0.5) * 170, vy: -random() * 130, g: 260, t: 0, d: 0.35, s: 1.6, c: random() < 0.5 ? "#fff2b0" : "#ffb03a" });
const smoke = (x, y, s, col, n = 10, sp = 1) => bit({ k: 1, x, y, vx: (random() - 0.2) * 26 * sp, vy: -20 - random() * 26 * sp, g: -14, t: 0, d: 1.1 + random() * 0.8, s: n * s * (0.8 + random() * 0.7), c: col });
const drop = (x, y, v) => bit({ k: 2, x: x + (random() - 0.5) * 9, y, vx: (random() - 0.5) * v * 0.34, vy: -v * (0.7 + random() * 0.4), g: 620, t: 0, d: 1.6, low: y + 5, s: 2.4 + random() * 4, c: random() < 0.5 ? "rgba(255,250,232,.95)" : "rgba(168,220,216,.9)" });
const petal = (x, y, c, up = 1) => bit({ k: 3, x, y, vx: (random() - 0.5) * 420 * up, vy: -170 * up - random() * 330 * up, g: 420, drag: 1.7, t: 0, d: 1.7 + random() * 1.1, s: (4.5 + random() * 5.5) * (up > 1 ? 1.3 : 1), a: random() * TAU, w: (random() - 0.5) * 12, c });
const ringOut = (x, y, c, r = 60, wait = 0) => bit({ k: 4, x, y, vx: 0, vy: 0, g: 0, t: -wait, d: 0.55 + r * 0.003, s: r, c });
/** Something heavy in the water. */
const splash = (x, y) => { for (let i = 0; i < 46; i++) { const a = random() * TAU, v = 60 + random() * 70, up = i < 16 ? 330 + random() * 130 : 150 + random() * 170; bit({ k: 2, x: x + cos(a) * 9, y: y + sin(a) * 5, vx: cos(a) * v * (i < 16 ? 0.25 : 1), vy: -up + sin(a) * 30, g: 760, t: 0, d: 1.6, low: y + 4 + sin(a) * 18, s: 2.6 + random() * 4.6, c: i % 3 ? "rgba(255,252,238,.95)" : "rgba(150,214,210,.92)" }); } for (let i = 0; i < 4; i++) ringOut(x, y, "rgba(255,252,236,.95)", 44 + i * 24, i * 0.13); };
const flyBits = (dt) => { let n = 0; for (const p of bits) { p.t += dt; if (p.t >= p.d || (p.low && p.vy > 0 && p.y > p.low)) continue; if (p.t < 0) { bits[n++] = p; continue; } p.vy += p.g * dt; if (p.drag) { p.vx *= 1 - p.drag * dt; p.vy *= 1 - p.drag * dt; } p.x += p.vx * dt; p.y += p.vy * dt; if (p.w) p.a += p.w * dt; bits[n++] = p; } bits.length = n; };
const drawBits = () => {
  for (const p of bits) {
    if (p.t < 0) continue; const k = 1 - p.t / p.d;
    if (p.k === 0) { g.fillStyle = p.c; const s = p.s * (0.4 + k * 0.6); g.fillRect(p.x - s, p.y - s, s * 2, s * 2); }
    else if (p.k === 1) { const s = p.s * (1.5 - k * 0.8); g.fillStyle = css(p.c, 0.34 * k); disc(g, p.x, p.y, s); g.fillStyle = css(mix(p.c, [255, 255, 255], 0.5), 0.22 * k); disc(g, p.x - s * 0.25, p.y - s * 0.25, s * 0.62); }
    else if (p.k === 2) { g.fillStyle = p.c; disc(g, p.x, p.y, p.s * (0.5 + k * 0.5), p.s * (0.7 + k * 0.7)); }
    else if (p.k === 3) { const c = cos(p.a) * p.s, s = sin(p.a) * p.s, f = cos(p.a * 1.7) * 0.55; g.fillStyle = p.c; g.beginPath(); g.moveTo(p.x + c, p.y + s); g.quadraticCurveTo(p.x - s * f, p.y + c * f, p.x - c, p.y - s); g.quadraticCurveTo(p.x + s * f * 1.5, p.y - c * f * 1.5, p.x + c, p.y + s); g.fill(); }
    else { g.strokeStyle = p.c; g.lineWidth = 3.5 * k; g.beginPath(); g.ellipse(p.x, p.y, p.s * (1 - k * k), p.s * (1 - k * k) * SP, 0, 0, TAU); g.stroke(); }
  }
};

// ---------- drawing what moves ----------
const E1 = [R2, -R2, 0], E2 = [-SP * R2, -SP * R2, CP], E3 = [CP * R2, CP * R2, SP], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** The ball, white with a band in the colour of whoever plays; one sees it roll. */
const drawBall = (b, col, a = 1, ghost) => {
  const S = V.S, r = R * S * 1.04, x = X(b.x, b.y), y = Y(b.x, b.y, b.z + R), v = hypot(b.vx, b.vy);
  if (ghost) { g.strokeStyle = `rgba(255,250,232,${0.9 * a})`; g.lineWidth = 2; g.setLineDash([5, 4]); g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.setLineDash([]); g.fillStyle = `rgba(255,250,232,${0.3 * a})`; disc(g, x, y, r); return; }
  g.save(); g.translate(x, y); if (b.sq) g.scale(1 + b.sq, 1 - b.sq);
  g.fillStyle = "#fffdf5"; disc(g, 0, 0, r); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.clip();
  const n = [dot(b.n, E1), dot(b.n, E2), dot(b.n, E3)], m = 1 / (hypot(...n) || 1); n[0] *= m; n[1] *= m; n[2] *= m;
  let d = [-n[2] * n[0], -n[2] * n[1], 1 - n[2] * n[2]], l = hypot(...d); if (l < 0.02) (d = [1, 0, 0]), (l = 1); d = d.map((q) => q / l);
  const e = [n[1] * d[2] - n[2] * d[1], n[2] * d[0] - n[0] * d[2], n[0] * d[1] - n[1] * d[0]], w = 0.36, cw = sqrt(1 - w * w);
  g.fillStyle = col; g.beginPath(); for (const s of [-1, 1]) for (let i = 0; i <= 8; i++) { const t = ((s < 0 ? i : 8 - i) / 8 - 0.5) * PI * 1.06, c = cos(t) * cw, q = sin(t) * cw; g.lineTo((d[0] * c + e[0] * q + n[0] * w * s) * r, -(d[1] * c + e[1] * q + n[1] * w * s) * r); } g.fill();
  if (abs(n[2]) > 0.25) { const s = sign(n[2]); g.fillStyle = "rgba(60,44,50,.75)"; disc(g, n[0] * s * r * 0.98, -n[1] * s * r * 0.98, r * 0.13 * abs(n[2]) + 0.6); }
  const q = g.createRadialGradient(-r * 0.38, -r * 0.42, r * 0.1, -r * 0.1, -r * 0.1, r * 1.12); q.addColorStop(0, "rgba(255,255,255,.55)"); q.addColorStop(0.3, "rgba(255,255,255,0)"); q.addColorStop(0.62, "rgba(70,60,110,.08)"); q.addColorStop(1, "rgba(52,40,90,.62)"); g.fillStyle = q; g.fillRect(-r, -r, 2 * r, 2 * r);
  g.restore(); g.fillStyle = "rgba(255,255,255,.95)"; disc(g, x - r * 0.36, y - r * 0.42, r * 0.17, r * 0.13, -0.7);
};
const ballShade = (b) => { const z = hgt(b.x, b.y), gz = b.car ? b.z : z > b.z + 0.3 || z < -50 ? -99 : z; if (gz < -50) return; const u = b.z - gz, k = clamp(1 - u * 0.22, 0.25, 1), x = b.x + (u + R * 0.6) * KX, y = b.y + (u + R * 0.6) * KY, s = V.S * R; g.fillStyle = tint(0.34 * k); disc(g, X(x, y), Y(x, y, gz), s * (1.35 + u * 0.12), s * (0.62 + u * 0.05)); if (u < 0.1) { g.fillStyle = tint(0.28); disc(g, X(b.x, b.y) + 2, Y(b.x, b.y, gz) + 1, s * 0.9, s * 0.5); } };

const cupAt = () => ({ x: X(hole.at.x, hole.at.y), y: Y(hole.at.x, hole.at.y, hole.at.z), r: CUP * V.S });
const drawCup = () => { const c = cupAt(), r = c.r; g.fillStyle = "rgba(255,248,222,.9)"; disc(g, c.x, c.y, r * 1.13, r * 0.68 * 1.1); g.fillStyle = "#6b4038"; disc(g, c.x, c.y, r, r * SP); g.save(); g.beginPath(); g.ellipse(c.x, c.y, r, r * SP, 0, 0, TAU); g.clip(); g.fillStyle = "#3a1f22"; disc(g, c.x + 2, c.y + r * 0.34, r * 1.02, r * SP); g.fillStyle = "#1f1013"; disc(g, c.x + 4, c.y + r * 0.66, r, r * SP); g.restore(); };
/** Cuts a name so that it fits. */
const cut = (s, w) => { s = String(s || ""); if (g.measureText(s).width <= w) return s; const a = [...s]; while (a.length > 1 && g.measureText(a.join("") + "…").width > w) a.pop(); return a.join("").trimEnd() + "…"; };
const lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
const cloth = board(150, 76); let clothOf = "";
const drawFlag = (lift, t) => {
  const c = cupAt(), S = V.S, top = c.y - (2.15 + lift) * V.C, fw = 118, fh = 54, col = hex(me.color || "#ff5136"), key = me.name + me.color;
  if (key !== clothOf) { clothOf = key; const q = cloth; q.clearRect(0, 0, 150, 76); q.fillStyle = css(col); q.fillRect(0, 0, 150, 76); q.fillStyle = "rgba(255,255,255,.16)"; q.fillRect(0, 0, 150, 9); q.fillStyle = "rgba(0,0,0,.10)"; q.fillRect(0, 67, 150, 9); const n = me.name || "One Putt"; q.font = "700 46px Fredoka"; q.textAlign = "center"; q.textBaseline = "middle"; const w = q.measureText(n).width; g.font = `700 ${w > 128 ? max(23, (46 * 128) / w) : 46}px Fredoka`; q.font = g.font; q.fillStyle = lum(col) > 150 ? "#3a2529" : "#fffaf0"; q.fillText(cut(n, 136), 75, 40);
    const d = q.getImageData(8, 26, 134, 26).data, r0 = d[0], g0 = d[1]; let ink = 0; for (let i = 0; i < d.length; i += 16) if (abs(d[i] - r0) + abs(d[i + 1] - g0) > 60) ink++;
    if (ink < 6) { disc(q, 75, 38, 17); q.fillStyle = css(col); q.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - PI / 2, k = i % 2 ? 5.5 : 13; q.lineTo(75 + cos(a) * k, 38 + sin(a) * k); } q.fill(); } }  // letters nobody here can draw: a star, then
  g.strokeStyle = "rgba(80,60,70,.55)"; g.lineWidth = 4.4; g.lineCap = "round"; g.beginPath(); g.moveTo(c.x + 1, c.y + (lift ? -lift * V.C : 6)); g.lineTo(c.x + 1, top); g.stroke(); g.strokeStyle = "#fff6df"; g.lineWidth = 3; g.beginPath(); g.moveTo(c.x, c.y + (lift ? -lift * V.C : 6)); g.lineTo(c.x, top); g.stroke(); g.fillStyle = css(C.gold); disc(g, c.x, top - 3, 5);
  const n = 20, w = fw / n; for (let i = 0; i < n; i++) { const p = i / n, y = sin(t * 4.2 - p * 5.2) * 5.5 * p + p * 3, l = cos(t * 4.2 - p * 5.2) * p; g.drawImage(cloth.canvas, i * 7.5, 0, 7.5, 76, c.x + 1.5 + i * w, top + 2 + y, w + 0.7, fh); g.fillStyle = l > 0 ? `rgba(255,240,200,${l * 0.24})` : `rgba(40,20,60,${-l * 0.26})`; g.fillRect(c.x + 1.5 + i * w, top + 2 + y, w + 0.2, fh); }
};
const flagShade = (t) => { const a = hole.at; let l = 0.3; while (l < 2.1 && hgt(a.x + l * KX, a.y + l * KY) > a.z - 0.1) l += 0.15; const P = (u, z) => [X(a.x + z * KX, a.y + z * KY) + u, Y(a.x + z * KX, a.y + z * KY, a.z)]; g.strokeStyle = tint(0.32); g.lineWidth = 3; g.beginPath(); g.moveTo(...P(0, 0)); g.lineTo(...P(0, l - 0.15)); g.stroke(); };

// ---------- the crowd ----------
const FL = board(76, 60);
{ const r = dice(3), q = FL; for (const [d, l] of [[0, 0.1], [0.12, 0.45], [0.24, 0.8], [0.36, 1]]) { q.fillStyle = css(lit([255, 246, 228], l)); for (let i = 0; i < 13; i++) { const a = (i / 12) * TAU, k = i === 12 ? 0 : 1, R0 = i === 12 ? 17 : 9 + (i % 3) * 1.4; disc(q, 38 + cos(a) * 17 * k - R0 * d, 30 + sin(a) * 11 * k - R0 * d, R0 * (1 - d * 0.8)); } } }
const drawSheep = (s, i, t) => {
  const [x, y] = s, z = hole.lands[s[2] || 0].z, S = V.S / 62, X0 = X(x, y), Y0 = Y(x, y, z), st = s.st ||= { j: 0, v: 0, look: 0, eat: 0, f: random() < 0.5 ? -1 : 1, blink: 0 };
  const jx = X(ball.x, ball.y) - X0, jy = Y(ball.x, ball.y, ball.z) - Y0, awake = ball.by || !ball.still || aim.on || ghost || cheer > 0; st.eat += ((awake ? 0 : sin(t * 0.35 + i * 2.1) > 0.1 ? 1 : 0) - st.eat) * 0.05; if (abs(jx) > 30) st.f += ((jx > 0 ? 1 : -1) - st.f) * 0.12;
  const h = max(0, st.j), up = Y0 - h, sq = h > 0 ? -0.05 : st.v < 0 ? 0.14 : 0;
  g.fillStyle = tint(0.32); disc(g, X0 + 10 + h * 0.4, Y0 + 1, 21 * S, 8 * S);
  g.strokeStyle = "#4a3238"; g.lineWidth = 3.6 * S; g.lineCap = "round"; g.beginPath(); for (const k of [-9, -4, 5, 10]) { const w = h > 1 ? k * 0.35 : 0; g.moveTo(X0 + k * S, up - 9 * S); g.lineTo(X0 + (k + w) * S, up + (abs(k) < 6 ? 1.5 : 0)); } g.stroke();
  g.drawImage(FL.canvas, X0 - 38 * S * (1 + sq), up - (50 - sq * 20) * S, 76 * S * (1 + sq), 60 * S * (1 - sq));
  const f = st.f, hx = X0 + f * 19 * S, hy = up + (-27 + st.eat * 17 + clamp(jy * 0.03, -4, 5) * (1 - st.eat)) * S + (st.eat > 0.5 ? sin(t * 9 + i) * 0.9 : 0);
  g.fillStyle = "#5a3d42"; disc(g, hx - 7 * S, hy - 3 * S, 5.4 * S, 2.6 * S, -0.5); disc(g, hx + 7 * S, hy - 3 * S, 5.4 * S, 2.6 * S, 0.5); g.fillStyle = "#4a3238"; disc(g, hx, hy + 1 * S, 7.4 * S, 9.2 * S); g.fillStyle = "#6d4b4e"; disc(g, hx - 1.6 * S, hy - 0.5 * S, 4.8 * S, 6.2 * S); g.fillStyle = css(lit([255, 246, 228], 0.95)); disc(g, hx - 0.5 * S, hy - 8.2 * S, 6.6 * S, 4.2 * S);
  if (random() < 0.006) st.blink = 7; if (st.blink > 0) { st.blink--; g.strokeStyle = "#2b1b20"; g.lineWidth = 1.4; g.beginPath(); for (const k of [-3.2, 3.2]) { g.moveTo(hx + (k - 2) * S, hy - 1 * S); g.lineTo(hx + (k + 2) * S, hy - 1 * S); } g.stroke(); }
  else { const l = hypot(jx, jy) || 1, ex = (jx / l) * 1.5 * S, ey = (jy / l) * 1.3 * S; g.fillStyle = "#fffaf0"; disc(g, hx - 3.2 * S, hy - 1 * S, 2.9 * S); disc(g, hx + 3.2 * S, hy - 1 * S, 2.9 * S); g.fillStyle = "#1f1418"; disc(g, hx - 3.2 * S + ex, hy - 1 * S + ey, 1.5 * S); disc(g, hx + 3.2 * S + ex, hy - 1 * S + ey, 1.5 * S); }
  if (cheer > 0 && h > 3) { g.fillStyle = "#ff8f80"; disc(g, hx, hy + 5 * S, 2.6 * S, 2 * S); }
};
const moveSheep = (dt) => hole.sheep.forEach((s, i) => { const o = s.st; if (!o) return; if (o.j > 0 || o.v > 0) { o.v -= 620 * dt; o.j += o.v * dt; if (o.j <= 0) (o.j = 0), (o.v = 0); } else if (cheer > 0 && random() < dt * (cheer > 2 ? 7 : 4)) o.v = 130 + random() * 90; });

/** What stands in front of the ball is put back over it. */
const cover = (b) => {
  const sc = now.sc, r = R * V.S + 3, x = X(b.x, b.y), y = Y(b.x, b.y, b.z + R), I = sc.I.canvas, bx = floor(x - r), by = floor(y - r), bw = ceil(r * 2) + 2, d = b.x + b.y;
  const patch = (p) => { g.save(); path(g, p); g.clip(); const x0 = clamp(bx, 0, W - 1), y0 = clamp(by, 0, H - 1), w = min(bw, W - x0), h = min(bw, H - y0); g.drawImage(I, x0, y0, w, h, x0, y0, w, h); g.restore(); };
  if (b.by !== hole.feats[0] || b.a === undefined) for (const a of sc.rails) { if (b.z > a.top - 0.02 || (b.x - a.x) * a.nx + (b.y - a.y) * a.ny >= 0) continue; let hit = false, l = 1e9, q = -1e9, t = 1e9, u = -1e9; for (const p of a.p) (l = min(l, p[0])), (q = max(q, p[0])), (t = min(t, p[1])), (u = max(u, p[1])); hit = l < x + r && q > x - r && t < y + r && u > y - r; if (hit) patch(a.p); }
  // the ground itself, where it rises between the ball and us
  const p = []; let any = false;
  for (let i = -4; i <= 4; i++) { const sx = x + (i * r) / 4, u = (sx - V.cx) / V.A; let m = 1e9; for (let s = d + 0.4; s < d + 9; s += 0.2) { const h = hgt((u + s) / 2, (s - u) / 2); if (h > -50) m = min(m, V.cy + s * V.B - h * V.C); } if (m < y + r * 0.8) any = true; p.push([sx, min(m, y + r + 4)]); }
  if (any && b.z < 2.5) { p.push([x + r, y + r + 4], [x - r, y + r + 4]); patch(p); }
  for (const o of sc.occ) { if (o.x > x + r || o.x + o.w < x - r || o.y > y + r || o.y + o.h < y - r) continue; if (o.behind ? o.behind(b) : o.d > d + 0.05 && b.z < 3) g.drawImage(sc.P.canvas, o.ax, o.ay, o.w, o.h, o.x, o.y, o.w, o.h); }
};

// ---------- aiming ----------
const drawAim = (b, dx, dy, k, col, a = 1) => {
  const x = b.x, y = b.y, z = b.z + 0.02, l = k * 3.3, X0 = X(x, y), Y0 = Y(x, y, z), c = mix([255, 250, 230], [255, 92, 52], ease((k - 0.55) / 0.45));
  // the way it will go: small marks on the grass that run ahead
  const t = { ...b, by: null, n: b.n, vx: dx * speed(k), vy: dy * speed(k), vz: 0 }, live = (clock * 26) % 5;
  let far = 0; const reach = 1.1 + k * 4.6;
  g.fillStyle = css(c, 0.95 * a);
  for (let i = 0; i < 110 && far < reach; i++) { const px = t.x, py = t.y; roll(hole, t, 1 / 80, null); if (t.in || t.z < -1 || t.by) break; far += hypot(t.x - px, t.y - py); const m = far / 0.36 - live / 5; if (floor(m) !== floor((far - hypot(t.x - px, t.y - py)) / 0.36 - live / 5) && far > 0.42) { const f = 1 - far / reach; g.fillStyle = css(c, (0.25 + 0.7 * f) * a); disc(g, X(t.x, t.y), Y(t.x, t.y, t.z + 0.02), 2.4 + 4.4 * f, 1.6 + 2.9 * f); } }
  // the pull: a band stretched back to the hand
  const hx = X(x - dx * l, y - dy * l), hy = Y(x - dx * l, y - dy * l, z), q = atan2(hy - Y0, hx - X0), w = 9 - k * 3.4, sx = -sin(q), sy = cos(q);
  g.fillStyle = tint(0.22 * a); g.beginPath(); g.moveTo(X0 + sx * w + 4, Y0 + sy * w + 3); g.lineTo(hx + sx * 2 + 4, hy + sy * 2 + 3); g.lineTo(hx - sx * 2 + 4, hy - sy * 2 + 3); g.lineTo(X0 - sx * w + 4, Y0 - sy * w + 3); g.fill();
  g.fillStyle = css(c, 0.92 * a); g.beginPath(); g.moveTo(X0 + sx * w, Y0 + sy * w); g.quadraticCurveTo((X0 + hx) / 2 + sx * 2.2, (Y0 + hy) / 2 + sy * 2.2, hx + sx * 3, hy + sy * 3); g.lineTo(hx - sx * 3, hy - sy * 3); g.quadraticCurveTo((X0 + hx) / 2 - sx * 2.2, (Y0 + hy) / 2 - sy * 2.2, X0 - sx * w, Y0 - sy * w); g.fill();
  g.strokeStyle = css(c, a); g.lineWidth = 3; g.beginPath(); g.ellipse(hx, hy, 13, 8.4, 0, 0, TAU); g.stroke(); g.fillStyle = col; g.globalAlpha = a; disc(g, hx, hy, 6.5, 4.2); g.globalAlpha = 1;
};

// ---------- the game ----------
const FIRST = 0;
let now = { h: HOLES[FIRST], sc: scene(), sk: heavens() }, next = { h: HOLES[1], sc: scene(), sk: heavens() }, painter = null;
let ball = newBall(), clock = 0, last = 0, acc = 0, idle = 0, slow = 1, slowTo = 1, cheer = 0, shake = 0;
let phase = "play", pt = 0, strokes = 0, mine = 0, total = 0, safe = [0, 0, 0], near = 9, missed = false, stuck = 0, hush = 0;
let ghost = null, ghostAt = 8, say = null, trail = [], flagUp = 0, gift = null;
const aim = { on: false, wait: false, own: true, px: 0, py: 0, sx: 0, sy: 0, k: 0, dx: 1, dy: 0, tick: 0 }, cam = { x: 640, y: 360, k: 1, tx: 640, ty: 360, tk: 1 };
const speed = (k) => 0.5 + 14 * pow(k, 1.3), panOf = (b) => (X(b.x, b.y) - 640) / 800, colour = () => me.color || "#ff5136";
const POINTS = [0, 500, 250, 150, 100, 70, 50, 35, 25];

const begin = (h) => {
  hole = h; V = h.V; T = 0; h.at = { x: h.cup[0], y: h.cup[1], z: h.at.z }; ball = newBall(); ball.x = h.tee[0]; ball.y = h.tee[1]; ball.z = h.tz; safe = [ball.x, ball.y, ball.z]; strokes = mine = 0; trail = []; near = 9; missed = false; flagUp = 0; gift = null; ghost = null; ghostAt = max(idle + 3, 8);
  for (const f of h.feats) { if ("got" in f) f.got = null; if ("st" in f) f.st = 0; f.tick?.(0); } for (const s of h.sheep) s.st = null;
};
const setUp = (to, h) => { to.h = h; painter = (function* () { yield* sky(h, to.sk); yield* paint(h, to.sc); })(); };
const work = (n) => { if (!painter) return; const v = V; V = next.h.V; while (n-- > 0 && painter) if (painter.next().done) painter = null; V = v; };
V = now.h.V; for (const _ of sky(now.h, now.sk)); for (const _ of paint(now.h, now.sc)); begin(now.h); setUp(next, HOLES[(FIRST + 1) % 9]);

const PETALS = ["#fff3d2", "#ff8a5c", "#ffd05a", "#f2603f", "#ffb9a0", "#4aa39a"];
/** What the ball meets on its way, for the ears and the eyes. */
const event = (what, v, b, a, c) => {
  const p = panOf(b), x = X(b.x, b.y), y = Y(b.x, b.y, b.z);
  if (what === "wall") { SND.wall(v, p); b.sq = 0; if (v > 2.5) { shake = max(shake, v * 0.18); for (let i = 0; i < min(9, v); i++) bit({ k: 0, x: x - a * 0, y: y - 6, vx: (random() - 0.5) * 120 + (a - c) * 90, vy: -random() * 110 + (a + c) * 30, g: 420, t: 0, d: 0.3 + random() * 0.2, s: 1.3 + random() * 1.4, c: "#ffe9b8" }); } }
  else if (what === "land") { SND.land(v, p); b.sq = min(0.3, v * 0.035); if (v > 2) crumbs(x, y, min(12, v * 1.4) | 0, C.turf2); }
  else if (what === "pole") { SND.pole(v, p); flagUp = 0.3; shake = max(shake, v * 0.25); }
  else if (what === "rim") SND.rim(v, p); else if (what === "rattle") SND.rattle(v, p, (b.nr = (b.nr || 0) + 1) % 7); else if (what === "bottom") SND.bottom(v, p);
  else if (what === "sail") { SND.sail(); shake = 3; crumbs(x, y - 8, 7, C.cream); } else if (what === "tick") SND.tick(v, floor((b.a / TAU) * 10));
  else if (what === "shroom") { SND.shroom(v, a); shake = max(shake, 2.2); for (let i = 0; i < 7; i++) smoke(x, y - 10, 0.42, [255, 232, 180], 13, 2.4); ringOut(x, y - 4, "rgba(255,246,214,.9)", 34); }
  else if (what === "boom") { SND.boom(); shake = 13; for (let i = 0; i < 18; i++) { smoke(x + (random() - 0.5) * 16, y - 6, 1.2, [255, 238, 214], 17, 4); spark(x, y); } ringOut(x, y, "rgba(255,246,214,.95)", 70); }
  else if (what === "spout") { SND.spout(); shake = 5; } else if (what === "fuse") SND.fuse(v); else SND[what]?.(v, p);
  if (what === "spit") for (let i = 0; i < 10; i++) crumbs(x, y, 1, C.soil);
};
const quiet = () => {};

/** Back down it comes, on a very small parachute. */
const chute = { run(b, dt) { b.tt += dt; const t = clamp((b.tt - 0.45) / 1.5, 0, 1); b.hid = b.tt < 0.45; if (b.tt >= 0.45 && b.tt - dt < 0.45) SND.chute(); b.x = safe[0] + sin(b.tt * 4.2) * 0.35 * (1 - t); b.y = safe[1] - sin(b.tt * 4.2) * 0.35 * (1 - t); b.z = safe[2] + 5.2 * (1 - t); b.vx = b.vy = b.vz = 0; if (t >= 1) { b.by = null; b.hid = false; b.x = safe[0]; b.y = safe[1]; b.z = safe[2]; b.car = null; b.still = true; b.on = true; b.wet = b.in = 0; SND.pop(); hush = 0.25; for (let i = 0; i < 9; i++) petal(X(b.x, b.y), Y(b.x, b.y, 0.9), colour(), 0.32); settled(); } } };
const lost = (how) => { const b = ball; if (how === "wet") { SND.splash(panOf(b)); splash(X(b.x, b.y), Y(b.x, b.y, -0.17)); } else if (how === "deep") { SND.poof(); for (let i = 0; i < 16; i++) smoke(X(b.x, b.y) + (random() - 0.5) * 40, min(H - 60, Y(b.x, b.y, b.z)), 1.3, [255, 238, 214], 20, 3); } b.by = chute; b.tt = how === "out" ? 0.1 : 0; b.hid = true; b.in = 0; b.wet = 0; trail = []; missed = false; near = 9; };
const settled = () => { if (mine >= 8 && phase === "play") { phase = "gift"; pt = 0; gift = { ...hole.at }; hole.at.shut = true; } };

const points = () => (strokes >= 1 && !gift ? POINTS[min(8, strokes)] : 10);
const sunk = () => {
  phase = "sunk"; pt = 0; const ace = strokes === 1 && !gift, n = points(), c = cupAt(); total += n; hotseat.score(me, total); SND.sink(ace); cheer = ace ? 3.2 : 1.5; ball.still = false; shake = ace ? 7 : 2;
  say = { big: gift ? "OH WELL" : ace ? "ONE PUTT" : `IN ${strokes}`, sub: `+${n}`, t: 0, ace };
  for (let i = 0; i < (ace ? 110 : 34); i++) petal(c.x, c.y - 6, random() < 0.35 ? colour() : PETALS[(random() * PETALS.length) | 0], ace ? 1.25 : 0.85); ringOut(c.x, c.y, "rgba(255,246,214,.95)", ace ? 130 : 70);
  if (hole.feats[0]?.puff !== undefined) for (let i = 0; i < 26; i++) { spark(c.x, c.y); smoke(c.x, c.y - 10, 1.2, [255, 206, 160], 18, 3); }
};

const shoot = (dx, dy, k) => { const b = ball, v = speed(k); b.vx = dx * v + (b.car ? b.car.vx : 0); b.vy = dy * v + (b.car ? b.car.vy : 0); b.vz = 0; b.still = false; b.rest = 0; b.in = 0; b.nr = 0; strokes++; mine++; near = 9; missed = false; stuck = 0; trail = []; SND.putt(k); b.sq = 0; shake = k * 3; crumbs(X(b.x, b.y), Y(b.x, b.y, b.z), 3 + (k * 9) | 0, C.turf2); };

const tick = (h) => {
  T += h; for (const f of hole.feats) f.tick?.(h);
  const b = ball;
  if (phase === "gift") return;
  if (!b.still || b.car || b.by || b.in) {
    roll(hole, b, h, event);
    if (phase === "play" && !b.by) {
      if (b.in > 0.16) return sunk();
      stuck = b.still ? 0 : stuck + h;
      if (b.wet) return lost("wet"); if (b.z < -5.2) return lost("deep");
      if (!b.still && b.rest > 0.2) { if (b.kind === 2) return lost("out"); b.still = true; if (!b.car) { safe = [b.x, b.y, b.z]; b.vx = b.vy = 0; } if (missed) missed = false; if (mine >= 8 && b.car) return lost("out"); settled(); }
      else if (stuck > 13) return lost("out");
      const c = hole.at, d = hypot(b.x - c.x, b.y - c.y), v = hypot(b.vx, b.vy);
      if (!b.still && !b.in) {
        if (d < near) near = d;
        const go = -(b.vx * (b.x - c.x) + b.vy * (b.y - c.y)) / (v || 1), side = sqrt(max(0, d * d - go * go));
        slowTo = d < 1.5 && go > 0 && side < 0.6 && v < 8 && abs(b.z - c.z) < 0.3 ? 0.36 : d < 0.6 ? 0.4 : 1;
        if (!missed && near < 0.56 && d > 0.75 && go < 0) { missed = true; SND.near(); for (const s of hole.sheep) if (s.st) s.st.v = 60; }
      } else slowTo = b.in ? 0.75 : 1;
    }
  }
  if (b.sq) b.sq *= exp(-h * 14);
};

// ---------- hands ----------
const from = (x, y) => [(x - 640) / cam.k + cam.x, (y - 360) / cam.k + cam.y];
const pull = () => {
  const [x, y] = from(aim.px, aim.py), z = ball.z, f = (u, v) => { const a = (u - V.cx) / V.A, b = (v - V.cy + z * V.C) / V.B; return [(a + b) / 2, (b - a) / 2]; }, p = f(x, y), q = aim.own ? [ball.x, ball.y] : f(...from(aim.sx, aim.sy)), dx = q[0] - p[0], dy = q[1] - p[1], l = hypot(dx, dy);
  aim.k = clamp((l - 0.12) / 3.3, 0, 1); if (l > 0.05) (aim.dx = dx / l), (aim.dy = dy / l);
};
const awake = () => { idle = 0; if (ghost) { for (const f of hole.feats) if (f.got === ghost.b) (f.got = null), (f.st = 0); ghost = null; } ghostAt = 8; };
const canvas = hotseat.canvas;
canvas.addEventListener("pointermove", (e) => { if (hypot(e.offsetX - aim.px, e.offsetY - aim.py) > 1.5) awake(); aim.px = e.offsetX; aim.py = e.offsetY; });
canvas.addEventListener("pointerdown", (e) => { if (e.button) return; awake(); aim.px = aim.sx = e.offsetX; aim.py = aim.sy = e.offsetY; aim.wait = true; });
const letGo = () => { if (aim.on && phase === "play" && aim.k > 0.02) shoot(aim.dx, aim.dy, aim.k); aim.on = aim.wait = false; aim.k = 0; };
canvas.addEventListener("pointerup", () => { awake(); letGo(); });
const other = () => { aim.on = aim.wait = false; aim.k = 0; total = 0; mine = 0; };
hotseat.on("join", (p) => p.n === 0 && other()); hotseat.on("leave", (p) => p.n === 0 && other());

// ---------- showing how, when nobody plays ----------
const demo = (dt) => {
  if (!ghost) { if (idle > ghostAt && phase === "play" && ball.still && !aim.on) { const d = hole.demo && strokes === 0 ? hole.demo : null, c = hole.at, a = d ? d[0] : atan2(c.y - ball.y, c.x - ball.x) + (random() - 0.5) * 0.12, k = d ? d[1] : clamp(pow((hypot(c.x - ball.x, c.y - ball.y) * 0.36 + 2.4) / 14, 0.77), 0.1, 0.9); if (d && d[2] !== undefined && abs(((T + 1.35 - d[2]) % d[3]) - 0) > dt * 1.5) return; const b = newBall(); b.x = ball.x; b.y = ball.y; b.z = ball.z; ghost = { b, t: 0, dx: cos(a), dy: sin(a), k, go: false, dots: [], end: 0 }; } return; }
  const o = ghost; o.t += dt;
  if (!o.go && o.t > 1.35) { o.go = true; const v = speed(o.k); o.b.vx = o.dx * v; o.b.vy = o.dy * v; o.b.still = false; o.acc = 0; }
  if (o.go && !o.end) { o.acc += dt; while (o.acc > 1 / 240) { o.acc -= 1 / 240; roll(hole, o.b, 1 / 240, quiet); if (o.b.in > 0.1 || o.b.wet || o.b.z < -3 || (o.b.rest > 0.25 && !o.b.car) || o.t > 12) { o.end = o.t; if (o.b.in) { const c = cupAt(); ringOut(c.x, c.y, "rgba(255,250,232,.9)", 60); } break; } } const q = o.dots[o.dots.length - 1], x = X(o.b.x, o.b.y), y = Y(o.b.x, o.b.y, o.b.z + R); if (!o.b.hid && o.b.z > -0.8 && (!q || hypot(q[0] - x, q[1] - y) > 13)) o.dots.push([x, y]); if (o.dots.length > 90) o.dots.shift(); }
  if (o.end && o.t > o.end + 0.9) { for (const f of hole.feats) if (f.got === o.b) (f.got = null), (f.st = 0); ghost = null; ghostAt = idle + 4.5; }
};

// ---------- the big letters in the sky ----------
const NUM = board(300, 340); let numOf = null;
const letters = (h) => {
  const [x, y, al] = h.num, m = now.sk.m, ink = m.ink; g.textBaseline = "alphabetic"; g.textAlign = al || "center";
  if (say) return;
  const u = phase === "in" ? outB((pt - 0.35) / 0.5) : 1; if (u <= 0.02) return;
  if (numOf !== h) { numOf = h; const c = NUM; c.clearRect(0, 0, 300, 340); c.font = "330px Anton"; c.textAlign = "center"; c.textBaseline = "alphabetic"; const q = c.createLinearGradient(0, 0, 0, 340); q.addColorStop(0, css(ink)); q.addColorStop(1, css(mix(ink, m.sky[2], 0.45))); c.fillStyle = q; c.fillText(String(h.n + 1), 150, 330); }
  if (u === 1) g.drawImage(NUM.canvas, x - 150, y - 330); else g.drawImage(NUM.canvas, x - 150 * u, y - 330 * u, 300 * u, 340 * u);
  // eight little balls: how many have been hit
  const w = 8 * 19, x0 = al === "right" ? x - w : al === "left" ? x : x - w / 2; for (let i = 0; i < 8; i++) { const a = x0 + 9 + i * 19, b = y + 26; g.fillStyle = i < strokes ? "#fffdf5" : css(ink, 0.4); disc(g, a, b, i < strokes ? 7 : 4); if (i < strokes) { g.fillStyle = colour(); g.beginPath(); g.ellipse(a, b, 7, 2.4, -0.5, 0, TAU); g.fill(); } }
};

/** What came of it: fat wooden letters that drop in one after the other. */
const shout = () => {
  const { big, ace, t } = say, sz = ace ? 196 : 176, y0 = ace ? 226 : 214, end = ace ? 3 : 2, off = ease((t - end + 0.3) / 0.3);
  g.font = `${sz}px Anton`; g.textAlign = "left"; g.textBaseline = "alphabetic"; g.lineJoin = "round"; let w = 0; const ws = [...big].map((c) => g.measureText(c).width + 5); for (const q of ws) w += q; let x = 640 - w / 2;
  [...big].forEach((c, i) => {
    const u = (t - 0.02 - i * 0.045) / 0.4, cw = ws[i]; x += cw; if (u <= 0 || c === " ") return;
    const k = outB(u), dy = (1 - k) * -170 - off * off * 420 - (ace ? max(0, sin(t * 7 - i * 0.55)) * 13 * ease((t - 0.7) * 2) : 0), sq = u < 1 ? 1 + 0.22 * sin(u * PI * 2) * (1 - u) : 1, r = (i % 2 ? 0.035 : -0.03) * (ace ? 1.4 : 1);
    g.setTransform(cos(r) / sq, sin(r), -sin(r), cos(r) * sq, x - cw / 2, y0 + dy); g.fillStyle = "#6d3230"; for (const d of [12, 8, 4]) g.fillText(c, -cw / 2 + d * 0.7, d); g.strokeStyle = "#6d3230"; g.lineWidth = 7; g.strokeText(c, -cw / 2, 0);
    const q = g.createLinearGradient(0, -sz * 0.9, 0, 0); if (ace) { q.addColorStop(0, "#fff3b8"); q.addColorStop(0.5, "#ffd05a"); q.addColorStop(0.51, "#ffbd3d"); q.addColorStop(1, "#f58a35"); } else { q.addColorStop(0, "#fffdf2"); q.addColorStop(1, "#ffe6bd"); } g.fillStyle = q; g.fillText(c, -cw / 2, 0);
  });
  g.setTransform(1, 0, 0, 1, 0, 0);
};

// ---------- one picture ----------
const drawWorld = (dt, ox, oy) => {
  const h = hole, sc = now.sc, b = ball, k = cam.k, list = [];
  let x = 640 - cam.x * k + ox, y = 360 - cam.y * k + oy; if (shake > 0.2) { x += (random() - 0.5) * shake; y += (random() - 0.5) * shake; } if (k === 1) (x = round(x)), (y = round(y));
  g.setTransform(k, 0, 0, k, x, y);
  // what floats behind, then the island
  for (const f of h.feats) f.draw?.(list, dt);
  list.sort((p, q) => p[0] - q[0]); let i = 0;
  for (; i < list.length && list[i][0] < (h.first ?? -1e9); i++) list[i][1]();
  g.drawImage(sc.I.canvas, 0, 0);
  glints(h, dt);
  if (!h.at.shut || gift) drawCup();
  flagShade(clock);
  if (ghost) for (let j = 0; j < ghost.dots.length; j++) { const d = ghost.dots[j]; g.fillStyle = `rgba(255,250,232,${0.75 * (ghost.end ? 1 - (ghost.t - ghost.end) / 0.9 : 1)})`; disc(g, d[0], d[1], 2.6); }
  if (trail.length > 2) for (let j = 1; j < trail.length; j++) { const p = trail[j - 1], q = trail[j], a = j / trail.length; if (!p || !q) continue; g.strokeStyle = `rgba(255,250,214,${a * 0.42})`; g.lineWidth = 1 + a * 8; g.lineCap = "round"; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); }
  const show = !b.hid && !(b.by && b.by.spots) && b.z > -6, c = h.at;
  if (show && !b.in) ballShade(b); if (ghost && ghost.go && !ghost.end && !ghost.b.hid && !(ghost.b.by && ghost.b.by.spots)) list.push([ghost.b.x + ghost.b.y + 0.02, () => { drawBall(ghost.b, "#fff", 1, true); cover(ghost.b); }]);
  if (phase === "play" && b.still && !b.by) {
    if (aim.on && aim.k > 0) drawAim(b, aim.dx, aim.dy, aim.k, colour());
    else { const p = (clock * 0.8) % 1, r0 = R * V.S; g.strokeStyle = `rgba(255,252,236,${0.85 * (1 - p)})`; g.lineWidth = 3 * (1 - p) + 0.5; g.beginPath(); g.ellipse(X(b.x, b.y), Y(b.x, b.y, b.z), r0 * (1.1 + p * 1.5), r0 * (1.1 + p * 1.5) * SP, 0, 0, TAU); g.stroke(); }
    if (ghost && ghost.t < 1.6) drawAim(b, ghost.dx, ghost.dy, ghost.k * ease(ghost.t / 1.0), "#fff6df", ghost.t > 1.35 ? 1 - (ghost.t - 1.35) * 4 : 0.85);
  }
  const deep = b.in || (hypot(b.x - c.x, b.y - c.y) < CUP && b.z < c.z - 0.02);
  if (show) list.push([b.x + b.y + (b.car ? 1.2 : 0) + (b.by && b.by.run === chute.run ? 9 : 0), () => {
    if (deep) { const q = cupAt(); g.save(); g.beginPath(); g.rect(q.x - 60, q.y - 90, 120, 90); g.ellipse(q.x, q.y, q.r, q.r * SP, 0, 0, PI); g.clip(); drawBall(b, colour()); g.restore(); }
    else { if (b.by === chute) canopy(b); drawBall(b, colour()); if (b.by !== chute) cover(b); }
  }]);
  h.sheep.forEach((s, j) => list.push([s[0] + s[1] - 0.2, () => drawSheep(s, j, clock)]));
  list.push([c.x + c.y + 0.03, () => drawFlag(flagUp, clock)]);
  const rest = list.slice(i).sort((p, q) => p[0] - q[0]); for (const q of rest) q[1]();
  drawBits();
};
const canopy = (b) => { const x = X(b.x, b.y), y = Y(b.x, b.y, b.z + R), t = sin(b.tt * 4.2 + 0.5) * 7, r = 34; g.strokeStyle = "rgba(255,250,232,.9)"; g.lineWidth = 1.3; g.beginPath(); for (const k of [-1, -0.35, 0.35, 1]) { g.moveTo(x, y - 6); g.lineTo(x + t + k * r, y - 62); } g.stroke(); const c = hex(colour()); for (let i = 0; i < 5; i++) { const a = -1 + i * 0.4, d = a + 0.4; g.fillStyle = css(i % 2 ? [255, 248, 230] : lit(c, 1 - i * 0.13)); g.beginPath(); g.moveTo(x + t + a * r, y - 62); g.quadraticCurveTo(x + t + a * r * 0.9, y - 62 - 34 * sqrt(1 - a * a * 0.8), x + t, y - 100); g.quadraticCurveTo(x + t + d * r * 0.9, y - 62 - 34 * sqrt(1 - d * d * 0.8), x + t + d * r, y - 62); g.quadraticCurveTo(x + t + ((a + d) / 2) * r, y - 68, x + t + a * r, y - 62); g.fill(); } };
/** Light on the water. */
const glints = (h) => { for (const l of h.lands) for (const p of l.ponds) { if (!p.g) { const r = dice(17); p.g = []; for (let i = 0; i < 300 && p.g.length < 34; i++) { const x = l.x0 + r() * (l.x1 - l.x0), y = l.y0 + r() * (l.y1 - l.y0); if (inside(p.p, x + 0.35, y + 0.35) && inside(p.p, x - 0.35, y - 0.35) && inside(p.p, x + 0.4, y - 0.4) && inside(p.p, x - 0.4, y + 0.4)) p.g.push([X(x, y), Y(x, y, -0.17), r() * TAU, 0.7 + r() * 1.3]); } } for (const q of p.g) { const a = sin(clock * q[3] + q[2]); if (a > 0.1) { g.fillStyle = `rgba(255,248,214,${a * 0.75})`; disc(g, q[0] + sin(clock * 0.6 + q[2]) * 5, q[1], 13 * a, 1.5 * a + 0.3); } } } };

const birds = Array.from({ length: 5 }, (_, i) => ({ x: 300 + i * 30, y: 118 + abs(i - 3) * 13, p: i }));
const frame = (t) => {
  requestAnimationFrame(frame);
  const dt = clamp((t - last) / 1000, 0, 0.05); last = t; clock += dt; idle += dt; pt += dt; if (say) say.t += dt;
  cheer = max(0, cheer - dt); shake *= exp(-dt * 11); hush = max(0, hush - dt); if (phase !== "play") slowTo = 1; slow += (slowTo - slow) * min(1, dt * 14);
  // the world
  if (aim.wait && phase === "play" && ball.still && !ball.by) { aim.wait = false; aim.on = true; const [x, y] = from(aim.sx, aim.sy); aim.own = hypot(x - X(ball.x, ball.y), y - Y(ball.x, ball.y, ball.z + R)) < 95; }
  if (aim.on) { const was = aim.k; pull(); if (floor(aim.k * 14) !== floor(was * 14)) tone(300 + aim.k * 420, 0.03, 0.05); if (aim.k > 0.97) ball.sq = sin(clock * 60) * 0.05; }
  acc += dt * slow; while (acc >= 1 / 240) { acc -= 1 / 240; tick(1 / 240); }
  if (phase === "play" || phase === "sunk") { if (!ball.still && !ball.by && !ball.in && !ball.hid) { trail.push([X(ball.x, ball.y), Y(ball.x, ball.y, ball.z + R * 0.6)]); if (trail.length > 24) trail.shift(); } else if (trail.length) trail.shift(); }
  if (phase === "gift") {                                        // after eight tries the hole takes pity, and comes over
    const u = clamp((pt - 0.5) / 1.3, 0, 1), c = hole.at; if (pt > 0.5 && pt - dt <= 0.5) SND.slide(); c.x = lerp(gift.x, ball.x, ease(u)); c.y = lerp(gift.y, ball.y, ease(u)); c.z = lerp(gift.z, ball.z, u) ; flagUp = abs(sin(u * PI * 4)) * 0.25; if (u >= 1) { c.shut = false; phase = "play"; ball.still = false; ball.in = 1e-6; ball.rest = 0; ball.vx = 0.4; ball.vz = 1.5; ball.car = null; }
  } else flagUp = max(0, flagUp - dt);
  if (phase === "sunk" && pt > (say.ace ? 3 : 2) && !painter) { phase = "out"; pt = 0; say = null; SND.whoosh(); ball.hid = true; }
  if (phase === "out" && pt > 0.45) { const o = now; now = next; next = o; begin(now.h); setUp(next, HOLES[(now.h.n + 1) % 9]); phase = "in"; pt = 0; SND.whoosh(); }
  if (phase === "in" && pt > 0.95) phase = "play";
  work(phase === "sunk" ? 4 : phase === "play" ? 1 : 0);
  demo(dt); moveSheep(dt); flyBits(dt * (0.4 + slow * 0.6)); bed();
  const v = ball.still || ball.by || !ball.on ? 0 : hypot(ball.vx, ball.vy); turf.k.gain.setTargetAtTime(min(0.16, v * 0.016), at0(), 0.03); turf.f.frequency.setTargetAtTime(300 + v * 75, at0(), 0.05);
  // where we look from
  const c = cupAt(); cam.tx = 640; cam.ty = 360; cam.tk = 1;
  if (slowTo < 1 && phase === "play" && !ball.by) { cam.tk = 1.5; cam.tx = lerp(640, (c.x + X(ball.x, ball.y)) / 2, 0.72); cam.ty = lerp(360, c.y - 40, 0.72); }
  else if (idle > 8 && phase === "play" && !aim.on) { cam.tk = 1.035 + 0.02 * sin(clock * 0.21); cam.tx = 640 + sin(clock * 0.17) * 12; cam.ty = 360 + cos(clock * 0.13) * 7; }
  const e = min(1, dt * (idle > 8 ? 0.8 : 5.5)); cam.x += (cam.tx - cam.x) * e; cam.y += (cam.ty - cam.y) * e; cam.k += (cam.tk - cam.k) * e; if (abs(cam.k - 1) < 0.002 && cam.tk === 1) (cam.k = 1), (cam.x = 640), (cam.y = 360);
  // the picture
  const sk = now.sk, z = 1 + (cam.k - 1) * 0.35;
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (z === 1) g.drawImage(sk.S.canvas, 0, 0); else { const w = W / z, q = H / z; g.drawImage(sk.S.canvas, (W - w) / 2, (H - q) / 2, w, q, 0, 0, W, H); }
  if (phase === "in" && pt < 0.4) { g.globalAlpha = 1 - pt / 0.4; g.drawImage(next.sk.S.canvas, 0, 0); g.globalAlpha = 1; }
  for (const b of birds) { b.x += dt * 21; if (b.x > W + 200) b.x -= W + 420; const f = sin(clock * 7 + b.p * 1.3) * 4.5, y = b.y + sin(clock * 0.5) * 16; g.strokeStyle = "rgba(96,70,84,.6)"; g.lineWidth = 1.8; g.lineCap = "round"; g.beginPath(); g.moveTo(b.x - 8, y - f); g.quadraticCurveTo(b.x - 3, y - 2, b.x, y); g.quadraticCurveTo(b.x + 3, y - 2, b.x + 8, y - f); g.stroke(); }
  const fx = -((clock * 5) % 1600), nx = -((clock * 13 + 500) % 1600);
  letters(hole);
  for (const o of [0, 1600]) if (fx + o < W) g.drawImage(sk.F.canvas, round(fx + o), H - 212);
  const ox = phase === "out" ? -pow(pt / 0.45, 2.2) * 1400 : phase === "in" ? (1 - outB(pt / 0.95)) * 1450 : 0, oy = phase === "out" ? -pow(pt / 0.45, 2) * 120 : phase === "in" ? (1 - outC(pt / 0.95)) * 260 : 0;
  drawWorld(dt, ox, oy);
  g.setTransform(1, 0, 0, 1, 0, 0);
  for (const o of [0, 1600]) if (nx + o < W) g.drawImage(sk.N.canvas, round(nx + o), H - 146);
  if (say) { shout(); const u = outB((say.t - 0.35) / 0.35); if (u > 0) { const k = cupAt(), x = (k.x - cam.x) * cam.k + 640, y = max((k.y - cam.y) * cam.k + 360 - 120 - say.t * 14, say.ace ? 306 : 290); g.font = `${58 * u}px Anton`; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.lineJoin = "round"; g.strokeStyle = "rgba(74,40,44,.85)"; g.lineWidth = 9; g.strokeText(say.sub, x, y); g.fillStyle = "#ffd75e"; g.fillText(say.sub, x, y); } }
};
HOLES.forEach((h, i) => (h.num = [[1120, 330], [1140, 330], [1120, 330], [1140, 330], [1120, 330], [1120, 330], [1120, 330], [1120, 330], [1120, 330]][i]));
[[-0.367, 1], [-1.533, 0.763, 1.1, 1.8264], [0.077, 0.769], [-0.414, 0.725, 3.824, 6.9], [0.016, 0.743, 3.545, TAU / 1.1], [-0.04, 0.732, 3.476, TAU / 1.3], [-0.636, 0.758], [-0.537, 0.793], [-0.132, 0.818, 6.113, TAU / 0.8]].forEach((d, i) => (HOLES[i].demo = d));
requestAnimationFrame(frame);
})();
