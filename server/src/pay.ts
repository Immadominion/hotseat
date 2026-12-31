/** A turn paid for in dollars, straight from the viewer's wallet (or an AI agent's) to the streamer's. We never hold any of it.
 *  This is x402, version 2: we answer 402 with what it costs, they sign, and a facilitator checks the signature and moves the money.
 *  What has moved cannot come back, so a turn that could not be had is kept for them (den.ts). */
import { randomUUID } from "node:crypto";
import { NETS, units, type Net } from "../../web/src/dollars.ts";
import { No } from "./twitch.ts";
export type { Net };

export interface Need {
  scheme: "exact";
  network: string;
  asset: string;
  amount: string;
  payTo: string;
  maxTimeoutSeconds: number;
  extra: { name: string; version: string };
}
export interface Asked {
  x402Version: 2;
  error?: string;
  resource: { url: string; description: string; mimeType: string };
  accepts: Need[];
}
interface Paying {
  x402Version: number;
  accepted?: Partial<Need>;
  payload?: { signature?: string; authorization?: { from?: string; to?: string; value?: string; validAfter?: string; validBefore?: string; nonce?: string } };
}
/** Signed, checked, and not yet moved. */
export interface Checked {
  payer: string;
  /** The same for the same payment, however often it is sent. */
  id: string;
  move(): Promise<string>;
}

export const MOST_CENTS = 10_000;

// ---- addresses ----

const RC = [1n, 0x8082n, 0x800000000000808an, 0x8000000080008000n, 0x808bn, 0x80000001n, 0x8000000080008081n, 0x8000000000008009n, 0x8an, 0x88n, 0x80008009n, 0x8000000an, 0x8000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n, 0x8000000000008002n, 0x8000000000000080n, 0x800an, 0x800000008000000an, 0x8000000080008081n, 0x8000000000008080n, 0x80000001n, 0x8000000080008008n];
const ROT = [0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14];
const M = (1n << 64n) - 1n;
const rol = (x: bigint, n: number) => (n ? ((x << BigInt(n)) | (x >> BigInt(64 - n))) & M : x);
/** Keccak-256, as Ethereum uses it, for one short text. */
export function keccak(text: string): string {
  const b = Buffer.alloc(136);
  const n = b.write(text, "ascii");
  if (n > 134) throw new Error("too long");
  b[n] = 1;
  b[135]! |= 0x80;
  let s = Array.from({ length: 25 }, (_, i) => (i < 17 ? b.readBigUInt64LE(i * 8) : 0n));
  for (const rc of RC) {
    const c = [0, 1, 2, 3, 4].map((x) => s[x]! ^ s[x + 5]! ^ s[x + 10]! ^ s[x + 15]! ^ s[x + 20]!);
    s = s.map((v, i) => v ^ c[(i + 4) % 5]! ^ rol(c[(i + 1) % 5]!, 1));
    const p = Array<bigint>(25);
    for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) p[y + 5 * ((2 * x + 3 * y) % 5)] = rol(s[x + 5 * y]!, ROT[x + 5 * y]!);
    s = p.map((v, i) => v ^ (~p[5 * Math.floor(i / 5) + ((i + 1) % 5)]! & M & p[5 * Math.floor(i / 5) + ((i + 2) % 5)]!));
    s[0]! ^= rc;
  }
  const out = Buffer.alloc(32);
  for (let i = 0; i < 4; i++) out.writeBigUInt64LE(s[i]!, i * 8);
  return out.toString("hex");
}
/** The address as it should be written, or nothing if a letter in it is wrong. The capitals in it are its check. */
export function wallet(text: string): string | undefined {
  const a = /^0x([0-9a-f]{40})$/i.exec(text.trim())?.[1];
  if (!a || /^0+$/.test(a)) return undefined;
  const low = a.toLowerCase();
  const h = keccak(low);
  const right = [...low].map((c, i) => (parseInt(h[i]!, 16) > 7 ? c.toUpperCase() : c)).join("");
  return a === low || a === a.toUpperCase() || a === right ? `0x${right}` : undefined;
}

// ---- paying ----

export class Pay {
  readonly net: Net;
  #to: string;
  #ask: typeof fetch;
  /** `net`: base or base-sepolia. `to`: the facilitator. */
  constructor(net: string, to: string, ask: typeof fetch = fetch) {
    const n = NETS[net];
    if (!n) throw new Error(`no network called ${net}`);
    this.net = n;
    this.#to = to.replace(/\/+$/, "");
    this.#ask = ask;
  }

  asked(what: { cents: number; to: string; url: string; for: string }, error?: string): Asked {
    return {
      x402Version: 2,
      ...(error ? { error } : {}),
      resource: { url: what.url, description: what.for, mimeType: "application/json" },
      accepts: [{ scheme: "exact", network: this.net.id, asset: this.net.asset, amount: units(what.cents), payTo: what.to, maxTimeoutSeconds: 120, extra: { name: this.net.coin, version: "2" } }],
    };
  }

  /** Is this signed as asked, and is the money there? Nothing has moved yet. */
  async check(asked: Asked, header: unknown): Promise<Checked> {
    const need = asked.accepts[0]!;
    let p: Paying;
    try {
      p = (typeof header === "string" ? JSON.parse(Buffer.from(header, "base64").toString("utf8")) : header) as Paying;
    } catch {
      throw new No(402, "The payment could not be read.");
    }
    const a = p?.payload?.authorization;
    const same = (x: unknown, y: string) => String(x ?? "").toLowerCase() === y.toLowerCase();
    // What they say they accepted counts for nothing. What they signed does.
    if (p?.x402Version !== 2 || !a?.from || !a.nonce || !/^0x[0-9a-f]{64}$/i.test(a.nonce) || !same(a.to, need.payTo) || a.value !== need.amount) throw new No(402, "The payment is not for this turn.");
    const body = JSON.stringify({ x402Version: 2, paymentPayload: { ...p, resource: asked.resource, accepted: need }, paymentRequirements: need });
    const say = async (path: string): Promise<Record<string, unknown>> => {
      const r = await this.#ask(`${this.#to}/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body, signal: AbortSignal.timeout(path === "settle" ? 60_000 : 15_000) }).catch(() => undefined);
      const m = r && ((await r.json().catch(() => undefined)) as Record<string, unknown> | undefined);
      if (!m || typeof m !== "object") throw new No(502, path === "settle" ? "We could not see whether your payment went through. Look in your wallet before you try again." : "Payments don't answer right now. Nothing was taken. Try again in a minute.");
      return m;
    };
    const v = await say("verify");
    if (v.isValid !== true) throw new No(402, why(v.invalidReason));
    return {
      payer: a.from.toLowerCase(),
      id: `usdc-${a.nonce.toLowerCase()}`,
      move: async () => {
        const s = await say("settle");
        if (s.success !== true) throw new No(402, why(s.errorReason));
        return String(s.transaction ?? "") || randomUUID();
      },
    };
  }
}

/** Facilitators have a word for everything. People need three of them. */
function why(reason: unknown): string {
  const r = String(reason ?? "");
  if (/insufficient/i.test(r)) return "There is not enough USDC in that wallet. Nothing was taken.";
  if (/expired|valid_before|validBefore/i.test(r)) return "That took too long. Nothing was taken. Try again.";
  return "The payment did not go through. Nothing was taken.";
}
