/** Saves what a computer shows right now.   node test/look.ts ADDRESS file.h264 [seconds] */
import { writeFileSync } from "node:fs";
import { Screen } from "../src/screen.ts";

const [host, file, secs = "1"] = process.argv.slice(2);
const s = new Screen(host!, { name: "", hint: "", keys: false });
const all: Buffer[] = [];
s.on("picture", (p) => p.layer === 0 && all.push(p.data));
setTimeout(() => {
  writeFileSync(file!, Buffer.concat(all));
  console.log(`${all.length} pictures`);
  process.exit(0);
}, Number(secs) * 1000);
