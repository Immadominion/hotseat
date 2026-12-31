import assert from "node:assert/strict";
import { test } from "node:test";
import { Turns, type EndReason, type Source, type Ticket } from "../src/turns.ts";

const called = (t: Turns) => (t.seat.state === "called" ? t.seat.ticket.person : undefined);

function world() {
  let now = 0;
  const here = new Set<string>();
  const log: string[] = [];
  const ends: { t: Ticket; reason: EndReason; served: boolean }[] = [];
  const turns = new Turns({
    now: () => now,
    present: (p) => here.has(p),
    changed: () => {},
    started: (t) => log.push(`start ${t.person}`),
    ended: (t, reason, served) => (log.push(`end ${t.person} ${reason}`), ends.push({ t, reason, served })),
  });
  let n = 0;
  return {
    turns, here, log, ends,
    pass(ms: number, step = 100) { for (const to = now + ms; now < to; ) { now = Math.min(to, now + step); turns.tick(); } },
    /** Ask, and take the mouse at once if called. */
    ask(person: string, source: Source = "free", id = `t${++n}`) {
      here.add(person);
      const said = turns.ask({ id, person, source });
      return said === "called" && turns.take(person) ? "yours" : said;
    },
  };
}

test("a free seat is yours at once, for sixty seconds after the hand has let go and no longer", () => {
  const w = world();
  assert.equal(w.ask("ada"), "yours");
  w.pass(60_900);
  assert.equal(w.turns.may("ada"), true);
  w.pass(100);
  assert.equal(w.turns.may("ada"), false);
  assert.deepEqual(w.log, ["start ada", "end ada time"]);
});

test("the clock ends a turn even if nothing ticks", () => {
  let now = 0;
  const t = new Turns({ now: () => now, present: () => true, changed() {}, started() {}, ended() {} });
  assert.equal(t.ask({ id: "1", person: "ada", source: "free" }), "called");
  now = 4_000;
  assert.equal(t.may("ada"), false); // called is not holding
  t.take("ada");
  now = 64_999;
  assert.equal(t.may("ada"), true);
  now = 65_000;
  assert.equal(t.may("ada"), false);
});

test("only the holder may move it", () => {
  const w = world();
  w.ask("ada");
  assert.equal(w.ask("ben"), "in-line");
  assert.equal(w.turns.may("ben"), false);
  assert.equal(w.turns.take("ben"), false);
});

test("the line is called in order, and a called person starts a full turn when they take it", () => {
  const w = world();
  w.ask("ada"); w.ask("ben"); w.ask("cy");
  w.pass(5_000); w.turns.leave("ada");
  assert.equal(called(w.turns), "ben");
  assert.equal(w.turns.may("ben"), false);
  w.pass(4_000);
  assert.equal(w.turns.take("ben"), true);
  w.pass(11_000); w.turns.touched("ben"); w.pass(11_000); w.turns.touched("ben"); w.pass(11_000);
  assert.equal(w.turns.may("ben"), true);
});

test("somebody called who does not come is passed over", () => {
  const w = world();
  w.ask("ada"); w.ask("ben"); w.ask("cy");
  w.turns.leave("ada"); w.pass(10_100);
  assert.equal(called(w.turns), "cy");
  assert.ok(w.log.includes("end ben missed"));
});

test("a paid ticket is never dropped: not by a missed call, a closed page, or leaving", () => {
  const w = world();
  w.ask("ada");
  w.ask("ben", "bits", "paid-1");
  w.turns.leave("ada");
  w.pass(46_000); // ben misses the call
  assert.equal(w.ends.some((e) => e.t.id === "paid-1"), false);
  w.here.delete("ben"); w.turns.gone("ben"); w.turns.leave("ben");
  w.pass(200_000);
  assert.equal(w.ends.some((e) => e.t.id === "paid-1" && !e.served && e.reason !== "left"), false);
});

test("somebody who paid and is not here yet keeps their place and does not hold up the line", () => {
  const w = world();
  w.ask("ada");
  w.turns.ask({ id: "paid", person: "zed", source: "bits" }); // zed has not opened the page
  w.ask("ben");
  w.turns.leave("ada");
  assert.equal(called(w.turns), "ben");
  w.turns.take("ben"); w.here.add("zed"); w.turns.leave("ben");
  assert.equal(called(w.turns), "zed");
});

test("paid goes ahead of free, first paid first", () => {
  const w = world();
  w.ask("ada"); w.ask("ben"); w.ask("cy", "bits"); w.ask("di", "points");
  assert.deepEqual(w.turns.line.map((t) => t.person), ["cy", "di", "ben"]);
});

test("the same message twice is one turn; two payments by one person are two turns", () => {
  const w = world();
  w.ask("ada");
  assert.equal(w.ask("ben", "bits", "m1"), "in-line");
  assert.equal(w.ask("ben", "bits", "m1"), "already");
  assert.equal(w.ask("ben", "bits", "m2"), "in-line");
  assert.equal(w.turns.line.length, 2);
});

test("taking the mouse back is instant and does not call the next person while paused", () => {
  const w = world();
  w.ask("ada"); w.ask("ben");
  w.turns.pause(true); w.turns.takeBack();
  assert.equal(w.turns.may("ada"), false);
  w.pass(30_000);
  assert.equal(w.turns.seat.state, "free");
  w.turns.pause(false);
  assert.equal(called(w.turns), "ben");
});

test("a dropped connection has five seconds to come back", () => {
  const w = world();
  w.ask("ada"); w.turns.gone("ada"); w.pass(3_000); w.turns.touched("ada"); w.pass(10_000);
  assert.equal(w.turns.may("ada"), true);
  w.turns.gone("ada"); w.pass(5_100);
  assert.equal(w.turns.may("ada"), false);
});

test("an idle hand gives way only when somebody waits", () => {
  const w = world();
  w.ask("ada"); w.pass(30_000);
  assert.equal(w.turns.may("ada"), true);
  w.ask("ben"); w.pass(200);
  assert.equal(w.turns.may("ada"), false);
});

test("removing somebody ends the seat and every place they had", () => {
  const w = world();
  w.ask("ada"); w.ask("ada", "bits", "x"); w.turns.remove("ada");
  assert.equal(w.turns.seat.state, "free");
  assert.deepEqual(w.ends.map((e) => [e.t.source, e.reason]), [["free", "removed"], ["bits", "removed"]]);
});

test("a full line says so, and a paid ticket still gets in", () => {
  const w = world();
  w.ask("p0");
  for (let i = 1; i <= 50; i++) assert.equal(w.ask(`p${i}`), "in-line");
  assert.equal(w.ask("late"), "full");
  assert.equal(w.ask("late", "bits"), "in-line");
});

test("two paid turns of somebody who never looks do not hold up the line, and after three calls the points go back", () => {
  const w = world();
  for (const id of ["a1", "a2"]) w.turns.ask({ id, person: "ada", source: "points" });
  w.here.add("ada"); // her page is open somewhere behind another
  w.turns.ask({ id: "b1", person: "ben", source: "points" });
  w.here.add("ben");
  w.ask("cy");
  let ben = 0;
  let cy = 0;
  for (let s = 1; s <= 600 && !(ben && cy); s++) {
    w.pass(1_000);
    if (called(w.turns) === "ben") (ben = s), w.turns.take("ben");
    if (called(w.turns) === "cy") (cy = s), w.turns.take("cy");
  }
  assert.ok(ben && ben < 150, `ben after ${ben} s`);
  assert.ok(cy && cy < 400, `cy, who did not pay, after ${cy} s`);
  assert.deepEqual(w.ends.filter((e) => e.t.person === "ada").map((e) => `${e.t.id} ${e.reason} ${e.served}`), ["a1 missed false", "a2 missed false"]);
});

test("a line that drops right after a paid turn began costs nothing, once", () => {
  const w = world();
  assert.equal(w.ask("ada", "points", "p"), "yours");
  w.ask("ben");
  w.pass(1_000);
  const drop = () => (w.here.delete("ada"), w.turns.gone("ada"), w.pass(5_100));
  drop();
  assert.equal(w.ends.at(-1)?.reason, "broken"); // it goes on
  assert.equal(called(w.turns), "ben", "and the others are not kept waiting");
  w.turns.take("ben");
  w.here.add("ada");
  w.turns.leave("ben");
  assert.equal(called(w.turns), "ada");
  w.turns.take("ada");
  w.pass(1_000);
  drop();
  assert.equal(w.ends.at(-1)?.reason, "gone", "not twice");
  assert.equal(w.turns.line.length, 0);
  // And one that drops later was a turn.
  assert.equal(w.ask("ada", "points", "q"), "yours");
  w.pass(11_000);
  drop();
  assert.equal(w.ends.at(-1)?.reason, "gone");
});

test("a turn that was given back elsewhere is taken out, wherever it is, unless it is being had", () => {
  const w = world();
  w.ask("ada");
  w.ask("ben", "points", "b"); w.ask("cy", "points", "c");
  w.turns.drop("c");
  assert.deepEqual(w.turns.line.map((t) => t.id), ["b"]);
  w.turns.leave("ada");
  assert.equal(called(w.turns), "ben");
  w.turns.drop("b");
  assert.equal(w.turns.seat.state, "free");
  assert.equal(w.ask("ben", "points", "b2"), "yours");
  w.turns.drop("b2");
  assert.equal(w.turns.may("ben"), true);
});
