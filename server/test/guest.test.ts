/** Rooms of people who pressed one button and never signed in, and what a streamer sets for their own room. */
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { newName, PAY, ROOM, VIEW, VISIT } from "../src/names.ts";
import { Store } from "../src/store.ts";
import { wait } from "./person.ts";
import { page, said, world } from "./world.ts";

test("a room's address is never a name somebody can have on Twitch, and both are found", () => {
  for (let i = 0; i < 300; i++) {
    const { login, name } = newName();
    assert.match(login, /^[a-z]{3,8}-[a-z]{3,8}-\d{2,3}$/);
    assert.match(name, /^[A-Z][a-z]+ [A-Z][a-z]+$/);
    assert.equal(ROOM.exec(`/${login}`)?.[1], login);
    assert.equal(VIEW.exec(`/${login}/view`)?.[1], login);
    assert.equal(PAY.exec(`/pay/${login}`)?.[1], login);
    assert.equal(VISIT.exec(`/mcp/${login}`)?.[1], login);
    assert.deepEqual(VIEW.exec(`/${login}/view/abcdefgh-_345678`)?.slice(1), [login, "abcdefgh-_345678"]);
  }
  assert.equal(ROOM.exec("/some_streamer")?.[1], "some_streamer");
  assert.equal(PAY.exec("/pay/some_streamer")?.[1], "some_streamer");
  assert.equal(VISIT.exec("/mcp/12.abcdefghijkl"), null); // a key, which runs a room
  for (const no of ["/", "/a/b", "/a-b", "/../x", "/quick-otter-12/x", "/quick-otter-12-x"]) assert.equal(ROOM.exec(no), null, no);
});

test("one press and there is a room: open while its owner is there, without Twitch, and shut soon after they left", { timeout: 30_000 }, async () => {
  const w = await world(2, false);
  try {
    const who = await w.dens.guest();
    assert.ok(w.store.byLogin(who.login));
    const d = await w.dens.of(who);
    const [hers, fan, obs] = [page(), page(), page()];
    d.join(hers, d.id, who.name, "");
    await w.until("awake", () => d.room.awake);
    assert.ok(d.open);
    d.join(fan, "fan", undefined, "1.1.1.1");
    d.join(obs, "view:1", undefined, "", true);
    await wait(200);
    assert.equal(d.room.state().people.length, 2, "software that only shows the room is nobody");
    assert.equal(d.about().looking, 1);
    d.room.ask("fan");
    d.room.turns.take("fan");
    assert.ok(d.room.turns.may("fan"));

    // Going live and points need Twitch, and say so.
    d.do({ t: "live" });
    d.do({ t: "free", on: false });
    await w.until("told", () => said(hers).length >= 2);
    assert.ok(w.store.room(who.id)!.free && !d.live);

    // They shut the door: the visitor is out of the seat at once.
    d.do({ t: "door", on: false });
    assert.ok(!d.open && !d.room.turns.may("fan"));
    d.do({ t: "door", on: true });
    assert.ok(d.open);
    assert.equal(w.store.key(who.id, "x") === w.store.key(who.id, "y"), false);
  } finally {
    await w.stop();
  }
});

test("a turn is as long as the streamer says, from the next one on, and it is written down", { timeout: 30_000 }, async () => {
  const w = await world(1);
  try {
    const a = await w.streamer("ada");
    a.join(page(), a.id, "ada", "");
    await w.until("awake", () => a.room.awake);
    a.do({ t: "stays", on: true });
    a.join(page(), "ben", undefined, "1.1.1.1");
    a.join(page(), "cyd", undefined, "1.1.1.2");
    const left = () => Math.round((a.room.state().seat as { left: number }).left / 1000);
    a.do({ t: "turn", n: 300 });
    a.room.ask("ben");
    a.room.turns.take("ben");
    assert.ok(Math.abs(left() - 301) <= 1);
    a.do({ t: "turn", n: 30 });
    assert.ok(left() > 290, "whoever is playing keeps what they were promised");
    a.room.turns.leave("ben");
    a.room.ask("cyd");
    a.room.turns.take("cyd");
    assert.ok(Math.abs(left() - 31) <= 1);
    for (const n of [0, 9, 901, 1.5, NaN, -60]) a.do({ t: "turn", n });
    assert.equal(a.room.state().turn, 30_000);
    assert.equal(w.store.room(a.owner.id)!.turn, 30);
  } finally {
    await w.stop();
  }
});

test("rooms nobody came back to are cleared away with everything in them, and nobody else's are", { timeout: 30_000 }, async () => {
  const w = await world(3);
  try {
    const [old, young] = [await w.dens.guest(), await w.dens.guest()];
    const ada = await w.streamer("ada");
    ada.do({ t: "stays", on: true });
    const long = Date.now() - 30 * 24 * 3600_000;
    w.store.save({ ...w.store.room(old.id)!, seen: long, now: { point: "kept", disk: "d" } });
    w.store.save({ ...w.store.room(ada.owner.id)!, seen: long });
    const cookie = w.store.session(old.id);
    assert.equal(await w.dens.tidy(7), 1);
    assert.equal(w.store.byLogin(old.login), undefined);
    assert.equal(w.store.who(cookie), undefined);
    assert.deepEqual(w.forgotten, ["kept"]);
    assert.ok(w.store.byLogin(young.login) && w.store.byLogin("ada"));
    // However it is asked for, somebody with an account is never forgotten this way.
    w.store.forget(ada.owner.id);
    assert.ok(w.store.byLogin("ada"));
  } finally {
    await w.stop();
  }
});

test("only the streamer's own link shows the stream, and it opens no other room", async () => {
  const w = await world(1);
  try {
    const [a, b] = [await w.dens.guest(), await w.dens.guest()];
    const key = w.store.peek(a.id);
    assert.match(key, /^[\w-]{16}$/);
    assert.ok(w.store.peeks(a.id, key));
    for (const bad of [undefined, true, "", "x", key.slice(1), `${key}x`, w.store.peek(b.id), ["a"], {}]) assert.ok(!w.store.peeks(a.id, bad), String(bad));
    const d = await w.dens.of(a);
    assert.ok(!JSON.stringify(d.room.state()).includes(key), "nobody is told in passing");
    // It got out. The streamer makes another, whoever has the old one goes dark, and nobody else is told the new one.
    const hers = page();
    const fan = page();
    d.join(hers, d.id, "Her", "");
    d.join(fan, "fan", undefined, "1.1.1.1");
    let dark = 0;
    for (const id of ["view:1", "view:2"]) d.join({ ...page(), close: () => void dark++ }, id, undefined, "2.2.2.2", true);
    assert.equal(d.about().looking, 2);
    const old = w.store.peek(b.id);
    d.do({ t: "look" });
    const next = w.store.peek(a.id);
    assert.deepEqual([dark, d.about().looking, w.store.peeks(a.id, key), w.store.peeks(a.id, next)], [2, 0, false, true]);
    assert.ok(hers.heard.some((m) => m.includes(next)) && !fan.heard.some((m) => m.includes(next)));
    assert.equal(w.store.peek(b.id), old, "another room keeps its own");
    d.do({ t: "key", on: true });
    assert.equal(w.store.peek(a.id), next, "a new link for the assistant leaves the stream alone");
  } finally {
    await w.stop();
  }
});

test("whoever was removed does not come back with a room of their own, and the streamer and their stream stay", { timeout: 30_000 }, async () => {
  const w = await world(2);
  try {
    const d = await w.dens.of(await w.dens.guest());
    d.join(page(), d.id, "Her", "9.9.9.9");
    // Somebody in the same house, and somebody else.
    for (const [who, from] of [["rude", "6.6.6.6"], ["brother", "9.9.9.9"]] as const) {
      d.join(page(), who, undefined, from);
      d.do({ t: "out", n: d.room.people.get(who)!.n });
      const again = await w.dens.guest();
      assert.equal(d.join(page(), `tw:${again.id}`, again.name, from), "out", "one press on Start your room is no way back in");
      assert.equal(d.join(page(), "new", undefined, from), "out");
      assert.equal(typeof d.join(page(), "tw:4711", "ada", from), "object", "an account with Twitch says who they are");
    }
    assert.equal(typeof d.join(page(), d.id, "Her", "9.9.9.9"), "object", "her own room is never shut to her");
    assert.equal(typeof d.join(page(), "view:1", undefined, "9.9.9.9", true), "object", "nor to her stream");
  } finally {
    await w.stop();
  }
});

test("when every room is taken, empty ones go first, then one that was left alone for a day, and nobody else's", { timeout: 30_000 }, async () => {
  const w = await world(1);
  try {
    const all: { id: string; login: string }[] = [];
    for (let i = 0; i < 60; i++) all.push(await w.dens.guest());
    await assert.rejects(w.dens.guest(), /Every room is taken/, "nobody has been away for long");
    const away = (i: number, hours: number, more = {}) => w.store.save({ ...w.store.room(all[i]!.id)!, seen: Date.now() - hours * 3600_000, ...more });
    const kept = (i: number) => ({ now: { point: `kept${i}`, disk: "d" } });
    const there = (i: number) => !!w.store.byLogin(all[i]!.login);
    // Three with something in them: away for five days, two days, and since this morning. Two nobody ever did anything in.
    away(0, 48, kept(0)), away(1, 120, kept(1)), away(2, 8, kept(2)), away(3, 2), away(4, 3);
    await w.dens.guest();
    assert.deepEqual([0, 1, 2, 3, 4].map(there), [true, true, true, false, false]);
    await w.dens.guest(); // the second of the two free places
    await w.dens.guest();
    assert.deepEqual([0, 1, 2].map(there), [true, false, true], "one, and it is the one away the longest");
    // Many at the same instant: one finds a place, and the others clear nothing away.
    const rush = await Promise.allSettled(Array.from({ length: 5 }, () => w.dens.guest()));
    assert.deepEqual(rush.map((r) => r.status), ["fulfilled", "rejected", "rejected", "rejected", "rejected"]);
    assert.deepEqual([0, 1, 2].map(there), [false, false, true]);
    assert.equal(w.store.rooms().length, 60);
    assert.deepEqual(w.forgotten, ["kept1", "kept0"]);
  } finally {
    await w.stop();
  }
});

test("a guest names themselves, and whoever signs in keeps how the room was set", { timeout: 30_000 }, async () => {
  const w = await world(1);
  try {
    const who = await w.dens.guest();
    const d = await w.dens.of(who);
    d.join(page(), d.id, who.name, "");
    await w.until("awake", () => d.room.awake);
    d.do({ t: "name", to: "  Ada\u202e  Lovelace " });
    assert.equal(d.about().name, "Ada Lovelace");
    assert.equal(w.store.account(who.id)!.name, "Ada Lovelace");
    d.do({ t: "name", to: " " });
    assert.equal(d.about().name, "Ada Lovelace");
    d.do({ t: "goal", to: "Beat my drawing" });
    d.do({ t: "turn", n: 45 });

    const ada = await w.streamer("ada");
    ada.do({ t: "name", to: "somebody else" });
    assert.equal(ada.owner.name, "ada", "on Twitch they have a name already");
    w.store.welcome({ id: "77", login: "ada_l", name: "ada_l" }, { access: "a", refresh: "r", until: Date.now() + 1e9 });
    w.store.adopt(who.id, "77");
    const now = w.store.room("77")!;
    assert.deepEqual([now.goal, now.turn, now.door, now.salt], ["Beat my drawing", 45, true, ""]);
    w.store.save({ ...now, turn: 90 });
    w.store.adopt(who.id, "77");
    assert.equal(w.store.room("77")!.turn, 90, "a room they have already is left alone");
  } finally {
    await w.stop();
  }
});

test("whoever keeps coming back keeps their room, and whoever does not is signed out after four weeks", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const store = new Store(mkdtempSync(join(tmpdir(), "hs-sessions-")));
  const { login, name } = newName();
  const session = store.session(store.guest(login, name)!.id);
  const days = (n: number) => t.mock.timers.tick(n * 24 * 3600_000);
  for (let i = 0; i < 6; i++) {
    days(13);
    assert.equal(store.who(session)?.login, login);
  }
  days(29);
  assert.equal(store.who(session), undefined);
});
