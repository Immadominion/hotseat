/** The whole page as it is on this machine, against a server that runs somewhere else. For looking at it before anybody else can.
 *    node look/page.ts [port] [https://where.the.server.is] [folder for stills]     then http://127.0.0.1:8090/
 *  /at/1920x1080 shows it at that size, made to fit the window, and /at/390x844/ada a room of somebody's. /film.js moves a pretend mouse, for recordings; /steps.js holds the grab still.
 *  ?tell=1 has the page say here when each thing was there, in ms, and how many frames a second it draws.
 *  ?thumbs=1 is a phone, ?calm=1 somebody who asked their computer for less movement, ?flat=1 one whose browser has no WebGL.
 *  With GUEST=yes it forgets who the browser is, so a second one beside the first (another port) is a viewer in the streamer's room.
 *  /line?hang=2 leaves the next two calls ringing, /line?down=1 refuses every call, /line?cut=1 cuts the ones that are on,
 *  /line?mute=1 lets nothing through on any of them and says nothing about it. */
import { execFile } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { createServer, request as ask, type IncomingMessage, type ServerResponse } from "node:http";
import { request as safely } from "node:https";
import { connect as plain } from "node:net";
import { connect as locked } from "node:tls";
import { promisify } from "node:util";
import { gzipSync } from "node:zlib";

const PORT = Number(process.argv[2] ?? 8090);
const HERE = `127.0.0.1:${PORT}`;
const there = new URL(process.argv[3] ?? "https://late-mist.boxd.sh");
const web = `${import.meta.dirname}/..`;
const ME = process.env.GUEST === "yes" ? [] : ["cookie"];
const TYPES: Record<string, string> = { html: "text/html; charset=utf-8", js: "text/javascript", css: "text/css", avif: "image/avif", svg: "image/svg+xml", woff2: "font/woff2", txt: "text/plain", bin: "application/octet-stream" };

/** Browsers that are not this one. */
const AS: Record<string, string> = {
  "?thumbs=1": `<script>const was = matchMedia; window.matchMedia = (q) => (/hover: none/.test(q) ? { matches: true, addEventListener() {} } : /hover: hover/.test(q) ? { matches: false, addEventListener() {} } : was.call(window, q));</script>`,
  "?calm=1": `<script>const was = matchMedia; window.matchMedia = (q) => (q.includes("reduced-motion") ? { matches: true, addEventListener() {} } : was.call(window, q));</script>`,
  "?tell=1": `<script>const T = {}, was = performance.mark.bind(performance); performance.mark = (n, o) => ((T[n] ??= Math.round(performance.now())), was(n, o)); addEventListener("DOMContentLoaded", () => (T.html = Math.round(performance.now()))); setTimeout(() => { let n = 0; const t = performance.now(), go = () => (++n < 120 ? requestAnimationFrame(go) : fetch("/tell", { method: "POST", body: JSON.stringify({ ...T, frames: Math.round(120000 / (performance.now() - t)), slow: hotseat.slow, size: [innerWidth, innerHeight, devicePixelRatio] }) })); go(); }, 15000);</script>`,
  "?flat=1": `<script>const was = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, o) { return k === "webgl2" ? null : was.call(this, k, o); };</script>`,
};

const line = { hang: 0, down: 0, mute: 0, calls: [] as string[], on: new Set<() => void>() };
const s = createServer(async (q, r) => {
  if (q.headers.host !== HERE) return void r.writeHead(403).end();
  const { pathname: path, search } = new URL(q.url!, "http://x");
  const at = /^\/at\/(\d+)x(\d+)(\/[a-z0-9_-]{1,40})?$/i.exec(path);
  if (at)
    return void r.writeHead(200, { "content-type": TYPES.html! }).end(`<!doctype html><title>${at[0]}</title><style>body{margin:0;background:#888;overflow:hidden}iframe{border:0;position:fixed;left:8px;top:8px;transform-origin:0 0}</style>
<iframe src="${at[3] ?? "/"}${search.replace(/[^\w?=&.-]/g, "")}" style="width:${at[1]}px;height:${at[2]}px"></iframe><script>const f = document.querySelector("iframe"); (onresize = () => { const h = outerHeight - innerHeight < 60 ? innerHeight : Math.min(innerHeight, outerHeight - 137); f.style.top = innerHeight - h + 8 + "px"; f.style.transform = \`scale(\${Math.min(1, (innerWidth - 16) / ${at[1]}, (h - 16) / ${at[2]})})\`; })() /* the bar of a browser that is being driven comes and goes, and the page stays where it is */</script>`);
  if (path === "/film.js" || path === "/steps.js") return void r.writeHead(200, { "content-type": TYPES.js!, "cache-control": "no-store" }).end(await readFile(`${import.meta.dirname}${path}`));
  const save = /^\/save\/([a-z0-9-]{1,40})$/.exec(path);
  if (save && q.method === "POST" && process.argv[4]) {
    if (q.headers.origin !== `http://${HERE}`) return void r.writeHead(403).end();
    const parts: Buffer[] = [];
    let size = 0;
    for await (const c of q) {
      if ((size += (c as Buffer).length) > 40e6) return void r.writeHead(413, { connection: "close" }).end();
      parts.push(c as Buffer);
    }
    await writeFile(`${process.argv[4]}/${save[1]}.png`, Buffer.concat(parts));
    return void r.writeHead(204).end();
  }
  if (path === "/tell") {
    q.setEncoding("utf8").on("data", (d) => console.log(new Date().toISOString().slice(11, 19), d.slice(0, 2000)));
    return void r.writeHead(204).end();
  }
  if (path === "/line") {
    const o = new URLSearchParams(search);
    if (o.has("hang")) line.hang = Number(o.get("hang"));
    if (o.has("down")) line.down = Number(o.get("down"));
    if (o.has("mute")) line.mute = Number(o.get("mute"));
    if (o.has("cut")) for (const cut of line.on) cut();
    return void r.end(JSON.stringify({ ...line, on: line.on.size, calls: line.calls.splice(0) }));
  }
  // The page and its files are the ones here. Everything else, from opening a room to paying, is the server's.
  const page = path === "/" || /^\/([a-z]+-[a-z]+-\d+|(?!start$|games$|docs$|terms$|credits$|making$|mcp$)[a-z0-9_]{1,25})$/i.test(path) ? "index.html" : "";
  if (q.method !== "GET" || !(page || path.startsWith("/a/"))) return void on(q, r);
  try {
    if (page) await promisify(execFile)("node", [`${web}/build.ts`]);
    const file = page || /^\/(a\/[a-zA-Z0-9.-]+)$/.exec(path)![1]!;
    let body: Buffer = await readFile(`${web}/dist/${file}`);
    if (page) body = Buffer.from(body.toString().replaceAll("{{name}}", "Hotseat").replaceAll("{{twitch}}", process.env.TWITCH === "no" ? "" : "yes").replaceAll("{{room}}", path.length > 1 ? "yes" : "").replace("<head>", `<head>${AS[search] ?? ""}`));
    r.writeHead(200, { "content-type": TYPES[file.split(".").at(-1)!] ?? "", "content-encoding": "gzip", "cache-control": "no-store" }).end(gzipSync(body, { level: 1 }));
  } catch (e) {
    r.writeHead(500).end(String((e as { stderr?: string }).stderr || e));
  }
});
function on(q: IncomingMessage, r: ServerResponse): void {
  const headers: Record<string, string> = { host: there.host };
  for (const k of [...ME, "content-type", "content-length"]) if (q.headers[k]) headers[k] = String(q.headers[k]);
  if (q.headers.origin === `http://${HERE}`) headers.origin = there.origin;
  const up = (there.protocol === "https:" ? safely : ask)({ host: there.hostname, port: there.port, path: q.url, method: q.method, headers }, (a) => (r.writeHead(a.statusCode!, a.headers), a.pipe(r)));
  up.on("error", () => r.writeHead(502).end());
  q.pipe(up);
}
s.on("upgrade", (q, sock, first) => {
  if (q.headers.host !== HERE || q.headers.origin !== `http://${HERE}` || q.url !== "/live") return void sock.destroy();
  const what = line.down ? "refused" : line.hang > 0 ? "hung" : "through";
  line.calls.push(`${new Date().toISOString().slice(17, 23)} ${what}`);
  if (line.down) return void sock.destroy();
  if (line.hang > 0) return void (line.hang--, sock.on("error", () => {}));
  const port = Number(there.port || (there.protocol === "https:" ? 443 : 80));
  const up = there.protocol === "https:" ? locked({ host: there.hostname, port, servername: there.hostname }) : plain(port, there.hostname);
  const cut = () => (up.destroy(), sock.destroy(), line.on.delete(cut));
  line.on.add(cut);
  for (const end of [up, sock]) end.on("error", cut).on("close", cut);
  const lines = [`GET ${q.url} HTTP/1.1`, `Host: ${there.host}`, `Origin: ${there.origin}`];
  for (const k of ["upgrade", "connection", "sec-websocket-key", "sec-websocket-version", "sec-websocket-extensions", ...ME]) if (q.headers[k]) lines.push(`${k}: ${q.headers[k]}`);
  up.write(`${lines.join("\r\n")}\r\n\r\n`);
  up.write(first);
  up.on("data", (d) => line.mute || sock.write(d));
  sock.on("data", (d) => line.mute || up.write(d));
});
s.listen(PORT, "127.0.0.1", () => console.log(`http://${HERE}/ against ${there.origin}`));
