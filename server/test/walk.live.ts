/** Walks the whole house computer against a running server, as a few strangers would.
 *    node test/walk.live.ts [ws://localhost:8080/live] [rounds] */
import { Person, pct, wait } from "./person.ts";

const url = process.argv[2] ?? "ws://localhost:8080/live";
const rounds = Number(process.argv[3] ?? 1);
let bad = 0;
const check = (what: string, ok: boolean, more = "") => {
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${more && `  (${more})`}`);
};
const ms = (t: number) => `${Math.round(performance.now() - t)} ms`;

const t0 = performance.now();
const ada = new Person(url);
await ada.until("a room", (r) => r.up);
while (!ada.seen(ada.room!.main)) await wait(5);
check("a stranger sees the live screen", true, ms(t0));
check("and it is not blank", ada.whole(ada.room!.main) > 2_000, `${ada.whole(ada.room!.main)} bytes a whole picture`);
const ben = new Person(url);
await ben.until("two people", (r) => r.people.length >= 2);

ada.say({ t: "grab" });
await ada.until("called", (r) => r.seat.state === "called" && r.seat.who === ada.n);
ada.say({ t: "take" });
const held = await ada.until("held", (r) => r.seat.state === "held" && r.seat.who === ada.n);
check("the mouse is hers, with a full turn", (held.seat.left ?? 0) > 59_000 || process.env.SHORT === "1", `${held.seat.left} ms`);

ada.forgetDelays();
const was = ada.got(ada.room!.main);
await ada.line([[0.34, 0.6], [0.69, 0.685]], 700);
await wait(300);
check("her hand moves something real", ada.delays.length > 30 && ada.got(ada.room!.main) - was > 20_000, `${Math.round((ada.got(ada.room!.main) - was) / 1024)} KB of picture, input to picture p50 ${pct(ada.delays, 0.5).toFixed(0)} ms, p95 ${pct(ada.delays, 0.95).toFixed(0)} ms`);

// Somebody else, sending the very same bytes.
await wait(1500);
ben.forgetDelays();
await ben.line([[0.3, 0.2], [0.5, 0.2]], 300);
await wait(400);
check("somebody else's hand does nothing", ben.delays.length === 0, `${ben.delays.length} inputs seen`);
ben.say({ t: "take" });
ben.say({ t: "everyone" });
ben.say({ t: "over" });
ben.say({ t: "pick", n: 1 });
await wait(300);
check("nor can they start a round, start over, or take the seat", ada.room!.seat.who === ada.n && !ada.room!.round);

for (let i = 1; i <= rounds; i++) {
  if (ada.room!.seat.state !== "held") {
    ada.say({ t: "grab" });
    await ada.until("called", (r) => r.seat.state === "called" && r.seat.who === ada.n);
    ada.say({ t: "take" });
    await ada.until("held", (r) => r.seat.state === "held");
  }
  const before = ada.room!.main;
  const t = performance.now();
  ada.say({ t: "everyone" });
  await ada.until("frozen", (r) => r.round !== undefined);
  const r = (await ada.until("trying", (r) => r.round?.state === "trying", 20_000)).round!;
  const live = r.places.filter((p) => p.state === "live");
  check(`round ${i}: everyone has a running copy`, live.length === r.places.length, `${live.length} places in ${ms(t)}`);
  const mine = live.find((p) => p.who === ada.n)!;
  const other = live.find((p) => !p.who)!;
  ben.say({ t: "sit", n: mine.n });
  ben.say({ t: "sit", n: other.n });
  await ben.until("ben sits", (r) => r.round?.places.some((p) => p.who === ben.n) ?? false);
  check(`round ${i}: one each, and nobody takes hers`, ada.room!.round!.places.find((p) => p.n === mine.n)!.who === ada.n);
  ada.forgetDelays();
  ben.forgetDelays();
  await Promise.all([ada.line([[0.2, 0.15], [0.3, 0.3], [0.2, 0.3]], 400), ben.line([[0.6, 0.15], [0.7, 0.3], [0.6, 0.3]], 400)]);
  await wait(400);
  check(`round ${i}: both hands work, each in their own`, ada.delays.length > 10 && ben.delays.length > 10, `p50 ${pct(ada.delays, 0.5).toFixed(0)} and ${pct(ben.delays, 0.5).toFixed(0)} ms`);
  ben.say({ t: "pick", n: other.n });
  await wait(150);
  check(`round ${i}: only the one who started it picks`, ada.room!.round?.state === "trying");
  const win = i % 2 ? other : mine;
  const t2 = performance.now();
  ada.say({ t: "pick", n: win.n });
  await ada.until("carried on", (r) => !r.round && r.main === win.sid, 15_000);
  const seen = ada.seen(win.sid);
  while (ada.seen(win.sid) === seen && performance.now() - t2 < 5000) await wait(5);
  check(`round ${i}: the main computer is now that copy`, ada.room!.main !== before && ada.seen(win.sid) > seen, ms(t2));
}

ada.say({ t: "grab" });
await ada.until("called again", (r) => r.seat.who === ada.n);
ada.say({ t: "take" });
await ada.until("held again", (r) => r.seat.state === "held");
ben.say({ t: "grab" });
await ben.until("in line", (r) => r.line.includes(ben.n));
// Her page freezes: it stays connected and says nothing. The clock is not hers.
const t3 = performance.now();
const turn = ada.room!.seat.left!;
await ben.until("ben is called", (r) => r.seat.state === "called" && r.seat.who === ben.n, 70_000);
check("a frozen page does not hold the seat", performance.now() - t3 <= turn + 400, `${ms(t3)} with somebody waiting`);
ben.say({ t: "take" });
await ben.until("ben holds", (r) => r.seat.state === "held" && r.seat.who === ben.n);
ben.ws.terminate();
await ada.until("the seat is free", (r) => r.seat.state === "free", 9_000);
check("a lost connection gives the seat up", true);
ada.leave();
console.log(bad ? `${bad} FAILED` : "all good");
process.exit(bad ? 1 : 0);
