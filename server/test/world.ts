/** Rooms, a store and a Twitch that only says yes, with nothing real under them. */
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Cloud } from "../src/cloud.ts";
import type { Page } from "../src/room.ts";
import { Bag } from "../src/own.ts";
import type { Pay } from "../src/pay.ts";
import { Store } from "../src/store.ts";
import { No, type Redeemed, type Twitch } from "../src/twitch.ts";
import { wait } from "./person.ts";
import { seat } from "./stage.ts";

registerHooks({ resolve: (what, from, next) => next(what === "./mixer.ts" && from.parentURL?.endsWith("/src/onair.ts") ? new URL("pretend.ts", import.meta.url).href : what, from) });
process.env.HOTSEAT_SLEEP_S = "1";
const { Gone, Places } = await import("../src/cloud.ts");
const { Dens } = await import("../src/den.ts");
const { config } = await import("../src/config.ts");
config.program = "drop";

export const page = (): Page & { heard: string[] } => {
  const heard: string[] = [];
  return { heard, text: (s) => heard.push(s), bytes: () => {}, waiting: () => 0, close: () => {} };
};
export const said = (p: { heard: string[] }) => p.heard.map((s) => JSON.parse(s) as { t: string; text?: string }).filter((m) => m.t === "said").map((m) => m.text ?? "");

export async function world(computers: number, signIn = true, pay?: Pay) {
  const good = await seat();
  const dir = mkdtempSync(join(tmpdir(), "hotseat-"));
  const store = new Store(dir);
  const answers: string[] = [];
  const log: string[] = [];
  const forgotten: string[] = [];
  let made = 0;
  let stuck = 0;
  const cloud = {
    roomy: async () => {}, find: async () => undefined, name: async () => {}, still: async () => {}, forget: async (m: { point: string }) => void forgotten.push(m.point), keepMoment: async () => {},
    freeze: async () => ({ point: `m${++made}`, disk: "d" }),
    copy: async (m: { point: string }) => {
      if (forgotten.includes(m.point)) throw new Gone();
      return { id: `c${++made}`, ip: "127.0.0.1", port: good.port };
    },
    drop: async () => {
      if (stuck-- > 0) throw new Error("virtax: busy");
    },
  } as unknown as Cloud;
  const twitch = {
    o: { bits: false },
    way: async (id: string) => {
      if (!store.signed(id)) throw new No(401, "Twitch signed you out.");
      return "rtmp://nowhere";
    },
    button: async () => "reward",
    listen: async () => {}, press: async () => {}, say: async () => {}, waiting: async () => [],
    answer: async (_: string, __: string, id: string, had: boolean) => void answers.push(`${id} ${had ? "had" : "back"}`),
  } as unknown as Twitch;
  const rooms = new Places(computers);
  const bag = new Bag(store, dir);
  const dens = new Dens({ cloud, store, twitch: signIn ? twitch : undefined, pay, copies: new Places(8), rooms, streams: new Places(2), fresh: async () => ({ point: "fresh", disk: "d" }), bag, log: (l) => log.push(l) });
  let n = 0;
  const streamer = async (login: string) => {
    const who = { id: String(++n), login, name: login };
    store.welcome(who, { access: "a", refresh: "r", until: Date.now() + 1e9 });
    return dens.of(who);
  };
  const until = async (what: string, f: () => boolean, ms = 9_000) => {
    for (const end = Date.now() + ms; !f(); await wait(20)) assert.ok(Date.now() < end, `waited for: ${what}\n${log.join("\n")}`);
  };
  return { dens, streamer, rooms, store, bag, answers, log, forgotten, sent: good.sent, until, stick: (k: number) => (stuck = k), stop: async () => (await dens.close(), good.stop()) };
}
export const pay = (id: string, owner: string, person: string): Redeemed => ({ id, owner, person, name: `n${person}`, reward: "reward", source: "points", at: Date.now() });
