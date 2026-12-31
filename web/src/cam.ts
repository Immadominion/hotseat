/** The streamer's camera and microphone: a small square picture and a voice, packed here and sent up a line of their own. */

const SIDE = 480;
const FPS = 30;

/** Puts what comes from one device on the page's own clock. Things arrive late by varying amounts, never early, so the
 *  quickest of the last few seconds says how the two clocks lie. */
class Tick {
  #seen: { at: number; off: number }[] = [];
  #off: number | undefined;
  at(ts: number): number {
    const now = performance.now();
    const off = now - ts;
    this.#seen = this.#seen.filter((s) => now - s.at < 5_000 && s.off < off);
    this.#seen.push({ at: now, off });
    const best = this.#seen[0]!.off;
    // Small corrections creep in; a jump is taken at once.
    this.#off = this.#off === undefined || Math.abs(best - this.#off) > 80 ? best : this.#off + Math.max(-0.2, Math.min(0.2, best - this.#off));
    return ts + this.#off;
  }
}

export class Cam {
  /** What the camera sees, for the streamer to look at. */
  readonly view: HTMLVideoElement;
  /** The room is on the air: send. */
  on = false;
  #changed: () => void;
  #video: MediaStreamTrack | undefined;
  #audio: MediaStreamTrack | undefined;
  #ctx: AudioContext | undefined;
  #ws: WebSocket | undefined;
  #eye: VideoEncoder | undefined;
  #mouth: AudioEncoder | undefined;
  #n = 0;
  #stopped = 0;
  asking = false;
  trouble = "";
  worklet: string;

  constructor(view: HTMLVideoElement, worklet: string, changed: () => void) {
    // Leaving the page switches the camera and the microphone off, also where the browser keeps the page for later.
    addEventListener("pagehide", () => {
      this.on = false;
      void this.see(false);
      void this.hear(false);
      this.#ws?.close();
    });
    this.view = view;
    this.worklet = worklet;
    this.#changed = changed;
  }
  static get works(): boolean {
    return typeof VideoEncoder !== "undefined" && typeof AudioEncoder !== "undefined" && !!navigator.mediaDevices;
  }
  get seen(): boolean {
    return !!this.#video;
  }
  get heard(): boolean {
    return !!this.#audio;
  }

  async see(yes: boolean): Promise<void> {
    if (!yes) {
      this.#video?.stop();
      this.#video = undefined;
      this.view.srcObject = null;
      if (this.#eye?.state !== "closed") this.#eye?.close();
      this.#eye = undefined;
      return this.#changed();
    }
    const t = await this.#ask({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: FPS } } });
    if (!t) return;
    this.#video = t;
    t.onended = () => void this.see(false);
    this.view.srcObject = new MediaStream([t]);
    void this.view.play().catch(() => {});
    void this.#look(t);
    this.#changed();
  }

  async hear(yes: boolean): Promise<void> {
    if (!yes) {
      this.#audio?.stop();
      this.#audio = undefined;
      void this.#ctx?.close();
      this.#ctx = undefined;
      if (this.#mouth?.state !== "closed") this.#mouth?.close();
      this.#mouth = undefined;
      return this.#changed();
    }
    // Their speakers play the computer; without this the stream would have it twice.
    const t = await this.#ask({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (!t) return;
    this.#audio = t;
    t.onended = () => void this.hear(false);
    this.#changed();
    const ctx = (this.#ctx = new AudioContext({ sampleRate: 48_000 }));
    await ctx.audioWorklet.addModule(this.worklet);
    const node = new AudioWorkletNode(ctx, "mic", { numberOfOutputs: 0, channelCount: 1, channelCountMode: "explicit" });
    ctx.createMediaStreamSource(new MediaStream([t])).connect(node);
    const tick = new Tick();
    let n = 0;
    node.port.onmessage = (e: MessageEvent<Float32Array<ArrayBuffer>>) => {
      const at = tick.at(((n + 480) / 48_000) * 1000) - 10;
      n += 480;
      if (!this.#line()) return;
      this.#mouth ??= this.#voice();
      const d = new AudioData({ format: "f32-planar", sampleRate: 48_000, numberOfFrames: 480, numberOfChannels: 1, timestamp: Math.round(at * 1000), data: e.data });
      if (this.#mouth.state === "configured") this.#mouth.encode(d);
      d.close();
    };
  }

  async #ask(what: MediaStreamConstraints): Promise<MediaStreamTrack | undefined> {
    this.asking = true;
    this.trouble = "";
    this.#changed();
    try {
      return (await navigator.mediaDevices.getUserMedia(what)).getTracks()[0];
    } catch (e) {
      const n = (e as DOMException).name;
      const it = what.video ? "camera" : "microphone";
      this.trouble = n === "NotFoundError" ? `No ${it} found.` : n === "NotAllowedError" ? `Your browser is blocking the ${it}.` : `The ${it} is busy.`;
      return undefined;
    } finally {
      this.asking = false;
      this.#changed();
    }
  }

  /** Every new picture, cut to a square. Where the browser allows it this goes on while the page is behind another. */
  async #look(t: MediaStreamTrack): Promise<void> {
    const square = new OffscreenCanvas(SIDE, SIDE);
    const c = square.getContext("2d")!;
    const tick = new Tick();
    let due = 0;
    const one = (f: CanvasImageSource, w: number, h: number, ts: number) => {
      const at = tick.at(ts);
      if (!this.#line() || at < due) return;
      due = Math.max(due + 1000 / FPS, at + 500 / FPS);
      const s = Math.min(w, h);
      c.drawImage(f, (w - s) / 2, (h - s) / 2, s, s, 0, 0, SIDE, SIDE);
      this.#pack(new VideoFrame(square, { timestamp: Math.round(at * 1000) }));
    };
    const Reader = (window as unknown as { MediaStreamTrackProcessor?: new (o: { track: MediaStreamTrack }) => { readable: ReadableStream<VideoFrame> } }).MediaStreamTrackProcessor;
    if (Reader) {
      const r = new Reader({ track: t }).readable.getReader();
      for (;;) {
        const { value: f, done } = await r.read();
        if (done || this.#video !== t) return void f?.close();
        one(f, f.displayWidth, f.displayHeight, f.timestamp / 1000);
        f.close();
      }
    }
    const next = () =>
      this.view.requestVideoFrameCallback((now, m) => {
        if (this.#video !== t) return;
        one(this.view, m.width, m.height, m.captureTime ?? now);
        next();
      });
    next();
  }

  #pack(f: VideoFrame): void {
    const ws = this.#ws!;
    // A slow line: leave pictures out rather than fall behind, and start again with a whole one.
    if (ws.bufferedAmount > 150_000) (this.#stopped = 1), f.close();
    else {
      if (!this.#eye || this.#eye.state === "closed") {
        this.#eye = new VideoEncoder({ output: (chunk) => this.#send(1, chunk), error: () => (this.#eye = undefined) });
        this.#eye.configure({ codec: "avc1.42E01F", width: SIDE, height: SIDE, bitrate: 900_000, framerate: FPS, latencyMode: "realtime", avc: { format: "annexb" } });
        this.#n = 0;
      }
      this.#eye.encode(f, { keyFrame: this.#n++ % (FPS * 2) === 0 || !!this.#stopped });
      this.#stopped = 0;
      f.close();
    }
  }
  #voice(): AudioEncoder {
    const e = new AudioEncoder({ output: (chunk) => this.#send(2, chunk), error: () => (this.#mouth = undefined) });
    e.configure({ codec: "opus", sampleRate: 48_000, numberOfChannels: 1, bitrate: 64_000 });
    return e;
  }
  #send(kind: 1 | 2, chunk: EncodedVideoChunk | EncodedAudioChunk): void {
    if (this.#ws?.readyState !== WebSocket.OPEN) return;
    const b = new Uint8Array(9 + chunk.byteLength);
    b[0] = kind;
    new DataView(b.buffer).setBigInt64(1, BigInt(Math.round(chunk.timestamp)), true);
    chunk.copyTo(b.subarray(9));
    this.#ws.send(b);
  }

  /** Is there somebody to send to? */
  #line(): boolean {
    if (!this.on) return false;
    if (this.#ws) return this.#ws.readyState === WebSocket.OPEN;
    const ws = (this.#ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/cam`));
    this.#stopped = 1;
    ws.onclose = (e) => {
      if (this.#ws !== ws) return;
      // Another page of theirs has the camera now, or the line broke: then try again.
      if (e.code === 4003) (this.on = false), void this.see(false), void this.hear(false);
      setTimeout(() => (this.#ws = undefined), 1_000);
    };
    return false;
  }
  air(on: boolean): void {
    this.on = on;
    if (on) return;
    const ws = this.#ws;
    this.#ws = undefined;
    ws?.close();
  }
}
