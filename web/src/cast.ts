/** What stands around the computers on the page for OBS. What it says and where is in onair.ts, the same as on a stream that goes
 *  through us. The page thinks in pixels of a picture 1920 wide. */
import { generate } from "lean-qr";
import { hexOf, LIGHT, shine, type Rgb } from "./colours.ts";
import type { Item } from "./onair.ts";
import type { Rect } from "./panes.ts";

export interface Frame {
  key: string;
  rect: Rect;
  wide: number;
  colour: Rgb;
  seen: number;
}

export class Cast {
  readonly #root: HTMLElement;
  readonly #all = new Map<string, HTMLElement>();
  #link = "";
  constructor(root: HTMLElement) {
    this.#root = root;
  }

  /** `x`, `y`: where our picture begins in a window of another shape. */
  show(items: Item[], frames: Frame[], link: string, x: number, y: number): void {
    this.#root.style.transform = `translate(${x}px, ${y}px)`;
    const gone = new Set(this.#all.keys());
    const get = (id: string, make: () => HTMLElement): HTMLElement => {
      gone.delete(id);
      let e = this.#all.get(id);
      if (!e) this.#all.set(id, (e = make())), this.#root.append(e);
      return e;
    };
    const el = (name: string, ...inside: Node[]) => {
      const e = document.createElement(name);
      e.append(...inside);
      return e;
    };
    for (const f of frames) {
      const s = get(`frame ${f.key}`, () => Object.assign(el("i"), { className: "frame" })).style;
      const k = f.rect;
      s.transform = `translate(${k.x - x - f.wide}px, ${k.y - y - f.wide}px)`;
      [s.width, s.height, s.borderWidth] = [`${k.w + f.wide * 2}px`, `${k.h + f.wide * 2}px`, `${f.wide}px`];
      s.borderRadius = `${f.wide + Math.max(4, k.w * 0.0075)}px`;
      s.setProperty("--c", hexOf(f.colour));
      s.opacity = f.seen > 0.99 ? "" : String(f.seen);
    }
    for (const i of items) {
      if (i.k === "words") {
        const e = get(i.id, () => el("p", el("i"), el("span")));
        const text = e.lastElementChild!;
        if (text.textContent !== i.text) text.textContent = i.text;
        const s = e.style;
        s.transform = `translate(${i.x}px, ${i.y}px) translate(${-50 * i.anchor}%, -50%)`;
        [s.fontSize, s.maxWidth, s.opacity, s.color] = [`${i.size}px`, `${i.room}px`, String(1 - (i.soft ?? 0)), i.ink ?? LIGHT];
        s.setProperty("--dot", i.dot ? shine(i.dot) : "");
        e.toggleAttribute("data-dot", !!i.dot);
        e.toggleAttribute("data-bold", !!i.bold);
      } else if (i.k === "line") {
        const e = get(i.id, () => Object.assign(el("div", el("i"), el("b"), el("i")), { className: "line" }));
        const [on, said, rest] = [...e.children] as HTMLElement[];
        const s = e.style;
        s.transform = `translate(${i.x}px, ${i.y}px) translateY(-50%)`;
        [s.width, s.fontSize] = [`${i.w}px`, `${i.size ?? 0}px`];
        s.setProperty("--wide", `${i.wide}px`);
        s.setProperty("--c", shine(i.colour));
        if (said!.textContent !== (i.text ?? "")) said!.textContent = i.text ?? "";
        on!.style.flexGrow = String(i.left);
        rest!.style.flexGrow = String(1 - i.left);
      } else {
        const e = get(i.id, () => el("canvas")) as HTMLCanvasElement;
        if (this.#link !== link) generate((this.#link = link)).toCanvas(e, { on: [0x15, 0x15, 0x1c, 255], off: [0, 0, 0, 0], padX: 0, padY: 0 });
        const s = e.style;
        s.transform = `translate(${i.x}px, ${i.y}px)`;
        [s.width, s.height, s.padding, s.borderRadius] = [`${i.size}px`, `${i.size}px`, `${i.size * 0.085}px`, `${i.size * 0.1}px`];
      }
    }
    for (const id of gone) {
      if (id === "code") this.#link = "";
      this.#all.get(id)!.remove();
      this.#all.delete(id);
    }
  }
}
