/** A room with nothing real under it, for tests that take no machine. */
import { createServer, type AddressInfo, type Socket } from "node:net";
import { Places, type Box, type Cloud, type Moment } from "../src/cloud.ts";
import { Room, type Page, type RoomOptions } from "../src/room.ts";
import type { Program } from "../src/games.ts";
import { Cutter, FROM_SEAT, TO_SEAT, toSeat } from "../src/wire.ts";
import { wait } from "./person.ts";

/** Answers as a seat does: hello, and a picture as soon as a size is asked for. */
export async function seat() {
  const lines = new Set<Socket>();
  const buttons: string[] = [];
  const sent: { type: number; body: Buffer }[] = [];
  const server = createServer((s) => {
    lines.add(s);
    s.on("error", () => {});
    s.on("close", () => lines.delete(s));
    s.write(toSeat(FROM_SEAT.hello, Buffer.from('{"w":1280,"h":720}')));
    const cut = new Cutter();
    s.on("data", (d) => {
      for (const m of cut.feed(d)) {
        sent.push({ type: m.type, body: Buffer.from(m.body) });
        if (m.type === TO_SEAT.layers && m.body[0]) s.write(toSeat(FROM_SEAT.video, Buffer.concat([Buffer.from([1, 1]), Buffer.alloc(16)])));
        if (m.type === TO_SEAT.button) buttons.push(m.body[5] ? "down" : "up");
      }
    });
  }).listen(0, "127.0.0.1");
  await new Promise((ok) => server.once("listening", ok));
  return { port: (server.address() as AddressInfo).port, buttons, sent, lines, stop: () => (lines.forEach((s) => s.destroy()), server.close()) };
}
/** Picks up and says nothing, as a copy without its network does. */
async function dead() {
  const lines = new Set<Socket>();
  const server = createServer((s) => (lines.add(s), s.on("error", () => {}))).listen(0, "127.0.0.1");
  await new Promise((ok) => server.once("listening", ok));
  return { port: (server.address() as AddressInfo).port, stop: () => (lines.forEach((s) => s.destroy()), server.close()) };
}

/** A room on a cloud that is not there. `bad` says which copies are dead, counted from 1. `dropMs` is how long it takes to be rid of one. */
export async function setUp(most: number, bad: (n: number) => boolean = () => false, dropMs = 60, program: Program = { name: "x", hint: "", keys: false }, owner: string | undefined = "her", other: Partial<Cloud> = {}, more: Partial<RoomOptions> = {}) {
  const [good, ill] = [await seat(), await dead()];
  const log: string[] = [];
  const running = new Set<Box>();
  let made = 0;
  let highest = 0;
  let mains = 0;
  const cloud = {
    roomy: async () => {},
    find: async () => undefined,
    name: async () => {},
    still: async () => {},
    forget: async () => {},
    freeze: async (): Promise<Moment> => ({ point: "p", disk: "d" }),
    copy: async (m: Moment, tag: string): Promise<Box> => {
      if (m.point === "lost") throw new Error("no such moment");
      const box = { id: `${tag}-${++made}`, ip: "127.0.0.1", port: tag === "try" && bad(made - 1) ? ill.port : good.port };
      if (tag === "try") {
        running.add(box);
        highest = Math.max(highest, running.size);
      } else mains++;
      return box;
    },
    drop: async (box: Box) => {
      await wait(dropMs);
      running.delete(box);
    },
    ...other,
  } as unknown as Cloud;
  const places = new Places(most);
  const page: Page = { text: () => {}, bytes: () => {}, waiting: () => 0, close: () => {} };
  const room = new Room({ tag: "t", cloud, fresh: { point: "f", disk: "f" }, program, owner, tryMs: 60_000, most, places, log: (l) => log.push(l), ...more });
  await room.open();
  room.join(page, "her", "Her");
  await wait(100);
  return { room, page, places, log, running, good, highest: () => highest, mains: () => mains, stop: () => (room.close(), good.stop(), ill.stop()) };
}
