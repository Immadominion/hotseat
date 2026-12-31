/** Where a stream can go: X, YouTube, Twitch, Kick, or anywhere else that takes RTMP. The streamer pastes the address and the key they
 *  were given there. A key is kept sealed on this server, goes down the pipe to the mixer, and is never shown, logged or sent back. */
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { No } from "./twitch.ts";

export type Way = "x" | "youtube" | "twitch" | "kick" | "other";
export const WAYS: Record<Way, { name: string; to?: string }> = {
  x: { name: "X" },
  youtube: { name: "YouTube", to: "rtmp://a.rtmp.youtube.com/live2" },
  twitch: { name: "Twitch", to: "rtmp://ingest.global-contribute.live-video.net/app" },
  kick: { name: "Kick" },
  other: { name: "the other side" },
};
export const isWay = (x: unknown): x is Way => typeof x === "string" && Object.hasOwn(WAYS, x);

/** What nobody outside may make us call. */
const OURS = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const) OURS.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [["::", 128], ["::1", 128], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8], ["64:ff9b::", 96], ["2002::", 16]] as const) OURS.addSubnet(net, bits, "ipv6");
export const ours = (ip: string): boolean => {
  const four = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)?.[1];
  return four ? OURS.check(four, "ipv4") : OURS.check(ip, isIP(ip) === 6 ? "ipv6" : "ipv4");
};
/** For a stream that ends on this very computer, while working on it. */
const ANYWHERE = process.env.HOTSEAT_ANYWHERE === "yes";

/** Reads what was pasted. People paste the whole thing into either field, with spaces around it. */
export function read(kind: Way, to: string, key: string): { to: string; key: string } {
  let [a, k] = [to.trim() || WAYS[kind].to || "", key.trim()];
  if (/^rtmps?:\/\//i.test(k)) [a, k] = k.startsWith(a) && a ? [a, k.slice(a.length).replace(/^\/+/, "")] : [k.slice(0, k.lastIndexOf("/")), k.slice(k.lastIndexOf("/") + 1)];
  if (!a) throw new No(400, `Paste the address ${WAYS[kind].name} gave you too. It begins with rtmp.`);
  let u: URL;
  try {
    u = new URL(a);
  } catch {
    throw new No(400, "That address is not complete. It begins with rtmp:// or rtmps://.");
  }
  if (!/^rtmps?:$/.test(u.protocol) || !u.hostname || a.length > 300) throw new No(400, "The address has to begin with rtmp:// or rtmps://.");
  if (!k) throw new No(400, "The stream key is missing.");
  if (!/^[\x21-\x7e]{4,400}$/.test(k)) throw new No(400, "That does not look like a stream key.");
  return { to: a.replace(/\/+$/, ""), key: k };
}

/** The one address to send to. Asked again every time it is used, because a name can point somewhere else tomorrow. */
export async function reach({ to, key }: { to: string; key: string }): Promise<string> {
  const host = new URL(to).hostname.replace(/^\[|\]$/g, "");
  if (!ANYWHERE) {
    const all = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
    if (!all.length) throw new No(400, "Nobody answers at that address. Copy it again.");
    if (all.some((x) => ours(x.address))) throw new No(400, "We can't send a stream to that address.");
  }
  return `${to}/${key}`;
}
