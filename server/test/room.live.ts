/** A streamer's evening, from signing in to going to sleep, against the stand-in for Twitch, with real computers and a real stream.
 *    node test/room.live.ts [server] [stand-in]       Every line says what was tried and whether it held. */
import WebSocket from "ws";
import { wait } from "./person.ts";

const HERE = process.argv[2] ?? "http://localhost:8096";
const THERE = process.argv[3] ?? "http://localhost:8097";
let good = 0;
const bad: string[] = [];
const check = (what: string, ok: boolean, more = "") => {
  ok ? good++ : bad.push(what);
  console.log(`${ok ? "  ok " : "FAIL "} ${what}${more ? `  (${more})` : ""}`);
};
const test = async (what: string) => (await fetch(`${THERE}/test/${what}`)).json() as Promise<Record<string, never>>;
interface State { rewards: { id: string; is_enabled: boolean; is_paused: boolean }[]; redemptions: { id: string; user_id: string; status: string }[]; chat: { message: string }[]; listening: string[]; live: boolean; file: string }
const twitch = () => test("state") as unknown as Promise<State>;

/** Signs in as a person would, one redirect after the other. */
async function signIn(as: string, to = ""): Promise<{ cookie: string; at: string }> {
  const a = await fetch(`${HERE}/twitch/in${to ? `?to=${to}` : ""}`, { redirect: "manual" });
  const state = a.headers.get("set-cookie")!.split(";")[0]!;
  const b = await fetch(`${a.headers.get("location")}&as=${as}`, { redirect: "manual" });
  const c = await fetch(b.headers.get("location")!, { redirect: "manual", headers: { cookie: state } });
  const cookie = c.headers.getSetCookie().find((x) => x.startsWith("hs="))?.split(";")[0] ?? "";
  return { cookie, at: c.headers.get("location") ?? "" };
}

interface R { up: boolean; main: number; seat: { state: string; who?: number; left?: number }; line: number[]; people: { n: number; name: string }[]; owner: number; waits: string; round?: { state: string; by: number; places: { n: number; state: string; who: number }[] }; den?: { air: string; open: boolean; awake: boolean; choice: boolean; paid: number; free: boolean; stays: boolean; seat: boolean; shelf: unknown[] } }
const ip = () => 1 + Math.floor(Math.random() * 250);

class Visitor {
  ws: WebSocket;
  n = 0;
  owner = false;
  account: { login: string; streams: boolean } | undefined;
  r: R | undefined;
  said: string[] = [];
  static all: Visitor[] = [];
  pictures = 0;
  closed = 0;
  readonly from: string;
  constructor(room: string, cookie = "", from = `127.${ip()}.${ip()}.${ip()}`) {
    this.from = from;
    // Everybody from an address of their own, on Linux: who was removed in one run may not keep the next one out.
    const localAddress = process.platform === "linux" ? from : undefined;
    this.ws = new WebSocket(`${HERE.replace("http", "ws").replace("localhost", "127.0.0.1")}/live`, { localAddress, headers: { ...(cookie ? { cookie } : {}) } });
    Visitor.all.push(this);
    this.ws.on("open", () => this.say({ t: "hello", room }));
    this.ws.on("error", () => {});
    this.ws.on("close", (c) => (this.closed = c));
    this.ws.on("message", (d: Buffer, bin) => {
      if (bin) return void (d[0] === 1 && this.pictures++);
      const m = JSON.parse(d.toString()) as { t: string; n: number; owner: boolean; account: never; text: string };
      if (m.t === "you") [this.n, this.owner, this.account] = [m.n, m.owner, m.account];
      if (m.t === "room") this.r = m as unknown as R;
      if (m.t === "said") this.said.push(m.text);
    });
  }
  say(m: object) {
    this.ws.send(JSON.stringify(m));
  }
  move(x: number, y: number) {
    const b = Buffer.alloc(9);
    b[0] = 1;
    b.writeUInt16LE(Math.round(x * 65535), 5);
    b.writeUInt16LE(Math.round(y * 65535), 7);
    this.ws.send(b);
  }
  leave() {
    this.ws.close();
  }
}
async function until(what: string, ok: () => boolean | Promise<boolean>, ms = 12_000): Promise<number> {
  const t = performance.now();
  while (performance.now() - t < ms) {
    if (await ok()) return Math.round(performance.now() - t);
    await wait(25);
  }
  throw new Error(`waited ${ms} ms for: ${what}`);
}

try {
  // ---- signing in ----
  const owner = await signIn("mirabel");
  check("the streamer signs in and lands in their own room", owner.at === "/mirabel" && !!owner.cookie, owner.at);
  const ada = await signIn("ada", "mirabel");
  check("a viewer signs in and comes back to the same room", ada.at === "/mirabel" && !!ada.cookie, ada.at);
  const ben = await signIn("ben", "mirabel");
  const nobody = await fetch(`${HERE}/twitch/back?code=x&state=y`, { redirect: "manual" });
  check("a sign-in nobody began goes nowhere", nobody.headers.get("location") === "/?no=old" && !nobody.headers.getSetCookie().some((x) => x.startsWith("hs=") && !x.startsWith("hs=;")));
  const away = await fetch(`${HERE}/twitch/in?to=${encodeURIComponent("//evil.example")}`, { redirect: "manual" });
  check("a sign-in cannot send people elsewhere", !decodeURIComponent(away.headers.get("set-cookie") ?? "").includes("evil"));
  check("nobody's room says so", (await fetch(`${HERE}/nobody_here`)).status === 404);

  // ---- the computer wakes ----
  const m = new Visitor("mirabel", owner.cookie);
  const woke = await until("the computer to be up", () => !!m.r?.up, 30_000);
  check("their computer starts by itself", m.owner && m.account?.login === "mirabel" && m.account.streams, `${woke} ms`);
  // As a first evening begins, whatever the last run of this left behind.
  for (const x of [{ t: "stop" }, { t: "free", on: true }, { t: "stays", on: false }, { t: "seat", on: true }]) m.say(x);
  await until("a clean start", () => m.r!.den!.air === "off" && m.r!.den!.free && !m.r!.den!.stays && m.r!.den!.seat && !m.r!.den!.paid);
  await wait(500);
  await test("clean");
  const shut = new Visitor("mirabel");
  await until("the visitor to be let in", () => !!shut.r);
  await wait(800);
  check("before it is live, others see that it is not, and no picture", shut.r!.den!.open === false && shut.pictures === 0, `${shut.pictures} pictures`);
  check("nor who is in there, nor what they are doing", shut.r!.owner === 0 && shut.r!.people.length === 1 && shut.r!.den!.shelf.length === 0 && shut.r!.main === 0, JSON.stringify(shut.r!.people.map((p) => p.name)));
  shut.say({ t: "grab" });
  shut.say({ t: "live" });
  shut.say({ t: "seat", on: false });
  await wait(400);
  check("and cannot take the mouse, go live or shut the seat", m.r!.seat.state === "free" && m.r!.den!.air === "off" && m.r!.den!.seat === true);

  // ---- live ----
  m.say({ t: "live" });
  const live = await until("live", () => m.r!.den!.air === "live", 20_000);
  await until("the stand-in to see the stream", async () => (await twitch()).live);
  check("goes live", true, `${live} ms`);
  await until("pictures for the visitor", () => shut.pictures > 0);
  check("now others see it", shut.r!.den!.open);
  shut.say({ t: "grab" });
  await until("the call", () => shut.r!.seat.state === "called");
  shut.say({ t: "take" });
  await until("holding", () => shut.r!.seat.state === "held");
  m.say({ t: "seat", on: false });
  const back = await until("taken back", () => shut.r!.seat.state === "free");
  check("the streamer takes the mouse back at once", true, `${back} ms`);
  shut.say({ t: "grab" });
  await wait(300);
  check("and while they keep it, nobody gets it", shut.r!.seat.state === "free" && m.r!.den!.seat === false);
  m.say({ t: "seat", on: true });
  await until("the one waiting to be called", () => shut.r!.seat.state === "called");
  shut.say({ t: "leave" });

  // ---- paid ----
  m.say({ t: "free", on: false });
  await until("the button", async () => (await twitch()).rewards.some((r) => r.is_enabled));
  await until("listening", async () => (await twitch()).listening.length === 1);
  check("turns can be paid for with channel points", m.r!.den!.free === false);
  shut.say({ t: "grab" });
  await wait(300);
  check("then nobody gets one for nothing", shut.r!.seat.state === "free" && shut.r!.line.length === 0);
  const a = new Visitor("mirabel", ada.cookie);
  await until("ada", () => !!a.r);
  const paidAt = performance.now();
  await test("redeem?owner=mirabel&user=ada");
  await until("ada's call", () => a.r!.seat.state === "called" && a.r!.seat.who === a.n);
  check("pay, and the mouse is yours by itself", true, `${Math.round(performance.now() - paidAt)} ms`);
  a.say({ t: "take" });
  await until("ada has it", () => a.r!.seat.state === "held");
  const b = new Visitor("mirabel", ben.cookie);
  await until("ben", () => !!b.r);
  await Promise.all([test("redeem?owner=mirabel&user=ben&times=3"), test("redeem?owner=mirabel&user=chidi&times=2&fresh=1")]);
  await wait(400);
  check("two pay at once, one message comes three times: two wait", m.r!.den!.paid === 2, `${m.r!.den!.paid}`);
  await test("redeem?owner=mirabel&user=ben");
  await wait(300);
  check("one person pays twice and has two turns to come", m.r!.den!.paid === 3);
  a.say({ t: "leave" });
  await until("ben's call", () => b.r!.seat.who === b.n);
  b.say({ t: "take" });
  await until("ben has it", () => b.r!.seat.state === "held");
  await until("ada's points kept", async () => (await twitch()).redemptions.filter((x) => x.status === "FULFILLED").length === 1);
  check("a turn that was had is paid for", true);
  const forged = (await test("forge?owner=mirabel&user=dewi")) as unknown as Record<string, number>;
  await wait(200);
  check("forged and old messages do nothing", Object.values(forged).every((s) => s === 403) && m.r!.den!.paid === 2, JSON.stringify(forged));
  const chat = (await twitch()).chat;
  check("whoever paid is shown the way", chat.length > 0 && chat[0]!.message.includes("/mirabel"), chat[0]?.message);

  // Taken back early: the points go back.
  m.say({ t: "seat", on: false });
  await until("ben's points back", async () => (await twitch()).redemptions.some((x) => x.user_id === "1003" && x.status === "CANCELED"));
  check("taken back after a moment, the points go back", true);
  m.say({ t: "seat", on: true });
  await until("ben's second call", () => b.r!.seat.who === b.n && b.r!.seat.state === "called");
  b.say({ t: "take" });
  await until("ben again", () => b.r!.seat.state === "held");

  // ---- everyone try, in the middle of a paid turn ----
  m.say({ t: "everyone" });
  const many = await until("copies", () => m.r!.round?.state === "trying", 15_000);
  await until("every copy", () => m.r!.round!.places.every((p) => p.state !== "making"), 8_000).catch(() => {});
  check("Everyone try from a streamer's room", m.r!.round!.places.length === 6 && m.r!.round!.places.every((p) => p.state === "live"), `${many} ms, ${m.r!.round!.places.length} copies`);
  check("whoever was playing has a copy without asking again", m.r!.round!.places.some((p) => p.who === b.n), JSON.stringify(m.r!.round!.places.map((p) => p.who)));
  await wait(1_500);
  m.say({ t: "pick", n: 2 });
  await until("carrying on", () => !m.r!.round);
  await until("ben to be called again", () => b.r!.seat.who === b.n);
  check("the paid turn that was cut starts again", true);
  b.say({ t: "take" });

  // ---- Twitch goes quiet ----
  const quiet = (await test("redeem?owner=mirabel&user=ada&quiet=1")) as unknown as { id: string };
  const found = await until("the redemption nobody told us about", () => m.r!.den!.paid === 2, 20_000);
  check("a message that never came is found anyway", true, `${found} ms`);
  await test("down?on=1");
  b.say({ t: "leave" });
  await until("ada's call", () => a.r!.seat.who === a.n);
  a.say({ t: "take" });
  await wait(300);
  a.say({ t: "leave" });
  await wait(600);
  check("Twitch is down and turns go on", m.r!.up && m.r!.den!.air === "live");
  await test("down?on=0");
  await until("Twitch to be told after all", async () => (await twitch()).redemptions.find((x) => x.id === quiet.id)?.status === "FULFILLED", 20_000);
  check("and is told when it is back", true);

  // ---- the line to Twitch breaks ----
  await test("cut?");
  await until("down", () => m.r!.den!.air === "down");
  const up = await until("live again", () => m.r!.den!.air === "live", 30_000);
  check("the stream breaks and comes back by itself", true, `${up} ms`);

  // ---- somebody is shown the door ----
  const rude = new Visitor("mirabel");
  await until("them", () => !!rude.r && rude.n > 0);
  shut.leave();
  m.say({ t: "out", n: rude.n });
  await until("the door", () => rude.closed === 4001, 2_000);
  const again = new Visitor("mirabel", "", rude.from);
  await until("the door again", () => again.closed === 4001, 2_000);
  check("one press and they are out, and stay out", true);

  // ---- the end ----
  const left = m.r!.den!.paid;
  m.say({ t: "stop" });
  await until("off", () => m.r!.den!.air === "off");
  await until("all settled", async () => (await twitch()).redemptions.every((x) => x.status !== "UNFULFILLED"), 8_000);
  const s = await twitch();
  check("at the end everybody had their turn or their points", true, `${left} were waiting; ${s.redemptions.map((x) => x.status.toLowerCase()).join(", ")}`);
  check("the button is gone from the channel", s.rewards.every((r) => !r.is_enabled));
  await until("shut again", () => a.r!.den!.open === false);

  // ---- it stays on ----
  m.say({ t: "stays", on: true });
  await until("open", () => a.r!.den!.open);
  m.leave();
  await wait(6_500);
  a.say({ t: "free", on: true }); // not theirs to say
  a.say({ t: "grab" });
  await until("ada called", () => a.r!.seat.who === a.n);
  a.say({ t: "take" });
  await until("ada has it", () => a.r!.seat.state === "held");
  for (let i = 0; i < 20; i++) a.move(0.2 + i / 40, 0.3), await wait(20);
  check("the streamer is gone and it is still there to use", true);
  a.say({ t: "leave" });
  const home = new Visitor("mirabel", owner.cookie);
  await until("the choice", () => home.r?.den?.choice === true);
  check("back again, the streamer is asked what to keep", true);
  const was = home.r!.main;
  home.say({ t: "back" });
  await until("as it was left", () => home.r!.den!.choice === false && home.r!.main !== was && home.r!.up, 15_000);
  check("and gets it back as they left it", true);
  home.say({ t: "stays", on: false });
  home.leave();
  a.leave();
  b.leave();
} catch (e) {
  for (const v of Visitor.all) console.log(`     ${v.account?.login ?? "nobody"}: ${JSON.stringify({ closed: v.closed, said: v.said })}`);
  console.log(JSON.stringify(Visitor.all[0]?.r));
  check((e as Error).message, false);
}
console.log(bad.length ? `${good} held, ${bad.length} did not:\n${bad.join("\n")}` : `all ${good} held`);
process.exit(bad.length ? 1 : 0);
