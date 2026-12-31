/** The whole server on this computer, with every game really running. For working on the page.
 *    sh ops/games.sh once, then:  PORT=8098 node server/test/local.ts        and http://localhost:8098/ */
import { existsSync, mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import { registerHooks } from "node:module";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";

// Nothing of this goes into the folder a real server keeps its people in.
process.env.HOTSEAT_DATA ??= mkdtempSync(`${tmpdir()}/hotseat-`);
process.env.HOTSEAT_DISK ??= tmpdir();
process.env.HOTSEAT_GAMES_AT ??= "here";

// Nor does money ever move from here: test dollars, and somebody who says yes to every payment and does nothing.
if (!process.env.HOTSEAT_PAY_TO) {
  const yes = createServer((req, res) => {
    req.resume();
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(req.url === "/verify" ? { isValid: true } : { success: true, transaction: `0x${"0".repeat(63)}1` }));
  }).listen(0, "127.0.0.1");
  await new Promise((ok) => yes.once("listening", ok));
  process.env.HOTSEAT_PAY_TO = `http://127.0.0.1:${(yes.address() as AddressInfo).port}/`;
  process.env.HOTSEAT_PAY_NET = "base-sepolia";
  process.env.HOTSEAT_PAY ??= "yes";
}

// With the mixer built (make -C mixer mixer) one can really go live from here. Without it, streams go nowhere.
const mixes = existsSync(new URL("../../mixer/mixer", import.meta.url));
registerHooks({
  resolve: (what, from, next) => next((what === "./cloud.ts" && from.parentURL?.endsWith("/src/main.ts")) || (!mixes && what === "./mixer.ts" && from.parentURL?.endsWith("/src/onair.ts")) ? new URL("pretend.ts", import.meta.url).href : what, from),
});
await import("../src/main.ts");
