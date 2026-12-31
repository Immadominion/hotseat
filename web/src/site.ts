/** What is on the screen in the picture: a page where people watch a stream. The live computer is its player, and that is real, and so
 *  is who has the mouse. The people talking beside it are drawn, like the rest of the picture. */
import { shine } from "./colours.ts";

/** The page is this large, and the player lies here in it (art/scene/fit.py knows it too). */
export const PAGE = { w: 1600, h: 900 };
export const PLAYER = { x: 30, y: 30, w: 1160, h: 652.5 };

const CHAT = { x: 1222, w: 350, y: 30, h: 840 };
const TALK: [string, string][] = [
  ["mia", "my turn next"], ["tobi", "LEFT"], ["ada", "no no no"], ["jun", "who pushed me"], ["leo", "W"], ["kay", "go go go"], ["sam", "so close"], ["zee", "give it to me"],
  ["noor", "chat is this real"], ["tobi", "one more"], ["mia", "LMAO"], ["ife", "hold my drink"], ["leo", "let them cook"], ["jun", "wait it worked"], ["ada", "again"], ["kay", "I can do it in one go"], ["zee", "nooo"], ["sam", "that was my cat"],
];
const TINTS = ["#8f8bff", "#ff6a4d", "#f0a8ff", "#ffd27a", "#7fd6ff", "#9be8b4"];

interface Line { name: string; text: string; tint: string; rows: string[]; news: boolean }
export interface Facts {
  /** What the stream is called, and what somebody who looks at it can do. */
  title: string;
  hint: string;
  /** Who has the mouse, and how long they have it for. */
  who: { name: string; colour: string } | undefined;
  left: string;
}

const FACE = "Flex, system-ui, sans-serif";
const SIZE = 31;
const ROW = 38;
const GAP = 15;

export class Site {
  readonly canvas = document.createElement("canvas");
  readonly #c: CanvasRenderingContext2D;
  readonly #lines: Line[] = [];
  #next = 0;
  #at = 0;
  #slid = 1;
  #told = "";
  #said = 0;
  #k = 0;
  constructor() {
    this.#c = this.canvas.getContext("2d", { alpha: false })!;
  }
  #line(name: string, text: string, tint: string, news = false): void {
    const c = this.#c;
    c.font = `600 ${SIZE}px ${FACE}`;
    const first = c.measureText(`${name} `).width;
    c.font = `450 ${SIZE}px ${FACE}`;
    const rows = [""];
    for (const w of text.split(" ")) {
      const now = `${rows.at(-1)}${rows.at(-1) ? " " : ""}${w}`;
      if (c.measureText(now).width + (rows.length === 1 ? first : 0) > CHAT.w - 24 && rows.at(-1)) rows.push(w);
      else rows[rows.length - 1] = now;
    }
    this.#lines.push({ name, text, tint, rows, news });
    if (this.#lines.length > 16) this.#lines.shift();
  }
  /** True when it looks different from before. `calm`: nothing moves by itself. */
  step(t: number, wide: number, facts: Facts, calm: boolean): boolean {
    // As sharp as it is shown, in steps, so that it is not made anew for every size of the window.
    const k = Math.min(1.25, Math.max(0.5, Math.ceil((wide / PAGE.w) * 4) / 4));
    let fresh = k !== this.#k;
    if (fresh) (this.#k = k), (this.canvas.width = PAGE.w * k), (this.canvas.height = PAGE.h * k);
    if (!this.#lines.length) for (let i = 0; i < 12; i++) this.#talk();
    const holder = facts.who?.name ?? "";
    if (holder !== this.#told) {
      if (holder) this.#line(holder, "has the mouse", shine(facts.who!.colour), true), (this.#at = t), (this.#next = t + 2_400);
      this.#told = holder;
      fresh = true;
    }
    const now = `${holder} ${facts.left} ${facts.title} ${facts.hint}`;
    if (now !== this.#was) (this.#was = now), (fresh = true);
    if (!calm && t > this.#next) {
      this.#talk();
      this.#at = t;
      this.#next = t + 1_100 + Math.random() * 2_600;
    }
    const slid = calm ? 1 : Math.min(1, (t - this.#at) / 260);
    if (slid !== this.#slid) (this.#slid = slid), (fresh = true);
    if (fresh) this.#draw(facts);
    return fresh;
  }
  #was = "";
  #talk(): void {
    const [name, text] = TALK[this.#said++ % TALK.length]!;
    this.#line(name, text, TINTS[[...name].reduce((a, x) => a + x.charCodeAt(0), 0) % TINTS.length]!);
  }
  #draw(f: Facts): void {
    const c = this.#c;
    c.setTransform(this.#k, 0, 0, this.#k, 0, 0);
    c.fillStyle = "#0c0c12";
    c.fillRect(0, 0, PAGE.w, PAGE.h);
    c.textBaseline = "alphabetic";
    // chat
    c.save();
    c.beginPath();
    c.roundRect(CHAT.x, CHAT.y, CHAT.w, CHAT.h, 18);
    c.fillStyle = "#191922";
    c.fill();
    c.clip();
    const ease = 1 - (1 - this.#slid) ** 3;
    let y = CHAT.y + CHAT.h - 26 + (1 - ease) * (ROW * (this.#lines.at(-1)?.rows.length ?? 1) + GAP);
    for (let i = this.#lines.length - 1; i >= 0 && y > CHAT.y; i--) {
      const l = this.#lines[i]!;
      const top = y - (l.rows.length - 1) * ROW;
      c.globalAlpha = i === this.#lines.length - 1 ? ease : 1;
      if (l.news) {
        c.fillStyle = `${l.tint}38`;
        c.beginPath();
        c.roundRect(CHAT.x + 8, top - SIZE - 1, CHAT.w - 16, ROW * l.rows.length + 10, 10);
        c.fill();
      }
      c.font = `600 ${SIZE}px ${FACE}`;
      c.fillStyle = l.tint;
      c.fillText(l.name, CHAT.x + 20, top);
      const first = c.measureText(`${l.name} `).width;
      c.font = `450 ${SIZE}px ${FACE}`;
      c.fillStyle = "#f1edf8";
      l.rows.forEach((r, n) => c.fillText(r, CHAT.x + 20 + (n ? 0 : first), top + n * ROW));
      y = top - ROW - GAP;
    }
    c.restore();
    // under the player: whose stream, that it is live, and who has the mouse
    const base = PLAYER.y + PLAYER.h;
    const mid = (base + PAGE.h - 24) / 2;
    c.fillStyle = "#6466ed";
    c.beginPath();
    c.arc(112, mid, 66, 0, 7);
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = "#e2b5e6";
    c.beginPath();
    c.ellipse(112, mid + 74, 62, 44, 0, 0, 7);
    c.fill();
    c.fillStyle = "#6b3526";
    c.beginPath();
    c.roundRect(97, mid + 8, 30, 36, 12);
    c.fill();
    c.fillStyle = "#14121a";
    c.beginPath();
    c.arc(112, mid - 10, 33, 0, 7);
    c.fill();
    c.strokeStyle = "#f6f2fc";
    c.lineWidth = 9;
    c.beginPath();
    c.arc(112, mid - 6, 40, Math.PI * 1.02, Math.PI * 1.98);
    c.stroke();
    c.fillStyle = "#f6f2fc";
    for (const x of [64, 142]) c.beginPath(), c.roundRect(x, mid - 18, 18, 34, 9), c.fill();
    c.restore();
    c.fillStyle = "#ff5136";
    c.beginPath();
    c.roundRect(212, mid - 62, 92, 42, 10);
    c.fill();
    c.fillStyle = "#fff";
    c.font = `600 28px ${FACE}`;
    c.textAlign = "center";
    c.fillText("LIVE", 258, mid - 31);
    c.textAlign = "left";
    c.fillStyle = "#f6f2fc";
    c.font = `600 40px ${FACE}`;
    // The longest title still ends before the chat begins.
    const wide = c.measureText(f.title).width / (PLAYER.x + PLAYER.w - 324);
    if (wide > 1) c.font = `600 ${40 / wide}px ${FACE}`;
    c.fillText(f.title, 324, mid - 27 - (wide > 1 ? 20 - 20 / wide : 0) / 2);
    c.font = `500 34px ${FACE}`;
    const who = f.who;
    c.fillStyle = who ? shine(who.colour) : "#b9b2c8";
    c.fillText(who ? `${who.name} has the mouse` : f.hint, 212, mid + 40);
    if (who && f.left) {
      const w = c.measureText(`${who.name} has the mouse  `).width;
      c.fillStyle = "#f6f2fc";
      c.fillText(f.left, 212 + w, mid + 40);
    }
  }
}
