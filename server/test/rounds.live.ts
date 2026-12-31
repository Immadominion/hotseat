/** Everyone try, over and over, with the numbers and every failure.
 *    node test/rounds.live.ts [url] [rounds] [people]
 *  Each time: somebody takes the mouse and changes something, everyone gets a copy, each draws in their own,
 *  we look that no copy hears another's hand, one is picked, and the main computer must be that very copy. */
import { Person, pct, wait } from "./person.ts";

const [url = "ws://localhost:8080/live", times = "20", many = "4"] = process.argv.slice(2);
const all = Array.from({ length: Number(many) }, () => new Person(url));
await Promise.all(all.map((p) => p.until("a room", (r) => r.up && r.people.length >= all.length, 15_000)));
const boss = all[0]!;
const starts: number[] = [];
const carries: number[] = [];
const bad: string[] = [];
let copies = 0;
let wanted = 0;
let again = 0;

for (let i = 1; i <= Number(times); i++) {
  try {
    if (!(boss.room!.seat.who === boss.n && boss.room!.seat.state === "held")) {
      if (boss.room!.seat.who !== boss.n) boss.say({ t: "grab" });
      await boss.until("called", (r) => r.seat.who === boss.n && r.seat.state === "called");
      boss.say({ t: "take" });
      await boss.until("held", (r) => r.seat.who === boss.n && r.seat.state === "held");
    }
    if (i % 5 === 1) {
      boss.say({ t: "over" }); // or the screen fills up with lines
      await wait(1500);
    }
    await boss.line([[0.2 + Math.random() * 0.2, 0.3], [0.6, 0.4 + Math.random() * 0.2]], 250);
    await boss.until("room for copies", (r) => r.places >= Math.min(4, all.length), 15_000);
    const was = boss.room!.main;
    const t = performance.now();
    boss.say({ t: "everyone" });
    const r = (await boss.until("copies", (x) => x.round?.state === "trying", 25_000)).round!;
    starts.push(performance.now() - t);
    const live = r.places.filter((p) => p.state === "live");
    copies += live.length;
    wanted += r.places.length;
    if (live.length !== r.places.length) bad.push(`round ${i}: ${live.length} of ${r.places.length} copies ran`);
    if (live.some((p) => p.sid === was)) bad.push(`round ${i}: a copy is the original`);
    const others = all.slice(1, live.length);
    others.forEach((p, k) => p.say({ t: "sit", n: live.find((q) => !q.who && q.n > k + 1)?.n ?? 0 }));
    await wait(150);
    const seats = boss.room!.round!.places;
    const sitting = all.filter((p) => seats.some((s) => s.who === p.n));
    for (const p of sitting) p.forgetDelays();
    // One at a time: only the copy being drawn in may answer.
    for (const p of sitting) {
      const mine = seats.find((s) => s.who === p.n)!;
      let before = seats.map((s) => p.got(s.sid, 1));
      await p.line([[0.15, 0.25], [0.35, 0.3]], 200);
      await wait(120);
      if (!p.delays.length) {
        // Drop looks away for 1.75 s when a level is done. Only silence after that is a fault.
        again++;
        await wait(2_000);
        p.forgetDelays();
        before = seats.map((s) => p.got(s.sid, 1));
        await p.line([[0.15, 0.25], [0.35, 0.3]], 200);
        await wait(300);
      }
      const grew = seats.map((s, k) => p.got(s.sid, 1) - before[k]!);
      if (!p.delays.length) bad.push(`round ${i}: ${p.n} drew and nothing came back`);
      if ([...p.on].some((sid) => sid !== mine.sid)) bad.push(`round ${i}: ${p.n} drew in ${mine.sid} and it reached ${[...p.on].join(", ")}`);
      if (grew[mine.n - 1]! < 200) bad.push(`round ${i}: place ${mine.n} did not change (${grew.join(", ")} bytes)`);
    }
    const pick = seats.filter((s) => s.state === "live")[i % live.length]!;
    const t2 = performance.now();
    boss.say({ t: "pick", n: pick.n });
    await boss.until("the winner", (x) => !x.round && x.main === pick.sid, 10_000);
    carries.push(performance.now() - t2);
    const n = boss.seen(pick.sid);
    await wait(400);
    if (boss.seen(pick.sid) <= n - 1 || !boss.whole(pick.sid)) bad.push(`round ${i}: no picture from the winner`);
  } catch (e) {
    bad.push(`round ${i}: ${(e as Error).message.split("\n")[0]}`);
    if (boss.room!.round) boss.say({ t: "pick", n: 0 });
    await wait(3000);
  }
}
const f = (a: number[]) => `p50 ${pct(a, 0.5).toFixed(0)}, p95 ${pct(a, 0.95).toFixed(0)}, worst ${Math.max(...a).toFixed(0)} ms`;
console.log(`${times} rounds, ${copies} of ${wanted} copies ran, ${again} strokes drawn again after a finished level`);
console.log(`everyone has a copy: ${f(starts)}`);
console.log(`the winner is on: ${f(carries)}`);
console.log(bad.length ? `${bad.length} failures\n${bad.join("\n")}` : "0 failures");
process.exit(bad.length ? 1 : 0);
