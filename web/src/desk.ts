/** What the streamer can do, and where on the desk it is. The things on it are the buttons: press one and you lean towards it, and
 *  what there is to say about it stands beside it. Nothing else is on the page until then. */
import { generate } from "lean-qr";
import { Cam } from "./cam.ts";
import { shine } from "./colours.ts";
import { lasts, placesLeft, type Live, type Mine, type RoomState, type Way } from "./live.ts";
import type { Pov, Thing } from "./pov.ts";
import { money } from "./till.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const show = (id: string, on: boolean) => $(id).toggleAttribute("hidden", !on);
const text = (id: string, to: string) => $(id).textContent !== to && ($(id).textContent = to);
const press = (id: string, on: boolean) => $(id).setAttribute("aria-pressed", String(on));
/** Those one leans towards. The games have a page of their own, and the big button simply works. */
export type Near = Exclude<Thing, "games" | "everyone">;

const TURNS = [30, 60, 120, 300, 600];
const COPIED_MS = 1_800;
type Go = Way | "obs";
/** Where the address and the key are found, in the words those places use themselves. */
const HOW: Record<Go, { name: string; page?: string; at?: string; steps: string; after?: string; address: boolean }> = {
  x: { name: "X", page: "https://x.com/i/live-studio", at: "Open X Live Studio", steps: "Press New Livestream and make a source. X shows you an address and a stream key.", after: "Now press Go Live on X, and you are on.", address: true },
  youtube: { name: "YouTube", page: "https://studio.youtube.com", at: "Open YouTube Studio", steps: "Press Create, then Go live. The stream key is on the page that opens.", address: false },
  twitch: { name: "Twitch", page: "https://dashboard.twitch.tv/settings/stream", at: "Open your Twitch settings", steps: "Your primary stream key is at the top.", address: false },
  kick: { name: "Kick", page: "https://kick.com/dashboard/settings/stream", at: "Open your Kick settings", steps: "Copy the stream address and the key.", address: true },
  other: { name: "it", steps: "Anywhere that gives you an RTMP address and a key.", address: true },
  obs: { name: "OBS", steps: "Add a Browser source in OBS, 1920 by 1080, and paste this link. Your viewers' names and hands are in it.", address: false },
};

export class Desk {
  readonly cam: Cam;
  readonly #live: Live;
  readonly #pov: Pov;
  readonly #moved: () => void;
  /** What we lean towards. */
  near: Near | undefined;
  mine: Mine | undefined;
  #r: RoomState | undefined;
  #way: Go = "x";
  #signing = false;
  /** The stream stops on the second press, so a slip of the hand does not end an evening. */
  #sure = 0;
  #copied = new Map<string, number>();
  #keys: ((key: string) => void)[] = [];
  #looks: (() => void)[] = [];
  #fields = new Map<HTMLInputElement, () => string>();
  /** What they have done here before, so that the light goes on to the next thing. */
  #done = new Set<string>();
  #where = "";
  #qr = "";

  constructor(live: Live, pov: Pov, worklet: string, on: { moved(): void; games(): void }) {
    this.#live = live;
    this.#pov = pov;
    this.#moved = on.moved;
    this.cam = new Cam($<HTMLVideoElement>("self"), worklet, () => (this.#look(), on.moved()));
    const say = (id: string, m: () => object | undefined) => ($(id).onclick = () => {
      const x = m();
      if (x) live.say(x);
    });
    for (const [t, e] of pov.things) {
      if (t === "games") e.onclick = () => (this.lean(undefined), on.games());
      else if (t !== "everyone") e.onclick = () => this.lean(this.near === t ? undefined : t);
    }
    $("t-everyone").onclick = () => {
      this.lean(undefined);
      this.done("everyone");
      live.say({ t: this.#together ? "over" : "everyone" });
    };
    say("again", () => ({ t: "over" }));
    say("keepit", () => ({ t: "keep" }));
    say("putback", () => ({ t: "back" }));

    // ---- the challenge and the rules ----
    this.#field("goal", () => this.#r?.den?.goal ?? "", (to) => (this.done("rules"), live.say({ t: "goal", to })));
    this.#field("name", () => this.#r?.den?.name ?? "", (to) => live.say({ t: "name", to }));
    $("name").addEventListener("input", () => this.#size());
    // It is written on the note while it is typed.
    $<HTMLInputElement>("goal").addEventListener("input", (e) => this.#write((e.target as HTMLInputElement).value));
    for (const b of document.querySelectorAll<HTMLElement>("[data-say]")) b.onclick = () => this.#say(b.dataset.say!, b);
    $<HTMLFormElement>("charge").onsubmit = (e) => {
      e.preventDefault();
      const n = Math.round(Number($<HTMLInputElement>("dollars").value.replace(",", ".")) * 100);
      if (!(n >= 1)) return $("dollars").focus();
      if (!$<HTMLInputElement>("wallet").value.trim()) return $("wallet").focus();
      live.say({ t: "price", n, to: $<HTMLInputElement>("wallet").value.trim() });
      this.#asking = "";
      this.#look();
    };
    $<HTMLFormElement>("points").onsubmit = (e) => {
      e.preventDefault();
      const n = Math.round(Number($<HTMLInputElement>("cost").value.replace(/\D/g, "")));
      if (n >= 1) live.say({ t: "cost", n }), live.say({ t: "free", on: false });
      this.#asking = "";
      this.#look();
    };

    // ---- going live ----
    for (const b of $("ways").children as HTMLCollectionOf<HTMLElement>) b.onclick = () => ((this.#way = b.dataset.way as Go), (this.#how = ""), this.#look());
    $<HTMLFormElement>("keys").onsubmit = (e) => {
      e.preventDefault();
      this.#air();
    };
    say("forget", () => ({ t: "forget", to: this.#way }));
    $("cam").onclick = () => void this.cam.see(!this.cam.seen);
    $("mic").onclick = () => void this.cam.hear(!this.cam.heard);

    // ---- links ----
    const here = () => `${location.origin}/${this.#r!.den!.login}`;
    $("link").onclick = () => (this.done("invite"), this.#copy("link", here()));
    const key = (on: boolean) => new Promise<string>((ok, no) => {
      this.#keys.push((k) => ok(`${location.origin}/mcp/${k}`));
      setTimeout(no, 4_000);
      live.say({ t: "key", on });
    });
    $("helper").onclick = () => this.#copy("helper", key(false));
    $("anew").onclick = () => this.#copy("anew", key(true));
    this.#obs = (fresh) => {
      if (!fresh) return this.#copy("obs", `${here()}/view/${live.peek}`);
      this.#copy("obs", new Promise<string>((ok, no) => {
        this.#looks.push(() => ok(`${here()}/view/${live.peek}`));
        setTimeout(no, 4_000);
        live.say({ t: "look" });
      }));
    };
    addEventListener("beforeunload", (e) => {
      if (!this.#signing && (this.#r?.den?.air === "live" || this.#r?.den?.air === "down")) e.preventDefault();
    });
  }
  #obs: (fresh: boolean) => void;
  #how = "";
  /** A form under the rules that is being filled in. */
  #asking: "" | "charge" | "points" = "";
  get #together(): boolean {
    return (this.#r?.program.players ?? 1) > 1;
  }

  /** Towards one of the things, or back. */
  lean(t: Near | undefined): void {
    if (this.near === t) return;
    this.near = t;
    this.#asking = "";
    for (const x of ["invite", "rules", "robot", "live"] as const) show(`p-${x}`, x === t);
    if (t) document.body.dataset.near = t;
    else delete document.body.dataset.near;
    document.body.toggleAttribute("data-right", !!t && this.#pov.right(t));
    if (t === "live" || t === "rules") this.#live.say({ t: "mine" });
    if (t === "robot") this.done("robot");
    this.#look();
    this.#moved();
    if (t === "rules" && matchMedia("(hover: hover)").matches) setTimeout(() => this.near === "rules" && $("goal").focus({ preventScroll: true }), 420);
  }

  hear(r: RoomState): void {
    this.#r = r;
    if (this.#where !== r.den!.login) {
      this.#where = r.den!.login;
      try {
        this.#done = new Set(JSON.parse(localStorage.getItem(`done:${this.#where}`) ?? "[]") as string[]);
      } catch {}
      if (r.den!.way) this.#way = r.den!.way;
      this.#live.say({ t: "mine" });
    }
    this.#look();
  }
  own(m: Mine): void {
    this.mine = m;
    this.#how = "";
    this.#look();
  }
  done(what: string): void {
    if (this.#done.has(what)) return;
    this.#done.add(what);
    try {
      localStorage.setItem(`done:${this.#where}`, JSON.stringify([...this.#done]));
    } catch {}
    this.#look();
  }

  /** The one thing that comes next. Nothing, once it all runs by itself. */
  get next(): Thing | undefined {
    const r = this.#r;
    const d = r?.den;
    if (!r || !d) return undefined;
    const others = r.people.length > 1;
    if (!this.#done.has("games")) return "games";
    if (!others && !this.#done.has("invite")) return "invite";
    if (d.air === "off" && !d.looking && !this.#done.has("live")) return "live";
    if (others && !this.#done.has("everyone")) return "everyone";
    return undefined;
  }

  key(k: string): void {
    for (const f of this.#keys.splice(0)) f(k);
  }
  look(): void {
    for (const f of this.#looks.splice(0)) f();
  }

  #air(): void {
    const d = this.#r!.den!;
    if (d.air === "going") return;
    if (d.air !== "off") {
      if (this.#sure > performance.now()) return (this.#sure = 0), this.#live.say({ t: "stop" });
      this.#sure = performance.now() + 3_000;
      setTimeout(() => this.#look(), 3_050);
      return this.#look();
    }
    if (this.#way === "obs") return this.done("live"), this.#obs(false);
    const [to, key] = [$<HTMLInputElement>("to"), $<HTMLInputElement>("key")];
    const saved = this.mine?.ways.includes(this.#way);
    if (!saved || key.value.trim()) {
      if (HOW[this.#way].address && !to.value.trim() && !/^rtmps?:/i.test(key.value.trim())) return to.focus();
      if (!key.value.trim() && !to.value.trim()) return key.focus();
      this.#live.say({ t: "way", to: this.#way, at: to.value.trim(), key: key.value.trim() });
      // It is sealed over there now, and no longer needs to stand on a page that may be on a stream.
      to.value = key.value = "";
    }
    this.done("live");
    this.#live.say({ t: "live", to: this.#way });
  }

  /** The rules are a sentence, and the words in it that can be different can be pressed. */
  #say(what: string, at: HTMLElement): void {
    const r = this.#r!;
    const d = r.den!;
    if (what === "seat") return this.#live.say({ t: "seat", on: !d.seat });
    if (what === "stays") return this.#live.say({ t: "stays", on: !d.stays });
    const had = document.querySelector("#picks");
    had?.remove();
    if (had?.previousElementSibling === at) return;
    const now = r.turn / 1000;
    const options: [string, boolean, () => void][] =
      what === "turn"
        ? [...new Set([...TURNS, now])].sort((a, b) => a - b).map((s) => [lasts(s * 1000), s === now, () => this.#live.say({ t: "turn", n: s })])
        : [
            ["free", d.free && !d.cents, () => ((this.#asking = ""), this.#live.say({ t: "price", n: 0 }), this.#live.say({ t: "free", on: true }))],
            ...(d.pays ? ([["a few dollars", !!d.cents, () => (this.#asking = "charge")]] as [string, boolean, () => void][]) : []),
            ...(d.twitch && !d.guest ? ([["channel points", !d.free && !d.cents, () => (this.#asking = "points")]] as [string, boolean, () => void][]) : []),
          ];
    const list = Object.assign(document.createElement("span"), { id: "picks" });
    list.append(
      ...options.map(([name, is, go]) => {
        const b = Object.assign(document.createElement("button"), { textContent: name, type: "button" });
        b.setAttribute("aria-pressed", String(is));
        b.onclick = () => (list.remove(), go(), this.#look());
        return b;
      }),
    );
    at.after(list);
    setTimeout(() => addEventListener("pointerdown", (e) => (e.target as Element).closest("#picks") || list.remove(), { once: true }));
  }

  /** Something to type in: sent when they are done with it, and put back when it was no good. */
  #field(id: string, is: () => string, sent: (text: string) => void): void {
    const x = $<HTMLInputElement>(id);
    x.onchange = () => {
      sent(x.value);
      setTimeout(() => document.activeElement !== x && ((x.value = is()), this.#size()), 1_000);
    };
    x.onkeydown = (e) => {
      if (e.key === "Enter") x.blur();
      if (id === "goal" && e.key === "Enter") this.lean(undefined);
    };
    this.#fields.set(x, is);
  }
  #write(goal: string): void {
    text("written", goal || "Can you beat this?");
    $("written").classList.toggle("faint", !goal);
    $("written").classList.toggle("long", [...goal].length > 26);
  }
  /** The name is part of a sentence, and takes no more of it than it needs. */
  #size(): void {
    const x = $<HTMLInputElement>("name");
    if (!CSS.supports("field-sizing", "content")) x.style.width = `${Math.max(2, [...x.value].length + 0.4)}ch`;
  }

  /** A browser only lets a page copy right after a press, so what is still on its way is promised. */
  #copy(id: string, what: string | Promise<string>): void {
    const text = Promise.resolve(what);
    const done = typeof what !== "string" && typeof ClipboardItem !== "undefined"
      ? navigator.clipboard.write([new ClipboardItem({ "text/plain": text.then((t) => new Blob([t], { type: "text/plain" })) })])
      : text.then((t) => navigator.clipboard.writeText(t));
    done.then(
      () => {
        this.#copied.set(id, performance.now() + COPIED_MS);
        setTimeout(() => this.#look(), COPIED_MS + 30);
        this.#look();
      },
      () => {},
    );
  }
  #says(id: string, words: string): string {
    return (this.#copied.get(id) ?? 0) > performance.now() ? "Copied" : words;
  }

  #look(): void {
    const r = this.#r;
    const d = r?.den;
    if (!r || !d) return;
    const on = d.air === "live" || d.air === "down";
    // Our own stream carries the camera. Whoever streams with other software has theirs there.
    this.cam.air(on);
    this.#pov.light(this.near ?? this.next);
    document.body.toggleAttribute("data-calm", !this.near && !this.next);

    // ---- on the desk ----
    this.#code(`${location.origin}/${d.login}`);
    if (document.activeElement !== $("goal")) this.#write(d.goal);
    text("onair", { off: d.looking ? "On stream" : "Off air", going: "One moment", live: "On air", down: "Lost line" }[d.air]);
    $("t-live").classList.toggle("on", on || (d.air === "off" && d.looking > 0));
    const all = $("t-everyone").querySelector("span")!;
    all.textContent = this.#together ? "New match" : r.places > 1 ? `Everyone try, ${placesLeft(r.places)}` : "Everyone try";
    $<HTMLButtonElement>("t-everyone").disabled = !r.up || (!this.#together && r.places < 1);
    show("choice", d.choice);
    show("self", this.cam.seen);

    // ---- beside what we lean towards ----
    if (this.near === "invite") {
      text("link", this.#says("link", `${location.host}/${d.login}`));
      this.#crowd();
    }
    if (this.near === "rules") this.#rules();
    if (this.near === "robot") {
      text("helper", this.#says("helper", "Copy the link"));
      text("anew", this.#says("anew", "Make a new one"));
      show("anew", d.key);
    }
    if (this.near === "live") this.#going(on);
    for (const [x, is] of this.#fields) if (document.activeElement !== x && x.value !== is()) x.value = is();
    this.#size();
  }

  #rules(): void {
    const r = this.#r!;
    const d = r.den!;
    const words = (what: string, to: string) => {
      const b = document.querySelector<HTMLElement>(`[data-say=${what}]`)!;
      if (b.textContent !== to) b.textContent = to;
    };
    words("turn", lasts(r.turn));
    $("turns_").firstChild!.textContent = this.#together ? "If others wait, a turn is " : "Everybody gets ";
    words("price", d.cents ? `${money(d.cents)} a turn` : !d.free ? `${d.cost.toLocaleString("en")} channel points` : "free");
    words("seat", d.seat ? "Anyone can play." : "Only I play.");
    words("stays", d.stays ? "they keep playing" : "it closes");
    // Whose name comes from Twitch cannot be another one here.
    $<HTMLInputElement>("name").readOnly = !d.guest;
    show("charge", this.#asking === "charge");
    show("points", this.#asking === "points");
    const m = this.mine;
    if (document.activeElement !== $("wallet") && m && !$<HTMLInputElement>("wallet").value) $<HTMLInputElement>("wallet").value = m.wallet;
    text("earned", m?.earned.turns ? `You have earned ${money(m.earned.cents)} from ${m.earned.turns} turn${m.earned.turns > 1 ? "s" : ""}.` : "");
  }

  #going(on: boolean): void {
    const r = this.#r!;
    const d = r.den!;
    const way = on || d.air === "going" ? d.way || this.#way : this.#way;
    const how = HOW[way];
    const saved = way !== "obs" && !!this.mine?.ways.includes(way);
    text("livehead", on ? (d.way && d.way !== "other" ? `You are live on ${HOW[d.way].name}` : "You are live") : d.air === "going" ? "Going live" : "Go live on");
    show("ways", d.air === "off");
    for (const b of $("ways").children as HTMLCollectionOf<HTMLElement>) b.setAttribute("aria-selected", String(b.dataset.way === way));
    const key = JSON.stringify([way, on, saved, d.air, way === "obs" && d.looking]);
    if (this.#how !== key) {
      this.#how = key;
      const p = document.createElement("p");
      if (on) p.append(how.after ?? "", d.test && d.way === "twitch" ? "This is a test: only you can see it." : "");
      else if (saved) p.append(`Your ${how.name === "it" ? "" : `${how.name} `}key is here, sealed. Press the button.`);
      else {
        if (how.page) p.append(Object.assign(document.createElement("a"), { href: how.page, target: "_blank", rel: "noopener", textContent: how.at }), ". ");
        p.append(how.steps);
      }
      $("how").replaceChildren(...(p.textContent ? [p] : []));
      if (way === "obs" && d.looking > 1) {
        const again = Object.assign(document.createElement("button"), { className: "word", textContent: "Make a new one", type: "button", onclick: () => this.#obs(true) });
        $("how").append(Object.assign(document.createElement("p"), { textContent: `It is open in ${d.looking} places. ` }));
        $("how").lastElementChild!.append(again);
      }
      if (way === "twitch" && d.twitch && !d.signed) $("how").append(Object.assign(document.createElement("p"), {}));
      if (way === "twitch" && d.twitch && !d.signed)
        $("how").lastElementChild!.append("Or ", Object.assign(document.createElement("a"), { href: "/twitch/in", textContent: "sign in with Twitch", onclick: () => void (this.#signing = true) }), ", and viewers can pay with channel points.");
    }
    const off = d.air === "off";
    show("to_", off && !saved && how.address);
    show("key_", off && !saved && way !== "obs");
    show("forget", off && saved);
    const live = $<HTMLButtonElement>("live");
    live.textContent = way === "obs" && off ? this.#says("obs", "Copy the OBS link") : on ? (this.#sure > performance.now() ? "Press again to stop" : "Stop the stream") : d.air === "going" ? "One moment" : "Go live";
    live.disabled = d.air === "going" || (!r.up && !on);
    live.classList.toggle("stop", on);
    text("air", this.cam.trouble || (d.air === "down" ? `${HOW[d.way || "other"].name} dropped the line. Trying again.` : ""));
    // Whoever has OBS has their camera there.
    show("face", way !== "obs");
    for (const x of ["cam", "mic"]) $<HTMLButtonElement>(x).disabled = !Cam.works || this.cam.asking;
    text("cam", this.cam.seen ? "Camera on" : "Add my camera");
    text("mic", this.cam.heard ? "Microphone on" : "Add my voice");
    press("cam", this.cam.seen);
    press("mic", this.cam.heard);
  }

  #crowd(): void {
    const r = this.#r!;
    const all = r.people.filter((p) => p.n !== r.owner);
    const key = JSON.stringify(all);
    const list = $("people");
    if (list.dataset.is === key) return;
    list.dataset.is = key;
    list.replaceChildren(
      ...all.slice(0, 40).map((p) => {
        const li = document.createElement("li");
        li.style.setProperty("--c", shine(p.colour));
        const out = Object.assign(document.createElement("button"), { className: "out", ariaLabel: `Remove ${p.name}`, onclick: () => this.#live.say({ t: "out", n: p.n }) });
        out.innerHTML = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="m1 1 8 8m0-8-8 8"/></svg>';
        li.append(Object.assign(document.createElement("b"), { textContent: p.name }), out);
        return li;
      }),
      ...(all.length > 40 ? [Object.assign(document.createElement("li"), { textContent: `and ${all.length - 40} more` })] : []),
      ...(all.length ? [] : [Object.assign(document.createElement("li"), { textContent: "Nobody is here yet.", className: "none" })]),
    );
  }

  /** On the phone on the desk: point a camera at it, and you are in. */
  #code(at: string): void {
    if (this.#qr === at) return;
    this.#qr = at;
    generate(at).toCanvas($<HTMLCanvasElement>("qr"), { on: [0x15, 0x15, 0x1c, 255], off: [0, 0, 0, 0], padX: 0, padY: 0 });
  }
}
