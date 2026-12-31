/* @name Wet Paint
   @hint Cover the square in your paint
   @players 8
   @controls pad
   @a Splash */
"use strict";
const HS = hotseat, C = HS.ctx, W = 1280, H = 720;
const TAU = Math.PI * 2, { sin, cos, abs, min, max, hypot, atan2, sqrt, exp, floor, PI } = Math;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
const R = Math.random, rnd = (a, b) => a + R() * (b - a), pick = (l) => l[floor(R() * l.length)];
const smooth = (t) => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t));
const outBack = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const turn = (a, b) => { let d = (b - a) % TAU; return d > PI ? d - TAU : d < -PI ? d + TAU : d; };
const sheet = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; };

// ---------------------------------------------------------------- colour
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => "#" + c.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join("");
const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => lerp(v, y[i], t))); };
const hsl = (h) => { const [r, g, b] = rgb(h).map((v) => v / 255), M = max(r, g, b), m = min(r, g, b), d = M - m, l = (M + m) / 2; return [d ? (M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 : 0, d ? d / (1 - abs(2 * l - 1)) : 0, l]; };
const ofHsl = (h, s, l) => { const f = (n) => { const k = (n + h / 30) % 12; return 255 * (l - s * min(l, 1 - l) * max(-1, min(k - 3, 9 - k, 1))); }; return hex([f(0), f(8), f(4)]); };
/** Paint: any colour somebody may have picked, kept between too dark to shine and too pale for a white square. */
const tin = (c) => {
  if (!/^#[0-9a-f]{6}$/i.test(c)) c = "#8890a0";
  let [h, s, l] = hsl(c);
  const y = [0.3, 0.59, 0.11].reduce((t, k, i) => t + (rgb(c)[i] / 255) * k, 0);
  l = clamp(y > 0.8 ? l - (y - 0.8) * 0.9 : l, 0.2, 0.74);
  const base = ofHsl(h, s, l);
  return { base, dark: mix(ofHsl(h, min(1, s * 1.05), l * 0.7), "#3a2560", 0.16), deep: mix(ofHsl(h, s, l * 0.44), "#2a1a4a", 0.2), light: mix(ofHsl(h, s, min(0.9, l + 0.16)), "#fff6e6", 0.28), shine: mix(base, "#ffffff", 0.78) };
};
const PLAIN = ["#b8806a", "#8c9c86", "#76879a", "#c6a876", "#9b8292", "#a39a8c", "#7f8f8e", "#b39486"].map(tin);
const INK = "#2a2230", CREAM = "#fdf6e8";

// ---------------------------------------------------------------- the square: x to the right, y towards us, z up, seen at a slant
const K = 0.62, Z = 0.8, CX = 640, CY = 402, HX = 640, HY = 378;
const SX = (x) => CX + x, SY = (y, z = 0) => CY + y * K - z * Z;
const TOP = floor(SY(-HY)), FRONT = floor(SY(HY)), LEFT = CX - HX, RIGHT = CX + HX;
const THINGS = [
  { k: "fountain", x: 0, y: -20, r: 92 },
  { k: "tree", x: -345, y: -165, r: 30 }, { k: "tree", x: 345, y: -165, r: 30 }, { k: "tree", x: -345, y: 185, r: 30 }, { k: "tree", x: 345, y: 185, r: 30 },
  { k: "bench", x: -165, y: -292, r: 26, w: 42 }, { k: "bench", x: 165, y: -292, r: 26, w: 42 },
  { k: "lamp", x: -520, y: -20, r: 15 }, { k: "lamp", x: 520, y: -20, r: 15 },
];
for (const t of THINGS) (t.coat = null), (t.wob = 0), (t.wv = 0);

const poly = (g, c, ...p) => { g.fillStyle = c, g.beginPath(), g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(), g.fill(); };
const dot = (g, c, x, y, rx, ry = rx, a = 0) => { g.fillStyle = c, g.beginPath(), g.ellipse(x, y, max(0.1, rx), max(0.1, ry), a, 0, TAU), g.fill(); };
const line = (g, c, w, ...p) => { g.strokeStyle = c, (g.lineWidth = w), g.beginPath(), g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
function cloud(c, w, h, bite = 0.5) {
  const [s, g] = sheet(w, h), d = g.createImageData(w, h), [r, gg, b] = rgb(c);
  for (let i = 0; i < d.data.length; i += 4) d.data[i] = r, d.data[i + 1] = gg, d.data[i + 2] = b, d.data[i + 3] = 255 * clamp((R() - bite) * 1.6 + 0.25, 0, 1);
  g.putImageData(d, 0, 0);
  const [m, k] = sheet(w * 4, h * 4);
  return k.drawImage(s, 0, 0, w * 4, h * 4), m;
}

// ---------------------------------------------------------------- the town, all of it plaster
const [base, baseG] = sheet(W, H);
{
  const g = baseG;
  // Below the square: nothing but soft shade.
  let l = g.createLinearGradient(0, 0, W, H);
  l.addColorStop(0, "#cbc6d3"), l.addColorStop(1, "#a7a2b8"), (g.fillStyle = l), g.fillRect(0, 0, W, H);
  // Its paving.
  g.save(), g.beginPath(), g.rect(LEFT, TOP, HX * 2, FRONT - TOP), g.clip();
  l = g.createLinearGradient(200, TOP, 900, FRONT), l.addColorStop(0, "#fffaf0"), l.addColorStop(0.5, "#f8f1e5"), l.addColorStop(1, "#ece2d6"), (g.fillStyle = l), g.fillRect(0, 0, W, H);
  const row = 44 * K;
  for (let j = 0, y = TOP; y < FRONT; j++, y += row) for (let x = LEFT - (j & 1 ? 44 : 0); x < RIGHT; x += 88) { const v = R(); if (v < 0.5) (g.fillStyle = v < 0.25 ? "rgba(196,178,160,.16)" : "rgba(255,255,255,.55)"), g.fillRect(x, y, 88, row); g.fillStyle = "rgba(176,160,150,.5)", g.fillRect(x, y, 1.5, row); g.fillStyle = "rgba(255,255,255,.9)", g.fillRect(x + 1.5, y, 1.5, row); }
  for (let y = TOP; y < FRONT; y += row) (g.fillStyle = "rgba(176,160,150,.5)"), g.fillRect(0, y, W, 1.4), (g.fillStyle = "rgba(255,255,255,.9)"), g.fillRect(0, y + 1.4, W, 1.4);
  // A sun laid in stone around the fountain.
  const cx = SX(0), cy = SY(-20), ring = (r, c) => dot(g, c, cx, cy, r, r * K);
  ring(262, "rgba(170,152,142,.75)"), ring(259, "#fff9ee"), ring(250, "#e6d9ca"), ring(246, "#f6eee1");
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * TAU, b = ((i + 1) / 32) * TAU, m = (a + b) / 2, p = (t, r) => [cx + cos(t) * r, cy + sin(t) * r * K];
    poly(g, i & 1 ? "#e9dccc" : "#fbf5ea", ...p(a, 132), ...p(m, 236), ...p(b, 132));
    poly(g, "#d9c9ba", ...p(m, 236), ...p(m + 0.012, 200), ...p(b, 132), ...p(m + 0.03, 205));
  }
  ring(150, "rgba(170,152,142,.6)"), ring(148, "#fffaf0"), ring(140, "#efe5d8");
  // A border.
  g.strokeStyle = "rgba(180,164,152,.7)", (g.lineWidth = 2), [14, 23].forEach((d) => [TOP + d, FRONT - d].forEach((y) => (g.beginPath(), g.moveTo(-9, y), g.lineTo(W + 9, y), g.stroke())));
  for (let x = LEFT + 10; x < RIGHT + 10; x += 28) for (const y of [TOP + 18.5, FRONT - 18.5]) poly(g, "#dccfc0", x - 7, y, x, y - 3.4, x + 7, y, x, y + 3.4);
  g.globalAlpha = 0.3, g.drawImage(cloud("#e0cfc0", 48, 30), 0, 0, W, H), (g.globalAlpha = 1), g.restore();
  // The wall under its front edge, where paint will run.
  l = g.createLinearGradient(0, FRONT, 0, H), l.addColorStop(0, "#e2d8d2"), l.addColorStop(0.5, "#cfc4c8"), l.addColorStop(1, "#aaa1b6"), (g.fillStyle = l), g.fillRect(LEFT, FRONT, HX * 2, H - FRONT);
  g.fillStyle = "#fffaf0", g.fillRect(LEFT, FRONT - 2, HX * 2, 4), (g.fillStyle = "#f2e9df"), g.fillRect(LEFT, FRONT + 2, HX * 2, 9), (g.fillStyle = "rgba(90,76,120,.32)"), g.fillRect(LEFT, FRONT + 11, HX * 2, 4), (g.fillStyle = "rgba(90,76,120,.12)"), g.fillRect(LEFT, FRONT + 15, HX * 2, 5);
  for (let x = LEFT + 100; x < RIGHT; x += 99.3) if (abs(x - 640) > 170) (g.fillStyle = "rgba(90,76,120,.16)"), g.fillRect(x, FRONT + 15, 2, 90), (g.fillStyle = "rgba(255,255,255,.35)"), g.fillRect(x + 2, FRONT + 15, 2, 90);
  g.font = "54px Anton", (g.textAlign = "center"), (g.textBaseline = "alphabetic"), (g.letterSpacing = "9px");
  for (const [c, d] of [["rgba(70,54,110,.35)", 5], ["#b9aebf", 3], ["#fffdf8", -1], ["#f1e9e2", 0.5]]) (g.fillStyle = c), g.fillText("WET PAINT", W / 2 + 4 + d, FRONT + 73 + d);
  g.letterSpacing = "0px";
  // Houses along the back: doors, arches, shutters and awnings.
  l = g.createLinearGradient(0, 0, 0, TOP), l.addColorStop(0, "#f3ebe2"), l.addColorStop(1, "#f7efe4"), (g.fillStyle = l), g.fillRect(0, 0, W, TOP);
  const arch = (x, y, w, h, c) => { g.fillStyle = c, g.beginPath(), g.moveTo(x, y), g.lineTo(x, y - h + w / 2), g.ellipse(x + w / 2, y - h + w / 2, w / 2, w / 2, 0, PI, TAU), g.lineTo(x + w, y), g.closePath(), g.fill(); };
  const hole = (x, w, h) => { arch(x - 7, TOP, w + 14, h + 8, "#fffaf2"), arch(x - 1.5, TOP, w + 3, h + 1.5, "#cfc3c4"), arch(x, TOP, w, h, "#a79db0"), g.save(), arch(x, TOP, w, h, "#bcb2c0"), g.clip(), poly(g, "#8f86a0", x, TOP - h, x + w * 0.62, TOP - h, x + w * 0.3, TOP, x, TOP), g.restore(); };
  const shutters = (x, y, w, h) => { g.fillStyle = "#fffaf2", g.fillRect(x - 5, y - 4, w + 10, h + 10), (g.fillStyle = "#a89eb2"), g.fillRect(x, y, w, h); for (const k of [x - w * 0.55, x + w]) { (g.fillStyle = "rgba(90,76,120,.25)"), g.fillRect(k + 3, y + 4, w * 0.55, h), (g.fillStyle = "#f3eae0"), g.fillRect(k, y, w * 0.55, h), (g.fillStyle = "#d6cac8"); for (let v = y + 4; v < y + h - 2; v += 5) g.fillRect(k + 3, v, w * 0.55 - 6, 2); } g.fillStyle = "#fffdf6", g.fillRect(x - w * 0.6, y + h + 2, w * 2.2, 5), (g.fillStyle = "rgba(90,76,120,.25)"), g.fillRect(x - w * 0.6, y + h + 7, w * 2.2, 3); };
  const awning = (x, w, y) => { poly(g, "rgba(84,70,120,.30)", x + 10, y + 34, x + w + 22, y + 34, x + w + 34, y + 74, x + 22, y + 74); for (let i = 0; i < 8; i++) { const a = x + (w * i) / 8, b = x + (w * (i + 1)) / 8, q = (v) => x - 9 + ((v - x) / w) * (w + 18), c = i & 1 ? "#e3d8d4" : "#fffbf3"; poly(g, c, a, y, b, y, q(b), y + 32, q(a), y + 32), (g.fillStyle = i & 1 ? "#d3c6c8" : "#f3eae2"), g.beginPath(), g.ellipse((q(a) + q(b)) / 2, y + 32, (q(b) - q(a)) / 2, 8, 0, 0, PI), g.fill(); } };
  const parts = [[0, 210, "#f3ebe2"], [210, 190, "#fbf5ea"], [400, 236, "#eee5de"], [636, 210, "#faf3e8"], [846, 226, "#f1e8df"], [1072, 208, "#fbf5ec"]];
  parts.forEach(([x, w, c], i) => {
    g.fillStyle = c, g.fillRect(x, 0, w, TOP), (g.fillStyle = "rgba(90,76,120,.16)"), g.fillRect(x, 0, 7, TOP), (g.fillStyle = "rgba(255,255,255,.8)"), g.fillRect(x + w - 4, 0, 4, TOP);
    g.fillStyle = "#e4dad4", g.fillRect(x + 7, TOP - 16, w - 11, 16), (g.fillStyle = "#fffaf0"), g.fillRect(x + 7, TOP - 18, w - 11, 3);
    if (i % 3 === 0) hole(x + 36, 56, 118), shutters(x + 140, 34, 30, 60);
    else if (i % 3 === 1) hole(x + 30, 50, 96), hole(x + 108, 50, 96), awning(x + 18, 154, 26);
    else hole(x + 34, 44, 104), hole(x + 96, 44, 104), hole(x + 158, 44, 104);
  });
  l = g.createLinearGradient(0, 0, 0, TOP), l.addColorStop(0, "rgba(84,70,120,.12)"), l.addColorStop(1, "rgba(84,70,120,0)"), (g.fillStyle = l), g.fillRect(0, 0, W, TOP);
}
/** Everything that throws a shadow, from the upper left. The paint lies under it. */
const [shade, shadeG] = sheet(W, H);
{
  const g = shadeG, far = 3000;
  const soft = (blur, f) => { g.save(), (g.shadowColor = "rgba(72,58,128,.34)"), (g.shadowBlur = blur), (g.shadowOffsetX = far), (g.fillStyle = "#000"), g.translate(-far, 0), f(), g.restore(); };
  // The roofs opposite, chimneys and all.
  g.save(), g.beginPath(), g.rect(LEFT, TOP, HX * 2, FRONT - TOP), g.clip();
  soft(3, () => { g.beginPath(), g.moveTo(-20, TOP), g.lineTo(-20, TOP + 74); for (const [x, y] of [[90, 74], [90, 58], [112, 58], [112, 74], [226, 74], [226, 48], [398, 48], [452, 78], [508, 48], [650, 48], [650, 66], [690, 66], [690, 40], [858, 40], [858, 60], [930, 60], [930, 42], [954, 42], [954, 60], [1100, 60], [1100, 34], [1300, 34]]) g.lineTo(x, TOP + y); g.lineTo(1300, TOP), g.closePath(), g.fill(); });
  g.restore();
  for (const t of THINGS) {
    const x = SX(t.x), y = SY(t.y);
    if (t.k === "fountain") soft(3, () => { g.beginPath(), g.ellipse(x + 26, y + 26, 98, 60, 0.12, 0, TAU), g.fill(), g.beginPath(), g.moveTo(x + 60, y - 6), g.lineTo(x + 160, y + 46), g.ellipse(x + 150, y + 66, 42, 24, 0.35, -1.2, 1.9), g.lineTo(x + 40, y + 60), g.closePath(), g.fill(); });
    if (t.k === "tree") soft(2.5, () => { g.beginPath(), g.moveTo(x - 10, y + 16), g.lineTo(x + 22, y - 10), g.lineTo(x + 50, y + 6), g.lineTo(x + 24, y + 28), g.closePath(), g.fill(), (g.lineWidth = 7), g.beginPath(), g.moveTo(x + 30, y + 14), g.lineTo(x + 60, y + 30), g.stroke(), g.beginPath(), g.ellipse(x + 86, y + 44, 38, 24, 0.25, 0, TAU), g.fill(); });
    if (t.k === "bench") soft(2.5, () => { g.beginPath(), g.rect(x - 56, y - 6, 132, 26), g.fill(); });
    if (t.k === "lamp") soft(2, () => { (g.lineWidth = 8), g.beginPath(), g.moveTo(x, y), g.lineTo(x + 104, y + 52), g.stroke(), g.beginPath(), g.ellipse(x + 114, y + 57, 17, 11, 0.4, 0, TAU), g.fill(); });
  }
  const l = g.createRadialGradient(560, 330, 420, 640, 360, 860);
  l.addColorStop(0, "rgba(70,50,110,0)"), l.addColorStop(1, "rgba(60,44,104,.17)"), (g.fillStyle = l), g.fillRect(0, 0, W, H);
}
/** What a wet floor gives back of the sky: streaks of light, laid out once for the whole square. */
const [gloss, glossG] = sheet(W, H);
{
  const g = glossG;
  g.globalAlpha = 0.34, g.drawImage(cloud("#ffffff", 26, 34, 0.6), 0, 0, W, H), (g.globalAlpha = 0.3), g.drawImage(cloud("#1a0a3a", 22, 30, 0.62), 0, 0, W, H), (g.globalAlpha = 1);
  for (let i = 0; i < 230; i++) {
    const x = rnd(0, W), y = rnd(0, H), n = rnd(8, 40) * (i % 5 ? 1 : 1.5), h = rnd(2.4, 7), b = rnd(-9, 9);
    g.fillStyle = `rgba(255,255,255,${rnd(0.4, 1).toFixed(2)})`, g.beginPath(), g.moveTo(x - n, y), g.bezierCurveTo(x - n * 0.4, y - h + b, x + n * 0.4, y - h - b, x + n, y), g.bezierCurveTo(x + n * 0.4, y + h * 0.4 - b, x - n * 0.4, y + h * 0.4 + b, x - n, y), g.fill();
    if (R() < 0.4) dot(g, "rgba(255,255,255,.8)", x + n + 7, y + 1, 3, 1.8);
  }
}
/** Somebody's paint, as a stuff to draw with: their colour, and the sky in it. */
const pots = Array.from({ length: 8 }, () => sheet(W, H));
function stuff(slot, t) {
  const g = pots[slot][1];
  g.globalAlpha = 1, (g.fillStyle = t.base), g.fillRect(0, 0, W, H), (g.globalAlpha = 0.72), g.drawImage(gloss, 0, 0);
  return g.createPattern(pots[slot][0], "repeat");
}

// ---------------------------------------------------------------- paint on the floor
const [floor_, F] = sheet(W, H);
F.drawImage(base, 0, 0);
const Q = 10, GW = Math.ceil((HX * 2) / Q), GH = Math.ceil((FRONT - TOP) / Q), grid = new Int8Array(GW * GH).fill(-1), count = new Int32Array(9);
let open_ = 0;
for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const x = -HX + (i + 0.5) * Q, y = -HY + ((j + 0.5) * Q) / K; if (THINGS.some((t) => (t.k === "bench" ? abs(x - t.x) < 56 && abs(y - t.y) < 24 : hypot(x - t.x, y - t.y) < t.r - 4))) grid[j * GW + i] = -2; else open_++; }
/** Whose it is now, in a round patch of the floor. */
function own(slot, sx, sy, rx, ry) {
  const x0 = max(0, floor((sx - rx - LEFT) / Q)), x1 = min(GW - 1, floor((sx + rx - LEFT) / Q)), y0 = max(0, floor((sy - ry - TOP) / Q)), y1 = min(GH - 1, floor((sy + ry - TOP) / Q));
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
    const u = (LEFT + (i + 0.5) * Q - sx) / rx, v = (TOP + (j + 0.5) * Q - sy) / ry, k = j * GW + i, o = grid[k];
    if (u * u + v * v > 1 || o === slot || o === -2) continue;
    if (o >= 0) count[o]--;
    (grid[k] = slot), count[slot]++;
  }
}
const inSquare = () => { F.save(), F.beginPath(), F.rect(LEFT, TOP, HX * 2, FRONT - TOP + 5), F.clip(); };
/** A pat of paint: its side in the dark, its lip in the light, the sky on top. */
function pat(e, sx, sy, rx, ry, thick = 4) {
  F.fillStyle = e.tin.dark, F.beginPath(), F.ellipse(sx, sy + thick, rx, ry, 0, 0, TAU), F.fill();
  F.fillStyle = e.tin.light, F.beginPath(), F.ellipse(sx, sy, rx, ry, 0, 0, TAU), F.fill();
  F.fillStyle = e.pat, F.beginPath(), F.ellipse(sx + 1, sy + 1.6, rx - 0.6, ry - 0.6, 0, 0, TAU), F.fill();
}
/** A great splat, with tongues. */
function splat(e, x, y, r) {
  const sx = SX(x), sy = SY(y), n = 9 + floor(R() * 5), a0 = rnd(0, TAU), p = [];
  for (let i = 0; i < n; i++) { const a = a0 + ((i + rnd(-0.25, 0.25)) / n) * TAU; p.push([a, r * rnd(0.98, 1.42), rnd(0.09, 0.17)]); }
  const shape = (dx, dy) => {
    F.beginPath();
    for (let i = 0; i < n; i++) {
      const [a, l, w] = p[i], [b] = p[(i + 1) % n], m = a + turn(a, b) / 2, q = (t, d) => [sx + cos(t) * d + dx, sy + sin(t) * d * K + dy], v = r * 0.8;
      if (!i) F.moveTo(...q(a - w * 1.6, v));
      F.quadraticCurveTo(...q(a - w * 0.55, l * 0.9), ...q(a - w * 0.6, l)), F.quadraticCurveTo(...q(a, l * 1.13), ...q(a + w * 0.6, l)), F.quadraticCurveTo(...q(a + w * 0.55, l * 0.9), ...q(a + w * 1.6, v));
      const [c] = p[(i + 1) % n], wn = p[(i + 1) % n][2];
      F.quadraticCurveTo(...q(m, r * 0.74), ...q(a + turn(a, c) - wn * 1.6, v));
    }
    F.closePath(), F.fill();
  };
  inSquare(), (F.fillStyle = e.tin.dark), shape(0, 6), (F.fillStyle = e.tin.light), shape(0, 0), (F.fillStyle = e.pat), shape(1.5, 2.2);
  F.restore();
  own(e.slot, sx, sy, r * 0.94, r * 0.94 * K);
  for (let i = -3; i <= 3; i++) if (sy + r * K * 0.85 > FRONT) drip(e, sx + i * 21 + rnd(-6, 6));
  for (const t of THINGS) if (hypot(t.x - x, t.y - y) < r + t.r) (t.coat = e.tin), (t.wv += 3);
}
// Over the edge it runs down the wall.
let drips = [];
function drip(e, x) {
  if (x < LEFT + 8 || x > RIGHT - 8 || drips.length > 60 || drips.some((d) => abs(d.x - x) < 11 && d.e === e)) return;
  drips.push({ e, x, t: 0, w: rnd(4.5, 8), l: rnd(16, 62), v: rnd(0.7, 1.5) });
}
function dripping(dt) {
  for (const d of drips) {
    d.t += dt * d.v;
    const k = 1 - (1 - min(1, d.t / 1.6)) ** 3, y = FRONT + 2 + d.l * k, w = d.w, t = d.e.tin;
    F.fillStyle = t.dark, F.beginPath(), F.moveTo(d.x - w - 3, FRONT), F.quadraticCurveTo(d.x - w * 0.6, FRONT + 6, d.x - w * 0.55 + 1.5, y), F.ellipse(d.x + 1.5, y + 1.5, w * 0.8, w * 0.95, 0, PI, 0, true), F.quadraticCurveTo(d.x + w * 0.6 + 1.5, FRONT + 6, d.x + w + 5, FRONT), F.fill();
    F.fillStyle = t.base, F.beginPath(), F.moveTo(d.x - w - 4, FRONT), F.quadraticCurveTo(d.x - w * 0.55, FRONT + 6, d.x - w * 0.55, y), F.ellipse(d.x, y, w * 0.72, w * 0.9, 0, PI, 0, true), F.quadraticCurveTo(d.x + w * 0.5, FRONT + 6, d.x + w + 3, FRONT), F.fill();
    dot(F, t.shine, d.x - w * 0.22, y - 1, w * 0.2, w * 0.4);
  }
  drips = drips.filter((d) => d.t < 1.6);
}

// ---------------------------------------------------------------- the cans
const hose = (g, w, ax, ay, bx, by, cx, cy) => { g.strokeStyle = INK, (g.lineWidth = w), (g.lineCap = "round"), g.beginPath(), g.moveTo(ax, ay), g.quadraticCurveTo(bx, by, cx, cy), g.stroke(); };
const RAD = 27, TALL = 45, FOOT = 13;
/** Which way it looks: towards us rather more than it should, so that we see its face. */
const cheat = (f) => { const d = turn(PI / 2, f), a = abs(d); return PI / 2 + Math.sign(d) * (a < 2 ? a * 0.5 : lerp(1, PI, smooth((a - 2) / 0.7))); };
function can(g, e, x, y, s, mood, bow = 0) {
  const t = e.tin, f = e.face, ff = cheat(f), st = sin(e.step), go = min(1, hypot(e.vx, e.vy) / 220), dx = cos(f), dy = sin(f) * K, up = mood === "happy" || mood === "jump";
  g.save(), g.translate(x, y), g.scale(s, s), (g.lineJoin = "round");
  // Legs and skates.
  for (const k of [-1, 1]) {
    const hx = -sin(f) * 11 * k, hy = cos(f) * 11 * k * K, sw = mood === "jump" ? k * 8 : st * k * 14 * go, fx = hx + dx * sw - sin(f) * abs(sw) * 0.35 * k, fy = hy + dy * sw - max(0, st * k) * 4 * go + (mood === "jump" ? 3 : 0);
    hose(g, 5.5, hx * 0.8, hy * 0.8 - FOOT - 6, (hx + fx) / 2 + 3, (hy + fy) / 2 - 11, fx, fy - 8);
    const a = fx - dx * 6, b = fy - dy * 6 - 7, c = fx + dx * 8, d = fy + dy * 8 - 6;
    line(g, INK, 15, a, b, c, d), line(g, t.dark, 10, a, b, c, d), line(g, t.base, 6.5, a, b - 1.8, c, d - 1.8);
    for (const w of [-7, 8]) dot(g, INK, fx + dx * w, fy + dy * w, 4.2, 4), dot(g, CREAM, fx + dx * w - 0.6, fy + dy * w - 0.6, 1.5);
  }
  g.translate(0, -FOOT), g.scale(1 + e.sq, 1 - e.sq), g.transform(1, 0, -e.lean, 1, 0, 0);
  const h = TALL * (1 - bow * 0.45), ky = K + bow * 0.34, ry = RAD * ky, by = RAD * K;
  const arm = (k) => {
    const a = f + k * 1.45, ax = cos(a), ay = sin(a) * K, sx = ax * RAD, sy = ay * RAD - h * 0.55, w = -st * k * 11 * go;
    let hx = sx + ax * 17 + dx * w, hy = sy + ay * 14 + 11 + dy * w;
    if (mood === "jump") (hx = sx + ax * 20), (hy = sy - 22);
    else if (up) (hx = sx + ax * 17), (hy = sy - 20 + sin(time * 13 + k) * 5);
    else if (mood === "dizzy") (hx = sx + ax * 22), (hy = sy - 6 + sin(time * 20 + k * 2) * 8);
    if (bow > 0) (hx = lerp(hx, k < 0 ? 4 : sx + 24, bow)), (hy = lerp(hy, k < 0 ? 0 : sy - 16, bow));
    hose(g, 5, sx * 0.94, sy, (sx + hx) / 2 + ax * 7, (sy + hy) / 2 + 7, hx, hy), dot(g, INK, hx, hy, 8.6, 8), dot(g, "#ffffff", hx - 0.6, hy - 0.8, 6.2, 5.7);
  };
  for (const k of [-1, 1]) if (sin(f + k * 1.45) < 0) arm(k);
  // The tin itself.
  const wall = () => { g.beginPath(), g.moveTo(-RAD, -h), g.lineTo(-RAD, 0), g.ellipse(0, 0, RAD, by, 0, PI, 0, true), g.lineTo(RAD, -h), g.ellipse(0, -h, RAD, ry, 0, 0, PI, true), g.closePath(); };
  wall(), (g.strokeStyle = INK), (g.lineWidth = 6.5), g.stroke(), (g.fillStyle = CREAM), g.fill(), g.save(), g.clip();
  g.fillStyle = "#e3d6d2", g.fillRect(RAD * 0.34, -h - 20, 40, h + 60), (g.fillStyle = "#cbbcc4"), g.fillRect(RAD * 0.74, -h - 20, 20, h + 60);
  g.lineCap = "butt";
  const band = (c, yy, w) => { g.strokeStyle = c, (g.lineWidth = w), g.beginPath(), g.ellipse(0, yy, RAD, by, 0, PI, 0, true), g.stroke(); };
  band(t.base, -7, 11), band(INK, -0.5, 2), band("#a79eae", 1.8, 5);
  g.fillStyle = "rgba(255,255,255,.8)", g.fillRect(-RAD * 0.72, -h - 20, 4.5, h + 60), g.restore();
  // Its face.
  const at = (a, z) => [cos(a) * RAD, sin(a) * by - z, sin(a)];
  for (const k of [-1, 1]) {
    const [cx, cy, c] = at(ff + k * 0.9, h * 0.33);
    if (c > 0.15) dot(g, "rgba(236,120,96,.55)", cx, cy, 5 * c, 3.4);
    const [ex, ey, q] = at(ff + k * 0.42, h * 0.47);
    if (q < 0.12) continue;
    const w = clamp(q + 0.15, 0.35, 1);
    if (mood === "dizzy") { line(g, INK, 2.8, ex - 4 * w, ey - 5, ex + 4 * w, ey + 3), line(g, INK, 2.8, ex + 4 * w, ey - 5, ex - 4 * w, ey + 3); continue; }
    if (mood === "happy" || e.blink > 0) { g.strokeStyle = INK, (g.lineWidth = 3), (g.lineCap = "round"), g.beginPath(), g.arc(ex, ey + 2, 4.6 * w, PI * 1.05, PI * 1.95), g.stroke(); continue; }
    dot(g, INK, ex, ey - 1, 5.8 * w, 9.2), dot(g, CREAM, ex + 1.6 * w, ey - 4.4, 2.2 * w, 3);
  }
  const [mx, my, mq] = at(ff, h * 0.2);
  if (mq > 0.2) {
    if (mood === "happy" || mood === "jump") { g.fillStyle = INK, g.beginPath(), g.moveTo(mx - 7 * mq, my - 1), g.quadraticCurveTo(mx, my - 3, mx + 7 * mq, my - 1), g.quadraticCurveTo(mx, my + 13, mx - 7 * mq, my - 1), g.fill(), dot(g, "#e8695a", mx, my + 4, 3.4 * mq, 2.2); }
    else g.strokeStyle = INK, (g.lineWidth = 2.6), (g.lineCap = "round"), g.beginPath(), g.moveTo(mx - 5 * mq, my - 0.5), g.quadraticCurveTo(mx, my + (mood === "dizzy" ? -4 : 5), mx + 5 * mq, my - 1), g.stroke();
  }
  // Paint over the brim, like a fringe.
  const L = [], n = 14;
  for (let i = 0; i <= n; i++) { const a = PI * (1.04 - (i / n) * 1.08), c = cos(4 * (a - ff) + PI); L.push([cos(a) * (RAD + 2.2), sin(a) * ry - h + 5 + 14 * max(0, c) ** 2 * (0.75 + 0.35 * sin(a * 3 + e.slot * 2)) + bow * 10]); }
  const fringe = (o) => { g.beginPath(), g.moveTo(L[0][0], -h - 1), g.lineTo(L[0][0], L[0][1] + o); for (let i = 1; i < n; i++) g.quadraticCurveTo(L[i][0], L[i][1] + o, (L[i][0] + L[i + 1][0]) / 2, (L[i][1] + L[i + 1][1]) / 2 + o); g.lineTo(L[n][0], L[n][1] + o), g.lineTo(L[n][0], -h - 1), g.ellipse(0, -h, RAD + 2.2, ry + 1.4, 0, 0, PI, true), g.closePath(); };
  fringe(0), (g.strokeStyle = INK), (g.lineWidth = 5), g.stroke(), fringe(3), (g.fillStyle = "rgba(60,44,90,.28)"), g.fill(), fringe(0), (g.fillStyle = t.dark), g.fill(), g.save(), g.clip(), (g.fillStyle = t.base), g.fillRect(-40, -h - 40, 40 + RAD * 0.45, 100), g.restore();
  for (let i = 2; i < n - 1; i += 4) dot(g, t.shine, L[i][0] + 1, L[i][1] - 6, 1.7, 3);
  // The open top.
  dot(g, INK, 0, -h, RAD - 0.6, ry - 0.6), dot(g, t.dark, 0, -h, RAD - 3, ry - 2.6);
  const low = (1 - e.charge) * 13;
  if (low > 0.3) g.save(), g.beginPath(), g.ellipse(0, -h, RAD - 3, ry - 2.6, 0, 0, TAU), g.clip(), (g.fillStyle = t.deep), g.fill();
  dot(g, t.base, 0.6, -h + 1.4 + low, RAD - 4.4, ry - 4, e.sl * 0.5), dot(g, t.light, -4 + e.sl * 9, -h - 2.4 + low, 13, 4.6, -0.12 + e.sl), dot(g, "#ffffff", -8 + e.sl * 12, -h - 3.6 + low, 5, 1.8, -0.2 + e.sl);
  if (low > 0.3) g.restore();
  // The handle swings.
  const ha = f + PI / 2, hx = cos(ha) * RAD, hy = sin(ha) * ry, sw = e.hs, tx = sw * 34, ty = -h - 33 * cos(sw) + abs(sin(f)) * 0;
  for (const [c, w] of [[INK, 5.5], ["#d9d2dc", 2.2]]) g.strokeStyle = c, (g.lineWidth = w), (g.lineCap = "round"), g.beginPath(), g.moveTo(hx, hy - h), g.bezierCurveTo(hx + tx * 0.7, hy - h - 26 * cos(sw), tx + hx * 0.55, ty, tx, ty), g.bezierCurveTo(tx - hx * 0.55, ty, -hx + tx * 0.7, -hy - h - 26 * cos(sw), -hx, -hy - h), g.stroke();
  const gx = hx * 0.34, gy = hy * 0.3;
  line(g, INK, 11, tx - gx - 2, ty - gy, tx + gx + 2, ty + gy), line(g, t.base, 6.2, tx - gx - 2, ty - gy, tx + gx + 2, ty + gy);
  for (const k of [-1, 1]) if (sin(f + k * 1.45) >= 0) arm(k);
  g.restore();
}

// ---------------------------------------------------------------- the things that stand about
const PLASTER = { base: "#fbf5ea", dark: "#d8ccd0", deep: "#b3a7ba", light: "#ffffff", shine: "#ffffff" };
function drum(g, x, y, r, h, c, top) { const k = K; g.beginPath(), g.moveTo(x - r, y - h), g.lineTo(x - r, y), g.ellipse(x, y, r, r * k, 0, PI, 0, true), g.lineTo(x + r, y - h), g.closePath(), (g.fillStyle = c.base), g.fill(), g.save(), g.clip(), (g.fillStyle = c.dark), g.fillRect(x + r * 0.28, y - h, r, h + r), (g.fillStyle = c.deep), g.fillRect(x + r * 0.78, y - h, r, h + r), g.restore(), dot(g, top || c.light, x, y - h, r, r * k); }
function thing(g, t) {
  const x = SX(t.x), y = SY(t.y), c = t.coat || PLASTER, w = sin(t.wob) * 0.12;
  if (t.k === "tree") {
    drum(g, x, y + 2, 27, 26, PLASTER), dot(g, "#8b7f95", x, y - 24, 21, 12.5);
    line(g, "#e9dfdc", 9, x, y - 24, x + w * 50, y - 60), line(g, "#c5b8c2", 4, x + 3, y - 24, x + 3 + w * 50, y - 60);
    const bx = x + w * 100, by = y - 80;
    g.save(), g.translate(bx, by), g.scale(0.82, 0.82), g.translate(-bx, -by);
    dot(g, c.deep, bx + 1, by + 2, 46, 44), dot(g, c.dark, bx - 2, by - 1, 43.5, 41.5), dot(g, c.base, bx - 7, by - 6, 36, 34), dot(g, c.light, bx - 15, by - 15, 19, 16);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 12 + ((i * 7) % 22), u = bx + cos(a) * r, v = by + sin(a) * r * 0.95; g.strokeStyle = i % 2 ? c.dark : c.light, (g.lineWidth = 2.6), (g.lineCap = "round"), g.beginPath(), g.arc(u, v, 6, PI * 1.1, PI * 1.8), g.stroke(); }
    if (t.coat) dot(g, "rgba(255,255,255,.85)", bx - 20, by - 22, 7, 4, -0.6);
    g.restore();
  } else if (t.k === "bench") {
    const l = 56, q = 21 + w * 20;
    for (const k of [-1, 1]) poly(g, "#d8ccd0", x + k * 40 - 6, y - 12, x + k * 40 + 6, y - 12, x + k * 40 + 6, y + 9, x + k * 40 - 6, y + 9);
    poly(g, c.deep, x - l, y - 8, x + l, y - 8, x + l, y + 1, x - l, y + 1), poly(g, c.base, x - l, y - 24, x + l, y - 24, x + l, y - 8, x - l, y - 8), poly(g, c.light, x - l, y - 24, x + l, y - 24, x + l, y - 21, x - l, y - 21), poly(g, c.dark, x - l, y - 16.5, x + l, y - 16.5, x + l, y - 15, x - l, y - 15);
    poly(g, c.base, x - l, y - 32 - q, x + l, y - 32 - q, x + l, y - 30, x - l, y - 30), poly(g, c.dark, x - l, y - 34, x + l, y - 34, x + l, y - 29, x - l, y - 29), poly(g, c.light, x - l, y - 34 - q, x + l, y - 34 - q, x + l, y - 30 - q, x - l, y - 30 - q);
    for (const k of [-1, 1]) poly(g, "#e9dfdc", x + k * 44 - 3, y - 34, x + k * 44 + 3, y - 34, x + k * 44 + 3, y - 22, x + k * 44 - 3, y - 22);
  } else if (t.k === "lamp") {
    drum(g, x, y + 1, 14, 10, PLASTER);
    const tx = x + w * 130;
    line(g, "#fbf5ea", 9, x, y - 8, tx, y - 118), line(g, "#c5b8c2", 3.6, x + 3, y - 8, tx + 3, y - 118);
    dot(g, c.deep, tx + 1, y - 137, 20, 21), dot(g, c.base, tx - 1.5, y - 139, 17.5, 18.5), dot(g, c.light, tx - 6, y - 145, 8, 8), poly(g, "#e9dfdc", tx - 13, y - 156, tx + 13, y - 156, tx + 5, y - 166, tx - 5, y - 166);
  } else {
    // The fountain runs with whatever colour is winning.
    const p = lead ? lead.tin : { base: "#cfe3ea", dark: "#a9c4d4", deep: "#8fabc0", light: "#eef8fa", shine: "#ffffff" }, r = 90;
    drum(g, x, y + 14, r, 30, PLASTER), dot(g, "#d8ccd0", x, y - 16, r - 9, (r - 9) * K), dot(g, p.dark, x, y - 12, r - 12, (r - 12) * K - 3), dot(g, p.base, x, y - 9, r - 13, (r - 13) * K - 6);
    for (let i = 0; i < 3; i++) { const q = (time * 0.55 + i / 3) % 1; g.strokeStyle = p.light, (g.globalAlpha = 0.75 * (1 - q)), (g.lineWidth = 3), g.beginPath(), g.ellipse(x, y - 8, 32 + q * 40, (32 + q * 40) * K - 3, 0, 0, TAU), g.stroke(); }
    g.globalAlpha = 1, dot(g, "rgba(255,255,255,.7)", x - 48, y - 18, 13, 4, -0.5), dot(g, "rgba(255,255,255,.55)", x + 42, y + 12, 16, 3.4, -0.35);
    drum(g, x, y - 6, 15, 46, PLASTER);
    // Curtain.
    g.fillStyle = p.dark, g.beginPath(), g.moveTo(x - 40, y - 62), g.bezierCurveTo(x - 47, y - 50, x - 46, y - 30, x - 46, y - 6);
    for (let i = 0; i < 9; i++) { const u = x - 46 + (i + 1) * 10.2; g.quadraticCurveTo(u - 5, y + 3 + sin(time * 13 + i * 2) * 4 + 8 * sin(((i + 0.5) / 9) * PI), u, y - 4 + 8 * sin(((i + 1) / 9) * PI)); }
    g.bezierCurveTo(x + 46, y - 30, x + 47, y - 50, x + 40, y - 62), g.closePath(), g.globalAlpha = 0.94, g.fill(), (g.globalAlpha = 1);
    g.lineCap = "round";
    for (let i = 0; i < 9; i++) { const u = x - 38 + i * 9.5, q = (time * 1.6 + i * 0.37) % 1; line(g, i % 3 ? p.base : p.light, i % 3 ? 7 : 3.4, u * 0.92 + x * 0.08, y - 56 + 6 * sin((i / 8) * PI), u, y - 16 + 8 * sin((i / 8) * PI)); line(g, p.shine, 2.4, u, y - 52 + q * 34, u, y - 45 + q * 34); }
    g.beginPath(), g.moveTo(x - 45, y - 68), g.quadraticCurveTo(x - 30, y - 44, x, y - 42), g.quadraticCurveTo(x + 30, y - 44, x + 45, y - 68), g.closePath(), dot(g, "#d8ccd0", x, y - 66, 45, 27), dot(g, "#ffffff", x, y - 69, 44, 26), dot(g, p.dark, x, y - 68, 38, 21), dot(g, p.base, x, y - 66.5, 37, 19), dot(g, p.light, x - 13, y - 73, 13, 4.5, -0.2);
    drum(g, x, y - 68, 8, 22, PLASTER);
    for (let i = 0; i < 7; i++) { const q = (time * 1.7 + i / 7) % 1, a = i * 2.1, v = 26 * q; dot(g, i % 2 ? p.base : p.light, x + cos(a) * v, y - 94 - sin(q * PI) * 30 + q * 24 + sin(a) * v * 0.4, 5.2 - q * 1.5); }
    dot(g, p.base, x, y - 97, 8, 10), dot(g, p.shine, x - 2.5, y - 100, 2.4, 3.6);
  }
}

// ---------------------------------------------------------------- who is in it
const LONG = 60;
let time = 0, freeze = 0, shake = 0, phase = "play", clock = 0, ents = [], bits = [], rings = [], tins = [], nextTin = 5, lead = null, winner = null, ct = 0, told = false, line_ = 0, redo = [];
/** What to call somebody: their name, or their number if there is no letter of it that we can draw. */
const known = new Map(), [probe, probeG] = sheet(220, 40);
function call(p) {
  if (!p.name) return "Player";
  if (!known.has(p.name)) {
    known.size > 200 && known.clear(), probeG.clearRect(0, 0, 220, 40), (probeG.font = "bold 22px Fredoka"), (probeG.fillStyle = "#fff"), probeG.fillText(p.name.replace(/\s+/g, ""), 2, 28);
    known.set(p.name, probeG.getImageData(0, 0, 220, 40).data.some((v) => v > 0));
  }
  return known.get(p.name) ? p.name : "Player " + (HS.players.indexOf(p) + 1);
}
const real = (p) => p.here && (p.name !== "" || p.bits > 0);
const make = (slot) => ({ slot, p: null, tin: PLAIN[slot], pat: null, worn: "", x: 0, y: 0, z: 0, vx: 0, vy: 0, face: PI / 2, step: rnd(0, 9), lean: 0, sq: 0, sqv: 0, hs: 0, hv: 0, sl: 0, sv: 0, charge: 1, hop: 0, stun: 0, blink: 0, last: null, ai: { t: 0, x: 0, y: 0, go: false }, tag: null, tagged: "", pct: -1, tall: 0, seen: 0, fly: null });
function dress(e, p) {
  const was = e.worn;
  e.p = p, (e.worn = p ? p.color : "-"), (e.tin = p ? tin(p.color) : PLAIN[e.slot]), (e.pat = stuff(e.slot, e.tin)), (e.pct = -1), tagOf(e);
  // What they inherit turns into their own colour, from where they stand outwards.
  if (was && was !== e.worn && phase === "play") { const l = []; for (let k = 0; k < grid.length; k++) if (grid[k] === e.slot) l.push(k); const i0 = (e.x + HX) / Q, j0 = ((e.y + HY) * K) / Q; l.sort((a, b) => hypot((a % GW) - i0, floor(a / GW) - j0) - hypot((b % GW) - i0, floor(b / GW) - j0)), (redo = redo.filter((r) => r.e !== e)), redo.push({ e, l, i: 0 }); }
}
function tagOf(e) {
  const name = e.p && e.p.name && call(e.p);
  e.tag = null, (e.tagged = e.p ? e.p.name : "");
  if (!name) return;
  C.font = "bold 22px Fredoka";
  let t = [...name], cut = name;
  while (t.length > 1 && C.measureText(cut).width > 150) t.pop(), (cut = t.join("").trim() + "…");
  const n = max(0, e.pct) + "%", a = Math.ceil(C.measureText(cut).width), b = Math.ceil(C.measureText(n).width), w = a + b + 34, [c, g] = sheet(w, 32);
  g.font = "bold 22px Fredoka", (g.textAlign = "left"), (g.textBaseline = "alphabetic");
  g.fillStyle = INK, g.beginPath(), g.roundRect(0, 0, w, 31, 9), g.fill(), (g.fillStyle = e.tin.base), g.beginPath(), g.roundRect(a + 18, 3, b + 13, 25, 7), g.fill();
  g.fillStyle = "#fffaf0", g.fillText(cut, 10, 23), (g.fillStyle = hsl(e.tin.base)[2] > 0.62 ? INK : "#ffffff"), g.fillText(n, a + 25, 23);
  e.tag = c;
}
function free(x, y, m = 30) { return abs(x) < HX - m && abs(y) < HY - m && !THINGS.some((t) => hypot(t.x - x, t.y - y) < t.r + m + (t.w || 0)); }
const spot = (m) => { for (let i = 0; i < 60; i++) { const x = rnd(-HX, HX), y = rnd(-HY, HY); if (free(x, y, m)) return [x, y]; } return [0, 200]; };
const start = (i, n) => { const a = -PI / 2 + 0.35 + (i / n) * TAU; return [cos(a) * 440, sin(a) * 235 + 20]; };
function roster() {
  for (const p of HS.players) {
    const mine = ents.find((e) => e.p === p);
    if (!real(p)) { if (mine) dress(mine, null); continue; }
    if (mine) { if (mine.worn !== p.color) dress(mine, p); else if (mine.tagged !== p.name) tagOf(mine); continue; }
    let e = ents.filter((e) => !e.p).sort((a, b) => count[a.slot] - count[b.slot]).pop();
    if (!e && phase === "play" && ents.length < 8) { ents.push((e = make([0, 1, 2, 3, 4, 5, 6, 7].find((i) => !ents.some((o) => o.slot === i))))), ([e.x, e.y] = spot(60)), (count[e.slot] = 0); }
    if (!e) continue;
    dress(e, p), (e.sqv = 6), sfx.hello(e.x);
    for (let i = 0; i < 14; i++) blob(e, e.x, e.y, 40, rnd(-200, 200), rnd(-200, 200), rnd(80, 340), rnd(3, 7));
  }
}
function newRound(first) {
  const people = HS.players.filter(real), n = max(5, people.length), old = ents;
  ents = [], grid.forEach((v, k) => v >= 0 && (grid[k] = -1)), count.fill(0), (redo = []), (drips = []), (tins = []);
  for (let i = 0; i < n; i++) {
    const e = make(i), [x, y] = start(i, n), was = old[i];
    dress(e, people[i] || null), ents.push(e), Object.assign(e, { x, y, face: atan2(-y, -x) });
    if (!first) (e.fly = { t: -i * 0.05, x: was ? was.x : x, y: was ? was.y : y, z: was ? was.z : 300, tx: x, ty: y, tz: 0, long: 0.75 }), (e.x = e.fly.x), (e.y = e.fly.y), (e.z = e.fly.z);
  }
  for (const t of THINGS) t.coat = null;
  phase = "play", (clock = first ? 0 : -0.9), (nextTin = 5), (winner = lead = null);
}
const total = () => { let s = 0; for (const e of ents) s += count[e.slot]; return max(1, s); };

// ---------------------------------------------------------------- what flies about
const add = (b) => { if (bits.length > 200) bits.shift(); bits.push(b); };
const blob = (e, x, y, z, vx, vy, vz, r) => add({ k: 0, e, c: e.tin, x, y, z, vx, vy, vz, t: 0, life: 3, r });
function slam(e, r) {
  splat(e, e.x, e.y, r), (shake = max(shake, r / 14)), rings.push({ x: e.x, y: e.y, t: 0, r: r * 1.7, c: e.tin });
  for (let i = 0; i < r / 7; i++) { const a = rnd(0, TAU), v = rnd(0.6, 1.5) * r * 2.1; blob(e, e.x + cos(a) * 20, e.y + sin(a) * 20, 14, cos(a) * v, sin(a) * v, rnd(170, 460), rnd(3.5, 9)); }
  for (const o of ents) { const dx = o.x - e.x, dy = o.y - e.y, d = hypot(dx, dy) || 1; if (o !== e && d < r + 46 && o.z < 30) (o.vx = (dx / d) * 430), (o.vy = (dy / d) * 430), (o.stun = 0.55), (o.sqv = 5); }
}

// ---------------------------------------------------------------- how they skate
function think(e, dt) {
  const a = e.ai;
  if ((a.t -= dt) > 0) { if (hypot(a.tx - e.x, a.ty - e.y) > 46) return aim(a, e); }
  a.t = rnd(0.9, 2.2);
  let best = -1e9;
  for (let i = 0; i < 14; i++) {
    const [x, y] = spot(44), d = hypot(x - e.x, y - e.y);
    let v = -abs(d - 250) / 160 + rnd(0, 0.8);
    for (let k = 1; k <= 4; k++) { const u = lerp(e.x, x, k / 4), w = lerp(e.y, y, k / 4), o = grid[floor(((w + HY) * K) / Q) * GW + floor((u + HX) / Q)]; v += o === e.slot ? -0.7 : o >= 0 ? (lead && lead.slot === o ? 0.75 : 0.45) : 0.35; }
    if (v > best) (best = v), (a.tx = x), (a.ty = y);
  }
  const b = tins.filter((b) => b.z < 60).sort((p, q) => hypot(p.x - e.x, p.y - e.y) - hypot(q.x - e.x, q.y - e.y))[0];
  if (b && hypot(b.x - e.x, b.y - e.y) < 420) (a.tx = b.x), (a.ty = b.y), (a.t = 0.5);
  aim(a, e);
  if (e.charge >= 1 && clock > 2) { const near = ents.some((o) => o !== e && hypot(o.x - e.x, o.y - e.y) < 130); a.go = R() < (near ? 0.75 : 0.3); }
}
function aim(a, e) {
  let x = a.tx - e.x, y = a.ty - e.y;
  const d = hypot(x, y) || 1;
  // Round whatever is in the way.
  for (const t of THINGS) { const dx = t.x - e.x, dy = t.y - e.y, u = (dx * x + dy * y) / d; if (u > 0 && u < 150) { const s = (dx * y - dy * x) / d; if (abs(s) < t.r + 46 + (t.w || 0)) { const k = (s > 0 ? 1 : -1) * 1.1 * (1 - u / 170); (x += (y / d) * -k * -d), (y += (-x / d) * k * -d * 0.2); } } }
  a.x = x, (a.y = y);
}
function step(e, dt) {
  const h = e.p, play = phase === "play" && !e.fly, px = e.x, py = e.y;
  let ix = 0, iy = 0, go = false;
  // Somebody who has put the phone down is taken for a gentle walk.
  if (h) e.idle = h.up || h.down || h.left || h.right || h.a || h.hit.a ? 0 : (e.idle || 0) + dt;
  if (play && h && e.idle > 7) think(e, dt), (ix = e.ai.x), (iy = e.ai.y), (e.ai.go = false);
  else if (play && h) (ix = (h.right ? 1 : 0) - (h.left ? 1 : 0)), (iy = (h.down ? 1 : 0) - (h.up ? 1 : 0)), (go = h.hit.a);
  else if (play) think(e, dt), (ix = e.ai.x), (iy = e.ai.y), (go = e.ai.go), (e.ai.go = false);
  const m = hypot(ix, iy);
  if (m > 0.001) (ix /= m), (iy /= m);
  e.stun -= dt, (e.blink -= dt), (e.charge = min(1, e.charge + dt / 3.6));
  if (e.blink < -3 && R() < dt) e.blink = 0.13;
  if (e.fly) {
    const f = e.fly;
    f.t += dt;
    const t = clamp(f.t / f.long, 0, 1);
    (e.x = lerp(f.x, f.tx, t)), (e.y = lerp(f.y, f.ty, t)), (e.z = lerp(f.z, f.tz, t) + sin(t * PI) * (90 + abs(f.z - f.tz) * 0.35));
    e.face += turn(e.face, PI / 2) * (1 - exp(-dt * 8));
    if (t >= 1) (e.fly = null), (e.sq = 0.24), (e.vx = e.vy = 0), sfx.land(e.x);
  } else if (phase === "play") {
    const top = 300 * (h ? (e.idle > 7 ? 0.5 : 1) : 0.84) * (e.hop > 0 ? 0.75 : 1), k = 1 - exp(-dt / (e.stun > 0 ? 0.5 : m > 0.001 ? 0.27 : 0.55)), pull = e.stun > 0 ? 0.2 : 1;
    (e.vx += (ix * top * pull - e.vx) * k), (e.vy += (iy * top * pull - e.vy) * k);
    if (e.stun > 0) e.face += dt * 11; else if (m > 0.001) e.face += turn(e.face, atan2(iy, ix)) * (1 - exp(-dt * 13));
    (e.x += e.vx * dt), (e.y += e.vy * dt);
    const sp = hypot(e.vx, e.vy);
    e.step += dt * (3 + sp * 0.034);
    // Walls and furniture.
    const wx = HX - 37, wy = HY - 26;
    if (abs(e.x) > wx) (e.x = clamp(e.x, -wx, wx)), abs(e.vx) > 90 && sfx.clonk(e.x, 0.4), (e.vx *= -0.45);
    if (e.y < -HY + 40) (e.y = -HY + 40), (e.vy *= -0.45); else if (e.y > wy) (e.y = wy), (e.vy *= -0.45);
    for (const t of THINGS) {
      const cx = t.w ? clamp(e.x, t.x - t.w, t.x + t.w) : t.x, dx = e.x - cx, dy = e.y - t.y, d = hypot(dx, dy), q = t.r + (t.w ? 4 : 22);
      if (d >= q || !d) continue;
      const nx = dx / d, ny = dy / d, v = -(e.vx * nx + e.vy * ny);
      (e.x = cx + nx * q), (e.y = t.y + ny * q);
      if (v > 0) (e.vx += nx * v * 1.5), (e.vy += ny * v * 1.5), v > 110 && ((t.wv -= nx * 5), (e.sqv += 2), sfx.clonk(e.x, min(1, v / 300)));
    }
    if (go && e.charge >= 1 && !e.hop && e.stun < 0.2 && clock < LONG) (e.hop = 0.001), sfx.jump(e.x);
    if (e.hop) {
      e.hop += dt;
      const t = e.hop / 0.34;
      e.z = sin(min(1, t) * PI) * 74, (e.sq = t < 0.7 ? -0.16 : 0.1);
      if (t >= 1) (e.hop = 0), (e.z = 0), (e.charge = 0), (e.sq = 0.3), (freeze = 0.05), slam(e, 92), sfx.splat(e.x, 1), (e.last = null);
    } else if (clock >= 0) trail(e);
  } else (e.vx *= exp(-dt * 5)), (e.vy *= exp(-dt * 5)), (e.step += dt * hypot(e.vx, e.vy) * 0.03), !e.z && ((e.x += e.vx * dt), (e.y += e.vy * dt));
  (e.sqv += (-e.sq * 200 - e.sqv * 14) * dt), (e.sq = clamp(e.sq + e.sqv * dt, -0.3, 0.34));
  const ax = clamp((e.vx - (e.pvx || 0)) / max(dt, 0.001), -1800, 1800);
  e.pvx = e.vx, (e.lean = lerp(e.lean, clamp(e.vx / 1300 + ax / 6500, -0.35, 0.35), 1 - exp(-dt * 10)));
  (e.hv += (-e.hs * 120 - e.hv * 4.5 - ax * 0.03) * dt), (e.hs = clamp(e.hs + e.hv * dt, -1.25, 1.25)), (e.sv += (-e.sl * 150 - e.sv * 6 - ax * 0.012) * dt), (e.sl = clamp(e.sl + e.sv * dt, -0.35, 0.35));
  if (h && (e.tagIn = (e.tagIn || 0) - dt) < 0) { e.tagIn = 0.4; const n = Math.round((100 * count[e.slot]) / open_); if (n !== e.pct && phase === "play") (e.pct = n), tagOf(e); }
}
const BRUSH = 39;
/** It leaks. That is the whole idea. */
function trail(e) {
  const x = SX(e.x), y = SY(e.y);
  if (!e.last || hypot(x - e.last[0][0], (y - e.last[0][1]) / K) > 60) e.last = [[x, y + 0.1]];
  const l = e.last, d = hypot(x - l[0][0], (y - l[0][1]) / K);
  if (l.length > 1 && d < 5) return;
  l.unshift([x, y]), l.length > 7 && l.pop();
  // The newest bit lays down the edges; then the last few are filled in one go, so that no seams show.
  const near = y + 30 > FRONT, k = l.length > 6 ? 5 : l.length - 1, stroke = (c, w, dy, to, from = 0) => {
    F.beginPath(), F.moveTo(l[from][0] + dy * 0.4, l[from][1] + dy);
    for (let i = from + 1; i <= to; i++) F.lineTo(l[i][0] + dy * 0.4, l[i][1] + dy);
    F.save(), F.scale(1, K), (F.strokeStyle = c), (F.lineWidth = w), F.stroke(), F.restore();
  };
  if (near) inSquare();
  (F.lineCap = "round"), (F.lineJoin = "round");
  stroke(e.tin.dark, BRUSH * 2, 5, 1), stroke(e.tin.light, BRUSH * 2, 0, 1), stroke(e.pat, BRUSH * 2 - 3, 1.8, k);
  // A ridge down each side, as a roller leaves.
  F.lineCap = "butt";
  if (l.length > 4) {
    const [ax, ay] = l[2], [bx, by] = l[4], n = hypot(ax - bx, (ay - by) / K) || 1, ux = -((ay - by) / K) / n, uy = (ax - bx) / n, s = uy > 0 ? 1 : -1;
    for (const [c, w, o] of [[e.tin.dark, 2.6, 0.74], [e.tin.light, 2.6, 0.82], [e.tin.light, 1.8, -0.72], [e.tin.dark, 1.6, -0.79]]) { const q = o * s * BRUSH; (F.globalAlpha = 0.6), line(F, c, w, ax + ux * q, ay + uy * q * K, bx + ux * q, by + uy * q * K); }
    F.globalAlpha = 1;
  }
  if (near) F.restore(), R() < 0.22 && drip(e, x + rnd(-24, 24));
  own(e.slot, x, y, BRUSH, BRUSH * K);
  if (R() < 0.02) blob(e, e.x - cos(e.face) * 20, e.y - sin(e.face) * 20, 34, rnd(-60, 60), rnd(-60, 60), rnd(60, 160), rnd(3, 5));
}
function bump(a, b) {
  let nx = b.x - a.x, ny = b.y - a.y, d = hypot(nx, ny);
  if (d >= 66 || !d || abs(a.z - b.z) > 40) return;
  (nx /= d), (ny /= d);
  const over = (66 - d) / 2, v = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  (a.x -= nx * over), (a.y -= ny * over), (b.x += nx * over), (b.y += ny * over);
  if (v <= 0) return;
  const j = v * 1.05;
  (a.vx -= nx * j), (a.vy -= ny * j), (b.vx += nx * j), (b.vy += ny * j);
  if (v > 90) { (a.sqv += 2.5), (b.sqv += 2.5), sfx.clonk((a.x + b.x) / 2, min(1, v / 420)); for (const e of [a, b]) for (let i = 0; i < 3; i++) blob(e, e.x, e.y, 50, rnd(-130, 130), rnd(-130, 130), rnd(100, 260), rnd(3, 6)); }
}
/** Full tins fall from the sky. The first to touch one has it. */
function fallingTins(dt) {
  if (phase === "play" && clock < LONG - 4 && (nextTin -= dt) < 0 && tins.length < 4) { const [x, y] = spot(70); tins.push({ x, y, z: 760, vz: -120, t: 0, sq: 0, sqv: 0, a: rnd(-0.5, 0.5) }), (nextTin = rnd(5, 8.5)), sfx.fall(x); }
  for (const b of tins) {
    b.t += dt;
    if (b.z > 0 || b.vz > 0) { (b.vz -= 760 * dt), (b.z += b.vz * dt); if (b.z <= 0) (b.z = 0), (b.sqv = 6), (b.vz = b.vz < -260 ? -b.vz * 0.28 : 0), (shake = max(shake, 4)), sfx.clang(b.x); }
    (b.sqv += (-b.sq * 220 - b.sqv * 12) * dt), (b.sq = clamp(b.sq + b.sqv * dt, -0.3, 0.3));
    if (b.z < 90 && phase === "play") for (const e of ents) if (!e.fly && hypot(e.x - b.x, e.y - b.y) < 56) { (b.gone = true), (freeze = 0.09), (e.sq = -0.2), (e.charge = 1); const x = e.x, y = e.y; (e.x = b.x), (e.y = b.y), slam(e, 172), (e.x = x), (e.y = y), sfx.splat(b.x, 1.6), sfx.clang(b.x), add({ k: 1, x: b.x, y: b.y, z: 40, vx: rnd(-160, 160), vy: rnd(-60, 60), vz: 780, t: 0, life: 1.6, a: 0, w: rnd(-12, 12) }); break; }
  }
  tins = tins.filter((b) => !b.gone);
}

// ---------------------------------------------------------------- the course of a round
function update(real_) {
  roster();
  if (freeze > 0) freeze -= real_;
  const dt = real_ * (freeze > 0 ? 0.05 : 1);
  const was = clock;
  (time += dt), (clock += dt), (shake = max(0, shake - real_ * 28));
  for (const e of ents) step(e, dt);
  if (phase === "play") {
    for (let i = 0; i < ents.length; i++) for (let j = i + 1; j < ents.length; j++) if (!ents[i].fly && !ents[j].fly) bump(ents[i], ents[j]);
    let best = null;
    for (const e of ents) if (!best || count[e.slot] > count[best.slot] * (e === lead ? 1 : 1.0001)) best = e;
    if (best && count[best.slot] > 40 && best !== lead && (!lead || count[best.slot] > count[lead.slot] * 1.06)) lead = best;
    if (clock > LONG - 10 && floor(was) !== floor(clock) && clock < LONG) sfx.tick(LONG - floor(clock));
    if (clock >= LONG) (phase = "count"), (ct = 0), (told = false), (tins = []), (line_ = TOP), (redo = []), sfx.whistle(), ents.forEach((e) => ((e.seen = 0), (e.tall = 0), (e.hop = 0), (e.z = 0), (e.pct = Math.round((100 * count[e.slot]) / open_)), tagOf(e)));
  } else counting(dt);
  for (const r of redo) { for (let i = 0; i < 70 && r.i < r.l.length; i++, r.i++) { const k = r.l[r.i]; if (grid[k] !== r.e.slot) continue; const x = LEFT + ((k % GW) + 0.5) * Q, y = TOP + (floor(k / GW) + 0.5) * Q; (F.fillStyle = r.e.pat), F.beginPath(), F.ellipse(x, min(y, FRONT - 6), 9.5, 8, 0, 0, TAU), F.fill(); } }
  redo = redo.filter((r) => r.i < r.l.length);
  fallingTins(dt), dripping(dt);
  for (const t of THINGS) (t.wv += (-t.wob * 160 - t.wv * 5) * dt), (t.wob = clamp(t.wob + t.wv * dt, -1.2, 1.2));
  for (const b of bits) {
    (b.t += dt), (b.vz -= (b.k === 2 ? 620 : 980) * dt), (b.x += b.vx * dt), (b.y += b.vy * dt), (b.z += b.vz * dt);
    if (b.k === 1) b.a += b.w * dt;
    if (b.z > 0 || b.k === 1) continue;
    b.t = 9;
    if (b.k === 0 && phase === "play" && abs(b.x) < HX - 12 && abs(b.y) < HY - 12 && ents.includes(b.e)) { const r = b.r * 1.6; pat(b.e, SX(b.x), SY(b.y), r, r * K, 2.4), own(b.e.slot, SX(b.x), SY(b.y), r, r * K); }
  }
  bits = bits.filter((b) => b.t < b.life);
  for (const r of rings) r.t += dt;
  rings = rings.filter((r) => r.t < 0.5);
}
const PLINTH = 96;
/** Time is up. The square is wiped, row by row, and what is wiped is counted: each plinth grows by what was really there. */
function counting(dt) {
  const n = ents.length, gap = min(150, 1120 / n), was = ct;
  ct += dt;
  if (was < 0.3 && ct >= 0.3) ents.forEach((e, i) => ((e.fly = { t: -i * 0.04, x: e.x, y: e.y, z: 0, tx: (i - (n - 1) / 2) * gap, ty: 262, tz: 10, long: 0.6 }), (e.row = null)));
  const t0 = 0.95, t1 = 2.55, prev = line_, all = open_;
  if (ct > t0 && ct < t1 + 0.1) {
    line_ = lerp(TOP, FRONT, clamp((ct - t0) / (t1 - t0), 0, 1));
    F.drawImage(base, 0, floor(prev) - 2, W, Math.ceil(line_ - prev) + 4, 0, floor(prev) - 2, W, Math.ceil(line_ - prev) + 4);
    for (let j = floor((prev - TOP) / Q); j < min(GH, floor((line_ - TOP) / Q)); j++) for (let i = 0; i < GW; i++) { const o = grid[j * GW + i]; if (o >= 0) { const e = ents.find((e) => e.slot === o); if (e) e.seen++; } }
    for (const t of THINGS) if (t.coat && SY(t.y) < line_) t.coat = null;
    if (floor(ct * 14) !== floor(was * 14)) sfx.count((ct - t0) / (t1 - t0));
    if (line_ >= FRONT) F.drawImage(base, 0, FRONT - 4, W, H - FRONT + 4, 0, FRONT - 4, W, H - FRONT + 4), (drips = []);
  }
  const most = max(1, ...ents.map((e) => count[e.slot]));
  for (const e of ents) {
    const want = winner && e !== winner ? 14 + (44 * e.seen) / most : 14 + (290 * e.seen) / most;
    e.tall = lerp(e.tall, ct > 0.75 ? want : 0, 1 - exp(-dt * (winner ? 7 : 11)));
    if (!e.fly && ct > 0.75) (e.z = e.tall / Z), e !== winner && (e.face += turn(e.face, PI / 2) * (1 - exp(-dt * 8)));
  }
  if (winner) { inked = min(1, inked + dt / 0.5); for (const t of THINGS) if (!t.coat && abs(t.x - winner.x) < (ct - t1 - 0.28) * 2400) (t.coat = winner.tin), (t.wv += 4); }
  if (!winner && ct > t1 + 0.28) {
    for (const e of ents) e.seen = count[e.slot];
    winner = [...ents].sort((a, b) => count[b.slot] - count[a.slot])[0], (lead = winner), (shake = 9), print(winner), sfx.win();
    if (winner.p && !told) HS.win(winner.p);
    told = true;
    for (let i = 0; i < 46; i++) { const a = rnd(0, TAU); add({ k: 2, c: R() < 0.7 ? winner.tin : PLASTER, x: winner.x + cos(a) * 20, y: winner.y + 8, z: winner.z + 60, vx: cos(a) * rnd(60, 420), vy: sin(a) * 80, vz: rnd(260, 760), t: 0, life: 3, r: rnd(4, 10), e: winner }); }
    winner.sqv = 6;
  }
  if (ct > 5.6) newRound();
}

// ---------------------------------------------------------------- the picture
const [letters, lettersG] = sheet(W, 300);
let lettersY = 0, inked = 0;
/** The winner's name in their own paint, on whichever side of them there is more room; on two lines if it is a long one. */
function print(e) {
  const g = lettersG, px = SX(e.x), left = px > W / 2, room = min(1000, (left ? px : W - px) - 150), mid = left ? px - 105 - room / 2 : px + 105 + room / 2;
  g.clearRect(0, 0, W, 300), (g.textAlign = "center"), (g.textBaseline = "alphabetic"), (g.lineJoin = "round"), (g.letterSpacing = "9px"), (g.font = "200px Anton");
  const wide = (s) => g.measureText(s).width, name = (e.p ? call(e.p) : "Nobody").toUpperCase(), words = name.split(" ");
  let rows = [name];
  if (words.length > 1 && (200 * room) / wide(name) < 150) { let best = 1e9; for (let i = 1; i < words.length; i++) { const r = [words.slice(0, i).join(" "), words.slice(i).join(" ")], m = max(wide(r[0]), wide(r[1])); if (m < best) (best = m), (rows = r); } }
  const size = clamp((200 * room) / max(...rows.map(wide)), 62, rows.length > 1 ? 124 : 236);
  g.font = size.toFixed(0) + "px Anton";
  rows = rows.map((s) => { const t = [...s]; while (t.length > 1 && wide(s) > room + 20) t.pop(), (s = t.join("").trim() + "…"); return s; });
  const y0 = 12 + size * 0.88, step = size * 1.06, half = wide(rows[rows.length - 1]) / 2;
  // Runs of paint out of the feet of the letters.
  const runs = Array.from({ length: 3 + floor(half / 40) }, () => { const l = [...rows[rows.length - 1]], i = pick(l.map((c, i) => (c === " " ? -1 : i)).filter((i) => i >= 0)); return [mid - half + wide(l.slice(0, i).join("")) + wide(l[i]) * rnd(0.25, 0.75), rnd(10, 46) * min(1, size / 150), rnd(3.5, 7)]; });
  for (const [c, dx, dy, w] of [[INK, 3, 6, 15], [e.tin.dark, 2, 7, 6], [e.tin.light, 0, 0, 6], [e.pat, 1.2, 2.2, 2]]) {
    g.fillStyle = g.strokeStyle = c, (g.lineWidth = w);
    rows.forEach((s, i) => (g.strokeText(s, mid + dx, y0 + i * step + dy), g.fillText(s, mid + dx, y0 + i * step + dy)));
    const y = y0 + (rows.length - 1) * step, q = c === INK ? 4 : 0;
    for (const [x, l, r_] of runs) { const r = r_ + q; g.beginPath(), g.moveTo(x + dx - r * 1.7, y + dy + 2), g.quadraticCurveTo(x + dx - r * 0.7, y + 6 + dy, x + dx - r * 0.7, y + l + dy), g.ellipse(x + dx, y + l + dy, r, r * 1.15, 0, PI, 0, true), g.quadraticCurveTo(x + dx + r * 0.7, y + 6 + dy, x + dx + r * 1.7, y + dy + 2), g.fill(); }
  }
  lettersY = Math.round(136 + (236 - size * rows.length) * 0.4), (inked = 0);
}
function shadow(g, x, y, z, k = 1) { const q = z * 0.5; g.strokeStyle = "rgba(72,58,128,.27)", (g.lineCap = "round"), (g.lineWidth = 40 * k), g.beginPath(), g.moveTo(x + 6 + q, y + 1 + q * 0.5), g.lineTo(x + 44 * k + q, y + 21 * k + q * 0.5), g.stroke(); }
/** A full tin, lid on, everybody's colours round its belly. */
function fullTin(g, x, y, s, a, sq = 0) {
  g.save(), g.translate(x, y), a && g.rotate(a), g.scale(s * (1 + sq), s * (1 - sq)), (g.lineJoin = "round");
  const r = 25, h = 40, k = K * r, body = () => { g.beginPath(), g.moveTo(-r, -h), g.lineTo(-r, 0), g.ellipse(0, 0, r, k, 0, PI, 0, true), g.lineTo(r, -h), g.ellipse(0, -h, r, k, 0, 0, PI, true), g.closePath(); };
  body(), (g.strokeStyle = INK), (g.lineWidth = 6.5), g.stroke(), (g.fillStyle = "#f3eef0"), g.fill(), g.save(), g.clip();
  const l = ents.map((e) => e.tin.base), n = max(4, l.length);
  for (let i = 0; i < n; i++) (g.fillStyle = l[i % l.length]), g.beginPath(), g.moveTo(-r - 14 + i * ((2 * r + 28) / n), 20), g.lineTo(-r - 14 + (i + 1) * ((2 * r + 28) / n), 20), g.lineTo(-r + (i + 1) * ((2 * r + 28) / n), -h + 26), g.lineTo(-r + i * ((2 * r + 28) / n), -h + 26), g.fill();
  g.fillStyle = "rgba(60,44,90,.24)", g.fillRect(r * 0.35, -h - 20, r, h + 50), (g.fillStyle = "rgba(255,255,255,.75)"), g.fillRect(-r * 0.74, -h, 4.5, h + 20), g.restore();
  dot(g, INK, 0, -h, r + 4, k + 3.6), dot(g, "#cfc6d4", 0, -h, r + 1.4, k + 1), dot(g, "#ffffff", -1, -h - 1.6, r - 1, k - 1.6), dot(g, "#ded6e0", 0, -h - 0.6, r - 5, k - 4.4);
  g.restore();
}
function bit(g, b) {
  const x = SX(b.x), y = SY(b.y, b.z);
  if (b.k === 1) return fullTin(g, x, y, 0.8, b.a);
  const vy = -b.vz * Z + b.vy * K, v = hypot(b.vx, vy), s = 1 + min(0.9, v / 700), a = atan2(vy, b.vx), r = b.r;
  dot(g, b.c.dark, x, y + 1.4, r * s + 0.8, r / sqrt(s) + 0.8, a), dot(g, b.c.base, x - 0.4, y - 0.4, r * s, r / sqrt(s), a), r > 4 && dot(g, b.c.shine, x - r * 0.3, y - r * 0.35, r * 0.3, r * 0.22, -0.6);
}
function plinth(g, e, w) {
  const x = Math.round(SX(e.x)), y = SY(e.y) + 6, h = e.tall, d = 40 * K, t = y - h - d / 2, f = y + d / 2;
  if (h < 1) return;
  poly(g, "rgba(72,58,128,.27)", x + w, f, x + w + 64, f + 30, x + w + 64, f + 12, x + w, f - 40);
  g.fillStyle = "#fffaf0", g.fillRect(x - w, t, w * 2, d), (g.fillStyle = "#f0e7dd"), g.fillRect(x - w, t + d, w * 2, f - t - d), (g.fillStyle = "#d8ccd0"), g.fillRect(x + w - 15, t + d, 15, f - t - d), (g.fillStyle = "#ffffff"), g.fillRect(x - w, t + d, w * 2, 2.5), (g.fillStyle = "rgba(90,76,120,.2)"), g.fillRect(x - w, t + d + 9, w * 2, 2.5);
  // It has been standing in its own paint.
  const c = e.tin, n = 5;
  dot(g, c.dark, x + 1, t + d * 0.52 + 3, w * 0.86, d * 0.5), dot(g, c.base, x, t + d * 0.52, w * 0.86, d * 0.48), dot(g, c.light, x - w * 0.5, t + d * 0.38, 9, 2.4);
  for (let i = 0; i < n; i++) { const u = x - w * 0.66 + i * w * 0.33, l = min(f - t - d - 8, h * (0.16 + 0.3 * abs(sin(i * 2.3 + e.slot * 1.7)))), r = 6 + 2.5 * abs(sin(i * 5 + e.slot)); if (l < 3) continue; g.fillStyle = c.dark, g.fillRect(u - r + 2, t + d - 4, r * 2, l + 4), dot(g, c.dark, u + 2, t + d + l, r, r * 1.2), (g.fillStyle = c.base), g.fillRect(u - r, t + d - 5, r * 2, l + 5), dot(g, c.base, u, t + d + l, r, r * 1.2), dot(g, c.shine, u - r * 0.3, t + d + l - 1, r * 0.24, r * 0.5); }
  if (e.seen > 0 && h > 30) {
    const s = Math.round((100 * e.seen) / open_) + "%", q = e === winner ? 46 : 34;
    g.font = q + "px Anton", (g.textAlign = "center"), (g.textBaseline = "alphabetic");
    const by = f - 12;
    g.lineJoin = "round", (g.lineWidth = 9), (g.strokeStyle = "#f0e7dd"), g.strokeText(s, x - 4, by), (g.fillStyle = "#ffffff"), g.fillText(s, x - 2.5, by + 2), (g.fillStyle = INK), g.fillText(s, x - 4, by);
  }
}
/** The clock on the town hall: what is gone of the minute is painted out. */
function clockFace(g) {
  const x = 640, y = 86, r = 53, left = phase === "play" ? clamp(LONG - max(0, clock), 0, LONG) : 0, late = left < 10 && phase === "play", b = late ? 1 + 0.1 * (1 - ((LONG - left) % 1)) ** 3 : 1, c = lead ? lead.tin : { base: "#cfe3ea", dark: "#a9c4d4" };
  g.save(), g.translate(x, y), g.scale(b, b);
  dot(g, "rgba(84,70,120,.3)", 9, 11, r + 11, r + 11), dot(g, "#d8ccd0", 1.5, 2.5, r + 11, r + 11), dot(g, "#ffffff", 0, 0, r + 9.5, r + 9.5), dot(g, "#b9adbd", 0, 0, r + 2, r + 2), dot(g, "#fdf7ec", 1, 2, r, r);
  const a = -PI / 2 + TAU * (1 - left / LONG);
  if (left < LONG) g.fillStyle = c.base, g.beginPath(), g.moveTo(0, 0), g.arc(0, 0, r - 1, -PI / 2, a), g.closePath(), g.fill();
  for (let i = 0; i < 12; i++) { const t = (i / 12) * TAU, l = i % 3 ? 6 : 11; line(g, INK, i % 3 ? 2.4 : 4, cos(t) * (r - 5), sin(t) * (r - 5), cos(t) * (r - 5 - l), sin(t) * (r - 5 - l)); }
  g.lineCap = "round", line(g, INK, 5.5, 0, 0, cos(a) * (r - 10), sin(a) * (r - 10)), dot(g, "#fdf7ec", 0, 0, 25, 25), (g.strokeStyle = INK), (g.lineWidth = 3), g.beginPath(), g.arc(0, 0, 25, 0, TAU), g.stroke();
  g.font = "31px Anton", (g.textAlign = "center"), (g.textBaseline = "alphabetic"), (g.fillStyle = late ? "#d8402c" : INK), g.fillText(String(Math.ceil(left)), 0, 12);
  g.restore();
}
const tagAt = (e) => { const up = phase === "count" && !e.fly ? 132 : 130; return [clamp(SX(e.x) - e.tag.width / 2, 14, W - 14 - e.tag.width), max(6, SY(e.y, e.z) - up)]; };
function tags(g) {
  const l = ents.filter((e) => e.tag).sort((a, b) => b.y - a.y), done = [];
  for (const e of l) {
    const [x, y] = tagAt(e), w = e.tag.width;
    let up = 0;
    for (let i = 0, k = 0; i < done.length && k < 40; i++, k++) { const [a, b, c] = done[i]; if (x < a + c + 3 && a < x + w + 3 && abs(y - up - b) < 34) (up = y - b + 34.5), (i = -1); if (up > 110) break; }
    e.tagUp = lerp(e.tagUp || 0, up, 0.35), done.push([x, y - up, w]);
    g.drawImage(e.tag, Math.round(x), Math.round(max(4, y - e.tagUp)));
  }
}
function squeegee(g) {
  if (phase !== "count" || ct < 0.7 || ct > 2.9) return;
  const y = line_ + (ct < 0.95 ? (ct - 0.95) * 260 : ct > 2.56 ? (ct - 2.56) * 420 : 0), j = clamp(floor((line_ - TOP) / Q), 0, GH - 1);
  g.fillStyle = "rgba(72,58,128,.28)", g.fillRect(LEFT + 8, y + 2, HX * 2 + 6, 20);
  // What it pushes before it.
  if (line_ < FRONT) for (let i = 0; i < GW; i++) { const o = grid[j * GW + i], e = o >= 0 && ents.find((e) => e.slot === o); if (e) dot(g, e.tin.dark, LEFT + i * Q + 5, y + 6, 8, 9 + 3 * sin(i * 1.7 + time * 9)), dot(g, e.tin.base, LEFT + i * Q + 5, y + 3, 7.5, 8 + 3 * sin(i * 1.7 + time * 9)); }
  g.fillStyle = INK, g.fillRect(LEFT - 14, y - 7, HX * 2 + 28, 10), (g.fillStyle = "#5a4f68"), g.fillRect(LEFT - 14, y - 7, HX * 2 + 28, 3), (g.fillStyle = INK), g.fillRect(LEFT - 20, y - 25, HX * 2 + 40, 20), (g.fillStyle = "#fffaf0"), g.fillRect(LEFT - 17, y - 22, HX * 2 + 34, 14), (g.fillStyle = "#d8ccd0"), g.fillRect(LEFT - 17, y - 13, HX * 2 + 34, 5);
}
const moodOf = (e) => (phase === "count" ? (e === winner ? "happy" : winner ? "sad" : "") : e.stun > 0 ? "dizzy" : e.hop || e.z > 20 ? "jump" : "");
function draw() {
  const g = C, sx = Math.round(rnd(-shake, shake) * 0.6), sy = Math.round(rnd(-shake, shake) * 0.5);
  if (sx || sy) g.drawImage(floor_, 0, 0);
  g.save(), g.translate(sx, sy);
  g.drawImage(floor_, 0, 0), g.drawImage(shade, 0, 0), clockFace(g);
  if (phase === "count") squeegee(g);
  for (const b of tins) { const x = SX(b.x), y = SY(b.y), k = clamp(1 - b.z / 760, 0, 1); if (b.z > 0 && b.vz < 0 && b.t < 2) { g.strokeStyle = INK, (g.lineWidth = 4), (g.lineCap = "butt"), g.setLineDash([12, 9]), (g.lineDashOffset = time * 40), g.beginPath(), g.ellipse(x, y, 76 - 34 * k, (76 - 34 * k) * K, 0, 0, TAU), g.stroke(), g.setLineDash([]); } shadow(g, x, y, b.z * 0.5, 0.4 + 0.6 * k); }
  for (const e of ents) if (!(phase === "count" && ct > 0.75 && !e.fly)) shadow(g, SX(e.x), SY(e.y), e.z);
  for (const r of rings) { const t = r.t / 0.5, q = 1 - (1 - t) ** 3; g.globalAlpha = 1 - t, (g.strokeStyle = r.c.light), (g.lineWidth = 12 * (1 - t) + 1), g.beginPath(), g.ellipse(SX(r.x), SY(r.y), r.r * q, r.r * q * K, 0, 0, TAU), g.stroke(), (g.globalAlpha = 1); }
  const l = [...THINGS.map((t) => [t.y, 0, t]), ...ents.map((e) => [e.y + 0.1, 1, e]), ...tins.map((b) => [b.y, 2, b]), ...bits.map((b) => [b.y + 8, 3, b])].sort((a, b) => a[0] - b[0]), wide = min(58, 560 / ents.length - 10);
  let named = !winner;
  for (const [y, k, o] of l) {
    if (!named && y > 200) (named = true), inked > 0 && g.drawImage(letters, 0, 0, W * smooth(inked), 300, 0, lettersY, W * smooth(inked), 300);
    if (k === 0) thing(g, o);
    else if (k === 1) { if (phase === "count" && !(o.fly && o.fly.t < o.fly.long * 0.5)) plinth(g, o, wide); can(g, o, SX(o.x), SY(o.y, o.z), 1.26, moodOf(o), o === winner ? smooth((ct - 3.5) / 0.3) * smooth((4.5 - ct) / 0.3) : 0); }
    else if (k === 2) fullTin(g, SX(o.x), SY(o.y, o.z), 1.1, o.z > 0 ? sin(time * 5 + o.a) * 0.18 : 0, o.sq);
    else bit(g, o);
  }
  tags(g);
  g.restore();
}

// ---------------------------------------------------------------- sound: baked once, then played through a few standing voices
const AC = new AudioContext(), hz = (n) => 440 * 2 ** ((n - 69) / 12);
const master = AC.createGain(), room = AC.createGain();
master.gain.value = 0.56, master.connect(AC.destination), (room.gain.value = 0.2);
const thin = AC.createBiquadFilter();
(thin.type = "highpass"), (thin.frequency.value = 280), room.connect(thin);
for (const [t, k, p] of [[0.061, 0.5, -0.5], [0.089, 0.46, 0.5], [0.127, 0.4, 0]]) {
  const d = AC.createDelay(1), f = AC.createBiquadFilter(), g = AC.createGain(), s = AC.createStereoPanner();
  (d.delayTime.value = t), (f.type = "lowpass"), (f.frequency.value = 2600), (g.gain.value = k), (s.pan.value = p);
  thin.connect(d), d.connect(f), f.connect(g), g.connect(d), f.connect(s), s.connect(master);
}
const voices = (n) => Array.from({ length: n }, () => { const g = AC.createGain(), p = AC.createStereoPanner(); return g.connect(p), p.connect(master), p.connect(room), { g, p }; });
const effects = voices(18), band = voices(14);
let ei = 0, bi = 0;
const play = (b, v = 1, r = 1, x = 0) => { const o = effects[(ei = (ei + 1) % effects.length)], s = AC.createBufferSource(); (o.g.gain.value = v), (o.p.pan.value = clamp(x / 760, -0.65, 0.65)), (s.buffer = b), (s.playbackRate.value = r), s.connect(o.g), s.start(); return s; };
const note = (b, at, v, r, pan = 0) => { const o = band[(bi = (bi + 1) % band.length)], s = AC.createBufferSource(); o.g.gain.setValueAtTime(v, at), (o.p.pan.value = pan), (s.buffer = b), (s.playbackRate.value = r), s.connect(o.g), s.start(at); };
const hiss = Float32Array.from({ length: 65536 }, () => R() * 2 - 1);
let hi = 0;
const ns = () => hiss[(hi = (hi + 1) & 65535)];
/** One sound: how long, how loud at its loudest, and what it is at each moment. */
const bake = (sec, peak, make, rate = 32000) => {
  const n = floor(sec * rate), b = AC.createBuffer(1, n, rate), d = b.getChannelData(0), f = make(rate);
  let m = 1e-6;
  for (let i = 0; i < n; i++) { const v = (d[i] = f(i / rate, i)); if (v > m) m = v; else if (-v > m) m = -v; }
  const tail = floor(rate * 0.006);
  for (let i = 0; i < n; i++) d[i] *= (peak / m) * (n - i < tail ? (n - i) / tail : 1);
  return b;
};
const filter = (rate, q) => { const o = { l: 0, b: 0, h: 0, run(x, f) { const k = 2 * sin(min(1.1, (PI * f) / rate)); o.l += k * o.b, (o.h = x - o.l - q * o.b), (o.b += k * o.h); return o; } }; return o; };
/** A string, plucked. */
const pluck = (n, dull, keep) => (rate) => { const N = Math.round(rate / hz(n) - 0.5), l = new Float32Array(N + 1); let y = 0; for (let i = 0; i <= N; i++) l[i] = y += (ns() - y) * dull; let p = 0; return () => { const q = (p + 1) % (N + 1), v = l[p]; l[p] = (l[p] + l[q]) * 0.5 * keep; p = q; return v; }; };
const S = {
  splat: bake(0.7, 0.9, (r) => { const f = filter(r, 0.55), g = filter(r, 0.9), b = [0.05, 0.1, 0.16, 0.23, 0.3].map((t) => [t, rnd(240, 620), rnd(0.4, 0.9)]); let p = 0; return (t) => { p += TAU * (58 + 190 * exp(-t * 24)) / r; let v = sin(p) * exp(-t * 12) * 0.9 + f.run(ns(), 420 + 3000 * exp(-t * 16)).l * min(1, t * 300) * exp(-t * 9) * 1.3 + g.run(ns(), 1200).b * exp(-t * 20) * 0.6; for (const [at, h, a] of b) if (t > at && t < at + 0.06) v += sin((t - at) * TAU * h * (1 + (t - at) * 12)) * sin(((t - at) / 0.06) * PI) * a * 0.24; return v; }; }),
  tin: bake(0.7, 0.8, (r) => { const f = filter(r, 0.5); return (t) => (sin(t * TAU * 512) * exp(-t * 9) + sin(t * TAU * 1187) * exp(-t * 11) * 0.7 + sin(t * TAU * 1931) * exp(-t * 14) * 0.5 + sin(t * TAU * 3307) * exp(-t * 24) * 0.35 + f.run(ns(), 2600).b * exp(-t * 80) * 0.9) * min(1, t * 1200); }),
  clonk: bake(0.24, 0.7, (r) => { const f = filter(r, 0.7); let p = 0; return (t) => { p += TAU * (180 + 160 * exp(-t * 60)) / r; return sin(p) * exp(-t * 26) + sin(t * TAU * 1020) * exp(-t * 34) * 0.35 + f.run(ns(), 1700).b * exp(-t * 110); }; }),
  jump: bake(0.32, 0.5, (r) => { const f = filter(r, 0.45); let p = 0; return (t) => { const h = 210 + 620 * (t / 0.32) ** 1.4; p += TAU * h / r; const e = min(1, t * 90) * smooth((0.32 - t) / 0.2); return (sin(p) * 0.7 + 0.22 * sin(p * 2)) * e + f.run(ns(), 900 + 3400 * t).b * e * 0.35; }; }),
  whoosh: bake(1.1, 0.5, (r) => { const f = filter(r, 0.4); let p = 0; return (t) => { const h = 1500 - 1050 * (t / 1.1); p += TAU * h / r; return (sin(p) * 0.35 + f.run(ns(), h * 1.4).b * 0.4) * smooth(t / 0.15) * smooth((1.1 - t) / 0.3); }; }),
  whistle: bake(0.9, 0.5, (r) => { let p = 0; const f = filter(r, 0.3); return (t) => { const on = t < 0.16 || t > 0.24; p += TAU * (2350 + 130 * sin(t * TAU * 34)) / r; return (sin(p) + 0.3 * sin(p * 1.503) + f.run(ns(), 2400).b * 0.3) * (on ? 1 : 0) * (0.72 + 0.28 * sin(t * TAU * 34)) * min(1, min(t < 0.2 ? t : t - 0.24, 0.05) * 60) * smooth((0.9 - t) / 0.12); }; }),
  squeak: bake(0.16, 0.4, (r) => { const f = filter(r, 0.2); let p = 0; return (t) => { p += TAU * (620 + 900 * t / 0.16) / r; return f.run(sin(p) + 0.3 * ns(), 1500).b * sin((t / 0.16) * PI); }; }),
  roll: bake(4, 0.5, (r) => { const f = filter(r, 0.8), g = filter(r, 0.4); return (t) => { const j = min(1, min(t, 4 - t) * 8), k = (t * 16) % 1; return (f.run(ns(), 420).l + g.run(ns(), 1700).b * 0.16 + f.b * exp(-k * 14) * 0.5) * j; }; }, 12000),
  bass: bake(0.9, 0.9, (r) => { const f = pluck(36, 0.3, 0.986)(r); let p = 0; return (t) => { p += TAU * hz(36) / r; return f() * 0.7 + (sin(p) + 0.3 * sin(2 * p)) * exp(-t * 5) * 0.6 * min(1, t * 200); }; }, 16000),
  gtr: bake(0.5, 0.8, (r) => { const f = pluck(57, 0.8, 0.972)(r); return (t) => f() * exp(-t * 5); }, 24000),
  vibes: bake(1.8, 0.7, () => { const w = hz(72) * TAU; return (t) => (sin(t * w) * exp(-t * 2.6) * (0.86 + 0.14 * sin(t * TAU * 5.5)) + sin(t * w * 4) * exp(-t * 9) * 0.2 + sin(t * w * 10) * exp(-t * 40) * 0.08) * min(1, t * 500); }, 24000),
  rim: bake(0.09, 0.6, (r) => { const f = filter(r, 0.3); return (t) => (sin(t * TAU * 1720) * exp(-t * 80) + f.run(ns(), 2500).b * exp(-t * 90)) * min(1, t * 2000); }),
  shake: bake(0.09, 0.4, (r) => { const f = filter(r, 0.5); return (t) => f.run(ns(), 6400).h * min(1, t * 200) * exp(-t * 55); }),
  kick: bake(0.25, 0.8, (r) => { let p = 0; return (t) => { p += TAU * (48 + 90 * exp(-t * 40)) / r; return sin(p) * exp(-t * 14) * min(1, t * 500); }; }, 16000),
};
const rolling = AC.createGain();
{ const s = AC.createBufferSource(); (s.buffer = S.roll), (s.loop = true), (rolling.gain.value = 0), s.connect(rolling), rolling.connect(master), s.start(); }
let greeted = 0.5;
const sfx = {
  hello: () => AC.currentTime < greeted ? 0 : ((greeted = AC.currentTime + 0.4), [74, 78, 81].forEach((n, i) => note(S.vibes, AC.currentTime + i * 0.07, 0.24, 2 ** ((n - 72) / 12)))),
  land: (x) => (play(S.clonk, 0.24, rnd(0.8, 0.95), x), play(S.squeak, 0.1, rnd(0.8, 1.2), x)),
  clonk: (x, v) => (play(S.clonk, 0.12 + 0.3 * v, rnd(0.85, 1.2), x), v > 0.5 && play(S.tin, 0.1 * v, rnd(1.1, 1.4), x)),
  jump: (x) => (play(S.jump, 0.2, rnd(0.92, 1.1), x), play(S.squeak, 0.12, 1.2, x)),
  splat: (x, v) => play(S.splat, 0.4 * min(1.25, v), rnd(0.95, 1.12) / (0.7 + v * 0.3), x),
  fall: (x) => play(S.whoosh, 0.13, 1, x),
  clang: (x) => play(S.tin, 0.24, rnd(0.9, 1.05), x),
  tick: (n) => (play(S.rim, 0.4, n < 4 ? 1.2 : 0.9), n < 4 && play(S.vibes, 0.2, 2 ** ((5 - n) / 12))),
  whistle: () => play(S.whistle, 0.26, 1),
  count: (t) => play(S.vibes, 0.13, 2 ** ((-5 + floor(t * 26)) / 12)),
  win: () => { play(S.splat, 0.42, 0.7), play(S.tin, 0.2, 0.8); const t = AC.currentTime + 0.12; [[0, 38], [0, 62], [0, 66], [0, 69], [0.16, 74], [0.32, 78], [0.48, 81], [0.64, 86], [0.64, 45], [0.96, 83], [1.12, 86], [1.28, 90], [1.28, 38], [1.28, 74], [1.28, 78]].forEach(([d, n]) => (n < 50 ? note(S.bass, t + d, 0.42, 2 ** ((n - 36) / 12)) : note(S.vibes, t + d, 0.22, 2 ** ((n - 72) / 12), (n - 76) / 26))); },
};
/** Sunday afternoon music: a round bass, a dry guitar on the off-beat, vibes that come and go. Two chords to a bar, eight bars. */
const CHORDS = [[38, 62, 66, 69, 73], [47, 62, 66, 69, 74], [40, 62, 67, 71, 74], [45, 61, 67, 69, 76], [42, 64, 66, 69, 73], [47, 63, 66, 69, 75], [40, 62, 67, 71, 74], [45, 61, 64, 67, 73]];
const TUNES = [[78, 0, 0, 76, 0, 73, 0, 74], [0, 0, 69, 0, 0, 0, 0, 0], [79, 0, 0, 78, 0, 74, 0, 76], [0, 0, 0, 73, 0, 69, 0, 0], [81, 0, 0, 78, 0, 76, 0, 73], [75, 0, 0, 0, 78, 0, 0, 0], [79, 0, 78, 0, 76, 0, 74, 0], [73, 0, 0, 0, 0, 0, 76, 0]];
let beat = 0, nextAt = 0.1;
function music() {
  rolling.gain.value = lerp(rolling.gain.value, phase === "play" ? min(0.11, ents.reduce((s, e) => s + (e.z ? 0 : hypot(e.vx, e.vy)), 0) / ents.length / 2600) : 0, 0.05);
  while (nextAt < AC.currentTime + 0.1) {
    const b = beat % 8, bar = floor(beat / 8) % 8, c = CHORDS[bar], t = nextAt, h = rnd(0.88, 1.1), round = floor(beat / 64) % 4, late = clamp((clock - 45) / 10, 0, 1);
    if (phase === "play") {
      if (b === 0 || b === 3 || b === 4 || b === 7) note(S.bass, t, (b === 7 ? 0.2 : 0.32) * h, 2 ** ((c[0] + (b === 3 ? 7 : b === 4 ? 0 : b === 7 ? 12 : 0) - 36) / 12), -0.08);
      if (b === 0 || b === 4 || (late && b === 6)) note(S.kick, t, 0.26 * h, 1);
      if (b === 2 || b === 5) for (let i = 1; i < 5; i++) note(S.gtr, t + i * 0.005, 0.1 * h, 2 ** ((c[i] - 57) / 12), -0.4);
      if (b === 2 || b === 6) note(S.rim, t, 0.12 * h, 1, 0.25);
      note(S.shake, t, (b % 2 ? 0.05 : 0.085) * h * (1 + late), 1, 0.3);
      if (round !== 1 && TUNES[bar][b] && (round !== 3 || bar > 3)) note(S.vibes, t, 0.105 * h, 2 ** ((TUNES[bar][b] - 72) / 12), 0.35);
    }
    beat++, (nextAt += (30 / (106 + 16 * late)) * (b & 1 ? 0.88 : 1.12));
  }
}

// ---------------------------------------------------------------- go
newRound(true);
let was = 0, odd = false;
const frame = (t) => { requestAnimationFrame(frame); update(clamp((t - was) / 1000, 0, 0.05)), (was = t), music(); if ((odd = !odd)) draw(); };
requestAnimationFrame(frame);
