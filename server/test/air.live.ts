/** Puts a real computer on the air, to a real receiver on this machine, and measures what arrives.
 *    node test/air.live.ts [seconds] [WxH] [fast]      leaves /tmp/air.flv
 *  A stand-in streamer sends a face and a voice. People take turns and draw; one round of Everyone try is played. */
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { Places, virtax } from "../src/cloud.ts";
import { config } from "../src/config.ts";
import { OnAir } from "../src/onair.ts";
import { Room, type Page } from "../src/room.ts";
import { game } from "../src/games.ts";
import { streamer } from "./streamer.ts";
import { TO_SEAT } from "../src/wire.ts";

const secs = Number(process.argv[2] ?? 30);
const [w, h] = (process.argv[3] ?? "1920x1080").split("x").map(Number) as [number, number];
const fast = Number(process.argv[4] ?? 0);
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const log = (s: string) => console.log(s);

const receiver = spawn("ffmpeg", ["-v", "error", "-y", "-listen", "1", "-i", "rtmp://127.0.0.1:19350/live/test", "-c", "copy", "/tmp/air.flv"], { stdio: ["ignore", "ignore", "inherit"] });
const cloud = await virtax({ cpus: config.cpus, memory: config.memoryMiB * 1024 * 1024, disk: config.disk, spare: config.spareGiB * 1024 ** 3 });
const fresh = await cloud.findMoment("fresh");
if (!fresh) throw new Error("start the server once first");
const owner = randomUUID();
const room = new Room({ tag: "airtest", cloud, fresh, program: game("drop")!, owner, rules: { turnMs: 12_000 }, tryMs: 10_000, most: 4, places: new Places(4), log });
await room.open();
const page = (): Page => ({ text() {}, bytes() {}, waiting: () => 0, close() {} });
const people = [owner, randomUUID(), randomUUID(), randomUUID()];
people.forEach((p, i) => room.join(page(), p, i === 0 ? "Mirabel" : undefined));

const air = new OnAir(room, { w, h, fps: 30, kbps: h > 720 ? 6000 : 3500 }, "rtmp://127.0.0.1:19350/live/test", "hotseat.example/mirabel");
air.on("live", () => log("on the air"));
air.on("down", (why) => log(`down: ${why}`));
const done = streamer({ face: (at, b) => air.face(at, b), voice: (at, b) => air.voice(at, b), fast });

const move = (who: string, x: number, y: number, down = false) => {
  const b = Buffer.alloc(6);
  b[0] = 9;
  b.writeInt16LE(Math.round(x * 8192), 1);
  b.writeInt16LE(Math.round(y * 8192), 3);
  b[5] = down ? 1 : 0;
  room.input(who, b);
  const m = Buffer.alloc(9);
  m[0] = TO_SEAT.move;
  m.writeUInt16LE(Math.round(Math.min(1, Math.max(0, x)) * 65535), 5);
  m.writeUInt16LE(Math.round(Math.min(1, Math.max(0, y)) * 65535), 7);
  room.input(who, m);
};
const button = (who: string, down: boolean) => {
  const b = Buffer.alloc(7);
  b[0] = TO_SEAT.button;
  b[5] = 1;
  b[6] = down ? 1 : 0;
  room.input(who, b);
};
async function stroke(who: string, x0: number, y0: number, x1: number, y1: number, ms = 700) {
  move(who, x0, y0);
  button(who, true);
  for (let i = 0; i <= 20; i++) (move(who, x0 + ((x1 - x0) * i) / 20, y0 + ((y1 - y0) * i) / 20 + Math.sin(i / 3) * 0.01, true), await wait(ms / 20));
  button(who, false);
  move(who, x1, y1);
}
const drift = setInterval(() => people.slice(2).forEach((p, i) => room.turns.seat.state !== "free" && move(p, 0.5 + Math.sin(Date.now() / 900 + i * 2) * 0.75, 0.5 + Math.cos(Date.now() / 1300 + i) * 0.6)), 50);

const cpu = () => {
  const f = readFileSync(`/proc/${air.pid}/stat`, "utf8").split(") ")[1]!.split(" ");
  return (Number(f[11]) + Number(f[12])) / 100;
};
const cpu0 = cpu();
const cpuAt = Date.now();
const worst = { ms: 0, typical: [] as number[], waiting: 0 };
const watch = setInterval(() => {
  const p = air.pulse;
  if (!p) return;
  if (p.at > 2) worst.ms = Math.max(worst.ms, p.worst);
  if (p.at > 2 && p.worst > 50) log(`slow at ${p.at} s: ${p.worst} ms`);
  worst.typical.push(p.ms);
  worst.waiting = Math.max(worst.waiting, p.waiting);
}, 1000);

const end = Date.now() + secs * 1000;
const [me, a, b] = people as [string, string, string, string];
const turn = async (who: string) => {
  room.turns.ask({ id: randomUUID(), person: who, source: "free" });
  await wait(1200);
  room.turns.take(who);
};
await wait(3000);
await turn(a);
await stroke(a, 0.2, 0.55, 0.5, 0.75);
await wait(1500);
await stroke(a, 0.3, 0.2, 0.6, 0.35);
room.turns.leave(a);
if (secs >= 25) {
  await turn(me);
  await wait(800);
  await room.everyone(me);
  room.sit(a, 2), room.sit(b, 3), room.sit(people[3]!, 4);
  await Promise.all([stroke(me, 0.15, 0.4, 0.5, 0.7), stroke(a, 0.3, 0.3, 0.7, 0.5), stroke(b, 0.2, 0.7, 0.8, 0.6), stroke(people[3]!, 0.4, 0.2, 0.5, 0.6)]);
  await wait(3500);
  await room.pick(me, 3);
}
while (Date.now() < end) {
  await wait(1000);
  if (Date.now() < end - 4000) {
    await turn(b);
    await stroke(b, Math.random(), 0.3, Math.random(), 0.7);
    room.turns.leave(b);
  }
}
done();
clearInterval(drift), clearInterval(watch);
const p = air.pulse!;
log(`the mixer used ${((cpu() - cpu0) / ((Date.now() - cpuAt) / 1000)).toFixed(2)} cores`);
await air.stop();
log(JSON.stringify(p));
worst.typical.sort((x, y) => x - y);
log(`a frame takes ${worst.typical[worst.typical.length >> 1]} ms, ${worst.ms} at worst; ${worst.waiting} KB waiting at most; ${p.skipped} of ${p.frames} frames skipped; dialled ${p.dials}`);
await new Promise((ok) => (receiver.exitCode !== null ? ok(0) : receiver.once("exit", ok)));
room.close();
await cloud.drop((await cloud.find("airtest"))!);
process.exit(0);
