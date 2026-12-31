/** How many copies can run at once before anybody feels it? Everyone try with every place taken and every hand dragging
 *  without a rest, which is worse than people are. Run it on the machine itself: it reads how busy that is.
 *    node test/places.live.ts [url] [people] [seconds]
 *  The server must allow that many: HOTSEAT_COPIES and HOTSEAT_HOUSE_COPIES. */
import { readFileSync } from "node:fs";
import { Person, pct, wait } from "./person.ts";

const [url = "ws://localhost:8080/live", many = "4", secs = "20"] = process.argv.slice(2);
const cpu = () => {
  const n = readFileSync("/proc/stat", "utf8").split("\n")[0]!.split(/\s+/).slice(1).map(Number);
  return { all: n.slice(0, 8).reduce((a, b) => a + b, 0), idle: n[3]! + n[4]! };
};
const free = () => Math.round(Number(/MemAvailable:\s+(\d+)/.exec(readFileSync("/proc/meminfo", "utf8"))![1]) / 1024);

const all = Array.from({ length: Number(many) }, () => new Person(url));
await Promise.all(all.map((p) => p.until("a room", (r) => r.up && r.people.length >= all.length, 15_000)));
const boss = all[0]!;
boss.say({ t: "grab" });
await boss.until("called", (r) => r.seat.who === boss.n && r.seat.state === "called");
boss.say({ t: "take" });
await boss.until("held", (r) => r.seat.who === boss.n && r.seat.state === "held");
const before = free();
const t = performance.now();
boss.say({ t: "everyone" });
const r = (await boss.until("copies", (x) => x.round?.state === "trying", 40_000)).round!;
const took = performance.now() - t;
const live = r.places.filter((p) => p.state === "live");
const seats = live.filter((q) => !q.who);
all.slice(1).forEach((p, k) => seats[k] && p.say({ t: "sit", n: seats[k].n }));
await wait(1500);
const now = boss.room!.round!.places;
const sitting = all.filter((p) => now.some((s) => s.who === p.n));
for (const p of sitting) p.forgetDelays();
const count = () => sitting.map((p) => p.seen(now.find((s) => s.who === p.n)!.sid));
const a = count();
const c0 = cpu();
const end = Date.now() + Number(secs) * 1000;
await Promise.all(
  sitting.map(async (p) => {
    while (Date.now() < end) {
      const x = 0.2 + Math.random() * 0.3;
      const y = 0.3 + Math.random() * 0.3;
      await p.line([[x, y], [x + 0.3, y + 0.2], [x, y + 0.2]], 900);
      await wait(60);
    }
  }),
);
const c1 = cpu();
const rate = count().map((n, i) => (n - a[i]!) / Number(secs));
const delays = sitting.flatMap((p) => p.delays);
const worst = Math.max(...sitting.map((p) => pct(p.delays, 0.95)));
console.log(
  `${live.length} of ${r.places.length} copies, ${sitting.length} hands: all running in ${Math.round(took)} ms; hand to picture p50 ${Math.round(pct(delays, 0.5))}, p95 ${Math.round(pct(delays, 0.95))}, slowest copy's p95 ${Math.round(worst)} ms; ` +
    `${Math.min(...rate).toFixed(0)} to ${Math.max(...rate).toFixed(0)} pictures a second; processors ${Math.round(100 * (1 - (c1.idle - c0.idle) / (c1.all - c0.all)))} % busy; ${before - free()} MB used, ${free()} MB left`,
);
boss.say({ t: "pick", n: 0 });
await wait(1500);
process.exit(0);
