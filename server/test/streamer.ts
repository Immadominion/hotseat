/** A stand-in for the streamer's browser: a camera that flashes white for a tenth of a second every two seconds, and a
 *  microphone that beeps at that very moment. Packed as a browser would pack them, sent at the pace of a real one, over
 *  a line that holds some of them up. `fast` makes its clock run ahead by that many millionths, as real clocks do. */
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";

const LONG = 20; // seconds, then round again

function pictures(): Buffer[] {
  const f = `/tmp/streamer-${process.pid}.h264`;
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `testsrc2=size=480x480:rate=30:duration=${LONG}`, "-vf", "drawbox=enable='lt(mod(t,2),0.0999)':color=white:t=fill", "-c:v", "libx264", "-preset", "veryfast", "-tune", "zerolatency", "-g", "60", "-b:v", "900k", "-x264-params", "aud=1", "-pix_fmt", "yuv420p", "-f", "h264", f]);
  const b = readFileSync(f);
  rmSync(f);
  const cuts: number[] = [];
  for (let i = 0; i + 5 < b.length; i++) if (b[i] === 0 && b[i + 1] === 0 && b[i + 2] === 0 && b[i + 3] === 1 && (b[i + 4]! & 31) === 9) cuts.push(i);
  return cuts.map((c, i) => b.subarray(c, cuts[i + 1] ?? b.length));
}
function sounds(): Buffer[] {
  const f = `/tmp/streamer-${process.pid}.ogg`;
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `aevalsrc='if(lt(mod(t,2),0.1),0.5*sin(2*PI*1000*t),0)':s=48000:d=${LONG}`, "-ac", "2", "-c:a", "libopus", "-b:a", "96k", "-frame_duration", "20", "-application", "lowdelay", f]);
  const b = readFileSync(f);
  rmSync(f);
  const out: Buffer[] = [];
  let part: Buffer[] = [];
  for (let at = 0; at + 27 < b.length; ) {
    const n = b[at + 26]!;
    let p = at + 27 + n;
    for (let i = 0; i < n; i++) {
      const l = b[at + 27 + i]!;
      part.push(b.subarray(p, p + l));
      p += l;
      if (l < 255) (out.push(Buffer.concat(part)), (part = []));
    }
    at = p;
  }
  return out.slice(2); // after the two that only describe it
}

export function streamer(o: { face(at: Buffer, b: Buffer): void; voice(at: Buffer, b: Buffer): void; jitterMs?: number; fast?: number }): () => void {
  const v = pictures();
  const a = sounds();
  const t0 = performance.now();
  const born = 5_000_000_000n;
  const rate = 1 + (o.fast ?? 0) / 1e6;
  const stamp = (ms: number) => {
    const b = Buffer.alloc(8);
    b.writeBigInt64LE(born + BigInt(Math.round(ms * 1000)));
    return b;
  };
  let nv = 0;
  let na = 0;
  // One line, in order, sometimes slow: what is held up holds up all that is behind it.
  let free = 0;
  const line: { at: number; go: () => void }[] = [];
  const later = (go: () => void) => {
    free = Math.max(free, performance.now() + 40 + Math.random() * (o.jitterMs ?? 60) + (Math.random() < 0.01 ? 120 : 0));
    line.push({ at: free, go });
  };
  // libopus leads in with 312 samples that a player throws away; a browser's own packets carry the true time, so allow for it.
  const lead = 312 / 48;
  const clock = setInterval(() => {
    const mine = (performance.now() - t0) * rate;
    while ((nv * 1000) / 30 <= mine) {
      const i = nv++;
      later(() => o.face(stamp((i * 1000) / 30), v[i % v.length]!));
    }
    while (na * 20 <= mine) {
      const i = na++;
      later(() => o.voice(stamp(i * 20 - lead), a[i % (LONG * 50)] ?? a[0]!));
    }
    while (line.length && line[0]!.at <= performance.now()) line.shift()!.go();
  }, 5);
  return () => clearInterval(clock);
}
