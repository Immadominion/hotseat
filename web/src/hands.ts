/** Everybody who is here, as a hand at the edge of the desk. Whoever only watches shows their fingers, whoever waits puts it up, and
 *  whoever is next puts it up highest. */
import { shine } from "./colours.ts";
import { KINDS, stand, type Person, type Who } from "./crowd.ts";

/** How many there is room for. The rest are a number. */
const most = (wide: number) => Math.max(5, Math.min(16, Math.floor(wide / 88)));

export class Hands {
  readonly #root: HTMLElement;
  readonly #all = new Map<number, { e: HTMLElement; tag: HTMLElement; note: HTMLElement }>();
  readonly #more: HTMLElement;
  #press: ((n: number, at: HTMLElement) => void) | undefined;
  constructor(root: HTMLElement, press?: (n: number, at: HTMLElement) => void) {
    this.#root = root;
    this.#press = press;
    this.#more = Object.assign(document.createElement("p"), { className: "more", hidden: true });
    root.append(this.#more);
  }

  show(who: Who[], wide: number): void {
    const seen = stand(who, most(wide));
    for (const [n, h] of this.#all)
      if (!seen.some(({ p }) => p.n === n)) {
        h.e.dataset.doing = "gone";
        this.#all.delete(n);
        setTimeout(() => h.e.remove(), 500);
      }
    for (const { p, x } of seen) {
      const h = this.#all.get(p.n) ?? this.#make(p);
      h.e.style.left = `${(x * 100).toFixed(2)}%`;
      if (h.e.dataset.doing !== p.doing) requestAnimationFrame(() => (h.e.dataset.doing = p.doing));
      h.e.toggleAttribute("data-named", !!p.named);
      h.e.style.setProperty("--c", shine(p.colour));
      if (h.tag.textContent !== p.name) h.tag.textContent = p.name;
      if (h.note.textContent !== (p.note ?? "")) h.note.textContent = p.note ?? "";
    }
    this.#more.hidden = who.length <= seen.length;
    this.#more.textContent = `and ${who.length - seen.length} more`;
  }
  /** Only the note under one name, which changes every second. */
  note(n: number, text: string): void {
    const h = this.#all.get(n);
    if (h && h.note.textContent !== text) h.note.textContent = text;
  }

  #make(p: Person) {
    const e = document.createElement(this.#press ? "button" : "div");
    e.className = "hand";
    e.dataset.doing = "gone";
    e.style.setProperty("--k", String(p.n % KINDS));
    e.style.setProperty("--wait", `${-((p.n * 0.37) % 3)}s`);
    const arm = document.createElement("i");
    arm.append(document.createElement("i"));
    const label = document.createElement("span");
    const tag = document.createElement("b");
    const note = document.createElement("small");
    label.append(tag, note);
    e.append(label, arm);
    if (this.#press) e.onclick = () => this.#press!(p.n, e);
    this.#root.append(e);
    const h = { e, tag, note };
    this.#all.set(p.n, h);
    return h;
  }
}
