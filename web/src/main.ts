import { Arrows, cursor } from "./arrows.ts";
import { onPage, onPane } from "./bend.ts";
import { blend, OURS, rgb, shine, type Rgb } from "./colours.ts";
import { Desk } from "./desk.ts";
import { Cast } from "./cast.ts";
import { doings } from "./crowd.ts";
import { Hands } from "./hands.ts";
import * as onair from "./onair.ts";
import { generate } from "lean-qr";
import { FULL, kept, Live, SMALL, lasts, placesLeft, type Hand, type Person, type Place, type RoomState } from "./live.ts";
import type { Screenful } from "./pane.ts";
import { behind, clock, follow, cornerOf, glide, inside, middle, Motion, shadowOf, shelf, WIDE, type Rect } from "./panes.ts";
import { GLASS, MOVES, SCREEN } from "./picture.ts";
import { caps, Pad, writing } from "./pads.ts";
import { Plain } from "./plain.ts";
import { Pov } from "./pov.ts";
import { el, Shelf } from "./shelf.ts";
import { Site } from "./site.ts";
import { Stage, type Painter } from "./stage.ts";
import { inApp, money, pay, wallets, type Purse } from "./till.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const root = document.documentElement;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const still = () => calm.matches;
const now = () => performance.now();
const NAME = document.title;
/** What the stream in the picture is called, on the front page. */
const TITLE = "Can my chat beat me?";
/** The picture somebody streams: this page with nothing around it. Drawn as if it were this wide, and then made as large as it is,
 *  so that names can be read on a stream. */
const CAST = /\/view\/[\w-]+\/?$/i.test(location.pathname);
/** The page for OBS is thought out on one picture, and made as large as the window. */
const zoom = () => (CAST ? Math.min(innerWidth / onair.WIDTH, innerHeight / onair.HEIGHT) : 1);
const castAt = (r: Rect): Rect => ({ ...r, x: r.x + (W - onair.WIDTH) / 2, y: r.y + (H - onair.HEIGHT) / 2 });

// ---- panes ----

class Pane extends Motion {
  sid: number;
  place = 0;
  full: Screenful | undefined;
  small: Screenful | undefined;
  /** What it showed at the instant it was copied, until its own picture arrives. */
  born: Screenful | undefined;
  leaving = 0;
  /** When whoever has this copy came in. */
  camein = 0;

  constructor(sid: number, rect: Rect, colour: string) {
    super(rect, colour, now, still);
    this.sid = sid;
  }
  get screen(): Screenful | undefined {
    return this.full?.ready ? this.full : this.small?.ready ? this.small : this.born?.ready ? this.born : undefined;
  }
  forget(): void {
    for (const s of new Set([this.full, this.small])) s?.drop();
  }
}

// ---- where things go ----

let W = innerWidth / zoom();
let H = innerHeight / zoom();
const tall = () => W / H <= 0.9 || (W <= 760 && W / H <= 1.25);
/** The dock, and the air around it. */
const DOCK = 96;

/** Where the big words, the sentence and the buttons under them end. The computer begins there. */
let words = 280;
const dockHigh = () => (W >= 1680 && H >= 940 ? 54 : 48);
function measure(): void {
  // They slide a little when they come and go. Where they stand is what counts.
  const top = $("top");
  const under = top.offsetTop + top.offsetHeight + (tall() ? 18 : H <= 720 ? 14 : 20);
  root.style.setProperty("--dock", `${under}px`);
  // With nothing to press, the picture takes that place too.
  words = [...$("dock").children].some((x) => !x.hasAttribute("hidden")) ? under + dockHigh() : under - 14;
}
/** The computer in the picture, as large as leaves the head of whoever sits at it on the page. */
function atFront(): Rect {
  const { box, top } = SCREEN;
  const from = words + (tall() ? 26 : Math.min(40, H * 0.035));
  const s = tall()
    ? Math.min((W * 1.16) / GLASS.box.w, Math.max(W / GLASS.box.w, (H - from) / 980))
    : Math.max(0.36, Math.min((W * 1.16) / 1536, (H - from) / 890));
  const mid = 757;
  // On a phone it stands on the lower edge, however much room is left above it.
  const at = tall() ? Math.max(from, H - (1010 - top) * s) : from;
  return { x: W / 2 - (mid - box.x) * s, y: at - (top - box.y) * s, w: box.w * s, h: box.h * s };
}
/** What a stream shows: the computer, who plays under it, and the challenge above it if there is one. */
const atCast = (): Rect => castAt(onair.GLASS);
/** Where the glass stands on the streamer's own desk, for the window as it is. */
let resting: Rect = { x: 0, y: 0, w: 16, h: 9 };
const atDesk = (): Rect => (desk.near ? pov.towards(desk.near) : resting);
/** While somebody works in it, it has the page. */
function upClose(): Rect {
  if (tall()) {
    const w = Math.min(W - 12, (H - DOCK - 120) * WIDE);
    return middle(w, W / 2, Math.min(H * 0.4, H - DOCK - 60 - w / WIDE / 2));
  }
  // A phone on its side has no height to give away. Its button goes to the corner, and the thumbs have the two sides.
  if (H <= 500) return inside({ x: 20, y: 10, w: W - 40, h: H - 10 - (thumbs() ? 34 : 66) });
  return inside({ x: 20, y: 16, w: W - 40, h: H - 16 - DOCK - 8 });
}
/** Under each copy: whose it is, how long is left, and a button. */
const FOOT = 58;
/** On a phone the copies need the height, or no name fits under them. */
const FOOT_TALL = 50;
/** A game for a controller, on glass: both thumbs are on the page. */
const thumbs = () => !!room?.program.with?.includes("pad") && matchMedia("(hover: none)").matches;
const big_ = (w: number) => w >= (tall() ? 240 : 420);
/** One too small for a line of time has its name closer. */
const small_ = (w: number) => w < 150;
const underneath = (w: number) => (big_(w) ? (tall() ? 34 : 38) : small_(w) ? 26 : tall() ? 32 : 28);
function wall(n: number, mine: number): Rect[] {
  if (CAST) return onair.many(n, false).map(castAt);
  let k = 0;
  const camera = 0;
  if (tall()) {
    // Two beside each other, so that a name and its buttons fit under each. When there are too many for that, as large as they can be.
    const two = (many: number, y: number, h: number) => {
      const by = (cols: number, foot: number) => shelf(many, { x: 14, y, w: W - 28, h }, 12, foot, cols);
      const wide = by(many > 1 || mine >= 0 ? 2 : 1, FOOT_TALL);
      return !wide.length || !small_(wide[0]!.w) ? wide : [by(2, 46), by(3, 46)].reduce((a, b) => (b[0]!.w > a[0]!.w - 4 ? b : a));
    };
    if (mine < 0 || n === 1) return two(n, 100, H - 120);
    if (thumbs()) {
      // Two thumbs need the lower half. So the others are a strip of small ones under ours, and ours is as large as that leaves it.
      const each = Math.min(120, (W - 28 - 8 * (n - 2)) / (n - 1));
      const strip = each / WIDE + 26;
      const start = room!.program.labels && !room!.program.labels.start && !room!.program.labels.select ? 0 : 46;
      const ours = middle(Math.max(200, Math.min(W - 28, (H - 94 - 52 - strip - Math.min(W * 0.43, 190) - 32 - start) * WIDE)), W / 2, 0);
      ours.y = 94;
      const from = (W - each * (n - 1) - 8 * (n - 2)) / 2;
      return Array.from({ length: n }, (_, i) => (i === mine ? ours : { x: from + (each + 8) * k++, y: ours.y + ours.h + 52, w: each, h: each / WIDE }));
    }
    const big = middle(W - 28, W / 2, 94 + (W - 28) / WIDE / 2);
    const top = big.y + big.h + FOOT_TALL + 11;
    const rest = two(n - 1, top, Math.max(80, H - top - 16));
    // They begin right under ours, and what is left over is at the end.
    const up = Math.min(...rest.map((q) => q.y)) - top;
    return Array.from({ length: n }, (_, i) => (i === mine ? big : { ...rest[k]!, y: rest[k++]!.y - up }));
  }
  if (mine < 0 || n === 1) return shelf(n, { x: 24, y: 62, w: W - 48, h: H - 82 - camera }, 24, FOOT);
  // Ours has the page, the others stand in a column beside it, or in two when there are many.
  const foot = room?.round?.by === live.me ? 54 : 42;
  const size = (cols: number) => Math.min((W * (cols === 2 ? 0.32 : 0.25) - 14 * (cols - 1)) / cols, ((H - 40) / Math.ceil((n - 1) / cols) - foot) * WIDE);
  const cols = n > 6 || small_(size(1)) ? 2 : 1;
  const rows = Math.ceil((n - 1) / cols);
  const side = size(cols);
  const wide = side * cols + 14 * (cols - 1);
  const from = (y: number) => ({ ...inside({ x: 24, y, w: W - wide - 72, h: H - y - 20 - FOOT - camera }), x: 24 });
  // In a low window it would lie over the sentence at the top.
  const big = from(20).y < 62 ? from(62) : from(20);
  const top = (H - (side / WIDE + foot) * rows) / 2;
  return Array.from({ length: n }, (_, i) => {
    if (i === mine) return big;
    const at = k++;
    return { x: W - wide - 24 + (at % cols) * (side + 14), y: top + (side / WIDE + foot) * Math.floor(at / cols), w: side, h: side / WIDE };
  });
}

// ---- the room ----

/** ?plain shows what a browser without a graphics card gets. */
const stage: Painter = (new URLSearchParams(location.search).has("plain") ? undefined : Stage.open($<HTMLCanvasElement>("stage"))) ?? plain();
function plain(): Painter {
  // A canvas that was tried for one kind of drawing cannot be used for another.
  const fresh = $("stage").cloneNode() as HTMLCanvasElement;
  $("stage").replaceWith(fresh);
  return new Plain(fresh);
}
const over = new Arrows($<HTMLCanvasElement>("over"));
const pov = new Pov($("pov"));
const wallOf: Pane[] = [];
let main: Pane | undefined;
let room: RoomState | undefined;
let ready = false;
let lost = false;
/** Why there is no room to be in, if there is none. */
let vacant: "nobody" | "full" | "removed" | undefined;
/** The newest picture of each screen nobody has told us about yet. A still screen sends one and no more, so none may be lost. */
const early = new Map<string, { sid: number; layer: number; frame: VideoFrame; at: number }>();
const others = new Map<number, Hand & { sx: number; sy: number; seen: number; moved: number }>();
/** Ours. */
const me = { x: -100, y: -100, down: false, here: false, touch: false, busy: false };
let holding: { c: Pane } | undefined;
let lastHolder = 0;
/** The streamer came closer to their own computer, for programs with small print. */
let closer = false;

const person = (n: number | undefined): Person | undefined => room?.people.find((p) => p.n === n);
const mine = () => room !== undefined && live.me !== 0;
const self = () => person(live.me);
/** Is this computer ours? */
const isOwner = () => mine() && room!.owner === live.me;
/** A room that is not open shows a stranger nothing. */
const shut = () => !!room?.den && !room.den.open && !isOwner();
/** May we ask for the mouse here, by pressing the screen? */
const askable = () => !!room && !CAST && !vacant && !room.round && !isOwner() && !shut() && !joined() && !room.line.includes(live.me) && (!room.den || !costs(room.den) || called());
const called = () => mine() && room!.seat.state === "called" && room!.seat.who === live.me;
const held = () => mine() && !room!.round && room!.seat.state === "held" && room!.seat.who === live.me;
/** In a game that several play at once: we have one of the controllers. */
const joined = () => mine() && !!room!.pads?.includes(live.me);
const together = () => (room?.program.players ?? 1) > 1;
const seatAt = (): Place | undefined => (mine() ? room!.round?.places.find((p) => p.who === live.me && p.state === "live") : undefined);
/** Where on a pane a place on the page is, 0 to 1 across and down, and whether it is on it. */
const spot = (c: Pane): { x: number; y: number } => {
  const [x, y] = onPane(c.rect, c.bend, me.x, me.y);
  return { x, y };
};
const on = (c: Pane): boolean => {
  const s = spot(c);
  return s.x >= 0 && s.y >= 0 && s.x <= 1 && s.y <= 1;
};
/** And inside of it, whatever happens. */
const onto = (v: number) => Math.min(1, Math.max(0, v));
/** The computer our hand works in right now. */
function ours(): Pane | undefined {
  if (held() || joined() || (isOwner() && !room!.round && !together() && room!.seat.state !== "held")) return main;
  const s = room?.round?.state === "trying" ? seatAt() : undefined;
  return s && wallOf.find((c) => c.sid === s.sid);
}

const live = new Live({
  room: heard,
  picture: pictured,
  hands(list) {
    for (const h of list) {
      if (h.n === live.me) continue;
      const o = others.get(h.n);
      const moved = o && o.x === h.x && o.y === h.y && o.down === h.down ? o.moved : now();
      if (o) Object.assign(o, h, { moved });
      else others.set(h.n, { ...h, sx: h.x, sy: h.y, seen: 0, moved });
    }
    wake();
  },
  line(up) {
    if (up) first("line");
    lost = !up;
    if (live.resting) others.clear();
    arrange();
    dress();
  },
  removed(why) {
    lost = true;
    vacant = why;
    room = undefined;
    // Whatever was going on is over.
    closer = false;
    holding = undefined;
    me.down = false;
    others.clear();
    wished = -1e9;
    for (const c of wallOf.splice(0)) c.forget();
    if (main) main.wanted = 0;
    arrange();
    dress();
    nobody();
  },
  said: tell,
  key: (k) => desk.key(k),
  look: () => desk.look(),
  mine: (m) => {
    // Money that just came in is worth a word, whatever they are doing.
    const more = m.earned.cents - (desk.mine?.earned.cents ?? m.earned.cents);
    if (more > 0) tell(`${money(more)} just came in, straight to your wallet`);
    desk.own(m);
  },
  shelf: () => void shelf_.load(),
  won: cheer,
});

/** When each thing was first here, for anybody measuring. */
const first = (what: string): void => void (performance.getEntriesByName(what).length || performance.mark(what));

function pictured(sid: number, layer: number, frame: VideoFrame): void {
  const all = ready ? [main, ...wallOf].filter((c) => c?.sid === sid) : [];
  if (!all.length) {
    const k = `${sid}:${layer}`;
    early.get(k)?.frame.close();
    early.set(k, { sid, layer, frame, at: performance.now() });
    setTimeout(shown, 8_100);
    return;
  }
  for (const c of all) {
    const s = layer === FULL ? (c!.full ??= stage.screenful()) : (c!.small ??= stage.screenful());
    s.put(frame);
    if ((layer === FULL || c === main) && c!.wanted === 0 && !c!.leaving) c!.wanted = 1;
    if (c === main) first("picture");
    if (layer === SMALL && c!.full?.ready && seatAt()?.sid !== sid && c !== main) (c!.full.drop(), (c!.full = undefined));
  }
  frame.close();
  wake();
}

/** Pictures that came before their screen did. What nobody has asked for in eight seconds is thrown away. */
function shown(): void {
  for (const [k, p] of early) {
    const here = ready && [main, ...wallOf].some((c) => c?.sid === p.sid);
    if (!here && performance.now() - p.at < 8_000) continue;
    early.delete(k);
    if (here) pictured(p.sid, p.layer, p.frame);
    else p.frame.close();
  }
}

function heard(r: RoomState): void {
  const before = room;
  room = r;
  if (!ready) return;
  // Whoever is about to play already lights the room.
  const colour = (r.seat.state === "called" && !r.round && r.people.find((p) => p.n === r.seat.who)?.colour) || r.warm.colour;
  if (!main) return;
  // One becomes many.
  if (r.round && !before?.round) {
    wallOf.forEach((c) => c.forget());
    wallOf.length = 0;
  }
  if (r.round) {
    if (!wallOf.length && r.round.places.length) {
      for (const p of r.round.places) {
        const c = new Pane(0, main.rect, main.colour);
        c.put(main.rect, main.bend);
        c.place = p.n;
        c.born = main.full?.ready ? main.full : main.small;
        c.power = c.wanted = 1;
        wallOf.push(c);
      }
      main.wanted = 1;
    }
    for (const p of r.round.places) {
      const c = wallOf[p.n - 1];
      if (!c) continue;
      c.sid = p.sid;
      c.wanted = p.state === "lost" ? 0 : 1;
      const who = person(p.who);
      if (who) c.paint(who.colour);
      c.here = p.shown ? 1 : 0;
      if (!before?.round) c.seen = c.here;
      if (who && !c.camein && p.state === "live") c.camein = now() + (p.who === live.me ? 0 : 60 * p.n);
      if (!who) c.camein = 0;
    }
  } else if (before?.round) {
    const won = wallOf.find((c) => c.sid && c.sid === r.main);
    if (won) {
      const old = main;
      main = won;
      main.dimTo = 0;
      wallOf.splice(wallOf.indexOf(won), 1);
      if (old !== won) old.forget();
      main.born = undefined;
    }
    // The one that was kept comes forward, and the others go in behind it. Many become one again.
    for (const c of wallOf) (c.leaving = now()), (c.dimTo = 1);
    // What stands beside it waits until they are out of the way.
    document.body.dataset.after = "";
    setTimeout(() => delete document.body.dataset.after, 900);
  }
  if (main.sid !== r.main && !r.round) {
    main.sid = r.main; // started over: the same computer, with a fresh picture on its way
    main.full?.drop();
    main.small?.drop();
    main.full = main.small = undefined;
    main.power = 0;
  }
  shown();
  if (shut() || (!r.up && !r.round && !main.screen)) main.wanted = 0;
  else if (main.full?.ready || main.small?.ready) main.wanted = 1;
  main.paint(colour);

  // The seat changes hands.
  const holder = r.seat.state === "held" ? r.seat.who! : 0;
  if (holder && holder !== lastHolder && holder !== live.me) {
    const o = others.get(holder);
    main.splash(o ? onto(o.x) : 0.8, o ? onto(o.y) : 0.8);
  }
  lastHolder = holder;
  if (holding && holding.c !== ours()) {
    holding = undefined;
    me.down = false;
  }
  for (const n of others.keys()) if (!person(n)) others.delete(n);
  // Pressing the button is being there: if it is free, there is nothing more to do.
  if (called() && now() - pressed < 5_000) enter();
  arrange();
  dress();
  if (wishing() && r.up && !lost && person(live.me) && askable()) (called() ? enter : grab)();
}

/** Into the computer and out of it again. */
const DIVE_MS = 700;
/** Everything to its place. */
function arrange(jump = false): void {
  if (!main) return;
  const r = room?.round;
  if (closer && (r || !isOwner())) closer = false;
  if (r && desk.near) desk.lean(undefined);
  // The streamer can go back to the desk in the middle of a game, and still has their controller.
  const close = held() || (joined() && !isOwner()) || closer;
  const go = (c: Pane, to: Rect, wait = 0, bend = 0) => (jump ? c.put(to, bend) : c.go(to, still() ? 1 : DIVE_MS, wait, bend));
  document.body.dataset.view = r ? "wall" : CAST ? "cast" : close ? "close" : isOwner() ? "desk" : "front";
  if (document.body.dataset.view !== "front") document.body.dataset.been = "";
  if (r) {
    // Whose copy is whose is known before the copies run, so everything goes to its place once, and ours is large from the start.
    const on = r.places.filter((p) => p.shown);
    const mine = r.state === "choosing" ? -1 : on.findIndex((p) => p.who === live.me);
    const at = wall(on.length, mine);
    on.forEach((p, i) => wallOf[p.n - 1] && go(wallOf[p.n - 1]!, at[i]!, i * 28));
    // The others wait behind the last one, and come out from there.
    for (const p of r.places) if (!p.shown && wallOf[p.n - 1]) go(wallOf[p.n - 1]!, behind(at.at(-1) ?? main!.goal));
  } else {
    const front = !CAST && !close && !isOwner();
    go(main, CAST ? atCast() : close ? upClose() : isOwner() ? atDesk() : atFront(), 0, front ? 1 : 0);
    pov.steady(main.goal);
    for (const c of wallOf) go(c, behind(main.goal), 0, front ? 1 : 0);
  }
  main.blurTo = (lost && !live.resting) || (room && !room.up && !r) ? 1 : 0;
  root.style.setProperty("--under", `${main.goal.y + main.goal.h + 22}px`);
  root.style.setProperty("--left", `${main.goal.x}px`);
  root.style.setProperty("--right", `${W - main.goal.x - main.goal.w}px`);
  hush_();
  wake();
}

// ---- words ----

/** How much of the time in `ms` is left, and how near the end is: 0, and then up to 1 over the last five seconds. */
const urge = (left: number) => Math.min(1, Math.max(0, (5_000 - left) / 900));

const show = (id: string, on: boolean) => $(id).toggleAttribute("hidden", !on);
/** The line is up and still nobody has said what there is: a computer is being made, for the first time. */
let late = false;
/** What is wrong with the picture, on the glass itself. */
function hush_(): void {
  const d = room?.den;
  const note = $("note");
  const text = vacant || shut() || room?.round || live.resting ? "" : lost ? (room ? "Reconnecting" : "Connecting") : d && !d.awake ? (d.waking ? "Waking up" : isOwner() ? "Asleep" : "") : (room ? !room.up || room.on === false : late) ? (room?.trouble ? "This game stopped. Pick another." : "One moment") : "";
  note.hidden = !text;
  if (!text || !main) return;
  note.textContent = text;
  const [x, y] = onPage(main.goal, document.body.dataset.view === "front" ? 1 : 0, 0.5, 0.48);
  note.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
}

/** The few words and buttons there are. */
function dress(): void {
  if (!room) return hush_();
  const r = room.round;
  const at = room.line.indexOf(live.me);
  const b = $<HTMLButtonElement>("grab");
  // The screen itself is what one presses. A button is only for whoever waits, or is called.
  // Where a turn is paid for out of a wallet, that is what the button does.
  const toPay = !!room.den?.cents && costs(room.den) && at < 0 && !called() && !isOwner() && !joined();
  b.firstChild!.textContent = at >= 0 ? "Leave the line" : toPay ? (paying ? "Look at your wallet" : `Pay ${money(room.den!.cents!)} and play`) : "It’s your turn";
  b.dataset.do = at >= 0 ? "leave" : toPay ? "pay" : "grab";
  b.classList.toggle("lit", at < 0);
  b.disabled = paying;
  show("grab", !shut() && !CAST && (at >= 0 || called() || toPay));
  greet();
  who();
  crowd();
  if (isOwner()) desk.hear(room);
  $("dock").classList.toggle("away", document.body.dataset.view === "desk" || !!r);
  $("ahead").textContent = r || isOwner() || called() ? "" : at === 0 ? "You’re next." : at > 0 ? `${at + 1} ahead of you` : "";
  show("ahead", !!$("ahead").textContent);
  const play = held() || (joined() && !isOwner());
  show("everyone", !together() && room.places > 0 && ((play && !room.den) || closer));
  $("everyone").lastChild!.textContent = placesLeft(room.places);
  show("over_", (play && !room.den) || closer);
  show("done", play || closer);
  document.body.toggleAttribute("data-own", isOwner());
  $("done").textContent = closer ? "Back to your desk" : "Done";
  show("again", document.body.dataset.view === "desk" && !desk.near && room.up);
  const touch = matchMedia("(hover: none)").matches;
  const ways = document.body.dataset.view === "close" && !touch ? caps(room.program) : [];
  show("hints", ways.length > 0);
  if (ways.length) $("hints").replaceChildren(...ways.flatMap(([key, does]) => [Object.assign(document.createElement("kbd"), { textContent: key }), ` ${does} `]));
  const pads = !!room.program.with?.includes("pad");
  const holds = play || joined() || (!!r && !!seatAt()) || (isOwner() && !together() && room.seat.state !== "held");
  pad.set(room.program, pads && !CAST && !shelf_.opened && !desk.near && (holds || (together() && (isOwner() || askable()))), holds && pads, touch && (document.body.dataset.view === "close" || !!r));
  for (const x of ["everyone", "over_", "done"]) $<HTMLButtonElement>(x).disabled = lost && !closer;
  if (play || closer) for (const x of ["grab", "go", "also", "start"]) show(x, false);
  if (document.body.dataset.view === "close") $("dock").classList.remove("away");
  const was = words;
  measure();
  if (words !== was && document.body.dataset.view === "front") arrange();
  const boss = r?.by === live.me;
  const by = person(r?.by);
  show("round", !!r && !CAST);
  // A phone has room for one line of it.
  const each = tall() ? "A copy each." : "Same moment, a copy each.";
  const mine_ = r?.places.some((p) => p.who === live.me && p.state !== "lost");
  if (r)
    $("round").textContent =
      r.state === "choosing"
          ? boss
            ? "Time. Which one do we keep?"
            : `${by?.name ?? "They"} picks the one we keep.`
          : boss
            ? tall() ? `${each} Keep the best.` : `${each} Point at the best one to keep it.`
            : mine_
              ? tall() ? `Yours. ${by?.name ?? "They"} keeps the best.` : `This copy is yours. ${by?.name ?? "They"} keeps the best one.`
              : !CAST && r.places.some((p) => !p.who && p.state !== "lost")
                ? `${each} Sit at a free one.`
                : `${each} ${by?.name ?? "They"} keeps the best one.`;
  const keep = $("keep");
  // Whoever asked for the round has a button at each copy that somebody uses, and anybody without one at each that is free.
  const trying = r?.state === "trying";
  const want = CAST || !r || !(trying || (boss && r.state === "choosing")) ? [] : r.places.filter((p) => p.shown && p.state === "live" && (boss ? p.who || !trying : !p.who && !seatAt()));
  const key = JSON.stringify([boss, want.map((p) => [p.n, p.who])]);
  if (keep.dataset.key !== key) {
    keep.dataset.key = key;
    keep.classList.toggle("many", want.length > 1);
    keep.classList.toggle("shy", trying && boss);
    buttons.clear();
    // A button that goes away while it is pointed at never hears the pointer leave.
    wallOf.forEach((c) => (c.dimTo = 0));
    keep.replaceChildren(
      ...want.map((p) => {
        const both = document.createElement("div");
        both.dataset.n = String(p.n);
        if (isOwner() && p.who && p.who !== live.me) both.append(outOf(p.who, person(p.who)?.name ?? ""));
        const k = document.createElement("button");
        k.className = "pill lit";
        k.innerHTML = boss ? "Keep<span>&nbsp;this one</span>" : "Sit<span>&nbsp;here</span>";
        k.onclick = () => live.say({ t: boss ? "pick" : "sit", n: p.n });
        k.onpointerenter = () => wallOf.forEach((c) => (c.dimTo = c.place === p.n ? 0 : 1), wake());
        k.onpointerleave = () => wallOf.forEach((c) => (c.dimTo = 0), wake());
        both.append(k);
        return both;
      }),
    );
  }
  arrowOf(self()?.colour ?? OURS);
  document.title = called() ? `Your turn - ${NAME}` : room.den ? `${room.den.name} - ${NAME}` : NAME;
  hush_();
  wake();
}

/** The big words. The longest line decides how large, so that a long name still fits. */
function head(...lines: string[]): void {
  const h = $("head");
  const text = lines.join("\n");
  if (h.dataset.is === text) return;
  h.dataset.is = text;
  h.replaceChildren(...lines.flatMap((l, i) => [...(i ? [" "] : []), Object.assign(document.createElement("span"), { textContent: l })]));
  const long = Math.max(...lines.map((l) => l.length));
  h.style.zoom = tall() && long > 18 ? String(18 / long) : !tall() && text.length > 34 ? String(34 / text.length) : "";
  measure();
  if (main && !room?.round) arrange();
}

/** Somebody's own words, in lines of about the same length, as many as they need here. */
function fold(text: string): string[] {
  const many = Math.min(3, Math.ceil(text.length / (tall() ? 19 : 36)));
  const lines = [""];
  for (const w of text.split(" ")) {
    const last = lines.at(-1)!;
    if (last && lines.length < many && last.length + w.length / 2 >= text.length / many) lines.push(w);
    else lines[lines.length - 1] = last ? `${last} ${w}` : w;
  }
  return lines;
}

/** What it says around the computer, which depends on whose it is and who is looking. */
function greet(): void {
  const d = room!.den;
  const a = live.account;
  const go = $<HTMLAnchorElement>("go");
  const also = $<HTMLAnchorElement>("also");
  const link = (x: HTMLAnchorElement, text: string, to: string, away = false) => {
    x.hidden = !text;
    x.textContent = text;
    x.href = to;
    x.target = away ? "_blank" : "";
    x.rel = away ? "noopener" : "";
  };
  delete document.body.dataset.wait;
  document.body.toggleAttribute("data-room", !!d);
  const connect = `/twitch/in${d ? `?to=${d.login}` : ""}`;
  // Whoever has no account has their room by this browser alone, and signing out would lose it.
  show("account", !!a && !a.guest);
  const line = room!.line.includes(live.me) || called();
  const mine_ = $<HTMLAnchorElement>("mine");
  mine_.href = a?.streams ? `/${a.login}` : "/";
  mine_.textContent = a?.streams ? "Your room" : "Start yours";
  show("mine", a?.streams ? live.at !== a.login : !!d);
  link(also, "", "/");
  link(go, "", "/");
  $("start").textContent = a?.streams ? "Open your room" : "Start your room";
  show("start", !d && !line);
  if (!d) return;
  const paid = costs(d);
  const taken = room!.seat.state !== "free" || room!.line.length > 0;
  const name = room!.program.name;
  const free_ = room!.pads?.filter((n) => !n).length ?? 0;
  const press = together()
    ? `${name}${/[?!.]$/.test(name) ? "" : "."} ${tall() ? "Tap" : "Click"} the screen to ${free_ ? "join in" : "get in line"}. ${room!.program.players} play at once.`
    : `${name}. ${tall() ? "Tap" : "Click"} the screen to ${taken ? "get in line" : "play"}. A turn is ${lasts(room!.turn)}.`;
  if (!d.open) head(d.name, "is not here.");
  else if (d.goal) head(...fold(d.goal));
  else head("Come and play", `with ${d.name}.`);
  $("sub").textContent = !d.open
    ? "Their room opens again when they are back."
    : paid
      ? d.cents
        ? `${room!.program.name}. ${money(d.cents)} for ${together() ? "a place in it" : lasts(room!.turn)}, straight to ${d.name}.`
        : `${d.cost.toLocaleString("en")} channel points for ${lasts(room!.turn)}.`
      : d.seat
        ? `${d.goal ? `You are in ${d.name}’s room. ` : ""}${press}`
        : `${d.name} has the mouse. Watch, and be ready.`;
  if (!d.open) link(go, "Play on ours", "/");
  else if (!paid || line || d.cents) link(go, "", "/");
  else if (!a && room!.waits) link(go, `I am ${room!.waits}`, connect);
  else {
    link(go, "Get a turn on Twitch", `https://www.twitch.tv/${d.login}`, true);
    if (!a) link(also, "I have paid", connect);
  }
}
/** Around the computer on somebody's stream: who plays, who comes next, and where to join in. */
const cast_ = CAST ? new Cast($("cast")) : undefined;
function cast(t: number): void {
  if (!cast_ || !room || !main || vacant) return;
  const r = room.round;
  const gone = t - live.heard;
  const address = `${location.host}/${live.at}`;
  const [x, y] = [(W - onair.WIDTH) / 2, (H - onair.HEIGHT) / 2];
  const all = onair.top(room, address);
  if (!r) all.push(...onair.beside(room, gone, false, address));
  else
    for (const p of r.places) {
      const c = wallOf[p.n - 1];
      if (c && p.shown && c.landed > 0.98) all.push(...onair.beneath(p.n, r.state, person(p.who), { ...c.rect, x: c.rect.x - x, y: c.rect.y - y }, Math.max(0, r.left - gone), r.of));
    }
  const ours = rgb(onair.PERI);
  const frames = (r ? wallOf.map((c, i) => [c, person(r.places[i]?.who)?.colour] as const) : [[main, undefined] as const])
    .filter(([c]) => c.seen > 0.02)
    .map(([c, colour], i) => ({ key: r ? String(i) : "one", rect: c.rect, wide: onair.frameOf(c.rect.w), colour: !r ? ours : colour ? rgb(shine(colour)) : blend(ours, [0.09, 0.09, 0.13], 0.55), seen: c.seen }));
  cast_.show(all, frames, `${location.origin}/${live.at}`, x, y);
}
/** Points are only worth something while the stream is on. Money always is. */
const costs = (d: NonNullable<RoomState["den"]>) => !!d.cents || (!d.free && (d.air === "live" || d.air === "down"));

/** Who has the mouse, and how many are waiting. Nothing when nobody is. */
function who(): void {
  const r = room!;
  const p = r.round ? undefined : person(r.seat.who);
  const on = !!p && p.n !== live.me;
  show("who", on && !shut());
  if (!on) return;
  $("who").style.setProperty("--who", shine(p.colour));
  $("whose").textContent = r.seat.state === "held" ? `${p.name} is on it` : `${p.name} is next`;
}

/** An address that is nobody's, or a room we cannot be in: nothing on the glass, and the way to ours. */
function nobody(): void {
  delete document.body.dataset.wait;
  const [a, b, c] = CAST ? ["This link", "has ended.", "The streamer has a new one."] : { nobody: ["Nobody here", "by that name.", ""], full: ["This room", "is full.", "You’re in as soon as somebody leaves."], removed: ["You were", "taken out.", "The streamer closed this room to you."] }[vacant!] as [string, string, string];
  head(a, b);
  $("sub").textContent = c;
  if (CAST) document.body.dataset.gone = ""; // it may still be on somebody's stream
  for (const x of ["cast", "start", "grab", "also", "who", "note", "everyone", "over_", "done", "round", "again", "hints", "hold"]) show(x, false);
  hands.show([], W);
  $("keep").replaceChildren();
  const go = $<HTMLAnchorElement>("go");
  go.hidden = false;
  go.textContent = live.at ? "Play on ours" : "Try again";
  go.href = "/";
  wake();
}

/** A small cross after somebody's name. One press and they are out: when it is needed, it is needed at once. */
function outOf(n: number, name: string): HTMLButtonElement {
  const b = document.createElement("button");
  b.className = "out";
  b.ariaLabel = `Remove ${name}`;
  b.innerHTML = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="m1 1 8 8m0-8-8 8"/></svg><i>Remove</i>';
  b.onclick = () => live.say({ t: "out", n });
  return b;
}

/** Everybody else here, as hands at the edge of the desk. */
const hands = new Hands($("hands"), hold);
function crowd(): void {
  const r = room!;
  const view = document.body.dataset.view;
  const on = (view === "desk" || view === "cast") && !shut();
  const all = on ? doings(r, live.me) : [];
  hands.show(all, CAST ? onair.DESK.most * 88 : W);
  if (held_ && !all.some((p) => p.n === held_)) hold(0);
}
/** Whose hand was pressed, and what the streamer can do about it. */
let held_ = 0;
function hold(n: number, at?: HTMLElement): void {
  const p = person(n);
  held_ = p && isOwner() && held_ !== n ? n : 0;
  show("hold", !!held_);
  if (!held_ || !at) return;
  const r = room!;
  const playing = r.pads?.includes(n) || (r.seat.state === "held" && r.seat.who === n);
  $("hold").firstElementChild!.textContent = p!.name;
  $("give").textContent = playing ? "End their turn" : together() ? "Let them in next" : "Give them the turn";
  $("give").hidden = playing && together();
  $("give").onclick = () => {
    if (playing) live.say({ t: "seat", on: false }), live.say({ t: "seat", on: true });
    else live.say({ t: "next", n });
    hold(0);
  };
  $("remove").onclick = () => (live.say({ t: "out", n }), hold(0));
  const b = at.getBoundingClientRect();
  $("hold").style.left = `${Math.min(W - 130, Math.max(130, b.x + b.width / 2))}px`;
}
addEventListener("pointerdown", (e) => held_ && !(e.target as Element).closest("#hold, .hand") && hold(0));

/** Somebody won, and everybody's hands go up. It sits on the lower edge, clear of the game's own ending. */
let cheered = 0;
function cheer(n: number): void {
  const p = person(n);
  if (!p || !main) return;
  const c = $("cheer");
  c.textContent = n === live.me ? "You win!" : `${p.name} wins!`;
  c.style.setProperty("--c", shine(p.colour));
  const [x, y] = onPage(main.goal, document.body.dataset.view === "front" ? 1 : 0, 0.5, 0.97);
  [c.style.left, c.style.top] = [`${x}px`, `${y}px`];
  c.style.fontSize = `${Math.min(main.goal.w * 0.07, (main.goal.w * 1.5) / c.textContent.length)}px`;
  show("cheer", true);
  document.body.dataset.cheer = "";
  clearTimeout(cheered);
  cheered = window.setTimeout(() => (show("cheer", false), delete document.body.dataset.cheer), 2_200);
}

let hush = 0;
function tell(text: string): void {
  $("said").textContent = text;
  show("said", true);
  clearTimeout(hush);
  hush = window.setTimeout(() => show("said", false), 6_000);
}

/** On the glass the browser's own arrow has our colour. Everywhere else it is the arrow it always is. */
let arrowIn = "";
function arrowOf(colour: string): void {
  if (arrowIn === colour) return;
  arrowIn = colour;
  root.style.setProperty("--arrow-in", cursor(colour, ARROW));
}
/** As long as the browser's own. */
const ARROW = 28;

/** When we last asked for the mouse. */
let pressed = -1e9;
let shownAt = -1e9;

/** One press, and there is a room with a computer in it. */
async function begin(play = new URLSearchParams(location.search).get("play") ?? ""): Promise<void> {
  const a = live.account;
  if (a?.streams && !play) return location.assign(`/${a.login}`);
  const b = $<HTMLButtonElement>("start");
  if (b.disabled) return;
  b.disabled = true;
  b.textContent = "Starting";
  const said = await fetch(`/start${play ? `?play=${encodeURIComponent(play)}` : ""}`, { method: "POST" }).then((r) => r.json() as Promise<{ at?: string; why?: string }>).catch(() => ({ at: undefined, why: undefined }));
  if (said.at) return location.assign(`/${said.at}`);
  tell(said.why ?? "That did not work. Try again in a moment.");
  b.disabled = false;
  b.textContent = "Start your room";
}

/** When they asked for the mouse with no line to ask on. It is asked again as soon as there is one, unless that took too long. */
let wished = -1e9;
const wishing = () => now() - wished < 30_000;

/** Which wallet. With one there is nothing to choose, and with none they hear how to come back with one. */
async function choose(cents: number): Promise<Purse | undefined> {
  const all = await wallets();
  if (all.length === 1) return all[0];
  const d = $<HTMLDialogElement>("purse");
  if (d.open) return;
  const [h, p, list, no] = [...d.children] as [HTMLElement, HTMLElement, HTMLElement, HTMLElement];
  const whose = room?.den?.name ?? "the streamer";
  const phone = matchMedia("(hover: none)").matches;
  h.textContent = `${money(cents)} for a turn`;
  p.textContent = all.length ? `Straight to ${whose}, in USDC. Which wallet?` : phone ? "Open this page in your wallet’s app. It pays from there." : `You need a wallet with USDC in it. Scan this with your phone, or add one to this browser.`;
  return new Promise((ok) => {
    const done = (x?: Purse) => (d.close(), ok(x));
    no.onclick = () => done();
    d.oncancel = d.onclose = () => ok(undefined);
    d.onclick = (e) => e.target === d && done();
    if (all.length) list.replaceChildren(...all.map((x) => el("button", { onclick: () => done(x) }, x.icon ? el("img", { src: x.icon, alt: "" }) : el("i"), x.name)));
    else if (phone) list.replaceChildren(...inApp().map(([name, href]) => el("a", { href, textContent: name })));
    else {
      const c = el("canvas", { className: "scan" });
      generate(location.origin + location.pathname).toCanvas(c, { on: [0x15, 0x15, 0x1c, 255], off: [0, 0, 0, 0], padX: 0, padY: 0 });
      list.replaceChildren(c);
    }
    d.showModal();
  });
}

/** Their wallet is asked, and then the turn is theirs like any other. */
let paying = false;
async function toll(): Promise<void> {
  if (paying) return;
  const cents = room?.den?.cents ?? 0;
  const w = await choose(cents);
  if (!w || paying) return;
  paying = true;
  show("said", false);
  dress();
  // What they saw is what they sign, and not a cent more.
  const why = await pay(w.wallet, live.at, kept("me") ?? "", cents).catch(() => "That did not get through. Try again in a moment.");
  paying = false;
  if (why) tell(why);
  live.listen();
  dress();
}

function grab(): void {
  if (!room?.up || lost) {
    wished = now();
    setTimeout(dress, 30_100);
    return dress();
  }
  wished = -1e9;
  pressed = now();
  live.say({ t: "grab" });
  live.listen();
}
// ---- the picture ----

/** 1 while we sit at the desk ourselves, 0 while we look on, or everybody has a copy. */
let desked = 0;
const onDesk = () => document.body.dataset.view === "desk" || document.body.dataset.view === "close";
/** 1 while the picture is there, 0 once we are through it. */
let here = 0;
const site = new Site();
const look = { x: 0, y: 0 };
/** What moves in the picture, in its own pixels, one after the other as MOVES has them. */
const moves = new Float32Array(MOVES.length * 2);
const taps = [{ at: 0, next: 900 }, { at: 0, next: 1_700 }];
/** The hand on the mouse goes where the arrow on the screen goes: that of whoever has it, and else that of whoever looks. */
const mouse = { x: 0, y: 0 };
function living(t: number, dt: number): boolean {
  if (still()) return moves.fill(0), false;
  const seat = room?.seat;
  const theirs = seat?.who && seat.who !== live.me ? others.get(seat.who) : undefined;
  const to = theirs?.here ? [onto(theirs.sx) - 0.5, onto(theirs.sy) - 0.5] : me.here ? [look.x, look.y] : [0.3 * Math.sin(t / 1_900), 0.3 * Math.sin(t / 1_300 + 1)];
  const k = 1 - Math.exp(-dt / 70);
  mouse.x += (to[0]! - mouse.x) * k;
  mouse.y += (to[1]! - mouse.y) * k;
  const down = (theirs ? theirs.down : me.down) ? 1.5 : 0;
  const set = (i: number, x: number, y: number) => ((moves[i * 2] = x), (moves[i * 2 + 1] = y));
  set(0, mouse.x * 40, mouse.y * 22 + down);
  // Two fingers press keys now and then, once or a few times.
  taps.forEach((p, i) => {
    if (t > p.next) (p.at = t), (p.next = t + (Math.random() < 0.6 ? 190 + Math.random() * 120 : 1_100 + Math.random() * 2_600));
    const f = (t - p.at) / 170;
    set(1 + i, 0, f < 1 ? 4.5 * Math.sin(f * Math.PI) : 0);
  });
  set(3, 6 * Math.sin(t / 1_150), 4 * Math.sin(t / 1_400 + 2) - 2);
  set(4, 6 * Math.sin(t / 1_270 + 3), 4 * Math.sin(t / 1_050) - 2);
  set(5, look.x * 12 + 2 * Math.sin(t / 2_300), look.y * 5 + 1.6 * Math.sin(t / 1_700));
  set(6, 1.6 * Math.sin(t / 900 + 1), 2.6 * Math.sin(t / 1_250));
  set(7, 1.6 * Math.sin(t / 980 + 4), 2.6 * Math.sin(t / 1_180 + 2));
  return !!theirs;
}

// ---- drawing ----

let awake = 0;
let last = now();
let busyUntil = 0;
/** Something changed. Draw it now, and keep going for a moment. */
function wake(): void {
  busyUntil = Math.max(busyUntil, now() + 120);
  if (!awake) {
    last = now();
    awake = requestAnimationFrame(draw);
  }
}

/** Slower machines get fewer dots, never a slower live screen. */
const slow = { late: 0, seen: 0, step: 0, good: 0, back: 0 };
const DOTS = [2, 1.5, 1.25, 1];
function pace(gap: number): void {
  slow.seen++;
  if (gap > 24) slow.late++;
  if (slow.seen < 90) return;
  if (slow.late > 30 && slow.step < DOTS.length - 1) {
    slow.step++;
    slow.good = 0;
    fit();
  } else if (slow.late > 3) slow.good = 0;
  // It may only have been busy with something else. Twice, after a good while, it tries the sharper picture again.
  else if (slow.step && slow.back < 2 && ++slow.good >= 10) {
    slow.step--;
    slow.back++;
    slow.good = 0;
    fit();
  }
  slow.late = slow.seen = 0;
}

/** By then it is behind the one that was kept, and nobody sees it go. */
const GONE_MS = 780;

function draw(): void {
  awake = requestAnimationFrame(draw);
  if (!ready || !main) return;
  const t = now();
  const quiet = t > busyUntil;
  // When nothing moves but the air, half as often is enough.
  if (quiet && t - last < 30) return;
  if (!quiet) pace(t - last);
  const dt = Math.min(60, t - last);
  last = t;
  let more = false;

  const all = room?.round ? wallOf : [main, ...wallOf];
  for (const c of new Set([main, ...wallOf])) if (c.step(t, dt)) more = true;
  for (let i = wallOf.length - 1; i >= 0; i--) if (wallOf[i]!.leaving && t - wallOf[i]!.leaving > GONE_MS) (wallOf[i]!.forget(), wallOf.splice(i, 1));

  const front = document.body.dataset.view === "front";
  const near = (a: number, b: number, ms: number) => a + (b - a) * (1 - Math.exp(-dt / ms));
  const at = me.here && !still() ? [me.x / W - 0.5, me.y / H - 0.5] : [0, 0];
  [look.x, look.y] = [near(look.x, at[0]!, 220), near(look.y, at[1]!, 220)];
  if (me.here && Math.abs(look.x - at[0]!) + Math.abs(look.y - at[1]!) > 0.002) more = true;
  here = still() ? Number(front) : front ? Math.min(1, near(here, 1.02, 190)) : Math.max(0, near(here, -0.05, 90));
  if (here > 0 && here < 1) more = true;
  // The whole desk leans a little against the mouse, and the room behind it a little less.
  const lean = here * (1 - Math.min(1, (1 - main.bend) * 4));
  if (lean > 0) main.rect = { ...main.rect, x: main.rect.x - look.x * 14 * lean, y: main.rect.y - look.y * 8 * lean };
  if (living(t, dt)) more = true;

  const tn = main.tone;
  const tint: Rgb = blend(tn.hand, [0.72, 0.74, 1], 0.42);
  desked = still() ? Number(onDesk()) : onDesk() ? Math.min(1, near(desked, 1.04, 110)) : Math.max(0, near(desked, -0.06, 70));
  if (desked > 0 && desked < 1) more = true;
  pov.place(main.rect, desked);
  stage.room({ tint, t: still() ? 0 : t / 1000, look: [look.x, look.y], front: here });
  if (here > 0) {
    const s = room?.seat;
    const who = s?.who && !room?.round && s.state !== "free" ? person(s.who) : undefined;
    const left = who && s!.state === "held" && s!.left ? clock(Math.max(0, s!.left - (t - live.heard))) : "";
    const d = room?.den;
    const title = d ? d.goal || `Come and play with ${d.name}` : TITLE;
    const hint = room && !askable() && !who ? "Live now" : `${tall() ? "Tap" : "Click"} the screen to play`;
    const fresh = site.step(t, main.rect.w * (GLASS.box.w / SCREEN.box.w) * Math.min(devicePixelRatio || 1, 2), { who, left, title, hint }, still());
    stage.site(site.canvas, fresh, main.rect, here);
    if (fresh) more = true;
  }
  const back = [...all].sort((a, b) => Number(a === main) - Number(b === main) || a.rect.w - b.rect.w);
  // On the glass somebody works in, nothing lies over the picture. A streamer's own desk is always worked in.
  const played = !!room && (held() || !!room.round || isOwner());
  const first_ = back.at(-1)!.rect;
  for (const c of back) {
    c.glossTo = played ? 0 : 1;
    stage.pane({
      rect: c.rect, bend: c.bend, screen: c.screen, power: c.power, seen: c.seen, blur: c.blur, dim: c.dim, gloss: c.gloss,
      shadow: c.leaving ? shadowOf(c.rect, c.goal, 3) : shadowOf(c.rect, first_),
      ripple: { ...c.ripple, t: c.wave(t) }, hand: c.tone.hand, square: CAST ? 1 : c === main ? desked : 0,
    });
  }
  over.clear();
  if (CAST) cast(t), (more ||= !!room?.round || room?.seat.state === "held");
  else if (times(t)) more = true;
  if (pointers(t, dt)) more = true;
  // The people lie over the screen, and over whatever moves on it.
  stage.scene({ rect: main.rect, here, moves });

  for (const k of $("keep").children as HTMLCollectionOf<HTMLElement>) {
    const c = wallOf[Number(k.dataset.n) - 1];
    if (!c) continue;
    const r = c.rect;
    k.style.opacity = c.landed > 0.99 ? "" : String(c.landed);
    k.classList.toggle("short", r.w < 420);
    k.toggleAttribute("data-near", me.x > r.x - 8 && me.x < r.x + r.w + 8 && me.y > r.y && me.y < r.y + r.h + underneath(r.w) * 2);
    const n = Number(k.dataset.n);
    const wide = k.offsetWidth;
    buttons.set(n, wide + 6);
    k.style.transform = `translate(${r.x + r.w}px, ${r.y + r.h + underneath(r.w)}px) translate(-100%, -50%)`;
    // The cross stands after the name, however long that is.
    const out = k.querySelector<HTMLElement>(".out");
    if (out) out.style.left = `${(names.get(n) ?? r.x) - (r.x + r.w - wide)}px`;
  }
  if (more) busyUntil = Math.max(busyUntil, t + 60);
}

/** How wide the buttons beside each name are. A name ends before them. */
const buttons = new Map<number, number>();
/** Where each name ends. */
const names = new Map<number, number>();
/** What a cross after a name needs. */
const CROSS = 26;

/** A piece of a line of time, in somebody's colour, or what is gone of it. */
const bar = (a: [number, number], b: [number, number], colour: string | undefined, seen: number) => stage.bar(a, b, 4, colour ? rgb(colour) : [1, 1, 1], colour ? seen : seen * 0.22);
/** How long everybody has, and on the wall whose is whose. */
function times(t: number): boolean {
  if (!room || !main) return false;
  const gone = t - live.heard;
  const s = room.seat;
  const r = room.round;
  if (r) {
    const left = r.left ? Math.max(0, r.left - gone) : r.of;
    // Whoever chooses has one time for all of them, and it stands with the question.
    $("round").dataset.left = r.state === "choosing" && r.by === live.me ? clock(left) : "";
    for (const p of r.places) {
      const c = wallOf[p.n - 1];
      if (!c || c.seen < 0.01) continue;
      const q = c.rect;
      const w = person(p.who);
      const text = w?.name ?? (r.state === "freezing" ? "" : r.state === "choosing" ? "Nobody" : "Free");
      const out = isOwner() && w && w.n !== live.me && r.state !== "freezing" ? CROSS : 0;
      const wide = q.w - 4 - out - (buttons.get(p.n) ?? 0);
      // Rather only the colour than one letter of a name.
      names.set(p.n, over.label(q.x + 4, q.y + q.h + underneath(q.w), w && wide < 56 ? "" : text, w?.colour, c.seen * c.landed, wide));
      // As in a turn: a line that shortens, with the seconds at its end where one has to know them.
      const own = w?.n === live.me;
      if (w && left && r.state === "trying" && !small_(q.w)) {
        const e = cornerOf(q.w) * 0.6;
        const y = q.y + q.h + (big_(q.w) && !tall() ? 13 : big_(q.w) ? 11 : 8);
        over.time(bar, [q.x + e, y], [q.x + q.w - e, y], left / r.of, own ? clock(left) : "", w.colour, c.seen * c.landed, own ? urge(left) : 0);
      }
    }
    return true;
  }
  if (shut() || lost || !room.up) return false;
  const v = 1 + 13 / main.rect.h; // clear of the glass, which has an edge below
  const e = (cornerOf(main.rect.w) * 0.7) / main.rect.w;
  const of = s.of ?? room.turn;
  const left = Math.min(of, Math.max(0, (s.left ?? 0) - gone));
  // At the front it stands with the words. In the computer it is a line under the glass.
  $("queue").textContent = [s.state === "held" && s.who !== live.me ? clock(left) : "", room.line.length ? `${room.line.length} waiting` : ""].filter(Boolean).join(" · ");
  $("count").textContent = called() ? clock(left) : "";
  const on = s.state === "held" || called();
  if (s.state === "held" && s.who !== live.me) hands.note(s.who!, clock(left));
  if (onDesk()) pov.time(on ? left / of : 0, shine(person(s.who)?.colour ?? OURS));
  if (on && onDesk() && s.who === live.me) $("done").dataset.left = clock(left);
  else delete $("done").dataset.left;
  if (main.bend > 0.01 || !on || onDesk()) return s.state !== "free";
  const drawn = still() || s.who !== live.me ? 1 : glide((t - shownAt - 350) / 420);
  over.time(bar, onPage(main.rect, 0, e, v), onPage(main.rect, 0, 1 - e, v), left / of, clock(left), person(s.who)?.colour ?? OURS, 1, urge(left), drawn);
  return true;
}

function pointers(t: number, dt: number): boolean {
  let more = false;
  const r = room?.round;
  for (const o of others.values()) {
    const p = person(o.n);
    if (!p) continue;
    const place = r?.places.find((x) => x.who === o.n);
    const c = r ? wallOf[(place?.n ?? 0) - 1] : main;
    const k = still() ? 1 : 1 - Math.exp(-dt / 45);
    const on = follow(o, k);
    // The one whose turn it is in full. The others are paler, and gone when they have not moved for a while.
    const inIt = r ? r.state === "trying" : room?.seat.state === "held" ? room.seat.who === o.n : o.n === room?.owner;
    const brought = !r || still() || (!!c?.camein && c.landed > 0.98 && t > c.camein + 400);
    // Where everybody has a finger of their own, the game shows whose is where.
    const own_ = !r && !!room?.program.with?.includes("mouse") && !!room.pads?.includes(o.n);
    const want = o.here && c && on && brought && !own_ && !shut() ? (inIt ? 1 : t - o.moved < 4_000 ? 0.55 : 0) : 0;
    o.seen += (want - o.seen) * (1 - Math.exp(-dt / 80));
    if ((on && Math.abs(o.x - o.sx) + Math.abs(o.y - o.sy) > 0.0005) || Math.abs(want - o.seen) > 0.01) more = true;
    if (!c) continue;
    const [x, y] = onPage(c.rect, c.bend, o.sx, o.sy);
    over.draw({ x, y, colour: p.colour, name: p.name, down: o.down, seen: o.seen, size: CAST ? Math.max(26, Math.min(50, c.rect.w * 0.045)) * (inIt ? 1 : 0.8) : Math.max(15, Math.min(28, c.rect.w * 0.03)), tag: r ? 0 : inIt ? 1 : 0, glass: c.rect });
  }
  // Over the screen of somebody else's stream the arrow says what a press does.
  const may = me.here && !me.touch && !me.busy && !!main && document.body.dataset.view === "front" && askable() && !!room?.up && !lost && !called() && on(main);
  root.classList.toggle("may", may);
  tag += (Number(may) - tag) * (still() ? 1 : 1 - Math.exp(-dt / 70));
  if (tag > 0.02 && main) {
    over.draw({ x: me.x, y: me.y, colour: "#f6f2fc", name: room?.seat.state !== "free" || room.line.length ? "Get in line" : "Click to play", down: false, seen: 1, size: ARROW, tag, bare: true, glass: main.rect });
    more = true;
  }
  const own = self();
  const c = ours();
  if (own && c) {
    // The arrow itself is the browser's. For a moment it says whose it is.
    const name = Math.min(1, Math.max(0, (3_200 - (t - shownAt)) / 400)) * Math.min(1, Math.max(0, (t - shownAt) / 160));
    if (on(c) && (name > 0 || (me.touch && held()))) {
      over.draw({ x: me.x, y: me.y, colour: own.colour, name: own.name, down: me.down, seen: 1, size: ARROW, tag: name, bare: !me.touch, glass: c.rect });
      more = true;
    }
  }
  return more;
}

/** How much of the word beside the arrow is there. */
let tag = 0;

// ---- our hand ----

function moved(e: PointerEvent): void {
  me.x = e.clientX;
  me.y = e.clientY;
  me.here = true;
  me.touch = e.pointerType === "touch";
  busyUntil = Math.max(busyUntil, now() + 1_600);
  const o = document.elementFromPoint(me.x, me.y);
  me.busy = !!o?.closest("button, a, input, .panel, #shelf, #dock, #hands, #pad, #hold, #choice");
  if (!main || !room) return;
  const c = holding?.c ?? ours();
  root.classList.toggle("in", !!c && !me.busy && on(c));
  if (c && (holding || (on(c) && !me.busy))) {
    const s = spot(c);
    live.move(s.x, s.y);
  }
  tellWhere();
  wake();
}
let owed = 0;
function tellWhere(): void {
  if (owed) return;
  owed = window.setTimeout(() => {
    owed = 0;
    const c = ours() ?? main;
    if (!c) return;
    const s = spot(c);
    live.hand(s.x, s.y, me.down, me.here);
  }, 33);
}
/** The mouse is ours. */
function enter(): void {
  if (!main || !room) return;
  const s = spot(main);
  main.splash(onto(s.x), onto(s.y));
  live.say({ t: "take" });
  live.listen();
  pressed = -1e9;
  room.seat = { ...room.seat, state: "held", left: room.turn, of: room.turn };
  lastHolder = live.me;
  live.heard = now();
  shownAt = now();
  const own = self();
  if (own) {
    room.warm = { name: own.name, colour: own.colour };
    main.paint(own.colour);
  }
  arrange();
  dress();
}

addEventListener("pointermove", moved);
addEventListener("pointerdown", (e) => {
  moved(e);
  if ((e.target as HTMLElement).closest("button, a, input, select, .panel, #shelf, #pad, #hold, #choice") || !main || !room) return;
  live.listen();
  if (e.button !== 0) return;
  // Leaning towards one of the things: a press anywhere else is leaning back.
  if (desk.near) return desk.lean(undefined);
  if (document.body.dataset.view === "desk") {
    if (!on(main)) return;
    come(true);
    // Everybody else has a controller by asking for one, and so has the streamer.
    if (together() && !joined()) return grab();
  }
  const c = ours();
  if (c && on(c)) {
    e.preventDefault();
    holding = { c };
    me.down = true;
    const s = spot(c);
    live.move(s.x, s.y);
    live.button(1, true);
  } else if (room.round) {
    const hit = wallOf.find(on);
    const p = hit && room.round.places[hit.place - 1];
    if (p && !p.who && p.state === "live") live.say({ t: "sit", n: p.n });
  } else if (askable() && on(main)) called() ? enter() : grab();
  tellWhere();
  wake();
});

function up(): void {
  if (!me.down) return;
  me.down = false;
  holding = undefined;
  live.button(1, false);
  tellWhere();
  wake();
}
addEventListener("pointerup", up);
addEventListener("pointercancel", up);
addEventListener("blur", up);
document.documentElement.addEventListener("pointerleave", () => {
  if (holding) return;
  me.here = false;
  tellWhere();
  wake();
});
addEventListener("contextmenu", (e) => (e.target as HTMLElement).closest("a") || e.preventDefault());
let rolled = 0;
addEventListener(
  "wheel",
  (e) => {
    const c = ours();
    if (!c || !on(c)) return;
    e.preventDefault();
    rolled += e.deltaY;
    while (Math.abs(rolled) >= 60) {
      live.wheel(rolled < 0);
      rolled -= Math.sign(rolled) * 60;
    }
  },
  { passive: false },
);
addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (shelf_.opened) shelf_.close();
    else if (desk.near) desk.lean(undefined);
    else if (closer) come(false);
    else if (held() || joined() || called()) live.say({ t: "leave" });
    return;
  }
  type_(e, true);
});
addEventListener("keyup", (e) => type_(e, false));
/** Letters go in where the game takes letters. */
const NAMED: Record<string, number> = { Backspace: 0xff08, Tab: 0xff09, Enter: 0xff0d, ArrowLeft: 0xff51, ArrowUp: 0xff52, ArrowRight: 0xff53, ArrowDown: 0xff54, Shift: 0xffe1, Delete: 0xffff };
function type_(e: KeyboardEvent, down: boolean): void {
  if (!room?.program.keys || room.program.with?.includes("pad") || !ours() || desk.near || shelf_.opened || e.metaKey || e.ctrlKey || writing(e.target)) return;
  const sym = NAMED[e.key] ?? ([...e.key].length === 1 ? e.key.codePointAt(0)! : 0);
  if (!sym) return;
  e.preventDefault();
  live.key(sym, down);
}

const desk = new Desk(live, pov, root.dataset.mic!, { moved: () => (dress(), arrange()), games: () => void shelf_.open() });
const pad = new Pad($("pad"), (held) => live.pad(held), () => (isOwner() && !closer && come(true), grab()));
const shelf_ = new Shelf($("shelf"), {
  now: () => (isOwner() ? (room?.den?.program ?? "") : ""),
  own: isOwner,
  told: tell,
  closed: () => dress(),
  pick(g, from, picture) {
    if (!isOwner()) return shelf_.close(), void begin(g.id);
    desk.done("games");
    live.say({ t: "run", to: g.id });
    shelf_.close();
    fly(from, picture);
  },
});
/** The one that was picked goes from the shelf into the computer. */
function fly(from: DOMRect, picture: string): void {
  const to = main?.goal;
  if (!to || still()) return;
  const f = $("flight");
  f.style.backgroundImage = picture ? `url("${picture}")` : "";
  Object.assign(f.style, { left: `${to.x}px`, top: `${to.y}px`, width: `${to.w}px`, height: `${to.h}px` });
  f.hidden = false;
  const was = `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.width / to.w}, ${from.height / to.h})`;
  f.animate([{ transform: was, borderRadius: "14px" }, { transform: "none", borderRadius: "3px" }], { duration: 520, easing: "cubic-bezier(.2,.9,.25,1)" }).onfinish = () =>
    f.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, delay: 700, fill: "backwards" }).finished.then(() => (f.hidden = true));
}
$("games_").onclick = () => void shelf_.open();
$("grab").onclick = () => {
  if ($("grab").dataset.do === "leave") return live.say({ t: "leave" });
  if ($("grab").dataset.do === "pay") return void toll();
  if (called()) return enter();
  grab();
};
$("start").onclick = () => void begin();
$("mine").onclick = (e) => live.account?.streams || (e.preventDefault(), void begin());
$("everyone").onclick = () => (desk.done("everyone"), live.say({ t: "everyone" }));
$("over_").onclick = () => live.say({ t: "over" });
$("done").onclick = () => (closer ? come(false) : live.say({ t: "leave" }));
function come(near: boolean): void {
  closer = near;
  arrange();
  dress();
}

function fit(): void {
  const k = zoom();
  if (CAST) root.style.zoom = String(k);
  W = innerWidth / k;
  H = innerHeight / k;
  const dots = (devicePixelRatio || 1) * k;
  stage.size(W, H, Math.min(dots, DOTS[slow.step]! * Math.max(1, k)));
  over.size(W, H, Math.min(dots, 2 * Math.max(1, k)));
  resting = pov.fit(W, H, tall());
  if (room) dress();
  measure();
  arrange(true);
}
addEventListener("resize", fit);

const why = new URLSearchParams(location.search).get("no");
if (why) {
  tell({ twitch: "Twitch is not connected here yet.", old: "That took too long. Continue with Twitch again.", refused: "Nothing was connected.", down: "Twitch is not answering. Try again in a minute." }[why] ?? "");
  history.replaceState(null, "", location.pathname);
}

if (typeof VideoDecoder === "undefined") {
  $("sorry").textContent = "This browser cannot show the live screen. Try Chrome, Edge, Safari or Firefox, up to date.";
  document.body.dataset.sorry = "";
}
arrowOf(OURS);
if (CAST) (document.body.dataset.cast = ""), show("cast", true);
/** The picture comes with the room, but the room does not wait for it. */
void (async () => {
  // A busy browser may fail to decode it although it came whole (seen once, 30 December). Then the page would stay without it for good.
  for (let n = 0; n < 6; n++) {
    try {
      await stage.load(root.dataset.picture!);
      first("photo");
      return wake();
    } catch (e) {
      console.warn("the picture did not come, trying again", e);
      await new Promise((ok) => setTimeout(ok, 400 * 2 ** n));
    }
  }
})();
const type = document.fonts.load("540 40px Flex").catch(() => {});
void Promise.race([type, new Promise((ok) => setTimeout(ok, 1500))]).then(() => {
  ready = true;
  first("glass");
  // The room and an empty glass, whatever the line is doing.
  main = new Pane(0, atFront(), OURS);
  main.wanted = 0;
  fit();
  if (vacant) nobody();
  else if (live.room) heard(live.room);
  shown();
  document.body.dataset.ready = "";
  setTimeout(() => ((late = true), hush_()), 1_500);
  wake();
});
Object.assign(window, { hotseat: { live, main: () => main, wall: () => wallOf, me, slow } });
