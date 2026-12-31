/** Games that people bring themselves: one file each. What kind it is we read from the file, and never from what it is called alone.
 *  It is played by one of our computers, which reaches nothing, and by nothing else: here it is only kept. */
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { words, type Hand, type Program } from "./games.ts";
import { quiz, read } from "./quiz.ts";
import type { Store } from "./store.ts";
import { No } from "./twitch.ts";
import { shortName } from "./wire.ts";

export interface OwnRow {
  id: string;
  owner: string;
  name: string;
  hint: string;
  core: string;
  file: string;
  size: number;
  with: Hand[];
  players: number;
  labels: Record<string, string>;
  /** May anybody with the link start a room of their own with it? */
  shared: boolean;
  at: number;
}
/** The biggest file we take, and what one person may have here. Whoever has not signed in gets less. */
export const FILE_MAX = 40 << 20;
const MOST = { guest: { games: 6, bytes: 60 << 20 }, signed: { games: 40, bytes: 400 << 20 } };
const CODE_MAX = 6 << 20;
const PADS: Hand[] = ["pad"];
const ALL: Hand[] = ["mouse", "pad", "keys"];

const at = (b: Buffer, i: number, s: string) => b.length >= i + s.length && b.toString("latin1", i, i + s.length) === s;
type Kind = Pick<OwnRow, "core" | "with"> & { ends: string };
/** What a file is, or why we cannot play it, in words for whoever brought it. */
export function kind(name: string, b: Buffer): Kind {
  const ends = /\.([a-z0-9]{1,5})$/i.exec(name)?.[1]?.toLowerCase() ?? "";
  if (!b.length) throw new No(400, "That file is empty.");
  if (b.length > FILE_MAX) throw new No(413, "That file is too big. 40 MB is the most.");
  if (["js", "mjs", "html", "htm"].includes(ends)) {
    if (b.length > CODE_MAX) throw new No(413, "That is a lot of code. 6 MB is the most for a game in one file.");
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(b);
    } catch {
      throw new No(400, "That does not look like text. Bring the game as one .html or .js file.");
    }
    return { core: "canvas", with: ALL, ends: ends.startsWith("h") ? "html" : "js" };
  }
  // A few bytes that every real one of them has.
  if (at(b, 0, "NES\x1a")) return { core: "nestopia", with: PADS, ends: "nes" };
  if (b[0xb2] === 0x96 && b.length > 0xc0 && ends === "gba") return { core: "mgba", with: PADS, ends: "gba" };
  if ((ends === "gb" || ends === "gbc") && b.length >= 0x8000) {
    let sum = 0;
    for (let i = 0x134; i <= 0x14c; i++) sum = (sum - b[i]! - 1) & 255;
    if (sum === b[0x14d]) return { core: "mgba", with: PADS, ends };
  }
  if (at(b, 0x100, "SEGA") && ["md", "gen", "bin"].includes(ends)) return { core: "clownmdemu", with: PADS, ends: "md" };
  if (["sfc", "smc"].includes(ends) && b.length >= 0x8000 && [0, 512].includes(b.length % 0x8000)) return { core: "bsnes_mercury_balanced", with: PADS, ends };
  if (ends === "tic") return { core: "tic80", with: ALL, ends };
  if (at(b, 0, "\0asm")) return { core: "wasm4", with: ["mouse", "pad"], ends: "wasm" };
  if (at(b, 0, "IWAD") || at(b, 0, "PWAD")) return { core: "prboom", with: PADS, ends: "wad" };
  if (at(b, 0, "PK\x03\x04")) {
    if (/\.(exe|com|bat)/i.test(b.toString("latin1", Math.max(0, b.length - 200_000)))) return { core: "dosbox_pure", with: ALL, ends: "zip" };
    throw new No(415, "There is no DOS game in that zip. A web game has to be one .html file with everything in it.");
  }
  throw new No(415, "We can't play that kind of file yet. Bring a web game as one .html or .js file, a Game Boy, NES, SNES or Mega Drive game, a TIC-80 or WASM-4 cartridge, a Doom level, a DOS game as a zip, or the questions of a quiz as a .txt file.");
}

/** What fits on a button: `Flap` of "Flap: a quick burst of speed", and never half a word. */
const word = (s: string) => {
  const first = s.split(/[:;,.(]|\s[-\u2013\u2014]\s/)[0]!.trim() || s;
  return first.length <= 16 ? first : (/^.{1,16}(?=\s)/.exec(first)?.[0] ?? first.slice(0, 16));
};
/** What a game in one file says about itself: lines like `@name Tower`, `@hint Drop the block`, `@players 4`, `@a Jump` in a comment at the top. */
export function says(text: string): Partial<Pick<OwnRow, "name" | "hint" | "players" | "labels" | "with">> {
  const head = text.slice(0, 4_000);
  const said = new Map([...head.matchAll(/@(name|hint|players|controls|a|b|x|y|start|select|up|down|left|right)[ \t]+([^\r\n@*]{1,120})/g)].map((m) => [m[1]!, m[2]!.trim()]));
  const labels = Object.fromEntries(["a", "b", "x", "y", "start", "select", "up", "down", "left", "right"].flatMap((k) => (said.get(k) ? [[k, word(said.get(k)!)]] : [])));
  // "8", and just as well "1 to 8", "2-4" or "up to 8": as many as it can take.
  const many = Math.max(0, ...(said.get("players")?.match(/\d{1,3}/g) ?? []).map(Number));
  const hands = (said.get("controls") ?? "").toLowerCase().split(/[ ,]+/).filter((h): h is Hand => ALL.includes(h as Hand));
  const title = /<title[^>]*>([^<]{1,120})/i.exec(head)?.[1]?.trim();
  return {
    ...(said.get("name") || title ? { name: said.get("name") ?? title! } : {}),
    ...(said.get("hint") ? { hint: said.get("hint")!.slice(0, 80) } : {}),
    ...(many ? { players: Math.min(8, many) } : {}),
    ...(hands.length ? { with: hands } : {}),
    labels,
  };
}

export class Bag {
  #store: Store;
  #folder: string;
  constructor(store: Store, folder: string) {
    this.#store = store;
    this.#folder = join(folder, "games");
    mkdirSync(this.#folder, { recursive: true, mode: 0o700 });
  }
  /** Keeps a game, and answers what it is. The same person bringing one of the same name again has made it better: that one is replaced. */
  add(owner: string, file: string, b: Buffer, more: { name?: string; hint?: string } = {}): OwnRow {
    const given = file.replace(/^.*[/\\]/, "").replace(/\.[^.]*$/, "").replace(/[_-]+/g, " ");
    // Questions, written down. They become a quiz.
    const asks = /\.txt$/i.test(file);
    if (asks) {
      if (b.length > 100_000) throw new No(413, "That is a lot of text. A quiz has 30 questions at the most.");
      const q = read(b.toString("utf8"));
      // What a quiz is called is often a question itself.
      more = { ...more, name: shortName(more.name || q.name || given, 40) || "My quiz" };
      b = quiz(more.name!, q.asks), file = "quiz.js";
    }
    const k = kind(file, b);
    const t = k.core === "canvas" ? says(b.toString("utf8")) : {};
    const name = shortName(more.name || t.name || given, asks ? 40 : 25) || "My game";
    const all = this.#store.games(owner);
    const had = all.find((g) => g.name === name);
    const most = MOST[owner.startsWith("g") ? "guest" : "signed"];
    const rest = all.filter((g) => g !== had);
    if (rest.length >= most.games) throw new No(409, `You have ${rest.length} games here, and that is the most. Take one off your shelf first.`);
    if (rest.reduce((n, g) => n + g.size, b.length) > most.bytes) throw new No(409, "Your shelf is full. Take a game off it first.");
    const id = `own-${randomBytes(8).toString("hex")}`;
    const row: OwnRow = { id, owner, name, hint: shorter(more.hint ?? t.hint ?? ""), core: k.core, file: `game.${k.ends}`, size: b.length, with: t.with ?? k.with, players: t.players ?? 1, labels: t.labels ?? {}, shared: had?.shared ?? false, at: Date.now() };
    writeFileSync(join(this.#folder, id), b, { mode: 0o600, flag: "wx" });
    this.#store.gameIn(row);
    if (had) this.remove(owner, had.id);
    return row;
  }
  of(owner: string): OwnRow[] {
    return this.#store.games(owner);
  }
  remove(owner: string, id: string): boolean {
    const g = this.#store.game(id);
    if (g?.owner !== owner) return false;
    this.#store.gameOut(id);
    rmSync(join(this.#folder, id), { force: true });
    rmSync(join(this.#folder, `${id}.jpg`), { force: true });
    return true;
  }
  /** Its picture on the shelf, taken while it was played. */
  picture(id: string): string | undefined {
    const at = join(this.#folder, `${id}.jpg`);
    return this.#store.game(id) && existsSync(at) ? at : undefined;
  }
  paint(id: string, jpeg: Buffer): void {
    if (this.#store.game(id)) writeFileSync(join(this.#folder, `${id}.jpg`), jpeg, { mode: 0o600 });
  }
  /** Everything somebody brought goes with them. */
  forget(owner: string): void {
    for (const g of this.of(owner)) this.remove(owner, g.id);
  }
  change(owner: string, id: string, x: { shared?: boolean; players?: number }): OwnRow | undefined {
    const g = this.#store.game(id);
    if (g?.owner !== owner) return undefined;
    Object.assign(g, x);
    this.#store.gameIn(g);
    return g;
  }
  /** What a computer is told to play it, if whoever asks may have it: their own, or one that is shared. */
  program(id: string, owner: string): Program | undefined {
    const g = this.#store.game(id);
    if (!g || (g.owner !== owner && !g.shared)) return undefined;
    return {
      id: g.id, name: g.name, hint: g.hint || g.name, keys: g.with.includes("keys"), with: g.with, players: g.players, labels: g.labels,
      load: { cart: words({ id: g.id, core: g.core, file: g.file, players: g.players }), files: () => [{ name: g.file, bytes: readFileSync(join(this.#folder, g.id)) }] },
    };
  }
}
const shorter = (s: string) => s.replace(/\p{C}/gu, "").trim().slice(0, 80);
