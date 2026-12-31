/* @name Last Bird
   @hint Flap, and keep your feathers
   @players 8
   @controls pad
   @a Flap */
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
const line = (g, c, w, ...p) => { g.strokeStyle = c, (g.lineWidth = w), g.beginPath(), g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
const dot = (g, c, x, y, rx, ry = rx, a = 0) => { g.fillStyle = c, g.beginPath(), g.ellipse(x, y, max(0.1, rx), max(0.1, ry), a, 0, TAU), g.fill(); };
const INK = "#1b2430", CREAM = "#fff3dc";
/** Feathers in somebody's colour: whatever they picked, kept out of the very dark and the very pale. */
const dye = (c) => {
  if (!/^#[0-9a-f]{6}$/i.test(c)) c = "#9a9488";
  const [h, s, l0] = hsl(c), l = clamp(l0, 0.23, 0.8), base = ofHsl(h, s, l);
  return { base, dark: mix(ofHsl(h, min(1, s * 1.05), l * 0.68), "#2a1c3a", 0.14), deep: mix(ofHsl(h, s, l * 0.46), "#1a1430", 0.2), light: mix(ofHsl(h, s, min(0.92, l + 0.14)), "#fff0d4", 0.3), belly: mix(base, "#fff0d4", 0.62) };
};
const PLAIN = ["#9b7a5c", "#8a8f93", "#b59b78", "#6f7f78", "#a38a86", "#7d7468", "#93a08c", "#c0ab94"].map(dye);

// ---------------------------------------------------------------- the light: sunset, dusk, the blue hour, night
const PAL = [
  { sky: ["#dd6a4c", "#ea8354", "#f29d60", "#f7b873", "#fbd491"], far: "#eda56c", mid: "#d67a55", near: "#a94c45", front: "#0e2f38", play: ["#1f5059", "#2c6666", "#17434e", "#3a7470"], trim: "#f4d9a6", edge: 0.3, win: "#123740", lit: 0.1, cloud: "#ffd9a8", cloud2: "#f6b07c", wash: "#ff9a5a", k: 0.08, shade: "rgba(94,26,24,.34)" },
  { sky: ["#6b3c55", "#a14f5c", "#d06f5c", "#ea9868", "#f6bf80"], far: "#cc8069", mid: "#9e575b", near: "#663a4b", front: "#0b2430", play: ["#1b4350", "#24535b", "#143744", "#2f6063"], trim: "#dcc7a4", edge: 0.24, win: "#0e2d39", lit: 0.42, cloud: "#f2b08a", cloud2: "#b46d76", wash: "#5a3f5e", k: 0.2, shade: "rgba(24,20,44,.40)" },
  { sky: ["#232748", "#3b3258", "#664263", "#985a64", "#c98365"], far: "#8c5a66", mid: "#5d4259", near: "#3a3049", front: "#081c29", play: ["#143847", "#1b4651", "#0f2c3a", "#24505a"], trim: "#b9a99a", edge: 0.22, win: "#0a2430", lit: 0.62, cloud: "#a8707a", cloud2: "#614a68", wash: "#2e2a4c", k: 0.3, shade: "rgba(10,10,32,.44)" },
  { sky: ["#0e2036", "#142d48", "#1d3f5a", "#2b546c", "#426c7c"], far: "#2d5265", mid: "#203f54", near: "#173044", front: "#061621", play: ["#0f2b39", "#143544", "#0b2230", "#1a3f4c"], trim: "#7fa3a2", edge: 0.2, win: "#081c28", lit: 0.74, cloud: "#3b6875", cloud2: "#28505f", wash: "#0f2a3c", k: 0.42, shade: "rgba(2,8,18,.46)" },
];
for (const p of PAL) p.tone = (c) => mix(c, p.wash, p.k);
const LAMPS = ["#ffd576", "#ffbf5c", "#ffe9ae", "#f9a94a"];

// ---------------------------------------------------------------- paper
let sd = 1;
const rr = () => { sd = (sd + 0x6d2b79f5) | 0; let t = Math.imul(sd ^ (sd >>> 15), 1 | sd); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rs = (a, b) => a + rr() * (b - a);
const [grain, grainG] = sheet(256, 256);
{
  const d = grainG.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) { const v = R(), w = v > 0.5; d.data[i] = d.data[i + 1] = d.data[i + 2] = w ? 255 : 20, d.data[i + 3] = abs(v - 0.5) * 48; }
  grainG.putImageData(d, 0, 0);
  for (let i = 0; i < 90; i++) { const x = rnd(0, 256), y = rnd(0, 256), a = rnd(0, TAU), l = rnd(5, 16); line(grainG, i & 1 ? "rgba(255,255,255,.16)" : "rgba(30,20,20,.10)", 0.9, x, y, x + cos(a) * l, y + sin(a) * l); }
}
/** A thing of paper: cut four times, for the four lights, and one sheet with the light of the moment. */
const things = [];
function thing(w, h, paint) {
  const seed = floor(R() * 1e9), s = PAL.map((p) => { const [c, g] = sheet(w, h); (sd = seed), g.save(), paint(g, p), g.restore(), (g.globalCompositeOperation = "source-atop"), (g.fillStyle = g.createPattern(grain, "repeat")), g.fillRect(0, 0, w, h); return c; });
  const [live, g] = sheet(w, h), t = { w, h, s, live, g };
  return things.push(t), t;
}
let day = 0, turnOf = 0;
/** The light changes one sheet at a time. */
function tint(t) { const i = min(2, floor(day)), k = clamp(day - i, 0, 1); t.g.clearRect(0, 0, t.w, t.h), t.g.drawImage(t.s[i], 0, 0); if (k > 0) (t.g.globalAlpha = k), t.g.drawImage(t.s[i + 1], 0, 0), (t.g.globalAlpha = 1); }
/** Cut along these points by hand: a shadow under it, and light along its upper left edge. */
function cut(g, c, p, up = 6, light = 0.3, shade = "rgba(20,10,20,.35)", wob = 1.2) {
  const q = p.map((v) => v + (rr() - 0.5) * wob * 2), path = (d) => { g.beginPath(), g.moveTo(q[0] + d, q[1] + d); for (let i = 2; i < q.length; i += 2) g.lineTo(q[i] + d, q[i + 1] + d); g.closePath(); };
  g.save();
  if (up) (g.shadowColor = shade), (g.shadowBlur = up * 1.6), (g.shadowOffsetX = -up * 0.55), (g.shadowOffsetY = up * 0.8);
  g.fillStyle = mix(c, "#fff2d8", light), path(0), g.fill(), g.restore(), (g.fillStyle = c), path(1.7), g.fill();
}
const box = (g, c, x, y, w, h, up, light, shade, wob) => cut(g, c, [x, y, x + w, y, x + w, y + h, x, y + h], up, light, shade, wob);
const round = (n, x, y, rx, ry, a = 0, b = TAU) => { const p = []; for (let i = 0; i < n; i++) { const t = a + ((b - a) * i) / (b - a > 6 ? n : n - 1); p.push(x + cos(t) * rx, y + sin(t) * ry); } return p; };
/** Windows cut through a wall. */
function windows(g, p, c, x, y, w, h, cols, rows, fw, fh, lit = p.lit) {
  const gx = (w - cols * fw) / (cols + 1), gy = (h - rows * fh) / (rows + 1);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const u = x + gx + i * (fw + gx), v = y + gy + j * (fh + gy), r = rr(), k = floor(rr() * 4), blind = rr();
    g.fillStyle = mix(c, "#fff2d8", 0.22), g.fillRect(u, v, fw + 1.6, fh + 1.6), (g.fillStyle = r < lit ? LAMPS[k] : mix(c, p.win, 0.55)), g.fillRect(u, v, fw, fh);
    if (r < lit) { if (blind < 0.35 && fh > 9) (g.fillStyle = mix(LAMPS[k], "#b5562e", 0.4)), g.fillRect(u, v, fw, fh * rs(0.25, 0.6)); } else (g.fillStyle = "rgba(0,0,0,.22)"), g.fillRect(u, v, fw, min(3, fh * 0.2)), g.fillRect(u, v, 1.5, fh);
  }
}

// ---------------------------------------------------------------- the sky and what is far off
const sky = thing(W, H, (g, p) => {
  g.fillStyle = p.sky[0], g.fillRect(0, 0, W, H);
  for (let i = 1; i < 5; i++) { const y = 74 + i * 92, a = rs(0, 6), q = [-20, H + 20, -20, y]; for (let x = 0; x <= W + 40; x += 40) q.push(x, y + sin(x * 0.0042 + a) * 24 + sin(x * 0.011 + a * 2) * 8); q.push(W + 40, H + 20), cut(g, p.sky[i], q, 9, 0.24, i < 3 && p === PAL[0] ? "rgba(140,40,20,.28)" : p.shade.replace(/[\d.]+\)$/, ".26)"), 0.8); }
  if (p === PAL[3] || p === PAL[2]) for (let i = 0; i < (p === PAL[2] ? 14 : 46); i++) { const x = rs(0, W), y = rs(8, 330) * rs(0.4, 1), r = i % 6 ? rs(1.6, 3) : rs(5, 8); cut(g, "#fff1c9", [x, y - r, x + r * 0.26, y - r * 0.26, x + r, y, x + r * 0.26, y + r * 0.26, x, y + r, x - r * 0.26, y + r * 0.26, x - r, y, x - r * 0.26, y - r * 0.26], i % 6 ? 0 : 2, 0, "rgba(0,0,0,.4)", 0.2); }
});
const [sun, sunG] = sheet(440, 440);
for (const [r, c] of [[214, "rgba(255,236,186,.20)"], [172, "rgba(255,238,190,.26)"], [134, "rgba(255,240,196,.42)"]]) dot(sunG, c, 220, 220, r);
sunG.save(), (sunG.shadowColor = "rgba(150,60,20,.35)"), (sunG.shadowBlur = 14), (sunG.shadowOffsetY = 5), dot(sunG, "#fff6d6", 220, 220, 98), sunG.restore(), dot(sunG, "#fff0c0", 221.5, 221.5, 96.5);
const moonOf = (n, r) => {
  const [c, g] = sheet(n, n), m = n / 2;
  for (const [k, a] of [[1.62, 0.07], [1.36, 0.1], [1.16, 0.16]]) if (r * k < m) dot(g, `rgba(255,240,204,${a})`, m, m, r * k);
  g.save(), (g.shadowColor = "rgba(0,8,20,.5)"), (g.shadowBlur = 18), (g.shadowOffsetY = 8), dot(g, "#fffaf0", m, m, r), g.restore(), dot(g, "#fbe9c4", m + 2, m + 2, r - 1.5);
  g.save(), g.beginPath(), g.arc(m, m, r - 1, 0, TAU), g.clip(), dot(g, "#f0d8a8", m + r * 0.34, m + r * 0.36, r * 1.04), dot(g, "#fbe9c4", m - r * 0.1, m - r * 0.1, r * 1.02);
  for (const [x, y, q] of [[-0.42, -0.36, 0.2], [0.34, -0.5, 0.12], [0.5, 0.12, 0.22], [-0.2, 0.42, 0.15], [-0.62, 0.2, 0.1], [0.1, -0.1, 0.08], [0.16, 0.66, 0.11]]) dot(g, "#fff8e4", m + x * r + 2.4, m + y * r + 2.4, q * r), dot(g, "#e6ca98", m + x * r, m + y * r, q * r), dot(g, "#efd8aa", m + x * r + q * r * 0.16, m + y * r + q * r * 0.18, q * r * 0.84);
  return g.restore(), c;
};
const moon = moonOf(300, 74), bigMoon = moonOf(640, 262);
const clouds = [[330, 110], [240, 84], [420, 120]].map(([w, h], n) => thing(w, h, (g, p) => {
  for (const [c, dy, k] of [[p.cloud2, 0, 1], [p.cloud, 16, 0.86]]) {
    const q = [w * 0.5 - w * 0.44 * k, h - 14], m = 5 + n;
    for (let i = 0; i < m; i++) { const x0 = w * (0.06 + (0.88 * i) / m), x1 = w * (0.06 + (0.88 * (i + 1)) / m), t = sin(((i + 0.5) / m) * PI) * (h - 46) * rs(0.7, 1); q.push(...round(9, (x0 + x1) / 2, h - 16 - t * 0.72 + dy * 0.4, (x1 - x0) * 0.62 * k, 18 + t * 0.24, PI, TAU)); }
    q.push(w * 0.5 + w * 0.44 * k, h - 14), cut(g, c, q, 6, 0.4, p.shade.replace(/[\d.]+\)$/, ".22)"), 0.4);
  }
}));
/** A street of houses, one sheet deep, that joins up with itself. */
function street(w, h, key, tall, size, detail) {
  return thing(w, h, (g, p) => {
    const c0 = p[key], list = [];
    let x = 0;
    while (x < w - size * 0.7) { let b = min(size * rs(0.62, 1.4), w - x); if (w - x - b < size * 0.7) b = w - x; list.push([x, b, h - tall * rs(0.42, 1), floor(rr() * 7), rs(-0.07, 0.07), rr()]), (x += b); }
    list.sort((a, b) => a[2] - b[2]);
    for (const [x, b, y, kind, v, r] of list) for (const o of x < 30 ? [0, w] : x + b > w - 30 ? [0, -w] : [0]) {
      const keep = sd, c = mix(c0, v > 0 ? "#ffffff" : "#000000", abs(v)), X = x + o, up = detail ? 9 : 7, sh = p.shade.replace(/[\d.]+\)$/, detail > 1 ? ".34)" : ".22)"), q = [X - 3, h + 20, X - 3, y];
      const prop = (l) => cut(g, mix(c, "#000000", 0.08), l, 4, p.edge, sh, 0.8);
      if (detail && r < 0.4) { const u = X + b * 0.3, s = detail > 1 ? 1.25 : 0.9; for (const k of [-12, 0, 12]) line(g, c, 3 * s, u + k * s, y + 4, u + k * s * 0.8, y - 24 * s); prop([u - 17 * s, y - 20 * s, u - 17 * s, y - 50 * s, u, y - 64 * s, u + 17 * s, y - 50 * s, u + 17 * s, y - 20 * s]); }
      else if (r < 0.62) line(g, c, detail ? 3 : 2, X + b * 0.6, y + 4, X + b * 0.6, y - 46), detail && (line(g, c, 2, X + b * 0.6 - 13, y - 38, X + b * 0.6 + 13, y - 38), line(g, c, 2, X + b * 0.6 - 9, y - 28, X + b * 0.6 + 9, y - 28));
      else if (r < 0.8) prop([X + b * 0.62, y + 6, X + b * 0.62, y - 24, X + b * 0.62 + 16, y - 24, X + b * 0.62 + 16, y + 6]), detail && prop([X + b * 0.62 - 3, y - 20, X + b * 0.62 - 3, y - 27, X + b * 0.62 + 19, y - 27, X + b * 0.62 + 19, y - 20]);
      if (kind < 3) q.push(X + b + 3, y); else if (kind === 3) q.push(X + b * 0.2, y, X + b * 0.2, y - 16, X + b * 0.8, y - 16, X + b * 0.8, y, X + b + 3, y); else if (kind === 4) q.push(X + b * 0.5, y - b * 0.3, X + b + 3, y); else if (kind === 5) q.push(X + b * 0.24, y, ...round(9, X + b * 0.5, y, b * 0.26, b * 0.24, PI, TAU), X + b + 3, y); else q.push(X + b * 0.55, y, X + b * 0.55, y - 22, X + b + 3, y - 22);
      q.push(X + b + 3, h + 20), cut(g, c, q, up, p.edge, sh);
      if (detail) { const fw = detail > 1 ? 11 : 7, fh = detail > 1 ? 16 : 10, st = detail > 1 ? 24 : 16, cols = max(1, floor((b - 12) / st)), rows = floor((h - y - 12) / (st * 1.36)); windows(g, p, c, X + 4, y + 12, b - 8, rows * st * 1.36, cols, rows, fw, fh, p.lit * 0.72); if (detail > 1) (g.fillStyle = mix(c, "#fff2d8", p.edge * 0.6)), g.fillRect(X, y + 8, b, 2.4); }
      else if (p.lit > 0.2) for (let i = 0; i < 5; i++) { const u = X + 6 + floor(rr() * max(1, (b - 14) / 8)) * 8, v2 = y + 12 + floor(rr() * 8) * 11; if (rr() < p.lit) (g.fillStyle = LAMPS[i % 4]), g.fillRect(u, v2, 3, 4.5); }
      if (o) sd = keep;
    }
  });
}
const far = street(1600, 330, "far", 250, 74, 0), mid = street(1760, 390, "mid", 300, 104, 1), near = street(1920, 360, "near", 270, 150, 2);
const front = thing(1920, 96, (g, p) => {
  let x = 0;
  while (x < 1920) { const b = min(rs(130, 300), 1920 - x), y = rs(40, 62), c = p.front; cut(g, c, [x - 2, 120, x - 2, y, x + b * 0.4, y, x + b * 0.4, y - 7, x + b, y - 7, x + b + 2, 120], 9, 0.16, "rgba(0,0,0,.4)"); const n = floor(rr() * 3); if (n === 0) for (let i = 0; i < 6; i++) line(g, c, 2.4, x + 16 + i * 14, y + 4, x + 16 + i * 14, y - 20), i || line(g, c, 3, x + 12, y - 20, x + 92, y - 20); else if (n === 1 && b > 150) for (const k of [0, 26]) cut(g, c, [x + 60 + k, y + 5, x + 62 + k, y - 22, x + 76 + k, y - 22, x + 78 + k, y + 5], 3, 0.16); x += b; }
});

// ---------------------------------------------------------------- what is in the way
const UP = 170;
/** A house one flies over. `hits` are the parts that hurt, seen from the upper left corner of its sheet. */
function house(w, c, hits, roof) {
  const t = thing(w + 60, 700, (g, p) => {
    const C0 = p.play[c], x = 30, sh = p.shade;
    g.lineCap = "round", roof(g, p, x, UP, w, C0, true);
    cut(g, C0, [x, 720, x, UP, x + w, UP, x + w, 720], 12, p.edge + 0.1, sh, 1);
    // Cornice, string courses, windows, balconies with washing or plants.
    box(g, mix(C0, "#ffffff", 0.07), x - 9, UP - 5, w + 18, 15, 5, p.edge + 0.16, sh), (g.fillStyle = "rgba(0,0,0,.2)"), g.fillRect(x + 1, UP + 14, w - 2, 5);
    const cols = max(2, floor(w / 46)), rows = 7;
    windows(g, p, C0, x + 6, UP + 26, w - 12, rows * 56, cols, rows, 20, 32);
    for (let j = 1; j < rows; j++) { const y = UP + 26 + j * 56 + 4; g.fillStyle = mix(C0, "#fff2d8", p.edge * 0.5), g.fillRect(x, y - 3, w, 2); if (rr() < 0.6) { const u = x + 6 + floor(rr() * cols) * ((w - 12) / cols), b = (w - 12) / cols; box(g, p.tone(rr() < 0.5 ? "#c8553d" : "#e2a13f"), u + 3, y - 14, b - 6, 9, 3, 0.35, sh, 0.5); for (let i = 0; i < 6; i++) (g.fillStyle = mix(C0, "#000000", 0.35)), g.fillRect(u + 6 + i * ((b - 13) / 5), y - 6, 1.6, 5); } }
    roof(g, p, x, UP, w, C0, false);
  });
  return Object.assign(t, { hits: [[34, UP + 2, w - 8, 560], ...hits], top: min(UP + 2, ...hits.map((h) => h[1])) });
}
const legs = (g, c, x, y, w, h) => { for (const k of [0, 0.5, 1]) line(g, c, 4, x + w * k, y, x + w * (0.12 + k * 0.76), y - h); line(g, c, 2.5, x + 2, y - 6, x + w * 0.86, y - h), line(g, c, 2.5, x + w - 2, y - 6, x + w * 0.14, y - h); };
const plank = (g, p, c, x, y, w, h, n) => { for (let i = 1; i < n; i++) (g.fillStyle = "rgba(0,0,0,.16)"), g.fillRect(x + (w * i) / n, y, 1.6, h), (g.fillStyle = "rgba(255,240,210,.14)"), g.fillRect(x + (w * i) / n + 1.6, y, 1.2, h); };
const HOUSES = [
  // A water tank.
  house(196, 0, [[78, UP - 122, 92, 92]], (g, p, x, y, w, c, back) => {
    if (back) return;
    const u = x + 48, k = p.tone("#b4603c"), b = 92;
    legs(g, mix(c, "#000000", 0.25), u + 6, y - 2, b - 12, 36);
    cut(g, k, [u, y - 34, u + 2, y - 102, u + b - 2, y - 102, u + b, y - 34], 8, 0.34, p.shade), plank(g, p, k, u + 2, y - 100, b - 4, 64, 8);
    for (const v of [90, 66, 44]) (g.fillStyle = mix(k, "#000000", 0.4)), g.fillRect(u + 1, y - v, b - 2, 3);
    cut(g, p.tone("#8b3f34"), [u - 9, y - 99, u + b / 2, y - 134, u + b + 9, y - 99], 6, 0.36, p.shade);
    box(g, mix(c, "#ffffff", 0.05), x + 8, y - 26, 26, 28, 4, p.edge + 0.1, p.shade);
  }),
  // Chimneys and an aerial.
  house(138, 1, [[48, UP - 62, 74, 66]], (g, p, x, y, w, c, back) => {
    if (back) { const k = p.tone("#9c4a38"); box(g, k, x + 20, y - 58, 34, 66, 7, 0.34, p.shade), box(g, k, x + 58, y - 44, 30, 52, 7, 0.34, p.shade); for (const [u, v] of [[24, 58], [40, 58], [62, 44], [75, 44]]) cut(g, p.tone("#d98a4a"), [x + u, y - v + 2, x + u + 2, y - v - 13, x + u + 9, y - v - 13, x + u + 11, y - v + 2], 3, 0.4, p.shade, 0.4); for (let i = 0; i < 5; i++) (g.fillStyle = "rgba(0,0,0,.14)"), g.fillRect(x + 21, y - 50 + i * 10, 33, 1.6), g.fillRect(x + 59, y - 36 + i * 10, 29, 1.6); return; }
    line(g, mix(c, "#000000", 0.35), 3.4, x + 112, y, x + 112, y - 84);
    for (const [v, l] of [[80, 17], [68, 13], [56, 9]]) line(g, mix(c, "#000000", 0.35), 2.6, x + 112 - l, y - v, x + 112 + l, y - v);
  }),
  // An old picture house, in steps.
  house(230, 2, [[84, UP - 70, 122, 74], [114, UP - 118, 62, 52]], (g, p, x, y, w, c, back) => {
    if (!back) return;
    const k = mix(c, "#ffffff", 0.06), m = x + w / 2, l = p.tone("#e2a13f");
    line(g, l, 5, m, y - 116, m, y - 152), dot(g, l, m, y - 152, 6);
    cut(g, k, [m - 32, y, m - 32, y - 112, m - 16, y - 122, m + 16, y - 122, m + 32, y - 112, m + 32, y], 8, p.edge + 0.1, p.shade), box(g, k, m - 62, y - 68, 124, 72, 9, p.edge + 0.1, p.shade), box(g, k, m - 88, y - 28, 176, 32, 9, p.edge + 0.1, p.shade);
    for (let i = -3; i < 4; i++) box(g, l, m + i * 15 - 3, y - 60, 6, 50, 0, 0.4, p.shade, 0.3);
    windows(g, p, k, m - 24, y - 106, 48, 34, 3, 1, 9, 24, 1);
  }),
  // A gabled house with a cat on the ridge.
  house(168, 3, [[52, UP - 44, 124, 50], [80, UP - 84, 68, 44]], (g, p, x, y, w, c, back) => {
    if (!back) return;
    const k = p.tone("#8b3f34"), m = x + w / 2;
    box(g, p.tone("#9c4a38"), x + 116, y - 86, 24, 70, 6, 0.32, p.shade), box(g, p.tone("#d98a4a"), x + 112, y - 92, 32, 9, 3, 0.4, p.shade);
    cut(g, k, [x - 8, y + 6, m - 34, y - 92, m + 34, y - 92, x + w + 8, y + 6], 9, 0.3, p.shade);
    for (let j = 0; j < 6; j++) { const v = y - 82 + j * 15, h = 40 + j * 10; for (let i = 0; i * 14 < h * 2 - 8; i++) (g.strokeStyle = "rgba(0,0,0,.17)"), (g.lineWidth = 1.8), g.beginPath(), g.arc(m - h + 12 + i * 14 + (j & 1) * 5, v, 6, 0, PI), g.stroke(); }
    cut(g, mix(c, "#ffffff", 0.08), [m - 24, y + 2, m - 24, y - 34, m, y - 56, m + 24, y - 34, m + 24, y + 2], 6, p.edge + 0.16, p.shade), windows(g, p, c, m - 13, y - 36, 26, 32, 1, 1, 18, 26, 1);
    const q = "#141c26", u = m - 12, v = y - 92;
    dot(g, q, u, v - 8, 9, 9), dot(g, q, u + 9, v - 17, 6.5, 6), g.beginPath(), g.moveTo(u + 4, v - 20), g.lineTo(u + 5, v - 28), g.lineTo(u + 10, v - 22), g.lineTo(u + 15, v - 28), g.lineTo(u + 15, v - 18), g.fill(), (g.strokeStyle = q), (g.lineWidth = 4), g.beginPath(), g.moveTo(u - 6, v - 4), g.quadraticCurveTo(u - 20, v - 6, u - 18, v + 14), g.stroke(), dot(g, "#ffd576", u + 8, v - 18, 1.3), dot(g, "#ffd576", u + 12.5, v - 18, 1.3);
  }),
  // A board that says what the town thinks.
  house(210, 1, [[40, UP - 104, 180, 78]], (g, p, x, y, w, c, back) => {
    if (back) return;
    legs(g, mix(c, "#000000", 0.3), x + 24, y - 2, 60, 34), legs(g, mix(c, "#000000", 0.3), x + 126, y - 2, 60, 34);
    box(g, p.tone("#fff0d0"), x + 4, y - 108, w - 8, 82, 9, 0.5, p.shade), (g.strokeStyle = p.tone("#c8452f")), (g.lineWidth = 4), g.strokeRect(x + 13, y - 99, w - 26, 64);
    g.font = "46px Anton", (g.textAlign = "center"), (g.textBaseline = "alphabetic"), (g.fillStyle = "rgba(60,20,10,.25)"), g.fillText("NO BIRDS", x + w / 2 - 1, y - 46), (g.fillStyle = p.tone("#c8452f")), g.fillText("NO BIRDS", x + w / 2, y - 48);
  }),
];
/** The first thing one flies over: the name of the game, on a roof. */
const title = thing(760, 420, (g, p) => {
  const c = p.play[2], sh = p.shade, y = 190;
  g.lineCap = "round";
  for (let i = 0; i < 9; i++) line(g, mix(c, "#000000", 0.2), 4, 62 + i * 78, y + 6, 62 + i * 78, y - 44), i && line(g, mix(c, "#000000", 0.2), 2.6, 62 + i * 78, y, 62 + i * 78 - 78, y - 40);
  line(g, mix(c, "#000000", 0.2), 5, 48, y - 24, 712, y - 24);
  cut(g, c, [24, 440, 24, y, 736, y, 736, 440], 12, p.edge + 0.1, sh), box(g, mix(c, "#ffffff", 0.07), 14, y - 5, 732, 15, 5, p.edge + 0.16, sh);
  windows(g, p, c, 30, y + 28, 700, 168, 15, 3, 20, 32);
  g.font = "156px Anton", (g.textAlign = "left"), (g.textBaseline = "alphabetic");
  let x = 52;
  for (const [i, ch] of [..."LAST BIRD"].entries()) {
    const w = ch === " " ? 40 : g.measureText(ch).width + 13;
    if (ch !== " ") {
      g.save(), g.translate(x + w / 2, y - 34), g.rotate(rs(-0.045, 0.045)), g.translate(-w / 2 + 6, 0);
      g.save(), (g.shadowColor = sh), (g.shadowBlur = 12), (g.shadowOffsetX = -6), (g.shadowOffsetY = 9), (g.fillStyle = p.tone("#8b2f26")), g.fillText(ch, 0, 3), g.restore();
      g.fillText(ch, -3, 6), (g.fillStyle = p === PAL[3] ? "#fff6dc" : p.tone("#fffaf0")), g.fillText(ch, 0, 0), (g.fillStyle = p === PAL[3] ? "#ffdd8c" : p.tone("#ffe7b8")), g.fillText(ch, 1.8, 1.8), g.restore();
    }
    x += w;
  }
});
(title.hits = [[50, 24, 660, 170], [30, 192, 700, 400]]), (title.top = 24);
/** Somebody is moving house, by crane. The hook is at the top, in the middle. */
function load(w, h, hits, paint) { const t = thing(w, h + 74, (g, p) => { const m = w / 2, r = p.tone("#2a2f36"); g.lineCap = "round"; line(g, r, 3.4, m, 22, 26, 84), line(g, r, 3.4, m, 22, w - 26, 84), (g.strokeStyle = p.tone("#e2a13f")), (g.lineWidth = 6), g.beginPath(), g.arc(m, 16, 9, -1.2, 3.4), g.stroke(), paint(g, p, w, h); }); return Object.assign(t, { hits, low: max(...hits.map((q) => q[1] + q[3])) }); }
const LOADS = [
  // A piano.
  load(216, 150, [[14, 80, 186, 116]], (g, p, w) => {
    const k = p.tone("#26323d"), sh = p.shade, y = 72;
    for (const u of [26, 176]) box(g, k, u, y + 118, 15, 26, 5, 0.28, sh), dot(g, p.tone("#e2a13f"), u + 7, y + 146, 5);
    box(g, k, 14, y, w - 28, 122, 12, 0.36, sh), box(g, mix(k, "#ffffff", 0.08), 8, y - 3, w - 16, 13, 5, 0.4, sh), box(g, mix(k, "#000000", 0.3), 30, y + 20, w - 60, 32, 0, 0, sh);
    for (const u of [54, 144]) box(g, p.tone("#e2a13f"), u, y + 28, 20, 4, 0, 0.4, sh, 0.3), dot(g, "#ffd576", u + 10, y + 24, 4, 6);
    box(g, mix(k, "#ffffff", 0.05), 4, y + 62, w - 8, 14, 7, 0.36, sh), box(g, p.tone("#fff6e4"), 16, y + 76, w - 32, 15, 0, 0.5, sh, 0.3);
    for (let i = 1; i < 18; i++) (g.fillStyle = "rgba(30,30,40,.45)"), g.fillRect(16 + i * 10.2, y + 77, 1.3, 14), [0, 3].includes(i % 7) || ((g.fillStyle = k), g.fillRect(13 + i * 10.2, y + 76, 6.4, 9));
  }),
  // A sofa, not new.
  load(250, 112, [[16, 74, 218, 86]], (g, p, w) => {
    const k = p.tone("#e0a03a"), sh = p.shade, d = mix(k, "#7a2e1a", 0.28);
    for (const u of [30, 208]) box(g, p.tone("#5a3524"), u, 158, 11, 18, 3, 0.3, sh);
    cut(g, d, [26, 140, 30, 78, 48, 66, w - 48, 66, w - 30, 78, w - 26, 140], 10, 0.34, sh), cut(g, k, [36, 128, 38, 84, 52, 76, 122, 76, 123, 128], 5, 0.36, sh), cut(g, k, [127, 128, 128, 76, 198, 76, 212, 84, 214, 128], 5, 0.36, sh), box(g, k, 30, 118, w - 60, 26, 7, 0.4, sh), box(g, d, 30, 142, w - 60, 18, 5, 0.3, sh);
    for (const u of [10, w - 48]) cut(g, k, [u, 162, u - 2, 112, u + 8, 100, u + 30, 100, u + 40, 112, u + 38, 162], 8, 0.4, sh), dot(g, d, u + 19, 114, 9);
    cut(g, p.tone("#1f7a78"), [96, 118, 100, 88, 130, 94, 126, 122], 5, 0.36, sh), box(g, p.tone("#fff0d0"), 172, 122, 16, 14, 2, 0.4, sh);
  }),
  // A bath, with a duck.
  load(214, 124, [[14, 76, 186, 92]], (g, p, w) => {
    const k = p.tone("#fff3e2"), sh = p.shade, o = p.tone("#e2a13f");
    for (const u of [44, 152]) cut(g, o, [u, 156, u - 7, 184, u + 9, 188, u + 20, 156], 4, 0.4, sh);
    dot(g, p.tone("#ffc93c"), 146, 70, 17, 13), dot(g, p.tone("#ffc93c"), 158, 55, 10.5, 10), dot(g, p.tone("#e8703a"), 169, 57, 6, 3.4), dot(g, INK, 160, 53, 1.9);
    for (let i = 0; i < 7; i++) dot(g, p.tone(i & 1 ? "#ffffff" : "#d6ecec"), 40 + i * 14, 74 - (i % 3) * 5, 13, 12);
    cut(g, k, [16, 88, 26, 132, 46, 158, w - 46, 158, w - 26, 132, w - 16, 88], 12, 0.6, sh), (g.fillStyle = "rgba(120,60,40,.13)"), g.beginPath(), g.moveTo(24, 128), g.lineTo(46, 158), g.lineTo(w - 46, 158), g.lineTo(w - 24, 128), g.quadraticCurveTo(w / 2, 152, 24, 128), g.fill(), box(g, mix(k, "#ffffff", 0.4), 6, 78, w - 12, 13, 6, 0.7, sh);
    box(g, o, 26, 52, 8, 28, 3, 0.4, sh), box(g, o, 26, 50, 24, 8, 3, 0.4, sh);
  }),
];
const jib = thing(560, 64, (g, p) => { const c = p.tone("#d99a35"), d = mix(c, "#3a1c10", 0.3); g.lineCap = "round"; for (let i = 0; i < 14; i++) line(g, d, 5, 12 + i * 40, 8, 32 + i * 40, 40), line(g, d, 5, 32 + i * 40, 40, 52 + i * 40, 8); box(g, c, 0, 0, 552, 11, 5, 0.4, p.shade), box(g, c, 0, 36, 552, 11, 7, 0.4, p.shade), box(g, p.tone("#2a2f36"), 254, 40, 52, 17, 6, 0.3, p.shade); });
const blimp = thing(430, 210, (g, p) => {
  const c = p.tone("#d8492f"), k = p.tone("#fff0d0"), sh = p.shade;
  cut(g, mix(c, "#000000", 0.2), [336, 74, 398, 22, 424, 24, 402, 92, 424, 160, 398, 164, 336, 116], 9, 0.3, sh);
  box(g, p.tone("#2a3a44"), 142, 158, 104, 30, 8, 0.34, sh), windows(g, p, p.tone("#2a3a44"), 146, 162, 96, 18, 5, 1, 12, 11, 1);
  cut(g, c, round(40, 200, 94, 186, 78), 13, 0.42, sh, 0.5);
  g.save(), g.beginPath(), g.ellipse(201, 95, 184, 76, 0, 0, TAU), g.clip();
  for (const [y, h] of [[4, 26], [142, 30]]) (g.fillStyle = k), g.beginPath(), g.moveTo(0, y + 8), g.quadraticCurveTo(200, y - 8 + (y > 90 ? 24 : 0), 400, y + 8), g.lineTo(400, y + h + 6), g.quadraticCurveTo(200, y + h - 10 + (y > 90 ? 24 : 0), 0, y + h + 6), g.fill();
  g.fillStyle = "rgba(60,10,10,.16)", g.beginPath(), g.ellipse(200, 210, 230, 92, 0, PI, TAU), g.fill(), g.restore();
  g.font = "62px Anton", (g.textAlign = "center"), (g.textBaseline = "alphabetic"), (g.letterSpacing = "3px"), (g.fillStyle = mix(c, "#000000", 0.35)), g.fillText("LAST BIRD", 200, 121), (g.fillStyle = k), g.fillText("LAST BIRD", 201.5, 118), (g.letterSpacing = "0px");
  cut(g, mix(c, "#000000", 0.12), [318, 88, 388, 80, 412, 94, 388, 106, 318, 100], 5, 0.36, sh);
});

// ---------------------------------------------------------------- the birds
const FEATHER = [[0, 0], [10, -6], [24, -5], [31, 0], [24, 5], [10, 6]];
const leaf = (g, x, y, a, l, w) => { const c = cos(a), s = sin(a), q = (u, v) => [x + u * c - v * s, y + u * s + v * c]; g.moveTo(x, y), g.bezierCurveTo(...q(l * 0.25, -w), ...q(l * 0.8, -w), ...q(l, 0)), g.bezierCurveTo(...q(l * 0.8, w), ...q(l * 0.25, w), x, y), g.closePath(); };
const PINK = { base: "#f2a898", dark: "#d97f74", deep: "#a8524e", light: "#ffcdbc", belly: "#f9c4b2" };
const BR = 29;
/** Round, long in the beak, and never ready for what comes next. `plume`: 4 all feathers, 3 a tail short, 2 patches, 1 plucked but for the shorts, 0 out. */
function bird(g, e, x, y, s, o = {}) {
  const d = e.dye, bare = e.plume < 2, b = bare ? PINK : d, w = o.wing ?? e.wing, mad = o.mood || (e.state === "fall" || e.hurt > 0.72 ? "shut" : e.hurt > 0.2 ? "crossed" : ""), fx = Math.sign(o.face || 1);
  g.save(), g.translate(x, y), g.rotate(o.tilt ?? e.tilt), g.scale(s * (1 + e.sq) * fx, s * (1 - e.sq)), (g.lineJoin = "round"), (g.lineCap = "round");
  const tail = () => { const n = e.plume > 3 ? 3 : 1; g.beginPath(); for (let i = 0; i < n; i++) leaf(g, -BR + 5, 5, PI + (n > 1 ? (i - 1) * 0.36 : 0.1) - 0.08 + w * 0.06, 33 - abs(i - (n >> 1)) * 4, 7.5); };
  // One long feather on its head, that comes along a little later than the rest.
  const fl = o.flop ?? e.flop, cl = e.plume > 2 ? 1 : e.plume > 1 ? 0.8 : 0.62, tx = -46 * cl, ty = -BR - 12 * cl + fl * 24, mx = -13 * cl, my = -BR - 25 * cl + fl * 5;
  const stalk = () => { g.beginPath(), g.moveTo(3, -BR + 5), g.quadraticCurveTo(mx, my, tx, ty); };
  const plume = () => { const a = atan2(ty - my, tx - mx), n = hypot(tx - mx, ty - my); g.beginPath(), leaf(g, mx + (tx - mx) * 0.12, my * 0.72 + ty * 0.28, a + 0.1, n * 0.98, 7 * cl); };
  const body = () => { g.beginPath(), g.ellipse(0, 0, BR + 1.5, BR, 0, 0, TAU); };
  const near = o.wide ?? e.near, open_ = o.shout || mad === "shut" ? 1 : max(mad ? 0.55 : 0, near * 0.4);
  // Long and thin, a little bent at the end; it opens to complain.
  const beak = (k) => { g.beginPath(), k ? (g.moveTo(22, 4), g.quadraticCurveTo(40, 5 + open_ * 9, 58, 7 + open_ * 17), g.quadraticCurveTo(40, 12 + open_ * 14, 21, 10)) : (g.moveTo(22, -4), g.quadraticCurveTo(46, -5 - open_ * 8, 67, 8 - open_ * 15), g.quadraticCurveTo(42, 4 - open_ * 4, 22, 6)), g.closePath(); };
  const wing = (dx, a, k) => { g.beginPath(); const px = -5 + dx, py = 0; if (bare) { leaf(g, px, py, PI + a, 25, 9); return; } for (let i = 0; i < 3; i++) leaf(g, px, py, PI + a + (i - 1) * 0.36 * k, 43 - i * 6, 11); };
  const wa = -0.25 + w * 1.05;
  // Two round eyes that stand a little proud of the head, the nearer one larger. They widen when something is coming.
  const E = [[27, -15, 8.6 + near * 2.4], [11, -14, 10.6 + near * 3]], eyes = (k) => { for (const [u, v, r] of E) k ? dot(g, CREAM, u, v, r + 4.6) : dot(g, b.dark, u, v, r + 1.7); };
  // The whole of it once in cream, as if cut out of the same page, and its shadow.
  const all = () => { tail(), g.fill(), g.stroke(), g.save(), (g.lineWidth = 10), stalk(), g.stroke(), g.restore(), plume(), g.fill(), g.stroke(), body(), g.fill(), g.stroke(), eyes(1), beak(0), g.fill(), g.stroke(), beak(1), g.fill(), g.stroke(), wing(0, wa, 1), g.fill(), g.stroke(); };
  if (!o.flat) { g.save(), g.translate(-5 * fx, 8), (g.fillStyle = g.strokeStyle = "rgba(10,8,24,.24)"), (g.lineWidth = 5), body(), g.fill(), g.stroke(), tail(), g.fill(), wing(0, wa, 1), g.fill(), g.restore(); }
  g.fillStyle = g.strokeStyle = CREAM, (g.lineWidth = 7), all();
  tail(), (g.fillStyle = d.dark), g.fill(), stalk(), (g.strokeStyle = d.dark), (g.lineWidth = 3.6), g.stroke(), plume(), (g.fillStyle = d.base), g.fill(), line(g, d.dark, 1.6, mx + (tx - mx) * 0.3, my + (ty - my) * 0.42, mx + (tx - mx) * 0.86, my + (ty - my) * 0.9);
  // Feet, tucked in.
  if (!o.sit) for (const k of [0, 9]) line(g, "#e8862e", 3.4, -9 + k, BR - 3, -17 + k, BR + 5), line(g, "#e8862e", 2.6, -17 + k, BR + 5, -23 + k, BR + 3), line(g, "#e8862e", 2.6, -17 + k, BR + 5, -20 + k, BR + 9);
  else for (const k of [-9, 7]) for (const t of [-5, 0, 5]) line(g, "#e8862e", 4, k, BR - 3, k + t, BR + 7);
  body(), (g.fillStyle = b.base), g.fill();
  g.fillStyle = b.dark, g.beginPath(), g.arc(0, 0, BR, 0.35, PI * 0.98), g.quadraticCurveTo(-10, BR * 0.72, BR * 0.94, BR * 0.34), g.fill(), dot(g, b.belly, 9, 12, 15, 12.5, -0.3);
  g.strokeStyle = b.dark, (g.lineWidth = 2);
  if (!bare) for (const [u, v] of [[3, 10], [12, 9], [7, 17], [16, 16]]) g.beginPath(), g.arc(u, v, 3.2, 0.2, PI - 0.2), g.stroke();
  dot(g, b.light, -14, -15, 7, 4, -0.7);
  if (e.plume === 3) { g.fillStyle = PINK.base, g.beginPath(), g.ellipse(-17, -9, 7.5, 6, 0.5, 0, TAU), g.fill(); for (const [u, v] of [[-19, -8], [-15, -7]]) line(g, PINK.deep, 1.4, u, v, u + 2, v - 3); }
  if (e.plume === 2) { g.fillStyle = PINK.base, g.beginPath(), g.ellipse(-15, -10, 9, 7.5, 0.5, 0, TAU), g.fill(), g.beginPath(), g.ellipse(-1, 19, 8, 5.5, 0.1, 0, TAU), g.fill(); for (const [u, v] of [[-18, -11], [-13, -7], [-14, -13], [-3, 18], [2, 20]]) line(g, PINK.deep, 1.5, u, v, u + 2, v - 3); }
  if (bare) {
    for (const [u, v] of [[-16, -10], [-9, -16], [-20, -2], [-2, -22], [-10, -6]]) line(g, PINK.dark, 1.7, u, v, u + 1.6, v - 3);
    // Shorts, for decency.
    g.fillStyle = d.base, g.beginPath(), g.arc(0, 0, BR + 0.6, 0.3, PI - 0.3), g.quadraticCurveTo(0, 15, BR * 0.95, 9), g.fill(), (g.strokeStyle = d.dark), (g.lineWidth = 3), g.beginPath(), g.moveTo(-BR * 0.93, 9), g.quadraticCurveTo(0, 16, BR * 0.93, 9), g.stroke();
    for (const [u, v] of [[-14, 18], [-3, 21], [9, 20], [2, 27], [-9, 26]]) dot(g, CREAM, u, v, 2.3);
  }
  const lx = o.stare ? 0 : 0.42 + 0.1 * near, ly = o.stare ? 0.05 : clamp(e.vy / 620, -0.55, 0.6), shut = mad === "shut" || (e.blink > 0 && !mad);
  beak(1), (g.fillStyle = "#c9742f"), g.fill();
  if (open_ > 0.3) (g.fillStyle = "#8c2a2a"), g.beginPath(), g.moveTo(22, 2), g.lineTo(22 + 21 * open_, 4 + open_ * 3), g.lineTo(22, 8), g.fill();
  beak(0), (g.fillStyle = "#e7a24a"), g.fill(), line(g, "#f8cf8c", 1.8, 27, -1.2 - open_ * 2, 42, -0.6 - open_ * 4.6);
  // Its tip has been dipped in something.
  const tip = 8 - open_ * 15;
  g.fillStyle = "#3b3140", g.beginPath(), g.moveTo(50, -1.2 - open_ * 7.6), g.quadraticCurveTo(58.5, 1.6 - open_ * 11, 67, tip), g.quadraticCurveTo(57, 6.6 - open_ * 10.4, 47.6, 5.7 - open_ * 7.4), g.quadraticCurveTo(51.5, 2.6 - open_ * 7.6, 50, -1.2 - open_ * 7.6), g.fill(), eyes(0);
  E.forEach(([u, v, r], i) => {
    if (shut) { dot(g, b.light, u, v, r), mad ? [-1, 1].forEach((k) => line(g, INK, 2.8, u + (i ? 0.45 : -0.45) * r, v, u + (i ? -0.5 : 0.5) * r, v + k * r * 0.45)) : line(g, INK, 2.4, u - r * 0.6, v + 1, u + r * 0.6, v + 1); return; }
    dot(g, "#fffef9", u, v, r);
    // Small pupils: where it is going, or, after a knock, at each other.
    const px = mad === "crossed" ? (i ? 0.55 : -0.55) : lx, py = mad === "crossed" ? 0.2 : ly, q = 3.5 - near * 0.7;
    dot(g, INK, u + px * r, v + py * r, q, q * 1.08), dot(g, "#ffffff", u + px * r + 1.1, v + py * r - 1.3, 1.05);
  });
  // The wing nearest us.
  g.strokeStyle = CREAM, (g.lineWidth = 3.4), wing(0, wa, 1), g.stroke(), (g.fillStyle = bare ? PINK.dark : d.dark), g.fill();
  if (!bare) { g.beginPath(), leaf(g, -6, 0, PI + wa - 0.1, 28, 8), (g.fillStyle = d.base), g.fill(); } else { g.beginPath(), leaf(g, -20, -20 * sin(wa) * 0.5, PI + wa + 0.2, 20, 5), (g.fillStyle = d.base), g.fill(); }
  g.restore();
}

// ---------------------------------------------------------------- who is in it
const GRAV = 1150, FLAP = -408, FLOOR = 668;
let time = 0, clock = 0, freeze = 0, shake = 0, phase = "play", ents = [], obs = [], bits = [], eggs = [], travel = 0, nextGate = 0, lastMid = 330, nextBlimp = 0, speed = 250, winner = null, wt = 0, wipe = 0, told = false, order = 0, stop_ = 1, lineY = 0, lineV = 0;
const known = new Map(), [probe, probeG] = sheet(220, 40);
/** What to call somebody: their name, or their number if there is no letter of it that we can draw. */
function call(p) {
  if (!p.name) return "Player";
  if (!known.has(p.name)) {
    known.size > 200 && known.clear(), probeG.clearRect(0, 0, 220, 40), (probeG.font = "bold 22px Fredoka"), (probeG.fillStyle = "#fff"), probeG.fillText(p.name.replace(/\s+/g, ""), 2, 28);
    known.set(p.name, probeG.getImageData(0, 0, 220, 40).data.some((v) => v > 0));
  }
  return known.get(p.name) ? p.name : "Player " + (HS.players.indexOf(p) + 1);
}
const real = (p) => p.here && (p.name !== "" || p.bits > 0);
const make = (slot) => ({ slot, p: null, dye: PLAIN[slot], worn: "-", state: "fly", x: 0, y: 0, vx: 0, vy: 0, home: 0, tilt: 0, flop: 0, fv: 0, near: 0, sq: 0, sqv: 0, wing: 0, wv: 0, beat: 0, held: 0, idle: 0, mine: false, plume: 4, dip: -9, safe: 0, hurt: 0, blink: 0, sock: null, sleep: 0, taste: rnd(0.42, 0.68), out: 0, cool: 0, tag: null, tagged: "", spin: 0 });
function dress(e, p) { (e.p = p), (e.worn = p ? p.color : "-"), (e.dye = p ? dye(p.color) : PLAIN[e.slot]), tagOf(e); }
function tagOf(e) {
  e.tag = null, (e.tagged = e.p ? e.p.name : "");
  if (!e.tagged) return;
  C.font = "bold 21px Fredoka";
  let cut_ = call(e.p), t = [...cut_];
  while (t.length > 1 && C.measureText(cut_).width > 160) t.pop(), (cut_ = t.join("").trim() + "…");
  // A paper label with a corner of their colour.
  const w = Math.ceil(C.measureText(cut_).width) + 36, [c, g] = sheet(w + 8, 42);
  g.translate(4, 2);
  const shape = (d) => (g.beginPath(), g.moveTo(d, 2 + d), g.lineTo(w - 3 + d, d), g.lineTo(w + d, 28 + d), g.lineTo(16 + 9 + d, 29 + d), g.lineTo(18 + d, 36 + d), g.lineTo(13 + d, 29.5 + d), g.lineTo(1 + d, 30 + d), g.closePath(), g.fill());
  g.fillStyle = "rgba(20,8,20,.32)", g.translate(-2, 3), shape(0), g.translate(2, -3), (g.fillStyle = "#fff6e2"), shape(0), (g.fillStyle = e.dye.base), g.beginPath(), g.moveTo(0, 2), g.lineTo(13, 1.6), g.lineTo(14, 29.6), g.lineTo(1, 30), g.closePath(), g.fill();
  g.font = "bold 21px Fredoka", (g.textAlign = "left"), (g.textBaseline = "alphabetic"), (g.fillStyle = INK), g.fillText(cut_, 23, 22.5), (e.tag = c);
}
const alive = () => ents.filter((e) => e.state === "fly");
function roster() {
  for (const p of HS.players) {
    const mine = ents.find((e) => e.p === p);
    if (!real(p)) { if (mine) { dress(mine, null); if (mine.state === "balloon") mine.state = "gone"; } continue; }
    if (mine) { if (mine.worn !== p.color) dress(mine, p); else if (mine.tagged !== p.name) tagOf(mine); continue; }
    if (phase !== "play") continue;
    // A bird of the town gives up its place; failing that there is a balloon to watch from, and eggs.
    let e = alive().find((e) => !e.p);
    if (!e) { const i = [0, 1, 2, 3, 4, 5, 6, 7].find((i) => !ents.some((o) => o.slot === i && o.state !== "gone")); if (i === undefined) continue; ents = ents.filter((o) => o.slot !== i), ents.push((e = make(i))), clock < 20 ? hatch(e, ents.length - 1, 8) : ((e.plume = 1), (e.state = "balloon"), (e.x = W + 80), (e.y = 200)); }
    dress(e, p), (e.sqv = 5), (e.safe = max(e.safe, 1.5)), sfx.hello(e.x), puff(e, 8);
  }
}
function hatch(e, i, n) { (e.home = 250 + ((i * 3) % n) * (470 / n) + rnd(-10, 10)), (e.x = -60 - i * 26), (e.y = 190 + ((i * 5) % 8) * 38), (e.vx = 420), (e.vy = rnd(-300, 0)), (e.safe = 2.2); }
function newRound(first) {
  const people = HS.players.filter(real), n = max(5, people.length);
  ents = [], obs = [], bits = [], eggs = [], (clock = 0), (travel = 0), (day = 0), (speed = 250), (stop_ = 1), (order = 0), (winner = null), (told = false), (phase = "play"), (lastMid = 330), (nextBlimp = 5200);
  for (let i = 0; i < n; i++) { const e = make(i); ents.push(e), dress(e, people[i] || null), hatch(e, i, n); if (first) (e.x = e.home), (e.vx = 0), (e.vy = rnd(-250, 50)), (e.y = 150 + ((i * 2 + 1) % n) * 46 + rnd(-16, 16)), (e.wing = rnd(-0.8, 0.8)); }
  put(title, first ? 470 : 640, 478), (nextGate = first ? 760 : 940);
  for (const t of things) tint(t);
}
/** The way ahead: roofs from below, furniture from above, washing in between. Wider at first. */
const put = (t, x, top, more = {}) => (obs.push({ t, x, y: top - t.top, w: t.w, vy: 0, ...more }), obs[obs.length - 1]);
function gate() {
  const x = W + 60, late = clamp(clock / 55, 0, 1), gap = lerp(360, 225, late), m = (lastMid = clamp(lastMid + rnd(-1, 1) * lerp(110, 215, late), 185, 455)), kind = clock < 5 ? 0 : floor(R() * 10);
  if (kind < 3) { const t = pick(HOUSES); put(t, x, max(210, m + gap * 0.5)), (nextGate = t.w * 0.6 + rnd(250, 330)); }
  else if (kind < 7) { const t = pick(HOUSES), l = pick(LOADS); put(t, x, m + gap * 0.5), hang(l, x + t.w / 2 - l.w / 2 + rnd(-24, 24), m - gap * 0.5), (nextGate = 330 + rnd(130, 210) + speed * 0.28); }
  else if (kind < 9) { const l = pick(LOADS); hang(l, x, clamp(m + gap * 0.18 + 40, l.low + 20, 415)), (nextGate = rnd(330, 420) + speed * 0.25); }
  else {
    const a = HOUSES[1], b = HOUSES[4], top = 520, y = rnd(230, 330), n = 5;
    put(a, x, top), put(b, x + 470, top), obs.push({ line: true, x: x + 128, y, w: 480, foot: top, wash: Array.from({ length: n }, (_, i) => ({ u: 62 + i * 80, k: floor(R() * 4), c: pick(["#d8492f", "#e2a13f", "#1f7a78", "#fff0d0", "#3f6f9c"]), a: rnd(0, 6) })) }), (nextGate = 960);
  }
}
const hang = (l, x, low) => obs.push({ t: l, x, y: low - l.low, w: l.w, load: true, a: rnd(0, 6), dx: 0 });

// ---------------------------------------------------------------- feathers
const add = (b) => { if (bits.length > 130) bits.shift(); bits.push(b); };
function puff(e, n, c) { for (let i = 0; i < n; i++) { const a = rnd(0, TAU), v = rnd(60, 380); add({ k: 0, c: c || (i % 3 ? e.dye.base : e.dye.dark), x: e.x + cos(a) * 14, y: e.y + sin(a) * 14, vx: cos(a) * v - speed * 0.35, vy: sin(a) * v - 60, a: rnd(0, TAU), w: rnd(-7, 7), l: rnd(13, 25), t: 0, life: rnd(1.1, 2.2), ph: rnd(0, 6) }); } }
const star = (x, y, c) => add({ k: 1, c: c || CREAM, x, y, vx: -speed * 0.4, vy: 0, t: 0, life: 0.24, r: 46, a: rnd(0, 1) });
function ruffle(e, dir, up = -330) {
  if (e.safe > 0 || e.state !== "fly" || phase !== "play") return false;
  e.plume--, (e.hurt = 1), (e.safe = 1.9), (e.vx = dir * rnd(230, 330)), (e.vy = up), (e.sqv = -9), (e.spin = dir * 10), (freeze = 0.07), (shake = max(shake, 7)), puff(e, e.plume > 0 ? 20 : 30), star(e.x + 20, e.y), sfx.hit(e.x), sfx.squawk(e);
  if (e.plume <= 0) (e.state = "fall"), (e.out = ++order), (e.vy = -420), (e.sock = null), sfx.out(e.x);
  return true;
}

// ---------------------------------------------------------------- how they fly
/** The way through, for those who live here. */
function lane(x) {
  let a = 70, b = 600;
  const l = obs.filter((o) => !o.line && o.x < x + 100 + speed * 0.85 && o.x + o.w > x - 50).sort((p, q) => p.x + (p.load ? 60 : 0) - q.x - (q.load ? 60 : 0));
  for (const o of l) {
    let c = a, d = b;
    if (o.t === blimp) o.y + 95 > 300 ? (d = min(b, o.y - 20)) : (c = max(a, o.y + 215)); else if (o.load) c = max(a, o.y + o.t.low + 14); else d = min(b, o.y + o.t.top - 14);
    // What comes after can wait if it cannot be had together with this.
    if (d - c > 130 || (o.x < x + 60 && d - c > 60)) (a = c), (b = d);
  }
  return [a, b];
}
/** How close it is to flying into something, 0 to 1: its eyes show it. */
function alarm(e) {
  let a = 0;
  for (const o of obs) {
    if (o.line || o.x > e.x + 330 || o.x + o.w < e.x) continue;
    for (const [u, v, w, h] of o.t.hits || [[14, 17, 372, 156]]) { const dx = o.x + u + (o.dx || 0) - e.x, y = o.y + v, soon = e.y + e.vy * 0.22; if (dx + w > 0 && dx < 270 && max(e.y, soon) > y - 44 && min(e.y, soon) < y + h + 44) a = max(a, clamp((290 - dx) / 170, 0, 1)); }
  }
  return a;
}
function step(e, dt) {
  const h = e.p;
  e.near = lerp(e.near, e.state === "fly" && phase === "play" ? alarm(e) : 0, 1 - exp(-dt * 12)), (e.fv += (clamp(-e.vy / 420, -1, 1) * 1.1 - e.flop) * 90 * dt - e.fv * 7 * dt), (e.flop = clamp(e.flop + e.fv * dt, -1.3, 1.5));
  (e.safe -= dt), (e.hurt = max(0, e.hurt - dt * 1.3)), (e.blink -= dt), (e.cool -= dt), (e.beat = max(0, e.beat - dt));
  if (e.blink < -2.5 && R() < dt * 0.8) e.blink = 0.12;
  if (e.state === "fly") {
    let go = false;
    // Until the first flap of a round, or if the phone is put down, the bird flies itself, and not well.
    if (h) (e.idle = h.a || h.hit.a ? 0 : e.idle + dt), h.hit.a && (e.mine = true);
    if (h && e.mine && e.idle < 4.5) { go = h.hit.a; if (h.a) { if ((e.held += dt) > 0.34) (go = true), (e.held = 0.05); } else e.held = 0; }
    else {
      const [a, b] = lane(e.x), y = max(min(lerp(a + 40, b - 34, e.taste), b - 40), min(a + 104, b - 34)), folk = ents.some((o) => o.p), over = folk && !ents.some((o) => o.p && o.state === "fly");
      if ((e.sleep -= dt) < -0.4 && R() < dt * ((h ? 0.1 + clock * 0.009 : (over ? 0.2 : 0.07) + clock * 0.0052))) e.sleep = rnd(0.32, 0.62);
      go = e.sleep < 0 && e.beat < 0.12 && (e.y + e.vy * 0.07 > y + 12) && e.vy > -120;
    }
    if (go) (e.vy = FLAP * (e.sock ? 0.9 : 1)), (e.beat = 0.3), (e.wv = 26), (e.sqv = -3.4), sfx.flap(e.x, h ? 1 : 0.45), R() < 0.22 && puff(e, 1);
    (e.vy = min(600, e.vy + GRAV * (e.sock ? 1.12 : 1) * dt)), (e.vx += ((e.home - e.x) * 1.7 - e.vx * 1.9) * dt), (e.x += e.vx * dt), (e.y += e.vy * dt);
    if (e.y < 58) (e.y = 58), (e.vy = max(e.vy, 40));
    if (e.x < 40) (e.x = 40), (e.vx = max(60, e.vx)); else if (e.x > 1000) (e.x = 1000), (e.vx = min(0, e.vx));
    if (e.y > FLOOR) { (e.y = FLOOR), (time - e.dip < 6 && ((e.why = "floor"), ruffle(e, -0.3, -640))) || (e.vy = -640); (e.dip = time), (e.sqv = 7), sfx.boing(e.x, 0.7); if (e.state === "fall") e.vy = -620; }
    if (e.sock && (e.sock.t -= dt) < 0) add({ k: 3, wash: e.sock.k, c: e.sock.c, x: e.x, y: e.y - 20, vx: -260, vy: -160, a: 0, w: 5, t: 0, life: 2 }), (e.sock = null);
    e.tilt += (clamp(e.vy / 900, -0.42, 0.62) + e.spin * 0.09 - e.tilt) * (1 - exp(-dt * 11)), (e.spin *= exp(-dt * 3.4));
    phase === "play" && touch(e);
  } else if (e.state === "fall") {
    (e.vy += 1000 * dt), (e.x += e.vx * dt), (e.y += e.vy * dt), (e.tilt += (e.vx < 0 ? -7 : 7) * dt), (e.wv = R() < 0.3 ? 24 : e.wv);
    if (e.y > H + 90) (e.state = e.p ? "balloon" : "gone"), (e.x = W + 90), (e.y = 130 + ents.filter((o) => o.state === "balloon").length * 72), (e.vx = e.vy = 0), (e.tilt = 0), (e.cool = 1);
  } else if (e.state === "balloon") {
    // Out, but not gone: a balloon, and a box of eggs.
    const i = ents.filter((o) => o.state === "balloon").indexOf(e);
    e.x = lerp(e.x, W - 62 - (i % 2) * 112, 1 - exp(-dt * 2.4)), (e.vy = cos(time * 1.3 + e.slot * 1.9) * 50), (e.y = lerp(e.y, 150 + (i >> 1) * 136 + (i % 2) * 68, 1 - exp(-dt * 1.5)) + e.vy * dt), (e.tilt = sin(time * 1.6 + e.slot) * 0.1);
    if (h && h.hit.a && e.cool < 0 && phase === "play") (e.cool = 1.1), (e.wv = 20), (e.sqv = 4), eggs.push({ x: e.x - 30, y: e.y - 4, vx: -430 - speed * 0.3, vy: -150, a: 0, e, t: 0 }), sfx.throw(e.x);
  }
  (e.wv += (-e.wing * 260 - e.wv * 15) * dt), (e.wing = clamp(e.wing + e.wv * dt, -1.25, 1.25)), (e.sqv += (-e.sq * 240 - e.sqv * 14) * dt), (e.sq = clamp(e.sq + e.sqv * dt, -0.3, 0.3));
}
/** Into things. The corners are kinder than they look. */
function touch(e) {
  const r = 25;
  for (const o of obs) {
    if (o.line) { for (const q of o.wash) if (!q.gone && !e.sock && abs(o.x + q.u - e.x) < 34 && e.y > o.y - 6 && e.y < o.y + 84) (q.gone = true), (e.sock = { k: q.k, c: q.c, t: 2.6 }), (e.sqv = 5), (e.vx -= 120), sfx.cloth(e.x); continue; }
    if (o.x > e.x + 60 || o.x + o.w < e.x - 60) continue;
    if (o.t === blimp) {
      const dx = (e.x - o.x - 200) / 186, dy = (e.y - o.y - 95) / 78, d = hypot(dx, dy);
      if (d < 1.22 && d > 0) { const nx = dx / 186, ny = dy / 78, l = hypot(nx, ny); (e.vx = (nx / l) * 330 - 60), (e.vy = (ny / l) * 460), (e.y += (ny / l) * 6), (e.sqv = 8), (o.sq = 0.12), e.boing > time || sfx.boing(e.x, 1), (e.boing = time + 0.2); }
      continue;
    }
    for (const [u, v, w, h] of o.load ? [...o.t.hits, [o.w / 2 - 5, -900, 10, 960]] : o.t.hits) {
      const x = o.x + u + (o.dx || 0), y = o.y + v, cx = clamp(e.x, x, x + w), cy = clamp(e.y, y, y + h), dx = e.x - cx, dy = e.y - cy;
      if (dx * dx + dy * dy > r * r) continue;
      if (e.safe > 0) { e.safe < 0.3 && (e.safe = 0.3); break; }
      const below = e.y > y + h - 6, above = e.y < y + 12;
      (e.why = o.t === title ? "title" : (o.load ? "load" : "house") + (above ? "A" : below ? "B" : "F")), (o.sway = 1), ruffle(e, -1, above ? -430 : below ? 160 : rnd(-300, -160));
      if (!o.load && above) e.y = y - r;
      break;
    }
  }
}
function bump(a, b) {
  let nx = b.x - a.x, ny = b.y - a.y, d = hypot(nx, ny);
  if (d >= 68 || !d) return;
  (nx /= d), (ny /= d);
  const over = (68 - d) / 2, v = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  (a.x -= nx * over), (a.y -= ny * over), (b.x += nx * over), (b.y += ny * over);
  if (v <= 0) return;
  const j = max(v * 0.95, 60);
  (a.vx -= nx * j), (a.vy -= ny * j), (b.vx += nx * j), (b.vy += ny * j);
  if (v > 130) (a.sqv += 4), (b.sqv += 4), puff(a, 2), puff(b, 2), sfx.bump((a.x + b.x) / 2, min(1, v / 600)), v > 420 && star((a.x + b.x) / 2, (a.y + b.y) / 2);
}

// ---------------------------------------------------------------- the course of a round
function update(real_) {
  roster();
  if (freeze > 0) freeze -= real_;
  const slow = phase === "win" && wt < 0.7 ? 0.35 : 1, dt = real_ * (freeze > 0 ? 0.06 : slow);
  (time += dt), (shake = max(0, shake - real_ * 30));
  if (phase === "play") (clock += dt), (speed = 250 + min(330, clock * 4.2)), (day = smooth((clock - 4) / 18) + smooth((clock - 19) / 17) + smooth((clock - 34) / 16));
  else (wt += real_), (stop_ = max(0, 1 - max(0, wt - 0.5) / 0.9)), (day = min(3, day + real_ * 1.1));
  const go = speed * stop_ * dt;
  travel += go;
  for (const o of obs) {
    o.x -= go * (o.t === blimp ? 0.62 : 1);
    if (o.t === blimp) (o.y += cos(time * 0.9) * 14 * dt), (o.sq = (o.sq || 0) * exp(-dt * 5));
    if (o.load) (o.sway = (o.sway || 0.25) + (0.25 - (o.sway || 0.25)) * dt), (o.dx = sin(time * 1.7 + o.a) * 34 * (o.sway || 0.25));
    // At the end the town makes room.
    if (phase === "win" && wt > 0.5) (o.vy = (o.vy || 0) + 900 * dt), (o.y += (o.load || o.t === blimp ? -1 : 1) * o.vy * dt);
  }
  obs = obs.filter((o) => o.x + o.w > -60 && o.y > -700 && o.y < 1500);
  if (phase === "play") {
    if ((nextGate -= go) < 0) gate();
    if ((nextBlimp -= go) < 0) obs.push({ t: blimp, x: W + 40, y: rnd(70, 300), w: 430 }), (nextBlimp = rnd(9000, 13000)), (nextGate = max(nextGate, 420)), sfx.blimp();
  }
  for (const e of ents) if (!(phase === "win" && e === winner && wt > 0.7)) step(e, dt);
  const l = alive();
  if (phase === "play") {
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) bump(l[i], l[j]);
    for (const g of eggs) {
      (g.t += dt), (g.vy += 620 * dt), (g.x += g.vx * dt), (g.y += g.vy * dt), (g.a += dt * 9);
      for (const e of l) if (hypot(e.x - g.x, e.y - g.y) < 42) { (g.t = 9), (e.vx -= 200), (e.vy += 170), (e.sqv = 6), sfx.egg(e.x); for (let i = 0; i < 9; i++) add({ k: 2, c: i % 3 ? "#fffdf4" : "#ffc23c", x: g.x, y: g.y, vx: rnd(-220, 160), vy: rnd(-260, 80), t: 0, life: 0.8, r: rnd(3, 8) }); break; }
    }
    eggs = eggs.filter((g) => g.t < 4 && g.y < H + 20);
    if (l.length < 2 && ents.length > 1) (phase = "win"), (wt = 0), (eggs = []), (winner = l[0] || [...ents].sort((a, b) => b.out - a.out)[0]), sfx.last();
  } else ending(real_);
  for (const b of bits) {
    b.t += dt, (b.x += b.vx * dt), (b.y += b.vy * dt);
    if (b.k === 0) (b.vx *= exp(-dt * 1.8)), (b.vy += (90 + 30 * sin(b.t * 5 + b.ph) - b.vy) * min(1, dt * 3)), (b.x -= go * 0.5 - sin(b.t * 4 + b.ph) * 40 * dt), (b.a += b.w * dt), (b.w *= exp(-dt * 1.2)); else if (b.k !== 1) (b.vy += 900 * dt), (b.a += (b.w || 0) * dt);
  }
  bits = bits.filter((b) => b.t < b.life && b.x > -40 && b.y < H + 60);
}
const PERCH = 398;
function ending(dt) {
  const e = winner;
  // The one that is left settles on the wire, and grows with it.
  if (wt > 0.7) {
    const t = clamp((wt - 0.7) / 0.85, 0, 1), s = smooth(t);
    if (!e.from) (e.from = [e.x, clamp(e.y, 60, 600)]), (e.state = "fly"), (e.plume = max(1, e.plume)), (e.safe = 0), (e.sock = null);
    e.x = lerp(e.from[0], W / 2, s), (e.y = lerp(e.from[1], PERCH - 74, s) - sin(t * PI) * 90), (e.big = lerp(1.24, 2.5, s)), (e.tilt = (1 - s) * -0.2), (e.vy = 0), (e.near = lerp(e.near, 0.35, 0.05)), (e.hurt = 0), (e.fv += ((t < 1 ? 0.2 : 0.75) - e.flop) * 80 * dt - e.fv * 4 * dt), (e.flop += e.fv * dt);
    if (t < 1) (e.beat -= dt) < 0 && ((e.beat = 0.17), (e.wv = 26), sfx.flap(e.x, 1));
    (e.wv += (-e.wing * 260 - e.wv * 15) * dt), (e.wing = clamp(e.wing + e.wv * dt, -1.25, 1.25)), (e.sqv += (-e.sq * 200 - e.sqv * 9) * dt), (e.sq = clamp(e.sq + e.sqv * dt, -0.3, 0.3));
    if (t >= 1 && !told) (told = true), (e.sqv = 7), (e.fv = -9), (lineV = 340), (shake = 5), e.p && HS.win(e.p), sfx.win(e), (e.plume = 4), puff(e, 40), print(e);
  }
  (lineV += (-lineY * 170 - lineV * 5) * dt), (lineY += lineV * dt);
  if (told && R() < dt * 26) add({ k: 0, c: R() < 0.7 ? e.dye.base : e.dye.light, x: rnd(0, W), y: -20, vx: rnd(-60, 60), vy: rnd(60, 200), a: rnd(0, 6), w: rnd(-4, 4), l: rnd(16, 32), t: 0, life: 4, ph: rnd(0, 6) });
  if (wt > 4.9) { const was = wipe; wipe = (wt - 4.9) / 0.55; if (was < 1 && wipe >= 1) newRound(), (wipe = 1), (after = 1); if (!was) sfx.page(); }
}
let after = 0;
const paging = (dt) => { if (after > 0) (after -= dt / 0.6), (wipe = after > 0 ? 2 - after : 0); };

// ---------------------------------------------------------------- the picture
const SIZE = 1.24;
const [poster, posterG] = sheet(W, 260);
let glyphs = [];
/** The name in cut paper, every letter its own sheet, a little crooked. */
function print(e) {
  const g = posterG;
  g.clearRect(0, 0, W, 260), (g.textAlign = "left"), (g.textBaseline = "alphabetic"), (g.font = "200px Anton");
  const wide = (s) => [...s].reduce((a, c) => a + (c === " " ? 46 : g.measureText(c).width + 12), 0);
  let t = [...(e.p ? call(e.p) : "Some pigeon").toUpperCase()];
  const size = clamp((200 * 1120) / wide(t.join("")), 78, 212), k = size / 200;
  while (t.length > 1 && wide(t.join("")) * k > 1180) t.pop(), t[t.length - 1] !== "…" && (t[t.length - 1] = "…");
  g.font = size.toFixed(0) + "px Anton", (glyphs = []), (sd = 7);
  let x = (W - [...t].reduce((a, c) => a + (c === " " ? 46 * k : g.measureText(c).width + 12 * k), 0)) / 2;
  for (const c of t) {
    const w = c === " " ? 46 * k : g.measureText(c).width + 12 * k;
    if (c !== " ") {
      g.save(), g.translate(x + w / 2, 222), g.rotate(rs(-0.05, 0.05)), g.translate(-w / 2 + 6 * k, 0);
      g.save(), (g.shadowColor = "rgba(0,6,18,.6)"), (g.shadowBlur = 14), (g.shadowOffsetX = -5), (g.shadowOffsetY = 9), (g.fillStyle = e.dye.dark), g.fillText(c, 5 * k, 7 * k), g.restore();
      g.fillStyle = e.dye.base, g.fillText(c, 4 * k, 5 * k), (g.fillStyle = "#fffdf4"), g.fillText(c, 0, 0), (g.fillStyle = "#ffeecb"), g.fillText(c, 2, 2), g.restore(), glyphs.push([floor(x - 14 * k), Math.ceil(w + 24 * k)]);
    }
    x += w;
  }
}
/** Washing: 0 a shirt, 1 trousers, 2 a pair of socks, 3 a frock. */
function cloth(g, k, c, x, y, s, a) {
  const p = PAL[Math.round(day)], q = p.tone(c), d = mix(q, "#1a1430", 0.22), f = (v) => (v / 70) * s;
  const shape = (l, o) => { g.beginPath(), g.moveTo(x + l[0] + o + f(l[1]), y + l[1] + o); for (let i = 2; i < l.length; i += 2) g.lineTo(x + l[i] + o + f(l[i + 1]), y + l[i + 1] + o); g.closePath(), g.fill(); };
  const L = k === 0 ? [-16, 0, -31, 12, -24, 28, -17, 22, -17, 62, 17, 62, 17, 22, 24, 28, 31, 12, 16, 0, 6, 5, -6, 5] : k === 1 ? [-17, 0, 17, 0, 21, 70, 4, 70, 0, 26, -4, 70, -21, 70] : k === 2 ? [-20, 0, -7, 0, -6, 34, 6, 42, 3, 51, -12, 48, -19, 38] : [-10, 0, -13, 24, -28, 72, 28, 72, 13, 24, 10, 0];
  g.fillStyle = "rgba(10,8,24,.25)", shape(L, 5), (g.fillStyle = mix(q, "#fff2d8", 0.45)), shape(L, 0), (g.fillStyle = q), shape(L, 1.8);
  if (k === 2) (g.fillStyle = q), shape(L.map((v, i) => (i & 1 ? v : v + 25)), 1);
  g.strokeStyle = d, (g.lineWidth = 2.4);
  if (k === 0) line(g, d, 2, x + f(12), y + 10, x + f(58), y + 58); else if (k === 3) line(g, p.tone("#fff0d0"), 4, x - 13 + f(24), y + 25, x + 13 + f(24), y + 25); else if (k === 1) line(g, d, 3, x - 16, y + 4, x + 17, y + 4);
  for (const u of k === 2 ? [-13, 12] : [-11, 11]) (g.fillStyle = p.tone("#e9c79a")), g.fillRect(x + u - 2, y - 6, 4.5, 13);
}
function strip(g, t, k, y) { const o = Math.round((travel * k) % t.w); g.drawImage(t.live, -o, y); if (t.w - o < W) g.drawImage(t.live, t.w - o, y); }
function balloon(g, e) {
  const x = e.x, y = e.y - 78, c = e.dye;
  line(g, "rgba(255,243,220,.85)", 1.8, x, y + 26, x + 3, e.y - 22), dot(g, "rgba(10,8,24,.22)", x - 4, y + 6, 25, 29), dot(g, CREAM, x, y, 26.5, 30.5), dot(g, c.dark, x, y, 23.5, 27.5), dot(g, c.base, x - 2, y - 2.5, 20.5, 24), dot(g, c.light, x - 9, y - 12, 5, 8, 0.5), (g.fillStyle = c.dark), g.beginPath(), g.moveTo(x - 5, y + 34), g.lineTo(x, y + 26), g.lineTo(x + 5, y + 34), g.fill();
  bird(g, e, x + 2, e.y, 0.84);
}
function bit(g, b) {
  if (b.k === 0) { g.globalAlpha = min(1, (b.life - b.t) * 2.5), (g.fillStyle = b.c), g.beginPath(), leaf(g, b.x, b.y, b.a, b.l, b.l * 0.2), g.fill(), line(g, "rgba(255,246,226,.75)", 1.2, b.x, b.y, b.x + cos(b.a) * b.l * 0.8, b.y + sin(b.a) * b.l * 0.8), (g.globalAlpha = 1); }
  else if (b.k === 1) { const t = b.t / b.life, r = b.r * (0.4 + t); g.fillStyle = b.c, g.beginPath(); for (let i = 0; i < 16; i++) { const a = b.a + (i / 16) * TAU, q = i & 1 ? r * lerp(0.42, 0.9, t) : r; g.lineTo(b.x + cos(a) * q, b.y + sin(a) * q); } g.closePath(); for (let i = 16; i >= 0; i--) { const a = b.a + (i / 16) * TAU, q = r * 0.9 * t; g.lineTo(b.x + cos(a) * q, b.y + sin(a) * q); } g.fill(); }
  else if (b.k === 2) dot(g, b.c, b.x, b.y, b.r * (1 - b.t / b.life * 0.6));
  else cloth(g, b.wash, b.c, b.x, b.y, sin(b.t * 9) * 14, 0);
}
const tagAt = (e) => [clamp(e.x - 24, 8, W - 8 - e.tag.width), e.state !== "balloon" && e.y < 98 ? e.y + 46 : max(4, e.y - (e.state === "balloon" ? 152 : 92))];
function tags(g) {
  const l = ents.filter((e) => e.tag && (e.state === "fly" || e.state === "fall" || e.state === "balloon")).sort((a, b) => b.y - a.y), done = [];
  for (const e of l) {
    if (phase === "win" && e === winner && wt > 0.7) continue;
    const [x, y] = tagAt(e), w = e.tag.width;
    let up = 0;
    for (let i = 0, k = 0; i < done.length && k < 40; i++, k++) { const [a, b, c] = done[i]; if (x < a + c && a < x + w && abs(y - up - b) < 32) (up = y - b + 32.5), (i = -1); if (up > 120) break; }
    e.tagUp = lerp(e.tagUp || 0, up, 0.3), done.push([x, y - up, w]), g.drawImage(e.tag, Math.round(x), Math.round(max(2, y - e.tagUp)));
  }
}
function draw() {
  const g = C, sx = Math.round(rnd(-shake, shake) * 0.6), sy = Math.round(rnd(-shake, shake) * 0.5);
  tint(things[(turnOf = (turnOf + 1) % things.length)]);
  g.save(), g.drawImage(sky.live, 0, 0);
  const n = clamp(day, 0, 3), sunY = lerp(268, 640, smooth(n / 1.5));
  if (sunY < 630) g.drawImage(sun, 700, Math.round(sunY - 220));
  if (phase === "play" ? n > 1.7 : wt < 0.6) g.drawImage(moon, 820, Math.round(lerp(520, 40, smooth((n - 1.7) / 1.3))));
  clouds.forEach((c, i) => { for (const k of [0, 1]) { const w = 1700, x = ((((i * 560 + k * 850 - travel * (0.035 + i * 0.012) - time * 5) % w) + w) % w) - 420; g.drawImage(c.live, Math.round(x), 60 + ((i * 2 + k * 3) % 5) * 44); } });
  g.translate(sx, sy);
  if (phase === "win" && wt > 0.6) { const t = clamp((wt - 0.6) / 0.9, 0, 1); g.drawImage(bigMoon, 320, Math.round(lerp(720, -20, outBack(t)))); }
  strip(g, far, 0.07, 330), strip(g, mid, 0.17, 344), strip(g, near, 0.38, 420);
  // Wire, houses, furniture.
  for (const o of obs) if (o.line) { const c = PAL[Math.round(day)].tone("#3a2a24"); line(g, c, 6, o.x, o.y - 14, o.x, o.foot + 90), line(g, c, 6, o.x + o.w, o.y - 14, o.x + o.w, o.foot + 90); }
  for (const o of obs) if (o.load) { const x = o.x + o.dx + o.w / 2; line(g, INK, 3.4, o.x + o.w / 2, 20, x, o.y + 10); }
  for (const o of obs) if (o.t) { if (o.t === blimp) { const q = o.sq || 0; g.drawImage(blimp.live, o.x + 215 * q * -0.5, o.y + 105 * q, 430 * (1 + q * 0.5), 210 * (1 - q)); } else g.drawImage(o.t.live, Math.round(o.x + (o.dx || 0)), Math.round(o.y)); if (o.load) g.drawImage(jib.live, Math.round(o.x + o.w / 2 - 280), min(-14, Math.round(o.y))); }
  for (const o of obs) if (o.line) {
    const sag = (u) => 26 * (1 - ((u / o.w) * 2 - 1) ** 2);
    (g.strokeStyle = CREAM), (g.lineWidth = 2.2), g.beginPath(), g.moveTo(o.x, o.y - 6), g.quadraticCurveTo(o.x + o.w / 2, o.y + 46, o.x + o.w, o.y - 6), g.stroke();
    for (const q of o.wash) if (!q.gone) cloth(g, q.k, q.c, o.x + q.u, o.y - 4 + sag(q.u), sin(time * 3.4 + q.a) * 8 - 9, 0);
  }
  const close = phase === "win" && wt > 0.7;
  if (close) party(g);
  for (const e of ents) if (e.state === "balloon" && !close) balloon(g, e);
  for (const e of ents) if ((e.state === "fly" || e.state === "fall") && !(close && e !== winner && e.state !== "fall")) {
    if (e.safe > 0 && phase === "play" && e.plume < 4 && e.state === "fly" && floor(time * 14) & 1) g.globalAlpha = 0.45;
    bird(g, e, e.x, e.y, e.big || SIZE, close && e === winner ? { sit: wt > 1.5, stare: wt > 1.55, flat: true, shout: wt > 1.55 && wt < 2.1 } : {}), (g.globalAlpha = 1);
    if (e.sock) cloth(g, e.sock.k, e.sock.c, e.x + 6, e.y - 42, -16 - e.vy * 0.03, 0);
  }
  for (const q of eggs) dot(g, "rgba(10,8,24,.25)", q.x - 3, q.y + 5, 11, 9, q.a), dot(g, "#fff8ea", q.x, q.y, 12, 9.5, q.a), dot(g, "#ffffff", q.x - 3, q.y - 3, 3.6, 2.6, q.a);
  for (const b of bits) bit(g, b);
  if (!close) strip(g, front, 1.5, H - 74);
  if (!close) tags(g);
  if (close && told) glyphs.forEach(([x, w], i) => { const t = clamp((wt - 1.62 - i * 0.045) / 0.32, 0, 1); if (t > 0) g.drawImage(poster, max(0, x), 0, w, 260, max(0, x), Math.round(lerp(H + 20, 466, outBack(t))), w, 260); });
  g.restore();
  if (wipe) page();
}
/** The wire, with the winner in the middle and everybody else hung out to dry. */
function party(g) {
  const k = smooth((wt - 0.8) / 0.5), y = lerp(-80, PERCH, k), l = ents.filter((e) => e !== winner), dip = lineY * 0.12 + 14;
  g.strokeStyle = INK, (g.lineWidth = 5), g.beginPath(), g.moveTo(-20, y - 26), g.quadraticCurveTo(W / 2, y + dip * 2 + 26, W + 20, y - 26), g.stroke(), (g.strokeStyle = "rgba(255,243,220,.55)"), (g.lineWidth = 1.6), g.beginPath(), g.moveTo(-20, y - 28), g.quadraticCurveTo(W / 2, y + dip * 2 + 24, W + 20, y - 28), g.stroke();
  l.forEach((e, i) => {
    if (e.state === "fall" && e.y < H + 60) return;
    const side = i & 1 ? 1 : -1, n = i >> 1, x = W / 2 + side * (190 + n * 128), u = x / W, at = y - 26 + (dip * 2 + 52) * 2 * u * (1 - u), a = sin(time * 3 + i * 1.7) * 0.13, c = e.plume;
    // Upside down, by the feet.
    e.plume = min(1, e.plume), g.save(), g.translate(x, at), g.rotate(a), bird(g, e, 0, 44, 0.92, { tilt: PI, wing: -0.7 + 0.15 * sin(time * 5 + i), flat: true, face: side, flop: -0.7 + 0.2 * sin(time * 4 + i), wide: 0.5, stare: true }), (e.plume = c);
    for (const v of [-6, 7]) (g.fillStyle = "#e9c79a"), g.fillRect(v - 3, -9, 6.5, 22), (g.fillStyle = "#b98a55"), g.fillRect(v - 3, 1, 6.5, 2.4);
    g.restore(), e.tag && g.drawImage(e.tag, Math.round(x - e.tag.width / 2), Math.round(at - 50));
  });
}
/** Next page: a torn sheet goes across. */
function page() {
  const t = wipe, x0 = t < 1 ? W + 90 - smooth(t) * (W + 200) : -200, x1 = t < 1 ? W + 200 : W + 90 - smooth(t - 1) * (W + 220);
  for (const [c, d] of [["rgba(20,8,20,.28)", -16], ["#fff3dc", 0], ["#dd6a4c", 14]]) {
    C.fillStyle = c, C.beginPath(), C.moveTo(x1 - (t < 1 ? 0 : d), -10);
    for (let y = -10; y <= H + 20; y += 18) C.lineTo(x1 - (t < 1 ? 0 : d) + sin(y * 0.7) * 6 + sin(y * 0.093) * 12, y);
    for (let y = H + 20; y >= -20; y -= 18) C.lineTo(x0 + d + sin(y * 0.9 + 2) * 6 + sin(y * 0.071 + 1) * 13, y);
    C.closePath(), C.fill();
  }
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
  flap: bake(0.2, 0.7, (r) => { const f = filter(r, 0.7), g = filter(r, 0.5); return (t) => f.run(ns(), 260 + 900 * exp(-((t - 0.04) ** 2) * 900)).l * sin(min(1, t / 0.18) * PI) * 1.4 + g.run(ns(), 2600).b * exp(-((t - 0.05) ** 2) * 2400) * 0.25; }),
  hit: bake(0.4, 0.95, (r) => { const f = filter(r, 0.9), g = filter(r, 0.5); let p = 0; return (t) => { p += TAU * (62 + 150 * exp(-t * 30)) / r; return sin(p) * exp(-t * 13) + f.run(ns(), 1300 * exp(-t * 24) + 200).l * exp(-t * 20) * 1.4 + g.run(ns(), 3800).b * exp(-t * 60) * 0.7; }; }),
  soft: bake(0.2, 0.6, (r) => { const f = filter(r, 1); let p = 0; return (t) => { p += TAU * (110 + 90 * exp(-t * 40)) / r; return sin(p) * exp(-t * 28) + f.run(ns(), 900).l * exp(-t * 34) * 1.2; }; }),
  // Two reeds in a cross throat.
  squawk: bake(0.42, 0.5, (r) => { const f = filter(r, 0.22), g = filter(r, 0.24), h = filter(r, 0.3); let p = 0; return (t) => { const v = 430 + 240 * sin(min(1, t / 0.12) * PI * 0.5) - 330 * t + 26 * sin(t * 230); p = (p + v / r) % 1; const x = (p < 0.24 ? 1 : -0.32) * (0.8 + 0.2 * sin(t * 460)) + ns() * 0.12, e = min(1, t * 70) * smooth((0.42 - t) / 0.22); return (f.run(x, 1150 + 500 * sin(min(1, t / 0.3) * PI)).b + g.run(x, 2350).b * 0.8 + h.run(x, 3500).b * 0.3) * e; }; }),
  boing: bake(0.6, 0.6, (r) => { let p = 0; return (t) => { const v = 150 + 90 * exp(-t * 5) * sin(t * 62) + 60 * t; p += TAU * v / r; return (sin(p) + 0.4 * sin(p * 2) + 0.16 * sin(p * 3)) * exp(-t * 6) * min(1, t * 300); }; }),
  cloth: bake(0.24, 0.6, (r) => { const f = filter(r, 0.6); return (t) => f.run(ns(), 700 + 2400 * t / 0.24).b * (exp(-((t - 0.05) ** 2) * 900) + 0.7 * exp(-((t - 0.15) ** 2) * 1400)); }),
  egg: bake(0.3, 0.7, (r) => { const f = filter(r, 0.5); let p = 0; return (t) => { p += TAU * (260 * exp(-t * 22) + 70) / r; return sin(p) * exp(-t * 18) * 0.7 + f.run(ns(), 1000 + 2600 * exp(-t * 50)).b * exp(-t * 26) + f.h * exp(-t * 160) * 0.6; }; }),
  fall: bake(1, 0.4, (r) => { let p = 0; return (t) => { p += TAU * (980 - 720 * t) * (1 + 0.012 * sin(t * 44)) / r; return (sin(p) + 0.25 * sin(2 * p)) * smooth(t / 0.05) * smooth((1 - t) / 0.35); }; }, 16000),
  page: bake(0.8, 0.6, (r) => { const f = filter(r, 0.6), g = filter(r, 0.4); return (t) => (f.run(ns(), 900 + 2600 * sin(min(1, t / 0.8) * PI)).b + g.run(ns() * (R() < 0.12 ? 2.4 : 0.2), 4300).b * 0.7) * sin(min(1, t / 0.8) * PI); }),
  drone: bake(2.4, 0.4, (r) => { const f = filter(r, 0.8); let p = 0; return (t) => { p = (p + (58 + 3 * sin(t * 5)) / r) % 1; return f.run(p * 2 - 1, 320).l * sin(min(1, t / 2.4) * PI); }; }, 12000),
  wind: bake(5, 0.4, (r) => { const f = filter(r, 0.7); return (t) => f.run(ns(), 420 + 260 * sin((t / 5) * TAU) + 90 * sin((t / 5) * TAU * 3)).b * (0.7 + 0.3 * sin((t / 5) * TAU + 1)) * min(1, min(t, 5 - t) * 6); }, 12000),
  crickets: bake(3, 0.3, () => (t) => { const a = (t * 1.0) % 1, b = (t + 0.37) % 1, c = (x) => (x < 0.36 ? max(0, sin(x * TAU * 14)) ** 2 : 0); return sin(t * TAU * 4100) * c(a) + 0.6 * sin(t * TAU * 4630) * c(b); }, 16000),
  bass: bake(1, 0.9, (r) => { const f = pluck(33, 0.22, 0.99)(r); let p = 0; return (t) => { p += TAU * hz(33) / r; return f() * 0.75 + (sin(p) + 0.25 * sin(2 * p)) * exp(-t * 4.5) * 0.55 * min(1, t * 160); }; }, 16000),
  // A muted horn.
  horn: bake(0.7, 0.6, (r) => { const f = filter(r, 0.55), g = filter(r, 0.3); let p = 0; return (t) => { p = (p + hz(69) * (1 + 0.006 * sin(t * 34) * smooth(t / 0.3)) / r) % 1; const x = p * 2 - 1, e = min(1, t * 36) * exp(-t * 2.6) * smooth((0.7 - t) / 0.12); return (f.run(x, 900 + 1300 * min(1, t * 14)).l * 0.7 + g.run(x, 1500).b * 0.6) * e; }; }, 24000),
  piano: bake(1.2, 0.7, (r) => { const w = hz(60) * TAU, f = filter(r, 0.6); return (t) => { let v = 0; for (let i = 1; i < 7; i++) v += (sin(t * w * i * (1 + 0.0004 * i * i)) * exp(-t * (2.6 + i * 1.5))) / i; return (v + f.run(ns(), 1200).l * exp(-t * 110) * 0.6) * min(1, t * 700); }; }, 24000),
  brush: bake(0.26, 0.4, (r) => { const f = filter(r, 0.6); return (t) => f.run(ns(), 3800).b * min(1, t * 40) * exp(-t * 15); }),
  tick: bake(0.16, 0.4, (r) => { const f = filter(r, 0.3); return (t) => (f.run(ns(), 7200).h * 0.8 + sin(t * TAU * 5230) * 0.12) * min(1, t * 800) * exp(-t * 34); }),
};
const loop = (b, v) => { const s = AC.createBufferSource(), g = AC.createGain(); (s.buffer = b), (s.loop = true), (g.gain.value = v), s.connect(g), g.connect(master), s.start(); return g; };
loop(S.wind, 0.1);
const night = loop(S.crickets, 0);
let greeted = 0.5, flapped = 0, struck = 0;
const X = (x) => x - W / 2;
const sfx = {
  hello: (x) => AC.currentTime < greeted ? 0 : ((greeted = AC.currentTime + 0.4), play(S.squawk, 0.16, 1.5, X(x)), [72, 76, 79].forEach((n, i) => note(S.piano, AC.currentTime + i * 0.07, 0.24, 2 ** ((n - 60) / 12)))),
  flap: (x, v) => { if (AC.currentTime - flapped < 0.02) return; (flapped = AC.currentTime), play(S.flap, 0.2 * v, rnd(0.9, 1.25), X(x)); },
  hit: (x) => { if (AC.currentTime - struck > 0.06) play(S.hit, 0.44, rnd(0.92, 1.1), X(x)); },
  squawk: (e) => { if (AC.currentTime - struck < 0.06) return; (struck = AC.currentTime), play(S.squawk, 0.3, 0.82 + (e.slot % 5) * 0.12 + rnd(-0.05, 0.05), X(e.x)); },
  bump: (x, v) => (play(S.soft, 0.16 + 0.26 * v, rnd(0.9, 1.2), X(x)), v > 0.5 && R() < 0.5 && play(S.squawk, 0.13, rnd(1.2, 1.7), X(x))),
  boing: (x, v) => play(S.boing, 0.34 * v, rnd(0.94, 1.1), X(x)),
  cloth: (x) => play(S.cloth, 0.4, rnd(0.9, 1.1), X(x)),
  throw: (x) => play(S.flap, 0.26, 1.7, X(x)),
  egg: (x) => (play(S.egg, 0.42, rnd(0.9, 1.1), X(x)), play(S.squawk, 0.14, 1.5, X(x))),
  out: (x) => play(S.fall, 0.2, rnd(0.95, 1.1), X(x)),
  blimp: () => play(S.drone, 0.3, 1, 300),
  last: () => play(S.hit, 0.42, 0.55),
  page: () => play(S.page, 0.34, 1),
  win: (e) => { play(S.boing, 0.26, 0.8), play(S.squawk, 0.24, 0.72 + (e.slot % 5) * 0.08); const t = AC.currentTime + 0.1; [[0, 33], [0, 60], [0, 64], [0, 67], [0, 72], [0.2, 74], [0.36, 76], [0.36, 40], [0.7, 79], [0.86, 76], [1.06, 81], [1.06, 65], [1.06, 69], [1.06, 41], [1.4, 79], [1.56, 84], [1.56, 36], [1.56, 64], [1.56, 67], [1.56, 71]].forEach(([d, n]) => (n < 45 ? note(S.bass, t + d, 0.4, 2 ** ((n - 33) / 12)) : n >= 72 ? note(S.horn, t + d, 0.24, 2 ** ((n - 69) / 12), 0.2) : note(S.piano, t + d, 0.2, 2 ** ((n - 60) / 12), -0.2))); },
};
/** Rooftop swing: walking bass, brushes, a piano that answers, and a muted horn once the sun is down. */
const CHORDS = [[33, 60, 64, 67, 71], [38, 60, 65, 69, 72], [31, 59, 65, 69, 74], [36, 59, 64, 67, 74], [41, 57, 64, 69, 72], [35, 57, 62, 65, 69], [28, 56, 62, 64, 71], [33, 60, 64, 67, 72]];
const TUNES = [[76, 0, 0, 74, 72, 0, 71, 0], [0, 0, 69, 0, 0, 72, 0, 74], [77, 0, 0, 76, 74, 0, 71, 0], [0, 0, 67, 0, 0, 71, 0, 72], [81, 0, 79, 0, 76, 0, 72, 0], [74, 0, 0, 77, 0, 0, 74, 0], [76, 0, 80, 0, 83, 0, 80, 0], [81, 0, 0, 0, 0, 0, 0, 0]];
let beat = 0, nextAt = 0.1;
function music() {
  night.gain.value = lerp(night.gain.value, 0.03 * clamp(day - 2, 0, 1), 0.02);
  while (nextAt < AC.currentTime + 0.1) {
    const b = beat % 8, bar = floor(beat / 8) % 8, c = CHORDS[bar], n = CHORDS[(bar + 1) % 8], t = nextAt, h = rnd(0.88, 1.1), round = floor(beat / 64) % 4;
    if (phase === "play") {
      // Four to the bar.
      if (b % 2 === 0) { const w = [c[0], c[0] + 7, c[0] + (b === 4 ? 12 : 4), n[0] + (R() < 0.5 ? 1 : -1)][b / 2], q = w < 30 ? w + 12 : w; note(S.bass, t, 0.31 * h, 2 ** ((q - 33) / 12), -0.1), note(S.brush, t, (b % 4 ? 0.13 : 0.08) * h, 1, 0.15); }
      if (b % 4 === 2 || b % 4 === 3) note(S.tick, t, (b % 4 === 2 ? 0.09 : 0.055) * h, 1, 0.3); else if (b % 4 === 0) note(S.tick, t, 0.05 * h, 1, 0.3);
      if (b === 3 || (b === 6 && bar % 2)) for (let i = 1; i < 5; i++) note(S.piano, t + i * 0.004, 0.075 * h, 2 ** ((c[i] - 60) / 12), -0.35);
      const m = TUNES[bar][b];
      if (m && (round % 2 === 0 || bar > 3)) day < 1.4 ? note(S.piano, t, 0.15 * h, 2 ** ((m - 60) / 12), 0.2) : note(S.horn, t, 0.12 * h, 2 ** ((m - 69) / 12), 0.25);
    }
    beat++, (nextAt += (30 / lerp(112, 150, clamp(clock / 60, 0, 1))) * (b & 1 ? 0.7 : 1.3));
  }
}

// ---------------------------------------------------------------- go
newRound(true);
let was = 0, odd = false;
const frame = (t) => { requestAnimationFrame(frame); const dt = clamp((t - was) / 1000, 0, 0.05); update(dt), paging(dt), (was = t), music(); if ((odd = !odd)) draw(); };
requestAnimationFrame(frame);
