/** What can be played. Every game is a folder in games/, with a game.json that says what it is and how it is played. */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type Hand = "mouse" | "pad" | "keys";
/** What runs on a computer, and with it what may be done to it. */
export interface Program {
  name: string;
  /** What to do, in as few words as fit beside it. */
  hint: string;
  /** Do letters go in? If not, no key ever does. */
  keys: boolean;
  /** What it is played with. Nothing said, and it is the mouse. */
  with?: Hand[];
  /** How many play at once. With one, they take turns. */
  players?: number;
  /** What the buttons of a controller do here: { a: "Jump" }. */
  labels?: Record<string, string>;
  /** Where nobody can press: x, y, width, height on its screen of 1280 by 720. A menu that would end what everybody has built. */
  shut?: [number, number, number, number][];
  /** What the computer is told, so that it plays this one. */
  load?: Load;
  id?: string;
  /** What its computer starts from, when it is not the one that plays nearly everything. */
  disk?: string;
}
export interface Load {
  /** The words, see guest/arcade/show.hpp. */
  cart: string;
  /** What has to be sent along, because it is not on the computer's own disk. */
  files?: () => { name: string; bytes: Buffer }[];
}
export interface Game extends Program {
  id: string;
  line: string;
  kind: string;
  by: string;
  licence: string;
  /** Where it comes from. */
  link: string;
  /** Leads the wall. */
  front?: number;
  /** Rooms that have it keep it, but it is not on the wall any more. */
  hidden?: boolean;
  colour: string;
  /** Two or three words for each thing worth saying. */
  tags: string[];
}

const HERE = join(import.meta.dirname, "../../games");
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
/** What one of our computers calls the folder the games are in. On this machine they lie where they lie. */
const AT = process.env.HOTSEAT_GAMES_AT ?? "/usr/share/hotseat/games";

/** The words of a cartridge. A line break in one of them would be two of them. */
export function words(all: Record<string, string | number | undefined>): string {
  return Object.entries(all)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => `${k.replace(/[^\w.@-]/g, "")}=${String(v).replace(/[\r\n]+/g, " ")}`)
    .join("\n");
}

type Raw = { name: string; line: string; hint?: string; kind: string; with?: Hand[]; players?: number; labels?: Record<string, string>; by: string; licence: string; link?: string; front?: number; colour?: string; tags?: string[]; core: string; file?: string; cart?: Record<string, string | number>; off?: boolean; hidden?: boolean };

function read(): Map<string, Game> {
  const all = new Map<string, Game>();
  for (const id of existsSync(HERE) ? readdirSync(HERE).sort() : []) {
    const at = join(HERE, id, "game.json");
    if (!ID.test(id) || !existsSync(at)) continue;
    let g: Raw;
    try {
      g = JSON.parse(readFileSync(at, "utf8")) as Raw;
      for (const k of ["name", "line", "kind", "by", "licence", "core"] as const) if (typeof g[k] !== "string" || !g[k]) throw new Error(`it has no ${k}`);
    } catch (e) {
      // One game less, and never the end of all the others.
      console.error(`games/${id}: ${(e as Error).message}`);
      continue;
    }
    // One whose file has not been fetched is not on the wall. See ops/games.ts.
    if (g.off || (g.file && !existsSync(join(HERE, id, g.file)))) continue;
    const hands = g.with ?? ["mouse"];
    all.set(id, {
      id, name: g.name, line: g.line, hint: g.hint ?? g.line, kind: g.kind, with: hands, keys: hands.includes("keys"), players: Math.min(8, Math.max(1, g.players ?? 1)),
      labels: g.labels, by: g.by, licence: g.licence, link: g.link ?? "", front: g.front, hidden: g.hidden, colour: g.colour ?? "#232126", tags: g.tags ?? [],
      // Ours move by the clock, and the picture goes out thirty times a second. Twice as many frames would only be twice the work.
      load: { cart: words({ id, core: g.core, pace: g.core === "canvas" ? 30 : undefined, file: g.file, players: g.players, folder: AT === "here" ? join(HERE, id) : `${AT}/${id}`, ...g.cart }) },
    });
  }
  return all;
}

export const GAMES: ReadonlyMap<string, Game> = read();
/** The disk that plays nearly everything. */
export const DISK = "arcade";
export const game = (id: string): Game | undefined => GAMES.get(id);
const SHOWN = [...GAMES.values()].filter((g) => !g.hidden);
/** The one a new room begins with, and the one on the front page. */
export const FIRST = [...SHOWN].sort((a, b) => (a.front ?? 99) - (b.front ?? 99))[0]?.id ?? "";
/** What a page is told about the wall. */
export const WALL = [...SHOWN]
  .sort((a, b) => (a.front ?? 99) - (b.front ?? 99) || a.name.localeCompare(b.name))
  .map(({ id, name, line, kind, with: hands, players, by, licence, link, colour, tags, front }) => ({ id, name, line, kind, with: hands, players, by, licence, link, colour, tags, front }));
/** A picture of it, for the wall. */
export const cover = (id: string, what: string): string | undefined => (GAMES.has(id) && /^(cover|play)\.(jpg|webp|mp4)$/.test(what) ? join(HERE, id, what) : undefined);
