/** The line to the server: what the room looks like, the live pictures and sounds, and our own hand. */

/** What this tab remembers. Some browsers keep nothing at all, and then it is asked for again. */
export function kept(key: string, now?: string): string | undefined {
  try {
    if (now) sessionStorage.setItem(key, now);
    else if (now === "") sessionStorage.removeItem(key);
    return sessionStorage.getItem(key) ?? undefined;
  } catch {
    return undefined;
  }
}

export interface Person {
  n: number;
  name: string;
  colour: string;
}
export interface Place {
  n: number;
  state: "making" | "live" | "lost";
  sid: number;
  who: number;
  /** Worth showing: somebody is in it, or it is the next free one. */
  shown: boolean;
}
export interface RoomState {
  main: number;
  up: boolean;
  turn: number;
  places: number;
  program: Playing;
  /** The game itself is on. Before that there is only a dark screen. */
  on?: boolean;
  /** Why it stopped, in the words of whoever made it. */
  trouble?: string;
  /** Who holds which controller, in a game that several play at once. */
  pads?: number[];
  best?: { name: string; colour: string; points: number }[];
  /** `of`: how long they have altogether. */
  seat: { state: "free" | "called" | "held"; who?: number; left?: number; of?: number };
  warm: { name: string; colour: string };
  line: number[];
  people: Person[];
  round?: { state: "freezing" | "trying" | "choosing" | "carrying"; by: number; left: number; of: number; places: Place[] };
  /** Whose computer it is, if it is anybody's. */
  owner: number;
  /** Somebody who paid and is not here yet. */
  waits: string;
  den?: Den;
}
export type With = "mouse" | "pad" | "keys";
export interface Playing {
  key?: string;
  name: string;
  hint?: string;
  keys: boolean;
  with?: With[];
  players?: number;
  /** What the buttons of a controller do: { a: "Jump" }. */
  labels?: Record<string, string>;
}
export type Way = "x" | "youtube" | "twitch" | "kick" | "other";
/** What only the streamer is told. No key ever is: only which places there is one for. */
export interface Mine {
  ways: Way[];
  wallet: string;
  cents: number;
  earned: { cents: number; turns: number };
  net: string;
}
/** A streamer's room, over and above any other. */
export interface Den {
  name: string;
  login: string;
  air: "off" | "going" | "live" | "down";
  test: boolean;
  /** Twitch still knows us as theirs. If not, they sign in once more. */
  signed: boolean;
  open: boolean;
  seat: boolean;
  free: boolean;
  stays: boolean;
  cost: number;
  /** In cents, when a turn is paid for out of a wallet. */
  cents?: number;
  /** Whether that can be done here at all. */
  pays?: boolean;
  /** Where the stream goes. */
  way?: Way | "";
  program: string;
  awake: boolean;
  waking: boolean;
  choice: boolean;
  paid: number;
  /** They have no account, and whether Twitch can be reached from here at all. */
  guest: boolean;
  twitch: boolean;
  /** What everybody is asked to do. */
  goal: string;
  /** Their own streaming software has it on. */
  looking: number;
  /** An assistant could have a key already. */
  key: boolean;
}
/** How many can try at once, right now. */
export const placesLeft = (n: number) => (n > 1 ? `${n} at once` : n ? "1 at a time" : "No place left");
/** How long something lasts, in words. */
export const lasts = (ms: number) => {
  const [m, s] = [Math.floor(ms / 60_000), Math.round((ms % 60_000) / 1000)];
  const many = (n: number, what: string) => (n ? `${n} ${what}${n > 1 ? "s" : ""}` : "");
  return [many(m, "minute"), many(s, "second")].filter(Boolean).join(" ");
};
export interface Account {
  login: string;
  name: string;
  streams: boolean;
  guest: boolean;
}
export interface Hand {
  n: number;
  x: number;
  y: number;
  here: boolean;
  down: boolean;
}

export const FULL = 0;
export const SMALL = 1;

interface Hooks {
  room(r: RoomState): void;
  picture(sid: number, layer: number, frame: VideoFrame): void;
  hands(h: Hand[]): void;
  line(up: boolean): void;
  removed(why: "removed" | "full" | "nobody"): void;
  said(text: string): void;
  key(key: string): void;
  /** There is a new link for OBS, and `peek` is the end of it. */
  look(): void;
  mine(m: Mine): void;
  /** The games on the shelf have changed. */
  shelf(): void;
  won(who: number): void;
}

/** H.264 in, pictures out. One per screen and size. */
class Eye {
  #dec: VideoDecoder | undefined;
  #n = 0;
  #out: (f: VideoFrame) => void;
  used = performance.now();
  constructor(out: (f: VideoFrame) => void) {
    this.#out = out;
  }
  feed(key: boolean, data: Uint8Array): void {
    this.used = performance.now();
    if (!this.#dec || this.#dec.state === "closed") {
      if (!key) return;
      this.#dec = new VideoDecoder({ output: this.#out, error: () => (this.#dec = undefined) });
      this.#dec.configure({ codec: codecOf(data), optimizeForLatency: true });
    }
    this.#dec.decode(new EncodedVideoChunk({ type: key ? "key" : "delta", timestamp: this.#n++ * 33_333, data }));
  }
  close(): void {
    if (this.#dec && this.#dec.state !== "closed") this.#dec.close();
    this.#dec = undefined;
  }
}

/** Which kind of H.264 this is, as it says itself. */
function codecOf(b: Uint8Array): string {
  for (let i = 0; i + 7 < b.length; i++)
    if (b[i] === 0 && b[i + 1] === 0 && b[i + 2] === 1 && (b[i + 3]! & 31) === 7)
      return "avc1." + [b[i + 4]!, b[i + 5]!, b[i + 6]!].map((x) => x.toString(16).padStart(2, "0")).join("");
  return "avc1.4d401f";
}

/** How long nobody may answer before we call the line dead. */
const DEAD_MS = 5_000;
/** How long a call may ring: eight times what this line took to answer when the page itself was asked for. */
function patience(): number {
  const [page] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
  return Math.min(12_000, Math.max(2_500, 8 * ((page?.responseStart ?? 0) - (page?.requestStart ?? 0))));
}

/** With nothing going on, a page nobody looks at hangs up after this long, and one nobody touches after that long. */
const HIDDEN_MS = 60_000;
const STILL_MS = 5 * 60_000;
/** How long the picture may stand still for somebody who is back, before we say that we are calling. */
const BACK_MS = 1_200;

/** How long, at least, between two tries to get into a room that is full. */
const KNOCK_MS = 8_000;
const call = () => new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/live`);

export class Live {
  me = 0;
  /** We hung up ourselves, so that a computer nobody uses can go to sleep. Whoever moves, or comes back, finds us calling again. */
  resting = false;
  /** When somebody last looked or touched, or something last went on. */
  #awake = performance.now();
  #calling = false;
  #again: ReturnType<typeof setTimeout> | undefined;
  /** Who we are, once we have a room or have signed in with Twitch. */
  account: Account | undefined;
  /** Whose room this is, by their name in the address. Nothing is the house. */
  readonly at = /^\/([a-z0-9_]{1,25}|[a-z]+-[a-z]+-\d+)(?:\/view\/[\w-]+)?\/?$/i.exec(location.pathname)?.[1]?.toLowerCase() ?? "";
  /** We are the picture somebody streams, with nothing to press, and this is what lets us in. It never hangs up, and nobody is told that it is here. */
  readonly view = /\/view\/([\w-]+)\/?$/i.exec(location.pathname)?.[1] ?? "";
  /** The same for our own room: the end of the link for OBS. */
  peek = "";
  room: RoomState | undefined;
  /** When the state we hold arrived, so clocks can run on between messages. */
  heard = 0;
  /** Milliseconds from an input leaving the hand to its picture being ready here. For measuring. */
  readonly delays: number[] = [];
  #ws: WebSocket | undefined;
  #eyes = new Map<string, Eye>();
  #seq = 0;
  #sent: { seq: number; at: number }[] = [];
  #h: Hooks;
  #tries = 0;
  #over = false;
  /** When we last heard anything at all, and when we last asked. */
  #last = 0;
  #asked = 0;
  #ear: Ear | undefined;

  constructor(h: Hooks) {
    this.#h = h;
    // An assistant that paid for somebody's turn hands them a link with a word in it that is good for that one turn.
    const turn = /^#turn=([\w-]{32})$/.exec(location.hash)?.[1];
    if (turn) {
      kept("turn", turn);
      history.replaceState(null, "", location.pathname + location.search);
    }
    this.#dial();
    // A browser may keep a page it has left, line and all, for the back button. We hang up, and start afresh if it returns.
    addEventListener("pagehide", () => {
      this.#over = true;
      this.#ws?.close();
    });
    addEventListener("pageshow", (e) => e.persisted && location.reload());
    for (const x of ["pointermove", "pointerdown", "keydown", "wheel", "touchstart", "focus"]) addEventListener(x, () => this.#back(), { capture: true, passive: true });
    document.addEventListener("visibilitychange", () => (document.hidden ? (this.#awake = performance.now()) : this.#back()));
    setInterval(() => {
      for (const [k, e] of this.#eyes) if (performance.now() - e.used > 20_000 && !this.#wanted(k)) (e.close(), this.#eyes.delete(k));
    }, 5_000);
    setInterval(() => this.#there(), 1_000);
  }

  /** A line can die without a word, and a browser takes minutes to notice. So when it is quiet we ask, and no answer is an answer. */
  #there(): void {
    if (this.resting || this.#over) return;
    if (this.view) this.#awake = performance.now();
    const ws = this.#ws;
    const now = performance.now();
    if (!this.#quiet()) this.#awake = now;
    else if (now - this.#awake > (document.hidden ? HIDDEN_MS : STILL_MS)) return this.#rest();
    if (ws?.readyState !== WebSocket.OPEN) return;
    if (this.#asked > this.#last) {
      if (now - this.#asked < DEAD_MS) return;
      ws.onmessage = ws.onclose = null;
      ws.close();
      this.#gone();
    } else if (now - this.#last > 1_500) {
      this.#asked = now;
      this.say({ t: "ping", n: 0 });
    }
  }

  /** Nobody plays, waits, tries or streams. */
  #quiet(): boolean {
    const r = this.room;
    return !r || (!r.round && r.seat.state === "free" && !r.line.length && !r.waits && (r.den?.air ?? "off") === "off");
  }
  #rest(): void {
    this.resting = true;
    clearTimeout(this.#again);
    const ws = this.#ws;
    if (ws) ws.onopen = ws.onmessage = ws.onclose = null;
    ws?.close();
    this.#forget();
    this.#h.line(false);
  }
  #back(): void {
    this.#awake = performance.now();
    if (!this.resting || this.#calling || this.#over) return;
    this.#calling = true;
    this.#tries = 0;
    this.#dial();
    setTimeout(() => {
      this.#calling = false;
      if (!this.resting) return;
      this.resting = false;
      this.#h.line(false);
    }, BACK_MS);
  }

  #wanted(k: string): boolean {
    const sid = Number(k.split(":")[0]);
    return sid === this.room?.main || !!this.room?.round?.places.some((p) => p.sid === sid);
  }

  /** On a bad line a call can ring for a minute where a new one goes straight through. A browser only lets one ring at a time, so we hang up first. */
  #dial(): void {
    const ws = call();
    ws.binaryType = "arraybuffer";
    this.#ws = ws;
    const late = setTimeout(() => ws.close(), patience() * 1.6 ** Math.min(3, this.#tries));
    ws.onopen = () => (clearTimeout(late), this.#talk(ws));
    ws.onclose = () => (clearTimeout(late), this.#later());
  }

  #later(): void {
    this.#h.line(false);
    if (!this.#over) this.#again = setTimeout(() => this.#dial(), Math.min(4_000, 250 * 1.7 ** this.#tries++));
  }

  #talk(ws: WebSocket): void {
    this.#tries = 0;
    this.resting = false;
    this.say(this.#hello());
    this.#h.line(true);
    this.#last = performance.now();
    ws.onmessage = (e: MessageEvent<string | ArrayBuffer>) => {
      this.#last = performance.now();
      if (typeof e.data === "string") this.#text(e.data);
      else this.#bytes(new Uint8Array(e.data));
    };
    ws.onclose = (e) => this.#gone(({ 4001: "removed", 4002: "full", 4004: "nobody" } as const)[e.code as 4001]);
  }
  #hello(): object {
    return { t: "hello", id: kept("me"), turn: kept("turn"), room: this.at, ...(this.view ? { view: this.view } : { small: matchMedia("(max-width: 700px)").matches }) };
  }
  #forget(): void {
    for (const x of this.#eyes.values()) x.close();
    this.#eyes.clear();
  }
  #gone(why?: "removed" | "full" | "nobody"): void {
    this.#forget();
    if (!why) return this.#later();
    this.#h.line(false);
    this.#bye(why);
  }

  #bye(why: "removed" | "full" | "nobody"): void {
    if (this.#over) return;
    this.#over = true;
    this.#h.removed(why);
    if (why === "full") this.#knock();
  }
  /** Full is not for ever. We ask now and then, and come in when somebody has left. */
  #knock(): void {
    setTimeout(() => {
      if (document.hidden) return this.#knock();
      const ws = call();
      // Asked at the door, and then it comes in afresh: what it may bring for itself it keeps until then.
      ws.onopen = () => ws.send(JSON.stringify({ ...this.#hello(), turn: undefined }));
      ws.onmessage = (e: MessageEvent<string | ArrayBuffer>) => typeof e.data === "string" && (JSON.parse(e.data) as { t: string }).t === "you" && location.reload();
      ws.onclose = () => this.#knock();
    }, KNOCK_MS * (1 + Math.random()));
  }

  #text(s: string): void {
    const m = JSON.parse(s) as { t: string; id?: string; n: number; account?: Account; text: string; key: string; view?: string };
    if (m.t === "said") this.#h.said(m.text);
    else if (m.t === "key") this.#h.key(m.key);
    else if (m.t === "look") (this.peek = m.key), this.#h.look();
    else if (m.t === "mine") this.#h.mine(m as unknown as Mine);
    else if (m.t === "shelf") this.#h.shelf();
    else if (m.t === "won") this.#h.won((m as unknown as { who: number }).who);
    else if (m.t === "bye") this.#bye(m.text as "removed");
    else if (m.t === "you") {
      this.me = m.n;
      this.account = m.account;
      this.peek = m.view ?? "";
      if (m.id) kept("me", m.id);
      kept("turn", "");
      if (this.room) this.#h.room(this.room);
    } else if (m.t === "room") {
      this.room = m as unknown as RoomState;
      this.heard = performance.now();
      this.#h.room(this.room);
    }
  }

  #bytes(b: Uint8Array): void {
    const v = new DataView(b.buffer);
    if (b[0] === 1) {
      const sid = v.getUint16(1, true);
      const layer = b[3]!;
      const seq = v.getUint32(5, true);
      const k = `${sid}:${layer}`;
      let eye = this.#eyes.get(k);
      if (!eye) {
        eye = new Eye((f) => {
          this.#seen();
          this.#h.picture(sid, layer, f);
        });
        this.#eyes.set(k, eye);
      }
      this.#heardOf = Math.max(this.#heardOf, seq >= this.#base && seq < this.#base + 1e6 ? seq : 0);
      eye.feed(b[4] === 1, b.subarray(9));
    } else if (b[0] === 2) this.#ear?.feed(b.subarray(3));
    else if (b[0] === 3) {
      const h: Hand[] = [];
      for (let i = 1; i + 6 < b.length; i += 7)
        h.push({ n: v.getUint16(i, true), x: v.getInt16(i + 2, true) / 8192, y: v.getInt16(i + 4, true) / 8192, here: (b[i + 6]! & 1) === 1 && v.getInt16(i + 2, true) !== -32768, down: (b[i + 6]! & 2) === 2 });
      this.#h.hands(h);
    }
  }

  // Everybody counts from a number of their own, so a picture says whose input it has seen.
  #base = (1 + Math.floor(Math.random() * 4000)) * 1e6;
  #heardOf = 0;
  #seen(): void {
    const now = performance.now();
    while (this.#sent.length && this.#sent[0]!.seq <= this.#heardOf) this.delays.push(now - this.#sent.shift()!.at);
    if (this.delays.length > 4000) this.delays.splice(0, 2000);
  }

  say(m: object): void {
    if (this.#ws?.readyState === WebSocket.OPEN) this.#ws.send(JSON.stringify(m));
  }

  #input(type: number, rest: number[]): void {
    if (this.#ws?.readyState !== WebSocket.OPEN) return;
    const b = new Uint8Array(5 + rest.length);
    const seq = this.#base + ++this.#seq;
    b[0] = type;
    new DataView(b.buffer).setUint32(1, seq, true);
    b.set(rest, 5);
    this.#ws.send(b);
    if (this.#sent.length < 500) this.#sent.push({ seq, at: performance.now() });
  }
  /** Inside the computer: 0 to 1 across the glass. */
  move(x: number, y: number): void {
    const a = Math.round(Math.min(1, Math.max(0, x)) * 65535);
    const c = Math.round(Math.min(1, Math.max(0, y)) * 65535);
    this.#input(1, [a & 255, a >> 8, c & 255, c >> 8]);
  }
  button(n: 1 | 2 | 3, down: boolean): void {
    this.#input(2, [n, down ? 1 : 0]);
  }
  wheel(up: boolean): void {
    this.#input(3, [0, up ? 255 : 1]);
  }
  key(sym: number, down: boolean): void {
    this.#input(4, [sym & 255, (sym >> 8) & 255, (sym >> 16) & 255, (sym >> 24) & 255, down ? 1 : 0]);
  }
  /** What is held down on a controller, all of it, every time something changes. */
  pad(held: number): void {
    this.#input(11, [held & 255, held >> 8]);
  }
  /** Where our pointer is, for everybody to see: 0 to 1 is the glass, and beyond it the page. */
  hand(x: number, y: number, down: boolean, here = true): void {
    if (this.#ws?.readyState !== WebSocket.OPEN) return;
    const b = new Uint8Array(6);
    const v = new DataView(b.buffer);
    const fit = (a: number) => Math.max(-32767, Math.min(32767, Math.round(a * 8192)));
    b[0] = 9;
    v.setInt16(1, here ? fit(x) : -32768, true);
    v.setInt16(3, fit(y), true);
    b[5] = down ? 1 : 0;
    this.#ws.send(b);
  }

  /** Browsers only let a page make a sound after a click. */
  listen(): void {
    this.#ear ??= typeof AudioDecoder === "undefined" ? undefined : new Ear();
  }
}

/** Opus in, sound out, kept a few hundredths of a second ahead so it never stutters. */
class Ear {
  #ctx = new AudioContext({ sampleRate: 48000, latencyHint: "interactive" });
  #dec: AudioDecoder | undefined;
  #next = 0;
  #n = 0;
  feed(data: Uint8Array): void {
    if (this.#ctx.state !== "running") return void this.#ctx.resume();
    if (!this.#dec || this.#dec.state === "closed") {
      this.#dec = new AudioDecoder({ output: (d) => this.#play(d), error: () => (this.#dec = undefined) });
      this.#dec.configure({ codec: "opus", sampleRate: 48000, numberOfChannels: 2 });
    }
    this.#dec.decode(new EncodedAudioChunk({ type: "key", timestamp: this.#n++ * 20_000, data }));
  }
  #play(d: AudioData): void {
    const b = this.#ctx.createBuffer(d.numberOfChannels, d.numberOfFrames, d.sampleRate);
    for (let c = 0; c < d.numberOfChannels; c++) d.copyTo(b.getChannelData(c), { planeIndex: c, format: "f32-planar" });
    d.close();
    const now = this.#ctx.currentTime;
    if (this.#next < now + 0.005) this.#next = now + 0.05;
    if (this.#next > now + 0.3) return;
    const s = this.#ctx.createBufferSource();
    s.buffer = b;
    s.connect(this.#ctx.destination);
    s.start(this.#next);
    this.#next += b.duration;
  }
}
