/** Computers that are programs on this one, and streams that go nowhere: see local.ts. */
import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { existsSync, mkdtempSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Gone, type Box, type Cloud, type Moment } from "../src/cloud.ts";
import type { Pulse } from "../src/mixer.ts";

export { Full, Gone, Places } from "../src/cloud.ts";

const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const GOT = `${import.meta.dirname}/../../guest/arcade/.got`;
const HERE = `${GOT}/out/here`;
/** HOTSEAT_HALVES=yes: the very program that runs on a computer in the cloud (guest/arcade/computer.cpp), its two halves apart as they
 *  are there. It cannot be copied here, so a copy is a new one: enough for everything but "Everyone try". */
const HALVES = process.env.HOTSEAT_HALVES === "yes";
let port = 17000 + (process.pid % 1000) * 20;

/** guest/arcade/here.cpp: a computer, and the line on which it is told to split in two. */
interface Computer extends Box {
  back: number;
  pid: number;
  tag: string;
}
let n = 0;
const read = (s: string, tag: string): Computer => {
  const [port, back, pid] = s.trim().split(" ").map(Number) as [number, number, number];
  return { id: `here-${++n}`, ip: "127.0.0.1", port, back, pid, tag };
};
/** One that has just opened. All of its copies end when this process does. */
async function open(tag: string): Promise<Computer> {
  if (!existsSync(HERE)) throw new Error("The games are not built for this computer yet: run ops/games.sh");
  if (HALVES) {
    const p = ++port, home = mkdtempSync(join(tmpdir(), "hotseat-half-"));
    const c = spawn(`${GOT}/out/computer`, [String(p), `${GOT}/cores`, `${GOT}/fonts`], { stdio: "inherit", env: { ...process.env, SEAT_LOCAL: "yes", SEAT_HOME: home } });
    process.once("exit", () => c.kill());
    await wait(300);
    return { id: `here-${++n}`, ip: "127.0.0.1", port: p, back: 0, pid: c.pid!, tag };
  }
  const c = spawn(HERE, [`${GOT}/cores`, `${GOT}/fonts`], { stdio: ["pipe", "pipe", "inherit"] });
  return read(await new Promise<string>((ok, no) => (c.stdout.once("data", (d) => ok(String(d))), c.once("error", no), c.once("exit", (code) => no(new Error(`it did not start (${code})`))))), tag);
}
/** The same as this one, this very instant: running, or standing still. */
const split = (from: Computer, how: "r" | "s", tag: string) => HALVES ? open(tag) :
  new Promise<Computer>((ok, no) => {
    const s = connect(from.back, "127.0.0.1", () => s.write(how));
    s.setTimeout(3_000, () => s.destroy(new Error("it did not split")));
    s.once("data", (d) => (s.destroy(), ok(read(String(d), tag)))).once("error", no);
  });
const end = (c: Computer | undefined) => {
  try {
    if (c) process.kill(c.pid);
  } catch {} // gone already
};

export async function virtax(): Promise<Cloud> {
  const on = new Map<string, Computer>();
  const moments = new Map<string, Computer>();
  const put = (c: Computer) => (on.set(c.id, c), c);
  return {
    roomy: async () => {},
    disk: async (name) => {
      if (!name.endsWith("-arcade")) throw new Error(`${name}: only on a computer of its own`);
      return name;
    },
    start: async (_, tag) => put(await open(tag)),
    freeze: async (box) => {
      const m = await split(on.get(box.id)!, "s", "moment");
      moments.set(m.id, m);
      return { point: m.id, disk: "here" };
    },
    copy: async (from, tag) => {
      const m = moments.get(from.point);
      if (!m) throw new Gone(); // they end with this process
      return put(await split(m, "r", tag));
    },
    still: async () => {},
    drop: async (box) => (end(on.get(box.id)), void on.delete(box.id)),
    forget: async (m) => (end(moments.get(m.point)), void moments.delete(m.point)),
    find: async (tag) => [...on.values()].find((c) => c.tag === tag),
    name: async (box, tag) => void (on.get(box.id)!.tag = tag),
    findMoment: async (): Promise<Moment | undefined> => undefined,
    keepMoment: async () => {},
    clear: async () => 0,
  };
}

export class Mixer extends EventEmitter<{ live: []; down: [string]; pulse: [Pulse]; over: [boolean] }> {
  pid = undefined;
  missed = 0;
  #up = setTimeout(() => this.emit("live"), 400);
  scene(): void {}
  picture(): void {}
  face(): void {}
  sound(): void {}
  voice(): void {}
  forget(): void {}
  async stop(): Promise<void> {
    clearTimeout(this.#up);
    this.emit("over", true);
  }
}
