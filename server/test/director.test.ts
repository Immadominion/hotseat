/** What the stream shows, without drawing it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { Director } from "../src/director.ts";

const people = [{ n: 1, name: "Her", colour: "#143cf0" }, { n: 2, name: "ada", colour: "#ff4b3a" }];
type State = Parameters<Director["hear"]>[0];
const room = (round?: unknown): State => ({
  t: "room", main: 7, up: true, size: { w: 1280, h: 720 }, program: { name: "x", hint: "", keys: false }, turn: 60_000, places: 4, seat: { state: "free" },
  warm: { name: "", colour: "#143cf0" }, owner: 1, waits: "", line: [], people, round,
}) as unknown as State;
const place = (n: number, who: number, shown: boolean, state = "live") => ({ n, who, shown, state, sid: state === "live" ? 10 + n : 0 });

test("a round draws only what is worth seeing, and one with nothing left still draws", () => {
  let t = 0;
  const d = new Director(1920, 1080, "", () => t);
  const run = (ms: number) => {
    let f: Buffer | undefined;
    for (const end = t + ms; t < end; t += 16) f = d.frame();
    return f!.toString("latin1");
  };
  d.hear(room());
  run(1_000);
  const round = (state: string, places: unknown[]) => room({ state, by: 1, left: 42_000, of: 60_000, places });
  d.hear(round("trying", [place(1, 1, true), place(2, 2, true), place(3, 0, true), place(4, 0, false)]));
  const said = run(1_500);
  assert.match(said, /Her/);
  assert.match(said, /ada/);
  assert.equal(said.split("Free").length - 1, 1, "one free one, though there are two");
  assert.match(said, /4[012]/, "how long is left stands at the end of the lines");
  assert.doesNotMatch(said, /many copies/);
  d.hear(round("trying", [1, 2, 3, 4].map((n) => place(n, 0, false, "lost"))));
  assert.match(run(1_500), /Same moment/);
  d.hear(room());
  const alone = run(1_500);
  assert.match(alone, /The mouse/);
  assert.match(alone, /is free\./);
});
