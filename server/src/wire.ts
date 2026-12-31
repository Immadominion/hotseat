/** The bytes. `seat` (inside the computer) and browsers speak nearly the same language on purpose:
 *  a picture is passed on without being touched, and an input is passed on after we check who sent it. */

export const FROM_SEAT = { hello: 1, video: 2, sound: 3, pong: 4, news: 5 } as const;
export const TO_SEAT = { move: 1, button: 2, wheel: 3, key: 4, letgo: 5, refresh: 6, layers: 7, ping: 8, hand: 9, game: 10, pad: 11, who: 12, point: 13, note: 14 } as const;
/** A game comes in parts: what it is, the name of a file, the bytes of that file, and go. */
export const PART = { words: 0, bytes: 1, go: 2, file: 3 } as const;

/** Browser side. Server to browser: 1 video, 2 sound, 3 pointers. Browser to server: 1..4 as TO_SEAT, 9 pointer, 11 what is held on a
 *  controller (u32 seq, u16 as in guest/arcade/show.hpp; which controller that is, we know). */
export const TO_WEB = { video: 1, sound: 2, pointers: 3 } as const;
export const FROM_WEB = { pointer: 9 } as const;

export const FULL = 0;
export const SMALL = 1;

export function toSeat(type: number, payload?: Uint8Array): Buffer {
  const n = payload?.length ?? 0;
  const b = Buffer.allocUnsafe(5 + n);
  b.writeUInt32LE(1 + n, 0);
  b[4] = type;
  if (payload) b.set(payload, 5);
  return b;
}

/** A name as a computer is given it: at most 25 whole characters in 100 bytes, and nothing in it that is not a letter to look at. */
export function shortName(name: string, most = 25): string {
  let out = "";
  let left = most * 4;
  let n = 0;
  const plain = name.slice(0, 1000).normalize("NFC").replace(/\s+/gu, " ").replace(/[\p{C}\p{Zl}\p{Zp}]/gu, "").trim();
  for (const { segment } of new Intl.Segmenter("en").segment(plain)) {
    left -= Buffer.byteLength(segment);
    if (++n > most || left < 0) break;
    out += segment;
  }
  return out.trim();
}

/** Whose hand is on the mouse, or with the top bit set whose was last: the colour, and then the name.
 *  A computer from before names reads the first four bytes and leaves the rest. */
export function handTo(colour: string, here: boolean, name = ""): Buffer {
  const rgb = Buffer.alloc(4);
  rgb.writeUInt32LE((parseInt(colour.slice(1), 16) | (here ? 0 : 0x80000000)) >>> 0);
  return Buffer.concat([rgb, Buffer.from(shortName(name))]);
}

/** Cuts a byte stream back into messages. */
export class Cutter {
  #parts: Buffer[] = [];
  #have = 0;
  readonly #max: number;

  constructor(max = 4 << 20) {
    this.#max = max;
  }

  *feed(chunk: Buffer): Generator<{ type: number; body: Buffer }> {
    this.#parts.push(chunk);
    this.#have += chunk.length;
    while (this.#have >= 5) {
      const head = this.#peek(4).readUInt32LE(0);
      if (head < 1 || head > this.#max) throw new Error("not a seat");
      if (this.#have < 4 + head) return;
      const whole = this.#take(4 + head);
      yield { type: whole[4]!, body: whole.subarray(5) };
    }
  }

  #peek(n: number): Buffer {
    if (this.#parts[0]!.length < n) this.#parts = [Buffer.concat(this.#parts)];
    return this.#parts[0]!;
  }

  #take(n: number): Buffer {
    if (this.#parts[0]!.length < n) this.#parts = [Buffer.concat(this.#parts)];
    const first = this.#parts[0]!;
    this.#have -= n;
    if (first.length === n) this.#parts.shift();
    else this.#parts[0] = first.subarray(n);
    return first.subarray(0, n);
  }
}
