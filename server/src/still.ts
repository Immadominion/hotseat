/** What a computer shows right now, as an ordinary picture. */
import { spawn } from "node:child_process";
import type { Page, Room } from "./room.ts";
import { TO_WEB } from "./wire.ts";

const LATE_MS = 4_000;
const BIG = 3_000_000;
/** Pictures being made at once, over every room. */
const AT_ONCE = 3;
let making = 0;
const queue: (() => void)[] = [];

/** One whole H.264 picture in, one JPEG out. What it was made of came from a computer that others use, so it gets no more than it needs. */
async function jpeg(h264: Buffer): Promise<Buffer> {
  if (making >= AT_ONCE) await new Promise<void>((ok) => queue.push(ok));
  making++;
  try {
    return await new Promise((ok, no) => {
      const p = spawn("ffmpeg", ["-v", "error", "-threads", "1", "-protocol_whitelist", "pipe", "-f", "h264", "-i", "pipe:0", "-frames:v", "1", "-f", "image2pipe", "-c:v", "mjpeg", "-q:v", "4", "pipe:1"], { stdio: ["pipe", "pipe", "ignore"], env: { PATH: process.env.PATH ?? "" } });
      const late = setTimeout(() => p.kill("SIGKILL"), LATE_MS);
      const out: Buffer[] = [];
      let size = 0;
      p.stdout.on("data", (b: Buffer) => ((size += b.length) > BIG ? p.kill("SIGKILL") : out.push(b)));
      p.stdin.on("error", () => {});
      p.on("error", () => (clearTimeout(late), no(new Error("no picture"))));
      p.on("close", (code) => (clearTimeout(late), code === 0 && size ? ok(Buffer.concat(out)) : no(new Error("no picture"))));
      p.stdin.end(h264);
    });
  } finally {
    making--;
    queue.shift()?.();
  }
}

/** The screens somebody may see, by number, as pictures. Whoever `id` is, they are shown exactly what a page of theirs would be shown. */
export async function stills(room: Room, id: string, quiet: boolean, sids: number[]): Promise<Map<number, Buffer>> {
  const got = new Map<number, Buffer>();
  if (!sids.length) return got;
  let done = () => {};
  const all = new Promise<void>((ok) => (done = ok));
  const page: Page = {
    text: () => {},
    waiting: () => 0,
    close: () => done(),
    bytes(b) {
      if (b[0] !== TO_WEB.video || b[4] !== 1 || b.length > BIG) return;
      const sid = b.readUInt16LE(1);
      if (!sids.includes(sid)) return;
      got.set(sid, Buffer.from(b.subarray(9)));
      if (got.size === sids.length) done();
    },
  };
  if (typeof room.join(page, id, undefined, "", quiet) === "string") return got;
  const late = setTimeout(done, 2_500);
  await all;
  clearTimeout(late);
  room.left(page, id);
  const made = await Promise.all([...got].map(async ([sid, b]) => [sid, await jpeg(b).catch(() => undefined)] as const));
  return new Map(made.flatMap(([sid, b]) => (b ? [[sid, b] as const] : [])));
}
