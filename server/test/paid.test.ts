import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { Store } from "../src/store.ts";
import { clean, Twitch } from "../src/twitch.ts";

const folder = () => mkdtempSync(join(tmpdir(), "hotseat-"));
const turn = (id: string) => ({ id, owner: "1", person: "2", name: "Ada", source: "points" as const, reward: "r", at: 1 });

test("a turn that was paid for counts once, however often we hear of it", () => {
  const s = new Store(folder());
  assert.equal(s.paid(turn("a")), true);
  assert.equal(s.paid(turn("a")), false);
  assert.equal(s.owed("waiting", "1").length, 1);
});

test("it is had or returned, never both, and Twitch is told once", () => {
  const s = new Store(folder());
  s.paid(turn("a"));
  assert.equal(s.settle("a", "told"), false); // nothing to tell yet
  assert.equal(s.settle("a", "done"), true);
  assert.equal(s.settle("a", "back"), false);
  assert.equal(s.settle("a", "told"), true);
  assert.equal(s.settle("a", "told"), false);
  assert.equal(s.settle("a", "done"), false);
  assert.equal(s.paid(turn("a")), false); // and it cannot come back to life
});

test("while nothing can be written, no turn is taken for paid, and none that ended is forgotten", () => {
  const f = folder();
  const s = new Store(f);
  s.paid(turn("a"));
  const other = new DatabaseSync(join(f, "hotseat.db"));
  other.exec("begin immediate"); // somebody else holds the file: to us that is a disk that takes nothing
  assert.throws(() => s.paid(turn("b"))); // so Twitch is told no, and says it again
  assert.equal(s.settle("a", "done"), true);
  assert.equal(s.settle("a", "back"), false); // still never both
  assert.equal(s.owed("waiting").length, 0);
  assert.equal(s.retry(), 1);
  const row = { owner: "1", program: "drop", stays: true, free: true, cost: 700, reward: "", power: "", live: false, now: undefined, left: undefined, touched: false, turn: 90, door: true, goal: "a goal", salt: "s", look: "l", way: "x", cents: 50, wallet: "", seen: 5 };
  assert.equal(s.save(row), false); // and whoever asks is told it is not written down yet
  assert.equal(s.retry(), 2);
  other.exec("rollback");
  assert.equal(s.retry(), 0);
  assert.equal(s.room("1")?.cost, 700);
  assert.equal(s.owed("done")[0]?.id, "a");
  assert.equal(s.paid(turn("b")), true);
});

test("what is waiting outlives a restart", () => {
  const f = folder();
  const s = new Store(f);
  s.paid(turn("a"));
  s.close();
  assert.equal(new Store(f).owed("waiting")[0]?.name, "Ada");
});

test("no key lies about in the open, and nobody else may read the folder", () => {
  const f = folder();
  const s = new Store(f);
  s.welcome({ id: "1", login: "Mirabel", name: "Mirabel" }, { access: "very-secret-access", refresh: "very-secret-refresh", until: 5 });
  const session = s.session("1");
  assert.equal(s.tokens("1")?.access, "very-secret-access");
  assert.equal(s.who(session)?.login, "mirabel");
  assert.equal(s.who("guess"), undefined);
  s.close();
  const all = readFileSync(join(f, "hotseat.db")).toString("latin1");
  for (const x of ["very-secret", session]) assert.equal(all.includes(x), false);
  assert.equal(statSync(join(f, "hotseat.db")).mode & 0o077, 0);
  assert.equal(statSync(join(f, "seal")).mode & 0o077, 0);
});

test("a name on Twitch that moves to somebody else moves here too", () => {
  const s = new Store(folder());
  const t = { access: "a", refresh: "r", until: 5 };
  s.welcome({ id: "1", login: "mirabel", name: "Mirabel" }, t);
  s.welcome({ id: "2", login: "mirabel", name: "Mirabel" }, t);
  assert.equal(s.byLogin("mirabel")?.id, "2");
});

test("only Twitch itself is believed", () => {
  const s = new Store(folder());
  const t = new Twitch({ id: "c", secret: "s", address: "https://x.example", hook: s.hook, test: true, bits: false }, s);
  const body = Buffer.from(JSON.stringify({ subscription: { type: "channel.channel_points_custom_reward_redemption.add" }, event: { id: "e1", broadcaster_user_id: "1", user_id: "2", user_name: "Ada\u202e", reward: { id: "r" }, redeemed_at: "2026-12-27T00:00:00Z" } }));
  const now = Date.now();
  const say = (at: number, sign: (id: string, at: string) => string, b = body) => {
    const id = randomUUID();
    const when = new Date(at).toISOString();
    return t.hear({ "twitch-eventsub-message-id": id, "twitch-eventsub-message-timestamp": when, "twitch-eventsub-message-type": "notification", "twitch-eventsub-message-signature": sign(id, when) }, b, now);
  };
  const right = (key: string, b = body) => (id: string, at: string) => `sha256=${createHmac("sha256", key).update(id + at).update(b).digest("hex")}`;
  const m = say(now, right(s.hook));
  assert.equal(m.kind, "redeemed");
  assert.equal(m.kind === "redeemed" && m.redeemed.name, "Ada");
  assert.equal(say(now, right("guess")).kind, "bad");
  assert.equal(say(now, () => "").kind, "bad");
  assert.equal(say(now - 11 * 60_000, right(s.hook)).kind, "bad"); // a real one, sent again later
  assert.equal(say(now, right(s.hook), Buffer.concat([body, Buffer.from(" ")])).kind, "bad"); // changed on the way
  assert.equal(t.hear({}, body, now).kind, "bad");
});

test("a turn that was given back on Twitch is heard as that, however they spell it, and nothing else is", () => {
  const s = new Store(folder());
  const t = new Twitch({ id: "c", secret: "s", address: "https://x.example", hook: s.hook, test: true, bits: false }, s);
  const say = (status: string) => {
    const body = Buffer.from(JSON.stringify({ subscription: { type: "channel.channel_points_custom_reward_redemption.update" }, event: { id: "e1", broadcaster_user_id: "1", user_id: "2", user_name: "Ada", status, reward: { id: "r" } } }));
    const [id, at] = [randomUUID(), new Date().toISOString()];
    const sign = `sha256=${createHmac("sha256", s.hook).update(id + at).update(body).digest("hex")}`;
    return t.hear({ "twitch-eventsub-message-id": id, "twitch-eventsub-message-timestamp": at, "twitch-eventsub-message-type": "notification", "twitch-eventsub-message-signature": sign }, body);
  };
  assert.deepEqual(say("canceled"), { kind: "returned", owner: "1", id: "e1" });
  assert.equal(say("cancelled").kind, "returned");
  assert.equal(say("fulfilled").kind, "other");
  assert.equal(say("unfulfilled").kind, "other");
});

test("when Twitch refuses our own key we fetch another one, once", async () => {
  let keys = 0;
  let good = 2;
  const heard: string[] = [];
  const twitch = createServer((q, r) => {
    const say = (code: number, x: object) => r.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(x));
    if (q.url === "/token") return say(200, { access_token: `key${++keys}`, expires_in: 5_000_000 });
    heard.push(q.headers.authorization ?? "");
    return q.headers.authorization === `Bearer key${good}` ? say(202, {}) : say(401, { message: "Invalid OAuth token" });
  }).listen(0, "127.0.0.1");
  await new Promise((ok) => twitch.once("listening", ok));
  const at = `http://127.0.0.1:${(twitch.address() as AddressInfo).port}`;
  try {
    const s = new Store(folder());
    const t = new Twitch({ id: "c", secret: "s", address: "https://x.example", hook: s.hook, test: true, bits: false, auth: at, api: at }, s);
    await t.listen("1", "points");
    assert.deepEqual([...new Set(heard)], ["Bearer key1", "Bearer key2"]);
    assert.equal(keys, 2);
    good = 99;
    await assert.rejects(t.listen("1", "points"), /Invalid OAuth token/);
    assert.equal(keys, 3, "and does not go on asking");
  } finally {
    twitch.close();
  }
});

test("names cannot play tricks", () => {
  assert.equal(clean("a\nb\u0000\u202ec\u200b"), "abc");
  assert.equal(clean("x".repeat(500)).length, 80);
});
