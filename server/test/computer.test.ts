/** The program that runs on a streamer's computer (guest/arcade/computer.cpp), its two halves apart, and what happens when one is hurt. */
import assert from "node:assert/strict";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync } from "node:fs";
import { connect, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Cutter, FROM_SEAT, PART, TO_SEAT, toSeat } from "../src/wire.ts";

const GOT = `${import.meta.dirname}/../../guest/arcade/.got`;
const skip = !existsSync(`${GOT}/out/computer`) && "the games are not built here: run ops/games.sh";
let port = 21000 + (process.pid % 900) * 10;

class Line {
  hello: { loaded: boolean } | undefined;
  news: string[] = [];
  pictures = 0;
  whole = 0;
  sound = 0;
  gone = false;
  s: Socket;
  constructor(p: number) {
    const cut = new Cutter();
    const hears = (d: Buffer) => {
      for (const { type, body: b } of cut.feed(d))
        if (type === FROM_SEAT.hello) this.hello = JSON.parse(b.toString());
        else if (type === FROM_SEAT.news) this.news.push(b.toString());
        else if (type === FROM_SEAT.video) this.pictures++, (this.whole += b[1]!);
        else if (type === FROM_SEAT.sound) this.sound++;
    };
    this.s = connect(p, "127.0.0.1").on("data", hears).on("close", () => (this.gone = true)).on("error", () => (this.gone = true));
  }
  say(type: number, b: Uint8Array = Buffer.alloc(0)) {
    this.s.write(toSeat(type, b));
  }
  play(js: string) {
    const part = (n: number, b: string) => this.say(TO_SEAT.game, Buffer.concat([Buffer.of(n), Buffer.from(b)]));
    part(PART.words, "id=t\ncore=canvas\nfile=t.js");
    part(PART.file, "t.js"), part(PART.bytes, js), part(PART.go, "");
    this.say(TO_SEAT.layers, Buffer.of(1));
  }
}
const until = async (what: string, f: () => boolean, ms = 15_000) => {
  for (const end = Date.now() + ms; !f(); await new Promise((ok) => setTimeout(ok, 20))) assert.ok(Date.now() < end, `waited for: ${what}`);
};
function start(home = mkdtempSync(join(tmpdir(), "hotseat-c-"))) {
  const p = ++port;
  const c = spawn(`${GOT}/out/computer`, [String(p), `${GOT}/cores`, `${GOT}/fonts`], { stdio: ["ignore", "ignore", "ignore"], env: { ...process.env, SEAT_LOCAL: "yes", SEAT_HOME: home } });
  return { p, c, home };
}
const line = async (p: number) => {
  for (let i = 0; ; i++) {
    const l = new Line(p);
    await until("a line", () => l.gone || !!l.hello);
    if (l.hello) return l;
    assert.ok(i < 100, "it never picked up");
    await new Promise((ok) => setTimeout(ok, 50));
  }
};
const half = (c: ChildProcess) => Number(spawnSync("pgrep", ["-P", String(c.pid)]).stdout.toString().trim().split("\n")[0]);
const MOVES = `let x = 0; const c = document.querySelector("canvas").getContext("2d");
function f() { c.fillStyle = "#123"; c.fillRect(0, 0, 1280, 720); c.fillStyle = "#fa0"; c.fillRect(x = (x + 9) % 1200, 300, 80, 80); requestAnimationFrame(f); } f();`;

test("a game goes in over the line, plays while somebody has it, and is still there for the next one who calls", { skip, timeout: 40_000 }, async () => {
  const { p, c, home } = start();
  try {
    const a = await line(p);
    assert.equal(a.hello!.loaded, false);
    a.play(MOVES);
    await until("it is on", () => a.news.includes("on t"));
    await until("it moves", () => a.pictures > 20);
    assert.ok(a.whole >= 1);
    assert.deepEqual(readdirSync(home).sort(), [".went", "t.js"]);
    // Whoever calls next has the line, as after a copy, and the one before has none.
    const b = await line(p);
    await until("the old line is cut", () => a.gone);
    assert.equal(b.hello!.loaded, true);
    await until("it says what is on", () => b.news.includes("on t"));
    b.say(TO_SEAT.layers, Buffer.of(3));
    await until("pictures", () => b.pictures > 10 && b.whole >= 2);
    b.say(TO_SEAT.game, Buffer.alloc(70_000));
    await until("what is not from us ends the line", () => b.gone);
    assert.equal(c.exitCode, null, "and nothing else");
  } finally {
    c.kill();
  }
});

test("a game that takes its half down is given once more, and after that it stays down until somebody puts it on by hand", { skip, timeout: 60_000 }, async () => {
  const first = start();
  const home = first.home;
  let now = first;
  try {
    for (const time of [1, 2, 3]) {
      const l = await line(now.p);
      assert.equal(l.hello!.loaded, false);
      l.play(MOVES);
      if (time === 3) {
        await until("it is refused", () => l.news.includes("trouble it stopped twice"));
        l.play(MOVES);
        await until("by hand it goes on", () => l.news.includes("on t"));
        break;
      }
      await until("it is on", () => l.news.includes("on t"));
      process.kill(half(now.c), "SIGKILL");
      await until("both halves end", () => now.c.exitCode !== null);
      now = start(home);
    }
  } finally {
    now.c.kill();
  }
});
