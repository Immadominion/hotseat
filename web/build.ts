/** Puts the site together in dist/. Every file under /a/ has its contents in its name, so browsers may keep it for ever. */
import { createHash } from "node:crypto";
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { build, transform } from "esbuild";

const root = import.meta.dirname;
const out = `${root}/dist`;
await rm(out, { recursive: true, force: true });
await mkdir(`${out}/a`, { recursive: true });

const js = await build({ entryPoints: [`${root}/src/main.ts`], bundle: true, minify: true, format: "esm", target: "es2022", write: false, legalComments: "none" });
const files = new Map<string, Uint8Array>([["main.js", js.outputFiles[0]!.contents]]);
files.set("mic.js", await readFile(`${root}/src/mic.js`));
for (const f of await readdir(`${root}/pictures`)) if (/\.(avif|svg|webp|png|jpg|woff2|bin)$/.test(f)) files.set(f, await readFile(`${root}/pictures/${f}`));
let css = await readFile(`${root}/style.css`, "utf8");
// One brace too many and a browser drops the rule after it without a word.
const slips = (await transform(css, { loader: "css" })).warnings;
if (slips.length) throw new Error(slips.map((w) => `style.css:${w.location?.line}: ${w.text}`).join("\n"));
let html = await readFile(`${root}/index.html`, "utf8");

const named = new Map<string, string>();
const name = (f: string, body: Uint8Array | string) => {
  const dot = f.lastIndexOf(".");
  const n = `${f.slice(0, dot)}.${createHash("sha256").update(body).digest("hex").slice(0, 10)}${f.slice(dot)}`;
  named.set(`/a/${f}`, `/a/${n}`);
  return n;
};
for (const [f, body] of files) await writeFile(`${out}/a/${name(f, body)}`, body);
const swap = (s: string) => [...named].sort((a, b) => b[0].length - a[0].length).reduce((t, [from, to]) => t.replaceAll(from, to), s);
css = swap(css);
await writeFile(`${out}/a/${name("style.css", css)}`, css);
await writeFile(`${out}/index.html`, swap(html));
for (const f of ["terms.html", "docs.html", "credits.html"]) await writeFile(`${out}/${f}`, swap(await readFile(`${root}/${f}`, "utf8")));
await cp(`${root}/../art/type/OFL.txt`, `${out}/a/google-sans-flex-licence.txt`);
console.log([...named.values()].join("\n"));
