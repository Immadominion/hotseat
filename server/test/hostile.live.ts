/** Everything rude a page can send, while somebody else has an ordinary turn.
 *    node test/hostile.live.ts [server]       The server must stay up, and the turn must not notice. */
import { randomBytes } from "node:crypto";
import WebSocket from "ws";
import { Person, wait } from "./person.ts";

const HERE = process.argv[2] ?? "http://localhost:8080";
const WS = `${HERE.replace("http", "ws")}/live`;
const bad: string[] = [];
const check = (what: string, ok: boolean, more = "") => (console.log(`${ok ? "  ok " : "FAIL "} ${what}${more ? `  (${more})` : ""}`), ok || bad.push(what));
const started = (await (await fetch(`${HERE}/health`)).json()) as { up: boolean };
check("up to begin with", started.up);

const ada = new Person(WS);
await ada.until("a free seat", (r) => r.up && r.seat.state === "free", 70_000);
ada.say({ t: "grab" });
await ada.until("the call", (r) => r.seat.state === "called" && r.seat.who === ada.n);
ada.say({ t: "take" });
await ada.until("the seat", (r) => r.seat.state === "held" && r.seat.who === ada.n);
const main = ada.room!.main;

const rude = async (what: string, go: (ws: WebSocket) => void | Promise<void>, hello = true) => {
  const ws = new WebSocket(WS, { perMessageDeflate: false });
  await new Promise((ok) => (ws.on("open", ok), ws.on("error", ok)));
  ws.on("error", () => {});
  let code = 0;
  ws.on("close", (c) => (code = c));
  if (hello) ws.send(JSON.stringify({ t: "hello" })), await wait(60);
  try {
    await go(ws);
  } catch {}
  await wait(120);
  ws.terminate();
  check(what, ((await (await fetch(`${HERE}/health`)).json()) as { up: boolean }).up, code ? `closed ${code}` : "");
};

await rude("words that are not words", (ws) => ws.send("{{{"));
await rude("null", (ws) => ws.send("null"));
await rude("a list", (ws) => ws.send("[1,2,3]"));
await rude("a name from the insides", (ws) => ws.send(JSON.stringify({ t: "__proto__", n: "constructor", to: "toString" })));
await rude("every order there is, from nobody", (ws) => {
  for (const t of ["take", "leave", "everyone", "over", "live", "stop", "keep", "back"]) ws.send(JSON.stringify({ t, on: true, n: 1e308, to: "__proto__" }));
}, false);
await rude("every order there is, from a visitor", async (ws) => {
  for (const t of ["take", "everyone", "over", "live", "stop", "keep", "back", "seat", "out", "stays", "free", "cost", "run", "sit", "pick"]) for (const n of [0, -1, 1.5, 1e308, "1", null, {}, [1]]) (ws.send(JSON.stringify({ t, n, on: n, to: n })), await wait(8));
});
await rude("somebody else's place", (ws) => {
  for (let i = 0; i < 50; i++) ws.send(JSON.stringify({ t: "hello", id: ada.id }));
});
await rude("a room by a strange name", (ws) => ws.send(JSON.stringify({ t: "hello", room: "../../etc/passwd" })), false);
await rude("a room that is an object", (ws) => ws.send(JSON.stringify({ t: "hello", room: { toString: 1 }, id: { a: 1 }, small: "x" })), false);
await rude("bytes of every length and kind", async (ws) => {
  for (let type = 0; type < 256; type += 3) for (const n of [0, 1, 4, 5, 6, 8, 9, 10, 30]) ws.send(Buffer.concat([Buffer.from([type]), randomBytes(n)]));
});
await rude("a thousand inputs at once", (ws) => {
  for (let i = 0; i < 1000; i++) ws.send(Buffer.from([1, 0, 0, 0, 0, i & 255, 0x80, 0, 0x80]));
});
await rude("more than fits", (ws) => ws.send(randomBytes(100_000)));
await rude("the same in words", (ws) => ws.send(JSON.stringify({ t: "hello", id: "x".repeat(100_000) })));
await rude("the end in the middle", (ws) => (ws as unknown as { _socket: { destroy(): void } })._socket.destroy());

const post = (path: string, init: RequestInit) => fetch(HERE + path, { redirect: "manual", ...init }).then((r) => r.status, () => 0);
check("a page from elsewhere may not open a line", await new Promise<boolean>((ok) => {
  const ws = new WebSocket(WS, { origin: "https://evil.example" });
  ws.on("open", () => ok(false));
  ws.on("error", () => ok(true));
}));
check("nobody films without signing in", await new Promise<boolean>((ok) => {
  const ws = new WebSocket(`${HERE.replace("http", "ws")}/cam`, { origin: HERE });
  ws.on("open", () => ok(false));
  ws.on("error", () => ok(true));
}));
for (const p of ["/../../etc/passwd", "/%2e%2e/%2e%2e/hotseat.env", "/a/..%2f..%2f..%2fhotseat.env", "/%", "/%00", "/a/%ff", "//evil.example", "/twitch/events", "/.git/config"]) {
  const r = await fetch(HERE + p, { redirect: "manual" }).catch(() => undefined);
  const t = r ? await r.text() : "";
  check(`${p} gives nothing away`, !!r && r.status >= 300 && !/root:|VIRTAX|SECRET|\[core\]/.test(t), String(r?.status));
}
check("a post nobody asked for", (await post("/", { method: "POST", body: "x" })) === 405);
check("a huge message from Twitch is not read", [413, 303, 0].includes(await post("/twitch/events", { method: "POST", body: Buffer.alloc(3_000_000) })));

// Ada's own turn, through all of that.
ada.forgetDelays();
await ada.line([[0.2, 0.3], [0.6, 0.5]], 500);
await wait(500);
check("her turn went on", ada.room?.main === main && ada.room?.seat.who === ada.n && ada.delays.length > 5, `${ada.delays.length} answers`);
ada.say({ t: "leave" });
await wait(100);
ada.leave();
console.log(bad.length ? `${bad.length} did not hold:\n${bad.join("\n")}` : "all held");
process.exit(bad.length ? 1 : 0);
