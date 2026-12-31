/** Streamers' rooms: who gets a computer when there are too few, and what becomes of points. Nothing real under it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { wait } from "./person.ts";
import { page, pay, said, world } from "./world.ts";

test("a streamer who needs a computer gets one from a room where only visitors are", { timeout: 30_000 }, async () => {
  const w = await world(2);
  try {
    const [a, b, c, d] = [await w.streamer("ada"), await w.streamer("ben"), await w.streamer("cyd"), await w.streamer("dee")];
    // Ada's stays on without her, with somebody in it. Ben sits at his.
    const [hers, his, fan, theirs] = [page(), page(), page(), page()];
    a.join(hers, a.id, "ada", "");
    await w.until("ada awake", () => a.room.awake);
    a.do({ t: "stays", on: true });
    a.join(fan, "fan", undefined, "1.1.1.1");
    a.room.left(hers, a.id);
    b.join(his, b.id, "ben", "");
    await w.until("ben awake", () => b.room.awake);
    await wait(2_500); // past bedtime: the visitor keeps it awake
    assert.ok(a.room.awake);
    assert.equal(w.rooms.free, 0);
    c.join(theirs, c.id, "cyd", "");
    await w.until("cyd awake", () => c.room.awake);
    assert.ok(!a.room.awake && b.room.awake);
    assert.match(said(fan).join("|"), /A streamer needs this computer now/);
    assert.ok(w.store.room(a.owner.id)?.now, "how it was is kept");
    // Two streamers who are both there: nobody is put out, and a fourth is told.
    const fourth = page();
    d.join(fourth, d.id, "dee", "");
    await wait(300);
    assert.ok(b.room.awake && c.room.awake && !d.room.awake);
    assert.deepEqual(said(fourth), ["Every computer is taken right now. Try again in a few minutes."]);
    // One goes home, and the next gets the place. Ada's visitor does not come before.
    c.room.left(theirs, c.id);
    await w.until("dee awake", () => d.room.awake, 12_000);
    assert.ok(!a.room.awake);
  } finally {
    await w.stop();
  }
});

test("a computer that will not go away does not cost the streamer their place", { timeout: 30_000 }, async () => {
  const w = await world(2);
  try {
    const a = await w.streamer("ada");
    const p = page();
    a.join(p, a.id, "ada", "");
    await w.until("awake", () => a.room.awake);
    w.stick(1);
    a.room.left(p, a.id);
    await w.until("asleep, and the place is back", () => !a.room.awake && w.rooms.free === 2);
    a.join(p, a.id, "ada", "");
    await w.until("awake again", () => a.room.awake);
    assert.equal(w.rooms.free, 1);
  } finally {
    await w.stop();
  }
});

test("points: two turns in line a person, none for somebody who was removed, and none that Twitch has given back", { timeout: 30_000 }, async () => {
  const w = await world(1);
  try {
    const a = await w.streamer("ada");
    const hers = page();
    a.join(hers, a.id, "ada", "");
    await w.until("awake", () => a.room.awake);
    a.do({ t: "live" });
    await w.until("live", () => a.live);
    a.do({ t: "free", on: false });
    await w.until("turns cost points", () => w.store.room(a.owner.id)?.free === false);
    const line = () => a.room.turns.line.map((t) => t.id);

    for (let i = 1; i <= 12; i++) await w.dens.redeemed(pay(`c${i}`, a.owner.id, "77"));
    assert.deepEqual(line(), ["c1", "c2"]);
    await w.until("ten given back", () => w.answers.length === 10);
    assert.ok(w.answers.every((x) => x.endsWith("back")));

    await w.dens.redeemed(pay("b1", a.owner.id, "88"));
    await w.dens.returned(a.owner.id, "c1");
    await w.dens.returned(a.owner.id, "c1"); // however often they say it
    await w.dens.returned(a.owner.id, "nothing of ours");
    assert.deepEqual(line(), ["c2", "b1"]);
    await wait(100);
    assert.equal(w.answers.length, 10, "Twitch knows already");
    assert.equal(w.store.owed("back").length, 0);

    const ben = page();
    a.join(ben, "tw:88", "ben", "2.2.2.2");
    await wait(50);
    a.do({ t: "out", n: a.room.people.get("tw:88")!.n });
    await w.dens.redeemed(pay("b2", a.owner.id, "88"));
    assert.deepEqual(line(), ["c2"]);
    await w.until("both of ben's given back", () => w.answers.includes("b1 back") && w.answers.includes("b2 back"));
  } finally {
    await w.stop();
  }
});

test("Twitch signs a streamer out: their room stays where it is, and they are asked to sign in again", { timeout: 30_000 }, async () => {
  const w = await world(1);
  try {
    const a = await w.streamer("ada");
    const hers = page();
    a.join(hers, a.id, "ada", "");
    await w.until("awake", () => a.room.awake);
    const den = () => (hers.heard.map((s) => JSON.parse(s) as { t: string; den?: { signed: boolean; air: string } }).findLast((m) => m.t === "room" && m.den) ?? {}).den!;
    a.do({ t: "live" });
    await w.until("live", () => a.live);
    assert.equal(den().signed, true);

    w.store.drop(a.owner.id);
    assert.equal(w.store.byLogin("ada")?.id, a.owner.id, "whoever opens her address still finds her");
    assert.equal(a.live, true, "and the stream goes on");
    a.do({ t: "stop" });
    await w.until("off", () => !a.live);
    a.do({ t: "live" });
    await w.until("told", () => said(hers).includes("Twitch signed you out."));
    await w.until("the button is another one", () => den().signed === false && den().air === "off");

    w.store.welcome(a.owner, { access: "b", refresh: "r", until: Date.now() + 1e9 });
    a.do({ t: "live" });
    await w.until("live again", () => a.live && den().signed);
    assert.equal(w.store.byLogin("nobody"), undefined);
  } finally {
    await w.stop();
  }
});

test("what was kept of a computer is gone: the room opens with the game from its beginning, and says so", { timeout: 30_000 }, async () => {
  const w = await world(1);
  try {
    const a = await w.streamer("ada");
    const hers = page();
    a.join(hers, a.id, "ada", "");
    await w.until("awake", () => a.room.awake);
    a.room.left(hers, a.id);
    await w.until("asleep", () => !a.room.awake && !!w.store.room(a.owner.id)?.now, 12_000);
    w.forgotten.push(w.store.room(a.owner.id)!.now!.point);
    a.join(hers, a.id, "ada", "");
    await w.until("awake again", () => a.room.awake);
    assert.match(said(hers).join("|"), /The game starts from the beginning/);
    assert.equal(w.store.room(a.owner.id)?.now, undefined);
  } finally {
    await w.stop();
  }
});
