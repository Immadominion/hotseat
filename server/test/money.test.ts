import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { keccak, Pay, wallet, type Asked } from "../src/pay.ts";
import { ours, reach, read } from "../src/ways.ts";
import { page, said, world } from "./world.ts";
import { wait } from "./person.ts";

// After world.ts, or the real mixer would be loaded.
const { Assistants } = await import("../src/assistant.ts");
const { Store } = await import("../src/store.ts");

/** Somebody who checks and moves payments, and here moves nothing. */
const till = { verify: { isValid: true } as object, settle: { success: true, transaction: "0xabc" } as object, seen: [] as { at: string; body: { paymentRequirements: { payTo: string; amount: string } } }[], slow: 0, down: false };
const facilitator = createServer(async (req, res) => {
  const parts: Buffer[] = [];
  for await (const b of req) parts.push(b as Buffer);
  const at = req.url!.slice(1) as "verify" | "settle";
  till.seen.push({ at, body: JSON.parse(Buffer.concat(parts).toString()) });
  if (till.slow) await wait(till.slow);
  if (till.down && at === "settle") return void req.socket.destroy();
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify(till[at]));
});
const PAYEE = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";
const signed = (asked: Asked, change: object = {}) => ({
  x402Version: 2, accepted: asked.accepts[0],
  payload: { signature: "0x00", authorization: { from: `0x${randomBytes(20).toString("hex")}`, to: asked.accepts[0]!.payTo, value: asked.accepts[0]!.amount, validAfter: "0", validBefore: "9999999999", nonce: `0x${randomBytes(32).toString("hex")}`, ...change } },
});
let w: Awaited<ReturnType<typeof world>>;
before(async () => {
  await new Promise<void>((ok) => facilitator.listen(0, "127.0.0.1", ok));
  w = await world(12, true, new Pay("base", `http://127.0.0.1:${(facilitator.address() as AddressInfo).port}/`));
});
after(async () => (await w.stop(), facilitator.close(), facilitator.closeAllConnections()));

/** A room where a turn costs a dollar, with its owner in it. */
async function shop(login: string) {
  const den = await w.streamer(login);
  const own = page();
  den.join(own, den.id, login, "");
  await w.until("the computer", () => den.room.state().up);
  den.do({ t: "price", n: 100, to: PAYEE.toLowerCase() });
  await w.until("the price", () => den.price?.cents === 100);
  return { den, own };
}

test("no real money until whoever runs it says yes", () => {
  const look = (pay?: string) => {
    const { HOTSEAT_PAY: _, HOTSEAT_PAY_NET: __, HOTSEAT_PAY_TO: ___, ...env } = process.env;
    const ask = `import(${JSON.stringify(new URL("../src/config.ts", import.meta.url).href)}).then((m) => console.log(m.config.pay?.net ?? "off"))`;
    return execFileSync(process.execPath, ["-e", ask], { env: pay === undefined ? env : { ...env, HOTSEAT_PAY: pay }, encoding: "utf8" }).trim();
  };
  assert.deepEqual([look(), look(""), look("no"), look("true"), look("yes")], ["off", "off", "off", "off", "base"]);
});

test("an address with a wrong letter in it is no address", () => {
  assert.equal(keccak("abc"), "4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45");
  assert.equal(wallet(PAYEE), PAYEE);
  assert.equal(wallet(` ${PAYEE.toLowerCase()} `), PAYEE);
  assert.equal(wallet(PAYEE.replace("A", "a")), undefined);
  for (const x of ["", "0x0", `0x${"0".repeat(40)}`, `${PAYEE}1`]) assert.equal(wallet(x), undefined);
});

test("a turn paid for from a wallet: the bill, the money to the streamer, the turn", async () => {
  const { den, own } = await shop("shop1");
  const bill = den.bill()!;
  assert.deepEqual([bill.accepts[0]!.amount, bill.accepts[0]!.payTo, bill.accepts[0]!.network], ["1000000", PAYEE, "eip155:8453"]);
  const me = randomUUID();
  den.join(page(), me, undefined, "9.9.9.9");
  den.grab(me);
  assert.equal(den.room.state().seat.state, "free"); // nobody plays for nothing here
  const pay = signed(bill);
  assert.equal((await den.paid(me, "Ada", pay)).tx, "0xabc");
  assert.equal(den.room.state().seat.state, "called");
  assert.equal(den.room.turns.take(me), true);
  await assert.rejects(den.paid(me, "Ada", pay), /used already/);
  assert.deepEqual(till.seen.at(-1)!.body.paymentRequirements.payTo, PAYEE);
  den.room.leave(me);
  assert.equal(w.store.owed("waiting", den.owner.id).length, 0);
  assert.ok(own.heard.some((s) => s.includes('"cents":100,"turns":1')));
});

test("what was not signed for this turn is not taken, and nothing moves", async () => {
  const { den } = await shop("shop2");
  const me = randomUUID();
  den.join(page(), me, undefined, "9.9.9.8");
  const bill = den.bill()!;
  const n = till.seen.filter((x) => x.at === "settle").length;
  for (const x of [undefined, 5, "nonsense", {}, signed(bill, { value: "1" }), signed(bill, { to: `0x${"1".repeat(40)}` }), signed(bill, { nonce: "0x1" })]) await assert.rejects(den.paid(me, "Ada", x), { status: 402 });
  till.verify = { isValid: false, invalidReason: "insufficient_funds" };
  await assert.rejects(den.paid(me, "Ada", signed(bill)), /not enough USDC/);
  till.verify = { isValid: true };
  assert.equal(till.seen.filter((x) => x.at === "settle").length, n);
  // Said no at the last step: no turn, and the same signature may be tried again.
  till.settle = { success: false, errorReason: "expired" };
  const p = signed(bill);
  await assert.rejects(den.paid(me, "Ada", p), /too long/);
  assert.equal(den.room.owed(me), 0);
  till.settle = { success: true, transaction: "0xdef" };
  assert.equal((await den.paid(me, "Ada", p)).tx, "0xdef");
  // Shut while the streamer plays: refused before any money moves.
  den.do({ t: "seat", on: false });
  await assert.rejects(den.paid(randomUUID(), "Ben", signed(bill)), /streamer is playing/);
});

test("a payment nobody can confirm still is a turn, and one sent twice at once is one turn", async () => {
  const { den } = await shop("shop3");
  const me = randomUUID();
  den.join(page(), me, undefined, "9.9.9.7");
  till.down = true;
  assert.equal((await den.paid(me, "Ada", signed(den.bill()!))).tx, "");
  till.down = false;
  assert.equal(den.room.owed(me), 1);
  till.slow = 150;
  const p = signed(den.bill()!);
  const two = await Promise.allSettled([den.paid(me, "Ada", p), den.paid(me, "Ada", p)]);
  till.slow = 0;
  assert.deepEqual(two.map((x) => x.status).sort(), ["fulfilled", "rejected"]);
  assert.equal(den.room.owed(me), 2);
  await assert.rejects(den.paid(me, "Ada", signed(den.bill()!)), /turns waiting/);
});

test("whoever paid and had to go finds the turn when they are back", async () => {
  const { den } = await shop("shop4");
  const me = randomUUID();
  const p = page();
  den.join(p, me, undefined, "9.9.9.6");
  await den.paid(me, "Ada", signed(den.bill()!));
  den.room.clear();
  assert.equal(den.room.owed(me), 0);
  assert.equal(w.store.owed("waiting", den.owner.id).length, 1);
  await w.until("their turn again", () => den.room.owed(me) === 1);
});

test("a turn paid for somebody else is theirs once, by the word in the link and nothing else", async () => {
  const { den } = await shop("shop6");
  const word = randomBytes(24).toString("base64url");
  await den.paid(Store.gift(word), "A player", signed(den.bill()!));
  assert.equal(den.room.line.length, 0); // nobody has come for it yet
  const [first, second, thief] = [randomUUID(), randomUUID(), randomUUID()];
  den.join(page(), thief, undefined, "9.9.8.1", false, "x".repeat(32));
  den.join(page(), first, undefined, "9.9.8.3", false, word);
  den.join(page(), second, undefined, "9.9.8.4", false, word);
  assert.equal(den.room.state().seat.state, "called");
  assert.equal(den.room.turns.take(first), true);
  assert.deepEqual([second, thief].map((x) => den.room.owed(x)), [0, 0]);
});

test("an AI agent plays in a streamer's room: it is told the price, pays, and plays", async () => {
  const { den } = await shop("shop5");
  const helpers = new Assistants({ house: den.room, den: async () => undefined, room: async (l) => (l === "shop5" ? den : undefined), ours: () => true, log: () => {} });
  const server = createServer((req, res) => void helpers.answer(req, res, undefined, "5.5.5.5", req.url!.slice(1))).listen(0, "127.0.0.1");
  await new Promise((ok) => server.once("listening", ok));
  const call = async (name: string, args: object = {}, meta?: object, at = "shop5") =>
    (await (await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/${at}`, { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args, ...(meta ? { _meta: meta } : {}) } }) })).json()) as { error?: object; result: { isError: boolean; structuredContent?: Asked; content: { type: string; text: string }[]; _meta?: Record<string, { transaction: string }> } };
  assert.equal((await call("see_room", {}, undefined, "nobody")).result.isError, true);
  assert.match((await call("see_room")).result.content[0]!.text, /1\.00 US dollars/);
  assert.equal((await call("everyone_try")).result.isError, true); // it is a viewer, not the streamer
  const strokes = { strokes: [{ points: [[100, 100], [200, 200]] }], watch_seconds: 0 };
  const bill = (await call("play", strokes)).result;
  assert.equal(bill.isError, true);
  assert.equal(bill.structuredContent!.accepts[0]!.payTo, PAYEE);
  assert.deepEqual(JSON.parse(bill.content[0]!.text), bill.structuredContent);
  const played = (await call("play", strokes, { "x402/payment": signed(bill.structuredContent!) })).result;
  assert.equal(played.isError, false, JSON.stringify(played).slice(0, 300));
  assert.equal(played._meta!["x402/payment-response"]!.transaction, "0xdef");
  assert.equal((await call("play", strokes)).result.isError, false); // the rest of the minute is theirs
  helpers.close();
  server.close();
  server.closeAllConnections();
});

test("a stream key is read however it was pasted, kept sealed, and never sent into our own house", async () => {
  const to = "rtmp://va.pscp.tv:80/x";
  assert.deepEqual(read("x", ` ${to}/ `, " key-123 "), { to, key: "key-123" });
  assert.deepEqual(read("x", "", `${to}/key-123`), { to, key: "key-123" });
  assert.equal(read("youtube", "", "abcd-efgh").to, "rtmp://a.rtmp.youtube.com/live2");
  for (const [k, a, b] of [["x", "", "abcd"], ["other", "https://x.com", "abcd"], ["x", to, ""], ["x", to, "a b"], ["x", to, "a\nb-c"]] as const) assert.throws(() => read(k, a, b), { status: 400 });
  for (const ip of ["127.0.0.1", "10.1.2.3", "192.168.1.1", "169.254.169.254", "::1", "::ffff:10.0.0.1", "fd00::1", "100.100.1.1"]) assert.equal(ours(ip), true, ip);
  for (const ip of ["1.1.1.1", "2606:4700::1111"]) assert.equal(ours(ip), false, ip);
  await assert.rejects(reach({ to: "rtmp://localhost/live", key: "abcd" }), { status: 400 });
  await assert.rejects(reach({ to: "rtmp://[::1]/live", key: "abcd" }), { status: 400 });
  const den = await w.streamer("caster");
  const own = page();
  den.join(own, den.id, "caster", "");
  den.do({ t: "way", to: "x", at: "rtmp://1.1.1.1/x", key: "very-secret-key" });
  await w.until("the key to be kept", () => own.heard.some((s) => s.includes('"ways":["x"]')));
  assert.equal(own.heard.some((s) => s.includes("very-secret-key")), false);
  assert.equal(w.store.way(den.owner.id, "x")!.key, "very-secret-key");
  await w.until("the computer", () => den.room.state().up);
  den.do({ t: "live", to: "x" });
  await w.until("the air", () => den.live);
  assert.equal(den.about().way, "x");
  den.do({ t: "stop" });
  await w.until("off the air", () => !den.live);
  den.do({ t: "live", to: "kick" });
  await w.until("being told", () => said(own).some((s) => /stream key Kick gave you/.test(s)));
  den.do({ t: "forget", to: "x" });
  assert.equal(w.store.way(den.owner.id, "x"), undefined);
});

test("the streamer says who is next", async () => {
  const den = await w.streamer("chooser");
  den.join(page(), den.id, "chooser", "");
  await w.until("the computer", () => den.room.state().up);
  const ids = [randomUUID(), randomUUID(), randomUUID()];
  for (const [i, id] of ids.entries()) den.join(page(), id, undefined, `8.8.8.${i}`), i < 2 && den.grab(id);
  den.room.turns.take(ids[0]!);
  den.do({ t: "next", n: den.room.people.get(ids[2]!)!.n });
  assert.deepEqual(den.room.line.map((t) => t.person), [ids[2], ids[1]]);
});
