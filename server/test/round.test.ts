/** Everyone try with a pretend cloud: what happens when a copy starts dead, and that there are never more than there is room for. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Program } from "../src/games.ts";
import { TO_SEAT } from "../src/wire.ts";
import { wait } from "./person.ts";
import { setUp } from "./stage.ts";

const TRAINS: Program = { name: "Trains", hint: "", keys: false, shut: [[137, 0, 79, 40], [1173, 0, 43, 40]] };
const live = (log: string[]) => log.filter((l) => l.includes("ready")).length;

test("a copy that starts dead is replaced, and there are never more than there is room for", { timeout: 20_000 }, async () => {
  const t = await setUp(4, (n) => n === 2);
  try {
    await t.room.everyone("her");
    assert.equal(live(t.log), 3);
    await wait(2_500);
    assert.equal(live(t.log), 4, t.log.join("\n"));
    assert.equal(t.running.size, 4);
    assert.ok(t.highest() <= 4, `${t.highest()} at once`);
    assert.equal(t.places.free, 0);
  } finally {
    t.stop();
  }
});

test("a dead copy that will not go away keeps its place: nothing is started in its stead", { timeout: 20_000 }, async () => {
  const t = await setUp(2, (n) => n === 2, 5_000);
  try {
    await t.room.everyone("her");
    await wait(4_000);
    assert.equal(live(t.log), 1);
    assert.equal(t.highest(), 2);
  } finally {
    t.stop();
  }
});

test("a round that ends while a dead copy is being replaced leaves nothing behind", { timeout: 20_000 }, async () => {
  const t = await setUp(3, (n) => n === 3, 300);
  try {
    await t.room.everyone("her");
    await wait(1_100); // the dead one has just been given up
    void t.room.pick("her", 0);
    await wait(3_000);
    assert.ok(t.highest() <= 3, `${t.highest()} at once`);
    assert.equal(t.running.size, 0, t.log.join("\n"));
    assert.equal(t.places.free, 3);
  } finally {
    t.stop();
  }
});

const move = (x: number, y: number) => {
  const b = Buffer.alloc(9);
  b[0] = TO_SEAT.move;
  b.writeUInt16LE(Math.round((x / 1280) * 65535), 5);
  b.writeUInt16LE(Math.round((y / 720) * 65535), 7);
  return b;
};
const button = (down: boolean) => Buffer.from([TO_SEAT.button, 0, 0, 0, 0, 1, down ? 1 : 0]);

test("the menus that would end what everybody has built cannot be pressed", { timeout: 20_000 }, async () => {
  const t = await setUp(1, () => false, 60, TRAINS);
  const press = async (at?: [number, number]) => {
    t.good.buttons.length = 0;
    if (at) t.room.input("her", move(...at));
    t.room.input("her", button(true));
    t.room.input("her", button(false));
    await wait(60);
    return t.good.buttons.join(" ");
  };
  try {
    assert.equal(await press(), "", "before it is known where the pointer is");
    for (const at of [[158, 18], [195, 5], [195, 0], [1194, 30], [178, 36]] as [number, number][]) assert.equal(await press(at), "", `at ${at}`);
    for (const at of [[84, 18], [237, 18], [195, 60], [640, 360], [1157, 18]] as [number, number][]) assert.equal(await press(at), "down up", `at ${at}`);
    // To the pixel, as the seat works it out: the last column that is shut, and the first that is not.
    const raw = (px: number) => Math.ceil((px * 65535 - 32767) / 1279);
    const edge = (x: number) => {
      const b = move(0, 18);
      b.writeUInt16LE(x, 5);
      return b;
    };
    for (const [x, came] of [[raw(137) - 1, "down up"], [raw(137), ""], [raw(217) - 1, ""], [raw(217), "down up"]] as [number, string][]) {
      t.room.input("her", edge(x));
      assert.equal(await press(), came, `at ${x} of 65535`);
    }
    // Another program that could not be had: this one still runs, and its menus stay shut.
    await assert.rejects(t.room.change({ name: "other", hint: "", keys: false }, { point: "lost", disk: "lost" }));
    assert.equal(await press([195, 18]), "", "after a change that failed");
    // Held down elsewhere and let go over a menu: letting go always goes through.
    t.good.buttons.length = 0;
    for (const b of [move(640, 360), button(true), move(195, 18), button(false)]) t.room.input("her", b);
    await wait(60);
    assert.equal(t.good.buttons.join(" "), "down up");
    // A line that broke: the last move may not have arrived.
    t.room.input("her", move(640, 360));
    t.good.lines.forEach((l) => l.destroy());
    await wait(300);
    assert.equal(await press(), "", "after the line broke");
    assert.equal(await press([640, 360]), "down up");
  } finally {
    t.stop();
  }
});

test("whoever has the mouse gets a copy too, everybody in their own colour, and only copies worth seeing are shown", { timeout: 20_000 }, async (c) => {
  const t = await setUp(6, () => false);
  const at = () => t.room.state().round!.places.map((p) => `${p.who ? t.room.state().people.find((x) => x.n === p.who)!.name : "-"}${p.shown ? "" : " hidden"}`);
  try {
    for (const who of ["ada", "ben", "cyd", "dee"]) t.room.join(t.page, who, who);
    for (const p of t.room.people.values()) p.colour = "#143cf0"; // nine people and more share eight colours
    t.room.ask("ada");
    await wait(20);
    t.room.turns.take("ada");
    t.room.ask("ben");
    assert.equal(t.room.turns.seat.state, "held");
    await t.room.everyone("her");
    assert.deepEqual(at(), ["Her", "ada", "ben", "-", "- hidden", "- hidden"]);
    t.room.sit("cyd", 4);
    assert.deepEqual(at(), ["Her", "ada", "ben", "cyd", "-", "- hidden"], "the next free one comes out");
    const s = t.room.state();
    const colours = s.round!.places.filter((p) => p.who).map((p) => s.people.find((x) => x.n === p.who)!.colour);
    assert.equal(new Set(colours).size, 4, colours.join(" "));
    // One that somebody left after doing something in it stays to be seen, and is the free one until another sits down there.
    t.room.input("cyd", button(true));
    t.room.input("cyd", button(false));
    t.room.sit("cyd", 5);
    assert.deepEqual(at(), ["Her", "ada", "ben", "-", "cyd", "- hidden"]);
    t.room.sit("dee", 4);
    assert.deepEqual(at(), ["Her", "ada", "ben", "dee", "cyd", "-"]);
    // Whoever is removed takes every copy with them that they did something in, whoever sits there now.
    t.room.remove("her", t.room.people.get("cyd")!.n);
    assert.deepEqual(at(), ["Her", "ada", "ben", "- hidden", "- hidden", "-"]);
    t.room.sit("dee", 6);
    t.room.input("dee", button(true));
    t.room.input("dee", button(false));
    // Nobody has to choose between copies nobody touched.
    t.room.input("ben", button(true));
    t.room.input("ben", button(false));
    c.mock.timers.enable({ apis: ["Date"], now: Date.now() + 61_000 });
    await wait(150);
    assert.equal(t.room.state().round!.state, "choosing");
    assert.deepEqual(at(), ["Her hidden", "ada hidden", "ben", "- hidden", "- hidden", "dee"]);
  } finally {
    t.stop();
  }
});

test("with one copy that anybody touched, or none, nobody is asked to choose", { timeout: 20_000 }, async (c) => {
  for (const touched of [true, false]) {
    const t = await setUp(3, () => false);
    try {
      t.room.join(t.page, "ada", "ada");
      t.room.ask("ada");
      await wait(20);
      t.room.turns.take("ada");
      await t.room.everyone("her");
      const was = t.room.state().main;
      const hers = t.room.state().round!.places.find((p) => p.who === t.room.people.get("ada")!.n)!;
      if (touched) {
        t.room.input("ada", button(true));
        t.room.input("ada", button(false));
      }
      c.mock.timers.enable({ apis: ["Date"], now: Date.now() + 61_000 });
      await wait(300);
      assert.equal(t.room.state().round, undefined);
      assert.equal(t.room.state().main, touched ? hers.sid : was, touched ? "it carries on from hers" : "it carries on where it was");
    } finally {
      c.mock.timers.reset();
      t.stop();
    }
  }
});

test("on the front page the room goes back to our colour, and then the computer to the beginning", { timeout: 20_000 }, async (c) => {
  const t = await setUp(1, () => false, 60, undefined, "");
  c.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const later = async (ms: number) => (c.mock.timers.tick(ms), await wait(260));
  try {
    t.room.join(t.page, "ada", "ada");
    const hers = "#ff4b3a";
    t.room.people.get("ada")!.colour = hers;
    t.room.ask("ada");
    await wait(20);
    t.room.turns.take("ada");
    t.room.input("ada", button(true));
    t.room.input("ada", button(false));
    t.room.turns.leave("ada");
    await wait(220);
    assert.equal(t.room.state().warm.colour, hers);
    await later(8_000);
    assert.equal(t.room.state().warm.colour, hers, "not yet");
    await later(3_000);
    assert.deepEqual(t.room.state().warm, { name: "", colour: "#143cf0" });
    assert.equal(t.mains(), 1);
    await later(48_000);
    assert.equal(t.mains(), 1, "not yet");
    await later(3_000);
    assert.equal(t.mains(), 2, "a fresh one");
    await later(200_000);
    assert.equal(t.mains(), 2, "nobody touched it: it stays");
  } finally {
    t.stop();
  }
});
