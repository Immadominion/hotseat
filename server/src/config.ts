/** Every choice that might change, in one place. */
import { FIRST, game } from "./games.ts";

const env = process.env;
const num = (name: string, or: number) => (env[name] && Number.isFinite(Number(env[name])) ? Number(env[name]) : or);
function pick(p: string): string {
  if (game(p)) return p;
  throw new Error(`no game called ${p}`);
}

const twitch = env.TWITCH_ID && env.TWITCH_SECRET ? { id: env.TWITCH_ID, secret: env.TWITCH_SECRET, auth: env.TWITCH_AUTH, api: env.TWITCH_API, ingests: env.TWITCH_INGESTS } : undefined;
const [w, h, kbps] = (env.HOTSEAT_STREAM ?? "1920x1080x4500").split("x").map(Number) as [number, number, number];

export const config = {
  /** The product's name. Change it here and it changes everywhere. */
  name: env.HOTSEAT_NAME ?? "Hotseat",
  port: num("PORT", 8080),
  /** How many proxies of our own stand in front. What a visitor writes in the address header is never believed. */
  proxies: num("HOTSEAT_PROXIES", 0),
  /** Where we listen. With a proxy on this same machine that is 127.0.0.1, so that nobody gets past it. */
  listen: env.HOTSEAT_LISTEN || undefined,
  /** The disk our computers start from. */
  golden: env.HOTSEAT_GOLDEN ?? "hotseat-golden",
  /** What the house computer plays, and every new room until its owner picks something else. */
  program: pick(env.HOTSEAT_PROGRAM ?? FIRST),
  cpus: num("HOTSEAT_CPUS", 1),
  memoryMiB: num("HOTSEAT_MEMORY_MIB", 768),
  /** Copies running at once, over every room. Measured on this machine, not guessed: see CHECKS.md. */
  copies: num("HOTSEAT_COPIES", 8),
  /** How many of them a stream on the air costs. */
  streamCosts: num("HOTSEAT_STREAM_COSTS", 2),
  /** Copies in one round on the front page. */
  houseCopies: num("HOTSEAT_HOUSE_COPIES", 4),
  /** How long a turn is until the streamer says otherwise. */
  turnMs: num("HOTSEAT_TURN_S", 60) * 1000,
  tryMs: num("HOTSEAT_TRY_S", 180) * 1000,
  /** Where people reach us. */
  address: (env.HOTSEAT_ADDRESS ?? `http://localhost:${num("PORT", 8080)}`).replace(/\/+$/, ""),
  /** Where somebody whose work or name is here can reach a person. Nothing said, and the pages leave that sentence out. */
  contact: env.HOTSEAT_CONTACT ?? "",
  /** The disk the computers are on, and how much of it we leave alone. */
  disk: env.HOTSEAT_DISK ?? "/var/lib/virtax",
  spareGiB: num("HOTSEAT_SPARE_GIB", 3),
  /** Accounts, rooms and paid turns. Back this folder up; nobody else may read it. */
  data: env.HOTSEAT_DATA ?? `${env.HOME ?? "."}/.hotseat`,
  /** Nothing to do with Twitch works until both of these are there. */
  twitch,
  /** Until this is "yes", every stream goes to Twitch in its test mode and nobody can see it. */
  onAir: env.HOTSEAT_ON_AIR === "yes",
  /** Bits as well as channel points. Off: see DECISIONS.md. */
  bits: env.HOTSEAT_BITS === "yes",
  /** What a turn costs in them. */
  bitsCost: num("HOTSEAT_BITS_COST", 100),
  /** Turns paid from a wallet, straight to the streamer's: which network, and who checks and moves the payments. We never hold any of it.
   *  Real money, so it is off until somebody says "yes". */
  pay: env.HOTSEAT_PAY !== "yes" ? undefined : { net: env.HOTSEAT_PAY_NET ?? "base", to: env.HOTSEAT_PAY_TO ?? "https://facilitator.payai.network" },
  stream: { w, h, fps: 30, kbps },
  /** Streamers' computers awake at once, and streams at once. */
  rooms: num("HOTSEAT_ROOMS", 4),
  streams: num("HOTSEAT_STREAMS", 2),
  /** A streamer whose page has been gone this long is taken off the air. */
  awayMs: num("HOTSEAT_AWAY_S", 600) * 1000,
  /** A streamer's computer nobody is using goes to sleep after this long. */
  sleepMs: num("HOTSEAT_SLEEP_S", 60) * 1000,
  /** Rooms of people who began without signing in: how many we keep, and for how many days after their owner was last there. None: they need Twitch. */
  guests: num("HOTSEAT_GUESTS", 60),
  guestDays: num("HOTSEAT_GUEST_DAYS", 7),
  houseTryMs: num("HOTSEAT_HOUSE_TRY_S", 90) * 1000,
};
