import assert from "node:assert/strict";
import { test } from "node:test";

/** A page with nobody at it: enough of a browser for the line, and a clock we turn ourselves. */
let clock = 0;
let every: { fn: () => void; ms: number; at: number }[] = [];
const heard = new Map<string, () => void>();
const socks: Sock[] = [];
class Sock {
  static OPEN = 1;
  readyState = 0;
  said: string[] = [];
  onopen?: (() => void) | null;
  onclose?: ((e: { code: number }) => void) | null;
  onmessage?: ((e: { data: string }) => void) | null;
  constructor() {
    socks.push(this);
  }
  send(m: string): void {
    this.said.push(String(m));
    if (/"ping"/.test(String(m))) this.onmessage?.({ data: '{"t":"pong"}' });
  }
  close(): void {
    this.readyState = 3;
  }
}
const doc = { hidden: false, addEventListener: (x: string, fn: () => void) => heard.set(x, fn) };
const g = globalThis as Record<string, unknown>;
Object.assign(g, {
  WebSocket: Sock,
  document: doc,
  location: { pathname: "/", protocol: "http:", host: "here" },
  matchMedia: () => ({ matches: false }),
  sessionStorage: { getItem: () => null, setItem() {} },
  addEventListener: (x: string, fn: () => void) => heard.set(x, fn),
  setInterval: (fn: () => void, ms: number) => every.push({ fn, ms, at: clock + ms }),
  setTimeout: (fn: () => void, ms: number) => every.push({ fn, ms: 0, at: clock + ms }),
  clearTimeout: (n: number) => n && (every[n - 1]!.at = Infinity),
});
performance.now = () => clock;
const later = (ms: number) => {
  for (const end = clock + ms; ; ) {
    const next = every.reduce((a, b) => (b.at < a.at ? b : a));
    if (next.at > end) return void (clock = end);
    clock = next.at;
    next.at = next.ms ? clock + next.ms : Infinity;
    next.fn();
  }
};

test("a page nobody looks at or touches lets go of its line, and calls again for whoever comes back", async () => {
  const { Live } = await import("../../web/src/live.ts");
  const line: boolean[] = [];
  const live = new Live({ room() {}, picture() {}, hands() {}, removed() {}, said() {}, key() {}, look() {}, mine() {}, shelf() {}, won() {}, line: (up) => line.push(up) });
  const open = () => {
    const s = socks.at(-1)!;
    s.readyState = 1;
    s.onopen!();
    return s;
  };
  const room = (more: object = {}) => socks.at(-1)!.onmessage!({ data: JSON.stringify({ t: "room", main: 1, up: true, seat: { state: "free" }, line: [], people: [], waits: "", ...more }) });
  const up = () => socks.at(-1)!.readyState === 1;
  open();
  room();

  later(4 * 60_000);
  assert.ok(up(), "four minutes untouched");
  heard.get("pointermove")!();
  later(4 * 60_000);
  assert.ok(up(), "four more after a touch");
  later(62_000);
  assert.ok(!up() && live.resting, "five minutes untouched: it lets go");
  assert.equal(line.at(-1), false);
  const calls = socks.length;
  later(3_600_000);
  assert.equal(socks.length, calls, "and does not call by itself");

  heard.get("pointermove")!();
  assert.equal(socks.length, calls + 1, "the first move calls");
  heard.get("pointermove")!();
  assert.equal(socks.length, calls + 1, "once");
  open();
  assert.ok(!live.resting && line.at(-1));
  room();

  // Hidden, it waits a minute. While somebody plays, waits, tries or streams, it waits for that.
  doc.hidden = true;
  heard.get("visibilitychange")!();
  for (const more of [{ seat: { state: "held", who: 2, left: 9 } }, { line: [2] }, { round: { places: [] } }, { waits: "ada" }, { den: { air: "live" } }]) {
    room(more);
    later(30 * 60_000);
    assert.ok(up(), JSON.stringify(more));
  }
  room();
  later(50_000);
  assert.ok(up());
  later(12_000);
  assert.ok(!up() && live.resting, "a minute hidden with nothing going on");
  doc.hidden = false;
  heard.get("visibilitychange")!();
  open();
  room();

  // Back, and nobody answers: then we say that we are calling.
  later(6 * 60_000);
  assert.ok(live.resting);
  const said = line.length;
  heard.get("keydown")!();
  later(1_000);
  assert.ok(live.resting && line.length === said, "not at once");
  later(300);
  assert.ok(!live.resting && line.length === said + 1);

  // Nobody there and no server either: it stops calling too.
  later(7 * 60_000);
  const n = socks.length;
  later(3_600_000);
  assert.equal(socks.length, n);
});
