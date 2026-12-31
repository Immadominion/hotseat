/** Opens a round and keeps it open, so that a copy can be attacked with its neighbours running.  node test/hold.live.ts [seconds] [url] */
import { Person, wait } from "./person.ts";
const all = Array.from({ length: 4 }, () => new Person(process.argv[3] ?? "ws://localhost:8080/live"));
await Promise.all(all.map((p) => p.until("room", (r) => r.up && r.people.length >= 4)));
const b = all[0]!;
b.say({ t: "grab" });
await b.until("called", (r) => r.seat.who === b.n && r.seat.state === "called");
b.say({ t: "take" });
await b.until("held", (r) => r.seat.state === "held");
b.say({ t: "everyone" });
await b.until("trying", (x) => x.round?.state === "trying", 20000);
all.slice(1).forEach((p, k) => p.say({ t: "sit", n: k + 2 }));
console.log("open");
await wait(Number(process.argv[2] ?? 60) * 1000);
b.say({ t: "pick", n: 0 });
await wait(1000);
process.exit(0);
