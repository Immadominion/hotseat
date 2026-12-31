/** Games that several play at once: who has which controller, who waits, and what goes in. And games people bring themselves. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { kind, says } from "../src/own.ts";
import { Pads } from "../src/pads.ts";
import { quiz, read } from "../src/quiz.ts";
import { TO_SEAT } from "../src/wire.ts";
import type { Ticket } from "../src/turns.ts";
import { wait } from "./person.ts";
import { page, said, world } from "./world.ts";

function set(n: number, rules = {}) {
  let now = 0;
  const away = new Set<string>();
  const given: string[] = [];
  const ended: string[] = [];
  const p = new Pads(
    { now: () => now, present: (x) => !away.has(x), changed: () => {}, given: (port, who) => given.push(`${port} ${who ?? "nobody"}`), ended: (t, why) => ended.push(`${t.person} ${why}`) },
    () => ({ turnMs: 60_000, idleMs: 20_000, goneMs: 5_000, lineMax: 5, ...rules }),
  );
  p.size(n);
  const t = (person: string, source: Ticket["source"] = "free"): Ticket => ({ id: `${person}-${source}`, person, source });
  return { p, given, ended, away, t, later: (ms: number) => ((now += ms), p.tick()) };
}

test("whoever asks has a controller as long as one is free, and after that they wait", () => {
  const { p, t } = set(2);
  assert.equal(p.ask(t("a")), "playing");
  assert.equal(p.ask(t("b")), "playing");
  assert.equal(p.ask(t("a")), "already");
  assert.equal(p.ask(t("c")), "in-line");
  assert.equal(p.port("b"), 1);
  p.leave("a");
  assert.equal(p.port("c"), 0, "whoever waited has the one that is free now");
});

test("nobody gives way while nobody waits, and then the one who has had theirs the longest", () => {
  const { p, t, later, ended } = set(2);
  p.ask(t("a")), later(10_000), p.ask(t("b"));
  p.touched("a"), p.touched("b"), later(300_000);
  assert.deepEqual(ended, [], "five minutes, and nobody waits");
  p.touched("a"), p.touched("b"), p.ask(t("c")), later(100);
  assert.deepEqual(ended, ["a time"]);
  assert.equal(p.port("c"), 0);
  assert.equal(p.port("b"), 1);
});

test("the streamer never waits in their own room, and nobody loses more than a moment by it", () => {
  const { p, t, later, ended } = set(2);
  p.ask(t("a")), later(1_000), p.ask(t("b")), p.ask(t("c"));
  assert.equal(p.ask(t("me", "owner")), "playing");
  assert.equal(p.port("me"), 0, "whoever had theirs the longest hands it over");
  assert.deepEqual(p.line.map((x) => x.person), ["a", "c"], "and is the next to have one");
  assert.deepEqual(ended, [], "their turn is not over, it goes on later");
  for (let i = 0; i < 5; i++) p.touched("me"), p.touched("b"), later(15_000);
  assert.ok(p.port("me") === 0 && p.port("a") === 1, "a minute later it is not the streamer who gives way");
  const q = set(1);
  q.p.ask(q.t("rich", "usdc")), q.p.ask(q.t("me", "owner"));
  assert.equal(q.p.port("rich"), 0, "nobody is sent away from a turn they paid for");
  assert.equal(q.p.line[0]!.person, "me");
});

test("one who has gone, or does nothing while others wait, gives theirs up", () => {
  const { p, t, later, ended } = set(2);
  p.ask(t("a")), p.ask(t("b")), p.ask(t("c")), p.ask(t("d"));
  p.gone("a"), later(4_000);
  assert.equal(p.port("a"), 0, "they may have only lost their line");
  later(1_500);
  assert.equal(p.port("c"), 0);
  p.touched("c"), later(19_000), p.touched("c"), later(1_000);
  assert.ok(ended.includes("b idle"));
  assert.equal(p.port("d"), 1);
});

test("who paid goes first, keeps their time, and is not lost when the game changes", () => {
  const { p, t, later } = set(1);
  p.ask(t("a")), p.ask(t("b")), p.ask(t("c", "points"));
  assert.deepEqual(p.line.map((x) => x.person), ["c", "b"]);
  p.touched("a"), later(60_000);
  assert.equal(p.port("c"), 0);
  later(30_000);
  assert.equal(p.port("c"), 0, "paid for, so not taken for doing nothing");
  assert.deepEqual(p.size(4).map((x) => x.person), ["c", "b"]);
  assert.ok(p.held.every((h) => !h));
});

test("shut, only the streamer has one", () => {
  const { p, t, ended } = set(3);
  p.ask(t("a")), p.pause(true);
  assert.deepEqual(ended, ["a taken-back"]);
  p.ask(t("b")), p.ask(t("her", "owner"));
  assert.equal(p.port("her"), 0);
  assert.equal(p.port("b"), -1);
  p.pause(false);
  assert.equal(p.port("b"), 1);
});

test("what somebody brings is read from the file, and what cannot be played is said in plain words", () => {
  const gb = Buffer.alloc(0x8000);
  let sum = 0;
  for (let i = 0x134; i <= 0x14c; i++) sum = (sum - gb[i]! - 1) & 255;
  gb[0x14d] = sum;
  assert.equal(kind("my.gb", gb).core, "mgba");
  gb[0x14d] = sum ^ 1;
  assert.throws(() => kind("my.gb", gb), /can't play that kind/);
  assert.equal(kind("x.nes", Buffer.from("NES\x1a....")).core, "nestopia");
  assert.equal(kind("game.html", Buffer.from("<!doctype html><canvas></canvas>")).core, "canvas");
  assert.throws(() => kind("game.js", Buffer.from([0xff, 0xfe, 0, 1])), /does not look like text/);
  assert.throws(() => kind("a.exe", Buffer.from("MZ....")), /can't play/);
  assert.throws(() => kind("a.zip", Buffer.from("PK\x03\x04 readme.txt")), /no DOS game/);
  assert.throws(() => kind("a.js", Buffer.alloc(0)), /empty/);
  for (const [said, is] of [["1 to 8", 8], ["2-4", 4], ["up to 6", 6], ["1", 1], ["0", undefined], ["many", undefined]] as const) assert.equal(says(`// @players ${said}\n`).players, is, said);
  assert.deepEqual(says("// @a Flap: a quick burst of speed\n// @b Throw everything away\n// @up Up").labels, { a: "Flap", b: "Throw everything", up: "Up" });
  assert.deepEqual(says("/* @name Tower\n * @hint Drop the block\n * @players 40\n * @controls pad, mouse, wings\n * @a Drop */"), { name: "Tower", hint: "Drop the block", players: 8, with: ["pad", "mouse"], labels: { a: "Drop" } });
  assert.equal(says("<title>My page</title>").name, "My page");
});

test("a room goes from a game for one to a game for eight and back, and nobody loses their place", { timeout: 30_000 }, async () => {
  const w = await world(1);
  try {
    const d = await w.streamer("her");
    const [hers, a, b] = [page(), page(), page()];
    d.join(hers, d.id, "Her", "");
    d.do({ t: "stays", on: true });
    await w.until("awake", () => d.room.state().up);
    d.join(a, "a", "Ann", "1"), d.join(b, "b", "Ben", "2");
    d.room.ask("a"), d.room.ask("b");
    assert.ok(d.room.turns.take("a"));
    d.do({ t: "goal", to: "Beat my drawing" });
    const g = d.bring("eight.js", Buffer.from("/* @name Eight\n @players 8\n @controls pad */"));
    d.do({ t: "run", to: g.id });
    await w.until("the new game", () => d.room.state().program.key === g.id && d.room.state().up);
    assert.ok(d.room.together);
    assert.equal(d.about().goal, "", "a dare belongs to its game");
    assert.equal(d.room.state().pads?.length, 8);
    assert.ok(d.room.pads.port("b") >= 0, "whoever waited has a controller");
    d.room.ask(d.id);
    assert.ok(d.room.pads.port(d.id) >= 0, "and so has the streamer, once they ask");
    d.do({ t: "run", to: "drop" });
    await w.until("back", () => d.room.state().program.key === "drop");
    assert.ok(!d.room.together);
    assert.equal(d.about().goal, "Beat my drawing", "and is back when the game is");
    const s = d.room.state();
    assert.equal(s.seat.state, "called");
    assert.ok(!s.line.length && s.people.find((p) => p.n === s.seat.who)?.name === "Ben");
    assert.equal(s.pads, undefined);
    await d.room.everyone(d.id);
    assert.ok(d.room.state().round, "copies are for games for one");
  } finally {
    await w.stop();
  }
});

test("where a game takes a mouse from everybody, each has a finger of their own, and nobody has another's", { timeout: 30_000 }, async () => {
  const w = await world(1);
  try {
    const d = await w.streamer("her");
    d.join(page(), d.id, "Her", "");
    d.do({ t: "stays", on: true });
    await w.until("awake", () => d.room.state().up);
    d.join(page(), "a", "Ann", "1"), d.join(page(), "b", "Ben", "2"), d.join(page(), "c", "Cy", "3");
    const g = d.bring("draw.js", Buffer.from("/* @name Draw\n @players 8\n @controls mouse */"));
    d.do({ t: "run", to: g.id });
    await w.until("the new game", () => d.room.state().program.key === g.id && d.room.state().up);
    d.do({ t: "goal", to: "Draw my cat" });
    await w.until("the note", () => w.sent.some((m) => m.type === TO_SEAT.note && String(m.body) === "Draw my cat"));
    d.room.ask("a"), d.room.ask("b");
    const [a, b] = [d.room.pads.port("a"), d.room.pads.port("b")];
    assert.ok(a >= 0 && b >= 0 && a !== b);
    w.sent.length = 0;
    const move = (x: number, y: number) => { const m = Buffer.alloc(9); return (m[0] = TO_SEAT.move), m.writeUInt32LE(7, 1), m.writeUInt16LE(x, 5), m.writeUInt16LE(y, 7), m; };
    const press = (on: boolean) => Buffer.from([TO_SEAT.button, 7, 0, 0, 0, 1, on ? 1 : 0]);
    d.room.input("a", move(100, 200)), d.room.input("a", press(true)), d.room.input("a", move(300, 400)), d.room.input("a", press(false));
    d.room.input("b", move(5, 6));
    d.room.input("c", move(9, 9)), d.room.input("c", press(true)); // has no place yet
    const got = () => w.sent.filter((m) => m.type === TO_SEAT.point).map((m) => [m.body[4], m.body[5], m.body.readUInt16LE(6), m.body.readUInt16LE(8)]);
    await w.until("what they did", () => got().length >= 5);
    await wait(80);
    assert.deepEqual(got(), [[a, 0, 100, 200], [a, 1, 100, 200], [a, 1, 300, 400], [a, 0, 300, 400], [b, 0, 5, 6]]);
    assert.ok(!w.sent.some((m) => m.type === TO_SEAT.move || m.type === TO_SEAT.button), "there is no mouse that everybody shares");
  } finally {
    await w.stop();
  }
});

test("questions written down in plain text become a quiz, and what is wrong with them is said", async () => {
  const two = [["Where did I grow up?", "By the sea", "In a city"], ["Coffee?", "Never", "Always", "Mornings"]];
  assert.deepEqual(read("How well do you know me?\r\n\r\n1. Where did I grow up?\r\nBy the sea\r\nIn a city\r\n\r\n\r\nCoffee?\n- Always\n* Never\n- Mornings\n").asks, [two[0], ["Coffee?", "Never", "Always", "Mornings"]]);
  assert.equal(read("How well do you know me?\n\nA?\nb\nc").name, "How well do you know me?");
  assert.equal(read("A?\nb\nc").name, undefined);
  assert.deepEqual(read("How much is it?\nB) 1.5\n* c) 2").asks, [["How much is it?", "2", "1.5"]], "a number is no number of a line");
  assert.throws(() => read("  \n\n"), /no question/);
  assert.throws(() => read("A?\nb\nc\n\nOnly this?\nyes"), /Question 2, "Only this\?", needs a right answer/);
  assert.throws(() => read("A?\nb\nB"), /same answer twice/);
  assert.throws(() => read("A?\n1\n2\n3\n4\n5"), /more than four/);
  assert.throws(() => read(Array(31).fill("A?\nb\nc").join("\n\n")), /31 questions/);
  // A name cannot move the questions to another place, and nothing in them ends a comment.
  const moved = String(quiz('"use strict";', [["*/ alert(1) /*?", "yes", "no"]]));
  assert.ok(moved.indexOf("globalThis.QUIZ") > moved.indexOf("*/") && !moved.includes("*/ alert"));
  new Function(moved);
  const code = String(quiz("Mine */ alert(1) /*", [["</script>\u2028?", "`${1}`", "$&"]]));
  assert.ok(!code.includes("</script>") && !code.slice(0, 200).includes("Mine */"));
  const { QUIZ } = globalThis as { QUIZ?: unknown };
  assert.equal(QUIZ, undefined);
  assert.deepEqual(JSON.parse(/globalThis\.QUIZ = (.*?);\n/.exec(code)![1]!).questions, [["</script> ?", "`${1}`", "$&"]]);
  const w = await world(1);
  try {
    const d = await w.streamer("her");
    const g = d.bring("How_well-do you know me.txt", Buffer.from("Where did I grow up?\nBy the sea\nIn a city"));
    assert.deepEqual([g.name, g.players, g.with, g.core, g.hint], ["How well do you know me", 8, ["mouse"], "canvas", "Tap the right answer"]);
    assert.throws(() => d.bring("x.txt", Buffer.from("hello")), /needs a right answer/);
    // A quiz may be called a whole question.
    const long = "How well do you really know my old cat, Mister Whiskers?";
    assert.equal(d.bring("x.txt", Buffer.from("A?\nb\nc"), { name: long }).name, "How well do you really know my old cat,");
  } finally {
    await w.stop();
  }
});

test("somebody else's game is theirs alone until they share it, and a guest's shelf goes with them when they sign in", async () => {
  const w = await world(1);
  try {
    const [d, other] = [await w.streamer("her"), await w.streamer("him")];
    const g = d.bring("a.js", Buffer.from("// @name A\n1"));
    other.do({ t: "run", to: g.id });
    await wait(50);
    assert.equal(other.about().program, "drop");
    assert.equal(d.bring("again.js", Buffer.from("// @name A\n2")).name, "A");
    assert.equal(d.games.length, 1, "the same name again is the same game, made better");
    const [one] = d.games;
    w.bag.paint(one!.id, Buffer.from("a picture"));
    assert.ok(w.bag.picture(one!.id));
    d.bring("again.js", Buffer.from("// @name A\n3"));
    assert.equal(w.bag.picture(one!.id), undefined, "and it is pictured anew");
    const guest = await w.dens.guest();
    const den = await w.dens.of(guest);
    den.bring("b.js", Buffer.from("// @name B\n1"));
    w.store.adopt(guest.id, "1");
    assert.deepEqual(d.games.map((x) => x.name).sort(), ["A", "B"]);
    for (let i = 0; i < 6; i++) den.bring(`g${i}.js`, Buffer.from(String(i)));
    assert.throws(() => den.bring("one-more.js", Buffer.from("7")), /that is the most/);
    void said;
  } finally {
    await w.stop();
  }
});

test("two who play at once never wear the same colour, however full the room is", { timeout: 30_000 }, async () => {
  const w = await world(1);
  try {
    const d = await w.streamer("her");
    d.join(page(), d.id, "Her", "");
    d.do({ t: "stays", on: true });
    await w.until("awake", () => d.room.state().up);
    // More people than there are colours, so some of them look alike until they play.
    for (let i = 0; i < 40; i++) d.join(page(), `p${i}`, `P${i}`, String(i));
    const all = () => new Set([...d.room.people.values()].map((p) => p.colour)).size;
    assert.ok(all() < 40);
    const g = d.bring("eight.js", Buffer.from("/* @name Eight\n @players 8\n @controls pad */"));
    d.do({ t: "run", to: g.id });
    await w.until("the new game", () => d.room.state().program.key === g.id && d.room.state().up);
    const playing = () => d.room.pads.held.flatMap((h) => (h ? [d.room.people.get(h.ticket.person)!.colour] : []));
    // The eight who look most alike.
    const by = Map.groupBy([...d.room.people.values()].filter((p) => p.id !== d.id), (p) => p.colour);
    const alike = [...by.values()].filter((l) => l.length > 1).flat().slice(0, 8);
    assert.ok(new Set(alike.map((p) => p.colour)).size < 8);
    for (const p of alike) d.room.ask(p.id);
    await w.until("all eight", () => playing().length === 8);
    assert.equal(new Set(playing()).size, 8);
    // Somebody goes, and another who looks like one of them comes in.
    d.room.leave(alike[0]!.id);
    const next = [...d.room.people.values()].find((p) => p.id !== d.id && !alike.includes(p) && playing().includes(p.colour))!;
    d.room.ask(next.id);
    await w.until("the next one", () => d.room.pads.port(next.id) >= 0);
    assert.equal(new Set(playing()).size, playing().length);
  } finally {
    await w.stop();
  }
});
