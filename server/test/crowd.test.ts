/** One person, or one failure, must not spoil it for everybody else. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { Box } from "../src/cloud.ts";
import type { Page } from "../src/room.ts";
import { Screen } from "../src/screen.ts";
import { FROM_SEAT, toSeat } from "../src/wire.ts";
import { wait } from "./person.ts";
import { seat, setUp } from "./stage.ts";

const page = (): Page & { heard: string[] } => {
  const heard: string[] = [];
  return { heard, text: (s) => heard.push(s), bytes: () => {}, waiting: () => 0, close: () => {} };
};
const said = (p: { heard: string[] }) => p.heard.map((s) => JSON.parse(s) as { t: string; text?: string }).filter((m) => m.t === "said").map((m) => m.text);

test("people who come and go do not keep a room full, and it is never full for its owner", { timeout: 20_000 }, async () => {
  const t = await setUp(1);
  try {
    for (let i = 0; i < 2_000; i++) {
      const [p, id] = [page(), randomUUID()];
      assert.equal(typeof t.room.join(p, id, undefined, "6.6.6.6"), "object", `number ${i}`);
      t.room.left(p, id);
    }
    assert.ok(t.room.people.size <= 302, `${t.room.people.size} kept`);
    const here = Array.from({ length: 299 }, (_, i) => [page(), `f${i}`] as const);
    for (const [p, id] of here) assert.equal(typeof t.room.join(p, id), "object");
    assert.equal(t.room.join(page(), "one more"), "full", "300 with a page open is what it holds");
    t.room.left(t.page, "her");
    t.room.people.delete("her");
    assert.equal(typeof t.room.join(page(), "late"), "object");
    assert.equal(typeof t.room.join(page(), "her", "Her"), "object", "the owner comes in");
    t.room.turns.ask({ id: "p1", person: "tw:7", source: "points" });
    assert.equal(typeof t.room.join(page(), "tw:7", "Ada"), "object", "and so does whoever has paid");
  } finally {
    t.stop();
  }
});

test("one address holds three free places in the line at most, and people nobody can tell apart are left alone", { timeout: 20_000 }, async () => {
  const t = await setUp(1);
  try {
    const first = page();
    t.room.join(first, "first", undefined, "1.1.1.1");
    t.room.ask("first");
    const many = Array.from({ length: 24 }, (_, i) => [page(), `m${i}`] as const);
    for (const [p, id] of many) t.room.join(p, id, undefined, "6.6.6.6"), t.room.ask(id);
    assert.equal(t.room.turns.line.length, 3);
    assert.match(said(many[3]![0])[0] ?? "", /network/);
    const late = page();
    t.room.join(late, "late", undefined, "9.9.9.9"), t.room.ask("late");
    assert.equal(t.room.turns.line.findIndex((x) => x.person === "late"), 3);
    for (let i = 0; i < 5; i++) t.room.join(page(), `n${i}`), t.room.ask(`n${i}`);
    assert.equal(t.room.turns.line.length, 9);
  } finally {
    t.stop();
  }
});

test("whoever was removed is not heard any more, even if they do not hang up", { timeout: 20_000 }, async () => {
  const t = await setUp(3);
  try {
    t.room.join(page(), "rude", undefined, "6.6.6.6");
    t.room.remove("her", t.room.people.get("rude")!.n);
    assert.equal(t.room.join(page(), "rude"), "out");
    await t.room.everyone("her");
    t.room.sit("rude", 2);
    assert.equal(t.room.state().round!.places[1]!.who, 0);
    t.room.join(page(), "fan");
    t.room.sit("fan", 2);
    assert.equal(t.room.state().round!.places[1]!.who, t.room.people.get("fan")!.n);
    await t.room.pick("her", 0);
    t.room.ask("rude");
    assert.equal(t.room.turns.line.length + Number(t.room.turns.seat.state !== "free"), 0);
  } finally {
    t.stop();
  }
});

test("a pause that is refused ends the round and nothing else", { timeout: 20_000 }, async () => {
  const heard: unknown[] = [];
  const listen = (e: unknown) => heard.push(e);
  process.on("unhandledRejection", listen);
  let first = true;
  const t = await setUp(2, () => false, 60, undefined, "her", {
    still: async (_: Box, on: boolean) => {
      if (on && first) {
        first = false;
        throw new Error("virtax: busy");
      }
    },
  });
  try {
    await t.room.everyone("her");
    await wait(50);
    assert.equal(t.room.state().round, undefined);
    assert.equal(t.places.free, 2, t.log.join("\n"));
    assert.deepEqual(heard, []);
    await t.room.everyone("her");
    assert.equal(t.room.state().round?.state, "trying", "and the next one goes");
  } finally {
    process.off("unhandledRejection", listen);
    t.stop();
  }
});

test("everyone try says so when there is no copy to be had, and the front page leaves half to the streams", { timeout: 20_000 }, async () => {
  const t = await setUp(4);
  try {
    const p = page();
    t.room.join(p, "her", "Her");
    t.places.take(4);
    await t.room.everyone("her");
    assert.equal(t.room.state().round, undefined);
    assert.deepEqual(said(p), ["All copies are in use. Try again in a minute."]);
  } finally {
    t.stop();
  }
  let on = false;
  const house = await setUp(4, () => false, 60, undefined, "", {}, { yields: () => on });
  try {
    assert.equal(house.room.state().places, 4);
    on = true;
    assert.equal(house.room.state().places, 2);
    house.room.join(page(), "ada");
    house.room.ask("ada");
    house.room.turns.take("ada");
    await house.room.everyone("ada");
    assert.equal(house.room.state().round?.places.length, 2);
    assert.equal(house.places.free, 2);
  } finally {
    house.stop();
  }
});

test("a round begun while the last one is being put away has the line at rest", { timeout: 20_000 }, async () => {
  const t = await setUp(2, () => false, 20, undefined, "her", { name: async () => wait(150) }, { most: 1 });
  try {
    await t.room.everyone("her");
    t.room.input("her", Buffer.from([2, 0, 0, 0, 0, 1, 1]));
    const over = t.room.pick("her", 1);
    await wait(20);
    await t.room.everyone("her"); // the first is still being named
    await over;
    assert.equal(t.room.state().round?.state, "trying");
    assert.equal(t.room.turns.paused, true);
    t.room.turns.ask({ id: "p", person: "ada", source: "points" });
    t.room.join(page(), "ada");
    await wait(250);
    assert.equal(t.room.turns.seat.state, "free");
  } finally {
    t.stop();
  }
});

test("what everybody hears about everybody grows with the crowd, not with its square", { timeout: 20_000 }, async () => {
  for (const [many, most] of [[10, 70], [270, 4]] as const) {
    const t = await setUp(1);
    try {
      const last = page();
      for (let i = 0; i < many; i++) t.room.join(page(), `m${i}`, undefined, `10.0.${i}`);
      t.room.join(last, "last");
      // Until nothing has been said for longer than the crowd is ever kept waiting.
      const still = async () => {
        for (let was = -1; was !== last.heard.length; await wait(600)) was = last.heard.length;
        return last.heard.length;
      };
      const quiet = await still();
      t.room.tell();
      await wait(200); // half of what a crowd of this size waits for the next one
      assert.equal(last.heard.length, quiet + 1, "one change is heard at once");
      const before = await still();
      const until = Date.now() + 1_000;
      while (Date.now() < until) t.room.tell(), await wait(2);
      const n = last.heard.length - before;
      assert.ok(n >= 2 && n <= most, `${n} times a second with ${many} people`);
    } finally {
      t.stop();
    }
  }
});

test("a computer that never stops talking is hung up on, and one that talks as it should is not", { timeout: 20_000 }, async () => {
  const good = await seat();
  let sent = 0;
  const { createServer } = await import("node:net");
  const bad = createServer((s) => {
    s.on("error", () => {});
    s.write(toSeat(FROM_SEAT.hello, Buffer.from("{}")));
    const many = Buffer.concat(Array.from({ length: 1_000 }, () => toSeat(FROM_SEAT.sound, Buffer.alloc(40))));
    const go = () => {
      if (s.destroyed) return;
      sent += 1_000;
      if (s.write(many)) setImmediate(go);
      else s.once("drain", go);
    };
    go();
  }).listen(0, "127.0.0.1");
  await new Promise((ok) => bad.once("listening", ok));
  const program = { name: "x", hint: "", keys: false };
  const [a, b] = [new Screen("127.0.0.1", program, good.port), new Screen("127.0.0.1", program, (bad.address() as { port: number }).port)];
  const slips: string[] = [];
  let heard = 0;
  a.on("slip", (w) => slips.push(`good: ${w}`));
  b.on("slip", (w) => slips.push(`bad: ${w}`));
  b.on("sound", () => heard++);
  try {
    const from = Date.now();
    await wait(3_000);
    for (const end = Date.now() + 8_000; !a.up || !slips.length; await wait(20)) assert.ok(Date.now() < end, `${a.up} ${slips}`);
    assert.equal(slips[0], "bad: said too much");
    assert.ok(slips.every((x) => x.startsWith("bad")), slips.join(", "));
    const s = (Date.now() - from) / 1_000;
    assert.ok(heard < s * 1_200 + 3 * 1_200 + 100, `${heard} of ${sent} heard in ${s} s`);
  } finally {
    a.close(), b.close(), good.stop(), bad.close();
  }
});

test("a computer that is slow to say hello gets the time it needs", { timeout: 20_000 }, async () => {
  const { createServer } = await import("node:net");
  let calls = 0;
  const slow = createServer((s) => {
    calls++;
    s.on("error", () => {}), s.on("data", () => {});
    setTimeout(() => {
      if (s.destroyed) return;
      s.write(toSeat(FROM_SEAT.hello, Buffer.from('{"w":1280,"h":720}')));
      s.write(toSeat(FROM_SEAT.video, Buffer.alloc(40)));
    }, 1_200);
  }).listen(0, "127.0.0.1");
  await new Promise((ok) => slow.once("listening", ok));
  const a = new Screen("127.0.0.1", { name: "x", hint: "", keys: false }, (slow.address() as { port: number }).port);
  try {
    // Before a room gives one up for lost, which takes eight.
    for (const end = Date.now() + 7_500; !a.up; await wait(20)) assert.ok(Date.now() < end, `${calls} calls, and never through`);
  } finally {
    a.close(), slow.close();
  }
});
