/** Twitch, in the few things we ask of it. Nothing here ever logs a token or a key. */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { IncomingHttpHeaders } from "node:http";
import type { Account, Store, Tokens } from "./store.ts";

export interface TwitchOptions {
  id: string;
  secret: string;
  /** Where people reach us, without a slash at the end. */
  address: string;
  /** Signs what Twitch sends us. */
  hook: string;
  /** Streams go to Twitch but are shown to nobody. */
  test: boolean;
  /** Bits as well as channel points. */
  bits: boolean;
  auth?: string | undefined;
  api?: string | undefined;
  ingests?: string | undefined;
}

/** Twitch did not answer. Worth trying again. */
export class Down extends Error {}
/** Twitch said no, and this is what it said. */
export class No extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface Redeemed {
  id: string;
  owner: string;
  person: string;
  name: string;
  reward: string;
  source: "points" | "bits";
  at: number;
}
export type Heard = { kind: "check"; challenge: string } | { kind: "redeemed"; message: string; redeemed: Redeemed } | { kind: "returned"; owner: string; id: string } | { kind: "revoked"; owner: string } | { kind: "other" } | { kind: "bad" };

const POINTS = "channel.channel_points_custom_reward_redemption.add";
const ANSWERED = "channel.channel_points_custom_reward_redemption.update";
const BITS = "channel.custom_power_up_redemption.add";
const OLD_MS = 10 * 60_000;

export class Twitch {
  readonly o: { [K in keyof TwitchOptions]-?: Exclude<TwitchOptions[K], undefined> };
  readonly scopes: string[];
  #store: Store;
  #app: { token: string; until: number } | undefined;
  #fresh = new Map<string, Promise<Tokens>>();

  constructor(o: TwitchOptions, store: Store) {
    this.o = { ...o, auth: o.auth ?? "https://id.twitch.tv/oauth2", api: o.api ?? "https://api.twitch.tv/helix", ingests: o.ingests ?? "https://ingest.twitch.tv/ingests" };
    this.scopes = ["channel:read:stream_key", "channel:manage:redemptions", "user:write:chat", ...(o.bits ? ["channel:manage:power_ups"] : [])];
    this.#store = store;
  }

  // ---- signing in ----

  /** Somebody who only plays gives us their name and nothing else. */
  door(state: string, streams: boolean): string {
    return `${this.o.auth}/authorize?${new URLSearchParams({ response_type: "code", client_id: this.o.id, redirect_uri: `${this.o.address}/twitch/back`, scope: streams ? this.scopes.join(" ") : "", state })}`;
  }

  async signIn(code: string): Promise<{ account: Account; tokens: Tokens; streams: boolean }> {
    const r = (await this.#ask(`${this.o.auth}/token`, {
      method: "POST",
      body: new URLSearchParams({ client_id: this.o.id, client_secret: this.o.secret, code, grant_type: "authorization_code", redirect_uri: `${this.o.address}/twitch/back` }),
    })) as { access_token: string; refresh_token: string; expires_in: number; scope?: string[] };
    const tokens = { access: r.access_token, refresh: r.refresh_token, until: Date.now() + r.expires_in * 1000 };
    const u = (await this.#ask(`${this.o.api}/users`, { headers: this.#head(tokens.access) })) as { data: { id: string; login: string; display_name: string }[] };
    const me = u.data[0];
    if (!me || !/^\d{1,20}$/.test(me.id) || !/^[a-z0-9_]{1,25}$/i.test(me.login)) throw new No(400, "Twitch did not say who you are.");
    return { account: { id: me.id, login: me.login.toLowerCase(), name: clean(me.display_name) || me.login }, tokens, streams: this.scopes.every((s) => r.scope?.includes(s)) };
  }

  /** We asked only for a name, so we do not keep the key to it. */
  async giveBack(t: Tokens): Promise<void> {
    await this.#ask(`${this.o.auth}/revoke`, { method: "POST", body: new URLSearchParams({ client_id: this.o.id, token: t.access }) }).catch(() => {});
  }

  // ---- asking ----

  #head(token: string): Record<string, string> {
    return { authorization: `Bearer ${token}`, "client-id": this.o.id };
  }

  async #ask(url: string, init: RequestInit = {}): Promise<unknown> {
    let r: Response;
    let text: string;
    try {
      r = await fetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(8_000) });
      text = await r.text();
    } catch {
      throw new Down("Twitch is not answering.");
    }
    if (r.status >= 500 || r.status === 429) throw new Down("Twitch is not answering.");
    let body: { message?: string } = {};
    try {
      body = text ? (JSON.parse(text) as typeof body) : {};
    } catch {
      if (r.ok) throw new Down("Twitch answered with nonsense.");
    }
    if (!r.ok) throw new No(r.status, clean(body.message ?? "") || `Twitch said no (${r.status}).`);
    return body;
  }

  /** As the streamer. A token that has run out is renewed once, by one caller, for everybody waiting. */
  async #as<T>(owner: string, method: string, path: string, body?: unknown): Promise<T> {
    let t = this.#store.tokens(owner);
    if (!t) throw new No(401, "Twitch signed you out.");
    if (t.until - Date.now() < 60_000) t = await this.#renew(owner, t);
    const go = (access: string) =>
      this.#ask(`${this.o.api}${path}`, { method, headers: { ...this.#head(access), ...(body ? { "content-type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }) as Promise<T>;
    try {
      return await go(t.access);
    } catch (e) {
      if (!(e instanceof No) || e.status !== 401) throw e;
      return await go((await this.#renew(owner, t)).access);
    }
  }
  #renew(owner: string, t: Tokens): Promise<Tokens> {
    const now = this.#store.tokens(owner);
    if (now && now.access !== t.access) return Promise.resolve(now);
    let p = this.#fresh.get(owner);
    if (!p) {
      p = (async () => {
        try {
          const r = (await this.#ask(`${this.o.auth}/token`, {
            method: "POST",
            body: new URLSearchParams({ client_id: this.o.id, client_secret: this.o.secret, grant_type: "refresh_token", refresh_token: t.refresh }),
          })) as { access_token: string; refresh_token: string; expires_in: number };
          const next = { access: r.access_token, refresh: r.refresh_token, until: Date.now() + r.expires_in * 1000 };
          this.#store.keep(owner, next);
          return next;
        } catch (e) {
          if (e instanceof No) {
            this.#store.drop(owner);
            throw new No(401, "Twitch signed you out.");
          }
          throw e;
        } finally {
          this.#fresh.delete(owner);
        }
      })();
      this.#fresh.set(owner, p);
    }
    return p;
  }

  async #ours(): Promise<string> {
    if (this.#app && this.#app.until - Date.now() > 60_000) return this.#app.token;
    const r = (await this.#ask(`${this.o.auth}/token`, { method: "POST", body: new URLSearchParams({ client_id: this.o.id, client_secret: this.o.secret, grant_type: "client_credentials" }) })) as { access_token: string; expires_in: number };
    this.#app = { token: r.access_token, until: Date.now() + r.expires_in * 1000 };
    return r.access_token;
  }

  // ---- going live ----

  /** Where to send the stream. It holds the key, so it must only ever be handed to the mixer. */
  async way(owner: string): Promise<string> {
    const [k, i] = await Promise.all([
      this.#as<{ data: { stream_key: string }[] }>(owner, "GET", `/streams/key?broadcaster_id=${owner}`),
      this.#ask(this.o.ingests) as Promise<{ ingests: { url_template: string; url_template_secure?: string }[] }>,
    ]);
    const key = k.data[0]?.stream_key;
    const at = i.ingests[0];
    if (!key || !/^[\w-]+$/.test(key) || !at) throw new No(400, "Twitch gave no stream key.");
    const url = (at.url_template_secure ?? at.url_template).replace("{stream_key}", key);
    if (!/^rtmps?:\/\//.test(url)) throw new No(400, "Twitch gave no place to send to.");
    return this.o.test ? `${url}?bandwidthtest=true` : url;
  }

  /** Is the channel live, as Twitch sees it? */
  async live(owner: string): Promise<boolean> {
    return (await this.#as<{ data: unknown[] }>(owner, "GET", `/streams?user_id=${owner}`)).data.length > 0;
  }

  async say(owner: string, message: string): Promise<void> {
    await this.#as(owner, "POST", "/chat/messages", { broadcaster_id: owner, sender_id: owner, message });
  }

  // ---- paying for a turn ----

  #kind(source: "points" | "bits") {
    return source === "points" ? { path: "/channel_points/custom_rewards", events: [POINTS, ANSWERED] } : { path: "/bits/custom_power_ups", events: [BITS] };
  }

  /** The button on their channel. Made once, then only switched on and off. */
  async button(owner: string, source: "points" | "bits", had: string, title: string, cost: number, prompt: string): Promise<string> {
    const { path } = this.#kind(source);
    const as = `${path}?broadcaster_id=${owner}`;
    if (had)
      try {
        await this.#as(owner, "PATCH", `${as}&id=${had}`, { is_enabled: true, is_paused: false });
        return had;
      } catch (e) {
        if (!(e instanceof No) || e.status !== 404) throw e; // they removed it on Twitch: make another
      }
    const body = source === "points" ? { title, cost, prompt, is_enabled: true, should_redemptions_skip_request_queue: false } : { title, bits: cost, prompt, is_user_input_required: false };
    try {
      const r = await this.#as<{ data: { id: string }[] }>(owner, "POST", as, body);
      return r.data[0]!.id;
    } catch (e) {
      if (!(e instanceof No) || e.status !== 400) throw e;
      // There is one by that name already. If it is ours, use it.
      const all = await this.#as<{ data: { id: string; title: string }[] }>(owner, "GET", `${as}&only_manageable_rewards=true`);
      const ours = all.data.find((x) => x.title === title);
      if (!ours) throw e;
      return ours.id;
    }
  }
  async press(owner: string, source: "points" | "bits", reward: string, set: { is_enabled?: boolean; is_paused?: boolean; cost?: number; prompt?: string }): Promise<void> {
    if (reward) await this.#as(owner, "PATCH", `${this.#kind(source).path}?broadcaster_id=${owner}&id=${reward}`, set);
  }

  /** Points that were spent and are still waiting for our answer. Nothing Twitch tells us may be the only word we have. */
  async waiting(owner: string, reward: string): Promise<Redeemed[]> {
    const r = await this.#as<{ data: { id: string; user_id: string; user_name: string; redeemed_at: string }[] }>(
      owner,
      "GET",
      `/channel_points/custom_rewards/redemptions?broadcaster_id=${owner}&reward_id=${reward}&status=UNFULFILLED&sort=OLDEST&first=50`,
    );
    return r.data.map((x) => ({ id: x.id, owner, person: x.user_id, name: clean(x.user_name), reward, source: "points", at: Date.parse(x.redeemed_at) || Date.now() }));
  }
  /** Had their turn, or gets their points back. */
  async answer(owner: string, reward: string, id: string, had: boolean): Promise<void> {
    await this.#as(owner, "PATCH", `/channel_points/custom_rewards/redemptions?broadcaster_id=${owner}&reward_id=${reward}&id=${encodeURIComponent(id)}`, { status: had ? "FULFILLED" : "CANCELED" });
  }

  async listen(owner: string, source: "points" | "bits"): Promise<void> {
    for (const type of this.#kind(source).events) await this.#hear(owner, type);
  }
  async #hear(owner: string, type: string, again = false): Promise<void> {
    const token = await this.#ours();
    try {
      await this.#ask(`${this.o.api}/eventsub/subscriptions`, {
        method: "POST",
        headers: { ...this.#head(token), "content-type": "application/json" },
        body: JSON.stringify({ type, version: "1", condition: { broadcaster_user_id: owner }, transport: { method: "webhook", callback: `${this.o.address}/twitch/events`, secret: this.o.hook } }),
      });
    } catch (e) {
      if (e instanceof No && e.status === 409) return; // we are listening already
      if (!(e instanceof No) || e.status !== 401 || again) throw e;
      if (this.#app?.token === token) this.#app = undefined; // no good any more, whatever it said about its age
      await this.#hear(owner, type, true);
    }
  }

  /** Something arrived that says it is from Twitch. */
  hear(h: IncomingHttpHeaders, raw: Buffer, now = Date.now()): Heard {
    const one = (n: string) => (typeof h[n] === "string" ? (h[n] as string) : "");
    const id = one("twitch-eventsub-message-id");
    const at = one("twitch-eventsub-message-timestamp");
    const sign = Buffer.from(one("twitch-eventsub-message-signature"));
    const right = Buffer.from(`sha256=${createHmac("sha256", this.o.hook).update(id + at).update(raw).digest("hex")}`);
    if (!id || sign.length !== right.length || !timingSafeEqual(sign, right)) return { kind: "bad" };
    const age = now - Date.parse(at);
    if (!(age < OLD_MS && age > -OLD_MS)) return { kind: "bad" };
    let b: { challenge?: string; subscription?: { type?: string; condition?: { broadcaster_user_id?: string } }; event?: Record<string, never> & { id?: string } };
    try {
      b = JSON.parse(raw.toString()) as typeof b;
    } catch {
      return { kind: "bad" };
    }
    const type = one("twitch-eventsub-message-type");
    if (type === "webhook_callback_verification") return { kind: "check", challenge: String(b.challenge ?? "") };
    if (type === "revocation") return { kind: "revoked", owner: String(b.subscription?.condition?.broadcaster_user_id ?? "") };
    const what = b.subscription?.type;
    if (type !== "notification" || (what !== POINTS && what !== BITS && what !== ANSWERED)) return { kind: "other" };
    const e = b.event as unknown as { id: string; broadcaster_user_id: string; user_id: string; user_name: string; redeemed_at: string; reward?: { id: string }; custom_power_up?: { id: string }; status?: string };
    if (!e?.id || !e.broadcaster_user_id || !e.user_id) return { kind: "bad" };
    // They write it both ways.
    if (what === ANSWERED) return /^cancell?ed$/i.test(String(e.status)) ? { kind: "returned", owner: String(e.broadcaster_user_id), id: String(e.id) } : { kind: "other" };
    const source = what === POINTS ? "points" : "bits";
    return {
      kind: "redeemed",
      message: id,
      redeemed: { id: String(e.id), owner: String(e.broadcaster_user_id), person: String(e.user_id), name: clean(String(e.user_name ?? "")), reward: String((e.reward ?? e.custom_power_up)?.id ?? ""), source, at: Date.parse(e.redeemed_at) || now },
    };
  }
}

/** Somebody else's words, made safe to show: one short line, no tricks. */
export function clean(s: string): string {
  return s
    .replace(/[\p{C}\p{Zl}\p{Zp}]/gu, "")
    .trim()
    .slice(0, 80);
}
