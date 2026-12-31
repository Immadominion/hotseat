/* @name Penalty
   @hint Swipe the ball at the goal
   @players 1
   @controls mouse */
(() => {
"use strict";
const cv = hotseat.canvas, g = hotseat.ctx, W = 1280, H = 720, PI = Math.PI;
const { sin, cos, min, max, abs, floor, sqrt, exp, pow, atan2, sign, hypot } = Math;
const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const R = Math.random, rr = (a, b) => a + R() * (b - a), pick = (l) => l[floor(R() * l.length)];
const hex = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c, a) => (a === undefined ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`);
const lum = (c) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;
const cut = (t, q, w) => { t = String(t || ""); if (q.measureText(t).width <= w) return t; const l = [...t]; while (l.length > 1 && q.measureText(l.join("") + "…").width > w) l.pop(); return l.join("").trim() + "…"; };
const sizes = (s) => { const l = [s]; while (min(l[0].width, l[0].height) > 8 && l.length < 7) { const p = l[0], n = mk(max(1, (p.width * 0.66) | 0), max(1, (p.height * 0.66) | 0)); n.getContext("2d").drawImage(p, 0, 0, p.width, p.height, 0, 0, n.width, n.height); l.unshift(n); } return l; };
const stamp = (l, x, y, w, h) => { let i = 0; while (i < l.length - 1 && l[i].width < w) i++; g.drawImage(l[i], x, y, w, h); };

const P = hotseat.players, me = () => P[0] || { name: "", color: "#e0502e" };
const known = {};
/** The player's colour as cloth: light side, itself, shade, and whatever can be read on it. */
const cloth = (h) => { h = h && h.length === 7 ? h : "#e0502e"; if (!known[h]) { let c = hex(h); const l = lum(c); if (l < 0.16) c = mix(c, [255, 255, 255], 0.16); const k = lum(c) > 0.62; known[h] = { c, main: css(c), light: css(mix(c, [255, 255, 240], 0.32)), dark: css(mix(c, [12, 14, 40], 0.42)), deep: css(mix(c, [8, 10, 34], 0.66)), ink: k ? "#14172a" : "#fdf9ec" }; } return known[h]; };

// ---- the eye ----
const F0 = 1350, HY0 = 392, GZ = 15.2, BZ = 4.2, GW = 3.66, GH = 2.44, RAD = 0.155;
let cx = 0, cy = 0.76, cz = 0, F = F0, HY = HY0, px = 0, py = 0, ps = 0;
const at = (x, y, z) => { ps = F / max(0.4, z - cz); px = 640 + (x - cx) * ps; py = HY - (y - cy) * ps; };

// ---- the stand: every seat taken ----
const ROWS = 17, CROWDW = 1500, CROWDH = 344, SEATS = [];
const FAN = (() => { // small people, arms down and arms up
  const coats = ["#c8402c", "#e9dfc8", "#d79a2b", "#23344f", "#8d2b2a", "#f0ead9", "#2f6f73", "#1b2338", "#b85f2a", "#5f6d86", "#c8402c", "#e6c36a"], skins = ["#e8b894", "#c98a62", "#8a5638", "#5e3a28", "#f0c9a8"], hats = ["#1b2338", "#c8402c", "#e9dfc8", "#3a2418", "#6b3f22", "#d79a2b"];
  return [0, 1].map((up) => Array.from({ length: 26 }, (_, i) => { const s = mk(20, 32), q = s.getContext("2d"), c = coats[(i * 5) % 12], k = skins[(i * 3) % 5];
    q.lineCap = "round"; if (up) { q.strokeStyle = c; q.lineWidth = 4.2; q.beginPath(); q.moveTo(5, 21); q.lineTo(2.5 + (i % 3), 9); q.moveTo(15, 21); q.lineTo(17.5 - (i % 2) * 2, 8); q.stroke(); q.fillStyle = k; q.beginPath(); q.arc(2.6 + (i % 3), 7.5, 2.1, 0, 7); q.arc(17.4 - (i % 2) * 2, 6.5, 2.1, 0, 7); q.fill(); if (i % 6 === 0) { q.strokeStyle = "#e9dfc8"; q.lineWidth = 3; q.beginPath(); q.moveTo(3, 6); q.quadraticCurveTo(10, 1, 17, 6); q.stroke(); q.strokeStyle = "#c8402c"; q.lineWidth = 3; q.setLineDash([3, 3]); q.beginPath(); q.moveTo(3, 6); q.quadraticCurveTo(10, 1, 17, 6); q.stroke(); q.setLineDash([]); } }
    q.fillStyle = c; q.beginPath(); q.roundRect(3, 18, 14, 16, 5); q.fill(); q.fillStyle = "rgba(8,12,30,.25)"; q.fillRect(11, 19, 6, 13); q.fillStyle = k; q.beginPath(); q.arc(10, 14, 4.6, 0, 7); q.fill(); if (i % 4 < 3) { q.fillStyle = hats[i % 6]; q.beginPath(); q.arc(10, 13, 4.8, PI, 0); q.fill(); if (i % 4 === 1) q.fillRect(4.4, 12, 11.2, 1.8); } if (i % 5 === 2) { q.fillStyle = "#e9dfc8"; q.fillRect(5, 18, 10, 2.6); q.fillStyle = "#c8402c"; q.fillRect(8, 18, 3, 2.6); } if (up) { q.fillStyle = "#3b1210"; q.beginPath(); q.arc(10, 16, 1.5, 0, 7); q.fill(); }
    return s; }));
})();
const rowY = (r) => { const t = r / (ROWS - 1); return 318 - 268 * pow(t, 0.92); }, rowK = (r) => lerp(1.02, 0.6, r / (ROWS - 1));
const STRIP = [0, 1].map((up) => Array.from({ length: ROWS }, (_, r) => { const k = rowK(r), s = mk(CROWDW, 34), q = s.getContext("2d"), gap = 15.5 * k; let i = 0;
  for (let x = (r & 1) * gap * 0.5 - 4; x < CROWDW; x += gap, i++) { const n = (i * 7 + r * 13 + ((i * r) % 11)) % 26; const w = 20 * k, h = 32 * k; q.drawImage(FAN[up][n], 0, 0, 20, 32, x + ((i * 31) % 5) - 2, 34 - h, w, h); if (!up) SEATS.push([x + w / 2, r, i]); }
  // Up at the back there is less light.
  q.globalCompositeOperation = "source-atop"; q.fillStyle = `rgba(13,18,40,${(0.06 + 0.5 * pow(r / ROWS, 1.2)).toFixed(2)})`; q.fillRect(0, 0, CROWDW, 34); return s; }));
const crowd = mk(CROWDW, CROWDH), cq = crowd.getContext("2d");
let cheer = 0, lull = 0.2, tifo = 0, tifoCv = mk(CROWDW, CROWDH), tifoName = null;
/** Cards held up all over the stand: the name of whoever plays, in any script there is. */
const cards = () => {
  const c = cloth(me().color), name = (me().name || "").trim() || "GOAL"; tifoName = me().name + me().color; const q = tifoCv.getContext("2d"); q.clearRect(0, 0, CROWDW, CROWDH);
  const cols = 144, rows = 28, t = mk(cols, rows), z = t.getContext("2d"); z.fillStyle = "#fff"; z.textAlign = "left"; let size = 27, k = 1, w = 0, tx = name.toUpperCase(); const wide = () => { z.font = size + "px Anton"; w = z.measureText(tx).width; };
  wide(); while (size > 13 && w + tx.length * 1.6 > cols - 10) { size--; wide(); } tx = cut(tx, z, cols - 10 - tx.length * 1.6); w = z.measureText(tx).width; const l = [...tx], gap = 2; k = clamp((cols - 14 - l.length * gap) / max(1, w), 1, 1.75); let x = (cols - w * k - (l.length - 1) * gap) / 2; for (const c of l) { z.save(); z.translate(x, 14 + size * 0.37); z.scale(k, 1); z.fillText(c, 0, 0); z.restore(); x += z.measureText(c).width * k + gap; }
  const d = z.getImageData(0, 0, cols, rows).data;
  for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) { const a = d[(r * cols + i) * 4 + 3], j = ((i * 37 + r * 91) % 7) / 7, u = ((i * 13 + r * 57) % 11) / 11; q.fillStyle = css(a > 120 ? mix([255, 250, 236], [196, 192, 196], j * 0.3 + (1 - r / rows) * 0.12) : mix(c.c, [10, 14, 40], 0.08 + j * 0.16 + (1 - r / rows) * 0.24)); q.fillRect(750 + (i - cols / 2) * 7.9 + j * 0.8, 26 + r * 8.6 + u * 1.2, 7.3, 8); }
};
const stand = (() => { // concrete, roof, lamps, night: baked with room to move
  const s = mk(CROWDW, 470), q = s.getContext("2d"), l = q.createLinearGradient(0, 0, 0, 470); l.addColorStop(0, "#090d1c"); l.addColorStop(0.5, "#121a33"); l.addColorStop(1, "#1a2340"); q.fillStyle = l; q.fillRect(0, 0, CROWDW, 470);
  q.fillStyle = "#0b1022"; q.beginPath(); q.moveTo(0, 0); q.lineTo(CROWDW, 0); q.lineTo(CROWDW, 74); q.quadraticCurveTo(750, 34, 0, 74); q.fill(); q.strokeStyle = "#2a365c"; q.lineWidth = 3; q.beginPath(); q.moveTo(0, 74); q.quadraticCurveTo(750, 34, CROWDW, 74); q.stroke(); q.lineWidth = 1.2; q.beginPath(); for (let x = 0; x < CROWDW; x += 34) { const y = 74 - 40 * (1 - ((x - 750) / 750) ** 2); q.moveTo(x, y); q.lineTo(x + 17, y - 26); q.lineTo(x + 34, y); } q.stroke();
  return s; })();
const LAMP = (() => { const s = mk(420, 420), q = s.getContext("2d"), r = q.createRadialGradient(210, 210, 0, 210, 210, 210); r.addColorStop(0, "rgba(255,253,238,.95)"); r.addColorStop(0.08, "rgba(246,248,255,.5)"); r.addColorStop(0.25, "rgba(196,214,255,.17)"); r.addColorStop(0.6, "rgba(150,180,240,.05)"); r.addColorStop(1, "rgba(150,180,240,0)"); q.fillStyle = r; q.fillRect(0, 0, 420, 420); return s; })();
const puff = (c) => sizes((() => { const s = mk(160, 160), q = s.getContext("2d"); for (let i = 0; i < 30; i++) { const a = R() * 7, r = R() * 44, d = rr(14, 36), x = 80 + cos(a) * r, y = 80 + sin(a) * r, l = q.createRadialGradient(x, y, 0, x, y, d); l.addColorStop(0, css(c, 0.14)); l.addColorStop(1, css(c, 0)); q.fillStyle = l; q.fillRect(0, 0, 160, 160); } return s; })());
const RED = puff([255, 78, 44]), DUST = puff([214, 224, 200]);
const star = sizes((() => { const s = mk(64, 64), q = s.getContext("2d"), r = q.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.2, "rgba(220,234,255,.5)"); r.addColorStop(1, "rgba(200,220,255,0)"); q.fillStyle = r; q.fillRect(0, 0, 64, 64); q.fillStyle = "#fff"; q.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * PI) / 4, d = i & 1 ? 4 : 30; q.lineTo(32 + cos(a) * d, 32 + sin(a) * d); } q.fill(); return s; })());
const VIG = (() => { const s = mk(W, H), q = s.getContext("2d"), l = q.createRadialGradient(660, 360, 330, 660, 360, 850); l.addColorStop(0, "rgba(6,10,28,0)"); l.addColorStop(1, "rgba(6,10,28,.6)"); q.fillStyle = l; q.fillRect(0, 0, W, H); return s; })();
const POOL = (() => { const s = mk(W, 420), q = s.getContext("2d"), l = q.createRadialGradient(660, 120, 20, 660, 160, 640); l.addColorStop(0, "rgba(230,255,190,.34)"); l.addColorStop(0.45, "rgba(200,240,160,.12)"); l.addColorStop(1, "rgba(4,24,30,.42)"); q.fillStyle = l; q.fillRect(0, 0, W, 420); return s; })();

const flashes = []; const flares = [{ x: 250, y: 230, on: 1 }, { x: 1290, y: 200, on: 1 }]; let puffs = [];
const drawStand = () => {
  // The people are drawn on their own picture, one to one; then all of it goes onto the screen as large as the eye has it.
  const up = cheer > 0.25 ? 1 : 0, t = T;
  cq.fillStyle = "#141b33"; cq.fillRect(0, 0, CROWDW, CROWDH);
  const n = 20, w = CROWDW / n;
  for (let r = ROWS - 1; r >= 0; r--) { const y = rowY(r) - 34, k = rowK(r); if (r === 9) { cq.fillStyle = "#26304f"; cq.fillRect(0, y + 22, CROWDW, 14); cq.fillStyle = "#3a4670"; cq.fillRect(0, y + 22, CROWDW, 2); }
    for (let i = 0; i < n; i++) { const ph = i * 0.62 + r * 1.7, wave = sin(t * 1.15 - i * 0.42 + r * 0.05), o = up ? -abs(sin(t * 9 + ph * 2.3)) * 9 * cheer * k : wave > 0.93 && lull > 0.3 ? -(wave - 0.93) * 110 * k : sin(t * 2.2 + ph) * 1.1; cq.drawImage(STRIP[up || (wave > 0.95 && lull > 0.3) ? 1 : 0][r], i * w, 0, w, 34, i * w, (y + o) | 0, w, 34); } }
  if (tifo > 0.01) { const show = smooth(0, 1, min(1, tifo * 1.4)), nn = 30, ww = 1160 / nn; for (let i = 0; i < nn; i++) { const o = clamp(show * 1.6 - (i / nn) * 0.6, 0, 1); if (o <= 0) continue; const x = 170 + i * ww; cq.globalAlpha = min(1, o * 1.2); cq.drawImage(tifoCv, x, 0, ww + 0.5, CROWDH, x, (sin(t * 3.4 - i * 0.4) * 3.4 + (1 - o) * 14) | 0, ww + 0.5, CROWDH); } cq.globalAlpha = 1; }
  for (let i = flashes.length - 1; i >= 0; i--) { const f = flashes[i]; f.t -= 0.033; if (f.t <= 0) { flashes.splice(i, 1); continue; } cq.globalAlpha = min(1, f.t * 9); const q = f.s * (0.7 + f.t * 2); let j = 0; while (j < star.length - 1 && star[j].width < q) j++; cq.drawImage(star[j], f.x - q / 2, f.y - q / 2, q, q); } cq.globalAlpha = 1;
  const z = 24, k = (F / (z - cz)) / (F0 / z), dx = 640 - 750 * k - cx * (F / (z - cz)), top = HY - (HY0 - 0) * k; // its foot is on the horizon of the boards
  g.drawImage(stand, 0, 0, CROWDW, 470, dx, top - 74 * k, CROWDW * k, 470 * k); g.drawImage(crowd, 0, 0, CROWDW, CROWDH, dx, top + 38 * k, CROWDW * k, CROWDH * k);
  // Flares: their glow first, then the smoke, drifting with the wind.
  for (const f of flares) { const X = dx + f.x * k, Y = top + (f.y + 38) * k, s = (0.75 + 0.25 * sin(t * 31 + f.x)) * (0.35 + 0.65 * max(cheer, 0.25)); g.globalCompositeOperation = "lighter"; g.globalAlpha = 0.5 * s; stamp(RED, X - 150 * k, Y - 150 * k, 300 * k, 300 * k); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; g.fillStyle = "#fff2dc"; g.beginPath(); g.arc(X, Y, 4 * k + s * 2, 0, 7); g.fill(); }
  for (const p of puffs) { g.globalAlpha = min(1, p.t * 0.8) * 0.5; const s = p.s * k; stamp(p.red ? RED : DUST, dx + p.x * k - s / 2, top + (p.y + 38) * k - s / 2, s, s); } g.globalAlpha = 1;
  // the floodlights under the roof
  g.globalCompositeOperation = "lighter"; for (const lx of [330, 1170]) { const X = dx + lx * k, Y = top + 4 * k; g.globalAlpha = 0.92; g.drawImage(LAMP, (X - 210) | 0, (Y - 210) | 0); } g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
  for (const lx of [330, 1170]) for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { const X = dx + (lx - 62 + i * 25) * k, Y = top + (-8 + j * 21) * k; g.fillStyle = "#fffdf0"; g.beginPath(); g.arc(X, Y, 8.6 * k, 0, 7); g.fill(); }
  board(dx, top, k);
};
// ---- the scoreboard and the boards round the pitch: lamps, nothing but lamps ----
const led = (w, h, k) => { const s = mk(w, h), o = mk(w * k, h * k), grid = mk(w * k, h * k), q = grid.getContext("2d"); q.fillStyle = "rgba(4,6,14,.55)"; for (let x = 0; x < w; x++) q.fillRect(x * k + k - 1, 0, 1, h * k); for (let y = 0; y < h; y++) q.fillRect(0, y * k + k - 1, w * k, 1); return { s, q: s.getContext("2d"), o, z: o.getContext("2d"), show() { const z = this.z; z.imageSmoothingEnabled = false; z.fillStyle = "#070a14"; z.fillRect(0, 0, w * k, h * k); z.drawImage(s, 0, 0, w, h, 0, 0, w * k, h * k); z.drawImage(grid, 0, 0); } }; };
const big = led(104, 27, 4); let bigKey = "";
const board = (dx, top, k) => {
  const key = me().name + me().color + pts + best.pts + best.name + (newBest ? floor(T * 5) & 1 : 0);
  if (key !== bigKey) { bigKey = key; const q = big.q, c = cloth(me().color); q.fillStyle = "#070a14"; q.fillRect(0, 0, 104, 27); q.font = "11px Anton"; q.textAlign = "left"; q.fillStyle = "#ffcf5a"; q.fillText(cut((me().name || "PLAYER").toUpperCase(), q, 76), 3, 12); q.textAlign = "right"; q.fillStyle = "#fff"; q.font = "13px Anton"; q.fillText(String(pts), 101, 13); q.fillStyle = "#26304f"; q.fillRect(2, 14, 100, 1); q.font = "9px Anton"; q.fillStyle = newBest && floor(T * 5) & 1 ? "#ff6a3a" : "#7fb6a0"; q.textAlign = "left"; q.fillText("BEST", 3, 24); q.fillText(cut(best.name.toUpperCase(), q, 58), 25, 24); q.textAlign = "right"; q.fillText(String(best.pts), 101, 24); big.show(); }
  const z = min(k, 1.12), w = 416 * z * 0.8, h = 108 * z * 0.8, x = lerp(640, dx + 750 * k, 0.6) - w / 2, y = max(22, top + 20 * k); g.fillStyle = "#0a0e1c"; g.fillRect(x - 8, y - 8, w + 16, h + 16); g.fillStyle = "#38446c"; g.fillRect(x - 8, y - 8, w + 16, 3); g.fillRect(x + w * 0.16, y - 60, 5, 54); g.fillRect(x + w * 0.84, y - 60, 5, 54); g.drawImage(big.o, x, y, w, h);
};
let glowC = "#fff"; const adv = led(330, 14, 5); let say_ = "", sayT = 0, sayC = "#ffcf5a", advKey = "";
const tell = (t, c, secs) => { say_ = t; sayC = c || "#ffcf5a"; sayT = secs || 2; };
const hoard = () => { // the lit boards behind the goal
  const text = sayT > 0 ? say_ : "", roll = floor(T * (text ? 26 : 9)), key = text + roll; if (key !== advKey) { advKey = key; const q = adv.q; q.fillStyle = "#0a1020"; q.fillRect(0, 0, 330, 14);
    if (text) { const on = floor(T * 7) & 1; q.font = "13px Anton"; const w = q.measureText(text).width + 26; q.textAlign = "left"; for (let x = -(roll % w); x < 330; x += w) { q.fillStyle = sayC; q.fillText(text, x + 13, 12); q.fillStyle = on ? "#fff" : sayC; q.fillRect(x + 2, 5, 5, 5); } }
    else for (let i = 0; i < 5; i++) { const x = i * 66, c = cloth(me().color); q.fillStyle = [c.main, "#e9dfc8", "#d79a2b", "#20566a", "#b83a28"][i]; q.fillRect(x + 1, 1, 64, 12); q.fillStyle = "rgba(10,14,30,.85)"; if (i === 0) for (let j = 0; j < 9; j++) q.fillRect(x + ((j * 8 + (roll >> 1)) % 72), 2, 4, 10); else if (i === 1) for (let j = 0; j < 8; j++) { q.beginPath(); q.moveTo(x + 4 + j * 8, 12); q.lineTo(x + 8 + j * 8, 2); q.lineTo(x + 12 + j * 8, 12); q.fill(); } else if (i === 2) for (let j = 0; j < 6; j++) { q.beginPath(); q.arc(x + 8 + j * 10, 7, 4, (roll * 0.2) % 7, ((roll * 0.2) % 7) + 4); q.fill(); } else if (i === 3) for (let j = 0; j < 32; j++) q.fillRect(x + 2 + j * 2, 7 + sin(j * 0.5 + roll * 0.3) * 4, 2, 2); else for (let j = 0; j < 12; j++) q.fillRect(x + 3 + j * 5, (j + (roll >> 2)) & 1 ? 2 : 7, 5, 5); }
    adv.show(); }
  at(-13, 1.05, GZ + 4.6); const x0 = px, y0 = py, k = ps; at(13, 0, GZ + 4.6); g.fillStyle = "#060914"; g.fillRect(0, y0 - 3, W, py - y0 + 6); g.drawImage(adv.o, x0, y0, px - x0, py - y0);
  glowC = sayT > 0 ? sayC : "#d8e8ff";
};

// ---- the pitch ----
const TUFTS = Array.from({ length: 170 }, () => { const z = 1.7 + pow(R(), 1.6) * 9; return [rr(-1, 1) * (z * 0.56), z, rr(0.018, 0.045), rr(-0.02, 0.02)]; });
const quad = (x0, z0, x1, z1, c) => { g.fillStyle = c; g.beginPath(); at(x0, 0, z0); g.moveTo(px, py); at(x1, 0, z0); g.lineTo(px, py); at(x1, 0, z1); g.lineTo(px, py); at(x0, 0, z1); g.lineTo(px, py); g.fill(); };
const pitch = () => {
  at(0, 0, GZ + 4.6); const far = Math.round(py); let y = far; const cols = wet ? ["#17693f", "#1d7a49"] : ["#1b7a3c", "#259049"];
  for (let i = 0, z = GZ + 4.6; i < 14 && y < H; i++) { const zn = GZ + 1.6 - i * 1.83; const near = max(zn, cz + 0.75); at(0, 0, near); const y2 = min(H, Math.round(py)); g.fillStyle = cols[i & 1]; if (y2 > y) g.fillRect(0, y, W, y2 - y); y = y2; z = zn; if (zn < cz + 0.75) break; }
  if (y < H) { g.fillStyle = cols[1]; g.fillRect(0, y, W, H - y); }
  // Mown the other way too: broad lanes running to the goal.
  g.fillStyle = "rgba(190,255,150,.055)"; for (let i = -4; i < 5; i += 2) { g.beginPath(); at(i * 2.4 - 1.2, 0, GZ + 4.6); g.moveTo(px, py); at(i * 2.4 + 1.2, 0, GZ + 4.6); g.lineTo(px, py); at(i * 2.4 + 1.2, 0, cz + 0.8); g.lineTo(px, py); at(i * 2.4 - 1.2, 0, cz + 0.8); g.lineTo(px, py); g.fill(); }
  g.globalAlpha = 1; { g.drawImage(POOL, 0, far, W, min(420, H - far) , 0, far, W, H - far); }
  g.fillStyle = glowC; for (let i = 0; i < 6; i++) { g.globalAlpha = (wet ? 0.075 : 0.045); g.fillRect(0, far, W, (H - far) * (0.03 + i * i * (wet ? 0.018 : 0.011))); } g.globalAlpha = 1;
  if (wet) for (const lx of [-9.2, 9.2]) { at(lx, 0, GZ + 4); const X = px; for (let i = 0; i < 4; i++) { g.globalAlpha = 0.1; g.fillStyle = "#e6f0ff"; const w = 90 - i * 18; g.beginPath(); g.moveTo(X - w * 0.4, far); g.lineTo(X + w * 0.4, far); g.lineTo(X + w + (X - 640) * 0.12, H); g.lineTo(X - w + (X - 640) * 0.12, H); g.fill(); } g.globalAlpha = 1; }
  // chalk
  const c = "rgba(244,250,236,.88)", ln = 0.06; quad(-14, GZ - ln, 14, GZ + ln, c); quad(-9.16, GZ - 5.5 - ln, 9.16, GZ - 5.5 + ln, c); quad(-9.16 - ln, GZ - 5.5, -9.16 + ln, GZ, c); quad(9.16 - ln, GZ - 5.5, 9.16 + ln, GZ, c);
  // worn in front of the goal, and where the ball lies
  g.fillStyle = "rgba(120,104,50,.2)"; at(0, 0, GZ - 0.9); g.beginPath(); g.ellipse(px, py, 1.7 * ps, 0.055 * ps * 1.5, 0, 0, 7); g.fill(); at(0, 0, BZ); g.fillStyle = "rgba(120,104,50,.28)"; g.beginPath(); g.ellipse(px, py, 0.5 * ps, 0.1 * ps, 0, 0, 7); g.fill(); g.fillStyle = "rgba(246,250,240,.9)"; g.beginPath(); g.ellipse(px, py + 0.01 * ps, 0.15 * ps, 0.032 * ps, 0, 0, 7); g.fill();
  for (let k = 0; k < 2; k++) { g.strokeStyle = k ? "rgba(150,226,110,.5)" : "rgba(8,58,34,.55)"; g.lineWidth = k ? 1.4 : 2; g.beginPath(); for (let i = k; i < TUFTS.length; i += 2) { const t = TUFTS[i]; if (t[1] - cz < 0.9) continue; at(t[0] + cx, 0, t[1]); if (py > H + 10) continue; const h = t[2] * ps; g.moveTo(px, py); g.lineTo(px + (t[3] + wind * 0.004) * ps, py - h); } g.stroke(); }
};
/** Four floodlights, four shadows. */
const shadows = (x, z, h, w, a = 0.17, lift = 0) => { g.fillStyle = `rgba(4,26,30,${a})`; for (const [sx, sz] of [[-0.62, 0.42], [0.62, 0.42], [-0.46, -0.3], [0.46, -0.3]]) { const L = h * 0.72; at(x + sx * lift, 0, z + sz * lift); const X = px, Y = py, S = ps; at(x + sx * (L + lift), 0, z + sz * (L + lift)); g.beginPath(); g.moveTo(X - w * 0.5 * S, Y); g.lineTo(X + w * 0.5 * S, Y); g.lineTo(px + w * 0.62 * ps, py); g.quadraticCurveTo(px + sx * 0.4 * ps, py - sz * 0.1 * ps, px - w * 0.62 * ps, py); g.fill(); } at(x, 0, z); g.fillStyle = `rgba(4,26,30,${a * 1.5})`; g.beginPath(); g.ellipse(px, py, w * 0.9 * ps, w * 0.16 * ps, 0, 0, 7); g.fill(); };

// ---- the goal: posts, and a net that is really pushed ----
const NX = 24, NY = 9, ND = new Float32Array((NX + 1) * (NY + 1)), NV = new Float32Array((NX + 1) * (NY + 1)), SX = new Float32Array((NX + 1) * (NY + 1)), SY = new Float32Array((NX + 1) * (NY + 1));
let netAwake = 0, netX = 0, netY = 1;
const netStep = (dt) => {
  if (netAwake <= 0) return; netAwake -= dt; const w = NX + 1; dt = min(dt, 0.02);
  for (let j = 0; j <= NY; j++) for (let i = 1; i < NX; i++) { const k = j * w + i, up = j < NY ? ND[k + w] : 0, dn = j > 0 ? ND[k - w] : ND[k + w]; const a = (ND[k - 1] + ND[k + 1] + up + dn - 4 * ND[k]) * 340 - ND[k] * 26 - NV[k] * 4.2; NV[k] += a * dt; }
  for (let k = 0; k < ND.length; k++) ND[k] = clamp(ND[k] + NV[k] * dt, -0.6, 1.5);
  if (ball.in && ball.z > GZ + 0.75) { if (ball.vz > 0) { netX = ball.x; netY = ball.y; } const back = ball.z + 0.45 - (GZ + 1.1); for (let j = 0; j < NY; j++) for (let i = 1; i < NX; i++) { const X = (i / NX - 0.5) * 2 * GW, Y = (j / NY) * GH, d = hypot(X - ball.x, Y - ball.y); if (d < 1.25) { const need = back * (1 - (d / 1.25) ** 2 * 0.8); const k = j * w + i; if (need > ND[k]) { NV[k] = max(NV[k], (need - ND[k]) * 9); ND[k] = need; } } } }
};
const net = () => {
  const w = NX + 1; for (let j = 0; j <= NY; j++) { const slant = 0.75 * (j / NY); for (let i = 0; i <= NX; i++) { const k = j * w + i, d = ND[k], X = (i / NX - 0.5) * 2 * GW * 0.98, Y = (j / NY) * GH, q = clamp(d * 0.62, -0.25, 0.62); at(X + (netX - X) * q, Y + (netY - Y) * q + d * 0.1, GZ + 1.85 - slant + d); SX[k] = px; SY[k] = py; } }
  g.strokeStyle = netAwake > 2.6 ? "rgba(246,250,255,.72)" : "rgba(238,244,255,.46)"; g.lineWidth = max(1, 0.9 * (F / (GZ - cz)) / 90); g.beginPath();
  for (let i = 0; i <= NX; i++) { g.moveTo(SX[i], SY[i]); for (let j = 1; j <= NY; j++) g.lineTo(SX[j * w + i], SY[j * w + i]); at((i / NX - 0.5) * 2 * GW, GH, GZ); g.lineTo(px, py); }
  for (let j = 0; j <= NY; j++) { g.moveTo(SX[j * w], SY[j * w]); for (let i = 1; i <= NX; i++) g.lineTo(SX[j * w + i], SY[j * w + i]); }
  for (const e of [-1, 1]) for (let j = 0; j <= NY; j++) { at(e * GW, (j / NY) * GH, GZ); g.moveTo(px, py); const k = j * w + (e < 0 ? 0 : NX); g.lineTo(SX[k], SY[k]); }
  for (const e of [-1, 1]) for (const u of [0.33, 0.66]) { at(e * GW, 0, GZ + 1.85 * u); g.moveTo(px, py); at(e * GW, GH, GZ + 1.1 * u); g.lineTo(px, py); }
  g.stroke();
};
const posts = () => { const t = 0.075, q = barT > 0 ? sin(T * 90) * barT * 0.05 : 0; const bar = (x0, y0, x1, y1) => { at(x0, y0, GZ); const a = px, b = py; at(x1, y1, GZ); g.beginPath(); g.moveTo(a, b); g.lineTo(px, py); g.stroke(); }; g.lineCap = "round"; g.lineJoin = "round"; const s = F / (GZ - cz); g.strokeStyle = "#7d8bb0"; g.lineWidth = t * 2.1 * s; bar(-GW - t, 0, -GW - t, GH + t + q); bar(GW + t, 0, GW + t, GH + t + q); bar(-GW - t, GH + t + q, GW + t, GH + t + q); g.strokeStyle = "#fbfdff"; g.lineWidth = t * 1.45 * s; g.save(); g.translate(-0.018 * s, -0.012 * s); bar(-GW - t, 0, -GW - t, GH + t + q); bar(GW + t, 0, GW + t, GH + t + q); bar(-GW - t, GH + t + q, GW + t, GH + t + q); g.restore(); g.lineCap = "butt"; };

// ---- people: a skeleton of angles, and clothes on it ----
// Every limb by its own angle from straight down, to the right of the picture; rot turns all of it about the hips.
const KEYS = ["x", "y", "rot", "lean", "nod", "aL", "bL", "aR", "bR", "tL", "sL", "tR", "sR"];
const POSE = {
  ready: [0, 0.8, 0, 0, 0, -0.95, -0.25, 0.95, 0.25, -0.42, 0.14, 0.42, -0.14],
  tall: [0, 0.9, 0, 0, 0, -1.9, -2.3, 1.9, 2.3, -0.22, 0.02, 0.22, -0.02],
  pointL: [0, 0.9, 0, -0.06, -0.2, -1.62, -1.6, 0.7, -0.7, -0.24, 0, 0.24, 0], pointR: [0, 0.9, 0, 0.06, 0.2, -0.7, 0.7, 1.62, 1.6, -0.24, 0, 0.24, 0],
  clap: [0, 0.88, 0, 0, 0, -0.7, 0.9, 0.7, -0.9, -0.3, 0.04, 0.3, -0.04],
  wobble: [0, 0.78, 0, 0, 0, -1.2, -1.7, 1.2, 1.7, 0.3, -0.5, -0.3, 0.5],
  crouch: [0, 0.62, 0, 0, 0, -0.6, 0.1, 0.6, -0.1, -0.75, 0.42, 0.75, -0.42],
  stretch: [0, 0.95, 0, 0, 0, -2.86, -3.02, 2.86, 3.02, -0.2, -0.32, 0.34, 0.62],
  star: [0, 0.92, 0, 0, 0, -2.0, -2.1, 2.0, 2.1, -0.75, -0.6, 0.75, 0.6],
  lie: [0, 0.2, 0, 0, 0.2, -2.7, -2.2, 2.8, 2.4, -0.1, -0.2, 0.25, 0.5],
  knees: [0, 0.5, 0, 0.05, 0.25, -2.2, 2.55, 2.2, -2.55, -0.2, -1.5, 0.2, 1.5],
  yes: [0, 0.9, 0, 0, -0.1, -2.7, -2.9, 2.7, 2.9, -0.4, 0.1, 0.4, -0.1],
  flex: [0, 0.88, 0, 0, 0, -1.6, -3.0, 1.6, 3.0, -0.38, 0.02, 0.38, -0.02],
  guard: [0, 0.9, 0, 0, 0, 0.3, 0.75, -0.3, -0.75, -0.12, 0.02, 0.12, -0.02],
  hold: [0, 0.86, 0, 0, 0.1, -0.5, 1.7, 0.5, -1.7, -0.3, 0.05, 0.3, -0.05],
  slump: [0, 0.86, 0, 0.0, 0.4, -0.12, -0.02, 0.12, 0.02, -0.16, 0, 0.16, 0],
};
const LOOKS = [
  { name: "moustache", h: 1.0, w: 1.0, skin: "#e2a783", hair: "#33180e", face: "tache", shirt: ["#ff8a1f", "#c9341c", "#ffe08a"], art: 0, shorts: "#1d2440", socks: "#ff8a1f", gloves: "#f4f1e4", quick: 1, reach: 1 },
  { name: "giant", h: 1.06, w: 1.34, skin: "#8b5638", hair: "#120c0a", face: "beard", shirt: ["#12a89a", "#0a4d63", "#ff5f8a"], art: 1, shorts: "#0c2a3a", socks: "#12a89a", gloves: "#ffd23f", quick: 0.92, reach: 1.1 },
  { name: "noodle", h: 1.17, w: 0.82, skin: "#f1c7a4", hair: "#d9702a", face: "band", shirt: ["#f3c51c", "#6a2c86", "#ffffff"], art: 2, shorts: "#6a2c86", socks: "#f3c51c", gloves: "#ff5a3a", quick: 1.08, reach: 1.12 },
  { name: "gran", h: 0.94, w: 1.02, skin: "#efc6ac", hair: "#dcdfe6", face: "gran", shirt: ["#d8486a", "#7f1f45", "#ffe9c9"], art: 3, shorts: "#5b4a6e", socks: "#efe6d2", gloves: "#8fd0c0", quick: 1.22, reach: 1.12 },
];
const WALLMAN = { h: 0.97, w: 1.02, skin: "#c98a62", hair: "#24140d", face: "plain", shirt: ["#f3ead6", "#c9bda6", "#b8372c"], art: -1, shorts: "#b8372c", socks: "#f3ead6", gloves: null, quick: 1, reach: 1 };
class Man {
  constructor(look, x, z) { this.look = look; this.p = POSE.ready.slice(); this.x = x; this.z = z; this.want = "ready"; this.rate = 9; this.mood = "calm"; this.J = {}; this.off = 0; this.lift = 0; this.turn = 0; }
  go(dt) { const w = POSE[this.want], k = 1 - exp(-this.rate * dt); for (let i = 1; i < 13; i++) if (i !== 2) this.p[i] += (w[i] - this.p[i]) * k; }
  /** Where every joint is, in metres. */
  bones() {
    const p = this.p, h = this.look.h, J = this.J, hx = this.x + this.off, hy = p[1] * h + this.lift, r = p[2], a = r + p[3], T_ = 0.56 * h, sw = 0.225 * this.look.w, hw = 0.13 * this.look.w, up = [sin(a), cos(a)], sd = [cos(a), -sin(a)];
    J.hx = hx; J.hy = hy; J.nx = hx + up[0] * T_; J.ny = hy + up[1] * T_; J.a = a;
    const arm = 0.31 * h * this.look.reach, fore = 0.29 * h * this.look.reach, th = 0.44 * h, sh = 0.44 * h, limb = (x, y, A, B, l1, l2, k) => { const q = k[0] === "a" ? a : r, x1 = x + sin(A - q) * l1, y1 = y - cos(A - q) * l1, x2 = x1 + sin(B - q) * l2, y2 = y1 - cos(B - q) * l2; J[k + "x0"] = x; J[k + "y0"] = y; J[k + "x1"] = x1; J[k + "y1"] = y1; J[k + "x2"] = x2; J[k + "y2"] = y2; };
    const y0 = 0.93; limb(hx + up[0] * T_ * y0 - sd[0] * sw, hy + up[1] * T_ * y0 - sd[1] * sw, p[5], p[6], arm, fore, "aL"); limb(hx + up[0] * T_ * y0 + sd[0] * sw, hy + up[1] * T_ * y0 + sd[1] * sw, p[7], p[8], arm, fore, "aR");
    const s2 = [cos(r), -sin(r)]; limb(hx - s2[0] * hw, hy - s2[1] * hw, p[9], p[10], th, sh, "lL"); limb(hx + s2[0] * hw, hy + s2[1] * hw, p[11], p[12], th, sh, "lR");
    const ha = a + p[4]; J.ex = J.nx + sin(ha) * 0.2 * h; J.ey = J.ny + cos(ha) * 0.2 * h; J.ha = ha; return J;
  }
  draw() {
    const J = this.bones(), L = this.look, w = L.w, S = F / (this.z - cz); at(0, 0, this.z); const X0 = px, Y0 = py, X = (v) => X0 + v * S, Y = (v) => Y0 - v * S;
    const line = (k, i, j, c, wd) => { g.strokeStyle = c; g.lineWidth = wd * S; g.beginPath(); g.moveTo(X(J[k + "x" + i]), Y(J[k + "y" + i])); g.lineTo(X(J[k + "x" + j]), Y(J[k + "y" + j])); g.stroke(); };
    g.lineCap = "round"; g.lineJoin = "round"; const sk = hex(L.skin), dk = css(mix(sk, [30, 16, 40], 0.34)), [c1, c2, c3] = L.shirt;
    for (const k of ["lL", "lR"]) { const right = k === "lR"; line(k, 0, 1, right ? dk : L.skin, 0.155 * w); line(k, 1, 2, right ? css(mix(hex(L.socks), [20, 16, 50], 0.3)) : L.socks, 0.125 * w);
      const kx = J[k + "x1"], ky = J[k + "y1"], fx = J[k + "x2"], fy = J[k + "y2"], a = atan2(fx - kx, ky - fy); g.save(); g.translate(X(fx), Y(fy)); g.rotate(-a); g.fillStyle = "#15182a"; g.beginPath(); g.ellipse((right ? 0.05 : -0.05) * S, 0.035 * S, 0.125 * S, 0.065 * S, right ? 0.12 : -0.12, 0, 7); g.fill(); g.fillStyle = "#f2efe2"; g.fillRect((right ? -0.02 : -0.12) * S, 0.075 * S, 0.14 * S, 0.022 * S); g.restore(); g.fillStyle = css(mix(hex(L.socks), [255, 255, 255], 0.35)); g.beginPath(); g.arc(X(lerp(kx, fx, 0.16)), Y(lerp(ky, fy, 0.16)), 0.066 * w * S, 0, 7); g.fill(); }
    // shorts
    line("lL", 0, 1, L.shorts, 0); g.strokeStyle = L.shorts; g.lineWidth = 0.21 * w * S; g.beginPath(); for (const k of ["lL", "lR"]) { g.moveTo(X(J[k + "x0"]), Y(J[k + "y0"])); g.lineTo(X(lerp(J[k + "x0"], J[k + "x1"], 0.46)), Y(lerp(J[k + "y0"], J[k + "y1"], 0.46))); } g.stroke();
    // shirt, in its own frame so that the pattern goes with it
    const T_ = 0.56 * L.h; const arms = (k, front) => { const dark = k === "aR"; line(k, 0, 1, dark ? c2 : c1, 0.15 * w); line(k, 1, 2, dark ? css(mix(hex(c1), hex(c2), 0.55)) : c1, 0.125 * w); g.strokeStyle = c3; g.lineWidth = 0.13 * w * S; g.lineCap = "butt"; g.beginPath(); for (const u of [0.32, 0.62]) { const x = lerp(J[k + "x1"], J[k + "x2"], u), y = lerp(J[k + "y1"], J[k + "y2"], u), x2 = lerp(J[k + "x1"], J[k + "x2"], u + 0.12), y2 = lerp(J[k + "y1"], J[k + "y2"], u + 0.12); g.moveTo(X(x), Y(y)); g.lineTo(X(x2), Y(y2)); } g.stroke(); g.lineCap = "round"; };
    const behind = this.want !== "guard" && this.want !== "hold" && this.want !== "clap" && this.want !== "knees"; if (behind) { arms("aL"); arms("aR"); }
    g.save(); g.translate(X(J.hx), Y(J.hy)); g.rotate(J.a); const s = S; g.beginPath(); g.moveTo(-0.17 * w * s, 0.08 * s); g.lineTo(-0.2 * w * s, -0.25 * s); g.lineTo(-0.285 * w * s, -T_ * 0.93 * s); g.quadraticCurveTo(-0.2 * w * s, -T_ * 1.09 * s, -0.07 * s, -T_ * 1.08 * s); g.lineTo(0.07 * s, -T_ * 1.08 * s); g.quadraticCurveTo(0.2 * w * s, -T_ * 1.09 * s, 0.285 * w * s, -T_ * 0.93 * s); g.lineTo(0.2 * w * s, -0.25 * s); g.lineTo(0.17 * w * s, 0.08 * s); g.closePath(); g.fillStyle = c1; g.fill(); g.save(); g.clip();
    const u = s * w; if (L.art === 0) { g.strokeStyle = c2; g.lineWidth = 0.075 * u; for (let k = 0; k < 4; k++) { g.beginPath(); for (let i = 0; i <= 6; i++) g.lineTo((-0.36 + i * 0.12) * u, (-0.06 - k * 0.16 - (i & 1) * 0.1) * s); g.stroke(); } g.strokeStyle = c3; g.lineWidth = 0.02 * u; for (let k = 0; k < 4; k++) { g.beginPath(); for (let i = 0; i <= 6; i++) g.lineTo((-0.36 + i * 0.12) * u, (-0.005 - k * 0.16 - (i & 1) * 0.1) * s); g.stroke(); } }
    else if (L.art === 1) { g.fillStyle = c2; for (let k = 0; k < 9; k++) { const x = (((k * 37) % 10) / 10 - 0.5) * 0.6 * u, y = -(((k * 53) % 10) / 10) * 0.62 * s; g.save(); g.translate(x, y); g.rotate(k * 1.3); g.beginPath(); g.moveTo(0, -0.1 * u); g.lineTo(0.09 * u, 0.06 * u); g.lineTo(-0.09 * u, 0.06 * u); g.fill(); g.restore(); } g.fillStyle = c3; for (let k = 0; k < 6; k++) { g.beginPath(); g.arc((((k * 47 + 2) % 10) / 10 - 0.5) * 0.56 * u, -(((k * 29 + 3) % 10) / 10) * 0.6 * s, 0.032 * u, 0, 7); g.fill(); } }
    else if (L.art === 2) { g.fillStyle = c2; for (let i = 0; i < 6; i++) for (let j = 0; j < 7; j++) if ((i + j) & 1) g.fillRect((-0.33 + i * 0.11) * u, (-0.7 + j * 0.11) * s, 0.11 * u, 0.11 * s); g.fillStyle = c3; g.fillRect(-0.4 * u, -0.4 * s, 0.8 * u, 0.05 * s); }
    else if (L.art === 3) { g.strokeStyle = c2; g.lineWidth = 0.016 * u; for (let j = 0; j < 9; j++) { g.beginPath(); for (let i = 0; i <= 14; i++) g.lineTo((-0.35 + i * 0.05) * u, (0.02 - j * 0.075 + (i & 1) * 0.03) * s); g.stroke(); } g.fillStyle = c3; g.fillRect(-0.02 * u, -0.7 * s, 0.04 * u, 0.8 * s); for (let k = 0; k < 6; k++) { const x = (k & 1 ? 0.14 : -0.14) * u, y = (-0.1 - k * 0.09) * s; for (let a = 0; a < 5; a++) { g.beginPath(); g.arc(x + cos(a * 1.257) * 0.028 * u, y + sin(a * 1.257) * 0.028 * u, 0.02 * u, 0, 7); g.fill(); } } }
    else { g.fillStyle = c3; for (const y of [-0.62, -0.42, -0.22, -0.02]) g.fillRect(-0.4 * u, y * s, 0.8 * u, 0.1 * s); }
    g.fillStyle = "rgba(16,10,50,.26)"; g.beginPath(); g.moveTo(0.06 * u, 0.2 * s); g.quadraticCurveTo(0.12 * u, -0.3 * s, 0.1 * u, -0.8 * s); g.lineTo(0.5 * u, -0.8 * s); g.lineTo(0.5 * u, 0.2 * s); g.fill(); g.fillStyle = "rgba(255,255,240,.3)"; g.beginPath(); g.moveTo(-0.4 * u, -0.8 * s); g.lineTo(-0.22 * u, -0.8 * s); g.quadraticCurveTo(-0.12 * u, -0.3 * s, -0.16 * u, 0.2 * s); g.lineTo(-0.4 * u, 0.2 * s); g.fill(); g.restore();
    g.fillStyle = c2; g.beginPath(); g.ellipse(0, -T_ * 1.06 * s, 0.1 * s, 0.045 * s, 0, 0, 7); g.fill(); g.restore();
    if (!behind) { arms("aL"); arms("aR"); }
    this.head(X(J.ex), Y(J.ey), S * L.h, J.ha, dk);
    // the hands, which are the point of him
    for (const k of ["aL", "aR"]) { const ex = J[k + "x1"], ey = J[k + "y1"], x = J[k + "x2"], y = J[k + "y2"], a = atan2(x - ex, ey - y); g.save(); g.translate(X(x), Y(y)); g.rotate(PI - a); if (L.gloves) { g.scale(k === "aL" ? 1 : -1, 1); const q = 0.115 * S; g.fillStyle = L.gloves; g.beginPath(); g.roundRect(-q * 0.72, -q * 1.15, q * 1.44, q * 1.5, q * 0.4); g.fill(); g.lineWidth = q * 0.42; g.strokeStyle = L.gloves; g.beginPath(); for (let i = 0; i < 4; i++) { g.moveTo((-0.5 + i * 0.34) * q, -q * 0.9); g.lineTo((-0.68 + i * 0.45) * q, -q * (i === 0 || i === 3 ? 1.65 : 1.9)); } g.moveTo(q * 0.5, -q * 0.1); g.lineTo(q * 1.05, -q * 0.75); g.stroke(); g.fillStyle = c2; g.fillRect(-q * 0.72, q * 0.16, q * 1.44, q * 0.3); g.fillStyle = "rgba(20,20,60,.18)"; g.beginPath(); g.ellipse(0, -q * 0.4, q * 0.42, q * 0.5, 0, 0, 7); g.fill(); } else { g.fillStyle = L.skin; g.beginPath(); g.arc(0, 0, 0.07 * S, 0, 7); g.fill(); } g.restore(); }
    g.lineCap = "butt";
  }
  head(x, y, s, a, dk) {
    const L = this.look, r = 0.155 * s, m = this.mood; g.save(); g.translate(x, y); g.rotate(a); const look = clamp(this.turn, -1, 1) * r * 0.24;
    g.fillStyle = dk; g.fillRect(-r * 0.42, r * 0.5, r * 0.84, r * 0.9); if (L.face === "gran") { g.fillStyle = L.hair; g.beginPath(); g.arc(0, -r * 1.12, r * 0.5, 0, 7); g.arc(0, -r * 0.14, r * 1.08, 0, 7); g.fill(); }
    g.fillStyle = dk; g.beginPath(); g.ellipse(-r * 0.98, r * 0.1, r * 0.2, r * 0.28, 0, 0, 7); g.ellipse(r * 0.98, r * 0.1, r * 0.2, r * 0.28, 0, 0, 7); g.fill(); g.fillStyle = L.skin; g.beginPath(); g.ellipse(0, 0, r * 0.94, r * 1.1, 0, 0, 7); g.fill(); g.fillStyle = "rgba(40,14,50,.16)"; g.beginPath(); g.ellipse(r * 0.46, r * 0.08, r * 0.5, r * 0.96, 0, 0, 7); g.fill();
    g.fillStyle = L.hair; if (L.face === "tache" || L.face === "plain" || L.face === "beard") { g.beginPath(); g.moveTo(-r * 0.98, -r * 0.1); g.quadraticCurveTo(-r * 1.1, -r * 1.3, 0, -r * 1.24); g.quadraticCurveTo(r * 1.1, -r * 1.3, r * 0.98, -r * 0.1); g.quadraticCurveTo(r * 0.7, -r * 0.72, 0, -r * 0.62); g.quadraticCurveTo(-r * 0.7, -r * 0.72, -r * 0.98, -r * 0.1); g.fill(); }
    if (L.face === "band") { g.beginPath(); g.moveTo(-r * 1.02, r * 0.5); g.lineTo(-r * 1.08, -r * 0.4); g.quadraticCurveTo(-r * 0.9, -r * 1.7, 0, -r * 1.42); g.quadraticCurveTo(r * 0.9, -r * 1.7, r * 1.08, -r * 0.4); g.lineTo(r * 1.02, r * 0.5); g.lineTo(r * 0.84, -r * 0.3); g.lineTo(-r * 0.84, -r * 0.3); g.fill(); g.fillStyle = "#ff5a3a"; g.fillRect(-r * 1.0, -r * 0.66, r * 2, r * 0.32); }
    if (L.face === "gran") { g.beginPath(); g.moveTo(-r * 0.98, r * 0.05); g.quadraticCurveTo(-r * 0.9, -r * 1.14, 0, -r * 1.12); g.quadraticCurveTo(r * 0.9, -r * 1.14, r * 0.98, r * 0.05); g.quadraticCurveTo(r * 0.5, -r * 0.72, 0, -r * 0.62); g.quadraticCurveTo(-r * 0.5, -r * 0.72, -r * 0.98, r * 0.05); g.fill(); }
    if (L.face === "beard") { g.beginPath(); g.moveTo(-r * 0.96, r * 0.02); g.quadraticCurveTo(-r * 0.9, r * 1.5, 0, r * 1.52); g.quadraticCurveTo(r * 0.9, r * 1.5, r * 0.96, r * 0.02); g.quadraticCurveTo(r * 0.5, r * 0.42, 0, r * 0.36); g.quadraticCurveTo(-r * 0.5, r * 0.42, -r * 0.96, r * 0.02); g.fill(); }
    const wide = m === "shock" ? 1.5 : 1, ey = -r * 0.06; g.fillStyle = "#fff"; g.beginPath(); g.ellipse(look - r * 0.36, ey, r * 0.21, r * 0.2 * wide, 0, 0, 7); g.ellipse(look + r * 0.36, ey, r * 0.21, r * 0.2 * wide, 0, 0, 7); g.fill(); g.fillStyle = "#17101c"; const d = m === "shock" ? 0.09 : 0.125; g.beginPath(); g.arc(look * 1.5 - r * 0.36, ey + (m === "sad" ? r * 0.06 : 0), r * d, 0, 7); g.arc(look * 1.5 + r * 0.36, ey + (m === "sad" ? r * 0.06 : 0), r * d, 0, 7); g.fill();
    const b = m === "calm" ? 0.1 : m === "sad" || m === "shock" ? -0.16 : m === "glad" ? -0.05 : 0.18, by = -r * (m === "shock" ? 0.52 : 0.36); g.strokeStyle = L.face === "gran" ? "#b9bcc6" : L.hair; g.lineWidth = r * 0.15; g.beginPath(); g.moveTo(look - r * 0.62, by - b * r); g.lineTo(look - r * 0.14, by + b * r); g.moveTo(look + r * 0.62, by - b * r); g.lineTo(look + r * 0.14, by + b * r); g.stroke();
    if (L.face === "gran") { g.strokeStyle = "#2b2d52"; g.lineWidth = r * 0.09; g.beginPath(); g.arc(look - r * 0.36, ey, r * 0.3, 0, 7); g.moveTo(look + r * 0.66, ey); g.arc(look + r * 0.36, ey, r * 0.3, 0, 7); g.stroke(); }
    g.fillStyle = dk; g.beginPath(); g.ellipse(look, r * 0.24, r * 0.13, r * 0.16, 0, 0, 7); g.fill();
    g.fillStyle = "#4a1018"; g.beginPath(); if (m === "shock") g.ellipse(look, r * 0.66, r * 0.2, r * 0.28, 0, 0, 7); else if (m === "glad") { g.moveTo(look - r * 0.42, r * 0.46); g.quadraticCurveTo(look, r * 1.14, look + r * 0.42, r * 0.46); } else if (m === "sad") { g.ellipse(look, r * 0.76, r * 0.24, r * 0.14, 0, PI, 0); } else g.rect(look - r * 0.22, r * 0.62, r * 0.44, r * 0.07); g.fill(); if (m === "glad") { g.fillStyle = "#fff"; g.fillRect(look - r * 0.3, r * 0.48, r * 0.6, r * 0.12); }
    if (L.face === "tache") { g.fillStyle = L.hair; g.beginPath(); g.moveTo(look, r * 0.36); g.quadraticCurveTo(look - r * 0.5, r * 0.3, look - r * 0.74, r * 0.72); g.quadraticCurveTo(look - r * 0.3, r * 0.66, look, r * 0.54); g.quadraticCurveTo(look + r * 0.3, r * 0.66, look + r * 0.74, r * 0.72); g.quadraticCurveTo(look + r * 0.5, r * 0.3, look, r * 0.36); g.fill(); }
    g.restore();
  }
}

// ---- the one who takes it, seen from behind: a name and a number ----
const K = { t: 0, act: "wait", x: -1.5, z: 3.95, off: 0 };
const taper = (x0, y0, r0, x1, y1, r1, c) => { const a = atan2(y1 - y0, x1 - x0), nx = -sin(a), ny = cos(a); g.fillStyle = c; g.beginPath(); g.moveTo(x0 + nx * r0, y0 + ny * r0); g.lineTo(x1 + nx * r1, y1 + ny * r1); g.arc(x1, y1, r1, a + PI / 2, a - PI / 2, true); g.lineTo(x0 - nx * r0, y0 - ny * r0); g.arc(x0, y0, r0, a - PI / 2, a - PI * 1.5, true); g.fill(); };
const kicker = () => {
  if (K.off > 0.98) return; const c = cloth(me().color), run = K.act === "run" ? clamp(K.t / 0.2, 0, 1) : K.act === "gone" ? 1 : 0, br = sin(T * 1.9), sway = sin(T * 0.95) * 0.014 * (1 - run);
  const X = lerp(K.x, -0.62, run) + sway - K.off * 2.6, Z = lerp(K.z, 4.05, run); if (Z - cz < 0.9) return; shadows(X, Z, 1.6, 0.34, 0.15);
  at(X, 0, Z); g.save(); g.translate(px, py); const s = ps * 0.96; g.scale(s, s); const lean = lerp(0.0, -0.16, run) + sway * 2; const hipY = -0.94 + run * 0.05, kickA = K.act === "run" ? lerp(0, -0.95, smooth(0, 0.7, run)) + (run > 0.7 ? (run - 0.7) * 6.4 : 0) : K.act === "gone" ? 0.95 : 0;
  const SK = "#c98a62", SD = "#935a3e", sock = c.main, sockD = c.dark, short = "#f4efe2", shortD = "#c9c6d4";
  // legs: he stands on one, the other is loose
  const leg = (hx, a, b, dark) => { const kx = hx + sin(a) * 0.45, ky = hipY + cos(a) * 0.45, fx = kx + sin(b) * 0.44, fy = ky + cos(b) * 0.44; taper(hx, hipY, 0.1, kx, ky, 0.072, dark ? SD : SK); if (!dark) taper(hx - 0.03, hipY, 0.055, kx - 0.022, ky, 0.034, "#dfa27a"); taper(kx, ky + 0.03, 0.07, lerp(kx, fx, 0.4), lerp(ky, fy, 0.4), 0.077, dark ? sockD : sock); taper(lerp(kx, fx, 0.35), lerp(ky, fy, 0.35), 0.077, fx, fy, 0.045, dark ? sockD : sock); g.fillStyle = c.ink;  for (const u of [0.13, 0.22]) { const x = lerp(kx, fx, u), y = lerp(ky, fy, u); g.save(); g.translate(x, y); g.rotate(-b); g.fillRect(-0.072, -0.012, 0.144, 0.024); g.restore(); }  g.save(); g.translate(fx, fy); g.rotate(-b * 0.7); g.fillStyle = "#15182a"; g.beginPath(); g.moveTo(-0.055, -0.03); g.lineTo(0.055, -0.03); g.quadraticCurveTo(0.075, 0.05, 0.062, 0.075); g.lineTo(-0.062, 0.075); g.quadraticCurveTo(-0.075, 0.05, -0.055, -0.03); g.fill(); g.fillStyle = "#fdf9ec"; g.fillRect(-0.012, -0.02, 0.024, 0.08); g.fillStyle = c.light; g.fillRect(-0.062, 0.066, 0.124, 0.018); g.restore(); };
  leg(0.1, lerp(0.1, kickA, run > 0 ? 1 : 0), lerp(0.02, kickA * 1.5 - 0.1, run > 0 ? 1 : 0), true); leg(-0.09, lerp(-0.06, 0.12, run), lerp(-0.03, -0.06, run), false);
  // shorts
  g.fillStyle = short; g.beginPath(); g.moveTo(-0.185, hipY - 0.12); g.lineTo(0.185, hipY - 0.12); g.quadraticCurveTo(0.225, hipY + 0.06, 0.225 + kickA * 0.1, hipY + 0.24); g.lineTo(0.02 + kickA * 0.1, hipY + 0.25); g.lineTo(0, hipY + 0.1); g.lineTo(-0.02, hipY + 0.25); g.lineTo(-0.215, hipY + 0.23); g.quadraticCurveTo(-0.22, hipY + 0.05, -0.185, hipY - 0.12); g.fill(); g.fillStyle = shortD; g.beginPath(); g.moveTo(0.05, hipY - 0.1); g.lineTo(0.185, hipY - 0.12); g.quadraticCurveTo(0.225, hipY + 0.06, 0.225 + kickA * 0.1, hipY + 0.24); g.lineTo(0.02 + kickA * 0.1, hipY + 0.25); g.lineTo(0, hipY + 0.1); g.fill(); g.fillStyle = c.main; g.fillRect(-0.216, hipY + 0.17, 0.2, 0.022);
  g.save(); g.translate(0, hipY - 0.08); g.rotate(lean); const by = -0.5 - br * 0.004; // the back, from the waist up
  // arms: hands on the hips, or out for balance
  const arm = (e) => { const sx = e * 0.215, sy = by + 0.06, o = run, ex = sx + e * lerp(0.17, 0.26, o), ey = sy + lerp(0.22, e > 0 ? 0.1 : 0.02, o), hx = e * lerp(0.19, 0.62, o), hy = lerp(-0.02, by + (e > 0 ? 0.24 : -0.02), o), d = e > 0; taper(ex, ey, 0.05, hx, hy, 0.036, d ? SD : SK); g.fillStyle = d ? SD : SK; g.beginPath(); g.arc(hx, hy, 0.05, 0, 7); g.fill(); taper(sx, sy, 0.085, lerp(sx, ex, 0.78), lerp(sy, ey, 0.78), 0.07, d ? c.dark : c.main); taper(lerp(sx, ex, 0.75), lerp(sy, ey, 0.75), 0.056, ex, ey, 0.05, d ? SD : SK); g.strokeStyle = c.ink; g.lineWidth = 0.02; const a = atan2(ey - sy, ex - sx), mx = lerp(sx, ex, 0.82), my = lerp(sy, ey, 0.82); g.beginPath(); g.moveTo(mx - sin(a) * 0.066, my + cos(a) * 0.066); g.lineTo(mx + sin(a) * 0.066, my - cos(a) * 0.066); g.stroke(); };
  arm(-1); arm(1);
  g.beginPath(); g.moveTo(-0.19, 0.06); g.quadraticCurveTo(-0.17, -0.18, -0.255, by + 0.06); g.quadraticCurveTo(-0.25, by - 0.05, -0.085, by - 0.1); g.lineTo(0.085, by - 0.1); g.quadraticCurveTo(0.25, by - 0.05, 0.255, by + 0.06); g.quadraticCurveTo(0.17, -0.18, 0.19, 0.06); g.quadraticCurveTo(0, 0.1, -0.19, 0.06); g.fillStyle = c.main; g.fill(); g.save(); g.clip();
  g.fillStyle = c.dark; g.beginPath(); g.moveTo(0.09, by - 0.12); g.quadraticCurveTo(0.17, -0.2, 0.08, 0.12); g.lineTo(0.4, 0.12); g.lineTo(0.4, by - 0.12); g.fill(); g.fillStyle = c.light; g.beginPath(); g.moveTo(-0.3, by - 0.1); g.lineTo(-0.2, by - 0.08); g.quadraticCurveTo(-0.13, -0.2, -0.165, 0.1); g.lineTo(-0.3, 0.1); g.fill(); g.strokeStyle = c.dark; g.lineWidth = 0.012; g.beginPath(); g.moveTo(-0.17, -0.08); g.quadraticCurveTo(-0.08, -0.02, -0.02, -0.03); g.moveTo(-0.18, -0.02); g.quadraticCurveTo(-0.1, 0.03, -0.04, 0.02); g.moveTo(0.16, -0.12); g.quadraticCurveTo(0.1, -0.05, 0.03, -0.05); g.stroke(); g.restore();
  g.scale(1 / s, 1 / s); g.fillStyle = c.ink; g.textAlign = "center"; const nm = shirtName(s); g.font = nm.px + "px Anton"; g.fillText(nm.t, 0, (by + 0.045) * s); const no = String(pts); g.font = `${Math.round((no.length > 2 ? 0.24 : 0.31) * s)}px Anton`; g.fillText(no, 0, (by + 0.355) * s); g.scale(s, s);
  // head
  g.fillStyle = SD; g.beginPath(); g.moveTo(-0.055, by - 0.06); g.lineTo(-0.05, by - 0.2); g.lineTo(0.05, by - 0.2); g.lineTo(0.055, by - 0.06); g.fill(); g.fillStyle = c.ink; g.beginPath(); g.ellipse(0, by - 0.085, 0.088, 0.022, 0, 0, 7); g.fill(); const hx = sin(T * 0.7) * 0.008 * (1 - run); g.fillStyle = SK; g.beginPath(); g.ellipse(hx - 0.098, by - 0.24, 0.02, 0.032, 0, 0, 7); g.fill(); g.fillStyle = SD; g.beginPath(); g.ellipse(hx + 0.098, by - 0.24, 0.02, 0.032, 0, 0, 7); g.ellipse(hx, by - 0.23, 0.09, 0.105, 0, 0, 7); g.fill(); g.fillStyle = "#1f120e"; g.beginPath(); g.moveTo(hx - 0.098, by - 0.22); g.quadraticCurveTo(hx - 0.125, by - 0.4, hx, by - 0.392); g.quadraticCurveTo(hx + 0.125, by - 0.4, hx + 0.098, by - 0.22); g.quadraticCurveTo(hx + 0.08, by - 0.165, hx + 0.045, by - 0.17); g.quadraticCurveTo(hx, by - 0.15, hx - 0.045, by - 0.17); g.quadraticCurveTo(hx - 0.08, by - 0.165, hx - 0.098, by - 0.22); g.fill(); g.fillStyle = "rgba(190,214,255,.4)"; g.beginPath(); g.moveTo(hx - 0.1, by - 0.27); g.quadraticCurveTo(hx - 0.105, by - 0.385, hx - 0.01, by - 0.385); g.quadraticCurveTo(hx - 0.08, by - 0.36, hx - 0.1, by - 0.27); g.fill();
  g.restore(); g.restore(); g.globalAlpha = 1;
};
let sn = "", snv = { t: "", px: 20 }; const shirtName = (s) => { const k = me().name + (s | 0); if (k !== sn) { sn = k; let p = Math.round(0.105 * s); const n = (me().name || "PLAYER").toUpperCase(), w = 0.4 * s; g.font = p + "px Anton"; while (p > 0.06 * s && g.measureText(n).width > w) { p--; g.font = p + "px Anton"; } snv = { t: cut(n, g, w), px: p }; } return snv; };

// ---- ball ----
const BALL = (() => { const l = []; for (let f = 0; f < 12; f++) { const s = mk(128, 128), q = s.getContext("2d"), r = 62; q.translate(64, 64); q.beginPath(); q.arc(0, 0, r, 0, 7); q.fillStyle = "#fbfaf2"; q.fill(); q.save(); q.clip(); const a = (f / 12) * (PI * 2) / 3; q.fillStyle = "#1b2140";
  for (const [lat, lon] of [[0, 0], [1.1, 0.6], [1.1, 1.86], [1.1, 3.1], [1.1, 4.4], [1.1, 5.65], [-1.1, 0], [-1.1, 1.25], [-1.1, 2.5], [-1.1, 3.77], [-1.1, 5], [0, 2.1], [0, 4.2]]) { const x = cos(lat) * sin(lon), y = sin(lat), z = cos(lat) * cos(lon), y2 = y * cos(a) - z * sin(a), z2 = y * sin(a) + z * cos(a); if (z2 < -0.1) continue; const d = 0.31; q.beginPath(); for (let k = 0; k < 5; k++) { const t = (k / 5) * PI * 2 + 0.3, ux = cos(t) * d, uy = sin(t) * d; q.lineTo((x + ux * max(0.2, sqrt(max(0, 1 - x * x)))) * r, (y2 + uy * max(0.2, sqrt(max(0, 1 - y2 * y2)))) * r); } q.fill(); }
  const h = q.createRadialGradient(-22, -26, 6, 0, 0, 66); h.addColorStop(0, "rgba(255,255,255,.75)"); h.addColorStop(0.3, "rgba(255,255,255,0)"); h.addColorStop(0.72, "rgba(20,30,80,.12)"); h.addColorStop(1, "rgba(14,20,64,.6)"); q.fillStyle = h; q.fillRect(-64, -64, 128, 128); q.restore(); l.push(sizes(s)); } return l; })();
const ball = { x: 0, y: RAD, z: BZ, vx: 0, vy: 0, vz: 0, spin: 0, in: false, live: false, held: null, sq: 0, trail: [] };
const drawBall = () => {
  at(ball.x, 0, ball.z); const h = max(0, ball.y - RAD); if (ball.z < GZ + 2) shadows(ball.x, ball.z, 0.24, 0.15 / (1 + h * 0.4), 0.2 / (1 + h * 0.6), h * 0.7);
  if (ball.trail.length > 2) { g.lineCap = "round"; for (let i = 1; i < ball.trail.length; i++) { const p = ball.trail[i - 1], q = ball.trail[i]; if (p[2] - cz < 0.8) continue; at(p[0], p[1], p[2]); const x = px, y = py; at(q[0], q[1], q[2]); g.strokeStyle = shot.bend && abs(shot.bend) > 1.1 ? "rgba(255,214,90,.5)" : "rgba(255,255,255,.34)"; g.globalAlpha = i / ball.trail.length; g.lineWidth = RAD * 1.5 * ps * (i / ball.trail.length); g.beginPath(); g.moveTo(x, y); g.lineTo(px, py); g.stroke(); } g.globalAlpha = 1; g.lineCap = "butt"; }
  at(ball.x, ball.y, ball.z); const r = RAD * ps * 1.03, sq = ball.sq; g.save(); g.translate(px, py); g.rotate(ball.roll || 0); g.scale(1 + sq * 0.35, 1 - sq * 0.35); stamp(BALL[floor(((ball.spin % 1) + 1) % 1 * 12) % 12], -r, -r, r * 2, r * 2); g.restore();
};

// ---- the state of things ----
let T = 0, frame = 0, mode = "aim", modeT = 0, pts = 0, goals = 0, best = { name: "The gaffer", pts: 5 }, newBest = false, idle = 99, wind = 0, wet = false, slow = 1, shake = 0, barT = 0, men = [], wall = [], dog = null, shot = {}, habit = [], bits = [], botT = 1.2, ghost = null, lastWho = "", swipe = null, trailPts = [], result = null, camK = 0, zoomK = 0;
const keeperFor = (n) => LOOKS[n < 3 ? 0 : n < 6 ? 1 : n < 9 ? 2 : n < 13 ? 3 : (n * 7) % 4];
const setUp = (first) => {
  mode = "aim"; modeT = 0; Object.assign(ball, { x: 0, y: RAD, z: BZ, vx: 0, vy: 0, vz: 0, in: false, live: false, held: null, sq: 0, roll: 0 }); ball.trail.length = 0; K.act = "wait"; K.t = 0; ghost = null; swipe = null; result = null; barT = 0;
  const n = goals, look = keeperFor(n); men = n >= 7 && (n % 3 === 1 || n > 11) ? [new Man(look, -1.35, GZ - 0.35), new Man(LOOKS[(LOOKS.indexOf(look) + 1) % 4], 1.35, GZ - 0.35)] : [new Man(look, 0, GZ - 0.35)];
  for (const m of men) { m.home = m.x; m.side = men.length > 1 ? sign(m.x) : 0; m.act = "set"; m.t = 0; m.idea = rr(0.8, 1.8); m.sway = 0; }
  wall = []; if (n >= 3 && n % 4 === 3) { const s = R() < 0.5 ? -1 : 1, c = n > 8 ? 4 : 3; for (let i = 0; i < c; i++) { const m = new Man({ ...WALLMAN, skin: ["#e2a783", "#8b5638", "#c98a62", "#5e3a28"][i], hair: ["#33180e", "#120c0a", "#d9a441", "#120c0a"][i], h: [0.97, 1.02, 0.93, 1][i] }, s * (0.65 + i * 0.52), 9.6); m.want = "guard"; m.p = POSE.guard.slice(); m.mood = "sad"; m.ph = i; wall.push(m); } }
  wind = n >= 5 && n % 3 === 2 ? (R() < 0.5 ? -1 : 1) * rr(0.8, 1.5) : 0; wet = n > 1 ? R() < 0.3 : wet && !first; dog = n >= 4 && n % 4 === 0 ? { x: -8, dir: 1, t: 0, z: 10.6, wait: rr(0.6, 1.4), ph: 0, got: false } : null;
  if (!first) say.whistle(); for (let i = 0; i < 3; i++) flash();
};
const flash = () => { if (flashes.length < 26) { const s = SEATS[floor(R() * SEATS.length)]; flashes.push({ x: s[0], y: rowY(s[1]) - 18, t: 0.22, s: rr(16, 38) }); } };

// ---- sound ----
const AC = new AudioContext(), out = AC.createGain(), fx = AC.createGain(), wetD = AC.createDelay(), wetF = AC.createBiquadFilter(), wetG = AC.createGain();
out.gain.value = 0.6; fx.connect(out); out.connect(AC.destination); wetD.delayTime.value = 0.17; wetF.type = "lowpass"; wetF.frequency.value = 1700; wetG.gain.value = 0.36; wetD.connect(wetF); wetF.connect(wetG); wetG.connect(wetD); wetG.connect(out);
const NOISE = AC.createBuffer(1, 96000, 48000); { const d = NOISE.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; }
const tone = (type, f, t, len, vol, o = {}) => { const n = AC.createOscillator(), a = AC.createGain(); n.type = type; n.frequency.setValueAtTime(f, t); if (o.to) n.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || len)); a.gain.value = 0; a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(vol, t + (o.a || 0.004)); if (o.hold) a.gain.setValueAtTime(vol, t + o.hold); a.gain.exponentialRampToValueAtTime(0.0008, t + len); n.connect(a); let e = a; if (o.cut) { const l = AC.createBiquadFilter(); l.type = o.kind || "lowpass"; l.Q.value = o.q || 1; l.frequency.value = o.cut; a.connect(l); e = l; } e.connect(fx); if (o.wet) e.connect(wetD); n.start(t); n.stop(t + len + 0.03); return n; };
const hiss = (t, len, vol, f, o = {}) => { const n = AC.createBufferSource(), a = AC.createGain(), l = AC.createBiquadFilter(); n.buffer = NOISE; n.playbackRate.value = o.rate || 1; l.type = o.type || "bandpass"; l.Q.value = o.q || 0.8; l.frequency.setValueAtTime(f, t); if (o.to) l.frequency.exponentialRampToValueAtTime(o.to, t + len); a.gain.value = 0; a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(vol, t + (o.a || 0.004)); a.gain.exponentialRampToValueAtTime(0.0008, t + len); n.connect(l); l.connect(a); a.connect(fx); if (o.wet) a.connect(wetD); n.start(t, R()); n.stop(t + len + 0.03); };
const bedOf = (f, q, rate) => { const n = AC.createBufferSource(), l = AC.createBiquadFilter(), a = AC.createGain(); n.buffer = NOISE; n.loop = true; n.playbackRate.value = rate; l.type = "bandpass"; l.frequency.value = f; l.Q.value = q; a.gain.value = 0; n.connect(l); l.connect(a); a.connect(out); n.start(0, R()); return { l, a }; };
const murmur = bedOf(420, 0.7, 0.42), chatter = bedOf(1050, 0.9, 0.6), hz = (m) => 440 * pow(2, (m - 69) / 12);
let beat = 0, beatAt = 0.3;
const DRUM = [1, 0, 0, 2, 0, 2, 0, 0, 1, 0, 0, 2, 2, 0, 2, 0], SONG = [57, 0, 57, 60, 62, 0, 60, 0, 57, 0, 55, 0, 57, 0, 0, 0, 62, 0, 62, 64, 65, 0, 64, 0, 62, 0, 60, 0, 57, 0, 0, 0];
const music = () => { while (beatAt < AC.currentTime + 0.12) { const t = beatAt, b = beat % 16, lv = 0.45 + 0.55 * lull; if (DRUM[b] === 1) { tone("sine", 86, t, 0.3, 0.13 * lv, { to: 45 }); hiss(t, 0.05, 0.02 * lv, 900); } else if (DRUM[b] === 2) { hiss(t, 0.09, 0.05 * lv, 1500, { q: 0.7, wet: 1 }); hiss(t + 0.012, 0.07, 0.035 * lv, 2300, { q: 0.9 }); }
  const bar = floor(beat / 32) % 4, n = SONG[beat % 32]; if (bar < 2 && n) for (const d of [-9, 7]) { const v = tone("sawtooth", hz(n - 12) * pow(2, d / 1200), t, 0.34, 0.016 * lv, { a: 0.06, cut: 620, kind: "bandpass", q: 1.3, wet: 1 }); } beat++; beatAt += 0.158; } };
const say = {
  kick() { const t = AC.currentTime; tone("sine", 170, t, 0.17, 0.62, { to: 46 }); hiss(t, 0.05, 0.42, 1900, { q: 0.6 }); tone("triangle", 330, t, 0.05, 0.2, { to: 120 }); hiss(t + 0.03, 0.4, 0.12, 700, { to: 2200, a: 0.1 }); },
  net() { const t = AC.currentTime; hiss(t, 0.32, 0.26, 3000, { to: 1100, q: 0.7, a: 0.02 }); hiss(t + 0.05, 0.22, 0.12, 5200, { q: 1 }); },
  roar(k) { const t = AC.currentTime; hiss(t, 2.4 * k, 0.34, 640, { to: 520, q: 0.5, a: 0.16 }); hiss(t + 0.05, 1.9 * k, 0.2, 1300, { q: 0.7, a: 0.2, wet: 1 }); [57, 60, 64, 69].forEach((m, i) => { for (const d of [-11, 9]) tone("sawtooth", hz(m) * pow(2, d / 1200) * 0.94, t + i * 0.02, 1.5 * k, 0.025, { to: hz(m) * 1.02, glide: 0.35, a: 0.14, cut: 900, kind: "bandpass", q: 0.9, wet: 1 }); }); },
  groan() { const t = AC.currentTime; hiss(t, 1.3, 0.24, 560, { to: 260, q: 0.8, a: 0.1 }); for (const m of [55, 59, 62]) tone("sawtooth", hz(m), t, 1.1, 0.03, { to: hz(m - 7), a: 0.1, cut: 520, kind: "bandpass", q: 1, wet: 1 }); },
  ooh() { const t = AC.currentTime; hiss(t, 0.8, 0.18, 760, { to: 460, q: 1, a: 0.08 }); },
  clang() { const t = AC.currentTime; for (const [f, v, l] of [[523, 0.2, 1.3], [1187, 0.13, 0.9], [1893, 0.09, 0.6], [2750, 0.05, 0.35]]) tone("sine", f, t, l, v, { wet: 1 }); hiss(t, 0.05, 0.3, 2600); tone("sine", 140, t, 0.12, 0.3, { to: 70 }); },
  slap() { const t = AC.currentTime; hiss(t, 0.09, 0.5, 1100, { q: 0.6 }); tone("sine", 210, t, 0.12, 0.4, { to: 80 }); },
  whistle() { const t = AC.currentTime; for (const f of [2060, 2140]) { const n = tone("sine", f, t, 0.24, 0.035, { a: 0.01, hold: 0.17, wet: 1 }), l = AC.createOscillator(), a = AC.createGain(); l.frequency.value = 38; a.gain.value = 60; l.connect(a); a.connect(n.frequency); l.start(t); l.stop(t + 0.27); } },
  point(i) { const t = AC.currentTime; [72, 76, 79, 84].slice(0, 2 + i).forEach((m, j) => { tone("triangle", hz(m + min(goals, 12)), t + j * 0.07, 0.4, 0.13, { wet: 1 }); tone("sine", hz(m + 12 + min(goals, 12)), t + j * 0.07, 0.3, 0.05, { wet: 1 }); }); },
  bark() { const t = AC.currentTime; for (const d of [0, 0.19]) { tone("sawtooth", 430, t + d, 0.11, 0.17, { to: 210, cut: 1100, kind: "bandpass", q: 1.4, wet: 1 }); hiss(t + d, 0.07, 0.14, 900, { q: 1 }); } },
  tick() { const t = AC.currentTime; tone("triangle", 660, t, 0.05, 0.06); },
};

// ---- the shot ----
const goalBox = () => { at(-GW, 0, GZ); const x0 = px, y0 = py; at(GW, GH, GZ); return [x0, py, px, y0, ps]; };
/** What a swipe asks for: where, how hard, how bent. */
const read = (l) => {
  const a = l[0], b = l[l.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], len = hypot(dx, dy); if (len < 46 || dy > -26) return null;
  const secs = max(0.05, b[2] - a[2]), v = len / secs; let dev = 0; for (const p of l) { const d = ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / len; if (abs(d) > abs(dev)) dev = d; }
  const [x0, y0, x1, y1, s] = goalBox(); at(0, RAD, BZ); const bx = px, by = py; let X, Y; const far = b[1] < y1 + 6; if (far) { X = b[0]; Y = b[1]; } else { const h = clamp((v - 500) / 2300, 0.06, 1); Y = lerp(y1 - 0.16 * s, y0 + 0.24 * s, h); X = bx + (dx / dy) * (Y - by) + (a[0] - bx) * 0.1; }
  let tx = (X - 640) / s + cx, ty = max(RAD, (y1 - Y) / s); ty = min(ty, 4.2); tx = clamp(tx, -7, 7);
  // A little help at the edges: a hair wide is on the post, and in.
  if (abs(tx) > GW - RAD && abs(tx) < GW + 0.3) tx = sign(tx) * (GW - RAD * 0.9); if (ty > GH - RAD && ty < GH + 0.24) ty = GH - RAD * 0.85;
  return { tx, ty, time: lerp(0.94, 0.62, clamp((v - 500) / 2000, 0, 1)), bend: clamp((dev / len) * -12, -3.3, 3.3) * (abs(dev / len) < 0.045 ? 0 : 1) };
};
const shoot = (s) => {
  if (mode !== "aim" || !s) return; mode = "run"; modeT = 0; K.act = "run"; K.t = 0; shot = { ...s, t: 0, hit: 0, style: [] }; for (let i = 0; i < 14; i++) flash();
  if (wind) shot.tx += wind * 0.42;
};
const strike = () => {
  mode = "fly"; modeT = 0; ball.live = true; K.act = "gone"; K.t = 0; say.kick(); shake = 0.55; ball.sq = 1; for (let i = 0; i < 10; i++) bits.push({ k: "turf", x: rr(-0.12, 0.12), y: 0.03, z: BZ + rr(-0.1, 0.2), vx: rr(-1.4, 1.4), vy: rr(1, 3.4), vz: rr(-0.5, 2.6), r: R() * 6, vr: rr(-9, 9), s: rr(0.02, 0.05), c: pick(["#2f9a4e", "#14592f", "#6a5426"]), t: 1 });
  const side = shot.tx > 1.1 ? 2 : shot.tx < -1.1 ? 0 : 1, same = habit.filter((h) => h === side).length / max(3, habit.length); habit.push(side); if (habit.length > 5) habit.shift();
  for (const m of men) { // what each of them makes of it
    const lv = min(goals, 20) * 0.8, mine = !m.side || sign(shot.tx || m.side) === m.side || abs(shot.tx) < 0.5, know = clamp(-0.06 + lv * 0.044 + same * 0.3 * min(1, lv / 4), 0, 0.88) * (bot ? 0.7 : 1), sure = R() < know;
    let tx = shot.tx, ty = shot.ty, wait = clamp(0.44 - lv * 0.015, 0.2, 0.44) / m.look.quick;
    if (sure) { wait = rr(-0.04, 0.05); tx += rr(-0.3, 0.3); ty += rr(-0.25, 0.25); } else if (R() < 0.26 + lv * 0.014) { wait = rr(-0.05, 0.04); tx = (R() < 0.5 ? -1 : 1) * rr(1.4, 3); ty = rr(0.3, 1.9); } else { const e = max(0.12, 1.05 - lv * 0.06); if (abs(shot.bend) > 0.9) tx += shot.bend * rr(0.3, 0.75); tx += rr(-e, e) * 1.15; ty += rr(-e, e) * 0.75; }
    if (m.side && !mine) { tx = m.home + m.side * rr(0.2, 0.9); wait = 0.3; } m.plan = { tx: clamp(tx, m.side > 0 ? -0.5 : -3.5, m.side < 0 ? 0.5 : 3.5), ty: clamp(ty, 0.2, 2.3), wait: max(0, wait), go: false }; m.act = "read"; m.t = 0; }
  for (const w of wall) w.jump = rr(0.02, 0.12);
};
const finish = (what) => {
  if (mode === "over") return; mode = "over"; modeT = 0; result = what; const human = !bot;
  if (what === "goal") {
    let add = 1; const st = []; if (shot.bar) st.push([2, "CROSSBAR"]); else if (shot.post) st.push([2, "OFF THE POST"]); if (abs(shot.tx) > 2.55 && shot.ty > 1.55) st.push([1, "TOP CORNER"]); if (abs(shot.bend) > 1.5) st.push([1, "WHAT A BEND"]); for (const s of st) add += s[0]; goals++; pts += add; cheer = 1; tell(st.length ? `${st.map((s) => s[1]).join("  +  ")}   +${add}` : "GOAL   GOAL   GOAL", st.length ? "#ffd65a" : "#ffffff", 2.1); say.net(); say.roar(st.length ? 1.15 : 0.9); say.point(st.length); shake = 0.7; lull = 1; for (const m of men) { m.mood = m.t > 0.4 ? "shock" : "sad"; m.after = R() < 0.5 ? "knees" : "pound"; }
    for (let i = 0; i < 70; i++) bits.push({ k: "paper", x: rr(-7, 7), y: rr(3.4, 6.5), z: rr(9, 19), vx: rr(-1, 1), vy: rr(-0.6, 0.6), vz: rr(-0.6, 0.2), r: R() * 6, vr: rr(-7, 7), s: rr(0.045, 0.085), c: pick([cloth(me().color).main, "#fdf6e0", "#ffd65a", cloth(me().color).light]), t: 3 });
    if (pts > best.pts && human) { if (!newBest) { newBest = true; tell("NEW BEST   " + pts, "#ff7a3a", 2.4); } hotseat.score(me(), pts); best = { name: me().name || "Someone", pts }; }
  } else if (what === "dog") { tell("THE DOG HAS IT", "#ffd65a", 2.2); cheer = 0.6; say.roar(0.5); for (const m of men) m.mood = "glad"; }
  else { lull = 0.05; say.groan(); tell(what === "save" ? "SAVED" : what === "wall" ? "INTO THE WALL" : shot.ty > GH + 0.2 ? "OVER THE BAR" : "WIDE", "#ff6a4a", 2.4); for (const m of men) { m.mood = "glad"; m.after = R() < 0.5 ? "flex" : "yes"; } if (human && pts > 0) hotseat.score(me(), pts); }
};

// ---- hands ----
let bot = true;
const take = () => { idle = 0; if (bot) { bot = false; ghost = null; fadeT = 0; botT = 99; const goals0 = goals; pts = goals = 0; newBest = false; habit = []; if (mode !== "aim" || goals0) setUp(true); } };
addEventListener("pointerdown", (e) => { take(); swipe = [[e.clientX, e.clientY, T]]; });
addEventListener("pointermove", (e) => { if (!swipe) return; idle = 0; const l = swipe[swipe.length - 1]; if (hypot(e.clientX - l[0], e.clientY - l[1]) < 3) return; if (swipe.length < 90) swipe.push([e.clientX, e.clientY, T]); });
const letGo = () => { if (!swipe) return; const s = read(swipe); if (s) shoot(s); fadeTrail = swipe; fadeT = 0.4; swipe = null; };
addEventListener("pointerup", () => { idle = 0; letGo(); });
hotseat.on("join", () => { if (!bot) idle = 0; });
let fadeTrail = null, fadeT = 0;
hotseat.on("join", () => { tifo = 1.6; });

const manStep = (m, dt) => {
  m.t += dt;
  if (m.act === "set") { // he will not stand still, and now and then he gives himself away
    m.idea -= dt; if (m.idea < 0) { const n = goals; m.idea = rr(0.9, 1.9); m.want = pick(["ready", "ready", "ready", "tall", "pointL", "pointR", "clap", "wobble", "ready"]); m.swayTo = rr(-0.5, 0.5) * (m.want === "ready" ? 1 : 0.4); m.mood = m.want === "clap" || m.want === "wobble" ? "glad" : "keen"; if (m.want === "clap") say.tick(); }
    m.sway += ((m.swayTo || 0) - m.sway) * min(1, dt * 3.4); m.off = m.sway + sin(T * 5.2) * 0.05; m.lift = abs(sin(T * 5.2)) * 0.05; m.rate = 9; m.p[3] = m.sway * 0.22; m.turn = -m.sway * 1.4; if (m.want === "clap") { m.p[6] += sin(T * 24) * 0.08; m.p[8] -= sin(T * 24) * 0.08; } if (m.want === "wobble") m.off += sin(T * 18) * 0.05;
  } else if (m.act === "read") { m.lift *= 0.9; const p = m.plan; m.turn = clamp(ball.x, -1, 1); if (m.t > p.wait - 0.07 && !p.go) { m.want = "crouch"; m.rate = 24; } if (m.t > p.wait) { const x0 = m.x + m.off, dx = p.tx - x0, far = abs(dx); m.act = "dive"; m.t = 0; m.d = far < 0.5 ? null : { x0, dir: sign(dx), dx }; m.from = [x0, m.p[1] * m.look.h]; const rot = far < 0.5 ? 0 : clamp(atan2(far, max(0.12, p.ty - 0.28)), 0.35, 1.5) * sign(dx); m.rotTo = rot; const L = 1.36 * m.look.h * (0.5 + 0.5 * m.look.reach); const reach = clamp(far, 0, 2.55 + min(goals, 14) * 0.06 + 0.35 * m.look.reach); m.to = far < 0.5 ? [p.tx, p.ty > 1.5 ? 0.95 + (p.ty - 1.95) * 0.7 : 0.78] : [x0 + sign(dx) * max(0, reach - sin(abs(rot)) * L), max(0.3, p.ty - cos(rot) * L)]; m.dur = (0.2 + reach * 0.075) / m.look.quick; m.want = far < 0.5 ? (p.ty > 1.4 ? "stretch" : "hold") : "stretch"; m.rate = 17; } }
  else if (m.act === "dive") { const u = clamp(m.t / m.dur, 0, 1), e = 1 - (1 - u) * (1 - u); m.off = lerp(m.from[0], m.to[0], e) - m.x; m.baseY = lerp(m.from[1], m.to[1], sin(u * PI * 0.5)); m.p[2] += (m.rotTo - m.p[2]) * min(1, dt * 15); m.lift = m.baseY - m.p[1] * m.look.h; if (u >= 1 && m.t > m.dur + 0.06) { m.act = "fall"; m.vy = 0; m.fy = m.baseY; m.t = 0; m.vx = m.d ? m.d.dir * 1.7 : 0; } }
  else if (m.act === "fall") { m.vy -= 13 * dt; m.fy += m.vy * dt; const flat = m.d ? 0.17 : 0.72; if (m.fy < flat) { if (!m.down) { m.down = true; for (let i = 0; i < 6; i++) bits.push({ k: "turf", x: m.x + m.off + rr(-0.5, 0.5), y: 0.05, z: m.z - 0.2, vx: rr(-1, 1), vy: rr(0.6, 1.8), vz: rr(-1, 0), r: 0, vr: rr(-8, 8), s: rr(0.02, 0.05), c: pick(["#2f9a4e", "#14592f"]), t: 0.8 }); } m.fy = flat; m.vy = 0; m.vx *= 1 - dt * 6; } if (m.d) m.p[2] += (m.d.dir * 1.5 - m.p[2]) * min(1, dt * 12); m.off += m.vx * dt; m.off = clamp(m.x + m.off, -3.55, 3.55) - m.x; m.lift = m.fy - m.p[1] * m.look.h; if (mode === "over" && m.t > 0.32 && m.after) { m.act = "after"; m.t = 0; } }
  else if (m.act === "after") { // how he takes it
    m.rate = 8; if (m.after === "pound" && m.d) { m.want = "lie"; m.lift = 0.2 - m.p[1] * m.look.h; m.p[5] = -2.6 + max(0, sin(T * 13)) * 0.9; if (sin(T * 13) > 0.98 && R() < 0.5) hiss(AC.currentTime, 0.05, 0.05, 300); } else { const up = smooth(0, 0.4, m.t); m.p[2] *= 1 - min(1, dt * 8); m.want = m.after === "pound" ? "slump" : m.after; m.lift = lerp(m.lift, m.after === "knees" ? 0 : (m.after === "flex" || m.after === "yes") && m.t > 0.4 ? abs(sin(T * 7)) * 0.16 : 0, min(1, dt * 12)); m.turn = m.after === "flex" ? sin(T * 3) : 0; } }
  m.go(dt);
};
const reachOf = (m) => { const J = m.bones(); let d = 9; const seg = (x0, y0, x1, y1, r) => { const dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy || 1, t = clamp(((ball.x - x0) * dx + (ball.y - y0) * dy) / l, 0, 1); d = min(d, hypot(ball.x - x0 - dx * t, ball.y - y0 - dy * t) - r); }; seg(J.aLx1, J.aLy1, J.aLx2, J.aLy2, 0.15); seg(J.aRx1, J.aRy1, J.aRx2, J.aRy2, 0.15); seg(J.hx, J.hy, J.nx, J.ny, 0.19); seg(J.lLx0, J.lLy0, J.lLx2, J.lLy2, 0.07); seg(J.lRx0, J.lRy0, J.lRx2, J.lRy2, 0.07); seg(J.ex, J.ey, J.ex, J.ey, 0.15); return d - RAD; };

const sim = (real) => {
  T += real; idle += real; frame++; if (P[0].here === false) idle = max(idle, goals ? 4 : 99); if (!bot && idle > (goals ? 10 : 6.5) && mode === "aim") { if (pts > 0) hotseat.score(me(), pts); bot = true; botT = 0.8; newBest = false; habit = []; if (goals) { pts = goals = 0; setUp(true); } }
  const who = me().name + me().color; if (who !== lastWho) { lastWho = who; cards(); tifo = 1.8; } else if (tifoName !== who) cards();
  tifo = max(0, tifo - real * 0.36); cheer = max(0, cheer - real * 0.42); lull += (clamp(0.25 + goals * 0.07, 0, 0.9) - lull) * real * 0.5; sayT = max(0, sayT - real); barT = max(0, barT - real * 1.6); shake = max(0, shake - real * 2.4); fadeT = max(0, fadeT - real);
  // slower when it is close
  let want = 1; if (mode === "fly" && ball.z > GZ - 2.6 && ball.z < GZ) { let near = 9; for (const m of men) if (m.act === "dive") near = min(near, reachOf(m)); if (near < 0.75 || shot.post || shot.bar) want = 0.3; else want = 0.75; } slow += (want - slow) * min(1, real * (want < slow ? 22 : 6)); const dt = real * slow; modeT += real;
  if (bot && mode === "aim") { botT -= real; if (botT < 0 && !ghost && modeT > 0.9) { const c = R() < 0.72, s = R() < 0.5 ? -1 : 1, tx = c ? s * rr(2.3, 3.4) : rr(-2, 2) , ty = c ? rr(0.4, 2.25) : rr(0.3, 1.6); at(tx, ty, GZ); const ex = px, ey = py; at(0, RAD, BZ); ghost = { x0: px, y0: py - 6, x1: ex, y1: ey, b: R() < 0.55 ? rr(-120, 120) : 0, t: 0, l: [] }; } if (ghost) { ghost.t += real / 0.3; const u = min(1, ghost.t), e = u * u * (3 - 2 * u); const mx = lerp(ghost.x0, ghost.x1, e) + sin(e * PI) * ghost.b, my = lerp(ghost.y0, ghost.y1, e); ghost.l.push([mx, my, ghost.t * 0.3]); if (ghost.t >= 1) { const s = read(ghost.l); fadeTrail = ghost.l; fadeT = 0.4; ghost = null; botT = rr(0.5, 1.2); if (s) shoot(s); else botT = 0.2; } } }
  if (swipe && swipe.length > 3 && T - swipe[1][2] > 0.7) letGo();
  if (K.act === "run") { K.t += real; if (K.t > 0.17 && mode === "run") strike(); }
  if (K.act === "gone") { K.t += real; K.off = K.t < 0.08 ? 0 : min(1, K.off + real * 5.5); } else K.off *= 1 - min(1, real * 6.5);
  // the ball
  ball.sq *= 1 - min(1, real * 9);
  if (mode === "fly") {
    const s = shot; s.t += dt / s.time; const u = s.t, g_ = 6.2 * s.time * s.time; ball.trail.push([ball.x, ball.y, ball.z]); if (ball.trail.length > 12) ball.trail.shift(); ball.spin += dt * (2.4 + abs(s.bend)); ball.roll = (ball.roll || 0) + dt * s.bend * 3;
    const ox = ball.x, oy = ball.y; ball.z = lerp(BZ, GZ, u); ball.x = lerp(0, s.tx, u) + s.bend * 4 * u * (1 - u) * 0.42 * (1 + 0.35 * u); const lift = (s.ty - RAD) * u + 0.5 * g_ * u * (1 - u) * (s.ty < 0.5 ? 0.25 : 1); ball.y = max(RAD, RAD + lift); ball.vx = (ball.x - ox) / max(dt, 1e-3); ball.vy = (ball.y - oy) / max(dt, 1e-3);
    if (dog && !dog.got && abs(ball.z - dog.z) < 0.55 && abs(ball.x - dog.x) < 0.7 && ball.y < 1.0 + dog.up) { dog.got = true; ball.live = false; say.bark(); finish("dog"); }
    for (const w of wall) if (mode === "fly" && abs(ball.z - w.z) < 0.35 && !w.passed) { if (abs(ball.x - w.x) < 0.33 && ball.y < 1.86 * w.look.h + w.lift) { say.slap(); ball.vz = -5; ball.vx = rr(-2, 2); ball.vy = 2; ball.live = false; w.mood = "shock"; finish("wall"); } }
    if (mode === "fly") for (const m of men) if (abs(ball.z - m.z) < 0.4) { const d = reachOf(m); m.close = min(m.close ?? 9, d); if (d < 0.0 && m.plan) { say.slap(); m.mood = "glad"; m.act === "read" && (m.act = "after"); const clean = d < -0.11 && m.act === "dive"; if (clean) { ball.held = m; } else { ball.vz = -rr(3, 6); ball.vx = (ball.x - (m.x + m.off)) * 3 + rr(-2, 2); ball.vy = rr(1.5, 4); } ball.live = false; slow = 0.3; shake = 0.4; for (let i = 0; i < 8; i++) bits.push({ k: "turf", x: ball.x, y: ball.y, z: ball.z - 0.1, vx: rr(-2, 2), vy: rr(-1, 2.6), vz: rr(-2, 0), r: 0, vr: 0, s: 0.025, c: "#eaf3ff", t: 0.5 }); finish("save"); break; } }
    if (mode === "fly" && s.t >= 0.985 && !s.checked) { s.checked = true; const ax_ = abs(s.tx), inX = ax_ < GW - RAD * 0.3, inY = s.ty < GH - RAD * 0.3; if (inX && inY) { if (ax_ > GW - RAD * 1.6) { s.post = true; say.clang(); barT = 1; } else if (s.ty > GH - RAD * 1.6) { s.bar = true; say.clang(); barT = 1; } ball.in = true; netAwake = 4; ball.vz = 11 / s.time * (s.post || s.bar ? 0.55 : 0.9); ball.vx = (s.tx - s.bend * 1.4) / s.time * 0.5 * (s.post ? -0.4 : 1); ball.vy = s.bar ? -5 : ball.vy * 0.5; finish("goal"); } else { if ((ax_ < GW + 0.24 && s.ty < GH) || (inX && s.ty < GH + 0.3)) { say.clang(); say.ooh(); barT = 1; ball.vz = -6; ball.vx = -sign(s.tx) * 1.5; ball.vy = 1; } else { ball.vz = 14; } ball.live = false; finish("miss"); } }
  } else if (mode === "over") {
    if (ball.trail.length) ball.trail.shift();
    if (ball.held) { const J = ball.held.bones(); ball.x = (J.aLx2 + J.aRx2) / 2; ball.y = (J.aLy2 + J.aRy2) / 2; ball.z = ball.held.z - 0.12; }
    else if (dog && dog.got) { ball.x = dog.x + dog.dir * 0.62; ball.y = 0.62 + dog.up; ball.z = dog.z; }
    else { ball.vy -= 9.8 * dt; ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.z += ball.vz * dt; ball.spin += dt * 1.2; if (ball.y < RAD) { ball.y = RAD; ball.vy *= -0.5; ball.vx *= 0.86; ball.vz *= 0.9; } if (ball.in) { if (ball.z > GZ + 1.9) { ball.vz -= (ball.z - GZ - 1.75) * 150 * dt; ball.vz *= 1 - 5 * dt; ball.vx *= 1 - 3 * dt; } ball.x = clamp(ball.x, -GW + 0.2, GW - 0.2); if (ball.y > 2.2) ball.vy = min(ball.vy, 0); ball.vz = max(ball.vz, ball.z < GZ + 0.7 ? 0 : -3); } }
    const long = result === "goal" ? 1.75 : result === "dog" ? 2.1 : 2.6; if (modeT > long) { if (result !== "goal" && result !== "dog") { pts = goals = 0; newBest = false; habit = []; } setUp(); }
  }
  netStep(dt); for (const m of men) manStep(m, dt);
  for (const w of wall) { w.t = (w.t || 0) + dt; if (w.jump !== undefined) { w.jt = (w.jt || 0) + dt; const u = clamp((w.jt - w.jump) / 0.62, 0, 1); w.lift = sin(u * PI) * 0.42; } else { w.off = sin(T * 2.2 + w.ph) * 0.02; w.p[4] = sin(T * 1.7 + w.ph * 2) * 0.12; w.turn = sin(T * 0.9 + w.ph) * 0.8; } }
  if (dog) { dog.t += dt; dog.wait -= dt; if (dog.wait < 0) { dog.x += dog.dir * dt * (dog.got ? 5.4 : 3.7); dog.ph += dt * 13; if (!dog.barked && dog.x > -5) { dog.barked = true; say.bark(); } if (!dog.got && abs(dog.x) > 8.6) { dog.dir *= -1; dog.wait = rr(0.4, 1.3); } } dog.up = dog.wait < 0 ? abs(sin(dog.ph * 0.5)) * 0.16 : 0; }
  for (const b of bits) { b.t -= dt; if (b.k === "paper") { b.vy = max(-1.15, b.vy - 1.6 * dt); b.vx += (sin(T * 4 + b.r) * 2.4 + wind * 2) * dt; } else b.vy -= 9 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.r += b.vr * dt; if (b.y < 0.02) { b.y = 0.02; b.vy = 0; b.vx *= 0.8; b.vz *= 0.8; b.vr *= 0.7; } } if (bits.length) bits = bits.filter((b) => b.t > 0); if (bits.length > 190) bits.splice(0, bits.length - 190);
  for (const f of flares) if (R() < real * 7) puffs.push({ x: f.x + rr(-6, 6), y: f.y - 8, s: rr(24, 40), t: 2.8, vx: rr(-6, 6), red: 1 }); for (const p of puffs) { p.t -= real; p.y -= real * 40; p.x += (p.vx + wind * 30 + 7) * real; p.s += real * 58; } if (puffs.length && puffs[0].t < 0) puffs = puffs.filter((p) => p.t > 0);
  if (R() < real * (1.2 + goals * 0.4 + cheer * 22)) flash();
  // the eye goes after the ball, and comes back
  const close = mode === "fly" ? smooth(BZ, GZ, ball.z) : mode === "over" ? 1 : 0; camK += (close - camK) * min(1, real * (mode === "over" || mode === "fly" ? 5.5 : 5)); zoomK += ((slow < 0.5 ? 1 : 0) - zoomK) * min(1, real * 8); cz = camK * 4.6; const tx = mode === "fly" || mode === "over" ? clamp(ball.x, -3, 3) * 0.34 : (P[0].left ? -0.05 : 0); cx += (tx * camK - cx) * min(1, real * 6); cy = 0.76 + camK * 0.36; F = F0 * (1 + zoomK * 0.1); HY = HY0 + camK * 14 + (shake ? sin(T * 83) * shake * 7 : 0);
  music(); const t = AC.currentTime; murmur.a.gain.setTargetAtTime(0.075 + lull * 0.06 + cheer * 0.12, t, 0.2); chatter.a.gain.setTargetAtTime(0.018 + lull * 0.022 + cheer * 0.07 + (0.5 + 0.5 * sin(T * 0.7)) * 0.008, t, 0.25);
};

// ---- the picture ----
const beast = () => { const d = dog, s0 = F / (d.z - cz); at(d.x, 0, d.z); if (px < -160 || px > W + 160) return; shadows(d.x, d.z, 0.6, 0.5, 0.16, d.up); at(d.x, d.up, d.z); g.save(); g.translate(px, py); g.scale(d.dir * s0, s0); const run = d.wait < 0, a = sin(d.ph), b = cos(d.ph); g.lineCap = "round"; const leg = (x, q, c) => { g.strokeStyle = c; g.lineWidth = 0.075; g.beginPath(); g.moveTo(x, -0.34); g.lineTo(x + q * 0.12, -0.18); g.lineTo(x + q * 0.24 - 0.03, -0.015 - max(0, -q) * 0.08); g.stroke(); }; leg(-0.27, run ? b : 0, "#7a4a2a"); leg(0.27, run ? a : 0, "#7a4a2a");
  g.strokeStyle = "#f1e6d0"; g.lineWidth = 0.06; g.beginPath(); g.moveTo(-0.36, -0.46); g.quadraticCurveTo(-0.56, -0.56, -0.5 + sin(T * 20) * 0.06, -0.72); g.stroke(); g.save(); g.rotate(run ? a * 0.07 : 0); g.fillStyle = "#f1e6d0"; g.beginPath(); g.ellipse(0, -0.42, 0.4, 0.155, 0, 0, 7); g.fill(); g.fillStyle = "#a9683a"; g.beginPath(); g.ellipse(-0.1, -0.47, 0.19, 0.115, 0.1, 0, 7); g.fill(); g.fillStyle = "#f1e6d0"; g.beginPath(); g.moveTo(0.24, -0.52); g.lineTo(0.5, -0.74); g.lineTo(0.5, -0.52); g.lineTo(0.34, -0.34); g.fill(); g.fillStyle = "#a9683a"; g.beginPath(); g.ellipse(0.5, -0.68, 0.135, 0.115, 0, 0, 7); g.fill(); g.fillStyle = "#f1e6d0"; g.beginPath(); g.ellipse(0.62, -0.64, 0.11, 0.06, 0.15, 0, 7); g.fill(); g.fillStyle = "#191320"; g.beginPath(); g.arc(0.72, -0.655, 0.028, 0, 7); g.arc(0.535, -0.71, 0.02, 0, 7); g.fill(); g.fillStyle = "#6e3f22"; g.beginPath(); g.ellipse(0.42, -0.66 + a * 0.03, 0.06, 0.13, 0.5 + a * 0.3, 0, 7); g.fill(); if (!d.got) { g.fillStyle = "#e8586a"; g.beginPath(); g.ellipse(0.64, -0.56, 0.03, 0.06, 0.2, 0, 7); g.fill(); } g.fillStyle = "#c8402c"; g.fillRect(0.34, -0.6, 0.05, 0.2); g.restore(); leg(-0.31, run ? -b : 0, "#f1e6d0"); leg(0.23, run ? -a : 0, "#f1e6d0"); g.restore(); g.lineCap = "butt"; };
const chalk = (l, a) => { if (l.length < 2) return; g.lineCap = "round"; g.lineJoin = "round"; for (const [w, c, k] of [[15, "rgba(255,255,255,.16)", 1], [6, "#fffdf2", 0.95]]) { g.globalAlpha = a * k; g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(l[0][0], l[0][1]); for (let i = 1; i < l.length; i++) g.lineTo(l[i][0], l[i][1]); g.stroke(); } const n = l.length, e = l[n - 1], p = l[max(0, n - 5)], q = atan2(e[1] - p[1], e[0] - p[0]); g.lineWidth = 6; g.beginPath(); g.moveTo(e[0] + cos(q + 2.5) * 26, e[1] + sin(q + 2.5) * 26); g.lineTo(e[0], e[1]); g.lineTo(e[0] + cos(q - 2.5) * 26, e[1] + sin(q - 2.5) * 26); g.stroke(); g.globalAlpha = 1; g.lineCap = "butt"; };
const flagsUp = () => { for (const e of [-1, 1]) { const x = e * 6.2; at(x, 0, GZ + 0.2); const X = px, Y = py, s = ps; g.strokeStyle = "#f4f1e4"; g.lineWidth = 0.05 * s; g.beginPath(); g.moveTo(X, Y); g.lineTo(X, Y - 1.5 * s); g.stroke(); const w = wind || 0.25, L = 0.55 * s * (0.55 + min(0.45, abs(w) * 0.4)), d = sign(w), dr = (1 - min(1, abs(w))) * 0.3 * s; g.fillStyle = cloth(me().color).main; g.beginPath(); g.moveTo(X, Y - 1.5 * s); for (let i = 1; i <= 5; i++) g.lineTo(X + d * L * i / 5, Y - 1.5 * s + dr * i / 5 + sin(T * (6 + abs(w) * 9) - i * 1.1) * 0.05 * s); for (let i = 5; i >= 0; i--) g.lineTo(X + d * L * i / 5, Y - 1.14 * s + dr * i / 5 + sin(T * (6 + abs(w) * 9) - i * 1.1) * 0.05 * s); g.fill(); } };
const draw = () => {
  drawStand(); hoard(); pitch(); flagsUp(); net();
  for (const m of men) shadows(m.x + m.off, m.z, 1.5, 0.36, 0.16, max(0, m.lift));
  const inside = ball.in && ball.z > GZ; if (inside) { drawBall(); }
  posts(); const front = !inside && ball.z < GZ - 0.35; if (!inside && !front && !ball.held) drawBall(); for (const m of men) m.draw(); if (!inside && (front || ball.held)) { if (ball.z > 10.6 || ball.held) drawBall(); }
  if (dog && dog.z >= 9.6) beast(); if (wall.length) { for (const w of wall) shadows(w.x + w.off, w.z, 1.5, 0.34, 0.16, w.lift); for (const w of wall) w.draw(); }
  if (front && ball.z <= 10.6 && !ball.held) drawBall();
  for (const b of bits) { const z = b.z - cz; if (z < 0.6) continue; at(b.x, b.y, b.z); const r = b.s * ps; if (r < 0.7 || px < -20 || px > W + 20) continue; g.save(); g.translate(px, py); g.rotate(b.r); if (b.k === "paper") g.scale(1, max(0.2, abs(cos(b.r * 1.6)))); g.globalAlpha = min(1, b.t * 2); g.fillStyle = b.c; g.fillRect(-r, -r * 0.6, r * 2, r * 1.2); g.restore(); } g.globalAlpha = 1;
  kicker();
  if (swipe) chalk(swipe, 0.9); if (ghost) { chalk(ghost.l, 0.75); const e = ghost.l[ghost.l.length - 1]; if (e) hand(e[0], e[1]); } else if (bot && mode === "aim" && modeT > 0.5) { at(0, RAD, BZ); hand(px + 14, py + 10 + sin(T * 5) * 5); } if (fadeT > 0 && fadeTrail) chalk(fadeTrail, fadeT * 1.6);
  if (wet) { g.strokeStyle = "rgba(206,222,255,.26)"; g.lineWidth = 1.3; g.beginPath(); const sl = 6 + wind * 26; for (let i = 0; i < 74; i++) { const x = rr(-40, W + 40), y = rr(-20, H), l = rr(16, 46); g.moveTo(x, y); g.lineTo(x + sl * l / 60, y + l); } g.stroke(); }
  g.drawImage(VIG, 0, 0);
};
const hand = (x, y) => { g.save(); g.translate(x, y); g.rotate(-0.32); g.fillStyle = "#fffdf2"; g.strokeStyle = "#141a30"; g.lineWidth = 4; g.lineJoin = "round"; g.beginPath(); g.roundRect(-9, -6, 18, 46, 9); g.fill(); g.stroke(); g.beginPath(); g.roundRect(-14, 28, 46, 40, 13); g.fill(); g.stroke(); g.fillRect(-6, 20, 12, 26); g.beginPath(); for (const i of [11, 21]) { g.moveTo(i, 30); g.lineTo(i, 44); } g.stroke(); g.restore(); };

lastWho = me().name + me().color; cards(); setUp(true); for (let i = 0; i < 30; i++) sim(1 / 30); modeT = 0; tifo = 1.8;
let half = 0, old = performance.now();
const tick = (now) => { requestAnimationFrame(tick); const dt = min(0.05, max(0, (now - old) / 1000)); old = now; sim(dt); if ((half ^= 1) === 0) draw(); };
draw(); requestAnimationFrame(tick);
})();
