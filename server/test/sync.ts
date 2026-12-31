/** Reads a recording of the stand-in streamer and says how far each beep is from its flash.   node test/sync.ts FILE */
import { spawn } from "node:child_process";

const file = process.argv[2] ?? "/tmp/air.flv";
function run(args: string[]): Promise<Buffer> {
  return new Promise((ok) => {
    const c = spawn("ffmpeg", ["-v", "error", "-i", file, ...args, "-"], { stdio: ["ignore", "pipe", "inherit"] });
    const parts: Buffer[] = [];
    c.stdout.on("data", (b: Buffer) => parts.push(b)).on("end", () => ok(Buffer.concat(parts)));
  });
}
// Both on the file's own clock, holes filled, so that a sample's place is its time.
const FPS = 60;
const [v, a] = await Promise.all([
  run(["-an", "-vf", `fps=${FPS}:start_time=0,crop=ih*0.2:ih*0.2:iw-ih*0.288:ih*0.708,scale=1:1:flags=area,format=gray`, "-f", "rawvideo"]),
  run(["-vn", "-af", "aresample=async=1:first_pts=0,pan=mono|c0=c0,bandpass=f=1000:width_type=h:w=300", "-ar", "48000", "-f", "s16le"]),
]);
const flashes: number[] = [];
for (let i = 1; i < v.length; i++) if (v[i]! > 215 && v[i - 1]! <= 215) flashes.push(i / FPS);
const beeps: number[] = [];
let quiet = 0;
for (let i = 0; i + 1 < a.length; i += 2) {
  const s = Math.abs(a.readInt16LE(i));
  if (s > 4000) {
    if (quiet > 24000) beeps.push(i / 2 / 48000);
    quiet = 0;
  } else quiet++;
}
const off = flashes.flatMap((f) => {
  const b = beeps.reduce((x, y) => (Math.abs(y - f) < Math.abs(x - f) ? y : x), 1e9);
  return Math.abs(b - f) < 0.9 ? [{ f, ms: (b - f) * 1000 }] : [];
});
const sorted = off.map((o) => o.ms).sort((x, y) => x - y);
const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]?.toFixed(0);
console.log(`${flashes.length} flashes, ${beeps.length} beeps, ${off.length} pairs. Beep after flash: middle ${at(0.5)} ms, from ${at(0)} to ${at(1)} ms`);
for (let i = 0; i < off.length; i += Math.max(1, Math.floor(off.length / 10))) console.log(`  at ${off[i]!.f.toFixed(0)} s: ${off[i]!.ms.toFixed(0)} ms`);
