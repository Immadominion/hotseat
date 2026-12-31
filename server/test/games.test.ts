/** The games, really played: loaded over the line, steered by a controller, copied in the middle of it. Skipped where they are not built. */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { Screen } from "../src/screen.ts";
import { FULL, TO_SEAT } from "../src/wire.ts";
import { wait } from "./person.ts";

process.env.HOTSEAT_GAMES_AT = "here";
const { game, GAMES } = await import("../src/games.ts");
const { virtax } = await import("./pretend.ts");
const built = existsSync(`${import.meta.dirname}/../../guest/arcade/.got/out/here`);
const skip = built ? false : "not built here: ops/games.sh";
const until = async (what: string, f: () => boolean, ms = 8_000, seen = () => "") => {
  for (const end = Date.now() + ms; !f(); await wait(20)) assert.ok(Date.now() < end, `waited for: ${what} ${seen()}`);
};
const pad = (s: Screen, port: number, mask: number) => s.send(TO_SEAT.pad, Buffer.of(1, 0, 0, 0, port, mask & 255, mask >> 8));

test("a cartridge is put in, played and copied as it is that instant", { skip, timeout: 60_000 }, async () => {
  const cloud = await virtax();
  const box = await cloud.start("x-arcade", "one");
  const s = new Screen(box.ip, game("ucity")!, box.port);
  const news: string[] = [];
  let sound = 0;
  let bytes = 0;
  s.on("news", (what, text) => news.push(`${what} ${text}`));
  s.on("sound", () => sound++);
  s.on("picture", (p) => p.layer === FULL && (bytes += p.data.length));
  try {
    await until("the game says it is on", () => news.includes("on ucity"));
    assert.ok(s.playing);
    await until("nearly a second of sound", () => sound > 40);
    await until("a real picture", () => bytes > 5_000);
    pad(s, 0, 1024), await wait(80), pad(s, 0, 0);
    const kept = await cloud.freeze(box);
    const copies = await Promise.all([1, 2, 3].map(() => cloud.copy(kept, "try")));
    const screens = copies.map((c) => new Screen(c.ip, game("ucity")!, c.port));
    const heard = screens.map((x) => {
      const h = { pictures: 0, news: 0 };
      x.on("picture", () => h.pictures++), x.on("news", () => h.news++);
      return h;
    });
    await until("every copy shows itself", () => heard.every((h) => h.pictures > 10), 20_000, () => JSON.stringify(heard));
    // It is the same game going on, not a new one: nobody had to be told what to play.
    assert.ok(screens.every((x) => x.playing) && heard.every((h) => h.news === 0));
    screens.forEach((x) => x.close());
    for (const c of copies) await cloud.drop(c);
    await cloud.forget(kept);
  } finally {
    s.close();
    await cloud.drop(box);
  }
});

test("a game somebody wrote comes over the line, hears who plays, and says who won", { skip, timeout: 30_000 }, async () => {
  const cloud = await virtax();
  const box = await cloud.start("x-arcade", "two");
  const code = `const g=hotseat.ctx;hotseat.on("join",p=>{hotseat.score(p,40+p.n)});let n=0;(function f(){g.fillStyle=hotseat.players[2].color;g.fillRect(0,0,1280,720);if(hotseat.players[2].hit.a){hotseat.win(2);if(++n==2)nope()}requestAnimationFrame(f)})();`;
  const s = new Screen(box.ip, { name: "Mine", hint: "", keys: true, with: ["pad"], players: 8, load: { cart: "id=mine\ncore=canvas\nfile=game.js", files: () => [{ name: "game.js", bytes: Buffer.from(code + "//" + "x".repeat(200_000)) }] } }, box.port);
  const news: string[] = [];
  s.on("news", (what, text) => news.push(`${what} ${text}`));
  try {
    await until("it is on", () => news.includes("on mine"));
    s.who(2, "#ff5136", true, "Zoe");
    await until("the points of whoever came", () => news.includes("score 2 42"));
    pad(s, 2, 16), await wait(60), pad(s, 2, 0);
    await until("who won", () => news.includes("win 2"));
    await wait(60), pad(s, 2, 16);
    await until("why it stopped", () => news.some((x) => x.startsWith("trouble") && x.includes("nope")));
  } finally {
    s.close();
    await cloud.drop(box);
  }
});

test("everybody's own finger and the streamer's note reach the game", { skip, timeout: 30_000 }, async () => {
  const cloud = await virtax();
  const box = await cloud.start("x-arcade", "three");
  const code = `let told="";hotseat.on("note",t=>{told=t});let was="";(function f(){hotseat.ctx.fillRect(0,0,1280,720);const p=hotseat.players;
    if(hotseat.note==="Draw my cat"&&told===hotseat.note&&p[1].hit.touch&&!p[5].touch)hotseat.score(1,Math.round(p[1].x+p[1].y));if(p[5].touch&&p[5].trail.length>1)hotseat.score(5,p[5].trail.length);if(p[1].here&&was==="down"&&!p[1].touch)hotseat.win(1);was=p[1].touch?"down":"up";requestAnimationFrame(f)})()`;
  const s = new Screen(box.ip, { name: "Mine", hint: "", keys: false, with: ["mouse"], players: 8, load: { cart: "id=mine\ncore=canvas\nfile=game.js", files: () => [{ name: "game.js", bytes: Buffer.from(code) }] } }, box.port);
  const news: string[] = [];
  s.on("news", (what, text) => news.push(`${what} ${text}`));
  const point = (n: number, x: number, y: number, on: boolean) => { const b = Buffer.alloc(10); (b[4] = n), (b[5] = on ? 1 : 0), b.writeUInt16LE(Math.round(x * 65535), 6), b.writeUInt16LE(Math.round(y * 65535), 8), s.send(TO_SEAT.point, b); };
  try {
    await until("it is on", () => news.includes("on mine"));
    s.note("Draw my cat");
    s.who(1, "#ff5136", true, "Zoe"), s.who(5, "#143cf0", true, "Noor");
    point(1, 0.5, 0.25, true);
    await until("where she pressed", () => news.includes("score 1 820"), 8_000, () => news.join());
    for (let i = 0; i < 40; i++) point(5, i / 40, 0.5, true);
    await until("everything his finger did in one frame", () => news.some((x) => /^score 5 ([2-9]|\d\d)/.test(x)), 8_000, () => news.join());
    point(1, 0.5, 0.25, false);
    await until("that she let go", () => news.includes("win 1"));
    assert.ok(!news.some((x) => x.startsWith("trouble")), news.join());
  } finally {
    s.close();
    await cloud.drop(box);
  }
});

test("every game on the wall says what it is, whose it is and how it is played", { skip }, () => {
  assert.ok(GAMES.size > 5);
  for (const g of GAMES.values()) {
    for (const k of ["name", "line", "kind", "by", "licence", "colour"] as const) assert.ok(g[k], `${g.id} has no ${k}`);
    assert.ok(g.line.length <= 44 && !/[\u2014\u2013]/.test(g.line + g.name), `${g.id}: ${g.line}`);
    assert.ok(/^#[0-9a-f]{6}$/i.test(g.colour), g.id);
  }
});
