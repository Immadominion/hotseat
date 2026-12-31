/** Who is here and what each of them is doing. The page and the stream both use this. */
export type Doing = "watching" | "waiting" | "next" | "playing";
export interface Person {
  n: number;
  name: string;
  colour: string;
}
export interface Who extends Person {
  doing: Doing;
  /** What stands under their name: how long they have, or how many are before them. */
  note?: string;
  /** Said at all times, and not only when somebody points at them. */
  named?: boolean;
}
/** The part of what a room says that this needs. */
export interface Crowd {
  people: Person[];
  owner: number;
  pads?: number[];
  line: number[];
  seat: { state: string; who?: number };
}

/** So many different hands were drawn. */
export const KINDS = 8;
const RANK: Record<Doing, number> = { playing: 0, next: 1, waiting: 2, watching: 3 };

/** Everybody but the streamer, and whoever `but` is. */
export function doings(s: Crowd, but = 0): Who[] {
  const next = s.seat.state === "called" ? s.seat.who : s.line[0];
  return s.people
    .filter((p) => p.n !== but && p.n !== s.owner)
    .map((p) => {
      const playing = s.pads?.includes(p.n) || (s.seat.state === "held" && s.seat.who === p.n);
      const at = s.line.indexOf(p.n);
      return { ...p, doing: playing ? "playing" : p.n === next ? "next" : at >= 0 ? "waiting" : "watching", named: playing && !s.pads, note: p.n === next && !playing ? "next" : at > 0 ? `${at + 1} in line` : "" };
    });
}

/** Where they stand, from 0 at the left to 1 at the right, when there is room for so many. Those who are at it are always seen. They all
 *  stand in the order in which they came, and not in rank and file: each a little beside where a ruler would put it. */
export function stand(who: Who[], room: number): { p: Who; x: number }[] {
  const seen = [...who].sort((a, b) => RANK[a.doing] - RANK[b.doing] || a.n - b.n).slice(0, room).sort((a, b) => a.n - b.n);
  return seen.map((p, i) => ({ p, x: (i + 0.5) / seen.length + (((p.n * 37) % 11) / 11 - 0.5) * (0.35 / seen.length) }));
}
