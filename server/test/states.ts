/** Every state the stream can be in, one after the other, drawn by the real mixer into a file. Needs no computer.
 *    node test/states.ts OUT.flv [WxH] [face] [picture.png …]      one picture per copy; without any, a test card
 *  Prints when each state is in the file, so that a still can be taken of it. */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { Director, type Hand } from "../src/director.ts";
import { Mixer } from "../src/mixer.ts";
import type { Room } from "../src/room.ts";
import { COLOURS } from "../../web/src/colours.ts";

type State = ReturnType<Room["state"]>;
const [out = `${tmpdir()}/states.flv`, size = "1920x1080", ...rest] = process.argv.slice(2);
const [w, h] = size.split("x").map(Number) as [number, number];
const face = rest.includes("face");
const pictures = rest.filter((f) => existsSync(f));
rmSync(out, { force: true });

const key = (from: string[]): Buffer => {
  const f = `${tmpdir()}/state-${process.pid}.h264`;
  execFileSync("ffmpeg", ["-v", "error", "-y", ...from, "-frames:v", "1", "-vf", "scale=1280:720,format=yuv420p", "-colorspace", "bt470bg", "-c:v", "libx264", "-crf", "12", "-f", "h264", f]);
  const b = readFileSync(f);
  rmSync(f);
  return b;
};
const shots = pictures.length ? pictures.map((f) => key(["-i", f])) : [key(["-f", "lavfi", "-i", "smptehdbars=size=1280x720"])];
const person = key(["-f", "lavfi", "-i", "gradients=s=1280x720:c0=0x34465c:c1=0xc99a7a:x0=0:y0=0:x1=1280:y1=720"]);

const mixer = new Mixer({ w, h, fps: 30, kbps: 6000 }, out);
const director = new Director(w, h, "hotseat.example/mirabel");
director.face = face;
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const stamp = () => {
  const b = Buffer.alloc(8);
  b.writeBigInt64LE(BigInt(Math.round(performance.now() * 1000)));
  return b;
};
const NAMES = ["Mirabel", "Åsa Lindén", "Dewi", "sol_and_the_very_long_name_25", "Kwame", "Ines", "李小龙", "نور", "Tariq 🔥", "Lou", "Зоя"];
const people = NAMES.map((name, i) => ({ n: i + 1, name, colour: COLOURS[i % COLOURS.length]!.hex as string }));
const warm = (n: number) => ({ name: people[n - 1]!.name, colour: people[n - 1]!.colour });
const base = { t: "room", main: 1, up: true, size: { w: 1280, h: 720 }, program: { name: "Wet Paint" }, turn: 60_000, places: 8, seat: { state: "free" }, warm: warm(1), owner: 1, waits: "", line: [], people, round: undefined } as unknown as State;
const wall = (n: number, state: string, left: number, lost = 0) => ({ state, by: 1, left, of: state === "choosing" ? 60_000 : 180_000, places: Array.from({ length: n }, (_, i) => ({ n: i + 1, shown: i + 1 !== lost, state: i + 1 === lost ? "lost" : "live", sid: state === "freezing" ? 0 : 10 + i, who: i + 1 === lost || i === 6 ? 0 : i + 1 })) });
const at = (n: number, x: number, y: number, down = false): Hand => ({ n, x, y, here: true, down });

let hands: Hand[] = [];
const draw = setInterval(() => {
  if (hands.length) director.hands(hands);
  const f = director.frame();
  if (f) mixer.scene(f);
}, 1000 / 60);
const see = setInterval(() => {
  const s = stamp();
  shots.forEach((b, i) => mixer.picture(i ? 9 + i : 1, s, b));
  for (let i = shots.length; i < 9; i++) mixer.picture(9 + i, s, shots[i % shots.length]!);
  if (face) mixer.face(s, person);
}, 1000);
const t0 = performance.now();
async function show(name: string, s: Partial<Record<keyof State | "den", unknown>>, ms = 2500, move: Hand[] = []) {
  director.hear({ ...base, ...s } as State);
  hands = move;
  await wait(ms);
  console.log(`${((performance.now() - t0) / 1000 - 0.4).toFixed(1)} ${name}`);
}
const held = (who: number, left: number) => ({ seat: { state: "held", who, left }, warm: warm(who) });
const best = [["Dewi", 12_400], ["sol_and_the_very_long_name_25", 9_850], ["Lou", 700]].map(([name, points]) => ({ name, points, colour: people.find((p) => p.name === name)!.colour }));
const den = { name: "Mirabel", open: true, seat: true, goal: "Can you beat 12,400?" };
await wait(300);
await show("free", {});
await show("somebody-came", { people: [...people, { n: 30, name: "Femi", colour: COLOURS[5]!.hex }] }, 1500);
await show("held", { ...held(2, 52_000), best, den, line: [3, 5, 6, 7, 8] }, 2500, [at(2, 0.42, 0.5), at(3, 0.7, 0.3), at(5, 1.04, 0.9)]);
await show("called", { seat: { state: "called", who: 7, left: 10_000 }, best, den }, 1500);
await show("last-seconds", { ...held(3, 5_400), line: [4], best }, 2500, [at(3, 0.3, 0.6)]);
await show("pads-none", { pads: Array(8).fill(0) }, 1200);
await show("pads-five", { pads: [2, 0, 3, 9, 5, 0, 7, 0] }, 1500);
await show("pads-full", { pads: [2, 4, 3, 9, 5, 6, 7, 8], line: [10, 11], best }, 1500);
director.won(9);
await show("won", { pads: [2, 4, 3, 9, 5, 6, 7, 8], line: [10, 11] }, 1300);
await show("connecting", { up: false }, 1200);
await show("copies-freezing", { round: wall(6, "freezing", 0) }, 900);
await show("copies-6", { round: wall(6, "trying", 120_000) }, 2000, [at(1, 0.3, 0.4), at(2, 0.5, 0.5), at(3, 0.7, 0.8, true), at(4, 0.2, 0.7), at(5, 0.5, 0.2)]);
await show("copies-one-closed", { round: wall(6, "trying", 4_600, 2) }, 1500);
await show("choosing", { round: wall(6, "choosing", 40_000) }, 1500);
await show("kept", { main: 12, ...held(1, 60_000) }, 1500);
await show("copies-2", { main: 12, round: wall(2, "trying", 90_000) }, 1500);
await show("kept-again", { main: 11 }, 1200);
await show("copies-8", { main: 11, round: wall(8, "trying", 150_000) }, 2000);
await show("end", { main: 11 }, 1000);
clearInterval(draw), clearInterval(see);
mixer.stop();
mixer.on("over", () => process.exit(0));
