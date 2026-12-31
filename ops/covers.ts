/** The pictures on the shelf: every one is the game itself, really played here, and nothing else.
 *    node ops/covers.ts [id ...]        after ops/games.sh and guest/arcade/build.sh
 *  Writes games/ID/play.mp4, a loop of some seconds without sound, and games/ID/cover.jpg, one frame of it. */
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const arcade = join(root, "guest/arcade");
const PEOPLE = ["Mia,ff4b3a", "Tobi,ffa800", "Ada,0e9f5b", "Jun,8a1e6b", "Leo,0892b0", "Zee,e83ca2", "Noor,143cf0", "Ife,1b2440"];
interface Take { from: number; to: number; cover: number; in?: string; crowd?: number; seed?: number; dice?: number }
/** What was pressed for each, frame by frame (60 a second). `crowd` lets that many people press this and that. */
export const TAKES: Record<string, Take> = JSON.parse(readFileSync(join(root, "ops/covers.json"), "utf8"));

/** Somebody holds a direction for a while, then another, and presses the button now and then. */
function crowd(n: number, most: number, seed: number): string {
  let s = seed;
  const any = (k: number) => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0), Math.floor((s / 2 ** 32) * k));
  const all = PEOPLE.slice(0, n).map((p, i) => `1:w${i}=${p}`);
  for (let i = 0; i < n; i++) for (let f = 20 + any(20); f < most; f += 14 + any(30)) all.push(`${f}:p${i}=${[1, 2, 4, 8, 5, 9, 6, 10][any(8)]! | (any(10) < 3 ? 16 : 0)}`);
  return all.join(" ");
}

function film(id: string, t: Take): Promise<string> {
  const folder = join(root, "games", id);
  const g = JSON.parse(readFileSync(join(folder, "game.json"), "utf8")) as { core: string; file?: string; players?: number; cart?: object };
  const dir = mkdtempSync(join(tmpdir(), "covers-"));
  const cart = join(dir, "cart");
  writeFileSync(cart, Object.entries({ id: "x", pace: 60, dice: t.dice, core: g.core, file: g.file, players: g.players, fonts: join(arcade, ".got/fonts"), ...g.cart }).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${v}`).join("\n"));
  const pipe = join(dir, "pipe");
  execFileSync("mkfifo", [pipe]);
  const raw = ["-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgr0", "-s", "1280x720", "-r", "30", "-i", pipe];
  const at = ((t.cover - t.from) / 2 / 30).toFixed(3);
  const encode = spawn("ffmpeg", [...raw,
    "-map", "0:v", "-vf", "scale=854:480:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "29", "-profile:v", "high", "-movflags", "+faststart", "-an", join(folder, "play.mp4"),
    "-map", "0:v", "-ss", at, "-frames:v", "1", "-vf", "scale=1024:576:flags=lanczos", "-q:v", "5", join(folder, "cover.jpg")], { stdio: ["ignore", "inherit", "inherit"] });
  const inputs = [t.in ?? "", t.crowd ? crowd(t.crowd, t.to, t.seed ?? 7) : ""].filter(Boolean).join(" ") || "1:m=0.5,0.5";
  const play = spawn(join(arcade, ".got/out/shot"), [cart, folder, join(arcade, ".got/cores"), join(dir, "x"), inputs, "1"], { env: { ...process.env, FILM: `${t.from}-${t.to}`, FILM_TO: pipe } });
  let told = "";
  play.stdout.on("data", (d) => (told += d));
  play.stderr.on("data", (d) => (told += d));
  play.on("exit", (c) => c && encode.kill());
  return new Promise((ok) => encode.on("close", (c) => (rmSync(dir, { recursive: true, force: true }), ok(`${id}: ${c === 0 ? "done" : "FAILED"}  ${told.trim()}`))));
}

const which = process.argv.slice(2);
const all = Object.entries(TAKES).filter(([id]) => (!which.length || which.includes(id)) && existsSync(join(root, "games", id, "game.json")));
// Three at a time: the rest of the computer has other things to do.
await Promise.all(Array.from({ length: 3 }, async () => {
  for (let x; (x = all.shift()); ) console.log(await film(...x));
}));
