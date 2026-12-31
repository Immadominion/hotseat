/** A controller, whatever somebody has in their hands: a real one, the keys of a keyboard, or a thumb on each side of a phone. */
import type { Playing } from "./live.ts";

export const BIT = { up: 1, down: 2, left: 4, right: 8, a: 16, b: 32, x: 64, y: 128, l: 256, r: 512, start: 1024, select: 2048 } as const;
type Button = keyof typeof BIT;
const KEYS: Record<string, Button> = {
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", KeyW: "up", KeyS: "down", KeyA: "left", KeyD: "right",
  Space: "a", KeyZ: "a", KeyJ: "a", KeyX: "b", KeyK: "b", KeyC: "x", KeyU: "x", KeyV: "y", KeyI: "y", KeyQ: "l", KeyE: "r", Enter: "start", ShiftLeft: "select", ShiftRight: "select",
};
/** What is written on the key somebody would press for it. */
const CAP: Partial<Record<Button, string>> = { a: "Space", b: "X", x: "C", y: "V", l: "Q", r: "E", start: "Enter", select: "Shift" };
/** The buttons of a controller as browsers count them. */
const REAL: Button[] = ["a", "b", "x", "y", "l", "r", "l", "r", "select", "start", "start", "start", "up", "down", "left", "right"];

/** What to press, for somebody at a keyboard. */
export function caps(p: Playing): [string, string][] {
  if (!p.with?.includes("pad")) return [];
  const all: [string, string][] = [["← ↑ ↓ →", p.labels?.move ?? "Move"]];
  for (const b of ["a", "b", "x", "y", "l", "r", "start", "select"] as const) if (p.labels?.[b]) all.push([CAP[b]!, p.labels[b]]);
  return all;
}

export class Pad {
  readonly #send: (held: number) => void;
  /** Somebody pressed something on a controller and has none in the game yet. */
  readonly #wants: () => void;
  readonly #ui: HTMLElement;
  #keys = 0;
  #thumbs = 0;
  #real = 0;
  #sent = 0;
  #on = false;
  #may = false;
  #looking = 0;
  #drawn = "";
  constructor(ui: HTMLElement, send: (held: number) => void, wants: () => void) {
    this.#ui = ui;
    this.#send = send;
    this.#wants = wants;
    addEventListener("keydown", (e) => {
      const b = KEYS[e.code];
      if (!b || !this.#may || e.metaKey || e.ctrlKey || e.altKey || writing(e.target)) return;
      e.preventDefault();
      if (e.repeat) return;
      this.#keys |= BIT[b];
      this.#tell();
    });
    addEventListener("keyup", (e) => {
      const b = KEYS[e.code];
      if (b) (this.#keys &= ~BIT[b]), this.#tell();
    });
    addEventListener("blur", () => this.#nothing());
    // Browsers say nothing of a controller until something on it has been pressed.
    addEventListener("gamepadconnected", () => this.#look());
    this.#thumb();
  }

  /** `may`: this game is played with one, and we could have one. `on`: we have it. */
  set(p: Playing, may: boolean, on: boolean, touch: boolean): void {
    this.#may = may;
    if (this.#on && !on) this.#nothing();
    this.#on = on;
    const shown = on && touch;
    this.#ui.hidden = !shown;
    if (shown) this.#draw(p);
    if (may) this.#look();
  }

  #tell(): void {
    const held = this.#keys | this.#thumbs | this.#real;
    if (held === this.#sent) return;
    const fresh = held & ~this.#sent;
    this.#sent = held;
    if (this.#on) this.#send(held);
    else if (fresh && this.#may) this.#wants();
  }
  #nothing(): void {
    this.#keys = this.#thumbs = this.#real = 0;
    this.#tell();
  }

  #look(): void {
    if (this.#looking) return;
    const step = () => {
      const pads = this.#may ? navigator.getGamepads().filter((g) => g?.connected) : [];
      this.#looking = pads.length ? requestAnimationFrame(step) : 0;
      let held = 0;
      for (const g of pads) {
        g!.buttons.forEach((b, i) => b.pressed && REAL[i] && (held |= BIT[REAL[i]!]));
        const [x = 0, y = 0] = g!.axes;
        if (x < -0.4) held |= BIT.left;
        if (x > 0.4) held |= BIT.right;
        if (y < -0.4) held |= BIT.up;
        if (y > 0.4) held |= BIT.down;
      }
      this.#real = held;
      this.#tell();
    };
    this.#looking = requestAnimationFrame(step);
  }

  /** On glass: a round field for the way to go, and the buttons this game has. */
  #draw(p: Playing): void {
    const has = (["a", "b", "x", "y", "l", "r", "start", "select"] as const).filter((b) => p.labels?.[b] || (!p.labels && (b === "a" || b === "b" || b === "start")));
    const key = JSON.stringify([p.key, has]);
    if (key === this.#drawn) return;
    this.#drawn = key;
    const fire: Button[] = has.filter((x) => x !== "start" && x !== "select");
    const say = (b: Button) => p.labels?.[b] ?? { a: "A", b: "B", start: "Start" }[b as "a"];
    const button = (b: Button, small = false) => {
      const e = Object.assign(document.createElement("i"), { className: small ? "small" : `round n${fire.indexOf(b)}`, textContent: say(b) });
      e.dataset.b = b;
      return e;
    };
    const stick = Object.assign(document.createElement("div"), { className: "stick" });
    stick.append(document.createElement("i"));
    const field = Object.assign(document.createElement("div"), { className: "field" });
    field.append(...fire.map((b) => button(b)));
    const row = Object.assign(document.createElement("div"), { className: "row" });
    row.append(...has.filter((b) => b === "start" || b === "select").map((b) => button(b, true)));
    this.#ui.replaceChildren(stick, row, field);
  }
  #thumb(): void {
    const at = new Map<number, number>();
    const sum = () => ((this.#thumbs = [...at.values()].reduce((a, b) => a | b, 0)), this.#tell());
    const way = (e: PointerEvent): number => {
      const stick = this.#ui.querySelector<HTMLElement>(".stick");
      if (!stick) return 0;
      const r = stick.getBoundingClientRect();
      const [x, y] = [(e.clientX - r.x) / r.width - 0.5, (e.clientY - r.y) / r.height - 0.5];
      const far = Math.hypot(x, y);
      const k = Math.min(1, 0.3 / Math.max(0.001, far));
      (stick.firstElementChild as HTMLElement).style.transform = `translate(${x * k * r.width}px, ${y * k * r.height}px)`;
      if (far < 0.1) return 0;
      // Eight ways, so that a thumb that is a little off still goes straight.
      const a = Math.round(Math.atan2(y, x) / (Math.PI / 4));
      return [BIT.right, BIT.right | BIT.down, BIT.down, BIT.down | BIT.left, BIT.left, BIT.left | BIT.up, BIT.up, BIT.up | BIT.right][(a + 8) % 8]!;
    };
    const which = (e: PointerEvent) => {
      const b = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.dataset.b as Button | undefined;
      return b ? BIT[b] : 0;
    };
    const sticks = new Set<number>();
    this.#ui.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if ((e.target as Element).closest(".stick")) sticks.add(e.pointerId), at.set(e.pointerId, way(e));
      else at.set(e.pointerId, which(e));
      sum();
    });
    this.#ui.addEventListener("pointermove", (e) => at.has(e.pointerId) && (at.set(e.pointerId, sticks.has(e.pointerId) ? way(e) : which(e)), sum()));
    const up = (e: PointerEvent) => {
      if (!at.delete(e.pointerId)) return;
      if (sticks.delete(e.pointerId)) (this.#ui.querySelector(".stick")!.firstElementChild as HTMLElement).style.transform = "";
      sum();
    };
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
  }
}
export const writing = (t: EventTarget | null): boolean => !!(t as HTMLElement | null)?.closest?.("input, textarea, [contenteditable]");
