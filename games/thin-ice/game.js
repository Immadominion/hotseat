/* @name Thin Ice
   @hint Knock the others in the sea
   @players 8
   @controls pad
   @a Dash */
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
/** The wool of a jumper: any colour somebody may have picked, kept between too dark to see and too pale to see. */
const wool = (c) => {
  if (!/^#[0-9a-f]{6}$/i.test(c)) c = "#8890a0";
  let [h, s, l] = hsl(c);
  l = clamp(l, 0.27, 0.8);
  const base = ofHsl(h, s, l);
  const o = { base, dark: mix(ofHsl(h, s, l * 0.66), "#26306a", 0.2), deep: mix(ofHsl(h, s * 0.9, l * 0.42), "#1a2350", 0.25), light: mix(base, "#fff4df", 0.42), band: l > 0.62 ? mix(ofHsl(h, min(1, s + 0.1), l * 0.45), "#1a2350", 0.2) : "#fff3dd" };
  // The second hat is the same wool the other way round.
  o.other = { base: o.light, dark: mix(o.light, o.dark, 0.45), deep: o.deep, light: base, band: o.band };
  return o;
};
const PLAIN = ["#a89c8a", "#77808a", "#8b7a6b", "#9aa394", "#b7ab98", "#6d6a70", "#8f8f86", "#a08e86"].map(wool);

// ---------------------------------------------------------------- the world: x to the right, y towards us, z up, seen at a slant
const K = 0.62, Z = 0.8, CX = 640, CY = 352, THICK = 34;
const SX = (x) => CX + x, SY = (y, z = 0) => CY + y * K - z * Z;
const SEA = -THICK / Z;

let time = 0, slow = 1, freeze = 0, shake = 0, phase = "play", clock = 0;
let floe, ents = [], bits = [], rings = [], balls = [], loose = [], hats = [], winner = null, whale = 0, zoom = 1, wipe = 0, danger = 0;

// ---------------------------------------------------------------- ice
/** A new floe, a little at a time, so that no frame waits for it. */
function* newFloe() {
  const a = rnd(0, TAU), b = rnd(0, TAU), c = rnd(0, TAU), seed = rnd(1, 999);
  const far = (t) => 1 + 0.05 * sin(2 * t + a) + 0.045 * sin(3 * t + b) + 0.025 * sin(7 * t + c);
  const RX = 486, RY = 408;
  const rim = Array.from({ length: 78 }, (_, i) => { const t = ((i + rnd(-0.3, 0.3)) / 78) * TAU, k = far(t) + rnd(-0.016, 0.016) - (R() < 0.1 ? rnd(0.02, 0.05) : 0); return { x: cos(t) * RX * k, y: sin(t) * RY * k, l: -1 }; });
  const inside = (x, y, m = 1) => { const t = atan2(y / RY, x / RX); return hypot(x / RX, y / RY) < far(t) * m; };
  const sites = [];
  const step = 118;
  for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) {
    const c0 = !i && !j, x = (i + (j & 1 ? 0.5 : 0)) * step + (c0 ? 0 : rnd(-27, 27)), y = j * step * 0.86 + (c0 ? 0 : rnd(-23, 23));
    if (inside(x, y, 0.88)) sites.push({ x, y });
  }
  const cells = sites.map((s, i) => ({ ...s, i, alive: true, warn: 0, nb: new Set(), hp: 3 }));
  yield;
  const hash = (p, q) => { const v = sin(p * 12.9898 + q * 78.233 + seed) * 43758.5453; return (v - floor(v)) * 2 - 1; };
  for (const me of cells) {
    let poly = rim;
    const near = cells.filter((o) => o !== me && hypot(o.x - me.x, o.y - me.y) < step * 2.6).sort((p, q) => hypot(p.x - me.x, p.y - me.y) - hypot(q.x - me.x, q.y - me.y));
    for (const o of near) {
      const nx = o.x - me.x, ny = o.y - me.y, d = (nx * (o.x + me.x) + ny * (o.y + me.y)) / 2, out = [];
      for (let k = 0; k < poly.length; k++) {
        const p = poly[k], q = poly[(k + 1) % poly.length], u = p.x * nx + p.y * ny - d, v = q.x * nx + q.y * ny - d;
        if (u <= 0) out.push(p);
        if (u <= 0 !== v <= 0) { const t = u / (u - v); out.push({ x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t), l: u <= 0 ? o.i : p.l }); }
      }
      poly = out;
    }
    // Straight cuts become cracks: both neighbours bend their common edge the same way.
    const edge = [];
    for (let k = 0; k < poly.length; k++) {
      const p = poly[k], q = poly[(k + 1) % poly.length];
      edge.push({ x: p.x, y: p.y, l: p.l });
      const long = hypot(q.x - p.x, q.y - p.y);
      if (p.l < 0 || long < 14) continue;
      me.nb.add(p.l);
      const flip = p.x > q.x || (p.x === q.x && p.y > q.y), n = max(2, Math.round(long / 17)), nx = -(q.y - p.y) / long, ny = (q.x - p.x) / long;
      for (let m = 1; m < n; m++) {
        const w = flip ? n - m : m, off = hash(min(me.i, p.l) * 31 + max(me.i, p.l), w) * 6.5 * (flip ? -1 : 1), t = m / n;
        edge.push({ x: lerp(p.x, q.x, t) + nx * off, y: lerp(p.y, q.y, t) + ny * off, l: p.l });
      }
    }
    me.edge = edge;
    if (me.i % 9 === 8) yield;
  }
  yield;
  const [tex, g] = sheet(W, H);
  yield* snow(g);
  const f = { cells, inside, tex, tg: g, order: [...cells].sort((p, q) => p.y - q.y), left: cells.length };
  [f.top, f.g] = sheet(W, H);
  [f.under, f.ug] = sheet(W, H);
  yield;
  compose(f);
  return f;
}
/** What lies on the ice: snow in the low sun, blown thin here and there, and the name of the game trodden into it. */
function* snow(g) {
  let l = g.createLinearGradient(1080, 60, 240, 640);
  l.addColorStop(0, "#fff6e6"), l.addColorStop(0.45, "#f3f2ee"), l.addColorStop(1, "#bfd6e6");
  g.fillStyle = l, g.fillRect(0, 0, W, H);
  g.globalAlpha = 0.5, g.drawImage(cloud("#9fc3da", 40, 26), 0, 0, W, H);
  g.globalAlpha = 0.6, g.drawImage(cloud("#fffaf0", 90, 58), 0, 0, W, H), (g.globalAlpha = 1);
  yield;
  // Bare ice, blue and hard.
  for (let i = 0; i < 9; i++) {
    const x = rnd(200, 1080), y = rnd(150, 590), w = rnd(50, 120), h = w * rnd(0.3, 0.45), p = [];
    for (let k = 0; k < 11; k++) { const t = (k / 11) * TAU, r = rnd(0.72, 1.1); p.push([x + cos(t) * w * r, y + sin(t) * h * r]); }
    const blob = (dx, dy) => { g.beginPath(); for (let k = 0; k <= 11; k++) { const a = p[k % 11], b = p[(k + 1) % 11]; k ? g.quadraticCurveTo(a[0] + dx, a[1] + dy, (a[0] + b[0]) / 2 + dx, (a[1] + b[1]) / 2 + dy) : g.moveTo((a[0] + b[0]) / 2 + dx, (a[1] + b[1]) / 2 + dy); } g.fill(); };
    g.fillStyle = "rgba(255,255,255,.75)", blob(1.5, 2.5);
    g.fillStyle = "#a5cfdd", blob(0, 0);
    g.save(), g.clip(), (g.fillStyle = "#bfe1e8"), blob(-6, 6), (g.strokeStyle = "rgba(255,255,255,.7)"), (g.lineWidth = 1.4);
    for (let k = 0; k < 6; k++) { g.beginPath(); let u = x + rnd(-w, w), v = y + rnd(-h, h); g.moveTo(u, v); for (let m = 0; m < 4; m++) g.lineTo((u += rnd(8, 26)), (v += rnd(-9, 9))); g.stroke(); }
    g.restore();
  }
  yield;
  // Ripples the wind made.
  g.lineCap = "round";
  for (let i = 0; i < 230; i++) {
    const x = rnd(140, 1140), y = rnd(90, 630), n = rnd(14, 46), b = rnd(3, 7), w = rnd(1.4, 3);
    for (const [c, d] of [["rgba(120,160,195,.30)", 0], ["rgba(255,255,255,.85)", w]]) g.strokeStyle = c, (g.lineWidth = w), g.beginPath(), g.moveTo(x, y + d), g.quadraticCurveTo(x + n / 2, y - b + d, x + n, y + 2 + d), g.stroke();
  }
  yield;
  // THIN ICE
  const [t, q] = sheet(W, H);
  const word = (c, dx, dy) => { q.save(), q.setTransform(1, 0, -0.06, K, CX + dx, CY + 8 + dy), (q.fillStyle = c), (q.textAlign = "center"), (q.textBaseline = "alphabetic"), (q.font = "262px Anton"), q.fillText("THIN ICE", 14, 118), q.restore(); };
  word("#7ba6c4", 0, 0), (q.globalCompositeOperation = "source-atop"), word("#a9c9dc", 3, 5), (q.globalCompositeOperation = "destination-over"), word("#ffffff", 2, 3);
  g.globalAlpha = 0.8, g.drawImage(t, 0, 0), (g.globalAlpha = 1);
  yield;
}
/** Soft blotches: a few random dots, drawn very large. */
function cloud(c, w, h, bite = 0.5) {
  const [s, g] = sheet(w, h), d = g.createImageData(w, h), [r, gg, b] = rgb(c);
  for (let i = 0; i < d.data.length; i += 4) d.data[i] = r, d.data[i + 1] = gg, d.data[i + 2] = b, d.data[i + 3] = 255 * clamp((R() - bite) * 1.6 + 0.25, 0, 1);
  g.putImageData(d, 0, 0);
  const [m, k] = sheet(w * 4, h * 4);
  k.drawImage(s, 0, 0, w * 4, h * 4);
  return m;
}
const FACE = (() => { const l = []; for (let i = 0; i <= 8; i++) { const t = i / 8; l.push([mix("#a9c6dd", "#fff0d8", t), mix("#3f93ac", "#b4ecec", t), mix("#1d6a86", "#63bccb", t)]); } return l; })();
const pathOf = (g, e, dx = 0, dy = 0) => { g.moveTo(SX(e[0].x) + dx, SY(e[0].y) + dy); for (let i = 1; i < e.length; i++) g.lineTo(SX(e[i].x) + dx, SY(e[i].y) + dy); g.closePath(); };
/** The sides of the ice that we can see, lit from the right. */
function sides(g, cells, open) {
  for (const c of cells) for (let k = 0; k < c.edge.length; k++) {
    const p = c.edge[k], q = c.edge[(k + 1) % c.edge.length];
    if (!open(p.l)) continue;
    const ax = SX(p.x), ay = SY(p.y), bx = SX(q.x), by = SY(q.y), n = hypot(bx - ax, by - ay) || 1, ny = -(bx - ax) / n, nx = (by - ay) / n;
    if (ny <= 0.02) continue;
    const f = FACE[Math.round(clamp(nx * 0.55 + 0.42 + ny * 0.1, 0, 1) * 8)];
    [[0, 9], [9, 22], [22, THICK]].forEach(([u, v], i) => { g.fillStyle = f[i]; g.beginPath(), g.moveTo(ax, ay + u - 0.5), g.lineTo(bx, by + u - 0.5), g.lineTo(bx, by + v + 0.4), g.lineTo(ax, ay + v + 0.4), g.fill(); });
  }
}
function compose(f) {
  const { g, ug, cells } = f, live = f.order.filter((c) => c.alive), open = (l) => l < 0 || !cells[l].alive;
  g.clearRect(0, 0, W, H);
  sides(g, live, open);
  g.fillStyle = f.pat = g.createPattern(f.tex, "repeat");
  g.beginPath();
  for (const c of live) pathOf(g, c.edge);
  g.fill();
  // Hairlines where it may give, and the bright and the dull rim.
  g.lineJoin = "round", g.lineCap = "round";
  for (const [style, w, want] of [["rgba(84,134,172,.42)", 1.3, 0], ["rgba(255,250,236,.95)", 3, 1], ["rgba(120,166,200,.75)", 2, 2]]) {
    g.strokeStyle = style, (g.lineWidth = w), g.beginPath();
    for (const c of live) for (let k = 0; k < c.edge.length; k++) {
      const p = c.edge[k], q = c.edge[(k + 1) % c.edge.length], o = open(p.l), ny = -(q.x - p.x), nx = q.y - p.y;
      if (want === 0 ? o || p.l < c.i : !o || (want === 1) !== nx * 1 - ny * 0.9 > 0) continue;
      const d = want ? 1.2 : 0;
      g.moveTo(SX(p.x), SY(p.y) + d), g.lineTo(SX(q.x), SY(q.y) + d);
    }
    g.stroke();
  }
  // Under water: the rest of it, green and dim, and its long shadow.
  const [s, h] = sheet(320, 180);
  h.scale(0.25, 0.25);
  for (const [c, dx, dy] of [["#041c2a", -58, THICK + 62], ["#3fa3a8", -4, THICK + 26], ["#8fe0d6", 0, THICK + 9]]) { h.fillStyle = c, h.beginPath(); for (const p of live) pathOf(h, p.edge, dx, dy); h.fill(); }
  const [m, n] = sheet(640, 360);
  n.drawImage(s, 0, 0, 640, 360);
  ug.clearRect(0, 0, W, H), (ug.globalAlpha = 0.62), ug.drawImage(m, 0, 0, W, H), (ug.globalAlpha = 1);
  // Where the water laps at it.
  f.shore = [];
  for (const c of live) for (let k = 0; k < c.edge.length; k++) { const p = c.edge[k], q = c.edge[(k + 1) % c.edge.length]; if (open(p.l) && -(q.x - p.x) > 0) f.shore.push(SX(p.x), SY(p.y) + THICK, SX(q.x), SY(q.y) + THICK); }
  f.left = live.length;
  // Only as much of the sheet as there is ice on it.
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (const c of live) for (const p of c.edge) (x0 = min(x0, SX(p.x))), (x1 = max(x1, SX(p.x))), (y0 = min(y0, SY(p.y))), (y1 = max(y1, SY(p.y)));
  f.box = [floor(max(0, x0 - 4)), floor(max(0, y0 - 4)), 0, 0], (f.box[2] = max(1, min(W, Math.ceil(x1 + 4)) - f.box[0])), (f.box[3] = max(1, min(H, Math.ceil(y1 + THICK + 6)) - f.box[1]));
}
const cellAt = (x, y) => { if (!floe.inside(x, y)) return null; let b = null, d = 1e9; for (const c of floe.cells) { const e = (c.x - x) ** 2 + (c.y - y) ** 2; if (e < d) (d = e), (b = c); } return b; };
const onIce = (x, y) => { const c = cellAt(x, y); return !!c && c.alive; };

/** The next piece to go: always from the edge, and never one that would leave the rest in two. */
function nextPiece() {
  const live = floe.cells.filter((c) => c.alive && !c.warn);
  if (live.length < 2) return null;
  let best = null, bs = -1e9;
  for (const c of live) {
    let open = c.edge.some((e) => e.l < 0) ? 1 : 0;
    for (const n of c.nb) if (!floe.cells[n].alive || floe.cells[n].warn) open++;
    if (!open || !holds(c)) continue;
    const s = hypot(c.x / 486, c.y / 408) * 5 + open * 0.55 + (3 - c.hp) * 1.1 + rnd(0, 2.2);
    if (s > bs) (bs = s), (best = c);
  }
  return best;
}
function holds(out) {
  const live = floe.cells.filter((c) => c.alive && !c.warn && c !== out);
  if (!live.length) return true;
  const seen = new Set([live[0].i]), go = [live[0]];
  while (go.length) for (const n of go.pop().nb) { const o = floe.cells[n]; if (o.alive && !o.warn && o !== out && !seen.has(n)) seen.add(n), go.push(o); }
  return seen.size === live.length;
}
function breakOff(c) {
  c.alive = false, c.warn = 0;
  const d = hypot(c.x, c.y) || 1;
  loose.push({ c, t: 0, x: 0, y: 0, vx: (c.x / d) * 26, vy: (c.y / d) * 26, ax: c.x / d + rnd(-0.4, 0.4), ay: c.y / d + rnd(-0.4, 0.4), tilt: 0, z: 0 });
  floe.stale = true;
  for (let i = 0; i < 16; i++) { const e = pick(c.edge); chip(e.x, e.y, 0, rnd(-70, 70) + (c.x / d) * 40, rnd(-70, 70) + (c.y / d) * 40, rnd(90, 260)); }
  sfx.crack(c.x), sfx.rumble(c.x), (shake = max(shake, 7));
}

// ---------------------------------------------------------------- sea
const lens = (g, x, y, l, h, d = 0.35) => { g.moveTo(x - l, y), g.quadraticCurveTo(x, y - h, x + l, y), g.quadraticCurveTo(x, y + h * d, x - l, y); };
const [sea, seaG] = sheet(W, H);
{
  const g = seaG;
  let l = g.createLinearGradient(1080, 0, 200, 720);
  l.addColorStop(0, "#2b8587"), l.addColorStop(0.4, "#14596a"), l.addColorStop(1, "#06202f");
  g.fillStyle = l, g.fillRect(0, 0, W, H);
  g.globalAlpha = 0.5, g.drawImage(cloud("#052436", 22, 20), 0, 0, W, H);
  g.globalAlpha = 0.35, g.drawImage(cloud("#3aa0a0", 34, 40), 0, 0, W, H), (g.globalAlpha = 1);
  // Swell.
  for (let i = 0; i < 260; i++) {
    const x = rnd(-60, W + 60), y = rnd(0, H), n = rnd(50, 190), h = rnd(5, 15), warm = clamp(1 - hypot(x - 1200, (y - 20) * 1.4) / 700, 0, 1);
    g.fillStyle = R() < 0.55 ? "rgba(4,30,46,.20)" : `rgba(${lerp(70, 255, warm) | 0},${lerp(165, 190, warm) | 0},${lerp(172, 130, warm) | 0},.13)`, g.beginPath(), lens(g, x, y, n, h), g.fill();
  }
  // The sun lies on it, low, from the upper right.
  l = g.createRadialGradient(1260, -80, 20, 1260, -80, 860);
  l.addColorStop(0, "#ffb066"), l.addColorStop(0.25, "#b8683c"), l.addColorStop(0.55, "#4a2a24"), l.addColorStop(1, "#000000");
  g.globalCompositeOperation = "screen", (g.fillStyle = l), g.fillRect(0, 0, W, H), (g.globalCompositeOperation = "source-over");
  for (let i = 0; i < 900; i++) {
    const d = R() ** 1.7 * 760, a = rnd(PI * 0.5, PI * 1.02), x = 1270 + cos(a) * d * 1.25, y = -30 + sin(a) * d * 0.95, k = 1 - d / 760;
    g.fillStyle = `rgba(255,${(214 + 30 * k) | 0},${(150 + 60 * k) | 0},${0.15 + 0.6 * k * R()})`, g.beginPath(), lens(g, x, y, rnd(4, 9 + 16 * k), rnd(1, 2.6), 0.8), g.fill();
  }
}
/** Two sheets of crests, one going each way: where they cross, the water seems alive. */
const waves = [0, 1].map((n) => {
  const [c, g] = sheet(W, H);
  for (let i = 0; i < 150; i++) {
    const x = rnd(0, W), y = rnd(20, H - 20), l = rnd(16, 70), h = rnd(3, 8);
    for (const o of [-W, 0, W]) {
      if (x + o < -90 || x + o > W + 90) continue;
      g.fillStyle = "rgba(4,34,50,.30)", g.beginPath(), lens(g, x + o + 3, y + 3, l, h), g.fill();
      g.fillStyle = n ? "rgba(120,205,205,.20)" : "rgba(175,228,220,.17)", g.beginPath(), lens(g, x + o, y, l, h, -0.35), g.fill();
    }
  }
  return c;
});
/** The light over everything: warm where the sun is, cold and dark where it is not. */
const [glow, glowG] = sheet(W, H), [sun, sunG] = sheet(760, 560);
{
  let l = sunG.createRadialGradient(780, -80, 30, 780, -80, 638);
  l.addColorStop(0, "#8a5a30"), l.addColorStop(0.4, "#3a2112"), l.addColorStop(1, "#000000");
  sunG.fillStyle = l, sunG.fillRect(0, 0, 760, 560);
  l = glowG.createRadialGradient(760, 300, 420, 700, 320, 900);
  l.addColorStop(0, "rgba(4,20,44,0)"), l.addColorStop(1, "rgba(3,14,34,.62)");
  glowG.fillStyle = l, glowG.fillRect(0, 0, W, H);
}
const glints = Array.from({ length: 46 }, () => { const d = R() ** 1.4 * 700, a = rnd(PI * 0.52, PI); return [1270 + cos(a) * d * 1.3, -20 + sin(a) * d, rnd(0, TAU), rnd(1.5, 4), rnd(4, 13)]; });
const flakes = Array.from({ length: 90 }, (_, i) => ({ x: rnd(0, W), y: rnd(0, H), d: i < 7 ? rnd(4, 7) : rnd(1, 2.9), p: rnd(0, TAU) }));

// ---------------------------------------------------------------- penguins
const NAVY = "#1b2338", NAVY2 = "#2c3854", RIM = "#ffd3a0", WHITE = "#fff8ec", BEAK = "#ff9f33", BEAK2 = "#d96b1e";
const dot = (g, c, x, y, rx, ry = rx, a = 0) => { g.fillStyle = c, g.beginPath(), g.ellipse(x, y, max(0.1, rx), max(0.1, ry), a, 0, TAU), g.fill(); };
const line = (g, c, w, ...p) => { g.strokeStyle = c, (g.lineWidth = w), g.beginPath(), g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
/** A place on a ball of size r, as we see it: across, down, and how much it faces us. */
const onBall = (r, yaw, up) => { const x = cos(up) * cos(yaw), y = cos(up) * sin(yaw), z = sin(up); return [r * x, r * (y * K - z * Z), y * Z + z * K]; };

function head(g, e, x, y, face, up, mood) {
  const w = e.wool, back = sin(face) < -0.25;
  const beak = () => {
    const [tx, ty] = onBall(40, face, -0.12), [ax, ay] = onBall(20, face - 0.42, -0.05), [bx, by] = onBall(20, face + 0.42, -0.05), open = mood === "panic" || mood === "happy" || e.call > 0 ? 6 : 0;
    g.lineJoin = "round", (g.lineWidth = 5);
    g.fillStyle = g.strokeStyle = BEAK2, g.beginPath(), g.moveTo(x + ax, y + ay + 2), g.lineTo(x + tx * 0.92, y + ty + 3 + open), g.lineTo(x + bx, y + by + 3), g.closePath(), g.fill(), g.stroke();
    g.fillStyle = g.strokeStyle = BEAK, g.beginPath(), g.moveTo(x + ax, y + ay - 1), g.lineTo(x + tx, y + ty - 1 - open * 0.3), g.lineTo(x + bx, y + by - 1), g.closePath(), g.fill(), g.stroke();
  };
  if (back) beak();
  dot(g, RIM, x + 1.6, y - 0.6, 24, 23), dot(g, NAVY, x - 0.6, y + 0.4, 23.6, 22.8);
  g.save(), g.beginPath(), g.ellipse(x, y, 23.4, 22.6, 0, 0, TAU), g.clip();
  for (const s of [-1, 1]) { const [px, py, f] = onBall(23, face + s * 1.12, -0.22); if (f > -0.2) dot(g, "#ffb648", x + px, y + py, 6.5, 8); }
  for (const s of [-1, 1]) {
    const [px, py, f] = onBall(22, face + s * 0.47, 0.06);
    if (f < -0.12) continue;
    const a = atan2(py, px), k = clamp(f + 0.25, 0.25, 1);
    dot(g, WHITE, x + px, y + py, 10.6 * k, 11, a);
  }
  g.restore();
  for (const s of [-1, 1]) {
    const [px, py, f] = onBall(22.5, face + s * 0.4, 0.05);
    if (f < 0.02) continue;
    const ex = x + px, ey = y + py, k = clamp(f + 0.3, 0.4, 1);
    if (mood === "dizzy") { line(g, NAVY, 3, ex - 4 * k, ey - 4, ex + 4 * k, ey + 4), line(g, NAVY, 3, ex + 4 * k, ey - 4, ex - 4 * k, ey + 4); continue; }
    if (mood === "happy" || e.blink > 0) { g.strokeStyle = NAVY, (g.lineWidth = 3.2), g.beginPath(), g.arc(ex, ey + 2, 5 * k + 1, PI * 1.1, PI * 1.9), g.stroke(); continue; }
    const z = mood === "panic" ? 3.4 : 5.4;
    dot(g, NAVY, ex, ey, z * k, z * 1.08), dot(g, "#fff", ex + 1.6, ey - 2, 1.7);
    if (mood === "fierce" || mood === "calm") { const t = mood === "fierce" ? 4.5 : 1.6; line(g, NAVY, 5.5, ex - 9 * k * s * -1 * 1, ey - 10 + (mood === "calm" ? 0 : -1), ex - 9 * k * s, ey - 11 + t); }
  }
  if (!back) beak();
  if (e.lives > 1) hat(g, w, x, y, up, e.bob, false), hat(g, w, x + up[0] * 23 + e.bob.x * 0.3, y + up[1] * 23 + e.bob.y * 0.3, [up[0] + e.bob.x * 0.012, up[1]], e.bob, true, true);
  if (e.lives > 1) return;
  if (e.lives > 0) return hat(g, w, x, y, up, e.bob, true);
  // Without a hat: three feathers, and very little dignity.
  const [ux, uy] = up;
  g.lineCap = "round";
  for (const [c, o, wd] of [[RIM, 1.4, 6], [NAVY, 0, 6]]) for (const k of [-1, 0, 1]) { g.strokeStyle = c, (g.lineWidth = wd), g.beginPath(), g.moveTo(x + ux * 18 + o, y + uy * 18), g.quadraticCurveTo(x + ux * 30 + k * 5 + o, y + uy * 29, x + ux * (36 - abs(k) * 4) + k * 13 + e.bob.x * 0.8 + o, y + uy * (36 - abs(k) * 7) + e.bob.y * 0.7), g.stroke(); }
}
/** The hat, with its bobble on a spring. For each one still on a head, its owner may fall in once more. */
function hat(g, w, x, y, up, bob, top = true, swap = false) {
  if (swap) w = w.other;
  const [ux, uy] = up, sx = -uy, sy = ux, at = (a, b) => [x + sx * a + ux * b, y + sy * a + uy * b];
  const cap = (c, d, o = 0) => { const p = [at(-22.5 + o, 7), at(-23 + o, 26), at(-12 + o, 38 - d), at(o * 0.5, 38 - d), at(12, 38 - d), at(23, 26), at(22.5, 7), at(12, -1.5), at(-12, -1.5)].flat(); g.fillStyle = c, g.beginPath(), g.moveTo(p[0], p[1]), g.bezierCurveTo(p[2], p[3], p[4], p[5], p[6], p[7]), g.bezierCurveTo(p[8], p[9], p[10], p[11], p[12], p[13]), g.bezierCurveTo(p[14], p[15], p[16], p[17], p[0], p[1]), g.fill(); };
  const tip = at(0, 34), bx = tip[0] + bob.x + ux * 9, by = tip[1] + bob.y + uy * 9;
  g.lineCap = "round", g.lineJoin = "round";
  cap(w.dark, 0), cap(w.base, 1.5, 6);
  if (top) line(g, w.base, 13, ...at(1, 28), lerp(tip[0], bx, 0.6), lerp(tip[1], by, 0.6));
  if (top) dot(g, w.deep, bx - 0.8, by + 1.2, 10), dot(g, w.band, bx + 0.5, by - 0.5, 9.2), dot(g, "#ffffff", bx + 2.6, by - 3.4, 3.4);
  // Its brim.
  const b0 = at(-22, 8), b1 = at(-11, -1.5), b2 = at(11, -1.5), b3 = at(22, 8);
  for (const [c, wd, o] of [[w.deep, 12, 1.4], [w.light, 9.5, 0]]) g.strokeStyle = c, (g.lineWidth = wd), g.beginPath(), g.moveTo(b0[0], b0[1] + o), g.bezierCurveTo(b1[0], b1[1] + o, b2[0], b2[1] + o, b3[0], b3[1] + o), g.stroke();
  g.strokeStyle = w.base, (g.lineWidth = 1.8), g.beginPath();
  for (let i = -3; i <= 3; i++) { const u = i * 6, v = 2.2 + (i * i) * 0.62, p = at(u, v + 4), q = at(u, v - 3.6); g.moveTo(p[0], p[1]), g.lineTo(q[0], q[1]); }
  g.stroke();
}
const torso = (g, b) => { g.beginPath(), g.moveTo(-23, b - 1), g.bezierCurveTo(-37, b - 6, -36, -32, -24, -50), g.bezierCurveTo(-18, -61, 18, -61, 24, -50), g.bezierCurveTo(36, -32, 37, b - 6, 23, b - 1), g.bezierCurveTo(12, b + 6.5, -12, b + 6.5, -23, b - 1), g.closePath(); };
function flipper(g, e, side, face, spread) {
  const yaw = face + side * 1.5, [sx, sy] = [cos(yaw) * 25, sin(yaw) * 25 * K - 42], ox = cos(yaw) * sin(spread), oz = -cos(spread), oy = sin(yaw) * sin(spread);
  const p = (l) => [sx + ox * l, sy + oy * l * K - oz * l * Z];
  const [ax, ay] = p(12), [bx, by] = p(31);
  g.lineCap = "round", line(g, NAVY, 12, ax, ay, bx, by), line(g, NAVY2, 5, ax + 2, ay, bx + 1.5, by - 1);
  line(g, e.wool.dark, 16, sx, sy, ax, ay), line(g, e.wool.base, 11, sx + 1.4, sy - 1.4, ax + 1.4, ay - 1.4), line(g, e.wool.light, 5, ax - 5.5 * oy * K + ox * 3, ay - 5 * abs(ox) + 2, ax + ox * 4 + 1, ay + 4);
}
function standing(g, e, x, y, s, mood) {
  const f = e.face, w = e.wool, walk = min(1, hypot(e.vx, e.vy) / 160), st = sin(e.step), wide = mood === "panic" || mood === "happy";
  g.save(), g.translate(x, y), g.scale(s * (1 + e.sq), s * (1 - e.sq)), g.transform(1, 0, -e.lean + st * 0.07 * walk, 1, 0, 0);
  // Feet.
  for (const k of [-1, 1]) {
    const a = f + k * 0.75, lift = max(0, st * k) * 9 * walk, fx = cos(a) * 17, fy = sin(a) * 17 * K + 3 - lift;
    dot(g, BEAK2, fx, fy + 2.5, 11, 6.5), dot(g, BEAK, fx + 0.6, fy, 10.5, 6);
  }
  const spread = (k) => mood === "panic" ? 1.9 + sin(time * 34 + k) * 0.9 : mood === "happy" ? 2.3 + sin(time * 16) * 0.5 : 0.42 + walk * 0.35 + sin(e.step * 2) * 0.1 * walk + (e.stun > 0 ? 0.7 : 0);
  for (const k of [-1, 1]) if (sin(f + k * 1.5) < 0) flipper(g, e, k, f, spread(k));
  g.save(), g.translate(1.8, -0.8), torso(g, 3), (g.fillStyle = RIM), g.fill(), g.restore();
  torso(g, 3), (g.fillStyle = NAVY), g.fill();
  if (sin(f) > -0.3) { g.save(), g.clip(), dot(g, "#d9dfe8", cos(f) * 14, 0, 21, 13), dot(g, WHITE, cos(f) * 14 + 3, -1, 20, 12), g.restore(); }
  // The jumper.
  torso(g, -6), (g.fillStyle = w.dark), g.fill(), g.save(), g.clip();
  dot(g, w.base, 8, -32, 31, 38), dot(g, w.light, 27, -40, 7, 17, -0.25);
  g.lineCap = "butt", g.lineJoin = "miter";
  const bow = (yy, c, wd) => { g.strokeStyle = c, (g.lineWidth = wd), g.beginPath(), g.moveTo(-36, yy), g.quadraticCurveTo(0, yy + 17, 36, yy), g.stroke(); };
  bow(-34, w.band, 12);
  g.strokeStyle = w.deep, (g.lineWidth = 2.4), g.beginPath();
  for (let i = -4; i <= 4; i++) { const u = i * 7.6 - (((f / TAU) * 61) % 7.6), v = -25.8 - (u * u) / 125; g.moveTo(u - 3.8, v + 3), g.lineTo(u, v - 3), g.lineTo(u + 3.8, v + 3); }
  g.stroke();
  bow(-10, w.deep, 9), bow(-11, w.light, 6.5);
  g.restore();
  // Its collar.
  dot(g, w.deep, 0, -47, 21, 11), dot(g, w.light, 0.6, -49, 20, 10);
  const bob = abs(st) * -2 * walk;
  head(g, e, cos(f) * 3, -63 + bob + sin(f) * 1.5, f, [e.lean * 0.6, -1], mood);
  for (const k of [-1, 1]) if (sin(f + k * 1.5) >= 0) flipper(g, e, k, f, spread(k));
  g.restore();
}
/** On the belly, arms back, beak first. */
function sliding(g, e, x, y, s, mood) {
  const f = e.face, w = e.wool, dx = cos(f), dy = sin(f) * K, n = hypot(dx, dy) || 1, px = -dy / n, py = dx / n, st = 1 + max(0, -e.sq);
  const at = (l, a = 0, z = 17) => [(dx * l + px * a) * st, (dy * l + py * a) * st - z];
  const tube = (c, list, o = 0, ox = 0, oy = 0) => { g.fillStyle = c; for (let i = 0; i < list.length; i++) { const [l, r] = list[i], [a, b] = at(l); g.beginPath(), g.ellipse(a + ox, b + oy, r + o, (r + o) * 0.92, 0, 0, TAU), g.fill(); if (!i) continue; const [m, q] = list[i - 1], u = [at(m, q + o), at(l, r + o), at(l, -r - o), at(m, -q - o)]; g.beginPath(), g.moveTo(u[0][0] + ox, u[0][1] + oy); for (let k = 1; k < 4; k++) g.lineTo(u[k][0] + ox, u[k][1] + oy); g.fill(); } };
  g.save(), g.translate(x, y), g.scale(s, s), (g.lineCap = "round");
  for (const k of [-1, 1]) { const [a, b] = at(-38, k * 9, 14), [c, d] = at(-54 - sin(time * 40 + k) * 3, k * 13, 13); line(g, BEAK2, 11, a, b + 2, c, d + 2), line(g, BEAK, 9, a, b, c, d); }
  const wing = (k) => { const [a, b] = at(2, k * 22, 20), [m, q] = at(-14, k * 31, 20), [c, d] = at(-32, k * 38, 24); line(g, NAVY, 12, m, q, c, d), line(g, w.dark, 15, a, b, m, q), line(g, w.base, 10, a + 1, b - 1.5, m + 1, q - 1.5); };
  const far = py > 0 ? -1 : 1;
  wing(far);
  if (dy < 0) head(g, e, ...at(33, 0, 25), f, [-dx * 0.55, -0.85 - dy * 0.3], mood);
  tube(RIM, [[-38, 11], [-14, 25], [10, 25]], 0, 1.8, -1), tube(NAVY, [[-38, 11], [-14, 25], [10, 25]]);
  tube(w.dark, [[-26, 20], [-10, 26.5], [14, 25]]), tube(w.base, [[-24, 16], [-9, 21], [13, 20]], 0, 2.5, -4);
  { const [a, b] = at(-6, -23), [c, d] = at(-6, 23), [m, q] = at(-6, 0, 38); g.strokeStyle = w.band, (g.lineWidth = 9), (g.lineCap = "butt"), g.beginPath(), g.moveTo(a, b), g.quadraticCurveTo(m, q, c, d), g.stroke(), (g.lineCap = "round"); }
  tube(w.light, [[20, 19]]);
  if (dy >= 0) head(g, e, ...at(33, 0, 25), f, [-dx * 0.55, -0.85 - dy * 0.3], mood);
  wing(-far);
  g.restore();
}
/** Up to the neck in it. */
function swimming(g, e, x, y, s, mood) {
  const b = sin(time * 2.6 + e.slot * 2) * 3;
  g.save(), g.translate(x, y), g.scale(s, s);
  g.strokeStyle = "rgba(230,250,250,.5)", (g.lineWidth = 2.5);
  for (const k of [0, 1]) { const t = (time * 0.6 + k / 2 + e.slot * 0.3) % 1; g.globalAlpha = 1 - t, g.beginPath(), g.ellipse(0, 4, 28 + t * 26, (28 + t * 26) * 0.5, 0, 0, TAU), g.stroke(); }
  g.globalAlpha = 1;
  g.save(), g.beginPath(), g.rect(-70, -110, 140, 114), g.clip();
  dot(g, e.wool.dark, 0, 6 + b, 27, 17), dot(g, e.wool.base, 3, 5 + b, 24, 16), dot(g, e.wool.light, 0, -2 + b, 20, 9);
  for (const k of [-1, 1]) { const u = sin(time * 9 + k * 1.6) * 7; g.lineCap = "round", line(g, NAVY, 11, k * 24, 5 + b, k * 40, -5 + b + u); }
  head(g, e, 0, -15 + b, e.face, [e.lean * 0.4 + sin(time * 2) * 0.06, -1], mood);
  g.restore();
  g.fillStyle = "rgba(196,236,236,.85)", g.beginPath(), g.ellipse(0, 6, 31, 8, 0, 0, PI), g.ellipse(0, 6, 31, 3.5, 0, PI, 0, true), g.fill();
  g.restore();
}

// ---------------------------------------------------------------- names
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
function tagOf(e) {
  const name = e.p && e.p.name && call(e.p);
  e.tag = null, (e.tagged = (e.p && e.p.name) || "");
  if (!name) return;
  C.font = "bold 23px Fredoka";
  let t = [...name], cut = name;
  while (t.length > 1 && C.measureText(cut).width > 168) t.pop(), (cut = t.join("").trim() + "…");
  const w = Math.ceil(C.measureText(cut).width) + 18, [c, g] = sheet(w, 46);
  g.font = "bold 23px Fredoka", (g.textAlign = "center"), (g.textBaseline = "alphabetic"), (g.lineJoin = "round");
  g.strokeStyle = g.fillStyle = "#10192c", (g.lineWidth = 7), g.strokeText(cut, w / 2, 25);
  g.beginPath(), g.moveTo(w / 2 - 9, 34), g.lineTo(w / 2 + 9, 34), g.lineTo(w / 2, 43), g.closePath(), (g.lineWidth = 5), g.stroke(), (g.fillStyle = e.wool.base), g.fill();
  g.fillStyle = "#fffaf0", g.fillText(cut, w / 2, 25);
  e.tag = c;
}

// ---------------------------------------------------------------- who is on it
const real = (p) => p.here && (p.name !== "" || p.bits > 0);
const SIZE = 30;
function penguin(slot) {
  return { slot, p: null, wool: PLAIN[slot % 8], x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, face: PI / 2, dx: 0, dy: 0, dash: 0, cool: 0, stun: 0, off: 0, state: "sea", t: 0, step: rnd(0, 9), lean: 0, sq: 0, sqv: 0, bob: { x: 0, y: 0, vx: 0, vy: 0 }, blink: 0, call: 0, lives: 2, hits: 0, throwIn: 0, ai: { t: 0, x: 0, y: 0, go: false, mean: rnd(0.35, 0.8) }, tag: null, tagged: "" };
}
function dress(e, p) { e.p = p, (e.wool = p ? wool(p.color) : PLAIN[e.slot % 8]), (e.worn = p ? p.color : ""), tagOf(e); }
/** People come and go whenever they like: every frame we look at who is there. */
function roster() {
  for (const p of HS.players) {
    const mine = ents.find((e) => e.p === p);
    if (!real(p)) { if (mine) dress(mine, null); continue; }
    if (mine) { if (mine.worn !== p.color || mine.tagged !== p.name) dress(mine, p); continue; }
    const bots = ents.filter((e) => !e.p), up = bots.filter((e) => e.state === "ice" || e.state === "leap");
    let e = pick(up.length ? up : bots);
    const early = phase === "play" && clock < 28;
    if (!e || (!up.length && early)) {
      if (!e && ents.length < 8) ents.push((e = penguin([0, 1, 2, 3, 4, 5, 6, 7].find((i) => !ents.some((o) => o.slot === i)))));
      if (!e) continue;
      if (early) leap(e, rnd(0, TAU), 0.4); else dive(e);
    }
    dress(e, p);
    if (e.state !== "sea") { for (let i = 0; i < 12; i++) puff(e.x, e.y, rnd(10, 60), rnd(-90, 90), rnd(-90, 90), rnd(20, 120), rnd(7, 14)); (e.sqv = 5), sfx.hello(e.x); }
  }
}
function dive(e) { const a = rnd(0, TAU); e.state = "sea", (e.x = cos(a) * 560), (e.y = sin(a) * 490), (e.z = SEA), (e.vx = e.vy = 0), (e.t = 0); }
function leap(e, a, far = 0.52) {
  let tx = cos(a) * 486 * far, ty = sin(a) * 408 * far;
  if (!onIce(tx, ty)) { const c = pick(floe.cells.filter((c) => c.alive && !c.warn).concat(floe.cells.filter((c) => c.alive))) || { x: 0, y: 0 }; (tx = c.x), (ty = c.y); }
  Object.assign(e, { state: "leap", t: 0, fx: cos(a) * 640, fy: sin(a) * 560, tx, ty, x: cos(a) * 640, y: sin(a) * 560, z: SEA, vx: 0, vy: 0, face: atan2(ty - sin(a) * 560, tx - cos(a) * 640), dash: 0, cool: 0.3, stun: 0, off: 0, long: rnd(0.85, 1.1), wait: 0 });
}
/** Out of the water again, onto the nearest ice that will hold. */
function hop(e) {
  const l = floe.cells.filter((c) => c.alive && !c.warn), c = (l.length ? l : floe.cells.filter((c) => c.alive)).reduce((p, q) => (!p || hypot(q.x - e.x, q.y - e.y) + hypot(q.x, q.y) * 0.35 < hypot(p.x - e.x, p.y - e.y) + hypot(p.x, p.y) * 0.35 ? q : p), null);
  if (c) Object.assign(e, { state: "leap", t: 0, fx: e.x, fy: e.y, tx: c.x, ty: c.y, z: SEA, vx: 0, vy: 0, dash: 0, off: 0, long: 0.8, wait: 0, out: false });
}
function newRound(first) {
  if (!first && ready) (floe = ready), (ready = null);
  const people = HS.players.filter(real), n = max(5, people.length), old = ents;
  ents = [];
  for (let i = 0; i < n; i++) { const e = penguin(i); ents.push(e); }
  const from = rnd(0, TAU), spots = ents.map((_, i) => i).sort(() => R() - 0.5);
  ents.forEach((e, i) => { dress(e, people[i] || null); const a = from + (spots[i] / n) * TAU; if (first) Object.assign(e, { state: "ice", x: cos(a) * 270, y: sin(a) * 235, z: 0, face: rnd(0.2, 2.9) }); else leap(e, a), (e.wait = 0.25 + spots[i] * 0.09); });
  phase = "play", (clock = 0), (danger = 5.5), (winner = null), (whale = 0), (zoom = 1), (loose.length = balls.length = hats.length = bits.length = rings.length = 0), (slow = 1), (pole.up = true), (pole.fall = 0);
}
const pole = { x: 0, y: 0, a: 0, v: 0, up: true, fall: 0 };

// ---------------------------------------------------------------- bits that fly
const add = (b) => { if (bits.length > 240) bits.shift(); bits.push(b); };
const chip = (x, y, z, vx, vy, vz) => add({ k: 0, x, y, z, vx, vy, vz, t: 0, life: rnd(0.6, 1.3), r: rnd(4, 11), a: rnd(0, TAU), w: rnd(-9, 9) });
const puff = (x, y, z, vx, vy, vz, r) => add({ k: 1, x, y, z, vx, vy, vz, t: 0, life: rnd(0.35, 0.8), r });
const drop = (x, y, z, vx, vy, vz, r = rnd(2, 5)) => add({ k: 2, x, y, z, vx, vy, vz, t: 0, life: 1.4, r });
function splash(x, y, big = 1) {
  rings.push({ x, y, t: 0, r: 70 * big }, { x, y, t: -0.14, r: 105 * big }), add({ k: 3, x, y, z: SEA, vx: 0, vy: 0, vz: 0, t: 0, life: 0.62, r: big, s: rnd(0, 9) });
  for (let i = 0; i < 24 * big; i++) { const a = rnd(0, TAU), v = rnd(20, 150) * big; drop(x + cos(a) * 14, y + sin(a) * 14, SEA + 4, cos(a) * v, sin(a) * v, rnd(170, 470) * sqrt(big)); }
}

// ---------------------------------------------------------------- how they move
function think(e, dt) {
  const a = e.ai;
  if ((a.t -= dt) > 0) return;
  a.t = rnd(0.1, 0.26), (a.go = false);
  const c = cellAt(e.x, e.y), live = floe.cells.filter((o) => o.alive && !o.warn);
  let hx = 0, hy = 0;
  for (const o of live) (hx += o.x), (hy += o.y);
  if (live.length) (hx /= live.length), (hy /= live.length);
  if (live.length && !onIce(hx, hy)) { const o = live.reduce((p, q) => (hypot(p.x - hx, p.y - hy) < hypot(q.x - hx, q.y - hy) ? p : q)); (hx = o.x), (hy = o.y); }
  const lx = e.x + e.vx * 0.45, ly = e.y + e.vy * 0.45;
  if (!c || !c.alive || c.warn || !onIce(lx, ly) || !onIce(e.x + e.vx * 0.2, e.y + e.vy * 0.2)) {
    const o = live.length ? live.reduce((p, q) => (hypot(p.x - e.x, p.y - e.y) + hypot(p.x - hx, p.y - hy) * 0.5 < hypot(q.x - e.x, q.y - e.y) + hypot(q.x - hx, q.y - hy) * 0.5 ? p : q)) : { x: hx, y: hy };
    (a.x = o.x - e.x), (a.y = o.y - e.y);
    return;
  }
  let foe = null, bd = 1e9;
  for (const o of ents) if (o !== e && o.state === "ice") { const d = hypot(o.x - e.x, o.y - e.y) * (o.off > 0 ? 0.4 : 1); if (d < bd) (bd = d), (foe = o); }
  if (!foe || R() < 0.12) { const t = rnd(0, TAU); (a.x = cos(t) + (hx - e.x) / 200), (a.y = sin(t) + (hy - e.y) / 200); return; }
  // Get between it and the middle, then go.
  const ox = foe.x - hx, oy = foe.y - hy, od = hypot(ox, oy) || 1, px = foe.x - (ox / od) * 90, py = foe.y - (oy / od) * 90, gx = foe.x + foe.vx * 0.2 - e.x, gy = foe.y + foe.vy * 0.2 - e.y, gd = hypot(gx, gy) || 1;
  const lined = (gx * ox + gy * oy) / (gd * od) > 0.1 || bd < 85;
  if (lined || bd > 260) (a.x = gx), (a.y = gy); else (a.x = px - e.x), (a.y = py - e.y);
  if (e.cool <= 0 && gd < 215 && lined && abs(turn(e.face, atan2(gy, gx))) < 0.5 && R() < a.mean * min(1, 0.25 + clock / 45)) (a.go = true), (a.x = gx), (a.y = gy);
}
function dash(e, x, y) {
  let a = x || y ? atan2(y, x) : e.face;
  // Whoever aims at somebody gets a little help: their picture is always a moment old.
  let best = 0.5, to = a;
  for (const o of ents) if (o !== e && o.state === "ice") { const d = hypot(o.x - e.x, o.y - e.y), b = atan2(o.y + o.vy * 0.15 - e.y, o.x + o.vx * 0.15 - e.x), k = abs(turn(a, b)); if (d < 270 && k < best) (best = k), (to = b); }
  a += turn(a, to) * 0.75;
  (e.last = null), (e.face = a), (e.dash = 0.46), (e.cool = e.p ? 1 : rnd(1.7, 3.8)), (e.vx = cos(a) * 640), (e.vy = sin(a) * 640), (e.sq = -0.28), (e.sqv = 0);
  for (let i = 0; i < 7; i++) puff(e.x - cos(a) * 24, e.y - sin(a) * 24, 4, -cos(a) * rnd(40, 160) + rnd(-50, 50), -sin(a) * rnd(40, 160) + rnd(-50, 50), rnd(20, 110), rnd(6, 13));
  sfx.dash(e.x);
}
function bump(a, b) {
  let nx = b.x - a.x, ny = b.y - a.y, d = hypot(nx, ny);
  if (d >= SIZE * 2 || !d) return;
  (nx /= d), (ny /= d);
  const over = SIZE * 2 - d, v = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  (a.x -= nx * over * 0.5), (a.y -= ny * over * 0.5), (b.x += nx * over * 0.5), (b.y += ny * over * 0.5);
  if (v <= 0) return;
  const da = a.dash > 0, db = b.dash > 0, j = v * 0.92;
  (a.vx -= nx * j), (a.vy -= ny * j), (b.vx += nx * j), (b.vy += ny * j);
  // The later it gets, and the more knocks somebody has had, the further they go.
  const hurt = (e, s) => { const f = 265 + 215 * min(1, clock / 55) + 45 * min(4, e.hits++); (e.vx = nx * s * f), (e.vy = ny * s * f), (e.stun = 0.4), (e.dash = 0), (e.sqv = 4), (e.lean = s * nx * 0.5); };
  const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
  if ((da || db) && v > 200) {
    if (da) hurt(b, 1), (a.dash = 0), (a.vx *= 0.4), (a.vy *= 0.4), (a.cool = min(a.cool, 0.7));
    if (db) hurt(a, -1), (b.dash = 0), (b.vx *= 0.4), (b.vy *= 0.4), (b.cool = min(b.cool, 0.7));
    freeze = 0.075, (shake = max(shake, 6)), sfx.hit(x), add({ k: 4, x, y, z: 44, vx: 0, vy: 0, vz: 0, t: 0, life: 0.2, r: rnd(0, 1) });
    for (let i = 0; i < 12; i++) puff(x, y, rnd(20, 50), rnd(-190, 190), rnd(-190, 190), rnd(0, 160), rnd(5, 11));
    scar(x, y);
  } else if (v > 60) sfx.bump(x, v), (a.sqv += 1.6), (b.sqv += 1.6);
}
/** A hard knock leaves its mark, and a tired piece at the edge goes sooner. */
function scar(x, y) {
  const c = cellAt(x, y);
  if (!c || !c.alive) return;
  c.hp--;
  const a = rnd(0, TAU), l = [];
  for (let i = 0; i < 6; i++) { let t = a + (i / 6) * TAU + rnd(-0.3, 0.3), u = x, v = y; for (let k = 0; k < 3; k++) { const p = u, q = v; (t += rnd(-0.5, 0.5)), (u += cos(t) * rnd(8, 17)), (v += sin(t) * rnd(8, 17)), l.push([SX(p), SY(q), SX(u), SY(v)]); } }
  for (const g of [floe.tg, floe.g]) {
    g.save(), (g.globalCompositeOperation = "source-atop"), (g.lineCap = "round");
    for (const [s, w, d] of [["rgba(255,255,255,.9)", 2, 1.6], ["rgba(70,125,165,.75)", 1.8, 0]]) { g.strokeStyle = s, (g.lineWidth = w), g.beginPath(); for (const [p, q, u, v] of l) g.moveTo(p, q + d), g.lineTo(u, v + d); g.stroke(); }
    g.restore();
  }
  if (c.hp <= 0 && !c.warn && c.edge.some((e) => e.l < 0 || !floe.cells[e.l].alive) && holds(c)) (c.warn = 1.7), (c.long = 1.7), sfx.creak(c.x);
}
const spring = (e, dt) => { (e.sqv += (-e.sq * 190 - e.sqv * 15) * dt), (e.sq = clamp(e.sq + e.sqv * dt, -0.35, 0.3)); };
function step(e, dt) {
  const px = e.x, py = e.y, pz = e.z, h = e.p, sees = phase === "play";
  let ix = 0, iy = 0, go = false;
  if (h) (ix = (h.right ? 1 : 0) - (h.left ? 1 : 0)), (iy = (h.down ? 1 : 0) - (h.up ? 1 : 0)), (go = h.hit.a);
  else if (e.state === "ice") think(e, dt), (ix = e.ai.x), (iy = e.ai.y), (go = e.ai.go), (e.ai.go = false);
  const m = hypot(ix, iy);
  if (m > 0.001) (ix /= m), (iy /= m);
  (e.t += dt), (e.cool -= dt), (e.stun -= dt), (e.call -= dt), (e.blink -= dt);
  if (e.blink < -3 && R() < dt) e.blink = 0.13;
  if (e.state === "ice") {
    if (e === winner) { ix = iy = 0, (go = false); }
    if (go && e.cool <= 0 && e.stun < 0.25 && sees) dash(e, ix, iy);
    const sp = hypot(e.vx, e.vy), top = 255 * (h ? 1 : 0.86);
    if (e.dash > 0) {
      e.dash -= dt, (e.sq = lerp(e.sq, -0.1, 1 - exp(-dt * 8)));
      if (m > 0.001) { e.face += turn(e.face, atan2(iy, ix)) * (1 - exp(-dt * 2.2)); const v = hypot(e.vx, e.vy); (e.vx = cos(e.face) * v), (e.vy = sin(e.face) * v); }
      const k = exp(-dt * (e.dash > 0.16 ? 0.7 : 3.4)); (e.vx *= k), (e.vy *= k);
      groove(e);
      if (R() < dt * 40) puff(e.x + rnd(-16, 16), e.y + rnd(-10, 10), 3, -e.vx * 0.2 + rnd(-60, 60), -e.vy * 0.2 + rnd(-60, 60), rnd(30, 130), rnd(4, 9));
      if (e.dash <= 0) e.sqv = 3;
    } else {
      const tau = e.stun > 0 ? 0.46 : m > 0.001 ? (sp > 300 ? 0.36 : 0.3) : 0.62, k = 1 - exp(-dt / tau), pull = e.stun > 0 ? 0.25 : 1;
      (e.vx += (ix * top * pull - e.vx) * k), (e.vy += (iy * top * pull - e.vy) * k);
      if (m > 0.001 && e.stun <= 0) e.face += turn(e.face, atan2(iy, ix)) * (1 - exp(-dt * 12));
      if (e.stun > 0) e.face += dt * 9;
    }
    (e.x += e.vx * dt), (e.y += e.vy * dt), (e.step += dt * (4 + sp * 0.075));
    e.lean = lerp(e.lean, clamp(e.vx / 900, -0.4, 0.4) - (ix * top - e.vx) * 0.0005, 1 - exp(-dt * 9));
    // The pole in the middle.
    if (pole.up) { const dx = e.x - pole.x, dy = e.y - pole.y, d = hypot(dx, dy); if (d < 42 && d) { const nx = dx / d, ny = dy / d, v = -(e.vx * nx + e.vy * ny); (e.x = pole.x + nx * 42), (e.y = pole.y + ny * 42); if (v > 0) { (e.vx += nx * v * 1.75), (e.vy += ny * v * 1.75), (pole.v -= nx * v * 0.028 + ny * 0.5), (e.dash = 0), (e.sqv += 2.5); if (v > 130) sfx.bell(v), (shake = max(shake, v / 160)); } } }
    // The edge.
    if (onIce(e.x, e.y) || e === winner) e.off = max(0, e.off - dt * 2);
    else {
      if (!e.off && e.call <= 0) sfx.yelp(e.x), (e.call = 0.5);
      e.off += dt * (hypot(e.vx, e.vy) > 330 ? 1.9 : 1);
      if (e.off > 0.34) (e.state = "fall"), (e.t = 0), (e.vz = 60), (e.dash = 0), (e.spin = e.vx > 0 ? 1 : -1), (e.vx *= 0.7), (e.vy *= 0.7);
    }
  } else if (e.state === "leap") {
    if (e.wait > 0) { e.wait -= dt, (e.t = 0); if (e.wait > 0) return; }
    if (!e.out) (e.out = true), splash(e.fx * 0.98, e.fy * 0.98, 0.8), sfx.splash(e.x, 0.5);
    const t = min(1, e.t / e.long);
    (e.x = lerp(e.fx, e.tx, t)), (e.y = lerp(e.fy, e.ty, t)), (e.z = lerp(SEA, 0, t) + sin(t * PI) * 210);
    if (t >= 1) {
      const a = atan2(e.ty - e.fy, e.tx - e.fx);
      Object.assign(e, { state: "ice", z: 0, vx: cos(a) * 170, vy: sin(a) * 170, dash: 0.2, sq: 0.22, out: false, off: 0, cool: 0.35 }), sfx.land(e.x), (shake = max(shake, 2.5));
      for (let i = 0; i < 12; i++) puff(e.x, e.y, 3, rnd(-170, 170), rnd(-120, 120), rnd(10, 100), rnd(6, 13));
    }
  } else if (e.state === "fall") {
    (e.vz -= 1500 * dt), (e.x += e.vx * dt), (e.y += e.vy * dt), (e.z += e.vz * dt);
    if (e.z <= SEA) { (e.state = "sea"), (e.t = 0), (e.z = SEA), (e.vx *= 0.3), (e.vy *= 0.3), splash(e.x, e.y, 1.25), sfx.splash(e.x, 1), (shake = max(shake, 4)), (e.throwIn = 1.2), (e.call = 1.4), (e.back = false); if (e.lives > 0 && phase === "play") e.lives--, (e.hits = 0), (e.back = true), hats.push({ x: e.x + rnd(-30, 30), y: e.y + rnd(8, 26), w: e.lives ? e.wool.other : e.wool, t: 0, vx: e.vx, vy: e.vy, a: rnd(-0.5, 0.5) }); }
  } else if (e.state === "sea") {
    const k = 1 - exp(-dt * 2.4), v = h ? 170 : 26;
    if (!h) { const a = atan2(e.y / 408, e.x / 486) + 0.6 * (e.slot % 2 ? 1 : -1); (ix = -sin(a) * (e.slot % 2 ? 1 : -1)), (iy = cos(a) * (e.slot % 2 ? 1 : -1)); }
    (e.vx += (ix * v - e.vx) * k), (e.vy += (iy * v - e.vy) * k), (e.x += e.vx * dt), (e.y += e.vy * dt);
    // Out from under the ice, and never out of sight.
    const q = hypot(e.x / 535, e.y / 462), low = 1.04, high = 1.12;
    if (phase === "play" || floe.left > 1) { if (q < low && (floe.inside(e.x, e.y, 1.1))) { const s = lerp(1, low / max(q, 0.05), 1 - exp(-dt * 3)); (e.x *= s), (e.y *= s); } if (q > high) (e.x *= high / q), (e.y *= high / q); }
    (e.x = clamp(e.x, -560, 560)), (e.y = clamp(e.y, -470, 440));
    e.face += turn(e.face, m > 0.001 && h ? atan2(iy, ix) : atan2(-e.y + 260, -e.x)) * (1 - exp(-dt * 5));
    e.throwIn -= dt;
    if (e.back && sees && (e.t > 1.9 || (go && e.t > 0.9))) return (e.back = false), hop(e);
    if (sees && e.throwIn <= 0 && (h ? go : R() < dt * 0.16)) toss(e);
  }
  spring(e, dt);
  // The bobble.
  const b = e.bob, ax = clamp((e.x - px) / dt, -900, 900), ay = clamp(((e.y - py) * K - (e.z - pz) * Z) / dt, -900, 900);
  (b.vx += (-b.x * 210 - b.vx * 11 - (ax - (e.pax || 0)) * 14) * dt), (b.vy += (-b.y * 210 - b.vy * 11 - (ay - (e.pay || 0)) * 14 + (e.state === "fall" ? -900 : 0)) * dt), (e.pax = lerp(e.pax || 0, ax, 1 - exp(-dt * 14))), (e.pay = lerp(e.pay || 0, ay, 1 - exp(-dt * 14)));
  (b.x = clamp(b.x + b.vx * dt, -20, 20)), (b.y = clamp(b.y + b.vy * dt, -14, 22));
}
/** Whoever is in the water still has snow to throw. */
function toss(e) {
  let to = null, bd = 460;
  for (const o of ents) if (o.state === "ice" && o !== winner) { const d = hypot(o.x - e.x, o.y - e.y) * (1 + abs(turn(e.face, atan2(o.y - e.y, o.x - e.x))) * 0.4); if (d < bd) (bd = d), (to = o); }
  if (!to) return;
  e.throwIn = 1.5, (e.call = 0.4);
  const long = 0.42 + bd / 1100;
  balls.push({ x: e.x, y: e.y, fx: e.x, fy: e.y, tx: to.x + to.vx * long * 0.7, ty: to.y + to.vy * long * 0.7, t: 0, long, by: e }), sfx.toss(e.x);
}
const rut = (g, a, b, o) => { const n = hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (-(b[1] - a[1]) / n) * o, y = ((b[0] - a[0]) / n) * o * 0.8; line(g, "rgba(255,255,255,.75)", 2.6, a[0] + x, a[1] + y + 1.6, b[0] + x, b[1] + y + 1.6), line(g, "rgba(110,160,195,.55)", 1.6, a[0] + x, a[1] + y, b[0] + x, b[1] + y); };
/** What a belly leaves behind on snow. */
function groove(e) {
  const a = [SX(e.x), SY(e.y)], b = e.last;
  e.last = a;
  if (!b || hypot(a[0] - b[0], a[1] - b[1]) > 60) return;
  for (const g of [floe.tg, floe.g]) g.save(), (g.globalCompositeOperation = "source-atop"), (g.lineCap = "round"), (g.lineCap = "butt"), line(g, "rgba(140,184,212,.30)", 22, ...b, ...a), (g.lineCap = "round"), rut(g, b, a, -11), rut(g, b, a, 11), g.restore();
}

// ---------------------------------------------------------------- the course of a round
let ready = null, making = null, wt = 0, told = false, lastUp = null;
function crackUp(c, long) { (c.warn = long), (c.long = long), sfx.creak(c.x); }
function update(real_) {
  roster();
  if (freeze > 0) freeze -= real_;
  const dt = real_ * (freeze > 0 ? 0.05 : slow);
  (time += dt), (clock += dt), (shake = max(0, shake - real_ * 26));
  if (making) { const r = making.next(); if (r.done) (ready = r.value), (making = null); }
  for (const e of ents) step(e, dt);
  if (phase === "play") {
    for (let i = 0; i < ents.length; i++) for (let j = i + 1; j < ents.length; j++) if (ents[i].state === "ice" && ents[j].state === "ice") bump(ents[i], ents[j]);
    if ((danger -= dt) <= 0) {
      if (floe.left > 1) for (let i = 0; i < 1 + floor(clock / 20); i++) { const c = nextPiece(); if (c) crackUp(c, lerp(2.3, 1.5, clock / 70) + i * 0.16); }
      else { const c = floe.cells.find((c) => c.alive && !c.warn); if (c) crackUp(c, 4); }
      danger = floe.left > 2 ? lerp(3.9, 1.7, min(1, clock / 60)) : 6;
    }
    const up = ents.filter((e) => e.state === "ice" || e.state === "leap" || e.lives > 0 || e.back);
    if (up.length) lastUp = up.length === 1 ? up[0] : up.find((e) => e.p) || up[0];
    if (up.length < 2 && clock > 1) (phase = "win"), (winner = up[0] || lastUp || ents[0]), (wt = 0), (told = false), (making = newFloe()), (freeze = 0.12), sfx.last();
  }
  for (const c of floe.cells) if (c.warn > 0 && (c.warn -= dt) <= 0) breakOff(c);
  if (floe.stale) (floe.stale = false), compose(floe);
  if (pole.up && !floe.cells.find((c) => abs(c.x) < 1 && abs(c.y) < 1)?.alive) (pole.up = false), (pole.t = 0), (pole.a = pole.a || 0.05);
  (pole.v += (-pole.a * 130 - pole.v * 5) * dt), pole.up && (pole.a += pole.v * dt);
  if (!pole.up) (pole.t += dt), (pole.fall = pole.t);
  for (const l of loose) (l.t += dt), (l.x += l.vx * dt), (l.y += l.vy * dt), (l.tilt = min(0.62, l.tilt + dt * (0.16 + l.t * 0.35))), (l.z = -15 * l.t * l.t - 5 * smooth(l.t * 6) + (l.up || 0) * sin(min(1, l.t * 1.6) * PI));
  loose = loose.filter((l) => l.t < 3.1);
  for (const b of bits) {
    b.t += dt;
    if (b.k > 2) continue;
    b.vz -= (b.k === 1 ? 190 : 900) * dt;
    if (b.k === 1) { const k = exp(-dt * 3.2); (b.vx *= k), (b.vy *= k), (b.vz *= k); }
    (b.x += b.vx * dt), (b.y += b.vy * dt), (b.z += b.vz * dt), (b.a += b.w * dt);
    if (b.z < 0 && b.vz < 0 && b.k !== 2 && onIce(b.x, b.y)) (b.z = 0), (b.vz *= -0.35), (b.vx *= 0.6), (b.vy *= 0.6);
    else if (b.z < SEA) (b.t = 9), b.k === 0 && R() < 0.4 && rings.push({ x: b.x, y: b.y, t: 0, r: 16 });
  }
  bits = bits.filter((b) => b.t < b.life);
  for (const r of rings) r.t += dt;
  for (const h of hats) (h.t += dt), (h.x += (h.vx *= exp(-dt * 1.5)) * dt), (h.y += (h.vy *= exp(-dt * 1.5)) * dt);
  rings = rings.filter((r) => r.t < 1.1).slice(-40);
  for (const b of balls) {
    b.t += dt;
    const t = b.t / b.long;
    (b.x = lerp(b.fx, b.tx, t)), (b.y = lerp(b.fy, b.ty, t)), (b.z = lerp(SEA, 26, t) + sin(t * PI) * 120);
    if (t < 1) continue;
    for (const o of ents) if (o.state === "ice" && o !== winner && hypot(o.x - b.x, o.y - b.y) < 44) { const a = atan2(b.ty - b.fy, b.tx - b.fx); (o.vx += cos(a) * 270), (o.vy += sin(a) * 270), (o.stun = max(o.stun, 0.3)), (o.sqv += 4), (shake = max(shake, 2)); }
    for (let i = 0; i < 14; i++) puff(b.x, b.y, 26, rnd(-150, 150), rnd(-150, 150), rnd(-20, 150), rnd(5, 11));
    sfx.snow(b.x);
  }
  balls = balls.filter((b) => b.t < b.long);
  for (const f of flakes) (f.x -= (14 + f.d * 16) * dt), (f.y += (16 + f.d * 13) * dt), (f.x += sin(time * 0.8 + f.p) * 8 * dt), f.y > H + 8 && ((f.y = -8), (f.x = rnd(0, W + 200))), f.x < -8 && (f.x = W + 8);
  if (phase === "win") ending(dt, real_);
  if (wipe > 0) { const was = wipe; wipe += real_ / 0.62; if (was < 1 && wipe >= 1) newRound(); if (wipe >= 2) wipe = 0; }
}
/** The last one standing gets a lift. */
function ending(dt, real_) {
  const e = winner;
  wt += real_;
  slow = wt < 0.75 ? 0.4 : 1;
  if (!e.ride && wt > 0.75) {
    (e.ride = true), (e.state = "ride"), (e.t = 0), (e.dash = 0), (e.off = 0), (e.vx = e.vy = 0), (e.z0 = min(0, e.z)), (e.dash = 0);
    for (const c of floe.cells) if (c.alive) { const dx = c.x - e.x, dy = c.y - e.y, d = hypot(dx, dy) || 1, f = 210 / (1 + d / 200); (c.alive = false), (c.warn = 0), loose.push({ c, t: 0, x: 0, y: 0, vx: (dx / d) * f + rnd(-20, 20), vy: (dy / d) * f + rnd(-20, 20), ax: -dx / d, ay: -dy / d, tilt: 0.05, z: 0, up: 60 / (1 + d / 90) }); }
    compose(floe), (shake = 15), splash(e.x, e.y, 2.2), splash(e.x - 90, e.y + 20, 1.5), splash(e.x + 110, e.y + 10, 1.5), sfx.whale(), print(e, SX(e.x) - clamp(SX(e.x) - W / 2.84, 0, W - W / 1.42) < W / 2.84 ? 1 : -1);
    for (let i = 0; i < 26; i++) chip(e.x + rnd(-80, 80), e.y + rnd(-60, 60), 0, rnd(-260, 260), rnd(-200, 200), rnd(200, 560));
    if (e.p && !told) HS.win(e.p);
    told = true;
  }
  if (e.ride) {
    whale = clamp((wt - 0.75) / 0.7, 0, 1);
    e.z = lerp(e.z0, 268, outBack(clamp((wt - 0.8) / 0.75, 0, 1))) + sin(wt * 7) * 5, (e.face = PI / 2 + sin(wt * 5) * 0.5), (e.lean = sin(wt * 9) * 0.16);
    if (R() < dt * 70) { const a = rnd(0, TAU); drop(e.x + cos(a) * 24, e.y + sin(a) * 10, e.z - 14, cos(a) * rnd(60, 210), sin(a) * rnd(30, 120), rnd(40, 260), rnd(2.5, 6)); }
    if (R() < dt * 5) add({ k: 5, x: e.x + rnd(-20, 20), y: e.y + 4, z: e.z - 10, vx: rnd(-240, 240), vy: rnd(0, 60), vz: rnd(260, 520), t: 0, life: 2.2, a: 0, w: rnd(-5, 5), r: rnd(0.8, 1.25) });
  }
  for (const b of bits) if (b.k === 5) (b.vz -= 760 * dt), (b.x += b.vx * dt), (b.z += b.vz * dt), b.z < SEA && ((b.t = 9), rings.push({ x: b.x, y: b.y, t: 0, r: 30 }));
  zoom = 1 + 0.42 * smooth((wt - 0.1) / 1.1);
  if (wt > 4.9 && !wipe) (wipe = 0.001), sfx.wave();
}

// ---------------------------------------------------------------- the picture
const [scene, sceneG] = sheet(W, H), [top_, topG] = sheet(W, H);
function piece(g, l, view) {
  const { c } = l, sx = SX(c.x + l.x), sy = SY(c.y + l.y);
  if (view && (sx < view[0] - 100 || sx > view[0] + view[2] + 100 || sy < view[1] - 80 || sy > view[1] + view[3] + 80)) return;
  const up = clamp(l.t / 3.1, 0, 1), fade = clamp((3.1 - l.t) / 1.1, 0, 1), e = c.edge, n = e.length, X = [], Y = [], Q = [];
  // Where each corner is by now, and what the water has left of it.
  let px = 0, py = 0, pz = 0;
  g.globalAlpha = fade * 0.55, (g.fillStyle = "#5fb9bb"), g.beginPath();
  for (let i = 0; i <= n; i++) {
    const p = e[i % n], x = SX(p.x + l.x), y = SY(p.y + l.y), z = l.z - l.tilt * ((p.x - c.x) * l.ax + (p.y - c.y) * l.ay) * 0.75;
    if (i && i % 2) g.lineTo(x, y - (max(z, SEA - 46) - 8) * Z);
    if (i && z > SEA !== pz > SEA) { const t = (SEA - pz) / (z - pz); X.push(lerp(px, x, t)), Y.push(lerp(py, y, t) - SEA * Z), Q.push(pz > SEA ? -1 : 0); }
    if (i < n && z > SEA) X.push(x), Y.push(y - z * Z), Q.push(min(THICK, (z - SEA) * Z));
    (px = x), (py = y), (pz = z);
  }
  g.fill(), (g.globalAlpha = 1);
  const m = X.length;
  if (m < 3) return;
  for (const [k, w] of [[1, THICK], [0, 8]]) {
    g.fillStyle = FACE[4][k], g.beginPath();
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m, ax = X[i], ay = Y[i], bx = X[j], by = Y[j];
      if (ax - bx <= 0.5 || Q[i] < 0) continue;
      g.moveTo(ax, ay - 0.5), g.lineTo(bx, by - 0.5), g.lineTo(bx, by + min(w, max(0, Q[j])) + 0.5), g.lineTo(ax, ay + min(w, Q[i]) + 0.5), g.closePath();
    }
    g.fill();
  }
  g.beginPath(), g.moveTo(X[0], Y[0]);
  for (let i = 1; i < m; i++) g.lineTo(X[i], Y[i]);
  g.closePath(), g.save(), g.translate(Math.round(l.x), Math.round(l.y * K - l.z * Z)), (g.fillStyle = floe.pat), g.fill(), g.restore();
  if (up > 0.05) (g.fillStyle = `rgba(64,160,176,${(up * 0.75).toFixed(2)})`), g.fill();
  if (!view) (g.strokeStyle = "rgba(255,250,238,.8)"), (g.lineWidth = 2), g.stroke();
}
function bit(g, b) {
  const x = SX(b.x), y = SY(b.y, b.z), t = b.t / b.life;
  if (b.k === 1) { const r = b.r * (0.5 + t * 0.9) * (t > 0.6 ? (1 - t) / 0.4 : 1); if (r > 0.4) dot(g, "#c3d8e6", x - 1, y + 1.5, r), dot(g, "#fffaf0", x + 0.6, y - 0.4, r * 0.86); }
  else if (b.k === 0) { const r = b.r * (t > 0.75 ? (1 - t) * 4 : 1), c = cos(b.a) * r, s = sin(b.a) * r; g.fillStyle = "#7fbfd0", g.beginPath(), g.moveTo(x + c, y + s * 0.7 + 3), g.lineTo(x - s * 0.8, y + c * 0.7 + 3), g.lineTo(x - c * 0.7, y - s * 0.6 + 3), g.fill(), (g.fillStyle = "#f7f6f0"), g.beginPath(), g.moveTo(x + c, y + s * 0.7), g.lineTo(x - s * 0.8, y + c * 0.7), g.lineTo(x - c * 0.7, y - s * 0.6), g.lineTo(x + s * 0.7, y - c * 0.5), g.fill(); }
  else if (b.k === 2) { const k = 0.03, u = x - b.vx * k, v = y - (b.vy * K - b.vz * Z) * k; g.lineCap = "round", line(g, "rgba(226,246,246,.92)", b.r, x, y, u, v), dot(g, "#ffffff", x, y, b.r * 0.62); }
  else if (b.k === 5) fish(g, x, y, atan2(-b.vz * Z, b.vx), b.r);
  else if (b.k === 4) { const r = 26 + t * 40, n = 9; g.fillStyle = t < 0.5 ? "#fff6df" : "#ffcf8a", g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = b.r * 6 + (i / (n * 2)) * TAU, q = i & 1 ? r * (0.35 + t * 0.5) : r * (1 + 0.22 * sin(i * 5)); g.lineTo(x + cos(a) * q, y + sin(a) * q * 0.85); } g.closePath(); if (t > 0.45) { for (let i = 0; i <= n * 2; i++) { const a = b.r * 6 - (i / (n * 2)) * TAU, q = r * (0.3 + t * 0.55); g.lineTo(x + cos(a) * q, y + sin(a) * q * 0.85); } } g.fill(); }
  else if (b.k === 3) crown(g, x, y, t, b.r, b.s);
}
function fish(g, x, y, a, r) {
  g.save(), g.translate(x, y), g.rotate(a), g.scale(r, r);
  g.fillStyle = "#6f93a8", g.beginPath(), g.moveTo(17, 0), g.quadraticCurveTo(2, -11, -12, -1), g.lineTo(-21, -8), g.lineTo(-19, 0), g.lineTo(-21, 8), g.lineTo(-12, 1), g.quadraticCurveTo(2, 11, 17, 0), g.fill();
  g.fillStyle = "#e9f2f2", g.beginPath(), g.moveTo(17, 0), g.quadraticCurveTo(2, 10, -12, 1), g.quadraticCurveTo(2, 2, 17, 0), g.fill(), dot(g, "#10192c", 10, -1.5, 1.8), g.restore();
}
/** Water thrown up in a ring, as petals. */
function crown(g, x, y, t, s, seed) {
  const h = sin(min(1, t * 1.15) * PI) * 92 * s, r = (20 + t * 46) * s;
  for (const [c, m, w] of [["rgba(120,190,200,.9)", 1, 1.15], ["#f3fbf8", 0.86, 0.8]]) {
    g.fillStyle = c, g.beginPath();
    for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU + seed, k = 0.7 + 0.45 * abs(sin(i * 2.7 + seed)), px = x + cos(a) * r, py = y + sin(a) * r * 0.45, q = (11 - 7 * t) * s * w, ox = cos(a) * (16 + 30 * t) * s; g.moveTo(px - q, py), g.quadraticCurveTo(px + ox * 0.2, py - h * k * m * 0.6, px + ox, py - h * k * m), g.quadraticCurveTo(px + ox * 0.5 + q, py - h * k * m * 0.4, px + q, py); }
    g.fill();
  }
  g.fillStyle = "rgba(243,251,248,.85)", g.beginPath(), g.ellipse(x, y, r + 8 * s, (r + 8 * s) * 0.42 * (1 - t * 0.5), 0, 0, TAU), g.fill();
}
function marker(g) {
  if (!pole.up && pole.fall > 1) return;
  const x = SX(0), y = SY(0) + (pole.fall ? pole.fall * pole.fall * 160 : 0), a = pole.a + (pole.fall ? pole.fall * 1.2 : 0), sx = sin(a), cy = -cos(a), n = 7, l = 74;
  g.lineCap = "round", line(g, "#3b2230", 15, x, y, x + sx * l, y + cy * l), (g.lineCap = "butt");
  for (let i = 0; i < n; i++) line(g, i & 1 ? "#fff3dd" : "#c43d2c", 11, x + sx * l * (i / n), y + cy * l * (i / n), x + sx * l * ((i + 1) / n), y + cy * l * ((i + 1) / n));
  line(g, "rgba(255,240,210,.55)", 3, x + 3.2, y, x + 3.2 + sx * l, y + cy * l);
  const bx = x + sx * (l + 11), by = y + cy * (l + 11);
  dot(g, "#26303f", bx, by, 14), dot(g, "#5e8fa0", bx + 0.8, by - 0.8, 12), dot(g, "#ffe0b0", bx + 4.5, by - 4.5, 5), dot(g, "#cfeef0", bx - 4, by + 5, 4, 2.4);
  dot(g, "#eef4f4", x, y + 2, 20, 8), dot(g, "#ffffff", x + 3, y, 15, 5);
}
/** What came to see. */
function whaleBack(g, x, y, up) {
  const o = (1 - outBack(up)) * 190 + sin(time * 2) * 3;
  g.save(), g.beginPath(), g.rect(x - 480, y - 480, 1000, 492), g.clip();
  g.save(), g.translate(x + 58, y + o);
  // The tail, further back.
  const w = sin(time * 3) * 7;
  g.fillStyle = "#223a56", g.beginPath(), g.moveTo(226, 30), g.bezierCurveTo(246, -40, 262, -64, 274, -92 + w), g.bezierCurveTo(240, -100 + w, 214, -118 + w, 204, -146 + w), g.bezierCurveTo(244, -150 + w, 274, -138 + w, 290, -118 + w), g.bezierCurveTo(308, -142 + w, 340, -156 + w, 380, -148 + w), g.bezierCurveTo(364, -116 + w, 336, -98 + w, 304, -90 + w), g.bezierCurveTo(296, -56, 290, -20, 292, 30), g.fill();
  g.strokeStyle = RIM, (g.lineWidth = 3.5), (g.lineCap = "round"), g.beginPath(), g.moveTo(292, -120 + w), g.bezierCurveTo(310, -143 + w, 340, -156 + w, 378, -148 + w), g.stroke();
  // The back.
  const back = () => { g.beginPath(), g.moveTo(-268, 40), g.bezierCurveTo(-292, -30, -262, -112, -160, -130), g.bezierCurveTo(-40, -148, 90, -120, 170, -62), g.bezierCurveTo(214, -32, 236, 0, 244, 40), g.closePath(); };
  g.save(), g.translate(3, -4), back(), (g.fillStyle = "#ffd9ad"), g.fill(), g.restore(), back(), (g.fillStyle = "#223a56"), g.fill(), g.save(), g.clip();
  g.fillStyle = "#2f5276", g.beginPath(), g.ellipse(-16, -78, 262, 86, 0.12, 0, TAU), g.fill();
  g.fillStyle = "#3f6a90", g.beginPath(), g.ellipse(24, -112, 236, 58, 0.17, 0, TAU), g.fill();
  g.fillStyle = "#5d8bab", g.beginPath(), g.ellipse(46, -142, 196, 40, 0.24, 0, TAU), g.fill();
  g.strokeStyle = "rgba(20,42,66,.35)", (g.lineWidth = 2.5), g.beginPath();
  for (let i = 0; i < 7; i++) g.moveTo(-20 + i * 34, 34), g.quadraticCurveTo(-6 + i * 32, 2, 22 + i * 29, -16 + i * 3);
  g.stroke();
  g.fillStyle = "#c5d2d2", g.beginPath(), g.moveTo(-300, -16), g.bezierCurveTo(-236, -26, -176, -14, -128, 60), g.lineTo(-300, 60), g.fill();
  g.fillStyle = "#f1f0e6", g.beginPath(), g.moveTo(-300, -20), g.bezierCurveTo(-240, -28, -186, -18, -146, 60), g.lineTo(-300, 60), g.fill();
  g.strokeStyle = "#9fb6c0", (g.lineWidth = 3), g.beginPath();
  for (let i = 0; i < 7; i++) g.moveTo(-272 + i * 19, -19 + i * 2.6), g.quadraticCurveTo(-256 + i * 19, 8, -252 + i * 18, 44);
  g.stroke();
  for (const [a, b, r] of [[60, -96, 8], [84, -84, 5], [70, -78, 3], [-90, -116, 5], [-108, -106, 3], [138, -56, 6], [150, -68, 3], [-20, -40, 4], [-4, -32, 6], [10, -42, 3]]) dot(g, "#d8e0da", a, b, r, r * 0.72), dot(g, "#8fa9b2", a, b + 0.6, r * 0.5, r * 0.36);
  g.fillStyle = "#1c3049", g.beginPath(), g.moveTo(-96, 0), g.bezierCurveTo(-60, -22, -26, -6, 6, 46), g.lineTo(-70, 60), g.closePath(), g.fill();
  g.strokeStyle = "#6f9ab8", (g.lineWidth = 3), g.beginPath(), g.moveTo(-94, 0), g.bezierCurveTo(-60, -20, -28, -6, 2, 40), g.stroke();
  g.restore();
  g.strokeStyle = "#14253a", (g.lineWidth = 5), g.beginPath(), g.moveTo(-278, -22), g.bezierCurveTo(-240, -32, -196, -26, -170, -46), g.stroke(), dot(g, "#5d8bab", -149, -57, 17, 16);
  dot(g, "#14253a", -150, -58, 10, 11), dot(g, "#fff", -147, -62, 3.4), line(g, "#14253a", 5, -166, -74, -140, -76);
  dot(g, "#14253a", -58, -138, 26, 6);
  g.restore(), g.restore();
  // Foam where it comes through.
  g.fillStyle = "rgba(236,249,246,.95)", g.beginPath();
  for (let i = 0; i < 26; i++) { const u = -230 + i * 21.5, r = (13 + 6 * sin(i * 2.1 + time * 5)) * min(1, up * 2); g.moveTo(x + u + r + 20, y + 12), g.ellipse(x + u + 20, y + 12 + 5 * sin(i * 1.3), r * 1.25, r * 0.6, 0, 0, TAU); }
  g.fill();
}
function spout(g, x, base, tip) {
  if (tip > base - 6) return;
  const wob = (k) => sin(time * 17 + k) * 3;
  for (const [c, w] of [["#8cc6cf", 1], ["#d5efee", 0.7], ["#ffffff", 0.32]]) g.fillStyle = c, g.beginPath(), g.moveTo(x - 17 * w, base), g.bezierCurveTo(x - 13 * w + wob(1), base - 30, x - 15 * w + wob(2), tip + 40, x - 34 * w, tip + 6), g.lineTo(x + 34 * w, tip + 6), g.bezierCurveTo(x + 15 * w + wob(3), tip + 40, x + 13 * w + wob(4), base - 30, x + 17 * w, base), g.fill();
  for (const s of [-1, 1]) for (const [c, w] of [["#a9d8dc", 13], ["#f2fbf9", 7]]) g.strokeStyle = c, (g.lineWidth = w), (g.lineCap = "round"), g.beginPath(), g.moveTo(x + s * 18, tip + 10), g.quadraticCurveTo(x + s * (58 + wob(s)), tip - 8, x + s * (70 + wob(s + 2)), tip + 52 + wob(s + 5) * 2), g.stroke();
  for (let i = 0; i < 9; i++) dot(g, i % 2 ? "#ffffff" : "#d9f0ef", x + (i - 4) * 11, tip + 8 + sin(time * 21 + i * 2) * 4, 11, 9);
}
function floating(g, h) {
  const x = SX(h.x), y = SY(h.y, SEA) + sin(time * 2 + h.a * 9) * 2.5, a = h.a + sin(time * 1.3 + h.a * 7) * 0.12;
  g.save(), g.beginPath(), g.rect(x - 60, y - 70, 120, 70), g.clip(), hat(g, h.w, x, y + 2, [sin(a), -cos(a)], { x: sin(a) * 12, y: 6 }), g.restore();
  g.fillStyle = "rgba(196,236,236,.8)", g.beginPath(), g.ellipse(x, y, 27, 5.5, 0, 0, TAU), g.fill();
}
const moodOf = (e) => e === winner && phase === "win" ? "happy" : e.state === "fall" || e.off > 0.02 ? "panic" : e.stun > 0 ? "dizzy" : e.dash > 0 || e.call > 0 ? "fierce" : "calm";
function drawOne(g, e, s = 1.02) {
  const x = SX(e.x), y = SY(e.y, e.z), m = moodOf(e);
  if (e.state === "sea") swimming(g, e, x, y, s, e.t < 1.3 ? "panic" : "sad");
  else if (e.state === "leap") { if (e.wait > 0) return; e.face = atan2(e.ty - e.fy, e.tx - e.fx); sliding(g, e, x, y, s, "happy"); }
  else if (e.dash > 0) sliding(g, e, x, y, s, m);
  else if (e.state === "fall") { g.save(), g.translate(x, y - 40), g.rotate(e.spin * e.t * 4.2), standing(g, e, 0, 40, s, "panic"), g.restore(); }
  else { const sl = max(0, e.off / 0.34); g.save(), g.translate(x, y), sl > 0 && g.rotate(sin(time * 30) * 0.13 * (0.4 + sl)), e === winner && phase === "win" && g.translate(0, -abs(sin(time * 9)) * 12), standing(g, e, 0, 0, s, m), g.restore(); }
}
function shades(g) {
  // Long blue shadows, only where there is ice to fall on.
  g.fillStyle = "rgba(58,98,150,.36)";
  const cast = (x, y, z, r, l) => { const k = clamp(1 - z / 420, 0.3, 1), ox = -z * 0.75, oy = z * 0.32, x1 = x + ox, y1 = y + oy, x2 = x1 - l, y2 = y1 + l * 0.42; g.beginPath(), g.moveTo(x1 - r * 0.35, y1 - r * 0.62 * k), g.quadraticCurveTo(x1 + r * 1.2, y1 - r * 0.3, x1 + r * 0.5, y1 + r * 0.56), g.lineTo(x2 + r * 0.5, y2 + r * 0.62), g.quadraticCurveTo(x2 - r * 0.85, y2 + r * 0.55, x2 - r * 0.45, y2 - r * 0.42), g.closePath(), g.fill(); };
  for (const e of ents) if (e.state === "ice" || (e.state === "leap" && !(e.wait > 0))) { const low = e.dash > 0; cast(SX(e.x), SY(e.y), e.state === "leap" ? e.z : 0, low ? 27 : 26, low ? 40 : 104); }
  if (pole.up) cast(SX(0), SY(0), 0, 7, 92), g.beginPath(), g.ellipse(SX(0) - 96, SY(0) + 41, 14, 10, 0, 0, TAU), g.fill();
}
function sea_(g) {
  g.drawImage(sea, 0, 0);
  const a = -((time * 13) % W), b = (time * 9) % W, v = sin(time * 0.5) * 5;
  g.drawImage(waves[0], a, v), g.drawImage(waves[0], a + W, v), g.drawImage(waves[1], b, -v), g.drawImage(waves[1], b - W, -v);
  for (const [x, y, p, s, l] of glints) { const k = sin(time * s + p); if (k > 0.25) (g.fillStyle = `rgba(255,236,196,${(k * 0.95).toFixed(2)})`), g.fillRect(x - l * k, y, l * 2 * k, 2), g.fillRect(x - l * 0.4 * k, y - 1, l * 0.8 * k, 4); }
}
let drawn = 0;
function draw() {
  const close = phase === "win", g = close ? sceneG : C;
  // Far off, behind the whale, half as many pictures will do.
  if (!(close && !floe.left && ++drawn & 1)) world(g, close);
  if (close) finale();
  C.drawImage(glow, 0, 0), (C.globalCompositeOperation = "lighter"), C.drawImage(sun, W - 760, 0), (C.globalCompositeOperation = "source-over");
  C.fillStyle = "rgba(255,252,244,.9)";
  for (const f of flakes) if (f.d < 3) C.fillRect(f.x, f.y, f.d, f.d);
  for (const f of flakes) if (f.d >= 3) dot(C, "rgba(255,250,240,.55)", f.x, f.y, f.d);
  if (wipe) swash();
}
function world(g, close) {
  sea_(g);
  g.save(), g.translate(Math.round(rnd(-shake, shake) * 0.7), Math.round(rnd(-shake, shake) * 0.5));
  if (floe.left) {
    g.drawImage(floe.under, 0, Math.round(sin(time * 1.1) * 1.5));
    // Lapping.
    const s = floe.shore;
    for (const [c, w, o] of [["rgba(205,242,238,.34)", 7 + 3 * sin(time * 1.7), 5], ["rgba(240,253,250,.85)", 2.6, 0.5]]) { g.strokeStyle = c, (g.lineWidth = w), (g.lineCap = "round"), g.beginPath(); for (let i = 0; i < s.length; i += 4) g.moveTo(s[i], s[i + 1] + o), g.lineTo(s[i + 2], s[i + 3] + o); g.stroke(); }
  }
  for (const r of rings) if (r.t > 0) { const t = r.t / 1.1; g.strokeStyle = `rgba(232,250,248,${(0.75 * (1 - t)).toFixed(2)})`, (g.lineWidth = 4 * (1 - t) + 1), g.beginPath(), g.ellipse(SX(r.x), SY(r.y, SEA), r.r * (0.25 + 0.75 * sqrt(t)), r.r * 0.55 * (0.25 + 0.75 * sqrt(t)), 0, 0, TAU), g.stroke(); }
  const low = (e) => e.state === "sea" || e.state === "fall", north = (o) => o.y < 0 && !(o.state === "fall" && floe.inside(o.x, o.y));
  const wet = ents.filter((e) => low(e) && e !== winner).sort((a, b) => a.y - b.y);
  loose.sort((a, b) => a.c.y + a.y - b.c.y - b.y);
  const view = close && sight();
  if (close && !floe.left) for (const l of loose) piece(g, l, view); else for (const l of loose) if (l.c.y < 0) piece(g, l);
  for (const e of wet) if (north(e)) drawOne(g, e, 0.94);
  for (const h of hats) if (h.y < 0) floating(g, h);
  for (const b of bits) if (b.k === 3 && b.y < 0) bit(g, b);
  if (floe.left) {
    const b = floe.box, B = [...b, ...b];
    topG.clearRect(...b), topG.drawImage(floe.top, ...B), topG.save(), (topG.globalCompositeOperation = "source-atop"), shades(topG), topG.restore();
    g.drawImage(top_, ...B);
    for (const c of floe.cells) if (c.warn > 0) cracks(g, c);
  }
  const dry = ents.filter((e) => !low(e) && !(e === winner && e.ride));
  for (const e of dry.sort((a, b) => a.y - b.y)) { if (pole.up && e.y >= 0 && !g.poled) marker(g), (g.poled = true); drawOne(g, e); }
  if (!g.poled) marker(g);
  g.poled = false;
  if (!(close && !floe.left)) for (const l of loose) if (l.c.y >= 0) piece(g, l);
  for (const h of hats) if (h.y >= 0) floating(g, h);
  for (const e of wet) if (!north(e)) drawOne(g, e, 0.94);
  for (const b of balls) dot(g, "#a9c6dd", SX(b.x) - 1, SY(b.y, b.z) + 1.5, 9), dot(g, "#fffaf0", SX(b.x) + 0.8, SY(b.y, b.z) - 0.6, 8);
  for (const b of bits) if (!(b.k === 3 && b.y < 0) && !(close && (b.k === 5 || b.k === 2))) bit(g, b);
  if (!close) tags(g);
  g.restore();
}
const tagAt = (e) => { const st = e.state, h = st === "sea" ? 84 : (e.dash > 0 || st === "leap" ? 104 : 128) + (e.lives > 1 ? 24 : 0); return [clamp(SX(e.x) - e.tag.width / 2, 24, W - 24 - e.tag.width), max(20, SY(e.y, e.z) - h)]; };
const tag = (g, e) => { const [x, y] = tagAt(e); g.drawImage(e.tag, Math.round(x), Math.round(y)); };
function tags(g) {
  const l = ents.filter((e) => e.tag && !(e.wait > 0)).sort((a, b) => b.y - a.y), done = [];
  for (const e of l) {
    const [x, y] = tagAt(e), w = e.tag.width;
    let up = 0;
    for (let i = 0, k = 0; i < done.length && k < 40; i++, k++) { const [a, b, c] = done[i]; if (x < a + c - 6 && a < x + w - 6 && abs(y - up - b) < 27) (up = y - b + 27.5), (i = -1); if (up > 90) break; }
    e.tagUp = lerp(e.tagUp || 0, up, 0.35), done.push([x, y - up, w]);
    g.drawImage(e.tag, Math.round(x), Math.round(max(16, y - e.tagUp)));
  }
}
function cracks(g, c) {
  const t = 1 - c.warn / c.long, n = c.edge.length, jit = t > 0.45 ? sin(time * 60) * 1.6 * t : 0;
  // The piece itself goes dull and starts to shiver, its edges open.
  g.globalAlpha = 0.1 + 0.34 * t * (0.75 + 0.25 * sin(time * (8 + 26 * t))), (g.fillStyle = "#2e7f9c"), g.beginPath(), pathOf(g, c.edge, jit, 0), g.fill(), (g.globalAlpha = 1);
  const upto = min(1, t * 1.9) * n * 0.5;
  g.lineCap = "round", g.lineJoin = "round";
  for (const [s, w, d] of [["#fffaf0", 3 + 2 * t, 2.4], ["#175a78", 1.5 + 4.5 * t, 0]]) {
    g.strokeStyle = s, (g.lineWidth = w), g.beginPath();
    for (const dir of [1, -1]) { g.moveTo(SX(c.edge[0].x) + jit, SY(c.edge[0].y) + d); for (let i = 1; i <= upto + 1; i++) { const e = c.edge[(((i * dir) % n) + n) % n]; g.lineTo(SX(e.x) + jit, SY(e.y) + d); } }
    g.stroke();
  }
}
const sight = () => { const z = zoom; return [clamp(SX(winner.x) - W / 2 / z, 0, W - W / z), clamp(SY(winner.y) - 105 - (H * 0.56) / z, -30, H - H / z), W / z, H / z]; };
/** Close up: the sea, then the name, then the whale with the winner on top. */
function finale() {
  const e = winner, px = SX(e.x), z = zoom, [vx, vy] = sight(), k = smooth((wt - 1.05) / 0.35);
  C.drawImage(scene, max(0, vx), max(0, vy), W / z, H / z, 0, 0, W, H);
  if (k > 0) C.globalAlpha = k, C.drawImage(poster, 0, Math.round((1 - outBack(clamp((wt - 1.05) / 0.5, 0, 1))) * 240)), (C.globalAlpha = 1);
  C.save(), C.scale(z, z), C.translate(-vx + Math.round(rnd(-shake, shake) * 0.5), -vy);
  const y = SY(e.y, SEA);
  if (e.ride) whaleBack(C, px, y, whale);
  if (e.ride && whale > 0.35) spout(C, px, y - 132 + (1 - outBack(whale)) * 190, SY(e.y, e.z));
  drawOne(C, e, 1.02);
  for (const b of bits) if (b.k === 5 || b.k === 2) bit(C, b);
  if (!e.ride && e.tag) tag(C, e);
  C.restore();
}
const [poster, posterG] = sheet(W, 372);
/** The name, as large as it fits, cut from cream on a block of their own wool. */
function print(e, side) {
  const g = posterG;
  g.clearRect(0, 0, W, 372), (g.textAlign = "center"), (g.textBaseline = "alphabetic"), (g.font = "200px Anton");
  let t = [...(e.p ? call(e.p) : "Some penguin").toUpperCase()], s = t.join("");
  const size = clamp((200 * 1120) / g.measureText(s).width, 92, 290);
  g.font = size.toFixed(0) + "px Anton";
  while (t.length > 1 && g.measureText(s).width > 1180) t.pop(), (s = t.join("").trim() + "…");
  const y = 74 + size * 0.86, half = g.measureText(s).width / 2, x = W / 2 + side * max(0, half - 128);
  g.fillStyle = "#06202f", g.fillText(s, W / 2 + 13, y + 15), (g.fillStyle = e.wool.dark);
  for (let i = 9; i > 0; i -= 3) g.fillText(s, W / 2 + i, y + i);
  g.fillStyle = e.wool.base, g.fillText(s, W / 2 + 2, y + 2), (g.fillStyle = "#fff6e4"), g.fillText(s, W / 2, y);
  g.font = "34px Anton", (g.letterSpacing = "3px"), (g.fillStyle = "#06202f"), g.fillText("LAST ONE STANDING", x + 3, 66), (g.fillStyle = "#fff3dd"), g.fillText("LAST ONE STANDING", x, 63), (g.letterSpacing = "0px");
}
/** A sea comes over the glass and takes the old ice with it. */
function swash() {
  let foam = [0, 0];
  const t = wipe, y0 = t < 1 ? H + 70 - outIn(t) * (H + 190) : -200, y1 = t < 1 ? H + 400 : H + 60 - outIn(t - 1) * (H + 260);
  const edge = (y, r, o, ph) => { C.lineTo(W + 60, y); for (let x = W + 40; x > -80; x -= r * 1.5) C.quadraticCurveTo(x - r * 0.35, y - r * o * (1 + 0.4 * sin(x * 0.02 + ph)), x - r * 1.5, y + 10 * sin(x * 0.013 + ph)); };
  for (const [c, off, r, ph] of [["#1c6474", 0, 70, 1], ["#7cc7cb", 46, 54, 2], ["#f1fbf8", 84, 62, 3]]) {
    if (c[1] === "f") foam = [y0 + off + 30, y1 - off - 40];
    C.fillStyle = c, C.beginPath(), C.moveTo(-80, y1 + (t < 1 ? 0 : -off)), t < 1 ? C.lineTo(W + 60, y1) : edge2(y1 - off, r, ph), edge(y0 + off, r, 0.9, ph + t * 3), C.closePath(), C.fill();
  }
  C.lineCap = "round";
  for (let i = 0; i < 26; i++) { const y = ((i * 97) % 760) + (t < 1 ? -1 : 1) * 40 * (t % 1), x = (i * 331) % 1280, l = 60 + ((i * 53) % 110); if (y > foam[0] + 20 && y < foam[1] - 20) (C.strokeStyle = i % 3 ? "#cfecec" : "#a5dadb"), (C.lineWidth = 5 + (i % 4) * 2), C.beginPath(), C.moveTo(x - l, y), C.quadraticCurveTo(x - l * 0.4, y - 26, x, y), C.quadraticCurveTo(x + l * 0.4, y + 24, x + l, y - 4), C.stroke(); }
}
const outIn = (t) => smooth(t);
const edge2 = (y, r, ph) => { for (let x = -40; x < W + 80; x += r * 1.5) C.quadraticCurveTo(x + r * 0.35, y + r * 0.8 * (1 + 0.4 * sin(x * 0.02 + ph)), x + r * 1.5, y + 10 * sin(x * 0.013 + ph)); };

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
  dash: bake(0.42, 0.5, (r) => { const f = filter(r, 0.7), g = filter(r, 1.2); let p = 0; return (t) => { const e = min(1, t * 40) * exp(-t * 8); p += TAU * (70 + 130 * exp(-t * 30)) / r; return f.run(ns(), 700 + 2600 * exp(-((t - 0.07) ** 2) * 300)).b * e + g.run(ns(), 5200).b * e * 0.25 + sin(p) * exp(-t * 26) * 0.8; }; }),
  hit: bake(0.34, 0.95, (r) => { const f = filter(r, 0.9), g = filter(r, 0.6); let p = 0; return (t) => { p += TAU * (46 + 130 * exp(-t * 26)) / r; return sin(p) * exp(-t * 11) + f.run(ns(), 1500 * exp(-t * 30) + 240).l * exp(-t * 24) * 1.5 + g.run(ns(), 3200).b * exp(-t * 90) * 0.8; }; }),
  soft: bake(0.2, 0.6, (r) => { const f = filter(r, 1); let p = 0; return (t) => { p += TAU * (80 + 90 * exp(-t * 30)) / r; return sin(p) * exp(-t * 24) + f.run(ns(), 700).l * exp(-t * 36) * 1.4; }; }),
  crack: bake(0.5, 0.9, (r) => { const f = filter(r, 0.35), at = [0, 0.021, 0.034, 0.07, 0.083, 0.13, 0.19, 0.27]; let p = 0; return (t) => { let e = 0; for (let i = 0; i < 8; i++) if (t >= at[i]) e += exp(-(t - at[i]) * 260) * (1 - i * 0.09); p += TAU * (300 + 4200 * exp(-t * 26)) / r; f.run(ns() * e, 2300 + 900 * sin(t * 90)); return f.b * 0.9 + f.h * 0.35 + sin(p) * exp(-t * 15) * 0.22; }; }),
  creak: bake(0.75, 0.4, (r) => { const f = filter(r, 0.16), g = filter(r, 0.2); let p = 0; return (t) => { const v = 26 + 70 * t + 14 * sin(t * 17); p += v / r; let x = 0; if (p >= 1) (p -= 1), (x = 1); const y = x * 6 + ns() * 0.02; return (f.run(y, 520 + 160 * sin(t * 9)).b + g.run(y, 1350).b * 0.5) * sin(PI * min(1, t / 0.75)) ; }; }),
  rumble: bake(1.1, 0.7, (r) => { const f = filter(r, 1.1); return (t) => f.run(ns(), 90 + 60 * exp(-t * 5)).l * min(1, t * 30) * exp(-t * 3.4); }, 16000),
  splash: bake(1.05, 0.8, (r) => { const f = filter(r, 0.9), b = [0.12, 0.2, 0.31, 0.4, 0.55, 0.7].map((t) => [t, rnd(260, 520), rnd(0.35, 0.8)]); let p = 0; return (t) => { let v = f.run(ns(), 380 + 5200 * exp(-t * 6.5)).l * min(1, t * 120) * exp(-t * 4.2); p += TAU * (120 * exp(-t * 18) + 50) / r; v += sin(p) * exp(-t * 14) * 0.7; for (const [at, h, a] of b) if (t > at && t < at + 0.09) v += sin((t - at) * TAU * h * (1 + (t - at) * 9)) * sin(((t - at) / 0.09) * PI) * a * 0.16; return v; }; }),
  bell: bake(1.1, 0.5, () => (t) => (sin(t * TAU * 618) * exp(-t * 4) + sin(t * TAU * 1702) * exp(-t * 6) * 0.6 + sin(t * TAU * 3180) * exp(-t * 11) * 0.45 + sin(t * TAU * 5010) * exp(-t * 22) * 0.35) * min(1, t * 900)),
  honk: bake(0.34, 0.5, (r) => { const f = filter(r, 0.32), g = filter(r, 0.3); let p = 0; return (t) => { const h = 250 + 210 * sin(min(1, t / 0.3) * PI) + 9 * sin(t * 210); p = (p + h / r) % 1; const x = p < 0.32 ? 1 : -0.45, e = min(1, t * 60) * min(1, max(0, 0.33 - t) * 18); return (f.run(x, 940).b + g.run(x, 1850).b * 0.7) * e; }; }),
  whale: bake(2.5, 0.6, (r) => { let p = 0; return (t) => { const h = 118 + 120 * smooth(t / 0.5) - 90 * smooth((t - 0.7) / 0.5) + 150 * smooth((t - 1.35) / 0.8) + 4 * sin(t * 33) * smooth(t); p += TAU * h / r; return (sin(p) + 0.42 * sin(p * 2 + 0.4) + 0.2 * sin(p * 3) + 0.08 * sin(p * 5)) * smooth(t / 0.2) * smooth((2.45 - t) / 0.9); }; }, 16000),
  wave: bake(1.5, 0.75, (r) => { const f = filter(r, 1); return (t) => f.run(ns(), 260 + 2600 * sin(min(1, t / 1.4) * PI) ** 2).l * sin(min(1, t / 1.5) * PI) ** 1.4; }, 16000),
  sea: bake(6, 0.5, (r) => { const f = filter(r, 1.2), g = filter(r, 0.6); return (t) => { const a = 0.5 + 0.5 * sin((t / 6) * TAU), b = 0.5 + 0.5 * sin((t / 6) * TAU * 2 + 1), x = ns(), j = min(1, min(t, 6 - t) * 6); return (f.run(x, 260 + 240 * a).l * (0.6 + 0.4 * b) + g.run(x, 900 + 500 * b).b * 0.09 * a) * (0.4 + 0.6 * j); }; }, 12000),
  pizz: bake(0.8, 0.8, pluck(57, 0.55, 0.985), 24000),
  bass: bake(1, 0.9, (r) => { const f = pluck(36, 0.25, 0.988)(r); let p = 0; return (t) => { p += TAU * hz(36) / r; return f() * 0.8 + sin(p) * exp(-t * 6) * 0.5; }; }, 16000),
  bars: bake(1.3, 0.7, () => { const w = hz(72) * TAU; return (t) => (sin(t * w) * exp(-t * 5) + sin(t * w * 3.98) * exp(-t * 14) * 0.35 + sin(t * w * 9.1) * exp(-t * 40) * 0.18) * min(1, t * 700); }, 24000),
  shake: bake(0.09, 0.4, (r) => { const f = filter(r, 0.5); return (t) => f.run(ns(), 6800).h * min(1, t * 260) * exp(-t * 62); }),
};
{ const s = AC.createBufferSource(), g = AC.createGain(); (s.buffer = S.sea), (s.loop = true), (g.gain.value = 0.13), s.connect(g), g.connect(master), s.start(); }
let greeted = 0.5;
const sfx = {
  dash: (x) => play(S.dash, 0.34, rnd(0.92, 1.12), x),
  hit: (x) => (play(S.hit, 0.62, rnd(0.92, 1.08), x), play(S.honk, 0.2, rnd(1.05, 1.5), x)),
  bump: (x, v) => play(S.soft, min(0.4, v / 700), rnd(0.95, 1.2), x),
  crack: (x) => play(S.crack, 0.46, rnd(0.8, 1.15), x),
  creak: (x) => play(S.creak, 0.32, rnd(0.8, 1.25), x),
  rumble: (x) => play(S.rumble, 0.5, rnd(0.9, 1.1), x),
  splash: (x, v) => play(S.splash, 0.5 * v, rnd(0.88, 1.12) + (1 - v) * 0.4, x),
  bell: (v) => play(S.bell, min(0.42, v / 900), rnd(0.98, 1.02), 0),
  yelp: (x) => play(S.honk, 0.34, rnd(1.15, 1.45), x),
  land: (x) => play(S.soft, 0.45, rnd(0.7, 0.85), x),
  toss: (x) => play(S.dash, 0.16, 1.9, x),
  snow: (x) => (play(S.soft, 0.4, 1.5, x), play(S.shake, 0.3, 0.6, x)),
  hello: (x) => AC.currentTime < greeted ? 0 : ((greeted = AC.currentTime + 0.4), [76, 81, 88].forEach((n, i) => note(S.bars, AC.currentTime + i * 0.07, 0.24, 2 ** ((n - 72) / 12), clamp(x / 760, -0.6, 0.6)))),
  last: () => (play(S.hit, 0.6, 0.6), play(S.wave, 0.32, 1.7)),
  whale: () => { play(S.splash, 0.5, 0.55), play(S.rumble, 0.4, 0.7), play(S.whale, 0.32, 1); const t = AC.currentTime + 0.42; [[0, 48], [0, 64], [0.14, 67], [0.28, 72], [0.42, 76], [0.42, 55], [0.7, 79], [0.84, 76], [0.98, 79], [1.12, 84], [1.12, 48], [1.12, 60], [1.12, 76]].forEach(([d, n]) => n < 58 ? note(S.bass, t + d, 0.4, 2 ** ((n - 36) / 12)) : (note(S.bars, t + d, 0.3, 2 ** ((n - 72) / 12), (n - 72) / 30), note(S.pizz, t + d, 0.26, 2 ** ((n - 57) / 12), (66 - n) / 30))); },
  wave: () => play(S.wave, 0.5, 0.8),
};
/** Tiptoe music: a bass, plucked strings behind the beat, a few bars of a tune. Quicker as the ice goes. */
const CHORDS = [[45, 60, 64, 69], [45, 60, 64, 69], [41, 57, 60, 65], [40, 56, 59, 64], [45, 60, 64, 69], [38, 57, 62, 65], [40, 56, 62, 64], [45, 60, 64, 69]];
const TUNES = [[76, 0, 0, 75, 76, 0, 72, 0], [81, 0, 79, 0, 76, 0, 0, 0], [77, 0, 0, 76, 77, 0, 74, 0], [80, 0, 76, 0, 71, 0, 0, 0], [0, 0, 76, 77, 76, 0, 72, 69], [74, 0, 77, 0, 81, 0, 77, 0], [80, 0, 0, 78, 80, 0, 83, 0], [81, 0, 0, 0, 0, 0, 0, 0]];
let beat = 0, nextAt = 0.1;
function music() {
  while (nextAt < AC.currentTime + 0.1) {
    const b = beat % 8, bar = floor(beat / 8) % 8, c = CHORDS[bar], t = nextAt, late = clamp((clock - 18) / 30, 0, 1), h = rnd(0.9, 1.1);
    if (phase === "play") {
      if (b === 0 || b === 4) note(S.bass, t, 0.34 * h, 2 ** ((c[0] + (b ? (c[0] > 43 ? -5 : 7) : 0) - 36) / 12), -0.1);
      if (b === 2 || b === 6 || (late > 0.5 && b === 7)) for (let i = 1; i < 4; i++) note(S.pizz, t + i * 0.006, 0.12 * h, 2 ** ((c[i] - 57) / 12), -0.35);
      const n = TUNES[bar][b], round = floor(beat / 64);
      if (n && (round % 2 === 0 || bar > 3)) note(round % 4 < 2 ? S.pizz : S.bars, t, (round % 4 < 2 ? 0.17 : 0.11) * h, 2 ** ((n - (round % 4 < 2 ? 57 : 72)) / 12), 0.35);
      if (late > 0) note(S.shake, t, (b % 2 ? 0.05 : 0.09) * late * h, 1, 0.2);
      if (floe.left < 9 && b % 2 === 1) note(S.pizz, t, 0.09, 2 ** ((c[3] + 12 - 57) / 12), 0.1);
    }
    beat++, (nextAt += (30 / lerp(100, 138, clamp(clock / 58, 0, 1))) * (b & 1 ? 0.9 : 1.1));
  }
}

// ---------------------------------------------------------------- go
{ const g = newFloe(); let r; do r = g.next(); while (!r.done); floe = r.value; }
newRound(true);
let was = 0, odd = false;
const frame = (t) => { requestAnimationFrame(frame); update(clamp((t - was) / 1000, 0, 0.05)), (was = t), music(); if ((odd = !odd)) draw(); };
requestAnimationFrame(frame);
