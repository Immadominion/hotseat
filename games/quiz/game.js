/* @name Custard Quiz
   @hint Tap the right answer
   @players 8
   @controls mouse
   A question, four doors, and a vat under them. Everybody is an egg and stands on the answer they believe in. MIT, by Hotseat.
   With other questions: put QUIZ = { name, questions: [[question, right, wrong, wrong, wrong], ...] } in front. */
"use strict";
const W = 1280, H = 720, TAU = Math.PI * 2, { sin, cos, min, max, abs, hypot, floor, PI, exp, round } = Math;
const X = hotseat.canvas.getContext("2d");
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), lerp = (a, b, t) => a + (b - a) * t, smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t)), back = (t) => ((t = clamp(t) - 1), 1 + 2.4 * t * t * t + 1.4 * t * t);
let seed = 99;
const R = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0), seed / 2 ** 32), rnd = (a, b) => a + R() * (b - a), any = (a, b) => a + Math.random() * (b - a);
const sheet = (w, h) => { const c = document.createElement("canvas"); (c.width = w), (c.height = h); return [c, c.getContext("2d")]; };
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return "#" + x.map((v, i) => round(lerp(v, y[i], t)).toString(16).padStart(2, "0")).join(""); };
const dot = (g, c, x, y, rx, ry = rx, a = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, max(0.1, rx), max(0.1, ry), a, 0, TAU); g.fill(); };
const box = (g, c, x, y, w, h, r = 0) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
const poly = (g, c, ...p) => { g.fillStyle = c; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
const line = (g, c, w, ...p) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
const PLUM = "#2d1033", CREAM = "#fff4dc", YOLK = "#ffcf4d", DEEP = "#e59a1f";
const FONT = (n) => `600 ${n}px Fredoka`;

// ---------------------------------------------------------------- what is asked. The right one comes first
const KNOWN = `Which planet has the shortest day?|Jupiter|Mercury|Earth|Mars
How many hearts does an octopus have?|Three|One|Two|Eight
What is the smallest country in the world?|Vatican City|Monaco|Malta|San Marino
Which animal has fingerprints almost like ours?|The koala|The raccoon|The sloth|The panda
What is a group of flamingos called?|A flamboyance|A parade|A blush|A carnival
Which fruit has its seeds on the outside?|Strawberry|Kiwi|Fig|Mango
How many bones does a shark have?|None|About 50|206|Over 300
What colour is a polar bear's skin?|Black|White|Pink|Grey
Which country has the most people?|India|China|United States|Brazil
How long does sunlight take to reach us?|About 8 minutes|About 8 seconds|About 8 hours|No time at all
Which is the largest ocean?|Pacific|Atlantic|Indian|Arctic
Which metal is liquid at room temperature?|Mercury|Lead|Tin|Zinc
In chess, which piece can jump over others?|The knight|The bishop|The rook|The queen
How many strings does a violin have?|Four|Five|Six|Seven
Which bird can fly backwards?|Hummingbird|Swallow|Falcon|Parrot
Which planet lies on its side?|Uranus|Saturn|Venus|Neptune
How many time zones does Russia have?|11|5|8|15
What was the first animal to orbit the Earth?|A dog|A monkey|A mouse|A cat
Who gave the USA the Statue of Liberty?|France|Britain|Spain|Italy
What happens to water when it freezes?|It gets bigger|It gets smaller|It gets heavier|Nothing
Which is the largest hot desert?|Sahara|Gobi|Kalahari|Arabian
What is the longest bone in your body?|Thigh bone|Shin bone|Upper arm|Collarbone
Which of these has blue blood?|Octopus|Dolphin|Shark|Seal
How many keys does a full piano have?|88|76|92|100
Where was paper invented?|China|Egypt|Greece|India
Who painted the Mona Lisa?|Leonardo da Vinci|Michelangelo|Raphael|Van Gogh
What is the capital of Australia?|Canberra|Sydney|Melbourne|Perth
What is the capital of Canada?|Ottawa|Toronto|Vancouver|Montreal
Which of these can really fly?|The bat|Flying squirrel|Sugar glider|Colugo
Where was the Caesar salad invented?|Mexico|Italy|France|Greece
Which language do most people grow up with?|Mandarin Chinese|English|Spanish|Hindi
To a botanist, which of these is a berry?|Banana|Strawberry|Raspberry|Blackberry
How many legs does a lobster have, claws and all?|Ten|Six|Eight|Twelve
Which planet is the hottest?|Venus|Mercury|Mars|Jupiter
What do you call a baby kangaroo?|A joey|A cub|A kit|A pup
Which country has the longest coastline?|Canada|Australia|Russia|Indonesia
How many dots are on a pair of dice?|42|36|21|48
Which city lies on two continents?|Istanbul|Cairo|Moscow|Athens
In tennis, what does "love" mean?|Zero|A draw|Match point|An ace
What is the money of Japan called?|Yen|Won|Yuan|Ringgit
Which father carries the eggs until they hatch?|The seahorse|The octopus|The turtle|The shark
How many minutes are in a day?|1,440|1,240|1,640|2,400
What is 7 times 8?|56|54|64|48
What gets wetter the more it dries?|A towel|Sand|A river|The sun
How many letters does the Greek alphabet have?|24|26|22|28
Which language gave us the word "robot"?|Czech|German|Russian|Japanese
What is the chemical sign for gold?|Au|Go|Gd|Ag
What is the largest organ of your body?|The skin|The liver|The lungs|The brain
Which bird lays the biggest eggs?|Ostrich|Emu|Albatross|Eagle
How many teeth does an adult usually have?|32|24|36|40
What is glass mostly made of?|Sand|Salt|Clay|Coal
Which ship sank on its first trip, in 1912?|Titanic|Lusitania|Bismarck|Mayflower
What is frozen carbon dioxide called?|Dry ice|Black ice|Hard snow|Glass ice
What is always in sushi?|Rice|Raw fish|Seaweed|Wasabi
How long is a marathon?|About 42 km|About 36 km|About 50 km|About 26 km
Which of these sleeps with half its brain awake?|Dolphin|Tuna|Squid|Crab
What did the first webcam look at?|A coffee pot|A fish tank|A car park|A cat
What is the first video on YouTube about?|A trip to the zoo|A birthday|A cat|A concert
Which site did Twitch grow out of?|Justin.tv|Vimeo|Myspace|Friendster
What shape is a wombat's poo?|A cube|A ball|A star|A tube
How many parts does a cow's stomach have?|Four|One|Two|Seven
Which of these has the biggest eyes?|Giant squid|Blue whale|Owl|Horse
Which of these can't jump?|Elephant|Goat|Rabbit|Cat
What thickens a real custard?|Egg yolks|Butter|Sugar|Cheese
Which city held the first modern Olympics?|Athens|Paris|London|Rome
What is the largest desert, hot or cold?|Antarctica|Sahara|Gobi|Kalahari
Where do the Northern Lights come from?|The Sun|The Moon|Volcanoes|The sea
How many sides does a honeycomb cell have?|Six|Five|Seven|Eight
Which animal is on the front of a Ferrari?|A horse|A bull|A lion|A jaguar
How many squares are on a chessboard?|64|48|81|100
What is the tallest kind of grass?|Bamboo|Wheat|Papyrus|Pampas
What is a baby goat called?|A kid|A lamb|A calf|A pup
Which country looks like a boot?|Italy|Chile|Greece|Portugal
Who was the first to walk on the Moon?|Neil Armstrong|Buzz Aldrin|Yuri Gagarin|John Glenn`.split("\n").map((l) => l.split("|"));
const OWN = globalThis.QUIZ, ASKS = OWN ? OWN.questions : KNOWN, MANY = OWN ? min(30, ASKS.length) : 7;

// ---------------------------------------------------------------- the hall
const DOORS = [156, 388, 892, 1124], WAIT = 640, HALF = 105, WHALF = 74, D0 = 392, D1 = 442, VAT = 556, RIM = 652;
const LETTERS = ["A", "B", "C", "D"], TINT = ["#ff6f52", "#46b4f2", "#3cc98a", "#ff8dc4"];
const [hall, hg] = sheet(W, H), [front, fg] = sheet(W, H - 540);
{
  const g = hg; let l = g.createLinearGradient(0, 0, 0, H);
  l.addColorStop(0, "#7a2c6c"), l.addColorStop(0.55, "#5b2158"), l.addColorStop(1, "#371140"), (g.fillStyle = l), g.fillRect(0, 0, W, H);
  // Wallpaper: broad stripes, and an egg on every other one.
  for (let i = 0; i < 16; i++) if (i & 1) (g.fillStyle = "rgba(255,150,190,.075)"), g.fillRect(i * 80, 0, 80, H);
  for (let i = 0; i < 16; i++) for (let j = 0; j < 8; j++) { const x = i * 80 + 40, y = 70 + j * 74 + (i & 1 ? 37 : 0); g.save(), g.translate(x, y), g.rotate(i & 1 ? 0.35 : -0.35), (g.fillStyle = i & 1 ? "rgba(50,14,60,.28)" : "rgba(255,170,205,.10)"), g.beginPath(), g.moveTo(0, -13), g.bezierCurveTo(8, -13, 10, 0, 10, 4), g.bezierCurveTo(10, 11, 5, 14, 0, 14), g.bezierCurveTo(-5, 14, -10, 11, -10, 4), g.bezierCurveTo(-10, 0, -8, -13, 0, -13), g.fill(), g.restore(); }
  // Light from above, falling in cones.
  g.save(), (g.globalCompositeOperation = "screen");
  for (const [x, w, a] of [[200, 230, 0.2], [640, 320, 0.26], [1080, 230, 0.2]]) { const c = g.createLinearGradient(0, 0, 0, 560); c.addColorStop(0, `rgba(255,196,150,${a})`), c.addColorStop(1, "rgba(255,160,150,0)"), poly(g, c, x - 46, 0, x + 46, 0, x + w, 560, x - w, 560); }
  g.restore();
  // A rail far behind, with what a giant cooks with.
  const far = "rgba(43,12,52,.55)", lit = "rgba(255,160,200,.13)";
  g.save(), g.translate(-3, 0);
  for (const [c, o] of [[lit, -3], [far, 0]]) {
    box(g, c, 0, 268 + o, W + 8, 9, 4);
    const hang = (x, f) => { line(g, c, 5, x + o, 270, x + o, 300), g.save(), g.translate(x + o, 298), f(), g.restore(); };
    hang(272, () => { box(g, c, -7, 0, 14, 74, 7); for (const k of [-34, -20, 0, 20, 34]) (g.strokeStyle = c), (g.lineWidth = 6), g.beginPath(), g.moveTo(0, 70), g.bezierCurveTo(k * 1.7, 96, k * 1.5, 190, 0, 206), g.stroke(); });
    hang(520, () => { box(g, c, -8, 0, 16, 112, 8), dot(g, c, 0, 154, 36, 52); });
    hang(764, () => { box(g, c, -7, 0, 14, 128, 7), box(g, c, -44, 116, 88, 62, 30), box(g, c, -44, 116, 88, 26, 4); });
    hang(1008, () => { box(g, c, -8, 0, 16, 90, 8), box(g, c, -34, 84, 68, 108, 14); });
  }
  g.restore();
  // Copper pipes down both sides, with a wheel to turn.
  const pipe = (x, y0, y1, r) => { const c = g.createLinearGradient(x - r, 0, x + r, 0); c.addColorStop(0, "#7c3422"), c.addColorStop(0.28, "#ffb27a"), c.addColorStop(0.42, "#e07b46"), c.addColorStop(1, "#6b2a20"), (g.fillStyle = "rgba(24,4,34,.4)"), g.fillRect(x - r + 9, y0, r * 2, y1 - y0), (g.fillStyle = c), g.fillRect(x - r, y0, r * 2, y1 - y0); for (let y = y0 + 70; y < y1; y += 190) box(g, "#5d2119", x - r - 5, y + 3, r * 2 + 10, 20, 4), box(g, c, x - r - 5, y, r * 2 + 10, 18, 4), [-r + 2, 0, r - 2].forEach((k) => dot(g, "#ffd0a0", x + k, y + 8, 2.4)); };
  pipe(16, -10, 720, 15), pipe(1264, -10, 720, 15);
  // The frame that holds the doors.
  const beam = (x, y, w, h) => { box(g, "rgba(20,4,30,.42)", x + 7, y + 9, w, h, 4), box(g, "#3a1a44", x, y, w, h, 4), box(g, "#8a5a92", x, y, w, 4, 2); };
  for (const x of [38, 266, 502, 556, 712, 766, 1002, 1230]) beam(x, 386, 13, 220);
  for (const [a, b] of [[38, 515], [556, 725], [766, 1243]]) beam(a, 376, b - a, 17);
  // The vat: its far edge, and the custard in it.
  box(g, "#2b0d33", -20, 536, W + 40, 60, 0), box(g, "#fff1dd", -20, 538, W + 40, 13, 6), box(g, "#cfa9a0", -20, 547, W + 40, 8, 3);
  l = g.createLinearGradient(0, VAT, 0, RIM + 10), l.addColorStop(0, "#c9791a"), l.addColorStop(0.16, "#f0a92f"), l.addColorStop(0.45, "#ffc945"), l.addColorStop(1, "#ffdc72"), (g.fillStyle = l), g.fillRect(0, VAT - 2, W, 170);
  for (let i = 0; i < 46; i++) { const x = rnd(0, W), y = rnd(VAT + 12, RIM - 6), k = (y - VAT) / 100; dot(g, "rgba(255,240,180,.42)", x, y, rnd(30, 90) * (0.4 + k), rnd(2, 5) * (0.5 + k)), dot(g, "rgba(200,110,10,.13)", x + 14, y + 7 * (0.5 + k), rnd(30, 80) * (0.4 + k), 3 * (0.5 + k)); }
}
{
  // What stands before the custard: the near edge, with what has run over it.
  const g = fg, y = RIM - 540; let l = g.createLinearGradient(0, y, 0, y + 78);
  l.addColorStop(0, "#fffaf0"), l.addColorStop(0.2, "#f5e2d4"), l.addColorStop(1, "#c79aa6"), (g.fillStyle = l), g.fillRect(0, y, W, 90), box(g, "#ffffff", -10, y - 4, W + 20, 12, 6), box(g, "rgba(110,40,90,.35)", 0, y + 9, W, 4);
  g.font = "44px Anton", (g.textAlign = "center"), (g.textBaseline = "alphabetic"), (g.letterSpacing = "14px"), (g.fillStyle = "#ffffff"), g.fillText("CUSTARD QUIZ", 648, y + 59), (g.fillStyle = "#8a2f6d"), g.fillText("CUSTARD QUIZ", 647, y + 57), (g.letterSpacing = "0px");
  for (const x of [26, 246, 1034, 1254]) dot(g, "#b07c90", x + 1, y + 38, 8), dot(g, "#fff8ee", x, y + 36, 7), dot(g, "#d9b4b4", x + 1, y + 37, 4);
  const run = (x, w, h) => { g.beginPath(), g.moveTo(x - w - 12, y - 6), g.quadraticCurveTo(x - w, y - 4, x - w, y + 10), g.lineTo(x - w, y + h - w), g.quadraticCurveTo(x - w, y + h + 3, x, y + h + 3), g.quadraticCurveTo(x + w, y + h + 3, x + w, y + h - w), g.lineTo(x + w, y + 10), g.quadraticCurveTo(x + w, y - 4, x + w + 12, y - 6), g.closePath(); };
  for (const [x, w, h] of [[96, 13, 46], [128, 9, 28], [330, 11, 34], [398, 7, 22], [905, 9, 30], [946, 13, 52], [1150, 10, 38], [1186, 7, 24]]) g.save(), g.translate(4, 4), run(x, w, h), (g.fillStyle = "rgba(120,40,60,.28)"), g.fill(), g.restore(), run(x, w, h), (g.fillStyle = "#f6b435"), g.fill(), g.save(), g.translate(-1.5, -2), run(x, w - 2, h - 3), (g.fillStyle = "#ffd25c"), g.fill(), g.restore(), box(g, "rgba(255,250,215,.85)", x - w * 0.5, y + 8, 3.4, h * 0.45, 2);
}
const doorOf = (cx, half, c) => {
  const [s, g] = sheet(half * 2 + 20, 84), a = 10, b = half * 2 + 10, inn = 9;
  poly(g, "rgba(20,4,30,.4)", a, 70, b, 70, b - 4, 82, a + 4, 82), poly(g, "#5a2b22", a, 54, b, 54, b, 70, a, 70), poly(g, "#8d4a33", a, 54, b, 54, b, 58, a, 58);
  poly(g, "#e2a06c", a + inn, 4, b - inn, 4, b, 54, a, 54);
  for (let i = 0; i < 7; i++) { const t0 = i / 7, t1 = (i + 1) / 7; poly(g, i % 2 ? "#d99460" : "#eaab76", lerp(a + inn, b - inn, t0) + 1, 5, lerp(a + inn, b - inn, t1), 5, lerp(a, b, t1), 54, lerp(a, b, t0) + 1, 54); }
  for (let i = 0; i < 22; i++) { const t = rnd(0.03, 0.97), y = rnd(8, 50), x = lerp(lerp(a + inn, b - inn, t), lerp(a, b, t), (y - 4) / 50); line(g, "rgba(120,58,30,.25)", 1.3, x, y, x + rnd(-1, 1), y + rnd(3, 9)); }
  g.fillStyle = "rgba(255,236,200,.7)", g.fillRect(a + inn, 4, half * 2 - inn * 2, 2);
  if (c) { box(g, "rgba(40,10,30,.35)", a + 8, 59, half * 2 - 16, 9, 4), box(g, c, a + 8, 58, half * 2 - 16, 8, 4), box(g, "rgba(255,255,255,.5)", a + 12, 59, half * 2 - 24, 2, 1); }
  return s;
};
const doorPics = [...DOORS.map((x, i) => doorOf(x, HALF, TINT[i])), doorOf(WAIT, WHALF, "")];
const glow = (() => { const [c, g] = sheet(260, 280), l = g.createLinearGradient(0, 0, 0, 280); l.addColorStop(0, "rgba(255,240,170,0)"), l.addColorStop(0.5, "rgba(255,236,160,.34)"), l.addColorStop(1, "rgba(255,246,190,.62)"), poly(g, l, 86, 0, 174, 0, 236, 280, 24, 280); return c; })();

// ---------------------------------------------------------------- what is written
const lines = (g, s, w) => { const out = [""]; for (const word of s.split(/\s+/)) { const t = out.at(-1) ? out.at(-1) + " " + word : word; if (g.measureText(t).width <= w || !out.at(-1)) out[out.length - 1] = t; else out.push(word); } return out; };
const fit = (g, s, w) => { if (g.measureText(s).width <= w) return s; const a = [...s]; while (a.length > 1 && g.measureText(a.join("") + "…").width > w) a.pop(); return a.join("").trimEnd() + "…"; };
/** Text as big as goes in, in so many lines at the most. */
function set(g, s, x, y, w, h, sizes, most, c) {
  let n = sizes[0], l = [];
  for (n of sizes) { g.font = FONT(n), (l = lines(g, s, w)); if (l.length <= (n < 20 ? most + 1 : most) && l.length * n * 1.12 <= h && l.every((t) => g.measureText(t).width <= w)) break; }
  l = l.slice(0, n < 20 ? most + 1 : most), (g.textAlign = "center"), (g.textBaseline = "alphabetic"), (g.fillStyle = c);
  l.forEach((t, i) => g.fillText(fit(g, t, w), x, y + h / 2 + (i - (l.length - 1) / 2) * n * 1.12 + n * 0.35));
}
const [board, bg] = sheet(1140, 176), plates = [0, 1, 2, 3].map(() => sheet(236, 108));
function say(small, big, right = "") {
  const g = bg; g.clearRect(0, 0, 1140, 176);
  box(g, "rgba(20,4,30,.45)", 18, 18, 1110, 152, 26), box(g, "#b8502f", 10, 8, 1120, 152, 28), box(g, "#ff9a62", 10, 8, 1120, 148, 28), box(g, "#e8743f", 13, 11, 1114, 145, 26), box(g, "#fffaf0", 22, 19, 1096, 130, 20), box(g, "#fff0d2", 22, 25, 1096, 124, 20);
  for (const [x, y] of [[17.5, 82], [1122.5, 82]]) dot(g, "#ffe2b0", x, y, 3.4);
  g.font = FONT(20), (g.textBaseline = "alphabetic"), (g.fillStyle = "#b0487f"), (g.textAlign = "left"), g.fillText(small, 46, 51); if (right) (g.textAlign = "right"), g.fillText(fit(g, right, 520), 1094, 51);
  set(g, big, 570, 54, 1030, 80, [48, 43, 38, 34, 30, 26, 22], 2, PLUM), (g.textAlign = "left");
}
function plate(i, letter, text, more = "") {
  const g = plates[i][1], c = TINT[i]; g.clearRect(0, 0, 236, 108);
  for (const x of [38, 198]) line(g, "#5d2119", 5, x, -4, x, 16), line(g, "#f0a878", 2, x - 1, -4, x - 1, 16);
  box(g, "rgba(20,4,30,.42)", 13, 20, 220, 82, 18), box(g, mix(c, PLUM, 0.42), 6, 12, 222, 84, 18), box(g, c, 6, 12, 222, 79, 18), box(g, "rgba(255,255,255,.34)", 18, 15, 198, 4, 2);
  dot(g, mix(c, PLUM, 0.42), 36, 53, 20), dot(g, CREAM, 36, 51, 19), (g.font = FONT(26)), (g.textAlign = "center"), (g.textBaseline = "alphabetic"), (g.fillStyle = PLUM), g.fillText(letter, 36, 60);
  set(g, text, 140, more ? 14 : 16, 154, more ? 44 : 70, more ? [27, 23, 20] : [32, 28, 24, 21, 19, 17, 15], more ? 1 : 2, PLUM); if (more) (g.font = FONT(21)), (g.fillStyle = mix(c, PLUM, 0.75)), g.fillText(more, 140, 80);
}

// ---------------------------------------------------------------- eggs
const shape = (g, w, h, dx = 0, dy = 0) => { g.beginPath(), g.moveTo(dx, dy - h), g.bezierCurveTo(dx + w * 0.34, dy - h, dx + w * 0.5, dy - h * 0.56, dx + w * 0.5, dy - h * 0.36), g.bezierCurveTo(dx + w * 0.5, dy - h * 0.1, dx + w * 0.28, dy, dx, dy), g.bezierCurveTo(dx - w * 0.28, dy, dx - w * 0.5, dy - h * 0.1, dx - w * 0.5, dy - h * 0.36), g.bezierCurveTo(dx - w * 0.5, dy - h * 0.56, dx - w * 0.34, dy - h, dx, dy - h); };
const shades = new Map();
const shade = (c) => { let s = shades.get(c); if (!s) { const k = /^#[0-9a-f]{6}$/i.test(c) ? c : "#6466ed", l = rgb(k).reduce((a, v, i) => a + v * [0.3, 0.59, 0.11][i], 0), b = l < 70 ? mix(k, "#8f9cff", 0.22) : k; shades.set(c, (s = { base: b, dark: mix(b, "#2a0a3c", 0.4), light: mix(b, "#fff3da", 0.42), shine: mix(b, "#ffffff", 0.8) })); } return s; };
/** An egg with its feet at x, y. `m`: calm, glad, sad, fright. */
function egg(e, x, y, s = 1.22) {
  const g = X, c = shade(e.color), sq = e.squash, w = 47 * (1 + sq * 0.5), h = 60 * (1 - sq), m = e.mood, t = time * 9 + e.k, up = m === "fright" || m === "glad" ? 1 : 0, walk = e.walk;
  g.save(), g.translate(x, y), g.scale(s, s), g.rotate(e.tilt);
  if (!e.deep) for (const k of [-1, 1]) { const lift = max(0, sin(t * 1.6 + (k > 0 ? PI : 0))) * walk * 7, kick = m === "fright" ? sin(t * 2.4 + k) * 6 : 0; line(g, "#3b1546", 5, k * 9, -10, k * 10 + kick, -4 - lift), box(g, "#3b1546", k * 10 - 7 + kick, -6 - lift, 15, 7, 3.5), box(g, "#6d3a78", k * 10 - 6 + kick, -6 - lift, 12, 2.4, 1.2); }
  g.translate(0, -8);
  for (const k of [-1, 1]) { const a = up ? -1.05 - 0.25 * sin(t * (m === "fright" ? 2.6 : 1.4) + k) : 0.75 + 0.16 * sin(t * 0.3 + k) + walk * sin(t * 1.6) * 0.5 * k, hx = k * (w * 0.46 + cos(a) * 15), hy = -h * 0.42 + sin(a) * 15; line(g, c.dark, 6.5, k * w * 0.42, -h * 0.42, hx, hy), dot(g, c.light, hx, hy, 4.6); }
  shape(g, w, h), (g.fillStyle = c.dark), g.fill(), shape(g, w - 5, h - 4, -1.6, -2.4), (g.fillStyle = c.base), g.fill(), dot(g, c.light, -w * 0.13, -h * 0.4, w * 0.2, h * 0.26, 0.15), dot(g, c.base, -w * 0.06, -h * 0.34, w * 0.22, h * 0.27, 0.15), dot(g, c.shine, -w * 0.2, -h * 0.76, 3.6, 7, 0.5);
  const lx = clamp(e.look) * 2 - 1, blink = (time * 0.7 + e.k) % 3 < 0.09 ? 0.15 : 1, ey = -h * 0.56, big = m === "fright" ? 1.25 : 1;
  for (const k of [-1, 1]) dot(g, "#ffffff", k * 7.6 + lx * 2, ey, 6.4 * big, 7.6 * big * blink), dot(g, "#26093a", k * 7.6 + lx * 4.4, ey + (m === "sad" ? 2 : 0.6), 3.2, 3.9 * blink), dot(g, "#fff", k * 7.6 + lx * 4.4 - 1, ey - 1.4, 1.2, 1.2 * blink);
  const my = ey + 13.5;
  if (m === "glad") (g.fillStyle = "#4a0f3a"), g.beginPath(), g.arc(lx * 2, my - 1.5, 6.4, 0, PI), g.closePath(), g.fill(), dot(g, "#ff7a8f", lx * 2, my + 2, 3, 1.8);
  else if (m === "fright") dot(g, "#4a0f3a", lx * 2, my + 2, 4.4, 6);
  else (g.strokeStyle = "#4a0f3a"), (g.lineWidth = 2.6), (g.lineCap = "round"), g.beginPath(), m === "sad" ? g.arc(lx * 2, my + 6, 5, PI * 1.2, PI * 1.8) : g.arc(lx * 2, my - 3, 5, PI * 0.2, PI * 0.8), g.stroke();
  dot(g, "rgba(255,90,120,.4)", -14, my - 1, 3.6, 2.4), dot(g, "rgba(255,90,120,.4)", 14, my - 1, 3.6, 2.4);
  if (e.crown) poly(g, "#d98a10", -13, -h + 3, -15, -h - 15, -6, -h - 6, 0, -h - 19, 6, -h - 6, 15, -h - 15, 13, -h + 3), poly(g, "#ffd84f", -12, -h + 1, -13.4, -h - 12, -5.6, -h - 4, 0, -h - 16, 5.6, -h - 4, 13.4, -h - 12, 12, -h + 1), dot(g, "#ff5f7a", 0, -h - 3, 2.6);
  // What is still on them from last time.
  else if (e.hat > 0) { const n = min(3, e.hat), r = 13 + n * 2.6; g.fillStyle = DEEP, g.beginPath(), g.ellipse(0, -h + 7, r, 9 + n * 2, 0, 0, TAU), g.fill(), (g.fillStyle = YOLK), g.beginPath(), g.ellipse(-1, -h + 4, r - 1, 8 + n * 2, 0, 0, TAU), g.fill(); for (const [k, l] of [[-0.75, 12], [-0.1, 7], [0.62, 16]]) box(g, YOLK, k * r - 3.4, -h + 5, 7, l + n * 2, 3.5); dot(g, "#fff2b8", -r * 0.4, -h + 1, 4.5, 2.4, -0.4); }
  g.restore();
}
const mk = (p, k) => ({ p, k: k * 1.7, name: p?.name ?? "", color: p?.color ?? "#fff", x: WAIT, y: 416, z: 0, on: -1, st: "off", t: 0, from: [0, 0, 0], squash: 0, tilt: 0, walk: 0, mood: "calm", look: 0.5, hat: 0, crown: false, deep: false, score: 0, chose: 0, gain: 0, gone: 0, vy: 0, fell: 0 });
const eggs = hotseat.players.map((p, i) => mk(p, i));
/** When nobody is here, some eggs of the house play it. They finish their question and go once somebody is. */
const house = ["#ffb347", "#8ad4c4", "#f49ac1", "#b8a5f0", "#f7e08a"].map((c, i) => { const e = mk(null, i + 9); (e.color = c), (e.bot = true); return e; });
const inIt = () => [...eggs, ...house].filter((e) => e.st !== "off"), people = () => eggs.filter((e) => e.st !== "off" && !e.gone);
const slot = (e) => { const all = inIt().filter((o) => o.on === e.on && !o.gone && o.st !== "fall" && o.st !== "bob"), i = all.indexOf(e), n = all.length, cx = e.on < 0 ? WAIT : DOORS[e.on], two = n > (e.on < 0 ? 2 : 4), row = two && i % 2, per = two ? Math.ceil(n / 2) : n, at = two ? i >> 1 : i, step = min(58, ((e.on < 0 ? WHALF : HALF) * 2 - 34) / max(1, per)); return [cx + (at - (per - 1) / 2) * step + (row ? step * 0.32 : 0), two ? (row ? 432 : 410) : 422]; };
const enter = (e) => { const s = e.score, h = e.hat; Object.assign(e, { on: -1, st: "drop", x: WAIT + any(-40, 40), y: 420, z: 460 + any(0, 90), vy: 0, squash: 0, tilt: 0, mood: "calm", deep: false, gone: 0, chose: 0, crown: false, score: e.bot ? 0 : s, hat: h }); };
hotseat.on("join", (p) => { const e = eggs[p.n]; if (e.name !== p.name) (e.score = 0), (e.hat = 0); (e.name = p.name), (e.color = p.color), enter(e), sfx.hello(p.n); if (p.name && phase !== "end") head(); });
hotseat.on("leave", (p) => { const e = eggs[p.n]; if (e.st !== "off") (e.gone = 1), leap(e); });
const leap = (e) => { if (e.st === "bob") return; (e.st = "fall"), (e.vy = -260), (e.mood = "fright"); };
function pick(e, d) {
  if (d === e.on || !(phase === "ask" || phase === "pick") || !now[d] || e.gone || !["stand", "hop"].includes(e.st)) return;
  (e.on = d), (e.chose = clock), (e.st = "hop"), (e.t = 0), (e.from = [e.x, e.y, e.z]), (e.mood = "calm"), sfx.hop(DOORS[d]);
}

// ---------------------------------------------------------------- the course of it
const PICK = 11;
let phase = "ask", clock = 0, no = 0, order = [], now = [], right = 0, open = [0, 0, 0, 0, 0], shake = 0, falls = [], time = 0, lift = 0, winner = null, boardAt = 0, platesAt = 0, tickAt = 0;
const shuffle = (a) => { for (let i = a.length; i-- > 1; ) { const j = floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const blobs = [], rings = [], pops = [], paper = [];
let asked = "";
const head = () => say(`Question ${no + 1} of ${MANY}`, asked, hotseat.note.trim() || OWN?.name || (people().some((e) => e.name) ? "" : "Tap an answer to join in"));
hotseat.on("note", () => phase !== "end" && head());
function ask() {
  if (order.length === 0) order = OWN ? ASKS.map((_, i) => i).slice(0, MANY) : shuffle(ASKS.map((_, i) => i));
  const q = ASKS[order.shift()], a = shuffle(q.slice(1, 5).map((t, i) => ({ t, ok: i === 0 })));
  // Two answers stand in the middle, one on each side of whoever still waits.
  (now = a.length === 2 ? [null, ...a, null] : [...a, null, null].slice(0, 4)), (right = now.findIndex((x) => x?.ok)), (open = now.map((x) => (x ? 0 : 1)).concat(0)), (phase = "ask"), (clock = 0), (boardAt = platesAt = 0), (falls = []);
  (asked = q[0]), head(), now.forEach((x, i) => x && plate(i, LETTERS[a.indexOf(x)], x.t));
  for (const e of inIt()) (e.on = -1), (e.chose = 0), (e.gain = 0), (e.crown = false), (e.mood = "calm"), e.st === "stand" && ((e.st = "hop"), (e.t = 0), (e.from = [e.x, e.y, e.z]));
  if (people().some((e) => e.name)) house.forEach((h) => h.st !== "off" && !h.gone && ((h.gone = 1), leap(h)));
  house.forEach((h) => (h.will = [any(1.6, 8), Math.random() < 0.5 ? right : now.indexOf(a[floor(Math.random() * a.length)]), any(4, 9)]));
  sfx.ask();
}
function finish() {
  const all = inIt().filter((e) => !e.gone).sort((a, b) => b.score - a.score); winner = all[0]?.score > 0 ? all[0] : null;
  (phase = "end"), (clock = 0), (boardAt = platesAt = 0), (open = [0, 0, 0, 0, 0]);
  say(OWN?.name || "Custard Quiz", winner ? `${winner.name || "The house egg"} wins with ${winner.score}` : "Everybody is in the custard");
  LETTERS.forEach((_, i) => (all[i]?.score > 0 ? plate(i, String(i + 1), all[i].name || "House egg", `${all[i].score} points`) : plate(i, String(i + 1), "Free place")));
  now = [1, 1, 1, 1]; for (const e of all) { const i = all.indexOf(e); (e.on = e === winner ? -1 : (i - 1) % 4), (e.crown = e === winner), (e.mood = e === winner ? "glad" : "calm"); if (e.st === "stand") (e.st = "hop"), (e.t = 0), (e.from = [e.x, e.y, e.z]); }
  if (winner?.p?.name) hotseat.win(winner.p); for (const e of all) if (e.p?.name) hotseat.score(e.p, e.score); if (winner) sfx.win();
}
const splash = (x, y, n = 1) => { for (let i = 0; i < 26 * n; i++) { const a = any(-2.7, -0.44), v = any(140, 470); blobs.push({ x: x + any(-14, 14), y, vx: cos(a) * v * 0.7, vy: sin(a) * v, r: any(2.5, 9), t: 0, y1: y + any(-4, 30) }); } rings.push({ x, y: y + 6, t: 0 }), rings.push({ x, y: y + 6, t: -0.16 }); if (blobs.length > 260) blobs.splice(0, blobs.length - 260); };
function update(dt) {
  (time += dt), (clock += dt), (boardAt = min(1, boardAt + dt * 2.1)), (platesAt += dt), (shake = max(0, shake - dt * 3));
  if (!people().some((e) => e.name)) house.forEach((h, i) => h.st === "off" && enter(h));
  if (phase === "ask" && clock > 1.1) (phase = "pick"), (clock = 0), (tickAt = PICK);
  else if (phase === "pick") {
    const left = PICK - clock; if (left < 4 && Math.ceil(left) < tickAt && left > 0) (tickAt = Math.ceil(left)), sfx.tick(tickAt);
    if (left <= 0) (phase = "hold"), (clock = 0), sfx.roll();
  } else if (phase === "hold") { shake = max(shake, 0.35 + clock * 0.4); for (const e of inIt()) if (!e.gone && e.st === "stand") e.mood = "fright"; if (clock > 1.35) { (phase = "drop"), (clock = 0), (falls = shuffle([0, 1, 2, 3].filter((i) => now[i] && i !== right))); falls.unshift(4); if (!inIt().some((e) => e.on < 0 && e.st === "stand")) falls.shift(); } }
  else if (phase === "drop") {
    if (clock > 0.42 && falls.length) (clock = 0), fall(falls.shift());
    else if (!falls.length && clock > 0.5) { (phase = "cheer"), (clock = 0), sfx.right(DOORS[right]); for (const e of inIt()) if (e.on === right && !e.gone && e.st !== "fall" && e.st !== "bob") (e.gain = 50 + 10 * round((5 * clamp(PICK - e.chose, 0, PICK)) / PICK)), (e.score += e.gain), (e.mood = "glad"), pops.push({ x: e.x, y: e.y - 104, s: `+${e.gain}`, t: -Math.random() * 0.2 }); for (let i = 0; i < 40; i++) paper.push({ x: DOORS[right] + any(-90, 90), y: any(180, 250), vx: any(-60, 60), vy: any(-160, 20), a: any(0, 6), c: ["#ffd84f", "#ff8dc4", "#7fe0ff", "#fff4dc", TINT[right]][floor(any(0, 5))], t: 0 }); }
  } else if (phase === "cheer" && clock > 3.3) { no++; for (const e of inIt()) if (e.st === "bob") (e.st = "up"), (e.t = 0), (e.from = [e.x, e.y, 0]), (e.on = -1), (e.hat = min(3, e.hat + 1)), sfx.out(e.x); (phase = "back"), (clock = 0); }
  else if (phase === "back") { for (let i = 0; i < 5; i++) open[i] = max(0, open[i] - dt * 3.4); if (clock > 0.75) no >= MANY ? finish() : ask(); }
  else if (phase === "end") { if (winner && Math.random() < dt * 26 && clock < 5) paper.push({ x: any(80, 1200), y: -10, vx: any(-30, 30), vy: any(60, 150), a: any(0, 6), c: ["#ffd84f", "#ff8dc4", "#7fe0ff", "#fff4dc", "#3cc98a"][floor(any(0, 5))], t: 0 }); if (clock > 8) { (no = 0), (order = OWN ? [] : order.length < MANY ? [] : order), eggs.forEach((e) => ((e.score = 0), (e.hat = 0))), house.forEach((e) => ((e.score = 0), (e.hat = 0))), ask(); } }
  lift = lerp(lift, phase === "end" && winner ? 1 : 0, 1 - exp(-dt * 5));
  if (phase === "drop" || phase === "cheer") for (let i = 0; i < 5; i++) if (open[i] > 0 && open[i] < 1) open[i] = min(1, open[i] + dt * 5.5);
  for (const e of eggs) if (e.p.here && e.st !== "off" && e.p.hit.touch && e.p.y > 168) { const x = e.p.x, d = x < 272 ? 0 : x < 530 ? 1 : x < 750 ? -1 : x < 1008 ? 2 : 3; if (d >= 0) pick(e, d); }
  if (phase === "pick") for (const h of house) if (h.st === "stand" && !h.gone) { if (h.on < 0 && clock > h.will[0]) pick(h, h.will[1]); else if (h.on >= 0 && clock > h.will[2] && Math.random() < dt * 0.25) pick(h, floor(Math.random() * 4)); }
  for (const e of inIt()) moves(e, dt);
  for (const l of [blobs, rings, pops, paper]) for (let i = l.length; i--; ) { const o = l[i]; o.t += dt; if (l === blobs) { (o.vy += 1150 * dt), (o.x += o.vx * dt), (o.y += o.vy * dt); if (o.vy > 0 && o.y > o.y1) l.splice(i, 1); } else if (l === paper) { (o.vy = min(150, o.vy + 220 * dt)), (o.x += (o.vx + sin(o.t * 5 + o.a) * 40) * dt), (o.y += o.vy * dt); if (o.y > 640) l.splice(i, 1); } else if (o.t > (l === rings ? 1.3 : 1.5)) l.splice(i, 1); }
}
function fall(i) { (open[i] = 0.01), (shake = 0.8), sfx.door(i > 3 ? WAIT : DOORS[i]); for (const e of inIt()) if ((e.on < 0 ? 4 : e.on) === i && ["stand", "hop", "drop"].includes(e.st)) (e.st = "fall"), (e.vy = -90 - any(0, 60)), (e.z = max(0, e.z)), (e.mood = "fright"), (e.fell = any(0, 40)); }
function moves(e, dt) {
  const [tx, ty] = slot(e); e.walk = 0, (e.t += dt), (e.squash = lerp(e.squash, 0, 1 - exp(-dt * 11)));
  if (e.st === "drop") { (e.vy += 1500 * dt), (e.z -= e.vy * dt); if (e.z <= 0) { (e.z = 0), (e.st = "stand"), (e.squash = 0.34), sfx.land(e.x); if (open[4] >= 0.5) leap(e); } }
  else if (e.st === "hop") { const d = clamp(e.t / 0.44), k = smooth(d); (e.x = lerp(e.from[0], tx, k)), (e.y = lerp(e.from[1], ty, k)), (e.z = lerp(e.from[2], 0, k) + sin(d * PI) * (26 + min(80, abs(tx - e.from[0]) * 0.28))), (e.tilt = clamp((tx - e.from[0]) / 700, -0.3, 0.3) * sin(d * PI)), (e.look = tx > e.from[0] ? 1 : 0); if (d >= 1) (e.st = "stand"), (e.z = 0), (e.tilt = 0), (e.squash = 0.26), sfx.land(e.x); }
  else if (e.st === "stand") { const dx = tx - e.x, dy = ty - e.y; if (hypot(dx, dy) > 1.5) (e.walk = 1), (e.x += clamp(dx, -160 * dt, 160 * dt)), (e.y += clamp(dy, -90 * dt, 90 * dt)), (e.look = lerp(e.look, dx > 0 ? 1 : 0, 0.2)); else e.look = lerp(e.look, 0.5 + 0.5 * sin(time * 0.9 + e.k * 3), 0.06); if (e.mood === "glad") e.z = abs(sin(time * 7.5 + e.k)) * 22; else e.z = max(0, e.z - 200 * dt); if (e.mood !== "glad" && phase === "pick" && e.on < 0 && PICK - clock < 4) e.mood = "sad"; }
  else if (e.st === "fall") { (e.vy += 1500 * dt), (e.y += e.vy * dt), (e.tilt = sin(time * 14 + e.k) * 0.3); const at = 598 + e.fell; if (e.y > at && e.vy > 0) { (e.y = at), (e.st = "bob"), (e.t = 0), (e.deep = true), (e.tilt = 0), splash(e.x, at), sfx.splat(e.x); (e.hat = max(e.hat, 1)); } }
  else if (e.st === "bob") { const k = min(1, e.t * 1.6); (e.z = -34 + 26 * smooth(k) + sin(time * 3 + e.k) * 3), (e.tilt = sin(time * 2.2 + e.k) * 0.12), (e.mood = e.t < 0.9 ? "fright" : "sad"); if (e.gone && e.t > 1.2) (e.st = "off"), (e.gone = 0), (e.deep = false); }
  else if (e.st === "up") { const d = clamp(e.t / 0.62), k = smooth(d); (e.deep = d < 0.12), (e.x = lerp(e.from[0], tx, k)), (e.y = lerp(e.from[1], ty, k)), (e.z = sin(d * PI) * 150), (e.tilt = -sin(d * PI) * 0.4), (e.mood = "calm"); if (d >= 1) (e.st = "stand"), (e.z = 0), (e.tilt = 0), (e.squash = 0.3), sfx.land(e.x); }
}

// ---------------------------------------------------------------- how it looks
const tags = new Map();
function tag(e) {
  const key = e.name + e.color; let t = tags.get(key);
  if (!t) { if (tags.size > 60) tags.clear(); X.font = FONT(19); const s = fit(X, e.name, 130), w = Math.ceil(X.measureText(s).width) + 20, [c, g] = sheet(w + 4, 32), l = rgb(shade(e.color).base).reduce((a, v, i) => a + v * [0.3, 0.59, 0.11][i], 0); box(g, "rgba(30,6,40,.45)", 2, 4, w, 27, 9), box(g, shade(e.color).base, 0, 0, w, 27, 9), box(g, "rgba(255,255,255,.25)", 5, 2, w - 10, 2.6, 1.3), (g.font = FONT(19)), (g.textBaseline = "alphabetic"), (g.fillStyle = l > 150 ? PLUM : "#fff"), g.fillText(s, 10, 20), tags.set(key, (t = c)); }
  return t;
}
function door(i, sx) {
  const cx = i > 3 ? WAIT : DOORS[i], half = i > 3 ? WHALF : HALF, o = open[i], y = D0 - (i > 3 ? lift * 52 : 0);
  if (i > 3 && lift > 0.01) box(X, "#3a1a44", cx - 46, y + 60, 92, 60 * lift + 8, 4), box(X, "#8a5a92", cx - 46, y + 60, 92, 5, 2);
  if (o <= 0) return X.drawImage(doorPics[i], cx - half - 10 + sx, y - 4);
  const a = o * 1.75, f = D0 + cos(a) * 50 + sin(a) * 104, w = half + sin(a) * 6; poly(X, mix("#e2a06c", "#5a2440", min(1, o * 1.1)), cx - half + 9, D0, cx + half - 9, D0, cx + w, f, cx - w, f), poly(X, "rgba(40,8,40,.28)", cx - half + 9, D0, cx + half - 9, D0, cx + half - 6, D0 + 14, cx - half + 6, D0 + 14), box(X, "#8d4a33", cx - w, f - 2, w * 2, 8, 2); for (let k = 1; k < 7; k++) line(X, "rgba(60,16,40,.4)", 1.6, lerp(cx - half + 9, cx + half - 9, k / 7), D0 + 2, lerp(cx - w, cx + w, k / 7), f - 3);
}
function draw() {
  X.drawImage(hall, 0, 0);
  const s = shake ? sin(time * 74) * 2.4 * shake : 0, all = inIt(), wet = all.filter((e) => e.st === "bob" || (e.st === "fall" && e.y > 520) || (e.st === "up" && e.t < 0.2));
  if (phase === "cheer" || (phase === "back" && clock < 0.3)) (X.globalAlpha = phase === "cheer" ? clamp(clock * 5) * (0.86 + 0.14 * sin(time * 12)) : 1 - clock / 0.3), X.drawImage(glow, DOORS[right] - 130, 168), (X.globalAlpha = 1);
  // On the custard: what has been stirred up, and what blows a bubble now and then.
  for (let i = 0; i < 7; i++) { const t = (time * 0.24 + i * 0.37) % 1, x = 90 + ((i * 397 + floor(time * 0.24 + i * 0.37) * 211) % 1100), y = 584 + (i % 4) * 16, r = 13 * smooth(t * 1.3); if (t < 0.86) dot(X, "rgba(214,130,20,.5)", x, y + 2, r * 1.3, r * 0.5), dot(X, "#ffd968", x, y - r * 0.3, r, r * 0.8), dot(X, "#fff6cc", x - r * 0.35, y - r * 0.6, r * 0.24, r * 0.17); else rings.length < 30 && t < 0.9 && (X.strokeStyle = "rgba(255,246,200,.7)", (X.lineWidth = 2.4), X.beginPath(), X.ellipse(x, y, 13 + (t - 0.86) * 160, 5 + (t - 0.86) * 60, 0, 0, TAU), X.stroke()); }
  for (const r of rings) if (r.t > 0) { const k = r.t / 1.3; (X.globalAlpha = 1 - k), (X.strokeStyle = "#fff3b4"), (X.lineWidth = 5 * (1 - k) + 1), X.beginPath(), X.ellipse(r.x, r.y, 24 + k * 110, 9 + k * 36, 0, 0, TAU), X.stroke(), (X.globalAlpha = 1); }
  for (const e of wet.sort((a, b) => a.y - b.y)) { if (e.st === "bob") { X.save(), X.beginPath(), X.rect(e.x - 70, e.y - 150, 140, 150), X.clip(), egg(e, e.x, e.y - e.z + 14), X.restore(), dot(X, DEEP, e.x, e.y + 1, 40, 10), dot(X, YOLK, e.x, e.y + 3.5, 41, 10), dot(X, "#fff0ae", e.x - 14, e.y + 3, 11, 2.4); } else egg(e, e.x, e.y - e.z); }
  for (const i of [0, 1, 2, 3, 4]) door(i, s);
  const dry = all.filter((e) => !wet.includes(e)).sort((a, b) => a.y - b.y);
  for (const e of dry) if (e.st !== "fall" && e.st !== "up") { const up = e.on < 0 && e.st === "stand" ? lift * 52 : 0, k = clamp(1 - e.z / 160); dot(X, `rgba(60,16,40,${0.34 * k})`, e.x + s, e.y - up + 1, 25 * k + 3, 7 * k + 1); }
  for (const e of dry) egg(e, e.x + (e.st === "stand" ? s : 0), e.y - e.z - (e.on < 0 && e.st === "stand" ? lift * 52 : 0));
  for (const b of blobs) dot(X, DEEP, b.x + 1, b.y + 1.5, b.r), dot(X, YOLK, b.x, b.y, b.r * 0.92), b.r > 5 && dot(X, "#fff2b8", b.x - b.r * 0.3, b.y - b.r * 0.35, b.r * 0.25);
  X.drawImage(front, 0, 540);
  // The board comes down, then the answers one after the other.
  const by = lerp(-190, 6, back(boardAt)); X.drawImage(board, 70, by);
  if (phase === "pick" || phase === "ask") { const left = phase === "ask" ? 1 : clamp(1 - clock / PICK), hot = left < 0.36; box(X, "#f3d6b4", 106, by + 131, 1068, 9, 4.5), left > 0.01 && box(X, hot ? "#ff5a4a" : "#f4a72c", 106, by + 131, 1068 * left, 9, 4.5), left > 0.02 && box(X, "rgba(255,255,255,.5)", 110, by + 132.5, 1068 * left - 8, 2.4, 1.2); }
  now.forEach((has, i) => { if (!has) return; const t = platesAt - 0.25 - i * 0.11; if (t <= 0) return; const lost = open[i] > 0 && phase !== "ask" && phase !== "pick" && phase !== "end"; X.globalAlpha = lost ? 0.45 : 1, X.drawImage(plates[i][0], DOORS[i] - 117, lerp(-60, 156, back(t * 2.6)) + (phase === "cheer" && i === right ? -abs(sin(time * 7)) * 5 : 0)), (X.globalAlpha = 1); });
  if (phase === "pick" || phase === "hold") { const n = Math.ceil(PICK - clock), hot = phase === "pick" && n < 4, r = 40 + (hot ? 5 * (1 - ((PICK - clock) % 1)) : 0); dot(X, "rgba(20,4,30,.42)", 645, 219, r + 5), dot(X, "#b8502f", 640, 213, r + 5), dot(X, "#ff9a62", 640, 211, r + 4), dot(X, hot ? "#ff5a4a" : CREAM, 640, 211, r - 2), (X.font = FONT(44)), (X.textAlign = "center"), (X.textBaseline = "alphabetic"), (X.fillStyle = hot ? "#fff" : PLUM), X.fillText(phase === "hold" ? "!" : String(max(1, n)), 640, 227), (X.textAlign = "left"); }
  // Names: none lies on another.
  const laid = []; for (const e of [...all].sort((a, b) => b.y - a.y || a.x - b.x)) { if (!e.name || e.gone) continue; const t = tag(e), up = e.on < 0 && e.st === "stand" ? lift * 52 : 0, w = t.width; let x = clamp(e.x - w / 2, 34, W - 34 - w), y = e.y - e.z - up - (e.crown ? 138 : 117) + (e.st === "bob" ? 22 : 0) - (e.mood === "glad" ? -e.z * 0.7 : 0);
    const clash = (x, y) => laid.some((o) => x < o[0] + o[2] + 3 && o[0] < x + w + 3 && abs(o[1] - y) < 27);
    // Whoever still waits stands close together, right under the clock: their names go beside each other, and then under the boards.
    if (e.on < 0 && !lift && (e.st === "stand" || e.st === "drop")) { const at = []; for (const r of [y, y - 28, y - 56, 466, 494, 522]) if (r >= 258) for (const c of [x, 638 - w, 642]) at.push([c, r, hypot(c - x, (r - y) * (r > 460 ? 1.6 : 1))]); at.sort((a, b) => a[2] - b[2]); [x, y] = at.find(([c, r]) => !clash(c, r)) ?? [x, y]; }
    else for (let n = 0; n < 6 && clash(x, y); n++) y -= 28;
    laid.push([x, y, w]), X.drawImage(t, x, y); }
  for (const p of pops) if (p.t > 0) { const k = clamp(p.t / 0.25), y = p.y - 40 - 30 * smooth(p.t / 1.2); (X.globalAlpha = clamp((1.5 - p.t) * 3)), (X.font = FONT(round(lerp(18, 34, back(k))))), (X.textAlign = "center"), (X.textBaseline = "alphabetic"), (X.lineJoin = "round"), (X.lineWidth = 8), (X.strokeStyle = PLUM), X.strokeText(p.s, p.x, y), (X.fillStyle = "#ffe066"), X.fillText(p.s, p.x, y), (X.textAlign = "left"), (X.globalAlpha = 1); }
  for (const p of paper) { const k = cos(p.t * 7 + p.a), w = 9, h = 6 * abs(k) + 1.5; (X.fillStyle = p.c), X.fillRect(p.x - w / 2, p.y - h / 2, w, h); }
}

// ---------------------------------------------------------------- how it sounds
const AC = new AudioContext(), out = AC.createGain(), noise = AC.createBuffer(1, 48000, 48000); { (out.gain.value = 0.85), out.connect(AC.destination); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
const hz = (n) => 440 * 2 ** ((n - 69) / 12), side = (x) => { const p = AC.createStereoPanner(); (p.pan.value = clamp((x - 640) / 900, -0.6, 0.6)), p.connect(out); return p; };
const tone = (type, f, f2, len, vol, at = 0, x = 640) => { const t = AC.currentTime + at, o = AC.createOscillator(), g = AC.createGain(); (o.type = type), o.frequency.setValueAtTime(f, t), f2 !== f && o.frequency.exponentialRampToValueAtTime(f2, t + len), g.gain.setValueAtTime(0, t), g.gain.linearRampToValueAtTime(vol, t + 0.005), g.gain.exponentialRampToValueAtTime(0.0005, t + len), o.connect(g), g.connect(side(x)), o.start(t), o.stop(t + len + 0.02); };
const hiss = (type, f, q, len, vol, at = 0, x = 640) => { const t = AC.currentTime + at, s = AC.createBufferSource(), b = AC.createBiquadFilter(), g = AC.createGain(); (s.buffer = noise), (s.loop = true), (b.type = type), (b.frequency.value = f), (b.Q.value = q), g.gain.setValueAtTime(vol, t), g.gain.exponentialRampToValueAtTime(0.0005, t + len), s.connect(b), b.connect(g), g.connect(side(x)), s.start(t, Math.random() * 0.8), s.stop(t + len + 0.02); };
const wood = (n, vol, at = 0, x = 640) => (tone("sine", hz(n), hz(n), 0.42, vol, at, x), tone("sine", hz(n) * 3.93, hz(n) * 3.93, 0.09, vol * 0.4, at, x), tone("triangle", hz(n) * 0.5, hz(n) * 0.5, 0.12, vol * 0.25, at, x));
let hush = 0;
const sfx = {
  hello: (n) => { if (AC.currentTime < hush) return; (hush = AC.currentTime + 0.4), wood(72 + [0, 2, 4, 5, 7, 9, 11, 12][n], 0.16), wood(79, 0.12, 0.09); },
  ask: () => [64, 67, 71, 76].forEach((n, i) => wood(n, 0.15, 0.25 + i * 0.11, DOORS[i])),
  hop: (x) => tone("sine", 260, 620, 0.16, 0.11, 0, x), land: (x) => (tone("sine", 150, 70, 0.1, 0.16, 0, x), hiss("lowpass", 900, 0.6, 0.05, 0.08, 0, x)),
  tick: (n) => (wood(n < 2 ? 88 : 84, 0.17), hiss("highpass", 5000, 0.7, 0.03, 0.06)),
  roll: () => { for (let i = 0; i < 30; i++) hiss("bandpass", 240 + (i % 2) * 40, 1.4, 0.07, 0.16 + i * 0.007, i * 0.045), hiss("highpass", 4200, 0.6, 0.03, 0.02 + i * 0.001, i * 0.045); },
  door: (x) => (tone("sine", 190, 52, 0.24, 0.42, 0, x), hiss("bandpass", 700, 0.9, 0.12, 0.34, 0, x), tone("triangle", 940, 420, 0.24, 0.05, 0.02, x)),
  splat: (x) => (hiss("lowpass", 760, 1.4, 0.34, 0.5, 0, x), tone("sine", 210, 58, 0.26, 0.4, 0, x), [0.12, 0.2, 0.29].forEach((t) => tone("sine", any(280, 420), any(620, 900), 0.06, 0.09, t, x))),
  out: (x) => (tone("sine", 160, 520, 0.2, 0.16, 0, x), hiss("bandpass", 900, 0.8, 0.16, 0.12, 0, x)),
  right: (x) => { [67, 71, 74, 79].forEach((n, i) => wood(n, 0.17, i * 0.07, x)), hiss("highpass", 6000, 0.7, 0.7, 0.05, 0.2); },
  win: () => [[0, 67], [0.14, 67], [0.28, 71], [0.42, 74], [0.42, 62], [0.7, 71], [0.84, 74], [0.84, 79], [0.84, 55], [1.2, 83], [1.2, 79]].forEach(([t, n]) => (wood(n, 0.16, t), tone("sawtooth", hz(n - 12), hz(n - 12), 0.3, 0.018, t))),
};
const BASS = [43, 0, 50, 0, 43, 47, 50, 0, 40, 0, 47, 0, 40, 43, 47, 0, 45, 0, 52, 0, 45, 48, 52, 0, 38, 0, 45, 0, 38, 42, 45, 48], TOP = [0, 74, 0, 71, 0, 0, 67, 0, 0, 71, 0, 67, 0, 0, 64, 0, 0, 72, 0, 69, 0, 0, 76, 0, 0, 69, 0, 72, 0, 74, 0, 0];
let step = 0, nextAt = 0.4;
function music() {
  while (nextAt < AC.currentTime + 0.1) { const at = nextAt - AC.currentTime, i = step % 32, quick = phase === "pick" && PICK - clock < 4; if (phase !== "hold" && phase !== "drop" && phase !== "end") { if (BASS[i]) tone("triangle", hz(BASS[i]), hz(BASS[i]), 0.26, 0.13, at, 560); if (TOP[i] && phase !== "ask") wood(TOP[i], 0.045, at, 760); hiss("highpass", 7000, 0.7, 0.035, i % 4 === 2 ? 0.045 : 0.018, at, 720); } step++, (nextAt += quick ? 0.128 : 0.168); }
}

// ---------------------------------------------------------------- go
order = OWN ? [] : shuffle(ASKS.map((_, i) => i)), ask();
for (const e of eggs) if (e.p.here && e.p.name) (e.name = e.p.name), (e.color = e.p.color), enter(e);
let was = 0;
const frame = (t) => { requestAnimationFrame(frame); const dt = clamp((t - was) / 1000, 0, 0.06); (was = t), update(dt), music(), draw(); };
requestAnimationFrame(frame);
