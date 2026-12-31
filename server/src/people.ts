import { COLOURS, OURS } from "../../web/src/colours.ts";
export { COLOURS, OURS };

export interface Face {
  name: string;
  colour: string;
}

/** Everybody is a colour, and the colour is their name until they bring a better one: the colour fewest people here are using, and a number only when a name is taken.
 *  Never one of `taken`, unless all of them are. */
export function face(here: Iterable<Face>, given?: string, taken?: Set<string>): Face {
  const used = new Map<string, number>();
  const names = new Set<string>();
  for (const f of here) {
    used.set(f.colour, (used.get(f.colour) ?? 0) + 1);
    names.add(f.name.toLowerCase());
  }
  const open = COLOURS.filter((c) => !taken?.has(c.hex));
  let best: (typeof COLOURS)[number] = open[0] ?? COLOURS[0];
  for (const c of open) if ((used.get(c.hex) ?? 0) < (used.get(best.hex) ?? 0)) best = c;
  let name = given ?? best.name;
  for (let n = 2; names.has(name.toLowerCase()); n++) name = `${given ?? best.name} ${n}`;
  return { name, colour: best.hex };
}
