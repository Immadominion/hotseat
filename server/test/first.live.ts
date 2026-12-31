/** The first thing somebody does in their own copy: how long until they see it? Everyone draws the moment the copies are there.
 *    node test/first.live.ts [url] [rounds] [people] */
import { Person, pct, wait } from "./person.ts";

const [url = "ws://localhost:8080/live", times = "8", many = "4"] = process.argv.slice(2);
const all = Array.from({ length: Number(many) }, () => new Person(url));
await Promise.all(all.map((p) => p.until("a room", (r) => r.up && r.people.length >= all.length, 15_000)));
const boss = all[0]!;
const first: number[] = [];
const holes: number[] = [];
const bad: string[] = [];

for (let i = 1; i <= Number(times); i++) {
  if (!(boss.room!.seat.who === boss.n && boss.room!.seat.state === "held")) {
    if (boss.room!.seat.who !== boss.n) boss.say({ t: "grab" });
    await boss.until("called", (r) => r.seat.who === boss.n && r.seat.state === "called");
    boss.say({ t: "take" });
    await boss.until("held", (r) => r.seat.who === boss.n && r.seat.state === "held");
  }
  if (i % 4 === 1) boss.say({ t: "over" }), await wait(1500);
  await boss.until("room for copies", (r) => r.places >= Math.min(4, all.length), 15_000);
  boss.say({ t: "everyone" });
  const live = (await boss.until("copies", (x) => x.round?.state === "trying", 25_000)).round!.places.filter((p) => p.state === "live");
  const others = all.slice(1, live.length);
  others.forEach((p, k) => p.say({ t: "sit", n: live.filter((q) => !q.who)[k]?.n ?? 0 }));
  const line: string[] = [];
  await Promise.all(
    all.slice(0, live.length).map(async (p) => {
      await p.until("a place", (r) => r.round?.places.some((s) => s.who === p.n) ?? false, 5_000).catch(() => {});
      const mine = p.room!.round?.places.find((s) => s.who === p.n);
      if (!mine) return void bad.push(`round ${i}: ${p.n} got no place`);
      p.forgetDelays();
      const t = performance.now();
      let hole = 0;
      let seen = 0;
      let last = t;
      let count = p.seen(mine.sid);
      while (performance.now() - t < 3_500) {
        await p.line([[0.2, 0.15 + Math.random() * 0.2], [0.3, 0.3], [0.2, 0.3]], 150);
        const now = performance.now();
        if (p.seen(mine.sid) > count) (count = p.seen(mine.sid)), (last = now);
        else hole = Math.max(hole, now - last);
        if (!seen && p.delays.length) seen = p.delays[0]!;
      }
      line.push(`${mine.n}: ${seen ? Math.round(seen) : "never"}${hole > 400 ? ` (stood ${Math.round(hole)})` : ""}`);
      first.push(seen || Infinity), holes.push(hole);
      if (!seen || seen > 600) bad.push(`round ${i}: place ${mine.n} answered after ${Math.round(seen) || "more than 3500"} ms`);
    }),
  );
  console.log(`round ${i}: ${line.sort().join(", ")}`);
  boss.say({ t: "pick", n: live[i % live.length]!.n });
  await boss.until("the winner", (x) => !x.round, 10_000);
  await wait(400);
}
console.log(`the first thing somebody does shows after: p50 ${pct(first, 0.5).toFixed(0)}, p95 ${pct(first, 0.95).toFixed(0)}, worst ${Math.max(...first).toFixed(0)} ms`);
console.log(`longest without a new picture: p50 ${pct(holes, 0.5).toFixed(0)}, worst ${Math.max(...holes).toFixed(0)} ms`);
console.log(bad.length ? `${bad.length} failures\n${bad.join("\n")}` : "0 failures");
process.exit(bad.length ? 1 : 0);
