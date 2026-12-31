/** What people are left with when something breaks. Run it on the machine itself, against a server started as a unit.
 *    node test/falls.live.ts [url] [unit] [label]       label: what the server's computers are marked with */
import { execFileSync } from "node:child_process";
import { Person, wait } from "./person.ts";

const [url = "ws://localhost:8098/live", unit = "many", label = "hotseat-many"] = process.argv.slice(2);
let bad = 0;
const check = (what: string, ok: boolean, how = "") => {
  if (!ok) bad++;
  console.log(`${ok ? "  ok " : "FAIL "} ${what}${how ? `  (${how})` : ""}`);
};
const run = (cmd: string, ...a: string[]) => execFileSync(cmd, a, { encoding: "utf8" });
const vx = (...a: string[]) => JSON.parse(run("vx", ...a, "--json")) as { machines: { id: string; phase: string; labels?: Record<string, string> }[] };
const ours = () => vx("machine", "list").machines.filter((m) => m.labels?.[label]);
const kill = () => run("systemctl", "--user", "kill", "-s", "KILL", unit);
const again = async () => {
  const t = performance.now();
  for (;;) {
    const p = new Person(url);
    try {
      await p.until("a room", (r) => r.up && !r.round, 1_500);
      return { p, ms: Math.round(performance.now() - t) };
    } catch {
      p.leave();
      if (performance.now() - t > 40_000) throw new Error("the server did not come back");
      await wait(200);
    }
  }
};
const sit = async (p: Person) => {
  p.say({ t: "grab" });
  await p.until("called", (r) => r.seat.who === p.n && r.seat.state === "called");
  p.say({ t: "take" });
  await p.until("held", (r) => r.seat.who === p.n && r.seat.state === "held");
};

// ---- the server dies while somebody has the mouse, with the button down ----
let { p } = await again();
await sit(p);
p.say({ t: "over" });
await wait(2_000);
await p.line([[0.3, 0.3], [0.6, 0.4]], 400);
await wait(1_500);
const drawn = p.whole(p.room!.main);
p.move(0.35, 0.5);
p.button(true);
p.move(0.5, 0.5);
const box = ours().find((m) => m.labels![label] === "house")?.id;
kill();
let back = await again();
check("killed in the middle of a turn: it is back", true, `${back.ms} ms`);
check("with the very same computer", !!box && ours().find((m) => m.labels![label] === "house")?.id === box);
await wait(1_500);
check("and the mouse is free again", back.p.room!.seat.state === "free");
p.leave();
p = back.p;
await sit(p);
p.forgetDelays();
await p.line([[0.2, 0.6], [0.4, 0.65]], 300);
await wait(500);
check("and it does as it is told", p.delays.length > 5, `${p.delays.length} answers`);
check("what was drawn is still there", p.whole(p.room!.main) > drawn * 0.6, `${drawn} then ${p.whole(p.room!.main)} bytes`);

// ---- the server dies in the middle of Everyone try ----
p.say({ t: "everyone" });
await p.until("copies", (r) => r.round?.state === "trying", 15_000);
const many = ours().length;
kill();
p.leave();
back = await again();
p = back.p;
check("killed in the middle of Everyone try: it is back", p.room!.up, `${back.ms} ms`);
let left = 0;
for (let i = 0; i < 40; i++) {
  left = ours().length;
  if (left <= 1) break;
  await wait(500);
}
check("the copies are cleared away, and only they", left === 1, `${many} before, ${left} now`);
await sit(p);
p.forgetDelays();
await p.line([[0.2, 0.6], [0.4, 0.65]], 300);
await wait(500);
check("and the computer goes on", p.delays.length > 5);

// ---- the server is stopped properly, twice in a row ----
run("systemctl", "--user", "restart", unit);
await wait(1_500);
run("systemctl", "--user", "restart", unit);
p.leave();
back = await again();
p = back.p;
check("restarted twice in a row: it is back", p.room!.up, `${back.ms} ms`);

// ---- somebody's line drops without a word while they have the mouse ----
const gone = new Person(url);
await gone.until("a room", (r) => r.up);
await sit(gone);
const n = gone.n;
(gone.ws as unknown as { _socket: { pause(): void } })._socket.pause(); // no answer from them any more, and no goodbye
const t = performance.now();
await p.until("free", (r) => r.seat.who !== n, 30_000);
check("a line that goes dead gives the mouse back", true, `${((performance.now() - t) / 1000).toFixed(1)} s`);
gone.ws.terminate();

// ---- the computer itself stops dead ----
const main = ours()[0]!.id;
run("vx", "machine", "pause", main, "--wait");
const t2 = performance.now();
await p.until("noticed", (r) => !r.up, 15_000);
check("a computer that stops answering is noticed", true, `${((performance.now() - t2) / 1000).toFixed(1)} s`);
run("vx", "machine", "resume", main, "--wait");
const t3 = performance.now();
await p.until("up", (r) => r.up, 15_000);
check("and is used again as soon as it answers", true, `${((performance.now() - t3) / 1000).toFixed(1)} s`);
run("vx", "machine", "stop", main, "--force", "--wait");
const t4 = performance.now();
await p.until("noticed", (r) => !r.up, 15_000);
await p.until("a new one", (r) => r.up, 90_000);
await sit(p);
p.forgetDelays();
await p.line([[0.2, 0.6], [0.4, 0.65]], 300);
await wait(500);
check("a computer that is gone for good is replaced, and the new one works", p.delays.length > 5, `${((performance.now() - t4) / 1000).toFixed(1)} s`);

console.log(bad ? `${bad} did not hold` : "all held");
process.exit(bad ? 1 : 0);
