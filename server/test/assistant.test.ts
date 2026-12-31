/** What assistants are told, what they may do, and what they may not. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { Assistants } from "../src/assistant.ts";
import { setUp } from "./stage.ts";
import { page, world } from "./world.ts";

const NEW = "2026-07-28";
const meta = { "io.modelcontextprotocol/protocolVersion": NEW, "io.modelcontextprotocol/clientCapabilities": {} };

async function door() {
  const w = await world(2, false);
  const house = await setUp(2, undefined, 60, undefined, undefined);
  for (const end = Date.now() + 10_000; !house.room.state().up; await new Promise((ok) => setTimeout(ok, 20))) assert.ok(Date.now() < end, "the front page's computer starts");
  const helpers = new Assistants({ house: house.room, den: async (k) => { const a = w.store.byKey(k); return a && w.dens.of(a); }, room: async (l) => { const a = w.store.byLogin(l); return a && w.dens.of(a); }, ours: (r) => r.headers.origin === "http://ours", log: () => {} });
  const server = createServer((req, res) => void helpers.answer(req, res, /^Bearer (\S+)$/.exec(req.headers.authorization ?? "")?.[1], "1.2.3.4")).listen(0, "127.0.0.1");
  await new Promise((ok) => server.once("listening", ok));
  const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`;
  const send = async (body: unknown, headers: Record<string, string> = {}, method = "POST") => {
    const r = await fetch(at, { method, headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers }, ...(method === "POST" ? { body: typeof body === "string" ? body : JSON.stringify(body) } : {}) });
    const text = await r.text();
    return { status: r.status, body: text ? JSON.parse(text) : undefined };
  };
  const ask = (method: string, params: object = {}, headers: Record<string, string> = {}) => send({ jsonrpc: "2.0", id: 1, method, params: { ...params, _meta: meta } }, { "mcp-protocol-version": NEW, "mcp-method": method, ...headers });
  const call = async (name: string, args: object = {}, key?: string) => {
    const r = await ask("tools/call", { name, arguments: args }, { "mcp-name": name, ...(key ? { authorization: `Bearer ${key}` } : {}) });
    return { status: r.status, error: r.body?.error, wrong: r.body?.result?.isError as boolean, text: ((r.body?.result?.content ?? []) as { text?: string }[]).map((c) => c.text ?? "").join("\n") };
  };
  return { w, house, send, ask, call, stop: async () => (helpers.close(), server.closeAllConnections(), server.close(), house.stop(), await w.stop()) };
}

test("both ages of the protocol are spoken at one address", { timeout: 30_000 }, async () => {
  const d = await door();
  try {
    const hello = await d.send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } });
    assert.equal(hello.body.result.protocolVersion, "2025-06-18");
    assert.equal(hello.body.result.resultType, undefined);
    assert.equal((await d.send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "1999-01-01" } })).body.result.protocolVersion, "2025-11-25");
    const note = await d.send({ jsonrpc: "2.0", method: "notifications/initialized" });
    assert.deepEqual([note.status, note.body], [202, undefined]);
    const old = await d.send({ jsonrpc: "2.0", id: "a", method: "tools/list" });
    assert.equal(old.body.id, "a");
    assert.equal(old.body.result.tools.length, 13);
    assert.equal(old.body.result.ttlMs, undefined);

    const found = await d.ask("server/discover");
    assert.deepEqual([found.body.result.resultType, found.body.result.supportedVersions[0], found.body.result.cacheScope], ["complete", NEW, "public"]);
    const list = await d.ask("tools/list");
    assert.ok(list.body.result.ttlMs > 0 && list.body.result.resultType === "complete");
    for (const t of list.body.result.tools) assert.ok(/^[a-z_]+$/.test(t.name) && t.description && t.inputSchema.type === "object" && t.annotations, t.name);
    // What the documents tell an assistant is what there is.
    for (const doc of ["../../README.md", "../../web/llms.txt"]) {
      const words = await readFile(new URL(doc, import.meta.url), "utf8");
      for (const t of list.body.result.tools) assert.match(words, new RegExp(`\\b${t.name}\\b`), `${doc}: ${t.name}`);
    }

    assert.deepEqual([(await d.send({}, {}, "GET")).status, (await d.send({}, {}, "DELETE")).status], [405, 405]);
    const strange = await d.send({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }, { "mcp-protocol-version": "2031-01-01" });
    assert.deepEqual([strange.status, strange.body.error.code], [400, -32022]);
    const two = await d.ask("tools/list", {}, { "mcp-method": "tools/call" });
    assert.deepEqual([two.status, two.body.error.code], [400, -32020]);
    const none = await d.ask("resources/list");
    assert.deepEqual([none.status, none.body.error.code], [404, -32601]);
    assert.equal((await d.send("{")).body.error.code, -32700);
    assert.equal((await d.send([])).status, 400);
    assert.equal((await d.call("no_such")).error.code, -32602);
    assert.equal((await d.send("x".repeat(70_000))).status, 413);
    // A page of somebody else's cannot use the reader's own browser to get in here.
    assert.equal((await d.send({ jsonrpc: "2.0", id: 1, method: "tools/list" }, { origin: "http://theirs" })).status, 403);
    assert.equal((await d.send({ jsonrpc: "2.0", id: 1, method: "tools/list" }, { origin: "http://ours" })).status, 200);
  } finally {
    await d.stop();
  }
});

test("without a key it plays on the front page like anybody, and runs nothing", { timeout: 30_000 }, async () => {
  const d = await door();
  try {
    const seen = JSON.parse((await d.call("see_room")).text);
    assert.equal(seen.mouse, "nobody has it");
    const n = d.house.good.buttons.length;
    const played = await d.call("play", { strokes: [{ points: [[100, 100], [300, 200]], seconds: 0.2 }, { points: [[5, 5]] }], watch_seconds: 0 });
    assert.equal(played.wrong, false, played.text);
    assert.deepEqual(d.house.good.buttons.slice(n, n + 4), ["down", "up", "down", "up"]);
    assert.equal(d.house.room.turns.seat.state, "free", "and it lets go of the mouse");
    for (const [tool, args] of [["everyone_try", {}], ["start_over", {}], ["remove_player", { number: 1 }], ["set_room", { turn_seconds: 20 }], ["let_viewers_play", { on: false }], ["keep_try", { number: 1 }]] as const) {
      const r = await d.call(tool, args);
      assert.ok(r.wrong && /room of your own/.test(r.text), tool);
    }
    for (const strokes of [undefined, [], [{}], [{ points: [] }], [{ points: [[1, 2, 3]] }], [{ points: [[-1, 5]] }], [{ points: [[5, 721]] }], [{ points: [["a", 1]] }], Array(13).fill({ points: [[1, 1]] })]) assert.ok((await d.call("play", { strokes })).wrong);
    assert.ok((await d.call("play", { strokes: Array(12).fill({ points: [[0, 0], [9, 9]], seconds: 5 }) })).wrong, "a minute of drawing in one call");
  } finally {
    await d.stop();
  }
});

test("a room's key opens that room and no other, and another key ends it", { timeout: 30_000 }, async () => {
  const d = await door();
  try {
    const { dens, store } = d.w;
    const [ada, ben] = [await dens.of(await dens.guest()), await dens.of(await dens.guest())];
    const hers = page();
    ada.join(hers, ada.id, "Ada", "");
    const key = () => (hers.heard.map((s) => JSON.parse(s) as { t: string; key?: string }).findLast((m) => m.t === "key") ?? {}).key!;
    ada.do({ t: "key" });
    const first = key();
    assert.equal(store.byKey(first)?.id, ada.owner.id);
    ada.do({ t: "key" });
    assert.equal(key(), first, "asking again shows the same one");
    const set = await d.call("set_room", { turn_seconds: 90, challenge: "Beat my drawing" }, first);
    assert.ok(!set.wrong, set.text);
    assert.equal(ada.room.state().turn, 90_000);
    assert.equal(ada.about().goal, "Beat my drawing");
    assert.equal(ben.room.state().turn, 60_000);
    assert.ok(!set.text.includes(first), "the key is never said back");

    // It writes the questions of a quiz, and hears which one is no good.
    const asks = [{ question: "Where did I grow up?", right: "By the sea", wrong: ["In a city", "On a farm"] }];
    const made = await d.call("make_quiz", { name: "Know me?", questions: asks, put_on: false }, first);
    assert.ok(!made.wrong && /Know me\? is on the shelf/.test(made.text), made.text);
    assert.deepEqual(ada.games.map((g) => [g.name, g.players, g.with]), [["Know me?", 8, ["mouse"]]]);
    const bad = await d.call("make_quiz", { name: "x", questions: [...asks, { question: "And?", right: "Yes", wrong: ["yes"] }], put_on: false }, first);
    assert.ok(bad.wrong && /Question 2, "And\?", has the same answer twice/.test(bad.text), bad.text);

    // It sees whoever is there, puts one of them out, and keeps the others from the mouse.
    ada.join(page(), "fan", undefined, "1.1.1.1");
    const fan = ada.room.people.get("fan")!.n;
    assert.ok(!(await d.call("remove_player", { number: fan }, first)).wrong);
    assert.ok(!ada.room.people.has("fan"));
    assert.ok((await d.call("remove_player", { number: ada.room.state().owner }, first)).wrong, "never the streamer");
    await d.call("let_viewers_play", { on: false }, first);
    assert.equal(ada.room.seatOpen, false);

    // Another key: the one before is worth nothing. Nor is one somebody made up.
    ada.do({ t: "key", on: true });
    assert.notEqual(key(), first);
    for (const bad of [first, `${ada.owner.id}.${"A".repeat(32)}`, `${ben.owner.id}.${key().split(".")[1]}`, "x", `${ben.owner.id}.`]) {
      const r = await d.call("see_room", {}, bad);
      assert.deepEqual([r.status, r.wrong], [200, true], bad.slice(0, 6));
      assert.match(r.text, /does not open a room any more/, "in words an assistant can pass on, and not as a way to sign in");
    }
    assert.ok(!(await d.call("see_room", {}, key())).wrong);
  } finally {
    await d.stop();
  }
});

test("guessing keys costs the streamer nothing, and only whoever guesses", { timeout: 30_000 }, async () => {
  const d = await door();
  try {
    const ada = await d.w.dens.of(await d.w.dens.guest());
    ada.join(page(), ada.id, "Ada", "");
    ada.do({ t: "key" });
    const key = d.w.store.key(ada.owner.id, d.w.store.room(ada.owner.id)!.salt);
    const guesses = [];
    for (let i = 0; i < 100; i++) guesses.push(await d.call("see_room", {}, `${ada.owner.id}.${String(i).padStart(32, "A")}`));
    assert.equal(guesses.filter((g) => /does not open/.test(g.text)).length, 90);
    assert.ok(/Too many/.test(guesses.at(-1)!.text));
    assert.ok(!(await d.call("see_room", {}, key)).wrong, "hers still works, even from the same address");
  } finally {
    await d.stop();
  }
});

test("a new link ends what the old one had waiting, and takes the mouse from it", { timeout: 30_000 }, async () => {
  const d = await door();
  try {
    const ada = await d.w.dens.of(await d.w.dens.guest());
    ada.join(page(), ada.id, "Ada", "");
    ada.do({ t: "key" });
    const key = d.w.store.key(ada.owner.id, d.w.store.room(ada.owner.id)!.salt);
    const line = (s: number) => ({ points: [[100, 100], [900, 500]], seconds: s });
    const playing = d.call("play", { strokes: [line(1.5), line(1.5)], watch_seconds: 0, keep_mouse: true }, key);
    await d.w.until("it plays", () => ada.room.turns.seat.state === "held");
    const later = [1, 2, 3, 4].map((n) => d.call("set_room", { challenge: `number ${n}` }, key));
    await new Promise((ok) => setTimeout(ok, 200));
    const tooMany = await d.call("set_room", { challenge: "one too many" }, key);
    assert.ok(tooMany.wrong && /One thing at a time/.test(tooMany.text), tooMany.text);
    ada.do({ t: "key", on: true });
    assert.notEqual(ada.room.turns.seat.state, "held");
    for (const r of [await playing, ...(await Promise.all(later))]) assert.ok(r.wrong && /replaced/.test(r.text), r.text);
    assert.equal(ada.about().goal, "");
    assert.ok(!ada.room.people.get(`ai:${ada.owner.id}`)?.pages.size, "it is not here any more");
    assert.ok(!ada.room.state().people.some((p) => p.name === "Assistant"));
  } finally {
    await d.stop();
  }
});

test("a new link takes a copy in a round from whoever had the old one, and stops what was waiting for the computer", { timeout: 30_000 }, async () => {
  const d = await door();
  try {
    const ada = await d.w.dens.of(await d.w.dens.guest());
    ada.join(page(), ada.id, "Ada", "");
    ada.do({ t: "key" });
    const key = () => d.w.store.key(ada.owner.id, d.w.store.room(ada.owner.id)!.salt);
    const me = `ai:${ada.owner.id}`;
    const seen = await d.call("see_room", {}, key());
    assert.ok(!/\/view\b/.test(seen.text) && !seen.text.includes(d.w.store.peek(ada.owner.id)), "the stream's link is not for assistants");
    await d.w.until("it is up", () => ada.room.state().up);
    await d.call("everyone_try", {}, key());
    const playing = d.call("play", { strokes: [{ points: [[100, 100], [900, 500]], seconds: 3 }], watch_seconds: 0 }, key());
    const n = () => ada.room.people.get(me)?.n;
    const has = () => ada.room.state().round!.places.some((p) => p.who && p.who === n());
    await d.w.until("it has a copy", () => has());
    ada.do({ t: "key", on: true });
    assert.ok(!has(), "at once, not when its stroke is over");
    await playing;
    await ada.room.pick(ada.id, 0);

    // The computer is not up, so the call waits for it. Meanwhile the link is replaced.
    const real = ada.room.state;
    ada.room.state = () => ({ ...real.call(ada.room), up: false });
    const late = d.call("set_room", { challenge: "too late" }, key());
    await new Promise((ok) => setTimeout(ok, 300));
    ada.do({ t: "key", on: true });
    ada.room.state = real;
    const r = await late;
    assert.ok(r.wrong && /replaced/.test(r.text), r.text);
    assert.equal(ada.about().goal, "");
  } finally {
    await d.stop();
  }
});

test("it runs a round and keeps the best of it", { timeout: 40_000 }, async () => {
  const d = await door();
  try {
    const { dens } = d.w;
    const ada = await dens.of(await dens.guest());
    const hers = page();
    ada.join(hers, ada.id, "Ada", "");
    ada.join(page(), "fan", undefined, "1.1.1.1");
    ada.do({ t: "key" });
    const key = hers.heard.map((s) => JSON.parse(s) as { t: string; key?: string }).findLast((m) => m.t === "key")!.key!;
    assert.ok((await d.call("keep_try", { number: 1 }, key)).wrong, "nothing to keep yet");
    const on = await d.call("everyone_try", {}, key);
    assert.ok(!on.wrong, on.text);
    const played = await d.call("play", { strokes: [{ points: [[10, 10], [50, 50]] }], watch_seconds: 0 }, key);
    assert.ok(!played.wrong, played.text);
    const tries = JSON.parse((await d.call("see_room", {}, key)).text).round.tries as { number: number; by: string }[];
    const mine = tries.find((t) => t.by === "Assistant");
    assert.ok(mine, JSON.stringify(tries));
    assert.ok((await d.call("keep_try", { number: 99 }, key)).wrong);
    const main = ada.room.state().main;
    assert.ok(!(await d.call("keep_try", { number: mine.number }, key)).wrong);
    await d.w.until("the round is over", () => !ada.room.inRound);
    assert.notEqual(ada.room.state().main, main);
  } finally {
    await d.stop();
  }
});
