/** Company for the house computer: people who look around, wait in line, and sit down when everyone tries.
 *    node test/crowd.live.ts [url] [people] [seconds] [line]     "line" makes them ask for turns too */
import { Person, wait } from "./person.ts";

const [url = "ws://localhost:8080/live", many = "5", secs = "60", line] = process.argv.slice(2);
const until = Date.now() + Number(secs) * 1000;
let sat = 0;

async function one(i: number): Promise<void> {
  const p = new Person(url);
  await p.until("a room", (r) => r.up || !!r.round);
  let x = 0.5;
  let y = 0.5;
  let round = false;
  while (Date.now() < until && p.closed === undefined) {
    const r = p.room!.round;
    const mine = r?.places.find((q) => q.who === p.n);
    if (r?.state === "trying" && !mine && !round) {
      const free = r.places.filter((q) => q.state === "live" && !q.who);
      if (free.length) p.say({ t: "sit", n: free[Math.floor(Math.random() * free.length)]!.n });
      round = true;
    } else if (r?.state === "trying" && mine?.state === "live") {
      sat++;
      const a = 0.15 + Math.random() * 0.3;
      const b = 0.25 + Math.random() * 0.4;
      const pts: [number, number][] = [[a, b], [a + 0.2, b + 0.18 * Math.random()], [a + 0.45, b + 0.3 * Math.random()]];
      const move = setInterval(() => p.hand(a + Math.random() * 0.4, b), 60);
      await p.line(pts, 1200);
      clearInterval(move);
      await wait(1500 + Math.random() * 1500);
      continue;
    }
    if (!r) round = false;
    if (!r && p.room!.seat.who === p.n) {
      if (p.room!.seat.state === "called") {
        await wait(900);
        p.say({ t: "take" });
        await wait(300);
      }
      for (let k = 0; k < 4 && p.room!.seat.who === p.n; k++) {
        const a = 0.1 + Math.random() * 0.4;
        const b = 0.2 + Math.random() * 0.4;
        const to: [number, number] = [a + 0.2 + Math.random() * 0.2, b + Math.random() * 0.3];
        let s = 0;
        const move = setInterval(() => ((s = Math.min(1, s + 0.05)), p.hand(a + (to[0] - a) * s, b + (to[1] - b) * s, true)), 60);
        await p.line([[a, b], to], 1200);
        clearInterval(move);
        await wait(1200);
      }
      if (p.room!.seat.who === p.n) p.say({ t: "leave" });
      await wait(3000);
    }
    if (line && !r && p.room!.seat.who !== p.n && !p.room!.line.includes(p.n)) p.say({ t: "grab" });
    const tx = -0.6 + Math.random() * 2;
    const ty = 0.1 + Math.random() * 1.6;
    const steps = 12 + Math.floor(Math.random() * 25);
    for (let k = 1; k <= steps; k++) {
      const s = 1 - (1 - k / steps) ** 3;
      p.hand(x + (tx - x) * s, y + (ty - y) * s);
      await wait(33);
    }
    [x, y] = [tx, ty];
    await wait(300 + Math.random() * 1800);
  }
  p.leave();
}
await Promise.all(Array.from({ length: Number(many) }, (_, i) => one(i)));
console.log(`${many} people, ${sat} strokes in rounds`);
process.exit(0);
