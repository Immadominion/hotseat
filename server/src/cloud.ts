/** Virtax, in the five things we do with it. */
import { randomUUID } from "node:crypto";
import { statfs } from "node:fs/promises";
import { connect, failed, id, type Client } from "virtax";

type Network = Awaited<ReturnType<Client["network"]["create"]>>;

export interface Box {
  id: string;
  ip: string;
  /** Where its seat answers, when that is not the usual port. */
  port?: number;
}
/** One instant of a running computer: its memory, and its disk as it was then. */
export interface Moment {
  point: string;
  disk: string;
}

/** Everything we make carries this, so a restarted server can find it and clear up. */
const OURS = process.env.HOTSEAT_SPACE ? `hotseat-${process.env.HOTSEAT_SPACE}` : "hotseat";

export interface Cloud {
  /** Is there disk left for more? Throws Full if not. */
  roomy(): Promise<void>;
  /** The prepared disk by its name. */
  disk(name: string): Promise<string>;
  /** Starts a fresh computer from a prepared disk. */
  start(disk: string, tag: string): Promise<Box>;
  freeze(box: Box): Promise<Moment>;
  /** Another running computer that carries on from that instant. */
  copy(from: Moment, tag: string): Promise<Box>;
  still(box: Box, on: boolean): Promise<void>;
  drop(box: Box): Promise<void>;
  forget(m: Moment): Promise<void>;
  find(tag: string): Promise<Box | undefined>;
  /** What a computer is for can change: a winning copy becomes the main one. */
  name(box: Box, tag: string): Promise<void>;
  findMoment(tag: string): Promise<Moment | undefined>;
  keepMoment(m: Moment, tag: string): Promise<void>;
  /** Removes everything of ours that is not named here. */
  clear(keep: string[]): Promise<number>;
}

/** Said to whoever asked, so in words they can use. */
export class Full extends Error {
  constructor() {
    super("Our disk is nearly full, so no copies just now. Turns go on as always.");
  }
}

/** A moment that was kept is not there any more. */
export class Gone extends Error {
  constructor() {
    super("What was kept of it is gone.");
  }
}

export async function virtax(o: { cpus: number; memory: number; disk: string; spare: number }): Promise<Cloud> {
  /** Every computer and every kept moment takes disk. We stop while there is still some left for the turns people paid for. */
  const roomy = async () => {
    const s = await statfs(o.disk); // if we cannot tell how much is left, we do not start another
    if (s.bavail * s.bsize < o.spare) throw new Full();
  };
  await statfs(o.disk).catch((e: Error) => {
    throw new Error(`HOTSEAT_DISK must be where Virtax keeps its disks: ${e.message}`);
  });
  const vx: Client = await connect();
  // Computers on one network can always reach each other, so each has a network of its own, with nobody else on it.
  // The way out is shut by hand every single time. A copy does not take the original's word for it.
  const alone = () => vx.network.create({ name: `hotseat-${randomUUID().slice(0, 13)}`, labels: { [OURS]: "alone" } });
  const device = (network: Network) => vx.machine.device.net({ network, name: "eth0", egress: false });
  const unplug = async (network: string) => {
    for (let i = 0; i < 5; i++) {
      try {
        return await vx.network.remove(id.network(network));
      } catch {
        await new Promise((ok) => setTimeout(ok, 200)); // the computer is still letting go of it
      }
    }
  };
  /** Makes a computer on a network of its own, and leaves nothing behind if that fails. */
  const settled = async (options: (d: ReturnType<typeof device>) => Parameters<typeof make>[0]): Promise<Box> => {
    const network = await alone();
    try {
      return await settle(await make(options(device(network))));
    } catch (e) {
      void unplug(network.id);
      throw e;
    }
  };

  const settle = async (made: Awaited<ReturnType<typeof make>>): Promise<Box> => {
    if (!("arrived" in made)) throw new Error("the computer did not start");
    const m = made.arrived;
    const net = m.devices.find((d) => d.kind === "net");
    if (!net || net.kind !== "net") throw new Error("the computer has no address");
    if (net.egress !== false && !(Array.isArray(net.egress) && net.egress.length === 0)) {
      await drop(m.id);
      throw new Error("the computer could reach the internet, so it was removed");
    }
    return { id: m.id, ip: net.ip };
  };
  const make = (options: Parameters<Client["machine"]["create"]>[0]) => vx.machine.create(options as never, { wait: true });
  const drop = async (box: string) => {
    const m = id.machine(box);
    const nets = (await vx.machine.get(m)).devices.flatMap((d) => (d.kind === "net" ? [d.network] : []));
    await vx.machine.stop(m, { force: true, wait: true }).catch(() => {});
    await vx.machine.remove(m, { disks: "all" });
    for (const n of nets) await unplug(n);
  };

  return {
    roomy,
    async disk(name) {
      const [d] = await vx.disk.list({ name });
      if (!d) throw new Error(`there is no disk called ${name}: run ops/golden.sh first`);
      return d.id;
    },
    async start(disk, tag) {
      await roomy();
      const own = await vx.disk.copy(id.disk(disk), { labels: { [OURS]: tag } }, { wait: true });
      const from = await vx.image.oci(own);
      return settled((eth0) => ({ from, cpus: o.cpus, memory: o.memory, command: ["/usr/local/bin/run"], whenItEnds: "restart", devices: [eth0], labels: { [OURS]: tag } }));
    },
    async freeze(box) {
      await roomy();
      const p = await vx.machine.capture(id.machine(box.id), { labels: { [OURS]: "moment" } }, { wait: true });
      const disk = Object.values(p.disks)[0];
      if (!disk) throw new Error("the moment has no disk");
      return { point: p.id, disk };
    },
    async copy(from, tag) {
      await roomy();
      const point = await vx.point.get(id.point(from.point)).catch((e: unknown) => {
        throw failed(e, "missing") ? new Gone() : e;
      });
      if (point.kind !== "oci") throw new Error("not one of ours");
      const image = await vx.image.point(point);
      return settled((eth0) => ({ from: image, devices: [eth0], labels: { [OURS]: tag } }));
    },
    async still(box, on) {
      if (on) await vx.machine.pause(id.machine(box.id), { wait: true });
      else await vx.machine.resume(id.machine(box.id), { wait: true });
    },
    drop: (box) => drop(box.id),
    async forget(m) {
      await vx.point.remove(id.point(m.point));
    },
    async find(tag) {
      const [m] = await vx.machine.list({ labels: { [OURS]: tag } });
      const net = m?.devices.find((d) => d.kind === "net");
      return m && net?.kind === "net" ? { id: m.id, ip: net.ip } : undefined;
    },
    async name(box, tag) {
      await vx.machine.update(id.machine(box.id), { labels: { [OURS]: tag } });
    },
    async findMoment(tag) {
      const p = (await vx.point.list({ labels: { [OURS]: tag } })).find((x) => x.ready && !x.failed);
      const disk = p && Object.values(p.disks)[0];
      return p && disk ? { point: p.id, disk } : undefined;
    },
    async keepMoment(m, tag) {
      await vx.point.update(id.point(m.point), { labels: { [OURS]: tag } });
    },
    async clear(keep) {
      let n = 0;
      for (const m of await vx.machine.list())
        if (m.labels?.[OURS] && !keep.includes(m.id)) {
          await drop(m.id).catch(() => {});
          n++;
        }
      for (const p of await vx.point.list())
        if (["moment", "kept"].includes(p.labels?.[OURS] ?? "") && !keep.includes(p.id)) await vx.point.remove(p).catch(() => {});
      // A network still in use refuses to go, which is what we want.
      for (const w of await vx.network.list()) if (w.labels?.[OURS]) await vx.network.remove(w).catch(() => {});
      return n;
    },
  };
}

/** How many copies this machine may run at once, over every room. A copy counts until it is really gone. */
export class Places {
  readonly most: number;
  #taken = 0;
  constructor(most: number) {
    this.most = most;
  }
  get free(): number {
    return Math.max(0, this.most - this.#taken);
  }
  take(n: number): void {
    this.#taken += n;
  }
  give(n = 1): void {
    this.#taken = Math.max(0, this.#taken - n);
  }
}
