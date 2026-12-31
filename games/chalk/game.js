/* @name Chalk
   @hint Draw it together before the rain
   @players 8
   @controls mouse
   A pavement on a summer evening, and everybody has a chalk. Somebody has written what to draw. When the time is up it is photographed
   with everybody's name under it, and then it rains. MIT, by Hotseat. */
"use strict";
const W = 1280, H = 720, TAU = Math.PI * 2, { sin, cos, min, max, abs, hypot, floor, PI, exp } = Math;
const X = hotseat.canvas.getContext("2d");
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), lerp = (a, b, t) => a + (b - a) * t, smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));
let seed = 20261;
const R = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0), seed / 2 ** 32), rnd = (a, b) => a + R() * (b - a);
const sheet = (w, h) => { const c = document.createElement("canvas"); (c.width = w), (c.height = h); return [c, c.getContext("2d")]; };
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return "#" + x.map((v, i) => Math.round(lerp(v, y[i], t)).toString(16).padStart(2, "0")).join(""); };
const dot = (g, c, x, y, rx, ry = rx, a = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, max(0.1, rx), max(0.1, ry), a, 0, TAU); g.fill(); };
const box = (g, c, x, y, w, h, r) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };

// ---------------------------------------------------------------- the grain of the ground. Chalk only stays where the ground is high
const G = 256;
/** How high the ground is, 0 to 1, stone by stone. It goes round at its edges. */
const high = (() => {
  const a = new Float32Array(G * G), fine = new Float32Array(G * G), big = new Float32Array(32 * 32);
  for (let i = 0; i < fine.length; i++) fine[i] = R();
  for (let i = 0; i < big.length; i++) big[i] = R();
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    const n = (fine[y * G + x] * 2 + fine[y * G + ((x + 1) & 255)] + fine[((y + 1) & 255) * G + x] + fine[(y & 254) * G + (x & 254)] * 1.6) / 5.6;
    const bx = x / 8, by = y / 8, ix = bx & 31, iy = by & 31, fx = bx - floor(bx), fy = by - floor(by), at = (u, v) => big[(v & 31) * 32 + (u & 31)];
    a[y * G + x] = n * 0.8 + 0.2 * lerp(lerp(at(ix, iy), at(ix + 1, iy), fx), lerp(at(ix, iy + 1), at(ix + 1, iy + 1), fx), fy);
  }
  return a;
})();
const mask = (from, to, most, shift = 0) => {
  const [c, g] = sheet(G, G), d = g.createImageData(G, G);
  for (let i = 0; i < high.length; i++) { const v = shift ? high[(i * 1 + shift) % high.length] : high[i]; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = 255; d.data[i * 4 + 3] = 255 * most * smooth((v - from) / (to - from)); }
  g.putImageData(d, 0, 0);
  return c;
};
const BODY = [mask(0.3, 0.5, 0.96), mask(0.3, 0.5, 0.96, 9_127)], DUST = [mask(0.5, 0.72, 0.6, 3_301), mask(0.5, 0.72, 0.6, 21_111)], WIPE = mask(0.1, 0.42, 0.94, 777);
const tinted = new Map();
/** Chalk of a colour, as something to draw with. */
function ink(c) {
  let all = tinted.get(c);
  if (!all) {
    const tint = (m) => { const [t, g] = sheet(G, G); g.drawImage(m, 0, 0); g.globalCompositeOperation = "source-in"; g.fillStyle = c; g.fillRect(0, 0, G, G); return X.createPattern(t, "repeat"); };
    tinted.set(c, (all = { body: BODY.map(tint), dust: DUST.map(tint) }));
  }
  return all;
}
const wipe = X.createPattern(WIPE, "repeat");

// ---------------------------------------------------------------- the pavement, all of it standing still
const [ground, gg] = sheet(W, H);
const KERB = 34;
{
  const g = gg;
  let l = g.createLinearGradient(0, 0, W, H);
  l.addColorStop(0, "#5a5f70"), l.addColorStop(0.5, "#444a5b"), l.addColorStop(1, "#343a4c"), (g.fillStyle = l), g.fillRect(0, 0, W, H);
  // Its stones: some dark, some light, each with the light on one side.
  const [t, k] = sheet(G, G), d = k.createImageData(G, G);
  for (let i = 0; i < high.length; i++) { const v = high[i], up = v - high[(i + G + 1) % high.length], b = v > 0.5 ? 255 : 0; d.data[i * 4] = b, d.data[i * 4 + 1] = b, d.data[i * 4 + 2] = b ? 245 : 30, d.data[i * 4 + 3] = clamp(abs(v - 0.5) * 0.5 + max(0, up) * 0.34) * 150; }
  k.putImageData(d, 0, 0), (g.fillStyle = g.createPattern(t, "repeat")), g.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) dot(g, R() < 0.5 ? "rgba(255,240,220,.16)" : "rgba(16,18,34,.28)", rnd(0, W), rnd(KERB, H), rnd(0.8, 2.6), rnd(0.8, 2));
  // Where it was mended once, and a crack that somebody has walked past every day.
  g.save(), (g.globalAlpha = 0.17), (g.fillStyle = "#1c2030"), g.beginPath(), g.moveTo(846, 720), g.lineTo(858, 566), g.lineTo(1090, 552), g.lineTo(1106, 720), g.fill(), g.restore();
  const crack = (x, y, a, n, w) => { g.lineCap = "round"; for (let i = 0; i < n; i++) { const x2 = x + cos(a) * rnd(9, 20), y2 = y + sin(a) * rnd(9, 20); for (const [c, o] of [["rgba(255,236,210,.18)", 1.6], ["rgba(14,16,30,.62)", 0]]) (g.strokeStyle = c), (g.lineWidth = w * (1 - i / n) + 0.5), g.beginPath(), g.moveTo(x + o, y + o), g.lineTo(x2 + o, y2 + o), g.stroke(); if (R() < 0.16 && n > 8) crack(x2, y2, a + rnd(-1.1, 1.1), 6, w * 0.6); (x = x2), (y = y2), (a += rnd(-0.55, 0.55)); } };
  crack(-6, 512, -0.42, 22, 2.6), crack(1286, 230, 2.7, 15, 2.2), crack(858, 566, -2.2, 9, 1.8);
  // A drain, cast in iron.
  const cx = 1176, cy = 610, r = 82;
  dot(g, "rgba(12,14,26,.55)", cx + 3, cy + 5, r + 8), dot(g, "#2a2e3c", cx, cy, r + 5), dot(g, "#5d6374", cx, cy, r), dot(g, "#4a5061", cx + 1, cy + 1.5, r - 3), dot(g, "#333847", cx, cy, r - 11), dot(g, "#474d5e", cx, cy, r - 13);
  g.save(), g.beginPath(), g.ellipse(cx, cy, r - 14, r - 14, 0, 0, TAU), g.clip();
  for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const x = cx + i * 17 + (j & 1 ? 8.5 : 0), y = cy + j * 15; box(g, "#2a2e3b", x - 5.4, y - 3.6, 12, 9, 3), box(g, "#6a7184", x - 6, y - 5, 12, 8.4, 3), box(g, "#545b6d", x - 5, y - 3.6, 11, 7, 3); }
  g.restore();
  // The kerb along the top, and the grass behind it.
  l = g.createLinearGradient(0, 0, 0, KERB), l.addColorStop(0, "#7d8a4e"), l.addColorStop(1, "#55683a"), (g.fillStyle = l), g.fillRect(0, 0, W, 12);
  for (let i = 0; i < 1000; i++) { const x = rnd(-4, W + 4), h = rnd(4, 13), a = rnd(-5, 5); (g.strokeStyle = ["#6f8a3f", "#8ea64f", "#4f6a35", "#a9b85c"][floor(R() * 4)]), (g.lineWidth = rnd(1, 2.2)), g.beginPath(), g.moveTo(x, 13), g.quadraticCurveTo(x, 13 - h / 2, x + a, 13 - h), g.stroke(); }
  for (let x = -40, i = 0; x < W; x += 158, i++) { const c = ["#b9b4b0", "#aca8a8", "#c2bcb4"][i % 3]; box(g, "#6d6a74", x, 11, 156, 24, 3), box(g, c, x + 1, 11, 154, 20, 3), (g.fillStyle = "rgba(255,248,232,.5)"), g.fillRect(x + 4, 12, 148, 2.4), (g.fillStyle = "rgba(40,36,60,.28)"), g.fillRect(x + 1, 27, 154, 5); for (let j = 0; j < 34; j++) dot(g, R() < 0.5 ? "rgba(60,54,80,.22)" : "rgba(255,255,255,.3)", x + rnd(4, 150), rnd(14, 28), rnd(0.6, 1.7)); }
  l = g.createLinearGradient(0, KERB, 0, KERB + 26), l.addColorStop(0, "rgba(14,14,34,.5)"), l.addColorStop(1, "rgba(14,14,34,0)"), (g.fillStyle = l), g.fillRect(0, KERB, W, 26);
  // The sun is low, and there is a tree that nobody sees but for its shadow.
  g.save(), g.globalCompositeOperation = "overlay";
  l = g.createLinearGradient(0, 0, W * 0.8, H), l.addColorStop(0, "rgba(255,196,120,.62)"), l.addColorStop(0.55, "rgba(255,170,130,.16)"), l.addColorStop(1, "rgba(60,60,150,.24)"), (g.fillStyle = l), g.fillRect(0, 0, W, H), g.restore();
  const far = 4000, shade = (blur, a, f) => { g.save(), (g.shadowColor = `rgba(22,20,52,${a})`), (g.shadowBlur = blur), (g.shadowOffsetX = far), g.translate(-far, 0), (g.fillStyle = "#000"), (g.strokeStyle = "#000"), f(), g.restore(); };
  g.save(), g.beginPath(), g.rect(0, 0, W, H), g.clip();
  shade(9, 0.36, () => {
    g.beginPath();
    const twig = (x, y, a, len, n) => { for (let i = 0; i < n; i++) { const t = i / n, px = x + cos(a) * len * t, py = y + sin(a) * len * t; for (const s of [-1, 1]) { const b = a + s * rnd(0.5, 1.2), q = rnd(16, 34), lx = px + cos(b) * q, ly = py + sin(b) * q; g.moveTo(lx + q * 0.6, ly), g.ellipse(lx, ly, q * 0.62, q * 0.3, b, 0, TAU); } } };
    for (const [x, y, a, len, n] of [[1290, 120, 2.75, 330, 15], [1290, 300, 2.95, 250, 12], [1180, 20, 2.4, 260, 12], [1300, 440, 3.3, 170, 9], [-20, 640, -0.35, 210, 10], [-10, 700, -0.12, 260, 11]]) twig(x, y, a, len, n);
    g.fill();
  });
  g.restore();
  l = g.createRadialGradient(560, 330, 320, 640, 360, 820), l.addColorStop(0, "rgba(16,14,40,0)"), l.addColorStop(1, "rgba(16,14,40,.42)"), (g.fillStyle = l), g.fillRect(0, 0, W, H);
  // Leaves that came down.
  for (const [x, y, a, c, s] of [[74, 118, 0.4, "#d9843b", 1], [1214, 474, 2.2, "#c8553a", 0.9], [1042, 684, -0.6, "#e0a743", 1.05], [214, 676, 1.1, "#b9622f", 0.95], [42, 420, -1.2, "#d9a13f", 0.8]]) {
    g.save(), g.translate(x, y), g.rotate(a), g.scale(s, s);
    const leaf = (o) => { g.beginPath(), g.moveTo(-17 + o, o), g.quadraticCurveTo(-6 + o, -13 + o, 17 + o, o), g.quadraticCurveTo(-4 + o, 12 + o, -17 + o, o); };
    leaf(4), (g.fillStyle = "rgba(14,12,34,.45)"), g.fill(), leaf(0), (g.fillStyle = c), g.fill(), (g.strokeStyle = "rgba(80,30,20,.55)"), (g.lineWidth = 1.4), g.beginPath(), g.moveTo(-23, 1), g.lineTo(14, 0); for (const k of [-8, 0, 7]) g.moveTo(k, 0), g.lineTo(k + 5, -5), g.moveTo(k, 0), g.lineTo(k + 5, 5);
    g.stroke(), g.restore();
  }
}

// ---------------------------------------------------------------- the box of chalks, and the sponge
const CHALKS = ["#f8f4ea", "#ffd94f", "#ff9d45", "#ff6455", "#ff92c8", "#b795ff", "#5fbcff", "#76df80"];
const BOX = { x: 402, y: 632, w: 376, h: 72 }, STEP = 43, SPONGE = { x: 802, y: 636, w: 92, h: 60 };
{
  const g = gg, far = 4000;
  const soft = (blur, a, o, f) => { g.save(), (g.shadowColor = `rgba(10,8,30,${a})`), (g.shadowBlur = blur), (g.shadowOffsetX = far + o), (g.shadowOffsetY = o), g.translate(-far, 0), (g.fillStyle = "#000"), f(), g.restore(); };
  soft(10, 0.7, 7, () => { g.beginPath(), g.roundRect(BOX.x, BOX.y, BOX.w, BOX.h, 6), g.roundRect(SPONGE.x, SPONGE.y, SPONGE.w, SPONGE.h, 12), g.fill(); });
  box(g, "#a5702f", BOX.x, BOX.y, BOX.w, BOX.h, 6), box(g, "#f4bd4e", BOX.x, BOX.y, BOX.w, BOX.h - 3, 6), box(g, "#ffd272", BOX.x + 2, BOX.y + 1.5, BOX.w - 4, 3, 2), box(g, "#6b431f", BOX.x + 9, BOX.y + 8, BOX.w - 18, BOX.h - 19, 4), box(g, "#3e2718", BOX.x + 9, BOX.y + 8, BOX.w - 18, 8, 3);
  CHALKS.forEach((c, i) => {
    const x = BOX.x + 17 + i * STEP, y = BOX.y + 11, w = 37, h = 49;
    box(g, "rgba(20,8,10,.5)", x + 3, y + 3, w, h, 8), box(g, mix(c, "#3c2a66", 0.34), x, y, w, h, 8), box(g, c, x, y, w - 6, h, 8), box(g, mix(c, "#ffffff", 0.62), x + 5, y + 5, 7, h - 10, 3.5);
    (g.fillStyle = "rgba(255,255,255,.25)"), g.fillRect(x + 16, y + 9, 2, h - 20);
  });
  const s = SPONGE;
  box(g, "#c08a2c", s.x, s.y, s.w, s.h, 12), box(g, "#ffdf7a", s.x, s.y, s.w, s.h - 8, 12), box(g, "#fff0ac", s.x + 6, s.y + 3, s.w - 12, 5, 3);
  for (let i = 0; i < 46; i++) { const x = s.x + rnd(9, s.w - 9), y = s.y + rnd(9, s.h - 17), r = rnd(1.2, 4); dot(g, "#d9a640", x, y, r, r * 0.8), dot(g, "#b98327", x + 0.5, y - 0.6, r * 0.66, r * 0.5); }
}
/** Where a stick is held, already turned: the tip is at the lower left. */
const sticks = new Map();
function stick(c, side) {
  const key = c + side;
  if (sticks.has(key)) return sticks.get(key);
  const [s, g] = sheet(96, 96);
  g.translate(10, 84), g.rotate(-0.86);
  if (side) (g.globalAlpha = 0.34), box(g, "#0b0a20", 0, -8, 74, 16, 6);
  else box(g, mix(c, "#2c1f56", 0.42), 0, -9, 74, 18, 6), box(g, c, 0, -9, 74, 13, 6), box(g, mix(c, "#ffffff", 0.7), 7, -6, 60, 4, 2), box(g, mix(c, "#ffffff", 0.35), 0, -7, 7, 12, 4), box(g, mix(c, "#2c1f56", 0.2), 66, -8, 8, 15, 5);
  sticks.set(key, s);
  return s;
}
const [spongeUp] = (() => { const [c, g] = sheet(96, 66); g.drawImage(ground, SPONGE.x - 2, SPONGE.y - 2, SPONGE.w + 4, SPONGE.h + 4, 0, 0, 96, 64); const [d, k] = sheet(96, 66); k.beginPath(), k.roundRect(2, 2, 92, 60, 12), k.fill(), (k.globalCompositeOperation = "source-in"), k.drawImage(c, 0, 0); return [d]; })();
const damp = (() => { const [c, g] = sheet(72, 56), l = g.createRadialGradient(36, 28, 6, 36, 28, 34); l.addColorStop(0, "rgba(10,12,30,.5)"), l.addColorStop(0.7, "rgba(10,12,30,.36)"), l.addColorStop(1, "rgba(10,12,30,0)"), (g.fillStyle = l), g.fillRect(0, 0, 72, 56); return c; })();

// ---------------------------------------------------------------- what is on the ground
const [chalk, cg] = sheet(W, H), [title, tg] = sheet(W, 110);
cg.lineCap = cg.lineJoin = "round";
const THICK = 13;
/** One line of somebody's, from where they were to where they are now, round where they turn. */
function rub(c, pts, wide, side) {
  const go = () => { cg.beginPath(), cg.moveTo(pts[0][0], pts[0][1]); if (pts.length === 1) cg.lineTo(pts[0][0] + 0.1, pts[0][1]); else if (pts.length === 2) cg.lineTo(pts[1][0], pts[1][1]); else for (let i = 1; i < pts.length; i += 2) cg.quadraticCurveTo(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]); };
  if (!c) { (cg.globalCompositeOperation = "destination-out"), (cg.strokeStyle = wipe), (cg.lineWidth = wide), go(), cg.stroke(), (cg.globalCompositeOperation = "source-over"); return; }
  const k = ink(c);
  go(), (cg.strokeStyle = k.dust[side]), (cg.lineWidth = wide + 6), cg.stroke(), (cg.strokeStyle = k.body[side]), (cg.lineWidth = wide), cg.stroke();
}

// ---------------------------------------------------------------- what to draw
const ASKS = ["a cat fishing from the moon", "a snail in a hurry", "the fanciest sandwich ever", "a dragon's birthday", "a robot on holiday", "a fish with a job", "the worst haircut in town", "a house for a giant", "a bear on a bicycle", "what is under the bed", "a very proud potato", "the last slice of pizza",
  "a penguin on a hot day", "a castle made of cake", "the monster that ate Monday", "a band of vegetables", "a dog driving a bus", "an octopus playing football", "a city on a turtle", "your street in 100 years", "a ghost who is afraid", "the longest dog there is", "a banana in love", "a spaceship for grandma",
  "breakfast for a king", "a shark at the dentist", "a tree full of surprises", "a zebra who lost its stripes", "the best treehouse", "an elephant in a tiny car", "a snowman in summer", "a rocket shaped like a fruit", "a cow that can fly", "a museum of socks", "the queen of the frogs", "a pirate on a bathtub"];
let ask = 0, shown = -1, asked = 0, phase = "draw", clock = 0, wet = 0, inkUp = 0, quiet = 9, photo = null, names = [], started = false;
const ROUND = 100;
const fit = (g, s, w) => { if (g.measureText(s).width <= w) return s; let a = [...s]; while (a.length > 1 && g.measureText(a.join("") + "…").width > w) a.pop(); return a.join("").trimEnd() + "…"; };
/** What the streamer has written on their note, if they have. Then that is drawn, for longer, and again after the rain. */
let own = hotseat.note.trim();
const says = () => own || ASKS[ask], long = () => (own ? 180 : ROUND);
function write() {
  tg.clearRect(0, 0, W, 110), (tg.font = "600 44px Fredoka"), (tg.textBaseline = "alphabetic"), (tg.lineJoin = "round");
  const k = ink("#fdf8ec"), y = ink("#ffd94f"), s = fit(tg, says(), 930), w1 = own ? 0 : tg.measureText("Draw ").width, w = w1 + tg.measureText(s).width, x = 54;
  for (const [t, at, c] of own ? [[s, x, y]] : [["Draw ", x, k], [s, x + w1, y]]) (tg.strokeStyle = c.dust[0]), (tg.lineWidth = 8), tg.strokeText(t, at, 62), (tg.strokeStyle = c.body[0]), (tg.lineWidth = 3), tg.strokeText(t, at, 62), (tg.fillStyle = c.body[0]), tg.fillText(t, at, 62), (tg.fillStyle = c.body[1]), tg.fillText(t, at, 62);
  tg.strokeStyle = k.body[0], (tg.lineWidth = 5), tg.beginPath(), tg.moveTo(x, 80); for (let i = 1; i <= 24; i++) tg.lineTo(x + (w * i) / 24, 80 + sin(i * 0.7) * 2.2); tg.stroke();
  (asked = 0), (title.wide = x + w + 20);
}
function next(first) { (shown = (shown + 1) % DOODLES.length), (ask = first || quiet > 60 ? DOODLES[shown].ask : (ask + 1 + floor(Math.random() * (ASKS.length - 2))) % ASKS.length); write(), (phase = "draw"), (clock = long()), (inkUp = 0), (quiet = max(quiet, first ? 9 : 0)), (names = []), (started = false), (self.n = 0), (self.at = 0), (self.d = null); }

// ---------------------------------------------------------------- hands
const hand = hotseat.players.map((p) => ({ p, c: "", sponge: false, x: 0, y: 0, seen: 0, last: null, mid: null, side: 0, down: 0, speed: 0, idle: 99, over: -1, named: 0 }));
/** Their own colour, as chalk: none is ever as dark as the ground. */
const asChalk = (c) => { let k = /^#[0-9a-f]{6}$/i.test(c) ? c : "#6466ed"; for (let i = 0; i < 6 && (([r, g, b]) => r * 0.3 + g * 0.59 + b * 0.11)(rgb(k)) < 135; i++) k = mix(k, "#ffffff", 0.16); return k; };
hotseat.on("join", (p) => { const h = hand[p.n]; (h.c = ""), (h.sponge = false), (h.last = null), (h.idle = 99), (h.seen = 0), (h.named = 0); sfx.hello(p.n); });
hotseat.on("leave", (p) => { hand[p.n].last = null; });
hotseat.on("note", (s) => { own = s.trim(); if (phase === "draw") inkUp > 200 && started ? write() : (cg.clearRect(0, 0, W, H), next(true)); });
const dust = [], drops = [], damps = [];
const puff = (x, y, c, n, v = 40) => { for (let i = 0; i < n && dust.length < 160; i++) { const a = Math.random() * TAU, s = Math.random() * v; dust.push({ x, y, vx: cos(a) * s, vy: sin(a) * s - 12, r: 1 + Math.random() * 2.2, c, t: 0, most: 0.35 + Math.random() * 0.45 }); } };
/** Which chalk lies under a finger. -1 none, 8 the sponge, 9 the box itself. */
const under = (x, y) => (y > SPONGE.y - 8 && x > SPONGE.x - 6 && x < SPONGE.x + SPONGE.w + 8 ? 8 : y > BOX.y - 8 && x > BOX.x - 4 && x < BOX.x + BOX.w + 4 ? clamp(floor((x - BOX.x - 14) / STEP), 0, 7) : -1);
function draws(h, x, y, on) {
  const at = [clamp(x, 0, W), clamp(y, KERB + 6, H)];
  if (!on) { if (h.last && h.mid) rub(h.sponge ? null : h.c, [h.mid, h.last], h.sponge ? 58 : THICK, h.side); (h.last = h.mid = null), (h.x = x), (h.y = y); return; }
  if (!h.last) {
    const u = under(x, y);
    if (u >= 0) { if (h.over !== u) (h.over = u), (h.sponge = u === 8), u < 8 && (h.c = CHALKS[u]), sfx.pick(u); return void ((h.x = x), (h.y = y)); }
    if (h.over >= 0) { h.over = -2; }
    (h.last = at), (h.mid = at), (h.side = floor(Math.random() * 2)), rub(h.sponge ? null : h.c, [at], h.sponge ? 58 : THICK + 1, h.side), sfx.tap(x, h.sponge), h.sponge || puff(at[0], at[1], h.c, 5, 60);
  } else {
    const far = hypot(at[0] - h.last[0], at[1] - h.last[1]);
    if (far < 1.2) return;
    const m = [(at[0] + h.last[0]) / 2, (at[1] + h.last[1]) / 2];
    rub(h.sponge ? null : h.c, [h.mid, h.last, m], h.sponge ? 58 : THICK, h.side), (h.last = at), (h.mid = m), (h.speed += far), (inkUp += h.sponge ? 0 : far);
    if (h.sponge) { const d = damps.at(-1); if (!d || hypot(d.x - at[0], d.y - at[1]) > 16) damps.push({ x: at[0], y: at[1], t: 0 }), damps.length > 70 && damps.shift(); }
    else if (Math.random() < far / 60) puff(at[0], at[1], h.c, 1, 30);
  }
  (h.x = x), (h.y = y);
}

// ---------------------------------------------------------------- when nobody draws, a few chalks do it by themselves
/*DOODLES*/
const DOODLES = (() => {
  const arc = (x, y, rx, ry = rx, a = 0, b = Math.PI * 2, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const t = a + ((b - a) * i) / n; return [x + Math.cos(t) * rx, y + Math.sin(t) * ry]; });
  /** A path written the way SVG writes it: M, L, Q, C and Z, all in full numbers. */
  const path = (s) => { const out = []; let at = [0, 0], first; for (const [, k, v] of s.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) { const n = v.trim().split(/[ ,]+/).filter(Boolean).map(Number); if (k === "Z") out.push(first); else if (k === "M") out.push((at = first = [n[0], n[1]])); else if (k === "L") for (let i = 0; i < n.length; i += 2) { const to = [n[i], n[i + 1]]; for (let t = 1; t <= 6; t++) out.push([at[0] + ((to[0] - at[0]) * t) / 6, at[1] + ((to[1] - at[1]) * t) / 6]); at = to; } else { const d = k === "Q" ? 4 : 6; for (let i = 0; i < n.length; i += d) { const p = [at]; for (let j = 0; j < d; j += 2) p.push([n[i + j], n[i + j + 1]]); for (let t = 1; t <= 14; t++) { let q = p; while (q.length > 1) q = q.slice(1).map((b, j) => [q[j][0] + ((b[0] - q[j][0]) * t) / 14, q[j][1] + ((b[1] - q[j][1]) * t) / 14]); out.push(q[0]); } at = p.at(-1); } } } return out; };
  /** Coloured in: up and down inside a shape, as a child does it. */
  const fill = (shape, a, gap, inset = 7) => { const c = Math.cos(a), s = Math.sin(a), r = shape.map(([x, y]) => [x * c + y * s, y * c - x * s]), lo = Math.min(...r.map((p) => p[1])), hi = Math.max(...r.map((p) => p[1])), all = []; let line = [], flip = false; for (let y = lo + inset; y < hi - inset / 2; y += gap) { const hits = r.flatMap((p, i) => { const q = r[(i + 1) % r.length]; return p[1] <= y !== q[1] <= y ? [p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0])] : []; }).sort((m, n) => m - n); if (hits.length !== 2 || hits[1] - hits[0] < inset * 2.4) { if (line.length > 1) all.push(line); line = []; continue; } const two = [[hits[0] + inset, y], [hits[1] - inset, y]]; if (flip) two.reverse(); flip = !flip; for (const [i, p] of two.entries()) { const f = line.at(-1); if (f) for (let t = 1; t <= 4; t++) line.push([f[0] + ((p[0] - f[0]) * t) / 4, f[1] + ((p[1] - f[1]) * t) / 4]); else line.push(p); } } if (line.length > 1) all.push(line); return all.map((l) => l.map(([x, y]) => [x * c - y * s, y * c + x * s])); };
  const star = (x, y, r, a = -Math.PI / 2) => Array.from({ length: 6 }, (_, i) => [x + Math.cos(a + (i * 4 * Math.PI) / 5) * r, y + Math.sin(a + (i * 4 * Math.PI) / 5) * r]).flatMap((p, i, l) => (i ? [1, 2, 3, 4].map((t) => [l[i - 1][0] + ((p[0] - l[i - 1][0]) * t) / 4, l[i - 1][1] + ((p[1] - l[i - 1][1]) * t) / 4]) : [p]));
  const [WHITE, YELLOW, ORANGE, RED, PINK, PURPLE, BLUE, GREEN] = [0, 1, 2, 3, 4, 5, 6, 7];
  const moon = [...arc(640, 385, 205, 205, 0.2405, 4.5437, 60), ...arc(712, 318, 172, 172, 3.881, 0.9032, 50)];
  const fish = path("M 246 512 C 276 462 346 462 378 505 L 416 477 L 412 547 L 378 519 C 346 563 276 559 246 512 Z");
  const planet = arc(206, 236, 66), rocket = path("M 1080 176 C 1126 214 1134 284 1120 346 L 1038 346 C 1024 284 1034 214 1080 176 Z");
  const flame = path("M 1048 352 L 1054 412 L 1068 384 L 1080 440 L 1092 384 L 1106 412 L 1110 352");
  const cat = path("M 652 482 C 640 440 652 400 676 382 C 642 366 636 318 652 292 L 648 246 L 680 270 C 696 265 712 265 726 270 L 760 246 L 756 292 C 772 320 764 366 730 382 C 760 402 768 444 754 484");
  return [
    { ask: 0, lines: [
      [1, YELLOW, moon], ...fill(moon, -0.7495, 16, 9).map((l) => [1, YELLOW, l]),
      [0, WHITE, cat], [0, WHITE, path("M 754 470 C 800 480 822 440 800 412 C 790 398 774 410 784 424")], [0, WHITE, path("M 676 484 L 676 452")], [0, WHITE, path("M 724 484 L 724 452")],
      [0, ORANGE, path("M 688 274 L 692 294")], [0, ORANGE, path("M 704 270 L 704 296")], [0, ORANGE, path("M 720 274 L 716 294")], [0, ORANGE, path("M 752 420 L 734 426")], [0, ORANGE, path("M 756 442 L 738 446")],
      [0, WHITE, arc(686, 322, 5, 7, 0, 7, 8)], [0, WHITE, arc(722, 322, 5, 7, 0, 7, 8)], [0, PINK, path("M 698 340 L 710 340 L 704 347 Z")], [0, WHITE, path("M 704 347 Q 696 360 686 354")], [0, WHITE, path("M 704 347 Q 712 360 722 354")], [0, WHITE, path("M 668 340 L 632 334")], [0, WHITE, path("M 668 348 L 634 354")], [0, WHITE, path("M 740 340 L 776 334")], [0, WHITE, path("M 740 348 L 774 354")],
      [5, ORANGE, path("M 664 420 Q 520 270 404 196")], [5, WHITE, path("M 404 196 Q 380 330 330 450")],
      [2, BLUE, fish], ...fill(fish, 1.35, 15).map((l) => [2, BLUE, l]), [2, WHITE, arc(284, 501, 6, 6, 0, 7, 9)], [2, GREEN, path("M 212 470 Q 202 460 212 450")], [2, GREEN, arc(196, 416, 9, 9, 0, 7, 12)], [2, GREEN, arc(222, 380, 6, 6, 0, 7, 10)],
      [3, PURPLE, planet], ...fill(planet, 0.35, 17).map((l) => [3, PURPLE, l]), [3, PINK, path("M 142 262 C 60 300 84 330 206 286 C 330 240 350 190 270 204")],
      [4, RED, rocket], ...fill(path("M 1080 180 C 1106 204 1118 232 1122 258 L 1036 258 C 1042 232 1054 204 1080 180 Z"), 0.1, 14).map((l) => [4, RED, l]), ...fill(path("M 1036 322 L 1124 322 L 1120 346 L 1040 346 Z"), 0, 12, 5).map((l) => [4, RED, l]), [4, WHITE, arc(1080, 296, 18, 18, 0, 6.6, 20)], [4, RED, path("M 1036 300 Q 1000 320 1004 372 L 1040 344")], [4, RED, path("M 1124 300 Q 1160 320 1156 372 L 1120 344")], [4, ORANGE, flame], [4, YELLOW, path("M 1064 356 L 1080 404 L 1096 356")],
      [6, YELLOW, star(900, 190, 34)], [6, PINK, star(1172, 486, 26, -1.3)], [6, GREEN, star(536, 206, 22, -1.8)], [6, WHITE, star(852, 330, 16)], [6, BLUE, star(1206, 170, 26, -1.2)],
      [7, GREEN, path("M 180 612 C 260 560 330 566 392 612")], [7, GREEN, path("M 900 600 C 960 548 1040 548 1086 590")], [7, PINK, path("M 948 566 L 948 528")], [7, PINK, arc(948, 514, 14, 14, 0, 6.6, 16)], [7, YELLOW, path("M 1012 552 L 1014 520")], [7, YELLOW, arc(1014, 506, 13, 13, 0, 6.6, 16)], [7, RED, path("M 890 398 C 876 378 852 388 866 410 L 892 434 L 916 408 C 928 384 902 378 890 398")], [7, BLUE, path("M 78 360 Q 98 344 118 360 Q 138 376 158 360")],
    ] },
    (() => {
      const curl = Array.from({ length: 90 }, (_, i) => { const a = 0.6 + i * 0.2, q = 14 + i * 1.42; return [560 + Math.cos(a) * q, 352 + Math.sin(a) * q * 0.96]; });
      const inner = Array.from({ length: 60 }, (_, i) => { const a = 1.6 + i * 0.2, q = 12 + i * 1.42; return [560 + Math.cos(a) * q, 352 + Math.sin(a) * q * 0.96]; });
      const body = path("M 372 520 C 440 492 640 508 716 480 C 762 460 748 390 770 340 C 786 300 850 300 864 340 C 880 400 870 470 830 504 C 790 540 640 536 372 520 Z");
      const wheel = (x) => [[2, RED, arc(x, 558, 21, 21, 0, 6.6, 24)], [2, WHITE, arc(x, 558, 6, 6, 0, 7, 8)]];
      const car = path("M 1000 520 L 1010 470 L 1046 432 L 1130 432 L 1160 470 L 1204 480 L 1208 520 Z");
      return { ask: 1, lines: [
        [0, ORANGE, curl], [1, PINK, inner], [4, GREEN, body], ...fill(body, 0.05, 15, 8).map((l) => [4, GREEN, l]),
        [4, GREEN, path("M 796 312 L 780 250")], [4, GREEN, path("M 840 312 L 858 250")], [0, WHITE, arc(778, 236, 15, 15, 0, 6.8, 18)], [0, WHITE, arc(862, 236, 15, 15, 0, 6.8, 18)], [0, WHITE, path("M 836 404 Q 856 420 872 398")],
        [1, RED, path("M 742 352 C 750 268 884 264 888 350 Z")], [1, YELLOW, path("M 736 360 L 898 358")], [1, YELLOW, path("M 806 286 L 812 346")],
        ...wheel(440), ...wheel(560), ...wheel(690), ...wheel(800),
        [3, YELLOW, path("M 372 440 L 300 410 L 326 440 L 262 446 L 326 460 L 296 492 L 380 474")], [3, RED, path("M 356 450 L 322 448 L 358 464")],
        [5, WHITE, path("M 250 330 L 366 330")], [5, WHITE, path("M 180 372 L 330 372")], [5, BLUE, path("M 90 446 L 220 446")], [5, WHITE, path("M 130 500 L 280 500")], [5, BLUE, path("M 200 552 L 370 552")], [5, WHITE, path("M 60 590 C 300 584 900 596 1080 588")],
        [6, BLUE, car], [6, BLUE, arc(1050, 528, 20, 20, 0, 6.6, 22)], [6, BLUE, arc(1162, 528, 20, 20, 0, 6.6, 22)], ...fill(car, 0, 15, 8).map((l) => [6, BLUE, l]), [6, WHITE, path("M 1070 450 L 1064 474 L 1112 474 L 1110 450 Z")], [6, YELLOW, path("M 1040 396 L 1026 372")], [6, YELLOW, path("M 1086 392 L 1088 364")], [6, YELLOW, path("M 1130 398 L 1146 374")],
        [7, YELLOW, arc(1130, 236, 48, 48, 0, 6.6, 30)], ...fill(arc(1130, 236, 48), 0.6, 14).map((l) => [7, YELLOW, l]), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => [7, ORANGE, [68, 78, 90].map((q) => [1130 + Math.cos(i * 0.785 + 0.2) * q, 236 + Math.sin(i * 0.785 + 0.2) * q])]),
        [7, PURPLE, path("M 120 262 C 100 210 160 190 184 214 C 206 176 268 190 262 228 C 306 236 292 278 260 272 L 146 274 C 126 274 116 268 120 262")],
      ] };
    })(),
    (() => {
      const slice = path("M 420 236 C 540 196 700 196 820 236 L 624 590 Z"), crust = path("M 404 238 C 540 186 700 186 836 238 C 850 200 830 180 800 172 C 690 142 550 142 440 172 C 408 180 390 206 404 238 Z");
      return { ask: 11, lines: [
        [0, ORANGE, crust], ...fill(crust, 1.5708, 15, 6).map((l) => [0, ORANGE, l]), [1, YELLOW, slice], ...fill(slice, 0, 17, 9).map((l) => [1, YELLOW, l]),
        ...[[530, 286], [716, 280], [640, 500]].flatMap(([x, y]) => [[1, RED, arc(x, y, 27, 27, 0, 6.6, 24)], ...fill(arc(x, y, 27), 0.7, 12, 5).map((l) => [1, RED, l])]),
        [1, WHITE, arc(590, 356, 15, 18, 0, 6.6, 18)], [1, WHITE, arc(662, 356, 15, 18, 0, 6.6, 18)], [1, WHITE, path("M 588 416 Q 626 392 664 416")], [1, BLUE, path("M 676 384 C 688 404 688 420 676 422 C 664 420 666 404 676 384")],
        [4, PINK, path("M 60 392 C 160 380 240 350 330 330")], [4, PINK, path("M 330 330 L 376 300")], [4, PINK, path("M 330 330 L 388 332")], [4, PINK, path("M 330 330 L 372 364")],
        [5, BLUE, path("M 1214 330 C 1110 330 1020 320 930 312")], [5, BLUE, path("M 930 312 L 882 278")], [5, BLUE, path("M 930 312 L 872 314")], [5, BLUE, path("M 930 312 L 886 348")],
        [6, GREEN, path("M 150 604 C 240 580 330 550 424 500")], [6, GREEN, path("M 424 500 L 466 460")], [6, GREEN, path("M 424 500 L 480 500")], [6, GREEN, path("M 424 500 L 456 538")],
        [7, PURPLE, path("M 1070 520 C 980 540 900 520 820 480")], [7, PURPLE, path("M 820 480 L 766 456")], [7, PURPLE, path("M 820 480 L 760 492")], [7, PURPLE, path("M 820 480 L 784 524")],
        [3, WHITE, path("M 366 420 L 388 390 L 392 424 L 420 400")], [3, WHITE, path("M 880 400 L 862 430 L 896 424 L 884 454")], [3, YELLOW, star(220, 236, 26)], [3, PINK, star(1040, 220, 24, -1.2)],
      ] };
    })(),
  ];
})();
/*DOODLES END*/
const self = { n: 0, at: 0, d: null, x: [], wait: 0 };
/** The chalks of nobody: who has drawn how far. */
const nobody = Array.from({ length: 8 }, (_, n) => ({ c: "", sponge: false, x: 200 + n * 126, y: 380, last: null, mid: null, side: 0, down: 0, speed: 0, over: -1, job: null, seen: 0 }));
function alone(dt) {
  if (own) return;
  const it = DOODLES.find((d) => d.ask === ask);
  // Something nobody has shown them how to draw. Then they wait a while, and ask for one they know.
  if (!it) return void ((self.wait += dt) > 25 && ((self.wait = 0), (quiet = 99), wash()));
  if (!self.d) (self.d = [...it.lines]), nobody.forEach((h) => (h.job = null));
  let busy = false;
  for (const [n, h] of nobody.entries()) {
    if (n > 4) { if (nobody.slice(0, 5).some((x) => x.job)) continue; }
    if (!h.job) { const i = self.d.findIndex((l) => l[0] === n); if (i < 0) { h.seen = max(0, h.seen - dt * 2); continue; } (h.job = { l: self.d[i][2], c: CHALKS[self.d[i][1]], i: 0, up: true }), self.d.splice(i, 1); }
    busy = true, (h.seen = min(1, h.seen + dt * 3)), (h.c = h.job.c);
    let go = dt * (h.job.up ? 900 : 520);
    while (go > 0 && h.job) {
      const to = h.job.l[h.job.i], d = hypot(to[0] - h.x, to[1] - h.y), s = min(d, go, 14), q = d ? s / d : 0, x = h.x + (to[0] - h.x) * q, y = h.y + (to[1] - h.y) * q;
      go -= max(s, 0.5);
      if (h.job.up) (h.x = x), (h.y = y); else draws(h, x, y, true), (h.x = x), (h.y = y);
      if (d <= 14.01 && s >= d) { if (h.job.up) (h.job.up = false), draws(h, x, y, true); else if (++h.job.i >= h.job.l.length) draws(h, x, y, false), (h.job = null); }
    }
    h.down = lerp(h.down, h.job && !h.job.up ? 1 : 0, 0.3);
  }
  if (!busy && (self.wait += dt) > 9) (self.wait = 0), wash();
}
const wash = () => { (phase = "rain"), (clock = 0), sfx.rain(); };

// ---------------------------------------------------------------- the photograph
function shoot() {
  names = hand.filter((h) => h.drew && h.p.name).map((h) => ({ n: h.p.name, c: h.p.color }));
  const w = 720, h = 392, [c, g] = sheet(w + 110, h + 190);
  g.translate(56, 46), g.rotate(-0.028);
  g.save(), (g.shadowColor = "rgba(8,6,30,.6)"), (g.shadowBlur = 24), (g.shadowOffsetY = 12), (g.fillStyle = "#fbf7ee"), g.fillRect(0, 0, w, h + 104), g.restore();
  const l = g.createLinearGradient(0, 0, w, h + 104); l.addColorStop(0, "#fffdf6"), l.addColorStop(1, "#efe7d9"), (g.fillStyle = l), g.fillRect(0, 0, w, h + 104);
  g.fillStyle = "#1d2030", g.fillRect(20, 20, w - 40, h - 22);
  const k = min((w - 44) / 1180, (h - 26) / 580); g.save(), g.beginPath(), g.rect(22, 22, w - 44, h - 26), g.clip();
  const sw = (w - 44) / k, sh = (h - 26) / k, sx = 640 - sw / 2, sy = 46;
  for (const s of [ground, chalk]) g.drawImage(s, sx, sy, sw, sh, 22, 22, w - 44, h - 26);
  g.drawImage(title, sx, 0, sw, 106, 22, 22 + (KERB + 6 - sy) * k, w - 44, 106 * k), g.restore();
  g.textBaseline = "alphabetic", (g.font = "600 33px Fredoka"), (g.fillStyle = "#2a2540"); const s = says()[0].toUpperCase() + says().slice(1); g.fillText(fit(g, s, w - 60), 26, h + 42);
  g.font = "600 23px Fredoka"; let x = 26; if (names.length) (g.fillStyle = "#877f92"), g.fillText("by", x, h + 80), (x += 34);
  names.forEach((p, i) => { const t = fit(g, p.n, 150), wide = g.measureText(t).width; if (x + wide > w - 30) return; dot(g, p.c, x + 7, h + 72, 7), (g.fillStyle = "#3c3654"), g.fillText(t, x + 20, h + 80), (x += wide + 38); });
  photo = c;
}

// ---------------------------------------------------------------- sound
const AC = new AudioContext(), out = AC.createGain(), noise = AC.createBuffer(1, 48000 * 2, 48000);
{ out.gain.value = 0.9, out.connect(AC.destination); const d = noise.getChannelData(0); let y = 0; for (let i = 0; i < d.length; i++) (y = y * 0.35 + (Math.random() * 2 - 1) * 0.65), (d[i] = y * (0.55 + 0.45 * sin(i * 0.013) * sin(i * 0.0031))); }
const loop = (type, f, q) => { const s = AC.createBufferSource(), b = AC.createBiquadFilter(), g = AC.createGain(); (s.buffer = noise), (s.loop = true), (b.type = type), (b.frequency.value = f), (b.Q.value = q), (g.gain.value = 0), s.connect(b), b.connect(g), g.connect(out), s.start(); return g; };
const scratch = loop("bandpass", 3400, 1.1), low = loop("bandpass", 900, 0.8), rain = loop("lowpass", 5200, 0.3);
const hiss = (f, q, len, vol, at = 0) => { const s = AC.createBufferSource(), b = AC.createBiquadFilter(), g = AC.createGain(), t = AC.currentTime + at; (s.buffer = noise), (b.type = "bandpass"), (b.frequency.value = f), (b.Q.value = q), g.gain.setValueAtTime(vol, t), g.gain.exponentialRampToValueAtTime(0.0005, t + len), s.connect(b), b.connect(g), g.connect(out), s.start(t, Math.random() * 1.5), s.stop(t + len + 0.02); };
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
/** A small wooden thing with metal tongues, plucked with a thumb. */
const pluck = (n, vol, at = 0, len = 1.1) => { const t = AC.currentTime + at; for (const [k, v, l] of [[1, 1, 1], [5.4, 0.14, 0.12], [2, 0.12, 0.5]]) { const o = AC.createOscillator(), g = AC.createGain(); (o.type = "sine"), (o.frequency.value = hz(n) * k), g.gain.setValueAtTime(0, t), g.gain.linearRampToValueAtTime(vol * v, t + 0.004), g.gain.exponentialRampToValueAtTime(0.0004, t + len * l), o.connect(g), g.connect(out), o.start(t), o.stop(t + len * l + 0.02); } };
let hush = 0;
const sfx = {
  hello: (n) => { if (AC.currentTime < hush) return; hush = AC.currentTime + 0.4; pluck(74 + [0, 2, 4, 7, 9, 12, 14, 16][n], 0.13), pluck(81, 0.08, 0.09); },
  tap: (x, soft) => (soft ? hiss(520, 0.9, 0.12, 0.3) : (hiss(2600, 2.2, 0.05, 0.42), hiss(5200, 1.4, 0.03, 0.2))),
  pick: (u) => (u === 8 ? hiss(420, 0.8, 0.2, 0.36) : (hiss(3100, 4, 0.05, 0.4), hiss(2300, 5, 0.07, 0.3, 0.05), pluck(76 + u, 0.06))),
  tick: (n) => pluck(n < 4 ? 84 : 79, 0.13, 0, 0.3),
  shutter: () => { hiss(3800, 0.8, 0.05, 0.8), hiss(1900, 0.9, 0.09, 0.6, 0.09), [74, 78, 81, 86].forEach((n, i) => pluck(n, 0.16, 0.3 + i * 0.08, 1.6)); },
  rain: () => { rain.gain.setTargetAtTime(0.34, AC.currentTime, 0.5), rain.gain.setTargetAtTime(0, AC.currentTime + 2.6, 0.5); },
};
const TUNE = [62, 0, 69, 0, 74, 0, 73, 69, 0, 66, 0, 0, 59, 0, 66, 0, 71, 0, 69, 66, 0, 62, 0, 0, 55, 0, 62, 0, 67, 0, 71, 74, 0, 71, 0, 0, 57, 0, 64, 0, 69, 0, 73, 76, 0, 0, 0, 0];
let step = 0, nextAt = 0.4;
function sounds(dt) {
  let c = 0, s = 0; for (const h of [...hand, ...nobody]) (h.sponge ? (s += h.speed) : (c += h.speed)), (h.speed = 0);
  const t = AC.currentTime; scratch.gain.setTargetAtTime(min(0.32, (c / max(dt, 0.01)) / 5200), t, 0.03), low.gain.setTargetAtTime(min(0.4, (s / max(dt, 0.01)) / 3600), t, 0.04);
  while (nextAt < t + 0.1) { const n = TUNE[step % TUNE.length]; if (n && phase !== "rain") pluck(n, 0.05, nextAt - t, 1.5), step % 12 === 0 && pluck(n - 12, 0.05, nextAt - t, 2); step++, (nextAt += 0.27); }
}

// ---------------------------------------------------------------- every frame
let was = 0, time = 0, flash = 0;
function update(dt) {
  (time += dt), (asked += dt), (flash = max(0, flash - dt * 2.6)), (quiet += dt);
  const drawing = phase === "draw";
  for (const h of hand) {
    const p = h.p;
    if (!p.here) { h.seen = max(0, h.seen - dt * 4), (h.last = h.mid = null); continue; }
    if (!h.c) h.c = asChalk(p.color);
    for (const q of p.trail) {
      h.idle = 0;
      if (!drawing) { (h.last = h.mid = null), (h.x = q.x), (h.y = q.y); continue; }
      if (q.touch) { quiet = 0; if (!started) (started = true), (clock = long()), nobody.forEach((n) => (n.last = n.mid = n.job = null)); }
      draws(h, q.x, q.y, q.touch);
      if (h.last) h.drew = true;
      if (!q.touch) h.over = under(q.x, q.y) >= 0 ? -1 : -1;
    }
    if (h.last) quiet = 0, (h.idle = 0);
    h.idle += dt, (h.down = lerp(h.down, h.last ? 1 : 0, 1 - exp(-dt * 26))), (h.named = min(1, h.named + dt)), (h.seen = clamp(h.seen + (h.idle < 9 ? dt * 6 : -dt * 3)));
  }
  if (drawing) {
    if (started) { const b = clock; (clock -= dt), clock < 10 && Math.ceil(b) !== Math.ceil(clock) && clock > 0 && sfx.tick(Math.ceil(clock)); if (clock <= 0) { if (inkUp > 200) shoot(), (phase = "photo"), (clock = 0), (flash = 1), sfx.shutter(), hand.forEach((h) => (h.last = h.mid = null)); else wash(); } }
    else if (quiet > 5) alone(dt);
  } else if (phase === "photo") { if ((clock += dt) > 7) wash(); }
  else {
    clock += dt, (wet = min(1, wet + dt * 1.6));
    if (clock < 3) for (let i = 0; i < 26 * min(1, clock * 2) * (dt * 30); i++) drops.push({ x: Math.random() * W, y: KERB + Math.random() * (H - KERB), t: 0 });
    cg.globalCompositeOperation = "destination-out", (cg.fillStyle = `rgba(0,0,0,${clamp(dt * (clock > 0.5 ? 2.6 : 0.4))})`), cg.fillRect(0, 0, W, H), (cg.globalCompositeOperation = "source-over");
    if (clock > 3.1) cg.clearRect(0, 0, W, H), hand.forEach((h) => (h.drew = false)), (photo = null), nobody.forEach((h) => (h.job = h.last = h.mid = null)), next(false);
  }
  if (phase !== "rain") wet = max(0, wet - dt * 0.22);
  for (const list of [dust, drops, damps]) for (let i = list.length; i--; ) { const d = list[i]; d.t += dt; if (d.vx !== undefined) (d.x += d.vx * dt), (d.y += d.vy * dt), (d.vx *= 0.94), (d.vy = d.vy * 0.94 + 26 * dt); if (d.t > (list === dust ? d.most : list === drops ? 0.34 : 2.6)) list.splice(i, 1); }
  sounds(dt);
}
/** A name on a flag of their colour, drawn once. */
const tags = new Map();
function tag(p) {
  const key = p.name + p.color; let t = tags.get(key);
  if (!t) {
    if (tags.size > 60) tags.clear();
    X.font = "600 21px Fredoka"; const s = fit(X, p.name, 170), w = Math.ceil(X.measureText(s).width) + 24, [c, g] = sheet(w + 6, 38), l = rgb(p.color).reduce((a, v, i) => a + v * [0.3, 0.59, 0.11][i], 0);
    box(g, "rgba(10,8,30,.4)", 3, 5, w, 31, 9), box(g, p.color, 1, 1, w, 31, 9), box(g, "rgba(255,255,255,.22)", 4, 3, w - 6, 3, 1.5), (g.font = "600 21px Fredoka"), (g.textBaseline = "alphabetic"), (g.fillStyle = l > 150 ? "#241c38" : "#ffffff"), g.fillText(s, 13, 24), tags.set(key, (t = c));
  }
  return t;
}
function held(h, name) {
  const a = h.seen; if (a <= 0.01) return;
  const up = (1 - h.down) * 12, x = h.x, y = h.y;
  X.globalAlpha = a;
  if (h.sponge) X.drawImage(damp, x - 40 + up * 0.6, y - 26 + up), X.drawImage(spongeUp, x - 48, y - 34 - up);
  else X.drawImage(stick(h.c, 1), x - 10 + up * 1.2, y - 84 + up * 0.9), X.drawImage(stick(h.c, 0), x - 10, y - 84 - up);
  if (name) { const t = tag(name), tx = clamp(x + (h.sponge ? 34 : 40), 6, W - t.width - 4), ty = clamp(y - 92 - up, KERB + 4, H - 44); X.drawImage(t, tx, ty); }
  X.globalAlpha = 1;
}
function draw() {
  X.drawImage(ground, 0, 0);
  if (wet > 0.01) (X.globalAlpha = wet * 0.34), (X.fillStyle = "#0d1230"), X.fillRect(0, KERB, W, BOX.y - KERB - 12), X.fillRect(0, BOX.y - 12, BOX.x - 14, H), X.fillRect(SPONGE.x + SPONGE.w + 14, BOX.y - 12, W, H), (X.globalAlpha = 1);
  for (const d of damps) (X.globalAlpha = 0.5 * (1 - d.t / 2.6)), X.drawImage(damp, d.x - 36, d.y - 28); X.globalAlpha = 1;
  X.drawImage(chalk, 0, 0);
  // What to draw is written as one would write it: from the left.
  const w = clamp(asked / 1.1) * title.wide; if (w > 1) (X.globalAlpha = phase === "rain" ? clamp(1 - clock / 1.4) : 1), X.drawImage(title, 0, 0, w, 110, 0, KERB + 6, w, 110), (X.globalAlpha = 1);
  if (phase === "draw" && started) {
    const x = 1196, y = 96, r = 33, t = clamp(clock / long()), hot = clock < 10.2, c = ink(hot ? "#ff6455" : "#fdf8ec");
    X.lineCap = "round", (X.strokeStyle = c.dust[0]), (X.lineWidth = 9), X.beginPath(), X.arc(x, y, r, -PI / 2, -PI / 2 + TAU * t), X.stroke(), (X.strokeStyle = c.body[0]), (X.lineWidth = 6), X.stroke();
    X.font = "600 31px Fredoka", (X.textAlign = "center"), (X.textBaseline = "middle"), (X.fillStyle = hot ? "#ff8a7c" : "#fdf8ec"), X.fillText(String(Math.ceil(clock)), x, y + 2), (X.textAlign = "left");
  }
  for (const d of dust) (X.globalAlpha = 0.6 * (1 - d.t / d.most)), (X.fillStyle = d.c), X.fillRect(d.x, d.y, d.r, d.r); X.globalAlpha = 1;
  if (!started) for (const h of nobody) held(h);
  for (const h of hand) if (h.p.here || h.seen > 0) held(h, h.p.name ? h.p : null);
  if (drops.length) {
    X.lineCap = "round", (X.strokeStyle = "rgba(210,226,255,.5)"), (X.lineWidth = 2), X.beginPath(); for (const d of drops) if (d.t < 0.12) { const k = 1 - d.t / 0.12; X.moveTo(d.x + 30 * k + 6, d.y - 130 * k - 26), X.lineTo(d.x + 30 * k, d.y - 130 * k); } X.stroke();
    (X.strokeStyle = "rgba(220,234,255,.38)"), (X.lineWidth = 1.6), X.beginPath(); for (const d of drops) if (d.t >= 0.12) { const r = (d.t - 0.12) * 52; X.moveTo(d.x + r, d.y), X.ellipse(d.x, d.y, r, r * 0.6, 0, 0, TAU); } X.stroke();
  }
  if (photo && phase !== "draw") { const t = phase === "photo" ? smooth((clock - 0.35) / 0.55) : 1 - smooth(clock / 0.5); if (t > 0) (X.globalAlpha = 0.42 * t), (X.fillStyle = "#0b0a22"), X.fillRect(0, 0, W, H), (X.globalAlpha = 1), X.drawImage(photo, (W - photo.width) / 2, lerp(phase === "photo" ? 780 : -660, 70, t)); }
  if (flash > 0) (X.globalAlpha = flash * flash), (X.fillStyle = "#fffaf0"), X.fillRect(0, 0, W, H), (X.globalAlpha = 1);
}
next(true);
const frame = (t) => { requestAnimationFrame(frame); const dt = clamp((t - was) / 1000, 0, 0.06); (was = t), update(dt), draw(); };
requestAnimationFrame(frame);
