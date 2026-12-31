/* @name Night Shift
   @hint Weave through, don't crash
   @players 1
   @controls pad mouse
   @a Boost
   @left Left
   @right Right */
(() => {
"use strict";
const cv = hotseat.canvas, g = hotseat.ctx, W = 1280, H = 720, PI = Math.PI;
const { sin, cos, min, max, abs, floor, sqrt, exp, pow, atan2 } = Math;
const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const R = Math.random, rr = (a, b) => a + R() * (b - a), pick = (l) => l[floor(R() * l.length)];
// The city is the same every night: it has a seed of its own.
let seed = 7;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296), seed / 4294967296), rn = (a, b) => a + rnd() * (b - a), rp = (l) => l[floor(rnd() * l.length)];

// ---- colour ----
const hex = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c, a) => (a === undefined ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`);
const lum = (c) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;
const SODIUM = hex("#ff9a3c");
/** Every matter there is: by night, at dawn. Fogged with distance in FOGS steps, a few of them worked out anew every frame. */
const FOGS = 26, MATS = [], LUT = [];
const mat = (n, d) => (MATS.push([hex(n), hex(d)]), LUT.push(new Array(FOGS).fill("#000")), MATS.length - 1);
const ROAD = mat("#12181b", "#4d5a61"), PAVE = mat("#262724", "#80857f"), PAVE2 = mat("#1f211f", "#777c78"), KERB = mat("#5a5042", "#b5ada0"), LINE = mat("#a79a80", "#d9d6cb"), YARD = mat("#0c1012", "#55605f");
const POLE = mat("#0b0e0f", "#39444a"), STEEL = mat("#1c2628", "#5b6a70"), STEEL2 = mat("#2d3a3a", "#76868a"), WINDOW = mat("#0a1214", "#7f97a3"), WATER = mat("#0a1518", "#76909a"), LEAF = mat("#121a13", "#4b5b45"), TILE = mat("#9a5a24", "#9a5a24"), TILE2 = mat("#7d4719", "#7d4719"), TILE3 = mat("#2b1a0e", "#2b1a0e"), TILE4 = mat("#c98a4a", "#c98a4a"), CEIL = mat("#1a110a", "#1a110a");
const WALLS = [["#2b1a16", "#80594a"], ["#2c2a23", "#a89c86"], ["#14282a", "#587a7a"], ["#22262a", "#8a9094"], ["#38281a", "#ad8350"], ["#1a1a20", "#5c6270"], ["#301d22", "#8f5f62"]].map(([a, b]) => {
  const n = hex(a), d = hex(b), up = css, h = (c) => "#" + c.map((v) => (clamp(v, 0, 255) | 0).toString(16).padStart(2, "0")).join("");
  return { dark: mat(h(mix(n, [4, 8, 10], 0.42)), h(mix(d, [120, 140, 155], 0.25))), lit: mat(h([n[0] * 1.5 + 46, n[1] * 1.45 + 24, n[2] * 1.2 + 6]), b), end: mat(h(mix(n, [5, 10, 13], 0.62)), h(mix(d, [60, 74, 88], 0.45))), trim: mat(h([n[0] * 1.6 + 26, n[1] * 1.6 + 20, n[2] * 1.5 + 14]), h(mix(d, [235, 225, 210], 0.4))) };
});
let dawn = 0, fogNight = hex("#3d2b1c"), fogDawn = hex("#dcb494"), fogNow = [61, 43, 28], fogTo = fogNight.slice(), fogK = 1 / 150, fogKTo = 1 / 150, turn = 0;
const bakeMat = (m) => {
  const c = mix(MATS[m][0], MATS[m][1], dawn * 0.92), l = LUT[m];
  for (let i = 0; i < FOGS; i++) { const t = i / (FOGS - 1); l[i] = css(mix(c, fogNow, t * 0.97)); }
};
const fogAt = (z) => { const v = ((1 - exp(-z * fogK)) * FOGS) | 0; return v > FOGS - 1 ? FOGS - 1 : v < 0 ? 0 : v; };

// ---- light, baked ----
// Drawn as large as they are, never stretched: that is what makes a street full of them cheap.
const GLOW = {}, STREAK = {}, SPILL = {}, GR = [], SW_ = [4, 6, 8, 11, 15, 21, 29, 40, 56, 78], PW = [24, 40, 64, 100, 150, 220, 320];
for (let r = 6; r < 175; r *= 1.19) GR.push(r | 0);
const LIGHTS = { sodium: "#ff9638", red: "#ff2a16", white: "#ffe9c4", shop: "#ffd08a", cool: "#cfe9d6", green: "#2df08c", blue: "#3b7bff", pink: "#ff5a7a", amber: "#ffb000" };
const ROUGH = Array.from({ length: 240 }, () => 0.55 + 0.45 * R());
for (const k in LIGHTS) {
  const c = hex(LIGHTS[k]), hot = mix(c, [255, 255, 255], 0.6);
  GLOW[k] = GR.map((d) => { if (d > 95 && "green blue pink amber cool".includes(k)) d = 95; const s = mk(d * 2, d * 2), q = s.getContext("2d"), r = q.createRadialGradient(d, d, 0, d, d, d); r.addColorStop(0, css(hot, 0.95)); r.addColorStop(0.06, css(mix(c, hot, 0.4), 0.62)); r.addColorStop(0.18, css(c, 0.27)); r.addColorStop(0.45, css(c, 0.085)); r.addColorStop(1, css(c, 0)); q.fillStyle = r; q.fillRect(0, 0, d * 2, d * 2); return s; });
  // What a light leaves on wet asphalt: long and soft, brightest where the mirror would have it, combed by the grain of the road.
  STREAK[k] = [0, 1].map((v) => {
    const big = mk(156, 520), q = big.getContext("2d"); let wob = 0, ev = 1;
    for (let y = 0; y < 520; y += 4) {
      const t = y / 520; wob = wob * 0.7 + rr(-3.4, 3.4) * (0.4 + t); ev = ev * 0.45 + rr(0.34, 1) * 0.55; const a = smooth(0, 0.13, t) * pow(1 - t, 1.5) * ev * (R() < 0.07 ? 0.5 : 1), w = 74 * (0.62 + 0.38 * ev), x = 78 + wob, r = q.createLinearGradient(x - w, 0, x + w, 0);
      r.addColorStop(0, css(c, 0)); r.addColorStop(0.24, css(c, a * 0.14)); r.addColorStop(0.4, css(c, a * 0.55)); r.addColorStop(0.5, css(mix(c, hot, 0.55 * (1 - t)), a)); r.addColorStop(0.6, css(c, a * 0.55)); r.addColorStop(0.76, css(c, a * 0.14)); r.addColorStop(1, css(c, 0)); q.fillStyle = r; q.fillRect(0, y, 156, 4);
    }
    return SW_.map((w) => { const h = min(520, w * 13), s = mk(w * 2, h); s.getContext("2d").drawImage(big, 0, 0, 156, 520, 0, 0, w * 2, h); return s; });
  });
  if ("sodium shop cool blue amber".includes(k)) SPILL[k] = PW.map((w) => { const h = min(300, (w * 1.1) | 0), s = mk(w, h), q = s.getContext("2d"), st = max(2, (h / 60) | 0); for (let y = 0; y < h; y += st) { const t = y / h, a = pow(1 - t, 1.6) * 0.82 * (0.6 + 0.4 * R()), e = 0.14 + 0.05 * R(), r = q.createLinearGradient(0, 0, w, 0); r.addColorStop(0, css(c, 0)); r.addColorStop(e, css(c, a * 0.8)); r.addColorStop(0.5, css(c, a)); r.addColorStop(1 - e, css(c, a * 0.8)); r.addColorStop(1, css(c, 0)); q.fillStyle = r; q.fillRect(0, y, w, st); } return s; });
}
const size = (l, v) => { let i = 0; while (i < l.length - 1 && l[i + 1] <= v) i++; return i; };
/** The same picture ever smaller, each half as large again. */
const sizes = (s) => { const l = [s]; while (min(l[0].width, l[0].height) > 6 && l.length < 7) { const p = l[0], n = mk(max(1, (p.width * 0.66) | 0), max(1, (p.height * 0.66) | 0)); n.getContext("2d").drawImage(p, 0, 0, p.width, p.height, 0, 0, n.width, n.height); l.unshift(n); } return l; };
const stamp = (l, x, y, w, h) => { let i = 0; while (i < l.length - 1 && l[i].width < w) i++; g.drawImage(l[i], x, y, w, h); };
const noise = (w, h, oct, seed_ = 0) => { // soft clouds, out of small random pictures drawn large
  const out = mk(w, h), q = out.getContext("2d");
  for (const [n, a] of oct) { const s = mk(n, max(2, (n * h) / w | 0)), z = s.getContext("2d"); for (let y = 0; y < s.height; y++) for (let x = 0; x < n; x++) { const v = R(); z.fillStyle = `rgba(255,255,255,${(v * v).toFixed(2)})`; z.fillRect(x, y, 1, 1); } q.globalAlpha = a; q.drawImage(s, 0, 0, s.width, s.height, 0, 0, w, h); }
  return out;
};
const tint = (c, col) => { const q = c.getContext("2d"); q.globalCompositeOperation = "source-in"; q.fillStyle = col; q.fillRect(0, 0, c.width, c.height); q.globalCompositeOperation = "source-over"; return c; };

// ---- the far city ----
const SKYH = 460, SKYW = 1800;
const sky = (day) => {
  const s = mk(SKYW, SKYH), q = s.getContext("2d"), l = q.createLinearGradient(0, 0, 0, SKYH);
  for (const [t, c] of day ? [[0, "#4b6b80"], [0.36, "#86a0a6"], [0.62, "#dcb795"], [0.82, "#f6bd83"], [1, "#ffd9a6"]] : [[0, "#070b0e"], [0.35, "#11151a"], [0.62, "#2a211c"], [0.82, "#5a3a20"], [1, "#7a4a22"]]) l.addColorStop(t, c);
  q.fillStyle = l; q.fillRect(0, 0, SKYW, SKYH);
  for (let i = 0; i < 2; i++) { const n = tint(noise(SKYW, SKYH, [[7, 0.5], [17, 0.5], [41, 0.4], [90, 0.25]]), i ? (day ? "#5d6f7c" : "#04070a") : day ? "#fbe3c6" : "#8a5a30"); q.globalAlpha = i ? 0.55 : day ? 0.42 : 0.3; q.drawImage(n, 0, 0); }
  q.globalAlpha = 1;
  return s;
};
let S0 = seed; seed = 11;
const skyline = (day) => {
  const s = mk(SKYW, 260), q = s.getContext("2d"); seed = 23;
  for (let layer = 0; layer < 3; layer++) {
    const base = day ? [hex("#b3aca8"), hex("#8e9298"), hex("#66727c")][layer] : [hex("#5a3d25"), hex("#33261d"), hex("#1a1917")][layer];
    for (let x = -20; x < SKYW;) {
      const w = rn(26, 78) * (1 + layer * 0.25), tall = pow(rnd(), 2.2), h = (52 + tall * (170 - layer * 34)) * (0.8 + 0.3 * sin(x / 210 + layer)), y = 260 - h, kind = floor(rn(0, 5));
      q.fillStyle = css(base); q.fillRect(x, y, w, h);
      if (kind === 1) { q.fillRect(x + w * 0.2, y - 12, w * 0.6, 12); q.fillRect(x + w * 0.46, y - 40, 2, 30); }
      if (kind === 2) { q.beginPath(); q.moveTo(x, y); q.lineTo(x + w * 0.5, y - w * 0.4); q.lineTo(x + w, y); q.fill(); }
      if (kind === 3 && w > 40) { q.fillRect(x + w * 0.3, y - 14, 3, 14); q.fillRect(x + w * 0.6, y - 14, 3, 14); q.beginPath(); q.ellipse(x + w * 0.46, y - 18, w * 0.2, 9, 0, 0, 7); q.fill(); }
      if (layer) for (let wy = y + 8; wy < 252; wy += 7) for (let wx = x + 5; wx < x + w - 5; wx += 6) if (rnd() < (day ? 0.05 : layer === 2 ? 0.2 : 0.13)) { q.fillStyle = rnd() < 0.75 ? `rgba(255,190,106,${rn(0.25, 0.85).toFixed(2)})` : `rgba(196,226,214,${rn(0.2, 0.7).toFixed(2)})`; q.fillRect(wx, wy, 3, 3); }
      if (!day && tall > 0.6) { q.fillStyle = "#ff3a22"; q.fillRect(x + w * 0.46, y - (kind === 1 ? 42 : 3), 3, 3); }
      x += w * rn(0.7, 1.15);
    }
  }
  return s;
};
const SKY = [sky(0), sky(1)], LINEUP = [skyline(0), skyline(1)];
seed = S0;

// ---- signs that hang out over the pavement: something to look at, not to read ----
const SIGNS = (() => {
  const L = [], make = (w, h, bg, light, draw) => {
    const s = mk(w + 24, h + 24), q = s.getContext("2d");
    q.translate(12, 12); q.shadowColor = LIGHTS[light]; q.shadowBlur = 14; q.fillStyle = bg; q.beginPath(); q.roundRect(0, 0, w, h, 6); q.fill(); q.shadowBlur = 0;
    q.save(); q.beginPath(); q.roundRect(0, 0, w, h, 6); q.clip(); draw(q, w, h);
    const l = q.createLinearGradient(0, 0, 0, h); l.addColorStop(0, "rgba(255,255,255,.18)"); l.addColorStop(0.4, "rgba(255,255,255,0)"); l.addColorStop(1, "rgba(30,10,0,.28)"); q.fillStyle = l; q.fillRect(0, 0, w, h); q.restore();
    q.strokeStyle = "rgba(20,16,12,.85)"; q.lineWidth = 3; q.beginPath(); q.roundRect(0, 0, w, h, 6); q.stroke();
    L.push({ s: sizes(s), w: s.width / 60, h: s.height / 60, light });
  };
  const up = (q, t, x, y, step, font, c) => { q.fillStyle = c; q.font = font; q.textAlign = "center"; [...t].forEach((k, i) => q.fillText(k, x, y + i * step)); };
  const word = (q, t, x, y, font, c) => { q.fillStyle = c; q.font = font; q.textAlign = "center"; q.fillText(t, x, y); };
  make(56, 210, "#c8281a", "red", (q, w) => up(q, "HOTEL", w / 2, 44, 38, "38px Anton", "#ffe9c4"));
  make(92, 92, "#e9f3e6", "green", (q) => { q.fillStyle = "#0f9d58"; q.fillRect(34, 12, 24, 68); q.fillRect(12, 34, 68, 24); });
  make(110, 76, "#1c5c58", "cool", (q) => { q.fillStyle = "#f2dfb2"; q.beginPath(); q.moveTo(12, 38); q.quadraticCurveTo(40, 6, 76, 34); q.lineTo(98, 16); q.lineTo(92, 40); q.lineTo(100, 62); q.lineTo(76, 44); q.quadraticCurveTo(42, 70, 12, 38); q.fill(); q.fillStyle = "#1c5c58"; q.beginPath(); q.arc(32, 34, 4.5, 0, 7); q.fill(); q.strokeStyle = "#1c5c58"; q.lineWidth = 3; q.beginPath(); q.arc(38, 38, 13, -1, 1); q.stroke(); });
  make(100, 100, "#f0b428", "sodium", (q) => { q.fillStyle = "#26180e"; q.beginPath(); q.arc(50, 52, 30, 0, PI); q.fill(); q.fillRect(16, 46, 68, 7); q.strokeStyle = "#26180e"; q.lineWidth = 4; for (const x of [36, 50, 64]) { q.beginPath(); q.moveTo(x, 38); q.quadraticCurveTo(x - 9, 29, x, 22); q.quadraticCurveTo(x + 8, 16, x, 9); q.stroke(); } });
  make(84, 120, "#ece3cf", "shop", (q) => { q.fillStyle = "#b8321f"; q.beginPath(); q.moveTo(22, 14); q.lineTo(48, 14); q.lineTo(46, 66); q.quadraticCurveTo(72, 74, 72, 98); q.lineTo(18, 98); q.fill(); q.fillStyle = "#26180e"; q.fillRect(16, 98, 58, 8); });
  make(104, 72, "#20303a", "cool", (q) => { q.strokeStyle = "#f5e7c6"; q.lineWidth = 6; q.beginPath(); q.arc(30, 38, 17, 0, 7); q.stroke(); q.beginPath(); q.arc(74, 38, 17, 0, 7); q.stroke(); q.beginPath(); q.moveTo(46, 34); q.quadraticCurveTo(52, 28, 58, 34); q.stroke(); q.fillStyle = "#f5e7c6"; q.beginPath(); q.arc(34, 38, 6, 0, 7); q.arc(78, 38, 6, 0, 7); q.fill(); });
  make(58, 150, "#17211f", "sodium", (q, w) => up(q, "BAR", w / 2, 50, 44, "44px Anton", "#ff9a3c"));
  make(88, 104, "#f3efe4", "white", (q) => { q.fillStyle = "#2c3f46"; q.beginPath(); q.moveTo(20, 26); q.quadraticCurveTo(30, 12, 44, 22); q.quadraticCurveTo(58, 12, 68, 26); q.quadraticCurveTo(74, 48, 62, 60); q.lineTo(58, 90); q.quadraticCurveTo(50, 92, 48, 66); q.quadraticCurveTo(44, 60, 40, 66); q.quadraticCurveTo(38, 92, 30, 90); q.lineTo(26, 60); q.quadraticCurveTo(14, 48, 20, 26); q.fill(); });
  make(120, 62, "#7d1f3a", "pink", (q) => word(q, "KARAOKE", 60, 42, "28px Anton", "#ffd9c0"));
  make(66, 190, "#e8dcc0", "shop", (q, w) => { up(q, "BOOKS", w / 2, 40, 34, "700 33px Playfair Display", "#33241a"); });
  make(92, 92, "#f6c51e", "amber", (q) => { word(q, "24", 46, 60, "54px Anton", "#1b1712"); word(q, "HOURS", 46, 80, "15px Anton", "#1b1712"); });
  return L;
})();
const SHOPS = [["LAUNDRETTE", "#d7efe4", "#1d5a63", "#f3ead2", "cool"], ["TAILOR", "#ffd08a", "#3c2219", "#f0c27a", "shop"], ["NOODLES", "#ffbf6e", "#a3271a", "#ffe6b8", "sodium"], ["CHEMIST", "#e6f5ea", "#e9efe6", "#127a4a", "cool"], ["RECORDS", "#ffc98a", "#151b22", "#ff7c4a", "shop"], ["FLOWERS", "#ffe2b0", "#24432f", "#ffd9c4", "shop"], ["PAWN", "#ffcf80", "#d8a91c", "#2a1a10", "amber"], ["CAFÉ", "#ffca85", "#472a1c", "#ffe9c8", "shop"], ["TELEVISION", "#bfdcf0", "#22303a", "#dfe9ea", "blue"], ["BAKERY", "#ffd79a", "#7c4a24", "#fff0d2", "shop"], ["FISH", "#dff2ee", "#15535e", "#e8f6ee", "cool"], ["SHOE REPAIR", "#ffc677", "#5a1d18", "#ffe2b2", "sodium"]].map((s) => ({ name: s[0], glass: s[1], board: s[2], ink: s[3], light: s[4] }));

// ---- people on the pavement ----
const PEOPLE = [];
for (let i = 0; i < 7; i++) {
  const s = mk(72, 128), q = s.getContext("2d"), coat = ["#141c1f", "#2a1e18", "#1b2430", "#31231b", "#1d1a22", "#23302c", "#3a1d1a"][i], um = ["#0c1012", "#7a2219", "#16393c", "#c08a24", "#191b22", "#0f1416", "#24493e"][i];
  q.fillStyle = "#080b0c"; q.fillRect(27, 98, 7, 26); q.fillRect(38, 98, 7, 26);
  q.fillStyle = coat; q.beginPath(); q.moveTo(26, 56); q.quadraticCurveTo(36, 48, 46, 56); q.lineTo(51, 104); q.lineTo(21, 104); q.fill();
  q.fillStyle = "#3a261b"; q.beginPath(); q.arc(36, 45, 8, 0, 7); q.fill();
  if (i === 5) { q.strokeStyle = coat; q.lineWidth = 8; q.lineCap = "round"; q.beginPath(); q.moveTo(45, 60); q.lineTo(60, 26); q.stroke(); q.fillStyle = "#0c1012"; q.fillRect(27, 34, 18, 6); q.fillRect(23, 39, 26, 3); }
  else { q.strokeStyle = "#0a0c0d"; q.lineWidth = 2; q.beginPath(); q.moveTo(46, 70); q.lineTo(38, 14); q.stroke(); q.fillStyle = um; q.beginPath(); q.moveTo(4, 36); q.quadraticCurveTo(8, 8, 37, 6); q.quadraticCurveTo(66, 8, 70, 36); q.quadraticCurveTo(59, 28, 48, 35); q.quadraticCurveTo(37, 28, 26, 35); q.quadraticCurveTo(15, 28, 4, 36); q.fill(); q.strokeStyle = "rgba(255,190,110,.55)"; q.lineWidth = 2; q.beginPath(); q.moveTo(7, 30); q.quadraticCurveTo(12, 9, 37, 7); q.stroke(); }
  q.strokeStyle = "rgba(255,170,90,.4)"; q.lineWidth = 2; q.beginPath(); q.moveTo(26, 58); q.lineTo(21, 102); q.stroke();
  PEOPLE.push(sizes(s));
}
const TREES = [0, 1, 2].map((i) => {
  const s = mk(220, 260), q = s.getContext("2d");
  q.strokeStyle = "#0b0f0e"; q.lineCap = "round"; const br = (x, y, a, l, w) => { if (l < 9) return; const x2 = x + cos(a) * l, y2 = y + sin(a) * l; q.lineWidth = w; q.beginPath(); q.moveTo(x, y); q.lineTo(x2, y2); q.stroke(); const n = l > 40 ? 3 : 2; for (let k = 0; k < n; k++) br(x2, y2, a + rr(-0.62, 0.62), l * rr(0.62, 0.84), w * 0.66); };
  br(110, 258, -PI / 2, 74, 11);
  for (let k = 0; k < 260; k++) { const a = R() * 7, r = sqrt(R()); q.fillStyle = pick(["rgba(20,30,20,.8)", "rgba(56,42,20,.75)", "rgba(110,70,28,.55)", "rgba(12,20,16,.9)"]); q.beginPath(); q.ellipse(110 + cos(a) * r * 98, 92 + sin(a) * r * 78, rr(3, 8), rr(2, 4), R() * 3, 0, 7); q.fill(); }
  return sizes(s);
});

// ---- bodies of cars: a side seen in profile, pulled as wide as it is ----
/** pts: [z, y, half width]; shade: how light each strip between two of them is. */
const loft = (pts, shades, side, o = {}) => ({ pts, shades, side, n: pts.length, ...o });
const BODY = {
  sedan: { h: 1.45, hw: 0.9, len: 4.5, parts: [
    loft([[-2.2, 0.32, 0.84], [-2.28, 0.62, 0.88], [-2.2, 0.98, 0.86], [-1.3, 1.04, 0.86], [1.15, 1.0, 0.86], [2.1, 0.82, 0.84], [2.25, 0.55, 0.84], [2.2, 0.32, 0.82]], [0.7, 1, 1.35, 1.2, 1.25, 0.9, 0.7], 0.72),
    loft([[-1.4, 1.03, 0.82], [-0.75, 1.46, 0.64], [0.45, 1.48, 0.64], [1.15, 1.0, 0.8]], ["glass", 1.5, "front"], "glass")] },
  hatch: { h: 1.5, hw: 0.84, len: 3.8, parts: [
    loft([[-1.85, 0.3, 0.8], [-1.92, 0.7, 0.84], [-1.85, 0.98, 0.82], [1.0, 1.0, 0.82], [1.8, 0.8, 0.8], [1.9, 0.32, 0.78]], [0.7, 1, 1.2, 1.25, 0.9], 0.72),
    loft([[-1.84, 0.97, 0.79], [-1.3, 1.5, 0.64], [0.35, 1.5, 0.64], [1.0, 1.0, 0.78]], ["glass", 1.5, "front"], "glass")] },
  van: { h: 2.25, hw: 0.98, len: 5, parts: [loft([[-2.5, 0.35, 0.94], [-2.52, 1.2, 0.98], [-2.45, 2.2, 0.92], [1.3, 2.25, 0.92], [2.1, 1.25, 0.94], [2.5, 1.05, 0.92], [2.5, 0.35, 0.9]], [0.8, 1, 1.4, "front", 1.2, 0.9], 0.7)] },
  bus: { h: 3.1, hw: 1.24, len: 10, parts: [loft([[-5, 0.4, 1.2], [-5.02, 1.4, 1.24], [-4.95, 3.05, 1.2], [4.95, 3.1, 1.2], [5, 1.1, 1.24], [5, 0.4, 1.2]], [0.8, 1, 1.4, 1, 0.8], 0.72)] },
  truck: { h: 2.6, hw: 1.15, len: 6.5, parts: [loft([[1.1, 0.5, 1.05], [1.05, 2.3, 1.05], [2.5, 2.35, 1.02], [3.1, 1.3, 1.05], [3.2, 0.5, 1.05]], [0.8, 1.3, "front", 1], 0.7), loft([[-3.2, 0.62, 1.12], [-3.2, 1.0, 1.12], [1.0, 1.0, 1.12], [1.0, 0.62, 1.12]], [0.9, 0.6, 0.5], 0.65)] },
  crate: { h: 0.8, hw: 0.45, len: 0.9, parts: [loft([[-0.45, -0.4, 0.45], [-0.45, 0.4, 0.45], [0.45, 0.4, 0.45], [0.45, -0.4, 0.45]], [1, 1.35, 0.8, 0.5], 0.75)] },
};
const PAINTS = ["#8d2f22", "#d8cdb4", "#23424a", "#8c8f8c", "#1d2226", "#b9853a", "#3c5a3e", "#5b2433"].map(hex);
const fogCss = new Map();
const paint = (c, id, k, f) => { // c darkened or lightened by k, in fog f
  const key = id * 100000 + ((k * 40) | 0) * 100 + f; let s = fogCss.get(key);
  if (!s) { if (fogCss.size > 3000) fogCss.clear(); const amb = lerp(0.62, 1.02, dawn); s = css(mix([min(255, c[0] * k * amb), min(255, c[1] * k * amb), min(255, c[2] * k * amb)], fogNow, (f / (FOGS - 1)) * 0.95)); fogCss.set(key, s); }
  return s;
};

// ---- the road ----
const SEG = 5, N = 60, HALF = 7, WALL = 11;
const segs = new Map();
let made = 0, side0 = [0, 0], heading = 0;
const PLAN = [["old", 104], ["bridge", 92], ["docks", 84], ["tunnel", 64], ["hill", 96], ["boulevard", 104]];
const planAt = (n) => { let i = 0; while (n >= PLAN[i % 6][1]) n -= PLAN[i % 6][1], i++; return { k: PLAN[i % 6][0], at: n, of: PLAN[i % 6][1], lap: floor(i / 6) }; };
let bend = 0, bendTo = 0, bendFor = 0, slope = 0, slopeTo = 0;
const building = (side, n, len, o) => {
  const tall = o.tall, floors = clamp(floor(rn(tall[0], tall[1] + 1)), 1, 9), shop = rnd() < o.shops ? rp(SHOPS) : null, fh = 3.3;
  const b = { side, len, wall: rp(o.walls), floors, h: 3.9 + floors * fh + 0.8, bays: max(2, len * 2 - (rnd() < 0.4 ? 1 : 0)), shop, fh, lit: [], roof: floor(rn(0, 5)), awn: shop && rnd() < 0.55 ? rp(["#a5281c", "#1f5a52", "#c98a22", "#dccfae"]) : 0, sign: rnd() < o.signs ? rp(SIGNS) : null, signH: rn(4.2, 6.4), balcony: rnd() < 0.25, mural: rnd() < 0.2, door: rnd() };
  for (let i = 0; i < floors * b.bays; i++) b.lit.push(rnd() < o.lit ? (rnd() < 0.72 ? 1 : 2) : 0);
  return b;
};
const make = (n) => {
  const p = planAt(n), s = { n, k: p.k, curve: 0, slope: 0, L: null, R: null, things: [], tunnel: p.k === "tunnel", bridge: p.k === "bridge", zebra: false };
  if (bendFor-- <= 0) { bendFor = floor(rn(14, 34)); bendTo = n < 14 || p.k === "bridge" ? 0 : rn(-1, 1) * (p.k === "docks" ? 0.05 : p.k === "hill" ? 0.085 : 0.066); slopeTo = p.k === "hill" ? rn(-0.09, 0.085) : p.k === "bridge" ? (p.at < 40 ? 0.035 : -0.035) : p.k === "tunnel" ? (p.at < 20 ? -0.05 : 0.03) : rn(-0.022, 0.022); }
  bend += (bendTo - bend) * 0.11; slope += (slopeTo - slope) * 0.09;
  s.curve = bend; s.slope = slope;
  const T = s.things, add = (k, x, o) => T.push({ k, x, ...o });
  const wallOn = { old: [5, [2, 5], 0.86, 0.6, 0.42, [0, 1, 2, 4, 6]], docks: [7, [1, 2], 0.08, 0.05, 0.16, [0, 3, 5]], hill: [4, [2, 3], 0.3, 0.16, 0.5, [0, 1, 4, 6]], boulevard: [6, [4, 7], 0.8, 0.45, 0.45, [1, 3, 4, 2]] }[p.k];
  if (wallOn) for (const i of [0, 1]) {
    if (n < side0[i]) continue;
    const left = p.of - p.at;
    if (left < 2) continue;
    const gap = p.k === "docks" ? 0.45 : p.k === "hill" ? 0.14 : 0.08;
    if (rnd() < gap) { side0[i] = n + (p.k === "docks" ? floor(rn(2, 5)) : 2); if (p.k === "docks") add("stack", i ? 13 : -13, { c: floor(rn(0, 99)) }); continue; }
    const len = min(left, floor(rn(2, wallOn[0] - 1.01)));
    s[i ? "R" : "L"] = building(i ? 1 : -1, n, len, { tall: wallOn[1], shops: wallOn[2], signs: wallOn[3], lit: wallOn[4], walls: wallOn[5] });
    side0[i] = n + len;
  }
  const lamp = p.k === "tunnel" ? 0 : p.k === "bridge" ? 6 : 5;
  if (lamp && n % lamp === 0) { add("lamp", -7.6); add("lamp", 7.6); }
  if (p.k === "old" || p.k === "boulevard") {
    if (rnd() < 0.34) add("man", (rnd() < 0.5 ? -1 : 1) * rn(8.3, 10.2), { i: floor(rn(0, 7)) });
    if (n % 26 === 17 && n > 20) { s.zebra = true; add("lights", 0); }
    if (rnd() < 0.2 && !s.zebra) add("parked", (rnd() < 0.5 ? -1 : 1) * 8.1, { t: rp(["sedan", "hatch", "van"]), c: floor(rn(0, 8)) });
  }
  if (p.k === "old" && p.at > 12 && n % 4 === 0 && p.at < 60) add("festoon", 0, { s: rnd() });
  if (p.k === "old" && p.at === 74) add("rail", 0, { w: 12 });
  if (p.k === "boulevard" && n % 5 === 2) { add("tree", -8.6, { i: floor(rn(0, 3)) }); add("tree", 8.6, { i: floor(rn(0, 3)) }); }
  if (p.k === "hill") { if (n % 9 === 4) add("wires", 0); if (rnd() < 0.16) add("tree", (rnd() < 0.5 ? -1 : 1) * 9.4, { i: floor(rn(0, 3)) }); }
  if (p.k === "docks") { if (n % 22 === 9) add("crane", rnd() < 0.5 ? -20 : 20); if (n % 40 === 30) add("rail", 0, { w: 90 }); if (rnd() < 0.12) add("parked", (rnd() < 0.5 ? -1 : 1) * 8.3, { t: "van", c: floor(rn(0, 8)) }); }
  if (p.k === "bridge" && (p.at === 22 || p.at === 68)) add("tower", 0);
  return s;
};
const segAt = (n) => { while (made <= n) { segs.set(made, make(made)); made++; } return segs.get(n); };
const reset = () => { segs.clear(); made = 0; side0 = [0, 0]; seed = 90210; bend = bendTo = bendFor = slope = slopeTo = 0; };

// ---- what is seen this frame ----
const Z = new Float64Array(N + 1), XC = new Float64Array(N + 1), YC = new Float64Array(N + 1), SC = new Float64Array(N + 1), PX = new Float64Array(N + 1), PY = new Float64Array(N + 1), CLIP = new Float64Array(N + 1), LEFT = new Float64Array(N + 1), RIGHT = new Float64Array(N + 1), FG = new Int32Array(N + 1), VIS = [];
let F = 830, HY = 292, camX = 0, camH = 2.95, off = 0, base = 0;
let ax = 0, ay = 0, as = 0, ai = 0, axc = 0;
const NEAR = 1.6;
/** Where something stands on the road: X across, z ahead of the camera. */
const at = (X, z) => {
  if (z < NEAR) z = NEAR;
  let f = (z + off) / SEG, i = f | 0; if (i >= N) i = N - 1; const t = f - i;
  axc = XC[i] + (XC[i + 1] - XC[i]) * t; as = F / z; ax = 640 + (axc + X - camX) * as; ay = HY + (camH - (YC[i] + (YC[i + 1] - YC[i]) * t)) * as; ai = i;
};
const project = (dist) => {
  base = floor(dist / SEG); off = dist - base * SEG;
  let x = 0, y = 0, dx = 0;
  const s0 = segAt(base), t0 = off / SEG;
  dx = -s0.curve * t0; x = 0; y = -s0.slope * off;
  for (let i = 0; i <= N; i++) {
    const s = segAt(base + i), z = i * SEG - off; VIS[i] = s;
    Z[i] = z; XC[i] = x; YC[i] = y; x += dx; dx += s.curve; y += s.slope * SEG;
  }
  // The eye follows the slope of the road a little.
  HY = 290 + ((YC[7] - YC[0]) / 35) * F * 0.62 + shakeY;
  let clip = H, l = -9999, r = 9999;
  for (let i = 0; i <= N; i++) {
    const z = max(Z[i], NEAR); SC[i] = F / z; PX[i] = 640 + (XC[i] - camX) * SC[i]; PY[i] = HY + (camH - YC[i]) * SC[i];
    CLIP[i] = clip; if (PY[i] < clip) clip = PY[i];
    FG[i] = fogAt(z); LEFT[i] = l; RIGHT[i] = r;
    const s = VIS[i];
    if (i && s.L) { const e = PX[i] - WALL * SC[i]; if (e > l && i < 14) l = max(l, 640 + (XC[min(N, i + s.L.len)] - WALL - camX) * (F / max(NEAR, Z[min(N, i + s.L.len)]))); }
    if (i && s.R) { const e = PX[i] + WALL * SC[i]; if (e < r && i < 14) r = min(r, 640 + (XC[min(N, i + s.R.len)] + WALL - camX) * (F / max(NEAR, Z[min(N, i + s.R.len)]))); }
  }
};

// ---- drawing the ground ----
const STEPS = (() => { const l = []; for (let i = N; i > 0;) { const n = i > 30 ? 5 : i > 14 ? 3 : i > 6 ? 2 : 1; l.push([max(0, i - n), i]); i -= n; } return l; })();
const ground = () => {
  // Far to near. What lies across the road is drawn as wide as it is.
  for (const [i, j] of STEPS) {
    const y1 = Math.round(PY[i]), y2 = Math.round(PY[j]); if (y2 >= y1 || y2 > H || PY[j] > CLIP[j]) continue;
    const s = VIS[i], f = FG[i], x1 = PX[i], x2 = PX[j], a = SC[i], b = SC[j];
    g.fillStyle = s.bridge ? LUT[WATER][min(FOGS - 1, f + 3)] : LUT[s.tunnel ? TILE2 : YARD][f]; g.fillRect(0, y2, W, y1 - y2 + 1);
    const w = s.tunnel ? 8.4 : s.bridge ? 10 : WALL + 0.4;
    strip(x1, y1, x2, y2, a, b, w, LUT[PAVE][f]); strip(x1, y1, x2, y2, a, b, HALF + 0.28, LUT[KERB][f]); strip(x1, y1, x2, y2, a, b, HALF, LUT[ROAD][f]);
  }
};
const strip = (x1, y1, x2, y2, a, b, w, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x1 - w * a, y1 + 1); g.lineTo(x1 + w * a, y1 + 1); g.lineTo(x2 + w * b, y2); g.lineTo(x2 - w * b, y2); g.fill(); };
/** Paint on the road, and the patches where it was mended: on top of the reflections, so that they break them. */
const marks = () => {
  const last = min(N - 1, 34);
  g.fillStyle = dawn > 0.3 ? "rgba(20,34,44,.14)" : "rgba(3,6,8,.27)"; g.beginPath();
  for (let i = last; i >= 0; i--) {
    if (PY[i + 1] >= PY[i] || PY[i + 1] > CLIP[i + 1]) continue;
    const s = VIS[i], h = (s.n * 7919) % 97, x1 = PX[i], x2 = PX[i + 1], a = SC[i], b = SC[i + 1], y1 = PY[i], y2 = PY[i + 1];
    const l = -6.6 + (h % 11), r = l + 1.2 + (h % 5) * 0.6, t0 = (h % 3) * 0.2, t1 = t0 + 0.25 + (h % 4) * 0.12;
    const ya = lerp(1 / y1, 1 / y2, 0), k = (t) => { const z = max(NEAR, Z[i]) + SEG * t; return z; };
    const za = k(t0), zb = k(t1), sa = F / za, sb = F / zb, ra = t0, rb = t1, yA = HY + (camH - lerp(YC[i], YC[i + 1], ra)) * sa, yB = HY + (camH - lerp(YC[i], YC[i + 1], rb)) * sb, xA = 640 + (lerp(XC[i], XC[i + 1], ra) - camX) * sa, xB = 640 + (lerp(XC[i], XC[i + 1], rb) - camX) * sb;
    g.moveTo(xA + l * sa, yA); g.lineTo(xA + r * sa, yA); g.lineTo(xB + r * sb, yB); g.lineTo(xB + l * sb, yB);
  }
  g.fill();
  for (let pass = 0; pass < 3; pass++) {
    const from = [34, 16, 7][pass], to = [16, 7, -1][pass];
    g.fillStyle = LUT[LINE][min(FOGS - 1, FG[max(0, to + 1)])]; g.globalAlpha = [0.5, 0.62, 0.72][pass]; g.beginPath();
    for (let i = from; i > to; i--) {
      if (PY[i + 1] >= PY[i] || PY[i + 1] > CLIP[i + 1]) continue;
      const s = VIS[i], x1 = PX[i], x2 = PX[i + 1], a = SC[i], b = SC[i + 1], y1 = PY[i], y2 = PY[i + 1];
      const q = (X, w) => { g.moveTo(x1 + (X - w) * a, y1); g.lineTo(x1 + (X + w) * a, y1); g.lineTo(x2 + (X + w) * b, y2); g.lineTo(x2 + (X - w) * b, y2); };
      if (s.zebra) { for (let k = -6.3; k < 6.8; k += 1.4) q(k, 0.36); continue; }
      q(-0.14, 0.055); q(0.14, 0.055);
      if (s.n % 3 === 0) { q(-3.45, 0.07); q(3.45, 0.07); }
      if (s.n % 9 < 7) { q(-6.75, 0.05); q(6.75, 0.05); }
    }
    g.fill();
  }
  g.globalAlpha = 1;
};

// ---- what throws light on the wet road: gathered first, drawn before anything that stands on it ----
const shine = (kind, x, y, w, a) => { if (a <= 0.03 || x < -80 || x > W + 80 || y > H) return; const i = size(SW_, w), s = STREAK[kind][(frame >> 2) + (x | 0) & 1][i], h = min(s.height, H - y); g.globalAlpha = a > 1 ? 1 : a; if (h > 1) g.drawImage(s, 0, 0, s.width, h, (x - s.width / 2) | 0, y | 0, s.width, h); };
const glow = (kind, x, y, r, a) => { if (a <= 0.02 || x < -r || x > W + r || y < -r) return; g.globalAlpha = a > 1 ? 1 : a; const s = GLOW[kind][size(GR, r)], d = s.width / 2; g.drawImage(s, (x - d) | 0, (y - d) | 0); };
const GLOSS = [0, 1].map((day) => { // the whole street upside down, seen from far: it stays where it is as we drive
  const s = mk(1500, 400), q = s.getContext("2d"), l = q.createLinearGradient(0, 0, 0, 400), c = day ? [214, 200, 190] : [255, 158, 74]; l.addColorStop(0, css(c, day ? 0.42 : 0.4)); l.addColorStop(0.16, css(c, day ? 0.24 : 0.17)); l.addColorStop(0.5, css(c, day ? 0.11 : 0.045)); l.addColorStop(1, css(c, 0)); q.fillStyle = l; q.fillRect(0, 0, 1500, 400);
  q.globalCompositeOperation = "destination-in"; const e = q.createLinearGradient(0, 0, 1500, 0); e.addColorStop(0, "rgba(0,0,0,.25)"); e.addColorStop(0.3, "rgba(0,0,0,.7)"); e.addColorStop(0.5, "#000"); e.addColorStop(0.7, "rgba(0,0,0,.7)"); e.addColorStop(1, "rgba(0,0,0,.25)"); q.fillStyle = e; q.fillRect(0, 0, 1500, 400); q.globalCompositeOperation = "lighter";
  if (!day) for (let i = 0; i < 64; i++) { const u = (R() + R() + R()) / 3, k = pick(["sodium", "sodium", "shop", "shop", "red", "cool", "sodium"]), n = floor(rr(2, 8)), z = STREAK[k][i & 1][n]; q.globalAlpha = rr(0.12, 0.36) * (1 - n * 0.07); q.drawImage(z, u * 1500 - z.width / 2, rr(-14, 34)); }
  return s; });
const reflections = () => {
  const lampOn = 1 - smooth(0.55, 0.8, dawn) , night = 1 - dawn * 0.75;
  g.globalCompositeOperation = "lighter"; const gx = (-110 - camX * 3 + (XC[30] || 0) * 6) | 0, gy = (HY + 6) | 0; if (!VIS[3].tunnel) { g.globalAlpha = (1 - dawn) * (VIS[6].bridge ? 0.5 : 1); g.drawImage(GLOSS[0], gx, gy); if (dawn > 0.02) { g.globalAlpha = dawn; g.drawImage(GLOSS[1], gx, gy); } }
  for (let i = min(N - 1, 46); i >= 0; i--) {
    const s = VIS[i], a = SC[i], y = PY[i], fade = 1 - FG[i] / FOGS;
    if (y > H + 40 || PY[i] > CLIP[i] + 2) continue;
    for (const b of [s.L, s.R]) if (b && b.shop && i < 40) {
      const j = min(N, i + b.len), xa = 640 + (XC[i] + b.side * WALL - camX) * a, xb = 640 + (XC[j] + b.side * WALL - camX) * SC[j], x0 = min(xa, xb), w = abs(xa - xb), ym = lerp(PY[i], PY[j], 0.7);
      if (x0 < W && x0 + w > 0 && w > 3) { g.globalAlpha = 0.75 * night * (0.35 + 0.65 * fade); const p = SPILL[b.shop.light][size(PW, w * 1.25)], hh = min(p.height, H - ym); if (hh > 1) g.drawImage(p, 0, 0, p.width, hh, (x0 + (w - p.width) / 2) | 0, ym | 0, p.width, hh); }
    }
    for (const t of s.things) {
      if (t.k === "lamp" && lampOn > 0) { const X = t.x > 0 ? 5.4 : -5.4, x = 640 + (XC[i] + X - camX) * a; shine("sodium", x, y - 2, 0.85 * a, lampOn * (0.35 + 0.65 * fade)); }
      else if (t.k === "lights") { const k = t.go > 0 ? "red" : "green"; for (const X of [-3.4, 3.4]) shine(k, 640 + (XC[i] + X - camX) * a, y, 0.6 * a, 0.8 * night); }
    }
    for (const b of [s.L, s.R]) if (b && b.sign && i > 0) shine(b.sign.light, 640 + (XC[i] + b.side * (WALL - 1.3) - camX) * a, y, 1.0 * a, 0.8 * night * (0.3 + 0.7 * fade));
    if (s.tunnel && s.n % 2 === 0) { shine("sodium", 640 + (XC[i] - 5.8 - camX) * a, y, 1.2 * a, 0.75); shine("sodium", 640 + (XC[i] + 5.8 - camX) * a, y, 1.2 * a, 0.75); }
  }
  for (const c of cars) {
    const z = c.z - dist; if (z < NEAR + 0.5 || z > 260) continue;
    const back = c.dir > 0, zz = z - c.len / 2 ; if (zz < NEAR) continue; at(c.x, zz); if (ay > CLIP[ai] + 3) continue;
    const f = exp(-zz * fogK * 0.8), w = c.hw * 0.72 * as;
    if (back) { shine("red", ax - w, ay, 0.42 * as, f); shine("red", ax + w, ay, 0.42 * as, f); }
    else { shine("white", ax - w, ay, 0.62 * as, f * lerp(1, 0.4, dawn)); shine("white", ax + w, ay, 0.62 * as, f * lerp(1, 0.4, dawn)); }
    if (c.type === "police") { const on = sin(T * 13) > 0; shine(on ? "blue" : "red", ax, ay, 1.5 * as, 0.9 * f); }
    if (c.type === "bus") shine("shop", ax, ay, 1.1 * as, 0.4 * f * night);
  }
  g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
};

// ---- walls ----
const WX = new Float64Array(16), WS = new Float64Array(16), WY = new Float64Array(16);
const LITS = ["", "#ffc877", "#b9d6cf"];
const wall = (b, i) => {
  const j = min(N, i + b.len), zf = Z[j]; if (zf < NEAR + 0.2) return;
  let zn = Z[i], u0 = 0; if (zn < NEAR) { u0 = (NEAR - zn) / (zf - zn); zn = NEAR; }
  const zw = zf - Z[i], M = WALLS[b.wall], X = b.side * WALL - camX, f = FG[i], f2 = (FG[i] + FG[j]) >> 1;
  const xn = lerp(XC[i], XC[j], u0) + X, yn = lerp(YC[i], YC[j], u0), sn = F / zn, sf = F / zf;
  const x0 = 640 + xn * sn, x1 = 640 + (XC[j] + X) * sf, y0 = HY + (camH - yn) * sn, y1 = HY + (camH - YC[j]) * sf, t0 = y0 - b.h * sn, t1 = y1 - b.h * sf;
  if (b.side > 0 ? x1 > W : x1 < 0) return;
  const clip = CLIP[i];
  // The end of the house, that looks at us.
  if (u0 === 0 && (b.side > 0 ? x0 < W : x0 > 0)) {
    const w = 13 * sn, xl = b.side > 0 ? x0 : x0 - w;
    g.fillStyle = LUT[M.end][f]; g.fillRect(xl, t0, w, max(0, min(y0, clip) - t0));
    if (sn > 8) {
      if (b.mural) { g.fillStyle = paint([190, 120, 50], 30 + b.wall, 0.55, f); const mw = min(6, 11) * sn; g.fillRect(b.side > 0 ? x0 + 1.2 * sn : x0 - 1.2 * sn - mw, t0 + 2 * sn, mw, 5 * sn); }
      g.fillStyle = LUT[M.trim][f]; g.fillRect(xl, t0, w, max(1, 0.3 * sn));
    }
    if (b.roof > 2) { g.fillStyle = LUT[M.end][f]; const c = b.side > 0 ? x0 + 3 * sn : x0 - 5 * sn; g.fillRect(c, t0 - 1.5 * sn, 1.1 * sn, 1.6 * sn); g.fillRect(c + 1.5 * sn, t0 - 1.1 * sn, 0.6 * sn, 1.2 * sn); }
  }
  const wide = abs(x0 - x1); if (wide < 0.6) return;
  const yb0 = min(y0, clip), yb1 = min(y1, clip);
  if (wide > 34) { const gr = g.createLinearGradient(0, min(t0, t1), 0, max(y0, y1)); gr.addColorStop(0, LUT[M.dark][f2]); gr.addColorStop(0.5, LUT[M.dark][f2]); gr.addColorStop(1, LUT[M.lit][f2]); g.fillStyle = gr; } else g.fillStyle = LUT[M.dark][f2];
  g.beginPath(); g.moveTo(x0, t0); g.lineTo(x1, t1); g.lineTo(x1, yb1); g.lineTo(x0, yb0); g.fill();
  if (wide < 5) return;
  // Points along the front, as the eye has them.
  const n = b.bays;
  for (let k = 0; k <= n; k++) { const u = k / n, z = max(NEAR, Z[i] + zw * u), uu = max(u, u0); WS[k] = F / z; WX[k] = 640 + (lerp(XC[i], XC[j], uu) + X) * WS[k]; WY[k] = HY + (camH - lerp(YC[i], YC[j], uu)) * WS[k]; }
  const near = wide > 46;
  if (near) { g.fillStyle = LUT[M.trim][f2]; g.beginPath(); const band = (h, t) => { g.moveTo(x0, y0 - h * sn); g.lineTo(x1, y1 - h * sf); g.lineTo(x1, y1 - (h - t) * sf); g.lineTo(x0, y0 - (h - t) * sn); }; band(b.h, 0.42); band(3.95, 0.24); g.fill(); }
  const day = dawn > 0.5, rows = b.floors;
  for (let kind = 0; kind < 3; kind++) {
    if (kind) { g.fillStyle = LITS[kind]; g.globalAlpha = clamp((kind === 1 ? 0.95 : 0.8) * (1 - f2 / FOGS * 0.75) * (1 - dawn * 0.75), 0.05, 1); } else { g.fillStyle = LUT[WINDOW][f2]; if (wide < 30 || (!near && f2 > 14)) continue; }
    let any = false; g.beginPath();
    for (let r = 0; r < rows; r++) {
      const h0 = 4.7 + r * b.fh, h1 = h0 + 1.75;
      for (let k = 0; k < n; k++) {
        if (b.lit[r * n + k] !== kind) continue;
        const xa = WX[k] + (WX[k + 1] - WX[k]) * 0.26, xb = WX[k] + (WX[k + 1] - WX[k]) * 0.76; if (xa === xb || (xa < 0 && xb < 0) || (xa > W && xb > W)) continue;
        const sa = WS[k] + (WS[k + 1] - WS[k]) * 0.26, sb = WS[k] + (WS[k + 1] - WS[k]) * 0.76, ya = WY[k] + (WY[k + 1] - WY[k]) * 0.26, yb = WY[k] + (WY[k + 1] - WY[k]) * 0.76;
        g.moveTo(xa, ya - h1 * sa); g.lineTo(xb, yb - h1 * sb); g.lineTo(xb, yb - h0 * sb); g.lineTo(xa, ya - h0 * sa); any = true;
      }
    }
    if (any) g.fill();
  }
  g.globalAlpha = 1;
  if (near) {
    // Sills and glazing bars, one path for all of them.
    g.fillStyle = LUT[M.trim][f2]; g.beginPath();
    for (let r = 0; r < rows; r++) for (let k = 0; k < n; k++) {
      const h0 = 4.7 + r * b.fh, dx = WX[k + 1] - WX[k], ds = WS[k + 1] - WS[k], dy = WY[k + 1] - WY[k], xa = WX[k] + dx * 0.2, xb = WX[k] + dx * 0.82, sa = WS[k] + ds * 0.2, sb = WS[k] + ds * 0.82, ya = WY[k] + dy * 0.2, yb = WY[k] + dy * 0.82;
      if ((xa < 0 && xb < 0) || (xa > W && xb > W)) continue;
      g.moveTo(xa, ya - h0 * sa); g.lineTo(xb, yb - h0 * sb); g.lineTo(xb, yb - (h0 - 0.16) * sb); g.lineTo(xa, ya - (h0 - 0.16) * sa);
      if (wide > 90) { const xm = WX[k] + dx * 0.49, xo = WX[k] + dx * 0.53, sm = WS[k] + ds * 0.5, ym = WY[k] + dy * 0.5; g.moveTo(xm, ym - (h0 + 1.75) * sm); g.lineTo(xo, ym - (h0 + 1.75) * sm); g.lineTo(xo, ym - h0 * sm); g.lineTo(xm, ym - h0 * sm); }
    }
    g.fill();
  }
  // The ground floor.
  const Q = (h0, h1, a, c) => { const xa = x0 + (x1 - x0) * a, xb = x0 + (x1 - x0) * c, sa = sn + (sf - sn) * a, sb = sn + (sf - sn) * c, ya = y0 + (y1 - y0) * a, yb = y0 + (y1 - y0) * c; g.beginPath(); g.moveTo(xa, min(clip, ya - h1 * sa)); g.lineTo(xb, min(clip, yb - h1 * sb)); g.lineTo(xb, min(clip, yb - h0 * sb)); g.lineTo(xa, min(clip, ya - h0 * sa)); g.fill(); };
  const sh = b.shop;
  if (sh) {
    const lit = clamp(1 - f2 / FOGS * 0.6, 0.2, 1) * lerp(1, 0.6, dawn);
    if (near) { g.fillStyle = sh.board; Q(2.95, 3.85, 0.02, 0.98); }
    g.fillStyle = sh.glass; g.globalAlpha = lit; Q(0.55, 2.85, 0.05, 0.95); g.globalAlpha = 1;
    if (near) {
      if (wide > 80) { // somebody is in there
        g.fillStyle = "rgba(255,255,246,.34)"; Q(2.35, 2.85, 0.05, 0.95); g.fillStyle = "rgba(70,34,12,.22)"; Q(0.55, 1.5, 0.05, 0.95); g.fillStyle = "rgba(60,28,10,.35)"; Q(1.95, 2.03, 0.08, 0.6); Q(1.5, 1.57, 0.08, 0.6);
        const L = (p, q_, t) => p + (q_ - p) * t; g.fillStyle = "rgba(70,34,14,.62)"; g.beginPath(); for (const v of [0.24 + b.door * 0.2, 0.7 + b.door * 0.15]) { const X = L(x0, x1, v), S_ = 1 / L(1 / sn, 1 / sf, v), Sx = L(sn, sf, v), Y = L(y0, y1, v), r = 0.15 * Sx, sq = 0.62; g.moveTo(X + r * sq, Y - 2.02 * Sx); g.ellipse(X, Y - 2.02 * Sx, r * sq, r, 0, 0, 7); g.moveTo(X - 0.26 * Sx * sq, Y - 0.55 * Sx); g.lineTo(X - 0.24 * Sx * sq, Y - 1.7 * Sx); g.quadraticCurveTo(X, Y - 1.95 * Sx, X + 0.24 * Sx * sq, Y - 1.7 * Sx); g.lineTo(X + 0.26 * Sx * sq, Y - 0.55 * Sx); } g.fill();
        g.fillStyle = "rgba(120,60,24,.5)"; for (let k = 0; k < 7; k++) { const v = 0.1 + k * 0.07; Q(1.57, 1.68 + ((b.door * 31 * (k + 2)) % 1) * 0.2, v, v + 0.045); Q(2.03, 2.14 + ((b.door * 47 * (k + 2)) % 1) * 0.18, v, v + 0.04); }
        g.fillStyle = "#fffbe6"; for (const v of [0.2, 0.42, 0.64, 0.84]) Q(2.42, 2.58, v - 0.018, v + 0.018);
      }
      g.fillStyle = "rgba(40,20,8,.55)"; const m = b.bays; g.beginPath();
      for (let k = 0; k < m * 2; k++) { const u = (k + 0.2 + ((b.door * 97 * (k + 3)) % 1) * 0.5) / (m * 2), v = u + 0.24 / m, hh = 0.75 + ((b.door * 53 * (k + 1)) % 1) * 1.0, xa = x0 + (x1 - x0) * u, xb = x0 + (x1 - x0) * v, sa = sn + (sf - sn) * u, ya = y0 + (y1 - y0) * u; if (u > 0.92) break; g.moveTo(xa, ya - hh * sa); g.lineTo(xb, ya - hh * sa); g.lineTo(xb, ya - 0.55 * sa); g.lineTo(xa, ya - 0.55 * sa); }
      g.fill();
      g.fillStyle = "#17120e"; for (let k = 0; k <= m; k++) { const u = 0.05 + (0.9 * k) / m; Q(0.4, 2.9, u - 0.006, u + 0.006); }
      if (wide > 60 && sn * 0.6 > 7) { // its name, along the wall
        const u = b.side < 0 ? 0.12 : 0.88, v = b.side < 0 ? 0.88 : 0.12, xa = x0 + (x1 - x0) * u, xb = x0 + (x1 - x0) * v, ya = y0 + (y1 - y0) * u, yb = y0 + (y1 - y0) * v, sa = sn + (sf - sn) * u, sb = sn + (sf - sn) * v, sm = (sa + sb) / 2;
        const ww = 11 * sh.name.length, k = (xb - xa) / ww, tl = ya - 3.12 * sa, tr = yb - 3.12 * sb;
        if (k > 0.05 && xb > 0 && xa < W) { g.save(); g.transform(k, (tr - tl) / ww, 0, sm * 0.034, xa, tl); g.font = "20px Anton"; g.textAlign = "left"; g.fillStyle = sh.ink; g.fillText(sh.name, 0, 0, ww); g.restore(); }
      }
    }
    if (b.awn && near) {
      const o = b.side * (WALL - 1.5) - camX, xa = 640 + (xn - X + o) * sn, xb = 640 + (XC[j] + o) * sf;
      g.fillStyle = b.awn; g.beginPath(); g.moveTo(x0, y0 - 3.05 * sn); g.lineTo(x1, y1 - 3.05 * sf); g.lineTo(xb, y1 - 2.45 * sf); g.lineTo(xa, y0 - 2.45 * sn); g.fill();
      g.fillStyle = "rgba(255,238,205,.5)"; g.beginPath(); for (let k = 0; k < 7; k += 2) { const u = k / 7, v = (k + 1) / 7, L = (p, q_, t) => p + (q_ - p) * t; g.moveTo(L(x0, x1, u), L(y0 - 3.05 * sn, y1 - 3.05 * sf, u)); g.lineTo(L(x0, x1, v), L(y0 - 3.05 * sn, y1 - 3.05 * sf, v)); g.lineTo(L(xa, xb, v), L(y0 - 2.45 * sn, y1 - 2.45 * sf, v)); g.lineTo(L(xa, xb, u), L(y0 - 2.45 * sn, y1 - 2.45 * sf, u)); } g.fill();
      g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.moveTo(xa, y0 - 2.45 * sn); g.lineTo(xb, y1 - 2.45 * sf); g.lineTo(xb, y1 - 2.2 * sf); g.lineTo(xa, y0 - 2.2 * sn); g.fill();
    }
  } else if (near) { g.fillStyle = "rgba(4,7,9,.55)"; Q(0, 2.7, 0.08, 0.08 + 0.5 / b.bays); g.fillStyle = "rgba(4,7,9,.4)"; Q(0.9, 2.6, 0.45, 0.62); Q(0.9, 2.6, 0.72, 0.9); }
  if (b.sign && i > 0 && Z[i] > 3) {
    const s = b.sign, k = sn * 1.15, w = s.w * k, h = s.h * k, x = b.side > 0 ? x0 - w * 0.98 : x0 - w * 0.02, y = y0 - (b.signH + s.h) * sn; if (x > W || x + w < 0 || y + h < 0) return;
    g.fillStyle = LUT[POLE][f]; g.fillRect(b.side > 0 ? x + w * 0.1 : x, y + h * 0.1, w * 0.9, max(1, 0.07 * sn));
    g.globalAlpha = clamp(1.15 - f / FOGS, 0.25, 1); stamp(s.s, x, y, w, h); g.globalAlpha = 1;
  }
};

// ---- what stands along the road ----
const thing = (t, i) => {
  const a = SC[i], y = PY[i], f = FG[i], z = Z[i]; if (z < NEAR) return;
  const cx = PX[i], lampOn = 1 - smooth(0.55, 0.8, dawn), clip = CLIP[i];
  switch (t.k) {
    case "lamp": {
      const s = t.x > 0 ? 1 : -1, x = cx + t.x * a, top = y - 7.6 * a, x2 = cx + s * 5.3 * a; if (x < -260 || x > W + 260) return;
      g.strokeStyle = LUT[POLE][f]; g.lineWidth = max(1, 0.16 * a); g.lineCap = "butt"; g.beginPath(); g.moveTo(x, min(y, clip)); g.lineTo(x, top + 0.9 * a); g.quadraticCurveTo(x, top, x2 + s * 0.8 * a, top); g.lineTo(x2, top + 0.1 * a); g.stroke();
      if (lampOn > 0) { if (a > 5) { g.fillStyle = "#ffe2b0"; g.fillRect(x2 - 0.35 * a, top + 0.02 * a, 0.75 * a, 0.17 * a); } late("sodium", x2, top + 0.12 * a, max(9, 3.4 * a), 0.95 * lampOn, 1 - f / FOGS * 0.45); if (a > 9 && a < 95) { const i2 = size(GRC, 2.3 * a), s2 = CONE[i2]; g.globalCompositeOperation = "lighter"; g.globalAlpha = lampOn * 0.8; g.drawImage(s2, (x2 - s2.width / 2) | 0, (top + 0.1 * a) | 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; } }
      return;
    }
    case "man": { const h = 1.95 * a, w = h * 0.56, x = cx + t.x * a; if (x < -w || x > W + w || h < 5) return; g.globalAlpha = 1 - f / FOGS * 0.8; stamp(PEOPLE[t.i], x - w / 2, min(y, clip) - h, w, h); g.globalAlpha = 1; return; }
    case "tree": { const h = 7.4 * a, w = h * 0.85, x = cx + t.x * a; if (x < -w || x > W + w || h < 8) return; g.globalAlpha = 1 - f / FOGS * 0.85; stamp(TREES[t.i], x - w / 2, min(y, clip) - h, w, h); g.globalAlpha = 1; return; }
    case "parked": { vehicle(t.t, t.x, z + 1.2, 0, 1, PAINTS[t.c], t.c, 0); return; }
    case "festoon": {
      const xl = cx - WALL * a, xr = cx + WALL * a, yy = y - 7.2 * a, sag = 1.7 * a; if (a < 6) return;
      g.strokeStyle = LUT[POLE][f]; g.lineWidth = max(0.7, 0.03 * a); g.beginPath(); g.moveTo(xl, yy); g.quadraticCurveTo(cx, yy + sag * 2, xr, yy); g.stroke();
      g.fillStyle = "#ffe0a4"; const n = 11; for (let k = 1; k < n; k++) { const u = k / n, px = (1 - u) * (1 - u) * xl + 2 * u * (1 - u) * cx + u * u * xr, py = yy + 4 * u * (1 - u) * sag, r = max(1, 0.1 * a); g.fillStyle = k % 4 === 2 ? "#ff7a4a" : k % 4 === 0 ? "#bfe6c8" : "#ffe0a4"; g.beginPath(); g.arc(px, py + r, r, 0, 7); g.fill(); if (k % 2) late("shop", px, py + r, 0.8 * a, 0.5, 1); }
      return;
    }
    case "lights": {
      t.go = (T * 0.16 + t.x) % 1 > 0.4 ? 0 : 1; const top = y - 6.4 * a;
      for (const s of [-1, 1]) { const x = cx + s * 7.7 * a, x2 = cx + s * 3.4 * a; g.strokeStyle = LUT[POLE][f]; g.lineWidth = max(1, 0.15 * a); g.beginPath(); g.moveTo(x, min(y, clip)); g.lineTo(x, top); g.lineTo(x2, top); g.stroke(); g.fillStyle = "#0c0f10"; g.fillRect(x2 - 0.24 * a, top - 0.1 * a, 0.48 * a, 1.3 * a); const r = max(1.2, 0.17 * a); g.fillStyle = t.go ? "#ff3a22" : "#3a1612"; g.beginPath(); g.arc(x2, top + 0.17 * a, r, 0, 7); g.fill(); g.fillStyle = t.go ? "#0c2a1c" : "#4dffa6"; g.beginPath(); g.arc(x2, top + 0.92 * a, r, 0, 7); g.fill(); late(t.go ? "red" : "green", x2, top + (t.go ? 0.17 : 0.92) * a, max(7, 1.7 * a), 0.85, 1); }
      return;
    }
    case "rail": { // a railway over the road, and its night train
      const top = y - 9.4 * a, bot = y - 7.4 * a, sd = t.w * a, xl = max(0, cx - sd, LEFT[i]), xr = min(W, cx + sd, RIGHT[i]) - xl; if (xr < 2) return; g.save(); g.beginPath(); g.rect(xl, 0, xr, H); g.clip();
      g.fillStyle = LUT[STEEL][f]; for (const X of [-8.6, 7.6]) g.fillRect(cx + X * a, bot, 1.1 * a, max(0, min(y, clip) - bot));
      const run = ((T * 26) % 170) - 60;
      for (let k = 0; k < 5; k++) { const x = cx + (run - k * 17) * a, w = 16.4 * a; if (x > W || x + w < 0) continue; g.fillStyle = paint([120, 40, 30], 41, 0.8, f); g.fillRect(x, top - 3.1 * a, w, 3 * a); g.fillStyle = "#ffdc9c"; g.beginPath(); for (let q = 0; q < 7; q++) g.rect(x + (0.7 + q * 2.25) * a, top - 2.5 * a, 1.5 * a, 1.1 * a); g.fill(); g.fillStyle = "rgba(30,16,8,.8)"; g.beginPath(); for (let q = 0; q < 7; q += 2) g.arc(x + (1.4 + q * 2.25) * a, top - 1.7 * a, 0.3 * a, 0, 7), g.rect(x + (1 + q * 2.25) * a, top - 1.6 * a, 0.8 * a, 0.25 * a); g.fill(); }
      g.fillStyle = LUT[STEEL][f]; g.fillRect(xl, top, xr, bot - top); g.fillStyle = LUT[STEEL2][f]; g.fillRect(xl, top, xr, max(1, 0.22 * a)); g.fillRect(xl, bot - 0.2 * a, xr, max(1, 0.2 * a));
      g.strokeStyle = LUT[STEEL2][f]; g.lineWidth = max(1, 0.14 * a); g.beginPath(); for (let X = -30; X < 30; X += 2.6) { const x = cx + X * a; if (x < -60 || x > W + 60) continue; g.moveTo(x, bot); g.lineTo(x + 1.3 * a, top); g.lineTo(x + 2.6 * a, bot); } g.stroke(); g.restore();
      return;
    }
    case "wires": { const h = 7.8 * a; for (const s of [-1, 1]) { const x = cx + s * 9.8 * a; g.fillStyle = LUT[POLE][f]; g.fillRect(x - 0.1 * a, min(y, clip) - h, max(1, 0.2 * a), h); g.fillRect(x - 1.1 * a, y - h + 0.5 * a, 2.2 * a, max(1, 0.13 * a)); } g.strokeStyle = LUT[POLE][f]; g.lineWidth = max(0.6, 0.03 * a); g.beginPath(); for (const o of [-0.9, 0, 0.9]) { g.moveTo(cx + (-9.8 + o) * a, y - h + 0.5 * a); g.quadraticCurveTo(cx, y - h + 2.6 * a, cx + (9.8 + o) * a, y - h + 0.5 * a); } g.stroke(); return; }
    case "crane": { const x = cx + t.x * a, h = 34 * a, s = t.x > 0 ? -1 : 1; if (x < -40 * a || x > W + 40 * a) return; g.strokeStyle = LUT[STEEL][f]; g.lineWidth = max(1.2, 0.5 * a); g.beginPath(); g.moveTo(x - 3 * a, y); g.lineTo(x - 1 * a, y - h); g.moveTo(x + 3 * a, y); g.lineTo(x + 1 * a, y - h); g.moveTo(x - 9 * s * a, y - h * 0.86); g.lineTo(x + 22 * s * a, y - h * 0.86); g.moveTo(x, y - h * 1.12); g.lineTo(x + 22 * s * a, y - h * 0.86); g.moveTo(x, y - h * 1.12); g.lineTo(x - 9 * s * a, y - h * 0.86); g.moveTo(x, y - h * 1.12); g.lineTo(x, y - h * 0.86); for (let k = 0; k < 4; k++) { g.moveTo(x - (3 - k * 0.5) * a, y - h * k * 0.21); g.lineTo(x + (2.6 - k * 0.5) * a, y - h * (k + 1) * 0.21); } g.stroke(); late("red", x, y - h * 1.12, max(7, 2.2 * a), 0.5 + 0.5 * sin(T * 3), 1); return; }
    case "stack": { const s = t.x > 0 ? 1 : -1; for (let k = 0; k < 3; k++) for (let q = 0; q < 2; q++) { if ((t.c >> (k + q * 2)) & 1 && k) continue; const w = 6 * a, x = cx + (t.x + s * q * 6.2) * a - (s < 0 ? w : 0), yy = y - (k + 1) * 2.6 * a; g.fillStyle = paint(PAINTS[(t.c + k * 3 + q) % 8], 50 + ((t.c + k * 3 + q) % 8), 0.85, f); g.fillRect(x, yy, w, 2.5 * a); g.fillStyle = "rgba(0,0,0,.28)"; g.beginPath(); for (let v = 0; v < 6; v++) g.rect(x + (0.3 + v) * a, yy + 0.2 * a, 0.35 * a, 2.1 * a); g.fill(); } return; }
    case "tower": { // the bridge's own gate, standing in the fog
      const h = 46 * a; g.fillStyle = LUT[STEEL][f]; for (const s of [-1, 1]) { const x = cx + s * 9.4 * a; g.beginPath(); g.moveTo(x - 1.5 * a, y); g.lineTo(x + 1.5 * a, y); g.lineTo(x + 0.8 * a - s * 1.2 * a, y - h); g.lineTo(x - 0.8 * a - s * 1.2 * a, y - h); g.fill(); g.fillStyle = LUT[STEEL2][f]; g.fillRect(x - 1.5 * a, y - 12 * a, 0.3 * a, 12 * a); g.fillStyle = LUT[STEEL][f]; }
      for (const q of [11, 25, 40]) g.fillRect(cx - 9.6 * a, y - q * a, 19.2 * a, 2 * a); g.strokeStyle = LUT[STEEL][f]; g.lineWidth = max(1, 0.55 * a); g.beginPath(); for (const q of [11, 25]) { g.moveTo(cx - 9 * a, y - q * a); g.lineTo(cx + 9 * a, y - (q + 14) * a); g.moveTo(cx + 9 * a, y - q * a); g.lineTo(cx - 9 * a, y - (q + 14) * a); } g.stroke();
      late("red", cx - 8.4 * a, y - h, max(8, 3 * a), 0.8, 1); late("red", cx + 8.4 * a, y - h, max(8, 3 * a), 0.8, 1); return;
    }
    case "best": gantry(t, i); return;
  }
};
const LATE = []; let lates = 0;
/** Light goes on last, over everything. */
const late = (kind, x, y, r, a, m) => { const l = LATE[lates] || (LATE[lates] = {}); lates++; l.k = kind; l.x = x; l.y = y; l.r = r; l.a = a * m; };
const lightUp = () => { g.globalCompositeOperation = "lighter"; for (let i = 0; i < lates; i++) { const l = LATE[i]; glow(l.k, l.x, l.y, l.r, l.a); } lates = 0; g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; };

const cut = (t, q, w) => { t = String(t || ""); if (q.measureText(t).width <= w) return t; const l = [...t]; while (l.length > 1 && q.measureText(l.join("") + "…").width > w) l.pop(); return l.join("").trim() + "…"; };
const gantry = (t, i) => {
  const a = SC[i], y = PY[i], f = FG[i], cx = PX[i], top = y - 8.4 * a, h = 2.5 * a, w = 9.4 * a;
  g.fillStyle = LUT[STEEL2][f]; for (const X of [-8.2, 7.9]) g.fillRect(cx + X * a, top, 0.3 * a, max(0, min(y, CLIP[i]) - top)); g.fillRect(cx - 8.2 * a, top + 0.3 * a, 16.4 * a, 0.22 * a); g.fillRect(cx - 8.2 * a, top + 1.7 * a, 16.4 * a, 0.22 * a);
  if (a < 2.4) return;
  g.fillStyle = "#0d5a45"; g.beginPath(); g.roundRect(cx - w / 2, top - 0.3 * a, w, h + 0.3 * a, 0.2 * a); g.fill(); g.strokeStyle = "#e9efe2"; g.lineWidth = max(1, 0.08 * a); g.beginPath(); g.roundRect(cx - w / 2 + 0.16 * a, top - 0.14 * a, w - 0.32 * a, h - 0.02 * a, 0.14 * a); g.stroke();
  g.fillStyle = "#f3f4e6"; g.textAlign = "left"; g.font = `${(1.25 * a) | 0}px Anton`; g.fillText(cut(best.name, g, 5 * a), cx - w / 2 + 0.55 * a, top + 1.55 * a); g.textAlign = "right"; g.fillStyle = "#ffd25a"; g.fillText(String(best.pts), cx + w / 2 - 0.5 * a, top + 1.55 * a);
  late("white", cx - 3 * a, top - 0.5 * a, 2.5 * a, 0.35, 1); late("white", cx + 3 * a, top - 0.5 * a, 2.5 * a, 0.35, 1);
};

// ---- vehicles ----
const VX = new Float64Array(20), VY = new Float64Array(20), UX = new Float64Array(20), UY = new Float64Array(20);
const GLASS = hex("#1a282c");
let quadX = [0, 0, 0, 0], quadY = [0, 0, 0, 0];
const area = (x0, y0, x1, y1, x2, y2) => (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
/** A patch on the face last kept in quadX/Y: u across, v up. */
const patch = (u0, v0, u1, v1, c) => {
  const [a, b, d, e] = quadX, [k, l, m, n] = quadY; const px = (u, v) => (a + (b - a) * u) * (1 - v) + (e + (d - e) * u) * v, py = (u, v) => (k + (l - k) * u) * (1 - v) + (n + (m - n) * u) * v;
  if (c) g.fillStyle = c; g.beginPath(); g.moveTo(px(u0, v0), py(u0, v0)); g.lineTo(px(u1, v0), py(u1, v0)); g.lineTo(px(u1, v1), py(u1, v1)); g.lineTo(px(u0, v1), py(u0, v1)); g.fill();
};
const patchAt = (u, v) => { const [a, b, d, e] = quadX, [k, l, m, n] = quadY; return [(a + (b - a) * u) * (1 - v) + (e + (d - e) * u) * v, (k + (l - k) * u) * (1 - v) + (n + (m - n) * u) * v]; };
let crush = null, bent = false; // how a wreck is bent: a number for every corner
/** One body, turned by yaw and roll, standing at (X, z). Tells what face it draws, so that it can be dressed. */
const solid = (type, X, Y, z, yaw, roll, pitch, col, id, f, dress, stretch = 1) => {
  at(X, z); const ox = axc + X - camX, i = ai, t = (max(NEAR, z) + off) / SEG - i, oy = lerp(YC[i], YC[i + 1], t) + Y;
  const cy = cos(yaw), sy = sin(yaw), cr = cos(roll), sr = sin(roll), sp = sin(pitch);
  let no = 0;
  for (const p of BODY[type].parts) {
    const n = p.n;
    for (let k = 0; k < n; k++) for (let e = 0; e < 2; e++) {
      let x = e ? p.pts[k][2] : -p.pts[k][2], y = p.pts[k][1] * stretch, zz = p.pts[k][0];
      if (bent) { const c = no * 3; x += crush[c % 60] * 0.8; y += crush[(c + 1) % 60] * (y < 0.45 ? 0.15 : 0.9); zz += crush[(c + 2) % 60] * 0.7 - (zz > 1.2 ? 0.5 : 0); } no++;
      y += zz * sp; const xr = x * cr - y * sr, yr = x * sr + y * cr; const xw = xr * cy + zz * sy, zw = -xr * sy + zz * cy;
      const s = F / max(NEAR, z + zw), px = 640 + (ox + xw) * s, py = HY + (camH - oy - yr) * s; if (e) (VX[k] = px), (VY[k] = py); else (UX[k] = px), (UY[k] = py);
    }
    // its two sides
    for (const e of [0, 1]) {
      const A = e ? VX : UX, B = e ? VY : UY; let ar = 0; for (let k = 0; k < n; k++) { const m = (k + 1) % n; ar += A[k] * B[m] - A[m] * B[k]; }
      if (e ? ar <= 1 : ar >= -1) continue; // only the one that looks at us
      g.fillStyle = p.side === "glass" ? paint(GLASS, 9000, 1, f) : paint(col, id, p.side, f); g.beginPath(); g.moveTo(A[0], B[0]); for (let k = 1; k < n; k++) g.lineTo(A[k], B[k]); g.fill();
      if (dress) dress(p, e ? "right" : "left", -1, A, B);
    }
    for (let k = 0; k < n - 1; k++) {
      if (area(UX[k], UY[k], VX[k], VY[k], VX[k + 1], VY[k + 1]) >= 0) continue;
      const sh = p.shades[k]; g.fillStyle = sh === "glass" || sh === "front" ? paint(GLASS, 9000, sh === "front" ? 1.6 : 1.1, f) : paint(col, id, sh, f);
      g.beginPath(); g.moveTo(UX[k], UY[k]); g.lineTo(VX[k], VY[k]); g.lineTo(VX[k + 1], VY[k + 1]); g.lineTo(UX[k + 1], UY[k + 1]); g.fill();
      if (dress) { quadX[0] = UX[k]; quadX[1] = VX[k]; quadX[2] = VX[k + 1]; quadX[3] = UX[k + 1]; quadY[0] = UY[k]; quadY[1] = VY[k]; quadY[2] = VY[k + 1]; quadY[3] = UY[k + 1]; dress(p, "face", k); }
    }
  }
};
const SHADE = sizes((() => { const s = mk(256, 96), q = s.getContext("2d"); q.shadowColor = "#000"; q.shadowBlur = 26; q.fillStyle = "#000"; q.beginPath(); q.roundRect(34, 30, 188, 36, 18); q.fill(); q.fill(); return s; })());
const MIST = sizes((() => { const s = mk(128, 128), q = s.getContext("2d"); for (let i = 0; i < 26; i++) { const a = R() * 7, r = R() * 34, d = rr(12, 30), x = 64 + cos(a) * r, y = 64 + sin(a) * r, l = q.createRadialGradient(x, y, 0, x, y, d); l.addColorStop(0, "rgba(232,218,196,.13)"); l.addColorStop(1, "rgba(232,218,196,0)"); q.fillStyle = l; q.fillRect(0, 0, 128, 128); } return s; })());
const CONE = GR.slice(8).map((r) => { const s = mk(r * 2, r * 3), q = s.getContext("2d"), l = q.createLinearGradient(0, 0, 0, r * 3); l.addColorStop(0, "rgba(255,160,70,.34)"); l.addColorStop(0.35, "rgba(255,150,60,.12)"); l.addColorStop(1, "rgba(255,150,60,0)"); for (let k = 0; k < 4; k++) { q.globalAlpha = 0.34; q.fillStyle = l; q.beginPath(); q.moveTo(r * 0.93, 0); q.lineTo(r * 1.07, 0); q.lineTo(r * (1.4 + k * 0.15), r * 3); q.lineTo(r * (0.6 - k * 0.15), r * 3); q.fill(); } return s; }), GRC = GR.slice(8);
const under = (X, z, hw, len, a) => { at(X, max(NEAR, z - len / 2)); const x = ax, y = ay, s = as; at(X, z + len / 2); const w = hw * 2.45 * s, h = max(3, (y - ay) * 1.9); g.globalAlpha = a; stamp(SHADE, lerp(x, ax, 0.12) - w / 2, (y + ay) / 2 - h / 2, w, h); g.globalAlpha = 1; return [x, y, s]; };
/** The shadow of a car that lies across the road: its own outline on the ground, a few times over, so that the edge is soft. */
const footprint = (X, z, hw, hl, a, yaw) => {
  const c = cos(yaw), s = sin(yaw); g.fillStyle = "#000"; g.globalAlpha = a;
  for (const k of [1.2, 1.1, 1, 0.9]) { g.beginPath(); for (const [u, v] of [[-1, -0.8], [-0.8, -1], [0.8, -1], [1, -0.8], [1, 0.8], [0.8, 1], [-0.8, 1], [-1, 0.8]]) { const p = u * hw * k, q = v * hl * (k * 0.5 + 0.5); at(X + p * c + q * s, max(NEAR, z - p * s + q * c)); g.lineTo(ax, ay); } g.fill(); }
  g.globalAlpha = 1;
};
/** Four wheels where they are when a car lies across the road. */
const feet = (X, z, hw, len, yaw, up) => { g.fillStyle = "#050708"; for (const [u, v] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { const p = u * (hw - 0.15), q = v * len * 0.3; at(X + p * cos(yaw) + q * sin(yaw), max(NEAR, z - p * sin(yaw) + q * cos(yaw))); g.beginPath(); g.ellipse(ax, ay - (0.3 + up) * as, (0.12 + 0.2 * abs(sin(yaw))) * as, 0.33 * as, 0, 0, 7); g.fill(); } };
const vehicle = (type, X, z, yaw, dir, col, id, blink, c) => {
  const body = type === "police" || type === "taxi" ? "sedan" : type, B = BODY[body], zr = z - B.len / 2; if (zr < NEAR + 0.3) return;
  const f = fogAt(zr), fade = 1 - (f / FOGS) * 0.5, far = F / zr < 16, hurt = !!(c && c.hit); let x, y, s;
  if (hurt) { at(X, max(NEAR, z)); x = ax; y = ay; s = as; footprint(X, z, B.hw, B.len / 2, 0.3, yaw); } else [x, y, s] = under(X, z, B.hw, B.len, 0.72);
  if (x < -300 || x > W + 300) return;
  // wheels
  g.fillStyle = "#050708";
  if (hurt) feet(X, z, B.hw, B.len, yaw, 0);
  else { const wy = min(y, CLIP[ai]); g.fillRect(x - B.hw * 0.95 * s, wy - 0.5 * s, 0.3 * s, 0.5 * s); g.fillRect(x + (B.hw * 0.95 - 0.3) * s, wy - 0.5 * s, 0.3 * s, 0.5 * s); }
  const back = dir > 0, bus = type === "bus", van = type === "van", truck = type === "truck";
  const s1 = F / (z + B.len / 2), wheels = (A, B2, n, where) => { for (const t of where) { const q = lerp(back ? s : s1, back ? s1 : s, t), wx = lerp(A[0], A[n], t), wy = lerp(B2[0], B2[n], t), rw = min(0.4 * q, abs(A[n] - A[0]) * (bus ? 0.045 : truck ? 0.13 : 0.08)); if (rw < 0.8) continue; g.fillStyle = "#050708"; g.beginPath(); g.ellipse(wx, wy, rw, 0.37 * q, 0, 0, 7); g.fill(); if (q > 26) { g.fillStyle = paint([120, 118, 110], 83, 1, f); g.beginPath(); g.ellipse(wx, wy, rw * 0.48, 0.17 * q, 0, 0, 7); g.fill(); } } };
  bent = !!(c && c.hit && crush);
  solid(body, X, 0, z, back ? yaw : PI + yaw, 0, 0, col, id, f, far ? null : (p, what, k, A, B2) => {
    if (what === "face") {
      const lo = k === 0, hi = k === 1;
      if (back ? !(lo || hi) : false) { if (bus && k === 2) patch(0.3, 0.1, 0.7, 0.4, paint(col, id, 1.1, f)); return; }
      if (back && p === B.parts[0]) {
        if (lo) { patch(0.02, 0.05, 0.98, 0.38, paint([70, 74, 74], 71, 1, f)); if (!bus) patch(0.38, 0.45, 0.62, 0.85, "#d9cfae"); }
        if (hi && (type === "sedan" || type === "hatch" || type === "police" || type === "taxi")) { patch(0.03, 0.15, 0.2, 0.62, "#c51d12"); patch(0.8, 0.15, 0.97, 0.62, "#c51d12"); patch(0.05, 0.25, 0.13, 0.5, "#ff6a4a"); patch(0.87, 0.25, 0.95, 0.5, "#ff6a4a"); patch(0.24, 0.5, 0.76, 0.56, paint(col, id, 0.7, f)); }
        if (van && hi) { patch(0.05, 0.4, 0.47, 0.88, paint(GLASS, 9000, 1, f)); patch(0.53, 0.4, 0.95, 0.88, paint(GLASS, 9000, 1, f)); patch(0.49, 0, 0.51, 1, paint(col, id, 0.55, f)); patch(0.01, 0.0, 0.08, 0.3, "#c51d12"); patch(0.92, 0, 0.99, 0.3, "#c51d12"); }
        if (bus && lo) { patch(0.03, 0.3, 0.12, 0.8, "#d3210f"); patch(0.88, 0.3, 0.97, 0.8, "#d3210f"); patch(0.2, 0.5, 0.8, 0.95, paint(col, id, 0.7, f)); }
        if (bus && hi) { patch(0.08, 0.34, 0.92, 0.8, "#ffd99a"); patch(0.08, 0.34, 0.92, 0.42, "#c9924a"); const l = patchAt(0.26, 0.42), m = patchAt(0.5, 0.42), o = patchAt(0.74, 0.42), r = 0.15 * s; g.fillStyle = "#3a2012"; for (const q of [l, m, o]) { g.beginPath(); g.arc(q[0], q[1] - r * 1.6, r, 0, 7); g.rect(q[0] - r * 1.3, q[1] - r * 0.8, r * 2.6, r); g.fill(); } patch(0.3, 0.85, 0.7, 0.98, "#12100c"); const d = patchAt(0.5, 0.875); if (s > 26) { g.font = `${(0.26 * s) | 0}px JetBrains Mono`; g.textAlign = "center"; g.fillStyle = "#ffb52e"; g.fillText("N7 DEPOT", d[0], d[1]); } patch(0.06, 0.03, 0.94, 0.28, "#e2c27a"); patch(0.1, 0.06, 0.5, 0.25, "#a7331f"); }
      }
      if (back && p === B.parts[1] && lo && (type === "sedan" || type === "police" || type === "hatch")) { patch(0.12, 0.1, 0.5, 0.45, "rgba(255,190,120,.10)"); const h = patchAt(0.32, 0.25); g.fillStyle = "rgba(4,7,9,.9)"; g.beginPath(); g.arc(h[0], h[1], 0.13 * s, 0, 7); g.fill(); }
      if (truck && back && p === B.parts[1] && lo) { patch(0.02, 0.2, 0.14, 0.8, "#d3210f"); patch(0.86, 0.2, 0.98, 0.8, "#d3210f"); patch(0.4, 0.2, 0.6, 0.8, "#d9cfae"); }
      if (!back) { const last = p.n - 2; if (p === B.parts[0] && (k === last || k === last - 1)) { if (k === last - 1 || bus) { patch(0.02, 0.3, 0.2, 0.9, "#fff3d6"); patch(0.8, 0.3, 0.98, 0.9, "#fff3d6"); } } if (bus && k === 3) { patch(0.05, 0.12, 0.95, 0.72, "#33424a"); patch(0.2, 0.02, 0.8, 0.12, "#12100c"); } }
    } else if (bus) { const n = p.n, lx = (u) => lerp(A[1], A[4], u), t0 = (u) => lerp(B2[2], B2[3], u), b0 = (u) => lerp(B2[1], B2[4], u); g.fillStyle = "#ffd28c"; g.beginPath(); for (let q = 0; q < 7; q++) { const u = 0.05 + q * 0.133, v = u + 0.1; g.moveTo(lx(u), lerp(t0(u), b0(u), 0.18)); g.lineTo(lx(v), lerp(t0(v), b0(v), 0.18)); g.lineTo(lx(v), lerp(t0(v), b0(v), 0.62)); g.lineTo(lx(u), lerp(t0(u), b0(u), 0.62)); } g.fill(); wheels(A, B2, p.n - 1, [0.17, 0.8]); }
    else if (truck || p === B.parts[0]) {
      const n = p.n - 1; if (type === "police") { g.fillStyle = paint([44, 92, 176], 82, 1, f); g.beginPath(); g.moveTo(A[1], lerp(B2[1], B2[2], 0.15)); g.lineTo(A[n - 1], lerp(B2[n - 1], B2[n - 2], 0.15)); g.lineTo(A[n - 1], lerp(B2[n - 1], B2[n - 2], 0.75)); g.lineTo(A[1], lerp(B2[1], B2[2], 0.6)); g.fill(); }
      wheels(A, B2, n, truck ? [p === B.parts[0] ? 0.55 : 0.25] : [0.2, 0.79]);
    }
  });
  bent = false; if (abs(yaw) > 0.45) return;
  if (truck && back) { // what it carries, tied down badly
    const n = c ? c.load : 6; for (let k = n - 1; k >= 0; k--) { const row = floor(k / 3), xx = X + ((k % 3) - 1) * 0.72 + (row & 1 ? 0.1 : 0), wob = sin(T * 5 + k) * 0.03 * (c && c.shed ? 2.4 : 1); at(xx, z - 2.4); const q = 0.7 * as, yy = ay - (1.02 + row * 0.68) * as; g.save(); g.translate(ax, yy - q / 2); g.rotate(wob); g.fillStyle = paint([176, 120, 62], 72, 0.9, f); g.fillRect(-q / 2, -q / 2, q, q); g.fillStyle = paint([120, 76, 36], 73, 0.8, f); g.fillRect(-q / 2, -q * 0.2, q, q * 0.08); g.fillRect(-q / 2, q * 0.14, q, q * 0.08); g.fillStyle = "#e8761c"; for (const o of [-0.28, 0, 0.28]) { g.beginPath(); g.arc(o * q, -q * 0.46, q * 0.17, PI, 0); g.fill(); } g.restore(); }
  }
  const w = B.hw * (bus ? 0.86 : 0.8) * s, ly = y - (truck ? 0.8 : bus ? 0.9 : 0.78) * s;
  if (back) { late("red", x - w, ly, max(6, 1.15 * s), 0.85, fade); late("red", x + w, ly, max(6, 1.15 * s), 0.85, fade); }
  else { late("white", x - w * 0.9, y - 0.7 * s, max(13, 2.9 * s), 1, fade); late("white", x + w * 0.9, y - 0.7 * s, max(13, 2.9 * s), 1, fade); }
  if (blink && sin(T * 14) > 0) late("amber", x + blink * w * 1.05, ly, max(8, 1.3 * s), 1, fade);
  if (bus) late("shop", x, y - 2.1 * s, 2.2 * s, 0.35, fade);
  if (type === "police") { const on = sin(T * 13) > 0, yy = y - 1.62 * s; at(X, z); const q = as, xx = ax; g.fillStyle = "#e8ecec"; g.fillRect(xx - 0.5 * q, ay - 1.62 * q, q, 0.14 * q); g.fillStyle = on ? "#ff2a16" : "#3a0f0c"; g.fillRect(xx - 0.5 * q, ay - 1.64 * q, 0.42 * q, 0.16 * q); g.fillStyle = on ? "#0c1a3a" : "#3b7bff"; g.fillRect(xx + 0.08 * q, ay - 1.64 * q, 0.42 * q, 0.16 * q); late(on ? "red" : "blue", xx + (on ? -0.3 : 0.3) * q, ay - 1.56 * q, max(16, 4.2 * q), 1, fade); }
};
const scooter = (c, z) => {
  at(c.x, z); const s = as, x = ax, y = min(ay, CLIP[ai]); if (s < 3) return; const f = fogAt(z);
  g.save(); g.translate(x, y); g.rotate(c.lean); const B = (X, Y, w, h, col, r = 0) => { g.fillStyle = col; g.beginPath(); g.roundRect((X - w / 2) * s, -Y * s, w * s, h * s, r * s); g.fill(); };
  if (c.dir > 0) { B(0, 0.5, 0.15, 0.5, "#050708", 0.05); B(0, 0.85, 0.42, 0.42, paint([190, 60, 40], 74, 1, f), 0.1); B(0, 0.62, 0.2, 0.1, "#ff2a16"); B(0, 1.45, 0.46, 0.65, paint([44, 62, 58], 75, 1, f), 0.12); B(0, 1.36, 0.62, 0.55, paint([226, 170, 50], 76, 1, f), 0.04); B(0, 1.2, 0.36, 0.2, paint([60, 30, 20], 77, 1, f), 0.02); B(0, 1.8, 0.3, 0.32, paint([230, 224, 205], 78, 1, f), 0.14); B(0, 1.62, 0.27, 0.06, "#141a1c"); }
  else { B(0, 0.5, 0.15, 0.5, "#050708", 0.05); B(0, 1.0, 0.36, 0.55, paint([60, 110, 100], 79, 1, f), 0.1); B(0, 1.5, 0.48, 0.65, paint([40, 44, 52], 80, 1, f), 0.12); B(0, 1.05, 0.72, 0.06, "#0b0e0f"); B(0, 1.8, 0.3, 0.32, paint([200, 70, 40], 81, 1, f), 0.14); B(0, 1.72, 0.24, 0.12, "#0d1416", 0.04); }
  g.restore(); late(c.dir > 0 ? "red" : "white", x, y - 0.72 * s, max(6, (c.dir > 0 ? 1 : 2.4) * s), 0.95, 1 - (f / FOGS) * 0.5);
};

// ---- who drives ----
const P = hotseat.players;
let T = 0, frame = 0, dist = 0, speed = 0, x = 1.7, vx = 0, boost = 0, pts = 0, tips = 0, shakeY = 0, shake = 0, mode = "run", modeT = 0, slow = 1, slowT = 0, bot = true, idle = 99, own = false, best = { name: "The boss", pts: 600 }, passed = false, bestPut = false, lastName = "", flip = 0, yaw = 0, roll = 0, pitch = 0, runT = 0;
let cars = [], bits = [], crates = [], pops = [], spray = [], spawnAt = 0, aim = null, pointer = false, held = false, botX = 1.7, botT = 0, wreck = null, wipe = 0, snap = mk(W, H), receipt = 0, record = false, meterK = 0, flapT = 0;
const LANES = [-5.15, -1.75, 1.75, 5.15], ZP = 8.8;
const me = () => P[0] || { name: "", color: "#e0502e" };
const COLOURS = {};
const mine = () => { const h = me().color || "#e0502e"; if (!COLOURS[h]) { let c = hex(h.length === 7 ? h : "#e0502e"); const l = lum(c); if (l < 0.28) c = mix(c, [255, 255, 255], 0.28 - l + 0.08); if (l > 0.82) c = mix(c, [40, 30, 20], 0.2); COLOURS[h] = c; } return COLOURS[h]; };
const start = () => { reset(); cars = []; crates = []; bits = []; pops = []; dist = 0; speed = 17; x = 1.75; vx = 0; boost = 0; pts = tips = 0; own = !bot; mode = "run"; modeT = 0; slow = 1; passed = bestPut = record = false; wreck = null; crush = null; spawnAt = 70; botX = 1.75; receipt = 0; yaw = roll = pitch = 0; runT = 0; dawn = 0; fogTo = fogNight.slice(); if (aim !== null && idle > 2) aim = null; fill(); };
const spawn = (z) => {
  const t = clamp(runT / 90, 0, 1), left = R() < 0.42, r = R(), lane = left ? (R() < 0.5 ? 0 : 1) : R() < 0.5 ? 2 : 3, dir = left ? -1 : 1;
  for (const c of cars) if (abs(c.z - z) < 11 && abs(c.x - LANES[lane]) < 2.6) return;
  let near = 0; for (const c of cars) if (abs(c.z - z) < 14) near++; if (near >= 2) return;
  const type = r < 0.3 ? "sedan" : r < 0.5 ? "hatch" : r < 0.64 ? "van" : r < 0.75 ? "bus" : r < 0.88 ? "scooter" : r < 0.95 ? "truck" : "police", b = BODY[type === "police" ? "sedan" : type] || { hw: 0.36, len: 1.8 }, ci = floor(R() * 8);
  const v = type === "scooter" ? rr(15, 19) : type === "bus" || type === "truck" ? rr(9, 12) : rr(11, 16);
  cars.push({ type: dir < 0 && type === "truck" ? "van" : type, x: LANES[lane], lane, to: LANES[lane], z, v: v * dir, dir, hw: b.hw, len: b.len, col: type === "police" ? hex("#dfe3df") : type === "bus" ? hex(pick(["#a8281c", "#1f6a5c", "#c98a22"])) : PAINTS[ci], id: type === "police" ? 90 : type === "bus" ? 91 + floor(R() * 5) : 100 + ci, near: 9, done: false, lean: 0, ph: R() * 6, change: rr(2, 9), blink: 0, load: 9, shed: 0, yaw: 0 });
  const c = cars[cars.length - 1]; if (c.type === "bus") c.id = c.col[0] > 190 ? 91 : c.col[0] > 100 ? 92 : 93;
};
const fill = () => { for (let z = 60; z < 270; z += rr(22, 34)) spawn(z); spawnAt = 270; };

// ---- sound ----
const AC = new AudioContext(), out = AC.createGain(), wet = AC.createDelay(), wetG = AC.createGain(), wetF = AC.createBiquadFilter(), fx = AC.createGain(), bed = AC.createGain();
out.gain.value = 0.8; fx.gain.value = 0.72; fx.connect(out); bed.connect(out); out.connect(AC.destination); wet.delayTime.value = 0.21; wetG.gain.value = 0.33; wetF.type = "lowpass"; wetF.frequency.value = 1900; wet.connect(wetF); wetF.connect(wetG); wetG.connect(wet); wetG.connect(out);
const NOISE = AC.createBuffer(1, 48000 * 2, 48000); { const d = NOISE.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; }
const tone = (type, f, t, len, vol, o = {}) => { const n = AC.createOscillator(), a = AC.createGain(); n.type = type; n.frequency.setValueAtTime(f, t); if (o.to) n.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || len)); a.gain.value = 0; a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(vol, t + (o.a || 0.005)); a.gain.exponentialRampToValueAtTime(0.0008, t + len); n.connect(a); let e = a; if (o.cut) { const l = AC.createBiquadFilter(); l.type = "lowpass"; l.frequency.setValueAtTime(o.cut, t); if (o.cutTo) l.frequency.exponentialRampToValueAtTime(o.cutTo, t + len); a.connect(l); e = l; } if (o.pan) { const p = AC.createStereoPanner(); p.pan.value = o.pan; e.connect(p); e = p; } e.connect(o.bed ? bed : fx); if (o.wet) e.connect(wet); n.start(t); n.stop(t + len + 0.03); };
const hiss = (t, len, vol, f, o = {}) => { const n = AC.createBufferSource(), a = AC.createGain(), l = AC.createBiquadFilter(); n.buffer = NOISE; n.playbackRate.value = o.rate || 1; l.type = o.type || "bandpass"; l.Q.value = o.q || 0.8; l.frequency.setValueAtTime(f, t); if (o.to) l.frequency.exponentialRampToValueAtTime(o.to, t + len); a.gain.value = 0; a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(vol, t + (o.a || 0.004)); a.gain.exponentialRampToValueAtTime(0.0008, t + len); n.connect(l); l.connect(a); let e = a; if (o.pan) { const p = AC.createStereoPanner(); p.pan.value = o.pan; a.connect(p); e = p; } e.connect(o.bed ? bed : fx); if (o.wet) e.connect(wet); n.start(t, R() * 1.2); n.stop(t + len + 0.03); };
// always there: rain, tyres on water, the engine
const loop = (f, q, type) => { const n = AC.createBufferSource(), l = AC.createBiquadFilter(), a = AC.createGain(); n.buffer = NOISE; n.loop = true; l.type = type; l.frequency.value = f; l.Q.value = q; a.gain.value = 0; n.connect(l); l.connect(a); a.connect(bed); n.start(); return { l, a, n }; };
const rainS = loop(2600, 0.4, "bandpass"), roadS = loop(480, 0.6, "bandpass"), eng = AC.createOscillator(), eng2 = AC.createOscillator(), engF = AC.createBiquadFilter(), engG = AC.createGain();
eng.type = "sawtooth"; eng2.type = "square"; engF.type = "lowpass"; engF.frequency.value = 260; engG.gain.value = 0.05; eng.connect(engF); eng2.connect(engF); engF.connect(engG); engG.connect(bed); eng.start(); eng2.start();
const CH = [[45, [60, 64, 67, 71]], [50, [60, 65, 69, 72]], [43, [59, 62, 65, 69]], [48, [59, 64, 67, 74]], [41, [57, 60, 64, 67]], [47, [57, 62, 65, 69]], [40, [56, 62, 64, 71]], [45, [60, 64, 67, 72]]];
const hz = (m) => 440 * pow(2, (m - 69) / 12);
let beat = 0, beatAt = 0.1; const BPM = 76, STEP = 60 / BPM / 2;
const music = () => { while (beatAt < AC.currentTime + 0.12) { const t = beatAt, b = beat % 16, [root, ch] = CH[floor(beat / 8) % CH.length], sw = beat & 1 ? 0.045 : 0;
  if (beat % 8 === 0) ch.forEach((n, i) => { tone("sine", hz(n), t + i * 0.018, 2.5, 0.034, { a: 0.02, bed: 1, wet: 1 }); tone("triangle", hz(n + 12), t + i * 0.018, 0.9, 0.007, { a: 0.004, bed: 1, wet: 1 }); });
  if (beat % 8 === 5) tone("sine", hz(ch[2] + 12), t + sw, 0.9, 0.02, { bed: 1, wet: 1 });
  if (b === 0 || b === 3 || b === 8 || b === 11 || b === 14) tone("triangle", hz(root - (b === 11 ? -7 : 0)), t + sw, 0.42, 0.085, { bed: 1, cut: 500, a: 0.012 });
  hiss(t + sw, beat & 1 ? 0.05 : 0.09, beat % 4 === 2 ? 0.03 : 0.011, 6800, { type: "highpass", bed: 1 });
  if (b % 8 === 4) hiss(t, 0.16, 0.04, 1700, { bed: 1, q: 0.6 });
  if (b % 8 === 0) tone("sine", 92, t, 0.16, 0.1, { to: 44, bed: 1 });
  beat++; beatAt += STEP; } };
const say = {
  miss(two) { const t = AC.currentTime, n = two ? [76, 81, 86] : [74, 79]; hiss(t, 0.3, 0.3, 900, { to: 260, q: 1.1, pan: vx > 0 ? -0.4 : 0.4 }); n.forEach((m, i) => { tone("triangle", hz(m), t + 0.05 + i * 0.075, 0.42, 0.13, { wet: 1 }); tone("sine", hz(m + 12), t + 0.05 + i * 0.075, 0.3, 0.05, { wet: 1 }); }); },
  horn(p) { const t = AC.currentTime; for (const f of [311, 392]) tone("sawtooth", f, t, 0.36, 0.05, { a: 0.02, cut: 1300, to: f * 0.9, pan: p, wet: 1 }); },
  crash() { const t = AC.currentTime; hiss(t, 0.5, 0.42, 1500, { to: 160, q: 0.4 }); hiss(t + 0.02, 0.9, 0.17, 4600, { q: 0.6, wet: 1 }); tone("sine", 118, t, 0.5, 0.5, { to: 34 }); tone("sawtooth", 190, t, 0.22, 0.14, { to: 50, cut: 1000 }); for (let i = 0; i < 6; i++) tone("triangle", rr(900, 2700), t + 0.08 + i * rr(0.05, 0.1), 0.18, 0.06, { wet: 1 }); hiss(t + 0.1, 1.1, 0.16, 1200, { to: 700, q: 5 }); },
  scrape() { const t = AC.currentTime; hiss(t, 0.14, 0.16, 2600, { q: 3 }); },
  tick() { const t = AC.currentTime; hiss(t, 0.028, 0.12, 3400, { q: 2 }); tone("square", 420, t, 0.02, 0.03); },
  bell() { const t = AC.currentTime; for (const [m, v] of [[84, 0.16], [91, 0.09], [96, 0.05]]) tone("sine", hz(m), t, 1.1, v, { wet: 1 }); },
  boost() { const t = AC.currentTime; hiss(t, 0.5, 0.2, 260, { to: 1500, q: 0.9 }); tone("sawtooth", 70, t, 0.45, 0.13, { to: 150, cut: 600 }); },
  wiper() { const t = AC.currentTime; hiss(t, 0.5, 0.28, 520, { to: 1400, q: 2, a: 0.1 }); tone("sine", 130, t + 0.46, 0.12, 0.3, { to: 60 }); },
  crate() { const t = AC.currentTime; hiss(t, 0.18, 0.42, 1100, { q: 0.8 }); tone("triangle", 190, t, 0.14, 0.36, { to: 80 }); tone("square", 330, t + 0.03, 0.05, 0.08); },
  hail() { const t = AC.currentTime; [79, 83, 86, 91].forEach((m, i) => { tone("triangle", hz(m), t + i * 0.08, 0.6, 0.13, { wet: 1 }); tone("sine", hz(m - 12), t + i * 0.08, 0.5, 0.08, { wet: 1 }); }); },
};

// ---- hands ----
addEventListener("pointermove", (e) => { if (abs(e.clientX - (aim === null ? -99 : aim)) > 1.5 || held) { aim = e.clientX; pointer = true; idle = 0; } });
addEventListener("pointerdown", (e) => { aim = e.clientX; pointer = held = true; idle = 0; });
addEventListener("pointerup", () => { held = false; idle = 0; });
hotseat.on("join", () => { flip = 1; idle = own ? 0 : max(idle, 3); });

const crash = (o, vz) => {
  if (mode !== "run") return; mode = "crash"; modeT = 0; slow = 0.22; slowT = 0.5; shake = 1; say.crash();
  crush = Float64Array.from({ length: 60 }, () => rr(-0.17, 0.17));
  const s = sign(x - o.x) || 1; wreck = { vy: 5.2, y: 0, yaw: 0, vyaw: s * rr(7.5, 10), vx: s * rr(3, 5), roll: 0, vroll: s * -rr(1.5, 3), v: speed * 0.55, bounce: 0 };
  o.hit = { vyaw: -s * rr(2, 4), vx: -s * 2.5, v: o.v + (o.dir > 0 ? speed * 0.35 : speed * 0.3) };
  for (let i = 0; i < 34; i++) bits.push({ k: "glass", x: x + rr(-0.8, 0.8), y: rr(0.4, 1.3), z: dist + ZP + rr(-1, 2.4), vx: rr(-6, 6), vy: rr(2, 8), vz: rr(-5, 16), r: R() * 6, vr: rr(-12, 12), s: rr(0.05, 0.13), c: pick(["#ffd9a0", "#cfe6e0", "#ff5a3a", "#ffffff"]), t: rr(0.8, 1.6) });
  const stuff = ["shirt", "shirt", "sock", "duck", "case", "shirt", "hub", "duck", "sock", "shirt"]; stuff.forEach((k, i) => bits.push({ k, x: x + rr(-0.5, 0.5), y: 1.1, z: dist + ZP - 1.6, vx: rr(-4.4, 4.4), vy: rr(5.5, 10), vz: speed * 0.35 + rr(-3, 6), r: R() * 6, vr: rr(-7, 7), s: k === "case" ? 0.75 : k === "hub" ? 0.36 : 0.5, c: pick(["#f2e6cc", "#c9502e", "#2f7a72", "#e4b23c", "#8fb3c0"]), t: 3 }));
  const by = own ? Math.round(pts) : 0; record = by > best.pts; if (by > 0) { hotseat.score(me(), by); if (record) { best = { name: me().name || "Someone", pts: by }; } }
};
const sign = Math.sign;
const pop = (txt, X, z, c) => pops.push({ txt, x: X, z, t: 0, c });

let last = 0;
const sim = (real) => {
  T += real; idle += real; frame++;
  const p = me();
  const L = P[0].left, Rt = P[0].right, A = P[0].a;
  if (L || Rt || A) { idle = 0; if (L || Rt) pointer = false; }
  if (held) idle = 0;
  const was = bot; bot = idle > (own ? 10 : 6) || p.here === false;
  // A run belongs to whoever drives it: left alone it is paid out, and whoever comes back starts a fresh one.
  if (bot && own && mode === "run") { own = false; const by = Math.round(pts); if (by > 0) hotseat.score(p, by); if (by > best.pts) best = { name: p.name || "Someone", pts: by }; }
  if (was && !bot && mode === "run") { flapT = 1; say.tick(); if (pts > 60) snapNow = true; else own = true; }
  if (p.name !== lastName) { lastName = p.name; flip = 1; }
  flip = max(0, flip - real * 2.2); flapT = max(0, flapT - real * 3); shake = max(0, shake - real * 1.6); meterK = max(0, meterK - real * 3);
  if (slowT > 0) { slowT -= real; if (slowT <= 0) slowT = 0; } slow += ((slowT > 0 ? slow : 1) - slow) * min(1, real * 7);
  const dt = real * slow; modeT += real;
  // light, by the hour
  if (mode === "run") runT += dt;
  dawn = smooth(70, 150, runT);
  const sec = VIS[12] ? VIS[12].k : "old", nf = { old: "#442f1d", bridge: "#54483c", docks: "#33291f", tunnel: "#8a4c18", hill: "#2d2a2a", boulevard: "#473020" }[sec];
  const target = mix(hex(nf), sec === "tunnel" ? hex(nf) : fogDawn, dawn), k = min(1, dt * 0.9); for (let i = 0; i < 3; i++) fogNow[i] += (target[i] - fogNow[i]) * k;
  fogK += ((sec === "bridge" ? 1 / 74 : sec === "tunnel" ? 1 / 190 : sec === "docks" ? 1 / 120 : 1 / 140) - fogK) * k * 0.7;
  if (frame % 40 === 0) fogCss.clear();
  if (mode === "run") {
    let want = 0, go = false;
    if (bot) {
      botT -= dt;
      if (botT <= 0) { botT = 0.16; let bs = -1e9; for (const l of [1.75, 5.15, -1.75, 3.4, -5.15, 0]) { let s = -abs(l - x) * 0.55 - (l < 0 ? 5 : 0) - abs(l - 1.75) * 0.2; for (const c of cars) { const gap = c.z - dist - ZP, cl = speed - c.v; if (gap < -5 || gap > 95) continue; const t = gap / max(1, cl); if (t > 3.4) continue; const w = c.hw + 1.55; if (abs(c.x - l) < w) s -= 60 / (0.35 + max(0, t)); else if (gap < 6 && (c.x - x) * (c.x - l) < 0) s -= 90; } for (const c of crates) { const gap = c.z - dist - ZP; if (gap > 0 && gap < 50 && abs(c.x - l) < 1.3) s -= 14; } if (s > bs) (bs = s), (botX = l); } }
      want = clamp((botX - x) * 1.5, -1, 1);
    } else if (pointer && aim !== null) { at(0, ZP); const tx = clamp(((aim - 640) / 640) * 7.4, -6.2, 6.2); want = clamp((tx - x) * 1.15 - vx * 0.03, -1, 1); go = held; }
    else { want = (Rt ? 1 : 0) - (L ? 1 : 0); }
    if (!bot && A) go = true;
    if (go && boost < 0.1) say.boost();
    boost += ((go ? 1 : 0) - boost) * min(1, dt * (go ? 3.4 : 2));
    const top = 27 + 13 * smooth(0, 100, runT) + boost * 15; speed += (top - speed) * min(1, dt * (speed < top ? 0.9 + boost : 1.4));
    vx += (want * (8.6 + speed * 0.09) - vx) * min(1, dt * 6.2);
    const s = segAt(floor((dist + ZP) / SEG)); x += (vx - s.curve * speed * 1.15) * dt;
    if (abs(x) > 6.15) { x = clamp(x, -6.15, 6.15); vx *= 0.4; speed *= 1 - dt * 0.9; if (R() < dt * 22) { bits.push({ k: "spark", x: x + sign(x) * 0.95, y: 0.35, z: dist + ZP - 1, vx: -sign(x) * rr(1, 5), vy: rr(1, 5), vz: speed * rr(0.5, 0.9), r: 0, vr: 0, s: 0.05, c: "#ffd08a", t: 0.5 }); shake = max(shake, 0.12); } if (frame % 8 === 0) say.scrape(); }
    dist += speed * dt; const gain = speed * dt; pts += gain;
    yaw += (vx * 0.028 - yaw) * min(1, dt * 9); roll += (vx * 0.011 - roll) * min(1, dt * 6); pitch += ((boost > 0.1 && boost < 0.9 ? 0.03 : 0) - pitch) * min(1, dt * 5);
    if (own && !passed && pts > best.pts) { passed = true; say.hail(); hotseat.score(p, Math.round(pts)); meterK = 1; for (let i = 0; i < 40; i++) bits.push({ k: "paper", x: rr(-7, 7), y: rr(6, 8), z: dist + ZP + rr(4, 26), vx: rr(-1, 1), vy: rr(-1, 1), vz: speed * 0.75, r: R() * 6, vr: rr(-8, 8), s: rr(0.12, 0.22), c: pick(["#ffd25a", "#f3f4e6", "#ff6a3a", css(mine())]), t: 2.6 }); }
    if (!bestPut && best.pts - pts < 230 && best.pts > pts) { bestPut = true; const n = floor((dist + ZP + best.pts - pts) / SEG) + 1; segAt(n).things.push({ k: "best", x: 0 }); }
  } else if (mode === "crash") {
    const w = wreck; w.vy -= 19 * dt; w.y += w.vy * dt; if (w.y < 0) { w.y = 0; if (w.vy < -2) { w.vy *= -0.34; shake = max(shake, 0.4); w.roll *= 0.4; w.vroll *= -0.3; for (let i = 0; i < 6; i++) bits.push({ k: "spark", x: x + rr(-1, 1), y: 0.1, z: dist + ZP, vx: rr(-5, 5), vy: rr(1, 4), vz: w.v, r: 0, vr: 0, s: 0.05, c: "#ffd08a", t: 0.5 }); } else w.vy = 0; }
    const gr = w.y <= 0.01 ? 1 : 0; w.vyaw *= 1 - dt * (0.5 + gr * 1.7); w.yaw += w.vyaw * dt; w.vroll *= 1 - dt * 3 * gr; w.roll = clamp(w.roll + w.vroll * dt, -0.5, 0.5); if (gr) w.roll *= 1 - dt * 5; w.v *= 1 - dt * (0.5 + gr * 1.5); w.vx *= 1 - dt * (0.4 + gr * 1.4); x = clamp(x + w.vx * dt, -6, 6); dist += w.v * dt; speed = w.v; yaw = w.yaw; roll = w.roll;
    if (R() < real * 16) bits.push({ k: "smoke", x: x + rr(-0.5, 0.5), y: 0.9 + w.y, z: dist + ZP + 1.4 * cos(yaw), vx: rr(-0.6, 0.6), vy: rr(1.1, 2.2), vz: w.v * 0.6, r: 0, vr: 0, s: rr(0.5, 0.9), c: "", t: 1.4 });
    receipt = clamp((modeT - 0.75) / 0.8, 0, 1); if (receipt > 0 && receipt < 1 && frame % 5 === 0) say.tick(); if (record && modeT > 1.55 && modeT - real <= 1.55) { say.bell(); say.hail(); shake = 0.2; }
    if (modeT > 2.75) { snapNow = true; }
  }
  // the others
  for (const c of cars) {
    if (c.hit) { c.hit.v *= 1 - dt * 1.4; c.v = c.hit.v; c.yaw += c.hit.vyaw * dt; c.hit.vyaw *= 1 - dt * 1.8; c.x += c.hit.vx * dt; c.hit.vx *= 1 - dt * 1.5; c.z += c.v * dt; continue; }
    c.z += c.v * dt; const gap = c.z - dist - ZP;
    if (c.type === "scooter") { const w = sin(T * 1.7 + c.ph) * 1.5; const nx = clamp(c.to + w, c.dir > 0 ? 0.7 : -6.3, c.dir > 0 ? 6.3 : -0.7); c.lean += (clamp((nx - c.x) * 0.22, -0.34, 0.34) - c.lean) * 0.2; c.x += (nx - c.x) * min(1, dt * 2.4); }
    else { c.change -= dt; if (c.change < 0 && !c.blink && gap > 26 && runT > 9 && c.type !== "bus") { const o = c.dir > 0 ? (c.lane === 2 ? 3 : 2) : c.lane === 0 ? 1 : 0; let ok = true; for (const d of cars) if (d !== c && abs(d.z - c.z) < 14 && abs(d.x - LANES[o]) < 2) ok = false; c.change = rr(4, 11); if (ok && R() < 0.55) { c.blink = sign(LANES[o] - c.x) * c.dir; c.next = o; c.wait = 0.9; } }
      if (c.blink) { c.wait -= dt; if (c.wait < 0) { c.lane = c.next; c.to = LANES[c.lane]; if (abs(c.x - c.to) < 0.1) c.blink = 0; } } const d = clamp((c.to - c.x) * 1.4, -2.1, 2.1); c.x += d * dt; c.yaw = d * 0.05 * c.dir; }
    for (const d of cars) if (d !== c && d.dir === c.dir && abs(d.x - c.x) < 1.9) { const q = (d.z - c.z) * c.dir; if (q > 0 && q < 11 && abs(d.v) < abs(c.v)) c.v += (d.v - c.v) * min(1, dt * 2); }
    if (c.type === "truck" && !c.shed && gap < 62 && gap > 20) { c.shed = 1; c.next2 = 0.1; }
    if (c.shed && c.load > 2 && gap > 9 && (c.next2 -= dt) < 0) { c.next2 = rr(0.35, 0.7); c.load--; crates.push({ x: c.x + rr(-0.7, 0.7), y: 2.2, z: c.z - 3.3, vx: rr(-2.6, 2.6), vy: 2.4, v: c.v * 0.6, r: 0, vr: rr(-5, 5), t: 0 }); say.crate(); }
    if (mode !== "run") continue;
    // near, nearer, hit
    const half = c.len / 2 + 2.0, side = abs(c.x - x) - c.hw - 0.84;
    if (abs(gap) < half) { if (side < -0.2 && abs(gap) < half - 0.35) { crash(c); break; } if (side < c.near) c.near = side; }
    else if (!c.done && (c.dir > 0 ? gap < -half : gap < -half) && c.near < 9) { c.done = true; if (c.near < 0.95 && speed > 18) { const two = c.dir < 0 || c.near < 0.35, add = two ? 100 : 50; tips += add; pts += add; pop("+" + add, c.x, c.z, two ? "#ffd25a" : "#fff0cc"); slow = two ? 0.42 : 0.6; slowT = two ? 0.26 : 0.16; shake = max(shake, 0.18); meterK = 1; say.miss(two); if (R() < 0.6) say.horn(c.x > x ? 0.5 : -0.5); } else c.near = 9; }
  }
  for (const c of crates) {
    c.t += dt; c.vy -= 16 * dt; c.y += c.vy * dt; c.r += c.vr * dt; if (c.y < 0.42) { c.y = 0.42; if (c.vy < -1.4) { c.vy *= -0.42; c.vr *= 0.6; } else { c.vy = 0; c.vr *= 1 - dt * 5; c.r += (Math.round(c.r / (PI / 2)) * (PI / 2) - c.r) * min(1, dt * 9); } c.v *= 1 - dt * 1.6; } c.x = clamp(c.x + c.vx * dt, -6.4, 6.4); c.vx *= 1 - dt * 1.2; c.z += c.v * dt;
    const gap = c.z - dist - ZP; if (mode === "run" && !c.gone && abs(gap) < 2.5 && abs(c.x - x) < 1.3 && c.y < 1.6) { c.gone = true; say.crate(); shake = max(shake, 0.4); speed *= 0.8; slow = 0.55; slowT = 0.1; tips += 10; pts += 10; pop("+10", c.x, c.z, "#ff9a3c"); for (let i = 0; i < 16; i++) bits.push({ k: "orange", x: c.x + rr(-0.4, 0.4), y: rr(0.3, 1.2), z: c.z, vx: rr(-6, 6), vy: rr(3, 8.5), vz: speed + rr(-4, 9), r: 0, vr: 0, s: 0.13, c: pick(["#f07a18", "#ff9a2e", "#d9620e"]), t: 2.2 }); for (let i = 0; i < 7; i++) bits.push({ k: "plank", x: c.x, y: 0.7, z: c.z, vx: rr(-5, 5), vy: rr(3, 7), vz: speed + rr(-2, 7), r: R() * 6, vr: rr(-10, 10), s: rr(0.4, 0.7), c: "#a87440", t: 1.6 }); }
  }
  for (const b of bits) { b.t -= dt; if (b.k === "smoke") { b.s += dt * 1.1; b.vy *= 1 - dt * 0.6; } else if (b.k === "paper") { b.vy = max(-1.6, b.vy - 3 * dt); b.vx += sin(T * 5 + b.r) * dt * 6; } else b.vy -= (b.k === "shirt" || b.k === "sock" ? 9 : 17) * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.r += b.vr * dt; if (b.y < 0.06 && b.vy < 0) { b.y = 0.06; b.vy *= b.k === "orange" || b.k === "duck" ? -0.5 : -0.25; b.vx *= 0.7; b.vr *= 0.6; b.vz *= 0.86; } }
  if (bits.length) bits = bits.filter((b) => b.t > 0 && b.z - dist > 0.5); if (bits.length > 160) bits.splice(0, bits.length - 160);
  if (crates.length) crates = crates.filter((c) => !c.gone && c.z - dist > 0.5); cars = cars.filter((c) => c.z - dist > -6 && c.z - dist < 330);
  for (const q of pops) q.t += real; if (pops.length) pops = pops.filter((q) => q.t < 1);
  spawnAt -= (speed - 4) * dt; if (spawnAt < 262 && mode === "run") { spawn(dist + 272); spawnAt = 262 + lerp(30, 15, smooth(0, 80, runT)) * rr(0.75, 1.25); }
  camX += (x * 0.74 - camX) * min(1, real * 7); F = 830 - boost * 95; camH = 2.95 - boost * 0.2;
  const low = base - 2; if (segs.size > 90) for (const n of segs.keys()) { if (n < low) segs.delete(n); else break; }
  // sound follows
  music(); const t = AC.currentTime, tun = VIS[1] && VIS[1].tunnel; eng.frequency.setTargetAtTime(36 + speed * 1.55 + boost * 18, t, 0.06); eng2.frequency.setTargetAtTime((36 + speed * 1.55 + boost * 18) / 2, t, 0.06); engF.frequency.setTargetAtTime(190 + speed * 7 + boost * 420, t, 0.08); engG.gain.setTargetAtTime(mode === "crash" ? 0.004 : 0.034 + boost * 0.03, t, 0.1); rainS.a.gain.setTargetAtTime(tun ? 0.004 : 0.034, t, 0.25); roadS.a.gain.setTargetAtTime(clamp(speed / 50, 0, 1) * (tun ? 0.1 : 0.062), t, 0.1); roadS.l.frequency.setTargetAtTime(280 + speed * 11, t, 0.1);
};
let snapNow = false;

// ---- the picture ----
const taxi = () => {
  const c = mine(), CREAM = [226, 208, 170], id = 200 + ((c[0] * 7 + c[1] * 3 + c[2]) | 0) % 700, y0 = wreck ? wreck.y : abs(sin(T * 23)) * 0.012, z = ZP + 0.2, B = BODY.sedan;
  const s0 = F / (z - 2.2); { const c1 = abs(cos(yaw)), s1 = abs(sin(yaw)); if (wreck) footprint(x, z, 1.02, 2.2, 0.36 / (1 + y0 * 0.8), yaw); else under(x, z, 0.98 * c1 + 1.86 * s1, 4.6 * c1 + 1.9 * s1, 0.8); }
  // Its own lights on the road.
  g.globalCompositeOperation = "lighter"; at(x, z - 2.2); const rx = ax, ry = ay;
  if (!wreck) { shine("red", rx - 0.72 * s0, ry - 3, 0.4 * s0, 0.95); shine("red", rx + 0.72 * s0, ry - 3, 0.4 * s0, 0.7); }
  g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
  if (wreck) feet(x, z, 0.92, 4.5, yaw, y0); else { for (const e of [-0.87, 0.57]) { const wx = rx + e * s0 + (e < 0 ? 1 : -1) * abs(sin(yaw)) * 0.3 * s0, wy = ry - (0.5 + y0) * s0; g.fillStyle = "#0b0d0e"; g.beginPath(); g.roundRect(wx, wy, 0.3 * s0, 0.5 * s0, 0.05 * s0); g.fill(); g.fillStyle = "#23282a"; for (let q = 0; q < 3; q++) g.fillRect(wx + (0.05 + q * 0.08) * s0, wy + 0.2 * s0, 0.035 * s0, 0.27 * s0); } g.fillStyle = "#07090a"; g.fillRect(rx - 0.6 * s0, ry - (0.42 + y0) * s0, 1.2 * s0, 0.2 * s0); g.fillStyle = "#3a3630"; g.beginPath(); g.ellipse(rx - 0.42 * s0, ry - (0.27 + y0) * s0, 0.07 * s0, 0.05 * s0, 0, 0, 7); g.fill(); g.fillStyle = "#050606"; g.beginPath(); g.ellipse(rx - 0.42 * s0, ry - (0.27 + y0) * s0, 0.045 * s0, 0.03 * s0, 0, 0, 7); g.fill(); }
  bent = !!wreck; solid("sedan", x, y0, z, yaw, roll, pitch, c, id, 0, (p, what, k, A, Bb) => {
    const low = p === B.parts[0];
    if (what === "face") {
      if (low && k === 0) { patch(0, 0.0, 1, 0.42, "#0c0f10"); if (0) { g.save(); const w = b[0] - a[0]; g.transform(1, (b[1] - a[1]) / w, 0, 1, a[0], a[1]); g.font = `${(h * 1.2) | 0}px JetBrains Mono`; g.textAlign = "center"; g.fillStyle = "#1a1712"; g.fillText(plate, w / 2, 0, w * 0.94); g.restore(); } }
      if (low && k === 1) {
        patch(0, 0, 1, 0.06, "rgba(0,0,0,.35)"); patch(0, 0.82, 1, 1, "rgba(255,226,180,.16)");
        // a band of checks, the way taxis have them
        for (let q = 0; q < 14; q++) patch(0.22 + q * 0.04, q & 1 ? 0.5 : 0.62, 0.26 + q * 0.04, q & 1 ? 0.62 : 0.74, q & 1 ? "#16181a" : "#16181a");
        patch(0.02, 0.2, 0.19, 0.78, "#3a0d09"); patch(0.81, 0.2, 0.98, 0.78, "#3a0d09"); patch(0.03, 0.24, 0.18, 0.56, "#ff3a20"); patch(0.82, 0.24, 0.97, 0.56, "#d8301c"); patch(0.03, 0.58, 0.18, 0.74, "#ff9d2a"); patch(0.82, 0.58, 0.97, 0.74, "#a8641c"); patch(0.05, 0.3, 0.1, 0.5, "#ffc0a0");
        { patch(0.27, 0.06, 0.73, 0.46, "#15191a"); patch(0.29, 0.1, 0.71, 0.43, "#efe2bb"); const a = patchAt(0.3, 0.165), b = patchAt(0.7, 0.165), w = b[0] - a[0]; if (w > 10) { g.save(); g.transform(1, (b[1] - a[1]) / w, 0, 1, a[0], a[1]); g.font = `${(0.115 * s0) | 0}px JetBrains Mono`; g.textAlign = "center"; g.fillStyle = "#1a1712"; g.fillText(plateFor(), w / 2, 0, w * 0.96); g.restore(); } for (const [q, u] of [[0, 0.105], [1, 0.895]]) TAIL[q] = patchAt(u, 0.4); }
        patch(0.62, 0.08, 0.8, 0.42, "rgba(0,0,0,.14)"); patch(0.64, 0.1, 0.72, 0.36, "rgba(0,0,0,.13)");
      }
      if (low && k === 2) { patch(0.02, 0, 0.98, 1, paint(CREAM, 199, 0.95, 0)); patch(0.05, 0.05, 0.95, 0.16, "rgba(255,240,210,.22)"); patch(0.1, 0.9, 0.9, 1, "rgba(0,0,0,.25)"); }
      if (!low && k === 0) { // the back window: driver, passenger's hat, and a wiper that keeps time
        patch(0, 0, 1, 1, paint(CREAM, 199, 0.62, 0)); patch(0.05, 0.08, 0.95, 0.9, "#0d1517"); patch(0.05, 0.5, 0.95, 0.9, "rgba(255,160,80,.10)"); const d = patchAt(0.3, 0.3), h = 0.15 * s0; { const lean = vx * 0.5, H2 = h * 0.8, X = d[0] - lean, Y = d[1] - h * 0.2; const m = patchAt(0.72, 0.2); g.fillStyle = "#05080a"; for (const [sx, sy] of [[d[0], d[1] + h * 0.5], [m[0], m[1] - h * 0.1]]) { g.beginPath(); g.roundRect(sx - h * 1.25, sy, h * 2.5, h * 1.2, h * 0.3); g.fill(); g.beginPath(); g.roundRect(sx - h * 0.55, sy - h * 0.45, h * 1.1, h * 0.6, h * 0.2); g.fill(); } g.fillStyle = "#7d5136"; g.beginPath(); g.ellipse(X, Y, H2 * 0.78, H2 * 0.86, 0, 0, 7); g.fill(); g.fillStyle = "#1a2a33"; g.beginPath(); g.ellipse(X, Y - H2 * 0.3, H2 * 1.02, H2 * 0.72, 0, PI, 0); g.fill(); g.fillRect(X - H2 * 1.02, Y - H2 * 0.36, H2 * 2.04, H2 * 0.24); g.fillStyle = "rgba(255,190,110,.35)"; g.fillRect(X - H2 * 0.9, Y - H2 * 0.36, H2 * 0.5, H2 * 0.08); }
        const w = patchAt(0.52, 0.1), an = -PI / 2 + sin(clamp(sin((T * PI * BPM) / 120) * 1.35, -1, 1) * PI / 2) * 0.92, len = 0.42 * s0; g.strokeStyle = "#020303"; g.lineWidth = max(2, 0.03 * s0); g.beginPath(); g.moveTo(w[0], w[1]); g.lineTo(w[0] + cos(an) * len * 1.3, w[1] + sin(an) * len * 0.86); g.stroke(); patch(0.68, 0.16, 0.9, 0.24, "rgba(255,220,170,.22)");
      }
      if (!low && k === 1) { patch(0, 0, 1, 1, paint(CREAM, 199, 1.05, 0)); patch(0.03, 0.02, 0.97, 0.2, "rgba(255,240,215,.25)"); }
    } else if (low) { g.fillStyle = "rgba(0,0,0,.4)"; for (const w of [[1, 0.35], [6, 0.35]]) { const a = w[0] === 1 ? 0.2 : 0.8, wx = lerp(A[0], A[7], a), wy = lerp(Bb[0], Bb[7], a), rw = abs(A[7] - A[0]) * 0.085; g.fillStyle = "#040607"; g.beginPath(); g.ellipse(wx, wy, rw, 0.34 * s0 * (1 - 0.1 * a), 0, 0, 7); g.fill(); g.fillStyle = "#8a8478"; g.beginPath(); g.ellipse(wx, wy, rw * 0.45, 0.15 * s0, 0, 0, 7); g.fill(); } }
    else { g.fillStyle = paint(CREAM, 199, 0.7, 0); const m = lerp(A[0], A[3], 0.5), t0 = lerp(A[1], A[2], 0.5); g.fillRect(min(m, t0) - 2, Bb[1], 4 + abs(m - t0), Bb[0] - Bb[1]); }
  });
  bent = false;
  // bumper, hanging a little; roof light with the name of whoever drives
  if (!wreck) { at(x - sin(yaw) * 2.32, z - 2.32 * cos(yaw)); const by = ay - 0.44 * as - y0 * as; g.save(); g.translate(ax, by); g.rotate(roll + 0.022 + yaw * 0.16); g.scale(cos(yaw), 1); g.fillStyle = "#6f6a60"; g.beginPath(); g.roundRect(-0.93 * as, -0.09 * as, 1.86 * as, 0.17 * as, 0.05 * as); g.fill(); g.fillStyle = "#c9b894"; g.fillRect(-0.9 * as, -0.08 * as, 1.8 * as, 0.045 * as); g.restore(); }
  if (!wreck) roofLight(x, y0, z);
  const ex = F / z; at(x, z); aerial(ax + 0.62 * ex, ay - (1.0 + y0) * ex, ex);
  if (!wreck) { late("red", TAIL[0][0], TAIL[0][1], 0.95 * s0, 0.8, 1); late("red", TAIL[1][0], TAIL[1][1], 0.8 * s0, 0.55, 1); if (boost > 0.05) { const j = rr(0.7, 1.1); late("amber", rx - 0.45 * s0, ry - 0.3 * s0, 0.9 * s0 * boost * j, 0.9, 1); late("white", rx - 0.45 * s0, ry - 0.3 * s0, 0.35 * s0 * boost * j, 1, 1); } }
};
const TAIL = [[0, 0], [0, 0]]; let pl0 = "", pl1 = "";
const plateFor = () => { const n = me().name || "FOR HIRE"; if (n !== pl0) { pl0 = n; let v = 7; for (const c of n) v = (v * 31 + c.codePointAt(0)) % 9000; pl1 = "NS " + String(1000 + v); } return pl1; };
let hairA = 0, hairV = 0;
const roofLight = (X, y0, z) => {
  at(X, z + 0.2); const s = as, bx = ax - roll * 1.5 * s * 0.6 + yaw * 0.2 * s, by = ay - (1.5 + y0) * s, w = roofW(s), h = 0.36 * s, k = flip > 0 ? abs(cos(flip * PI)) : 1;
  g.save(); g.translate(bx, by); g.rotate(roll); g.fillStyle = "#15191a"; g.fillRect(-w * 0.42, -2, w * 0.84, 5); g.translate(0, -h / 2); g.scale(1, max(0.06, k));
  const c = mine(), l = g.createLinearGradient(0, -h / 2, 0, h / 2); l.addColorStop(0, "#fff6dc"); l.addColorStop(0.55, "#ffe2a0"); l.addColorStop(1, "#f0b257"); g.fillStyle = l; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, h * 0.24); g.fill(); g.fillStyle = css(c); g.fillRect(-w / 2, h / 2 - h * 0.16, w, h * 0.16);
  const fp = Math.round(rnPx * s / 100); g.font = fp + "px Anton"; g.textAlign = "center"; g.fillStyle = "#1c130a"; g.fillText(rn1, 0, fp * 0.36); g.restore(); late("shop", bx, by - h / 2, 1.35 * s, 0.6, 1);
};
let rn0 = null, rn1 = "", rnPx = 25, rnW = 1.1;
/** As wide as the name asks for, up to a point; then smaller letters; then fewer. */
const roofW = (s) => { const n = (me().name || "TAXI").toUpperCase(); if (n !== rn0) { rn0 = n; g.font = "25px Anton"; const w = g.measureText(n).width + 0.01; rnPx = w > 132 ? max(16, (25 * 132) / w) : 25; rnPx = Math.round(rnPx); g.font = rnPx + "px Anton"; rn1 = cut(n, g, 134); rnW = clamp((g.measureText(rn1).width + 22) / 100, 0.95, 1.56); } return rnW * s; };
const aerial = (x0, y0, s) => { if (wreck) return; hairV += (-vx * 0.05 - hairA * 9 - hairV * 1.4) * 0.033; hairA += hairV * 0.033; const l = 0.75 * s, a = -PI / 2 + hairA + 0.12, x1 = x0 + cos(a) * l, y1 = y0 + sin(a) * l; g.strokeStyle = "#0a0d0e"; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + cos(-PI / 2) * l * 0.5, y0 - l * 0.5, x1, y1); g.stroke(); const w = 0.2 * s, d = a + 1.9 + hairA * 2 + sin(T * 9) * 0.2; g.strokeStyle = "#b45a22"; g.lineCap = "round"; g.lineWidth = 0.085 * s; g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(x1 + cos(d) * w * 0.6, y1 + sin(d) * w * 0.6 - 2, x1 + cos(d + 0.5) * w * 1.3, y1 + sin(d + 0.5) * w * 1.3); g.stroke(); g.strokeStyle = "#f3e3c4"; g.lineWidth = 0.05 * s; g.beginPath(); g.moveTo(x1 + cos(d + 0.5) * w * 1.25, y1 + sin(d + 0.5) * w * 1.25); g.lineTo(x1 + cos(d + 0.5) * w * 1.5, y1 + sin(d + 0.5) * w * 1.5); g.stroke(); g.lineCap = "butt"; };

const BEAM = (() => { const s = mk(400, 260), q = s.getContext("2d"); for (let y = 0; y < 260; y += 2) { const t = 1 - y / 260, w = lerp(40, 196, pow(t, 0.8)), a = sin(min(1, t * 1.02) * PI) * 0.34; const l = q.createLinearGradient(200 - w, 0, 200 + w, 0); l.addColorStop(0, "rgba(255,226,170,0)"); l.addColorStop(0.3, `rgba(255,226,170,${(a * 0.75).toFixed(3)})`); l.addColorStop(0.5, `rgba(255,232,190,${(a * 0.6).toFixed(3)})`); l.addColorStop(0.7, `rgba(255,226,170,${(a * 0.75).toFixed(3)})`); l.addColorStop(1, "rgba(255,226,170,0)"); q.fillStyle = l; q.fillRect(0, y, 400, 2); } return s; })();
const EDGE = (() => { const s = mk(W, H), q = s.getContext("2d"), l = q.createRadialGradient(640, 380, 380, 640, 380, 860); l.addColorStop(0, "rgba(4,6,8,0)"); l.addColorStop(1, "rgba(4,6,8,.62)"); q.fillStyle = l; q.fillRect(0, 0, W, H); const u = q.createLinearGradient(0, 0, 0, 150); u.addColorStop(0, "rgba(4,6,8,.4)"); u.addColorStop(1, "rgba(4,6,8,0)"); q.fillStyle = u; q.fillRect(0, 0, W, 150); return s; })();

const DROPS = Array.from({ length: 120 }, () => ({ a: R() * PI * 2, d: R(), v: rr(0.6, 1.5), k: floor(R() * 3) }));
const rain = () => {
  const inT = VIS[2].tunnel, k = inT ? 0 : 1; if (!k) return; const sp = 0.4 + speed / 36;
  for (let b = 0; b < 3; b++) {
    g.strokeStyle = ["rgba(210,200,180,.16)", "rgba(225,214,196,.24)", "rgba(240,228,208,.34)"][b]; g.lineWidth = [1, 1.4, 2.2][b]; g.beginPath();
    for (const d of DROPS) { if (d.k !== b) continue; d.d += 0.033 * d.v * sp * slow; if (d.d > 1) { d.d = R() * 0.3; d.a = R() * PI * 2; } const q = d.d * d.d, r0 = 60 + q * 820, l = (14 + q * 95) * sp, cx = 640 - camX * 4, cy = 250, ca = cos(d.a), sa = sin(d.a) * 0.8 ; const x0 = cx + ca * r0, y0 = cy + sa * r0; if (x0 < -40 || x0 > W + 40 || y0 > H + 40) { d.d = R() * 0.3; continue; } g.moveTo(x0, y0); g.lineTo(x0 + ca * l, y0 + sa * l + 6); }
    g.stroke();
  }
  // where it lands: small crowns, gone at once
  g.strokeStyle = "rgba(232,220,198,.34)"; g.lineWidth = 1.2; g.beginPath(); for (let i = 0; i < 34; i++) { const z = 5.5 + R() * R() * 45, X = rr(-10, 10); at(X, z); if (ay > H || ax < 0 || ax > W) continue; const w = (0.05 + R() * 0.09) * as; g.moveTo(ax + w, ay); g.ellipse(ax, ay, w, w * 0.32, 0, 0, 7); } g.stroke();
};
const drawBits = () => {
  for (const b of bits) {
    const z = b.z - dist; if (z < 1.5) continue; at(b.x, z); const s = as, X = ax, Y = ay - b.y * s, r = b.s * s; if (X < -80 || X > W + 80) continue;
    if (b.k === "smoke") { g.globalAlpha = clamp(b.t, 0, 1) * 0.62; stamp(MIST, X - r * 1.3, Y - r * 1.3, r * 2.6, r * 2.6); g.globalAlpha = 1; continue; }
    if (b.k === "orange") { g.fillStyle = b.c; g.beginPath(); g.arc(X, Y - r, r, 0, 7); g.fill(); g.fillStyle = "rgba(255,240,200,.7)"; g.beginPath(); g.arc(X - r * 0.3, Y - r * 1.3, r * 0.3, 0, 7); g.fill(); continue; }
    g.save(); g.translate(X, Y); g.rotate(b.r); g.fillStyle = b.c;
    if (b.k === "spark") { g.rotate(-b.r + atan2(-b.vy, b.vx)); g.fillRect(-r * 3, -r * 0.3, r * 6, r * 0.6); }
    else if (b.k === "glass" || b.k === "paper") { g.scale(1, max(0.2, abs(cos(b.r * 1.7)))); g.fillRect(-r, -r * 0.6, r * 2, r * 1.2); }
    else if (b.k === "plank") g.fillRect(-r, -r * 0.12, r * 2, r * 0.24);
    else if (b.k === "hub") { g.fillStyle = "#c9c0aa"; g.beginPath(); g.ellipse(0, 0, r, r * max(0.2, abs(sin(b.r))), 0, 0, 7); g.fill(); g.fillStyle = "#6f6a60"; g.beginPath(); g.ellipse(0, 0, r * 0.5, r * 0.5 * max(0.2, abs(sin(b.r))), 0, 0, 7); g.fill(); }
    else if (b.k === "case") { g.beginPath(); g.fillStyle = "#7a4a26"; g.roundRect(-r, -r * 0.62, r * 2, r * 1.24, r * 0.14); g.fill(); g.fillStyle = "#d8b47a"; g.fillRect(-r * 0.62, -r * 0.62, r * 0.16, r * 1.24); g.fillRect(r * 0.46, -r * 0.62, r * 0.16, r * 1.24); }
    else if (b.k === "duck") { g.fillStyle = "#ffcf2a"; g.beginPath(); g.ellipse(0, r * 0.2, r * 0.75, r * 0.5, 0, 0, 7); g.arc(r * 0.42, -r * 0.4, r * 0.38, 0, 7); g.fill(); g.fillStyle = "#f0641c"; g.fillRect(r * 0.74, -r * 0.44, r * 0.34, r * 0.18); g.fillStyle = "#15120e"; g.fillRect(r * 0.46, -r * 0.55, r * 0.12, r * 0.12); }
    else if (b.k === "sock") { g.beginPath(); g.moveTo(-r * 0.25, -r * 0.8); g.lineTo(r * 0.2, -r * 0.8); g.lineTo(r * 0.2, r * 0.1); g.lineTo(r * 0.75, r * 0.35); g.lineTo(r * 0.6, r * 0.75); g.lineTo(-r * 0.25, r * 0.45); g.fill(); }
    else { const w = 1 + sin(T * 11 + b.x) * 0.12; g.scale(w, 1 / w); g.beginPath(); g.moveTo(-r * 0.45, -r * 0.7); g.lineTo(-r, -r * 0.35); g.lineTo(-r * 0.8, 0); g.lineTo(-r * 0.45, -r * 0.2); g.lineTo(-r * 0.45, r * 0.8); g.lineTo(r * 0.45, r * 0.8); g.lineTo(r * 0.45, -r * 0.2); g.lineTo(r * 0.8, 0); g.lineTo(r, -r * 0.35); g.lineTo(r * 0.45, -r * 0.7); g.lineTo(0, -r * 0.5); g.fill(); }
    g.restore();
  }
};
// ---- the meter on the dashboard: how far, and what it came to ----
const SEVEN = { 0: 119, 1: 36, 2: 93, 3: 109, 4: 46, 5: 107, 6: 123, 7: 37, 8: 127, 9: 111 };
const DIG = Array.from({ length: 11 }, (_, n) => { const s = mk(34, 54), q = s.getContext("2d"), on = n === 10 ? 0 : SEVEN[n], seg = [[9, 5, 16, 5], [5, 9, 5, 16], [24, 9, 5, 16], [9, 25, 16, 5], [5, 30, 5, 16], [24, 30, 5, 16], [9, 46, 16, 5]]; q.transform(1, 0, -0.07, 1, 3, 0); for (let k = 0; k < 7; k++) { const lit = on & (1 << k); if (lit) { q.shadowColor = "#ff2a10"; q.shadowBlur = 7; } q.fillStyle = lit ? "#ff5a34" : "rgba(255,70,40,.09)"; q.beginPath(); q.roundRect(...seg[k], 2); q.fill(); q.shadowBlur = 0; } return s; });
const METER = (() => { const s = mk(280, 118), q = s.getContext("2d"); q.shadowColor = "rgba(0,0,0,.6)"; q.shadowBlur = 14; q.shadowOffsetY = 6; const l = q.createLinearGradient(0, 8, 0, 104); l.addColorStop(0, "#3b3d3a"); l.addColorStop(0.12, "#1d201f"); l.addColorStop(1, "#0d0f0f"); q.fillStyle = l; q.beginPath(); q.roundRect(12, 8, 256, 94, 12); q.fill(); q.shadowBlur = 0; q.shadowOffsetY = 0; q.shadowColor = "transparent"; q.strokeStyle = "#8d7b58"; q.lineWidth = 2; q.beginPath(); q.roundRect(16, 12, 248, 86, 9); q.stroke(); q.fillStyle = "#070404"; q.beginPath(); q.roundRect(28, 22, 186, 66, 5); q.fill(); for (const [x, y] of [[23, 19], [257, 19], [23, 91], [257, 91]]) { q.fillStyle = "#b9a677"; q.beginPath(); q.arc(x, y, 2.6, 0, 7); q.fill(); } return s; })();
const meter = () => {
  const crashed = mode === "crash", k = 1 + (crashed ? 0.3 * smooth(0.3, 0.7, modeT) : 0) + meterK * 0.05; g.save(); g.translate(28, 26); g.scale(k, k); if (meterK > 0) g.rotate(sin(T * 40) * 0.012 * meterK);
  if (receipt > 0) { // the ticket comes out from under it
    const len = 236 * receipt, n = record ? me().name : me().name; g.save(); g.beginPath(); g.rect(20, 92, 240, len + 30); g.clip(); g.translate(0, 92 + len - 236); g.fillStyle = "#f1e8d2"; g.beginPath(); g.moveTo(36, -140); g.lineTo(222, -140); g.lineTo(222, 226); for (let q = 0; q <= 12; q++) g.lineTo(222 - q * 15.5, q & 1 ? 236 : 226); g.fill(); g.fillStyle = "rgba(120,80,40,.10)"; g.fillRect(36, 0, 10, 226);
    g.fillStyle = "#2a2018"; g.textAlign = "left"; g.font = "17px JetBrains Mono"; g.fillText(cut(n || "TAXI", g, 160), 52, 40); g.fillText("road", 52, 78); g.fillText("tips", 52, 104); g.textAlign = "right"; g.fillText(Math.round(pts - tips) + " m", 210, 78); g.fillText("+" + tips, 210, 104); g.fillRect(52, 118, 158, 2); g.font = "58px Anton"; g.textAlign = "center"; g.fillText(String(Math.round(pts)), 130, 186);
    if (record && modeT > 1.55) { const q = 1 + max(0, 1.75 - modeT) * 5; g.save(); g.translate(150, 205); g.rotate(-0.16); g.scale(q, q); g.strokeStyle = "#c22a16"; g.lineWidth = 4; g.strokeRect(-56, -22, 112, 36); g.fillStyle = "#c22a16"; g.font = "28px Anton"; g.fillText("RECORD", 0, 7); g.restore(); }
    g.restore();
  }
  g.drawImage(METER, -12, -8); let v = Math.round(pts); for (let q = 4; q >= 0; q--) { g.drawImage(DIG[v || q === 4 ? v % 10 : 10], 22 + q * 35, 22); v = floor(v / 10); }
  // the flag: is it taken?
  const taken = !bot, a = flapT > 0 ? flapT : 0; g.save(); g.translate(228, 47); g.scale(1, max(0.1, abs(cos(a * PI)))); g.fillStyle = taken ? "#8a1c10" : "#e8d9a8"; g.beginPath(); g.roundRect(-18, -24, 36, 48, 4); g.fill(); g.fillStyle = taken ? "#ffd9b0" : "#2a1d10"; g.font = "13px Anton"; g.textAlign = "center"; if (taken) { g.fillText("ON", 0, -2); g.fillText("DUTY", 0, 15); } else { g.fillText("FOR", 0, -2); g.fillText("HIRE", 0, 15); } g.restore();
  g.restore();
};
const tunnelIn = () => { // walls and roof of the tunnel, far to near
  for (let i = N - 1; i >= 0; i--) {
    const s = VIS[i]; if (!s.tunnel) continue; const a = SC[i], b = SC[i + 1], x1 = PX[i], x2 = PX[i + 1], y1 = PY[i], y2 = PY[i + 1], f = FG[i], w = 8.4, h = 5.6, first = i > 0 && !VIS[i - 1].tunnel, big = a > 7;
    const q = (e, h0, h1, u0, u1, c, X = w) => { const sa = lerp(1 / a, 1 / b, u0), sb = lerp(1 / a, 1 / b, u1), A = 1 / sa, B = 1 / sb, t0 = (A - a) / (b - a || 1), t1 = (B - a) / (b - a || 1), xa = lerp(x1, x2, t0) + e * X * A, xb = lerp(x1, x2, t1) + e * X * B, ya = lerp(y1, y2, t0), yb = lerp(y1, y2, t1); g.fillStyle = c; g.beginPath(); g.moveTo(xa, ya - h0 * A); g.lineTo(xb, yb - h0 * B); g.lineTo(xb, yb - h1 * B); g.lineTo(xa, ya - h1 * A); g.fill(); };
    g.fillStyle = LUT[CEIL][f]; g.beginPath(); g.moveTo(x1 - 6.6 * a, y1 - h * a); g.lineTo(x1 + 6.6 * a, y1 - h * a); g.lineTo(x2 + 6.6 * b, y2 - h * b); g.lineTo(x2 - 6.6 * b, y2 - h * b); g.fill();
    for (const e of [-1, 1]) {
      q(e, 0, 4.3, 0, 1, LUT[s.n & 1 ? TILE : TILE2][f]); q(e, 0, 0.85, 0, 1, LUT[TILE3][f]); q(e, 1.55, 1.75, 0, 1, LUT[TILE4][f]);
      // The shoulder of the vault, where the lamps are.
      g.fillStyle = LUT[TILE3][f]; g.beginPath(); g.moveTo(x1 + e * w * a, y1 - 4.3 * a); g.lineTo(x2 + e * w * b, y2 - 4.3 * b); g.lineTo(x2 + e * 6.6 * b, y2 - h * b); g.lineTo(x1 + e * 6.6 * a, y1 - h * a); g.fill();
      if (big) { q(e, 0.85, 4.3, 0, 0.05, LUT[TILE3][f]); for (const v of [2.35, 2.95, 3.55]) q(e, v, v + 0.035, 0, 1, LUT[TILE3][f]); q(e, 4.05, 4.18, 0, 1, LUT[TILE3][f]); }
      if (s.n % 9 === (e > 0 ? 4 : 0)) { q(e, 0.2, 2.5, 0.3, 0.6, "#241610"); q(e, 0.3, 2.35, 0.33, 0.57, "#173f35"); q(e, 2.7, 3.15, 0.27, 0.63, "#2df08c"); if (a > 5) late("green", (x1 + x2) / 2 + e * w * (a + b) / 2, (y1 + y2) / 2 - 2.9 * (a + b) / 2, 1.6 * a, 0.7, 1); }
      else if (s.n % 9 === (e > 0 ? 8 : 6)) { q(e, 1.95, 3.9, 0.12, 0.92, "#efe0bd"); q(e, 2.1, 3.75, 0.17, 0.5, ["#b8321f", "#1d5a63", "#d8a91c"][s.n % 3]); if (big) { q(e, 2.3, 2.5, 0.55, 0.86, "#3a2a1c"); q(e, 2.7, 2.85, 0.55, 0.8, "#3a2a1c"); q(e, 3.1, 3.5, 0.55, 0.84, "#3a2a1c"); } }
      const X = 7.5, H2 = 4.95; if (s.n % 2 === 0) { g.fillStyle = "#ffe0a8"; g.beginPath(); g.moveTo(x1 + e * (X + 0.25) * a, y1 - (H2 - 0.2) * a); g.lineTo(x2 + e * (X + 0.25) * b, y2 - (H2 - 0.2) * b); g.lineTo(x2 + e * (X - 0.3) * b, y2 - (H2 + 0.25) * b); g.lineTo(x1 + e * (X - 0.3) * a, y1 - (H2 + 0.25) * a); g.fill(); late("sodium", (x1 + x2) / 2 + e * X * (a + b) / 2, (y1 + y2) / 2 - H2 * (a + b) / 2, max(6, 2.7 * a), 0.72, 1); }
    }
    if (first) { // its mouth
      const top = y1 - 9.5 * a, X = 30 * a; g.fillStyle = LUT[WALLS[3].lit][f]; g.beginPath(); g.moveTo(x1 - X, y1); g.lineTo(x1 - X, top); g.lineTo(x1 + X, top); g.lineTo(x1 + X, y1); g.lineTo(x1 + w * a, y1); g.lineTo(x1 + w * a, y1 - 4.3 * a); g.lineTo(x1 + 6.6 * a, y1 - h * a); g.lineTo(x1 - 6.6 * a, y1 - h * a); g.lineTo(x1 - w * a, y1 - 4.3 * a); g.lineTo(x1 - w * a, y1); g.fill(); g.fillStyle = LUT[WALLS[3].trim][f]; g.fillRect(x1 - X, top, X * 2, max(1, 0.5 * a)); g.fillStyle = "#e0a21c"; g.fillRect(x1 - 6.6 * a, y1 - (h + 0.65) * a, 13.2 * a, max(1, 0.42 * a)); g.fillStyle = "#17120c"; for (let k = 0; k < 10; k++) g.fillRect(x1 + (-6.6 + k * 1.32 + 0.2) * a, y1 - (h + 0.65) * a, 0.6 * a, max(1, 0.42 * a));
    }
  }
};
const bridgeSides = (i) => { // rails, and the big cable overhead
  const s = VIS[i], a = SC[i], b = SC[i + 1], x1 = PX[i], x2 = PX[i + 1], y1 = PY[i], y2 = PY[i + 1], f = FG[i], p = planAt(s.n), hang = (n) => { const u = abs(((n - 22) / 46) % 1 < 0 ? ((n - 22) / 46) % 1 + 1 : ((n - 22) / 46) % 1), d = abs(u - 0.5) * 2; return n < 22 ? 4 + 38 * (n / 22) ** 1.5 : n > 68 ? 4 + 38 * max(0, (92 - n) / 24) ** 1.5 : 5 + 37 * d * d; };
  const h1 = hang(p.at), h2 = hang(p.at + 1);
  for (const e of [-1, 1]) { const X = e * 9.6; g.strokeStyle = LUT[STEEL2][f]; g.lineWidth = max(0.8, 0.3 * a); g.beginPath(); g.moveTo(x1 + X * a, y1 - h1 * a); g.lineTo(x2 + X * b, y2 - h2 * b); g.stroke(); g.lineWidth = max(0.7, 0.1 * a); g.beginPath(); g.moveTo(x1 + X * a, y1); g.lineTo(x1 + X * a, y1 - h1 * a); g.moveTo(x1 + X * a, y1 - 1.25 * a); g.lineTo(x2 + X * b, y2 - 1.25 * b); g.moveTo(x1 + X * a, y1 - 0.7 * a); g.lineTo(x2 + X * b, y2 - 0.7 * b); g.stroke(); }
};
const draw = () => {
  shakeY = shake ? sin(T * 71) * shake * 11 : 0;
  project(dist); for (let k = 0; k < 6; k++) bakeMat((turn = (turn + 1) % MATS.length));
  heading += VIS[2].curve * speed * 0.5; let hx = ((heading * 2.4 + camX * 3) % SKYW + SKYW) % SKYW;
  const sy = HY - 372, put = (im, y, a) => { g.globalAlpha = a; const x0 = -hx | 0; g.drawImage(im, x0, y | 0); if (x0 + SKYW < W) g.drawImage(im, x0 + SKYW, y | 0); g.globalAlpha = 1; };
  put(SKY[0], sy, 1); if (dawn > 0.01) put(SKY[1], sy, dawn); if (sy > 0) { g.fillStyle = "#070b0e"; g.fillRect(0, 0, W, sy + 1); }
  hx = ((heading * 3.4 + camX * 5) % SKYW + SKYW) % SKYW; const veil = VIS[10].bridge ? 0.55 : 1; put(LINEUP[0], HY - 252, (1 - dawn) * veil); if (dawn > 0.01) put(LINEUP[1], HY - 252, min(1, dawn * 1.4) * veil);
  // haze lying on the horizon
  const l = g.createLinearGradient(0, HY - 150, 0, HY + 6); l.addColorStop(0, css(fogNow, 0)); l.addColorStop(1, css(mix(fogNow, SODIUM, 0.12 * (1 - dawn)), 0.96)); g.fillStyle = l; g.fillRect(0, HY - 150, W, 160); g.fillStyle = css(fogNow); g.fillRect(0, HY + 4, W, H - HY);
  ground(); reflections(); marks();
  // the light of the taxi on the road
  at(x, ZP + 3); { const w = 620, h = 235; g.globalCompositeOperation = "lighter"; g.globalAlpha = lerp(0.9, 0.25, dawn) * (wreck ? 0.2 : 1); g.drawImage(BEAM, ax + yaw * 260 - w / 2, ay - h + 26, w, h); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; }
  tunnelIn();
  for (let i = N - 1; i >= 0; i--) { const s = VIS[i]; if (s.L) wall(s.L, i); if (s.R) wall(s.R, i); }
  for (let k = 1; k < 6; k++) { const s = segs.get(base - k); if (!s) break; for (const b of [s.L, s.R]) if (b && b.len > k) { const keep = [Z[0], XC[0], YC[0]]; tail(b, k); } }
  let ci = 0; const all = cars.filter((c) => c.z - dist > NEAR + c.len / 2 - 0.4 && c.z - dist < 285).sort((a, b) => b.z - a.z); let mineDone = false;
  for (let i = N - 1; i >= 0; i--) {
    const s = VIS[i], zi = Z[i];
    if (s.bridge && Z[i] > NEAR) bridgeSides(i);
    for (const t of s.things) thing(t, i);
    while (ci < all.length && all[ci].z - dist - all[ci].len * 0.3 >= zi) { if (!mineDone && all[ci].z - dist < ZP) { taxi(); mineDone = true; } car(all[ci++]); }
  }
  while (ci < all.length) { if (!mineDone && all[ci].z - dist < ZP) { taxi(); mineDone = true; } car(all[ci++]); }
  for (const c of crates) { const z = c.z - dist; if (z < 2.4) continue; const f = fogAt(z); under(c.x, z, 0.45, 0.9, 0.5); solid("crate", c.x, c.y, z, c.r, c.r * 0.7, 0, [186, 128, 66], 72, f, z < 40 ? (p, w) => { if (w === "face") { patch(0, 0.3, 1, 0.38, "rgba(60,30,10,.5)"); patch(0, 0.62, 1, 0.7, "rgba(60,30,10,.5)"); } } : null); }
  if (!mineDone) taxi();
  drawBits(); wake(); lightUp(); rain();
  for (const q of pops) { const z = max(ZP - 1, q.z - dist); at(q.x, max(5, z)); const e = q.t, k = e < 0.12 ? e / 0.12 * 1.25 : e < 0.2 ? 1.25 - (e - 0.12) * 3 : 1; g.save(); g.translate(clamp(lerp(ax, 640, 0.25), 200, 1080), clamp(ay - 1.9 * as, 210, 560) - e * 70); g.rotate(-0.05); g.scale(k, k); g.globalAlpha = clamp((1 - e) * 3, 0, 1); g.font = q.txt.length > 3 ? "72px Anton" : "56px Anton"; g.textAlign = "center"; g.fillStyle = "rgba(10,8,6,.7)"; g.fillText(q.txt, 4, 5); g.fillStyle = q.c; g.fillText(q.txt, 0, 0); g.restore(); }
  g.drawImage(EDGE, 0, 0);
  meter();
  if (wipe > 0) wiping();
};
const car = (c) => { const z = c.z - dist; if (c.type === "scooter") scooter(c, z); else vehicle(c.type, c.x, z, c.yaw, c.dir, c.col, c.id, c.blink, c); };
/** A house whose near end is behind us already. */
const tail = (b, k) => { const z0 = Z[0], x0 = XC[0], y0 = YC[0], len = b.len; const s = b.len - k; if (s < 1) return; const dx = (XC[1] - XC[0]), dy = YC[1] - YC[0]; Z[0] = z0 - k * SEG; XC[0] = x0 - dx * k; YC[0] = y0 - dy * k; const L = b.len; b.len = s; wall(b, 0, L); b.len = L; Z[0] = z0; XC[0] = x0; YC[0] = y0; };
/** Water thrown up behind the wheels. */
const wake = () => {
  if (mode !== "run" || VIS[1].tunnel) return; at(x, ZP - 2.2); const s = as, k = clamp(speed / 40, 0, 1.3); g.globalAlpha = 0.5 * k;
  for (let i = 0; i < 6; i++) { const e = i & 1 ? 1 : -1, u = ((T * 3.1 + i * 0.37) % 1), w = (0.35 + u * 0.9) * s; g.globalAlpha = 0.62 * k * (1 - u); stamp(MIST, ax + e * (0.72 + u * 0.5) * s - w / 2 - vx * u * 4, ay - (0.16 + u * 0.42) * s - w / 2 + 6, w, w); }
  g.globalAlpha = 1; g.strokeStyle = "rgba(238,226,204,.4)"; g.lineWidth = 1.6; g.beginPath(); for (let i = 0; i < 12; i++) { const e = i & 1 ? 1 : -1, u = R(), X = ax + e * (0.8 + u * 0.6) * s, Y = ay - R() * 0.3 * s; g.moveTo(X, Y); g.lineTo(X + e * rr(4, 16) * k, Y - rr(2, 12) * k); } g.stroke();
  for (const c of cars) { const z = c.z - dist - c.len / 2; if (z < 4 || z > 60 || c.dir < 0) continue; at(c.x, z); const w = 1.5 * as * (0.9 + 0.2 * sin(T * 9 + c.ph)); g.globalAlpha = 0.45; stamp(MIST, ax - w / 2, ay - w * 0.42, w, w * 0.62); }
  g.globalAlpha = 1;
};
/** A wiper takes the last run away. */
const wiping = () => {
  const t = 1 - wipe, a0 = -PI + 0.12, a = lerp(a0, 0.12, smooth(0, 1, t)), px = 640, py = 860, l = 1200; g.save(); g.beginPath(); g.moveTo(px, py); g.lineTo(px + cos(a) * l * 2, py + sin(a) * l * 2); if (a < -PI / 2) g.lineTo(px, -2000); g.lineTo(px + 3000, -1200); g.lineTo(px + 3000, py + 200); g.closePath(); g.clip(); g.drawImage(snap, 0, 0); g.restore();
  g.save(); g.translate(px, py); g.rotate(a); g.fillStyle = "#07090a"; g.fillRect(0, -7, l, 11); g.fillStyle = "#1c2122"; g.fillRect(160, -16, 820, 9); g.fillStyle = "rgba(230,214,190,.2)"; g.fillRect(150, 5, 850, 5); g.restore();
};

for (let m = 0; m < MATS.length; m++) bakeMat(m);
start(); T = 3; for (let i = 0; i < 40; i++) { VIS[12] = VIS[12] || segAt(12); sim(1 / 30); } fogCss.clear();
let half = 0, old = performance.now();
const tick = (now) => {
  requestAnimationFrame(tick);
  const dt = min(0.05, max(0, (now - old) / 1000)); old = now; sim(dt); if (wipe > 0) wipe = max(0, wipe - dt / 0.62);
  if (snapNow) { snapNow = false; snap.getContext("2d").drawImage(cv, 0, 0); wipe = 1; say.wiper(); start(); project(dist); }
  // Thirty pictures a second are sent: no need for more.
  if ((half ^= 1) === 0) draw();
};
draw(); requestAnimationFrame(tick);
})();
