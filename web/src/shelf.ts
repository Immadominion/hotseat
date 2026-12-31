/** The games, standing side by side like tapes on a shelf. One is always pulled out, and shows itself being played. One press puts it on.
 *  The last one is blank: that is for whatever somebody brings themselves. */
import type { With } from "./live.ts";

interface Game {
  id: string;
  name: string;
  line: string;
  kind: string;
  with: With[];
  players: number;
  by?: string;
  licence?: string;
  link?: string;
  colour?: string;
  /** Leads the shelf. */
  front?: number;
  /** One somebody brought themselves. */
  size?: number;
  shared?: boolean;
  /** There is a picture of it. */
  pictured?: boolean;
}
interface Reply { wall: Game[]; mine: Game[]; play?: Game }
interface Hooks {
  /** Put it on. `from` is where its picture stands on the page. */
  pick(g: { id: string; name: string }, from: DOMRect, picture: string): void;
  /** What is on now. */
  now(): string;
  /** Whether this is somebody's own room, with a place for their own games. */
  own(): boolean;
  told(text: string): void;
  closed(): void;
}

export const el = <K extends keyof HTMLElementTagNameMap>(what: K, more: object = {}, ...inside: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = document.createElement(what);
  Object.assign(e, more);
  e.append(...inside);
  return e;
};
/** Black or white, whichever can be read on it. */
const dark = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
  return r * 0.299 + g * 0.587 + b * 0.114 > 150;
};
/** The same name always gets the same back. */
const seed = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
const OWN = ["#ff5136", "#6466ed", "#d3a9dd", "#f2b705", "#0e9f5b", "#0892b0"];
const HANDS: Record<With, string> = { mouse: "Mouse", pad: "Pad or keys", keys: "Typing" };
const GROUPS: [string, (g: Game) => boolean][] = [
  ["All at once", (g) => g.players > 1],
  ["One at a time", (g) => g.players < 2 && g.front !== undefined],
  ["Free classics", (g) => g.players < 2 && g.front === undefined],
];
export const PROMPT = (at: string) => `Make me something small that my viewers can do together on my stream, such as a game, a vote or a toy. Read ${at}/making first: it says how it has to be built, in one JavaScript file. Then ask me one question: what should it be about?`;

export class Shelf {
  readonly #root: HTMLElement;
  readonly #row: HTMLElement;
  readonly #h: Hooks;
  #all: Reply = { wall: [], mine: [] };
  #open = "";
  #coming: Promise<void> | undefined;
  #wide = matchMedia("(max-aspect-ratio: 9/10), (max-width: 760px) and (max-aspect-ratio: 5/4)");

  constructor(root: HTMLElement, h: Hooks) {
    this.#root = root;
    this.#row = root.querySelector("#tapes")!;
    // A plain mouse wheel only knows up and down, and the shelf runs sideways.
    this.#row.addEventListener("wheel", (e) => {
      if (this.#wide.matches || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      this.#row.scrollLeft += e.deltaY;
      e.preventDefault();
    }, { passive: false });
    this.#row.addEventListener("scroll", () => this.#ends(), { passive: true });
    addEventListener("resize", () => this.#ends());
    this.#h = h;
    root.querySelector<HTMLElement>("#shut")!.onclick = () => this.close();
    root.addEventListener("click", (e) => e.target === root && this.close());
    root.addEventListener("keydown", (e) => {
      const way = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!way || (e.target as Element).closest("input, textarea, select")) return;
      e.preventDefault();
      const all = [...this.#row.querySelectorAll<HTMLElement>(".tape")];
      const next = all[all.findIndex((t) => t.dataset.id === this.#open) + way];
      if (next) this.#pull(next.dataset.id!), next.querySelector<HTMLElement>(".back")!.focus();
    });
    // A file can be dropped anywhere on the page.
    let over = 0;
    const file = (e: DragEvent) => this.#h.own() && !!e.dataTransfer?.types.includes("Files");
    addEventListener("dragenter", (e) => file(e) && (over++, (document.body.dataset.drop = "")));
    addEventListener("dragleave", (e) => file(e) && --over <= 0 && ((over = 0), delete document.body.dataset.drop));
    addEventListener("dragover", (e) => file(e) && e.preventDefault());
    addEventListener("drop", (e) => {
      if (!file(e)) return;
      e.preventDefault();
      over = 0;
      delete document.body.dataset.drop;
      const f = e.dataTransfer!.files[0];
      if (f) void this.bring(f);
    });
  }

  get games(): Game[] {
    return [...this.#all.wall, ...this.#all.mine];
  }
  get opened(): boolean {
    return !this.#root.hidden;
  }

  /** What there is. Asked for again when it has changed. */
  load(): Promise<void> {
    return (this.#coming ??= fetch(`/games${location.search}`)
      .then((r) => r.json() as Promise<Reply>)
      .then((r) => {
        this.#all = r;
        if (this.opened) this.#draw();
      })
      .catch(() => {})
      .finally(() => (this.#coming = undefined)));
  }

  async open(which?: string): Promise<void> {
    this.#root.hidden = false;
    document.body.dataset.shelf = "";
    this.#open = which ?? this.#open;
    if (this.#all.wall.length) this.#draw();
    await this.load();
    this.#draw();
    this.#row.querySelector<HTMLElement>(".tape.pulled .back")?.focus({ preventScroll: true });
  }
  close(): void {
    if (!this.opened) return;
    this.#root.hidden = true;
    delete document.body.dataset.shelf;
    this.#row.querySelectorAll("video").forEach((v) => v.pause());
    this.#h.closed();
  }

  #draw(): void {
    const { wall, mine } = this.#all;
    const own = this.#h.own();
    const groups: [string, Game[]][] = [...(mine.length ? ([["Yours", mine]] as [string, Game[]][]) : []), ...GROUPS.map(([name, is]) => [name, wall.filter(is)] as [string, Game[]])].filter(([, g]) => g.length);
    const now = this.#h.now();
    if (!this.#open || (this.#open !== "bring" && !this.games.some((g) => g.id === this.#open))) this.#open = this.games.find((g) => g.id !== now)?.id ?? "";
    const key = JSON.stringify([groups, own, now]);
    if (this.#row.dataset.is !== key) {
      this.#row.dataset.is = key;
      this.#row.replaceChildren(
        ...(own ? [this.#blank()] : []),
        ...groups.map(([name, all]) => {
          const g = el("section", { className: "kind" }, el("h3", { textContent: name }), el("div", {}, ...all.map((x) => this.#tape(x, x.id === now))));
          g.style.setProperty("--n", String(all.length));
          return g;
        }),
      );
    }
    this.#pull(this.#open);
  }

  /** Where there is more, the shelf runs out into the dark. */
  #ends(): void {
    const r = this.#row;
    r.toggleAttribute("data-before", r.scrollLeft > 4);
    r.toggleAttribute("data-after", r.scrollLeft + r.clientWidth < r.scrollWidth - 4);
  }

  #pull(id: string): void {
    setTimeout(() => this.#ends(), 460);
    this.#open = id;
    for (const t of this.#row.querySelectorAll<HTMLElement>(".tape")) {
      const out = t.dataset.id === id;
      t.classList.toggle("pulled", out);
      t.querySelector(".back")!.setAttribute("aria-expanded", String(out));
      t.querySelector(".front")!.toggleAttribute("inert", !out);
      const v = t.querySelector("video");
      if (out && v) {
        v.src ||= v.dataset.src!;
        void v.play().catch(() => {});
      } else v?.pause();
      // On a full shelf the whole of it has to come into view, once it is as wide as it gets.
      if (out) setTimeout(() => t.isConnected && t.scrollIntoView({ block: this.#wide.matches ? "center" : "nearest", inline: "nearest", behavior: "smooth" }), this.#wide.matches ? 60 : 430);
    }
    for (const k of this.#row.querySelectorAll<HTMLElement>(".kind")) k.classList.toggle("has", !!k.querySelector(".pulled"));
  }

  #tape(g: Game, on: boolean): HTMLElement {
    const own = g.size !== undefined;
    const h = seed(g.id);
    const colour = g.colour ?? OWN[h % OWN.length]!;
    const t = el("article", { className: `tape${on ? " on" : ""}` });
    t.dataset.id = g.id;
    t.style.setProperty("--c", colour);
    t.style.setProperty("--ink", dark(colour) ? "#15151c" : "#f6f2fc");
    // Every back is cut a little differently, as they are when they come from different places. A long name is set narrow.
    const long = [...g.name].length;
    t.style.setProperty("--wdth", String(Math.round(Math.max(34, Math.min(151, 1080 / long + (h % 5) * 7)))));
    t.style.setProperty("--wght", String(700 + (h % 4) * 100));
    t.style.setProperty("--rond", String(((h >> 4) % 3) * 50));
    t.style.setProperty("--long", String(long));
    const back = el("button", { className: "back" }, el("span", { textContent: g.name }), el("i", { textContent: g.players > 1 ? String(g.players) : "1" }));
    back.ariaLabel = `${g.name}. ${g.line}`;
    back.onclick = () => (t.classList.contains("pulled") ? put() : this.#pull(g.id));
    back.onpointerenter = (e) => e.pointerType === "mouse" && (this.#hover = window.setTimeout(() => this.#pull(g.id), 90));
    back.onpointerleave = () => clearTimeout(this.#hover);
    const picture = own && !g.pictured ? "" : `/games/${g.id}/cover.jpg`;
    const film = el("div", { className: "film" });
    const img = el("img", { src: picture, alt: "", loading: "lazy", decoding: "async" });
    if (!picture) film.append(el("b", { textContent: g.name }));
    else if (own) film.append(img);
    else {
      const v = el("video", { muted: true, loop: true, playsInline: true, preload: "none" });
      v.dataset.src = `/games/${g.id}/play.mp4`;
      v.onplaying = () => film.classList.add("moving");
      img.onerror = () => film.classList.add("bare");
      film.append(img, v);
    }
    const put = () => this.#h.pick(g, film.getBoundingClientRect(), picture);
    const many = g.players > 1 ? `${g.players} play at once` : "One at a time";
    const small = el("small", {}, `${many} · ${g.with.map((w) => HANDS[w]).join(" or ")}`);
    if (g.by && g.by !== "Hotseat") small.append(" · by ", g.link ? el("a", { href: g.link, target: "_blank", rel: "noopener", textContent: g.by }) : g.by, ` · ${g.licence}`);
    const go = el("button", { className: "go", textContent: on ? "On now" : this.#h.own() ? "Put it on" : "Start with this", disabled: on });
    go.onclick = put;
    film.onclick = () => !on && put();
    t.append(back, el("div", { className: "front" }, film, el("div", { className: "words" }, el("h2", { textContent: g.name }), el("p", { textContent: g.line || "Yours." }), own ? this.#owned(g) : small, go)));
    if (g.id === "quiz" && this.#h.own()) {
      const ask = el("button", { className: "word", textContent: "Ask your own questions" });
      ask.onclick = () => this.#write(t);
      go.after(ask);
      if (this.#writing) this.#write(t);
    }
    return t;
  }
  #writing = false;

  /** Questions of one's own, written where the game stood. What was written is still there the next time. */
  #write(t: HTMLElement): void {
    this.#writing = true;
    const kept = (k: string) => localStorage.getItem(`quiz.${k}`) ?? "";
    const name = el("input", { type: "text", maxLength: 40, placeholder: "How well do you know me?", value: kept("name"), ariaLabel: "What the quiz is called", autocomplete: "off" });
    const text = el("textarea", { placeholder: "Where did I grow up?\nBy the sea\nIn the mountains\nIn a big city\n\nWhat was my first game?\n...", value: kept("text"), ariaLabel: "Your questions", spellcheck: true });
    name.oninput = () => localStorage.setItem("quiz.name", name.value);
    text.oninput = () => localStorage.setItem("quiz.text", text.value);
    const go = el("button", { className: "go", textContent: "Put it on" });
    go.onclick = async () => {
      if (!text.value.trim()) return text.focus();
      go.disabled = true;
      const on = await this.bring(new File([text.value], `${name.value.trim() || "My quiz"}.txt`), name.value.trim() || undefined);
      go.disabled = false;
      if (on) this.#writing = false;
    };
    const back = el("button", { className: "word", textContent: "Back to the quiz" });
    back.onclick = () => ((this.#writing = false), this.#draw());
    t.querySelector(".front")!.replaceChildren(el("div", { className: "words write" },
      el("h2", { textContent: "Your questions" }),
      el("small", { textContent: "The right answer goes first, then up to three wrong ones. We shuffle them. Leave an empty line before the next question." }),
      name, text, el("p", {}, go, back)));
  }
  #hover = 0;

  /** What can be done with one that somebody brought themselves. */
  #owned(g: Game): HTMLElement {
    const change = (x: Record<string, string>) => fetch(`/games/${g.id}?${new URLSearchParams(x)}`, { method: "PATCH" }).then(() => this.load());
    const many = el("select", { ariaLabel: "How many play at once" }, ...Array.from({ length: 8 }, (_, i) => el("option", { value: String(i + 1), textContent: i ? `${i + 1} play at once` : "One at a time", selected: g.players === i + 1 })));
    many.onchange = () => void change({ players: many.value });
    const link = `${location.origin}/?play=${g.id}`;
    const share = el("button", { className: "word", textContent: g.shared ? "Copy its link" : "Share it" });
    share.onclick = () => {
      if (g.shared) return void navigator.clipboard.writeText(link).then(() => this.#h.told("Copied. Whoever opens it starts a room with your game on."));
      if (share.dataset.sure) return void change({ shared: "yes" }).then(() => navigator.clipboard.writeText(link).catch(() => {})).then(() => this.#h.told("Link copied. Whoever opens it starts a room with your game on."));
      share.dataset.sure = "1";
      share.textContent = "Yes, it's mine to share";
    };
    const off = el("button", { className: "word", textContent: "Take it off" });
    off.onclick = () => {
      if (!off.dataset.sure) return void ((off.dataset.sure = "1"), (off.textContent = "Take it off for good"));
      void fetch(`/games/${g.id}`, { method: "DELETE" }).then(() => this.load());
    };
    return el("small", { className: "owned" }, many, share, off);
  }

  #blank(): HTMLElement {
    const t = el("article", { className: "tape blank" });
    t.dataset.id = "bring";
    t.style.setProperty("--long", "5");
    t.style.setProperty("--wdth", "151");
    t.style.setProperty("--wght", "800");
    t.style.setProperty("--rond", "100");
    const back = el("button", { className: "back" }, el("span", { textContent: "Yours" }), el("i", { textContent: "+" }));
    back.ariaLabel = "Bring your own game";
    back.onclick = () => this.#pull("bring");
    back.onpointerenter = (e) => e.pointerType === "mouse" && (this.#hover = window.setTimeout(() => this.#pull("bring"), 90));
    back.onpointerleave = () => clearTimeout(this.#hover);
    const file = el("input", { type: "file", hidden: true, accept: ".html,.htm,.js,.gb,.gbc,.gba,.nes,.sfc,.smc,.md,.gen,.tic,.wasm,.wad,.zip,.txt" });
    file.onchange = () => file.files?.[0] && void this.bring(file.files[0]);
    const choose = el("button", { className: "go", textContent: "Choose a file" });
    choose.onclick = () => file.click();
    const ask = el("button", { className: "word", textContent: "Copy the words for my AI" });
    ask.onclick = () => void navigator.clipboard.writeText(PROMPT(location.origin)).then(() => ((ask.textContent = "Copied. Paste it to your AI."), setTimeout(() => (ask.textContent = "Copy the words for my AI"), 2_400)));
    t.append(
      back,
      el("div", { className: "front" },
        el("div", { className: "words" },
          el("h2", { textContent: "Bring your own" }),
          el("p", { textContent: "Drop a file anywhere on this page. Something you built for the web, questions for a quiz, a game cartridge, a Doom level, a DOS game." }),
          el("small", { textContent: "One file, up to 40 MB: .html, .js, .txt, .gb, .gba, .nes, .sfc, .md, .tic, .wasm, .wad or .zip. Only bring what you have the right to use." }),
          choose, file,
          el("p", { className: "or" }, "Nothing yet? Any AI can make one in a few minutes. ", ask),
        )));
    return t;
  }

  async bring(f: File, name?: string): Promise<boolean> {
    this.#h.told(`Bringing in ${name ?? f.name}`);
    const said = await fetch("/games", { method: "POST", headers: { "x-name": encodeURIComponent(f.name), "content-type": "application/octet-stream", ...(name ? { "x-called": encodeURIComponent(name) } : {}) }, body: f })
      .then((r) => r.json() as Promise<{ game?: Game; why?: string }>)
      .catch(() => ({ why: "That did not get through. Try again in a moment." }) as { game?: Game; why?: string });
    if (!said.game) return this.#h.told(said.why ?? "That did not work. Try again in a moment."), false;
    await this.load();
    const at = this.#row.querySelector(".tape.pulled .front")?.getBoundingClientRect() ?? new DOMRect(innerWidth / 2 - 80, innerHeight / 2 - 45, 160, 90);
    this.#h.pick(said.game, at, "");
    return true;
  }
}
