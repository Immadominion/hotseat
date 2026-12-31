// The browser, as far as a game drawn on a canvas needs one. There is no page, no network and no way to a file here.
(() => {
  const N = globalThis.__n; delete globalThis.__n;
  const W = 1280, H = 720;
  const G = globalThis;
  class Targets {
    #on = new Map();
    addEventListener(t, f, o) { if (!f) return; let l = this.#on.get(t); if (!l) this.#on.set(t, l = []); if (!l.some((x) => x.f === f)) l.push({ f, once: !!(o && o.once) }); }
    removeEventListener(t, f) { const l = this.#on.get(t); if (l) this.#on.set(t, l.filter((x) => x.f !== f)); }
    dispatchEvent(e) {
      e.currentTarget = this;
      if (!e.target) e.target = this;
      const own = this["on" + e.type];
      if (typeof own === "function") own.call(this, e);
      for (const x of [...(this.#on.get(e.type) || [])]) {
        if (x.once) this.removeEventListener(e.type, x.f);
        typeof x.f === "function" ? x.f.call(this, e) : x.f.handleEvent(e);
        if (e.stopped === 2) break;
      }
      return !e.defaultPrevented;
    }
  }
  class Event_ {
    constructor(type, o) { Object.assign(this, { type, bubbles: true, cancelable: true, defaultPrevented: false, timeStamp: now }, o); }
    preventDefault() { this.defaultPrevented = true; }
    stopPropagation() { this.stopped = 1; }
    stopImmediatePropagation() { this.stopped = 2; }
  }
  class List extends Set { contains(x) { return this.has(x); } remove(...x) { x.forEach((y) => this.delete(y)); } toggle(x, on = !this.has(x)) { on ? this.add(x) : this.delete(x); return on; } add(...x) { x.forEach((y) => super.add(y)); return this; } }
  const style = () => new Proxy({ setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; }, getPropertyValue(k) { return this[k] || ""; } }, { get: (o, k) => (k in o ? o[k] : "") });
  const all = [];
  class Element extends Targets {
    constructor(tag) { super(); this.tagName = this.nodeName = String(tag).toUpperCase(); this.style = style(); this.classList = new List(); this.children = []; this.dataset = {}; this.id = ""; this.textContent = ""; this.value = ""; this.#a = {}; }
    #a;
    get childNodes() { return this.children; }
    get firstChild() { return this.children[0] || null; }
    get innerHTML() { return ""; } set innerHTML(v) { this.children = []; }
    get innerText() { return this.textContent; } set innerText(v) { this.textContent = String(v); }
    get className() { return [...this.classList].join(" "); } set className(v) { this.classList = new List(String(v).split(/\s+/).filter(Boolean)); }
    get clientWidth() { return W; } get clientHeight() { return H; } get offsetWidth() { return W; } get offsetHeight() { return H; }
    get parentElement() { return this.parentNode || null; }
    get isConnected() { return true; }
    setAttribute(k, v) { this.#a[k] = String(v); if (k === "id") this.id = String(v); else if (k === "width" || k === "height") this[k] = v; }
    getAttribute(k) { return this.#a[k] ?? null; } hasAttribute(k) { return k in this.#a; } removeAttribute(k) { delete this.#a[k]; } toggleAttribute(k, on = !(k in this.#a)) { on ? (this.#a[k] = "") : delete this.#a[k]; return on; }
    appendChild(x) { if (x && typeof x === "object") { x.parentNode = this; this.children.push(x); if (!all.includes(x)) all.push(x); } return x; }
    append(...x) { x.forEach((y) => this.appendChild(y)); } prepend(...x) { this.append(...x); } replaceChildren(...x) { this.children = []; this.append(...x); }
    insertBefore(x) { return this.appendChild(x); } insertAdjacentHTML() {} insertAdjacentElement(_, x) { return this.appendChild(x); }
    removeChild(x) { this.children = this.children.filter((y) => y !== x); return x; } remove() { this.parentNode?.removeChild(this); }
    querySelector(q) { return find(q)[0] || null; } querySelectorAll(q) { return find(q); } getElementsByTagName(q) { return find(q); } closest() { return this; } contains() { return true; } matches() { return false; }
    getBoundingClientRect() { return { x: 0, y: 0, left: 0, top: 0, width: W, height: H, right: W, bottom: H }; }
    focus() {} blur() {} click() { this.dispatchEvent(new Event_("click", mouseWords())); } requestFullscreen() { return Promise.resolve(); } requestPointerLock() {} setPointerCapture() {} releasePointerCapture() {} hasPointerCapture() { return false; } scrollIntoView() {} animate() { return { finished: Promise.resolve(), cancel() {} }; }
  }
  const find = (q) => {
    q = String(q).trim().split(/\s+|>/).pop();
    if (q === "body") return [body];
    if (q[0] === "#") return all.filter((e) => e.id === q.slice(1));
    if (q[0] === ".") return all.filter((e) => e.classList.has(q.slice(1)));
    const m = /^([a-z0-9]*)(?:#([\w-]+))?/i.exec(q);
    return all.filter((e) => (!m[1] || e.tagName === m[1].toUpperCase()) && (!m[2] || e.id === m[2]));
  };
  class HTMLCanvasElement extends Element {
    #c = N.surface(300, 150, this); #w = 300; #h = 150;
    get width() { return this.#w; } set width(v) { this.#w = Math.max(0, v | 0); N.size(this.#c, this.#w, this.#h); }
    get height() { return this.#h; } set height(v) { this.#h = Math.max(0, v | 0); N.size(this.#c, this.#w, this.#h); }
    get __s() { return this.#c; }
    used = false;
    getContext(k) { if (k !== "2d") return null; this.used = true; if (!this.#c.canvas) Object.defineProperty(this.#c, "canvas", { value: this }); return this.#c; }
    /** Shown whole, as large as it goes, in the middle. */
    getBoundingClientRect() { const k = Math.min(W / this.#w, H / this.#h), width = this.#w * k, height = this.#h * k, x = (W - width) / 2, y = (H - height) / 2; return { x, y, left: x, top: y, width, height, right: x + width, bottom: y + height }; }
    get clientWidth() { return this.getBoundingClientRect().width; } get clientHeight() { return this.getBoundingClientRect().height; } get offsetWidth() { return this.clientWidth; } get offsetHeight() { return this.clientHeight; }
    get offsetLeft() { return this.getBoundingClientRect().x; } get offsetTop() { return this.getBoundingClientRect().y; }
    transferControlToOffscreen() { return this; } toDataURL() { return "data:,"; } captureStream() { return {}; }
  }
  class Image_ extends Element {
    #src = ""; complete = false; naturalWidth = 0; naturalHeight = 0; width = 0; height = 0;
    constructor(w, h) { super("img"); if (w) this.width = w; if (h) this.height = h; }
    get src() { return this.#src; }
    set src(v) {
      this.#src = String(v); this.complete = false;
      setTimeout(() => {
        const p = N.picture(this.#src);
        this.complete = true;
        if (p) { this.__s = p; this.naturalWidth = p.w; this.naturalHeight = p.h; this.width ||= p.w; this.height ||= p.h; }
        this.dispatchEvent(new Event_(p ? "load" : "error"));
      }, 0);
    }
    decode() { return new Promise((ok, no) => { if (this.complete) return ok(); this.addEventListener("load", () => ok()); this.addEventListener("error", () => no(new Error("The picture could not be read"))); }); }
  }
  // ---- drawing: what the native part leaves to us ----
  const C = N.proto;
  class Path2D {
    o = [];
    constructor(from) { if (from instanceof Path2D) this.o = [...from.o]; else if (from) svg(String(from), this); }
    addPath(p) { this.o.push(...p.o); }
  }
  const PATHS = ["moveTo", "lineTo", "arc", "arcTo", "ellipse", "rect", "roundRect", "bezierCurveTo", "quadraticCurveTo", "closePath"];
  for (const k of PATHS) Path2D.prototype[k] = function (...a) { this.o.push([k, a]); };
  const svg = (d, p) => {
    const t = d.match(/[a-z]|-?(?:\d*\.\d+|\d+)(?:e[-+]?\d+)?/gi) || [];
    let i = 0, x = 0, y = 0, sx = 0, sy = 0, cx = 0, cy = 0, c = "";
    const n = () => +t[i++];
    while (i < t.length) {
      if (/[a-z]/i.test(t[i])) c = t[i++];
      const r = c === c.toLowerCase(), dx = r ? x : 0, dy = r ? y : 0;
      switch (c.toUpperCase()) {
        case "M": x = n() + dx; y = n() + dy; sx = x; sy = y; p.moveTo(x, y); c = r ? "l" : "L"; break;
        case "L": x = n() + dx; y = n() + dy; p.lineTo(x, y); break;
        case "H": x = n() + dx; p.lineTo(x, y); break;
        case "V": y = n() + dy; p.lineTo(x, y); break;
        case "C": { const a = [n() + dx, n() + dy, n() + dx, n() + dy, n() + dx, n() + dy]; p.bezierCurveTo(...a); [, , cx, cy, x, y] = a; break; }
        case "S": { const a = [2 * x - cx, 2 * y - cy, n() + dx, n() + dy, n() + dx, n() + dy]; p.bezierCurveTo(...a); [, , cx, cy, x, y] = a; break; }
        case "Q": { const a = [n() + dx, n() + dy, n() + dx, n() + dy]; p.quadraticCurveTo(...a); [cx, cy, x, y] = a; break; }
        case "A": { i += 5; x = n() + dx; y = n() + dy; p.lineTo(x, y); break; }
        case "Z": p.closePath(); x = sx; y = sy; break;
        default: i++;
      }
    }
  };
  for (const k of ["fill", "stroke", "clip", "isPointInPath"]) {
    const own = C[k];
    C[k] = function (p, ...a) {
      if (!(p instanceof Path2D)) return p === undefined ? own.call(this) : own.call(this, p, ...a);
      this.beginPath();
      for (const [f, b] of p.o) this[f](...b);
      return own.apply(this, a);
    };
  }
  C.roundRect = function (x, y, w, h, r = 0) {
    let [a, b = a, c = a, d = b] = Array.isArray(r) ? r : [r];
    if (w < 0) (x += w), (w = -w); if (h < 0) (y += h), (h = -h);
    const k = Math.min(1, w / (a + b || 1), w / (c + d || 1), h / (a + d || 1), h / (b + c || 1));
    (a *= k), (b *= k), (c *= k), (d *= k);
    this.moveTo(x + a, y); this.lineTo(x + w - b, y); if (b) this.arc(x + w - b, y + b, b, -Math.PI / 2, 0); this.lineTo(x + w, y + h - c); if (c) this.arc(x + w - c, y + h - c, c, 0, Math.PI / 2);
    this.lineTo(x + d, y + h); if (d) this.arc(x + d, y + h - d, d, Math.PI / 2, Math.PI); this.lineTo(x, y + a); if (a) this.arc(x + a, y + a, a, Math.PI, Math.PI * 1.5); this.closePath();
  };
  C.arcTo = function (x1, y1, x2, y2, r) {
    const [x0, y0] = N.at(this);
    const a = Math.atan2(y0 - y1, x0 - x1), b = Math.atan2(y2 - y1, x2 - x1);
    let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    if (!r || Math.abs(d) < 1e-4 || Math.abs(Math.abs(d) - Math.PI) < 1e-4) return this.lineTo(x1, y1);
    const l = r / Math.abs(Math.tan(d / 2)), h = Math.hypot(r, l), m = a + d / 2, cx = x1 + Math.cos(m) * h, cy = y1 + Math.sin(m) * h;
    const p = [x1 + Math.cos(a) * l, y1 + Math.sin(a) * l], q = [x1 + Math.cos(b) * l, y1 + Math.sin(b) * l];
    this.arc(cx, cy, r, Math.atan2(p[1] - cy, p[0] - cx), Math.atan2(q[1] - cy, q[0] - cx), d > 0);
  };
  class ImageData { constructor(a, b, c) { if (typeof a === "number") (this.width = a), (this.height = b), (this.data = new Uint8ClampedArray(a * b * 4)); else (this.data = a), (this.width = b), (this.height = c ?? a.length / 4 / b); } }
  C.createImageData = function (w, h) { return typeof w === "object" ? new ImageData(w.width, w.height) : new ImageData(w | 0, h | 0); };
  C.getImageData = function (x, y, w, h) { w |= 0; h |= 0; return new ImageData(new Uint8ClampedArray(N.read(this, x | 0, y | 0, w, h)), w, h); };
  C.putImageData = function (d, x, y) { N.write(this, d.data.buffer, d.data.byteOffset, x | 0, y | 0, d.width, d.height); };
  C.getTransform = function () { const [a, b, c, d, e, f] = N.matrix(this); return new DOMMatrix([a, b, c, d, e, f]); };
  const draw = C.drawImage;
  C.drawImage = function (i, ...a) { const s = i && (i.__s || i); return s && draw.call(this, s, ...a); };
  const pattern = C.createPattern;
  C.createPattern = function (i, how) { const s = i && (i.__s || i); return s ? pattern.call(this, s, how || "repeat") : null; };
  C.getContextAttributes = () => ({ alpha: true }); C.isContextLost = () => false; C.drawFocusIfNeeded = () => {}; C.reset = function () { this.setTransform(1, 0, 0, 1, 0, 0); this.clearRect(0, 0, 1e5, 1e5); };
  class DOMMatrix {
    constructor(m = [1, 0, 0, 1, 0, 0]) { [this.a, this.b, this.c, this.d, this.e, this.f] = m; }
    multiply(m) { const { a, b, c, d, e, f } = this; return new DOMMatrix([a * m.a + c * m.b, b * m.a + d * m.b, a * m.c + c * m.d, b * m.c + d * m.d, a * m.e + c * m.f + e, b * m.e + d * m.f + f]); }
    inverse() { const { a, b, c, d, e, f } = this, k = a * d - b * c; return new DOMMatrix([d / k, -b / k, -c / k, a / k, (c * f - d * e) / k, (b * e - a * f) / k]); }
    translate(x, y) { return this.multiply(new DOMMatrix([1, 0, 0, 1, x, y])); } scale(x, y = x) { return this.multiply(new DOMMatrix([x, 0, 0, y, 0, 0])); } rotate(d) { const r = (d * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return this.multiply(new DOMMatrix([c, s, -s, c, 0, 0])); }
    transformPoint(p) { return { x: this.a * p.x + this.c * p.y + this.e, y: this.b * p.x + this.d * p.y + this.f }; }
  }

  // ---- time ----
  let now = 0, id = 1;
  const t0 = Date.now(), timers = new Map(), frames = new Map();
  const RealDate = Date;
  G.Date = class extends RealDate { constructor(...a) { a.length ? super(...a) : super(t0 + now); } static now() { return Math.floor(t0 + now); } };
  G.performance = { now: () => now, timeOrigin: t0, mark() {}, measure() {} };
  G.setTimeout = (f, ms = 0, ...a) => (timers.set(id, { at: now + Math.max(0, +ms || 0), f, a }), id++);
  G.setInterval = (f, ms = 0, ...a) => (timers.set(id, { at: now + Math.max(4, +ms || 0), every: Math.max(4, +ms || 0), f, a }), id++);
  G.clearTimeout = G.clearInterval = (i) => void timers.delete(i);
  G.requestAnimationFrame = (f) => (frames.set(id, f), id++);
  G.cancelAnimationFrame = (i) => void frames.delete(i);
  G.queueMicrotask ??= (f) => void Promise.resolve().then(f);
  G.requestIdleCallback = (f) => setTimeout(() => f({ timeRemaining: () => 10, didTimeout: false }), 1);

  // ---- sound ----
  const A = N.audio;
  // Both the machine and its knobs hold on to `life`. When the game holds none of them, the machine may go.
  const lives = new FinalizationRegistry((n) => A.loose(n));
  class Param {
    constructor(n, k, v, life) { this.life = life; this.n = n; this.k = k; this.v = v; this.defaultValue = v; }
    get value() { return A.value(this.n, this.k); } set value(v) { A.set(this.n, this.k, +v || 0); }
    setValueAtTime(v, t) { A.at(this.n, this.k, 0, +v, +t, 0); return this; }
    linearRampToValueAtTime(v, t) { A.at(this.n, this.k, 1, +v, +t, 0); return this; }
    exponentialRampToValueAtTime(v, t) { A.at(this.n, this.k, 2, +v, +t, 0); return this; }
    setTargetAtTime(v, t, c) { A.at(this.n, this.k, 3, +v, +t, +c); return this; }
    setValueCurveAtTime(c, t, d) { [...c].forEach((v, i, l) => A.at(this.n, this.k, i ? 1 : 0, +v, t + (d * i) / Math.max(1, l.length - 1), 0)); return this; }
    cancelScheduledValues(t) { A.cancel(this.n, this.k, +t); return this; } cancelAndHoldAtTime(t) { return this.cancelScheduledValues(t); }
  }
  class Node_ extends Targets {
    constructor(c, kind, params = {}) { super(); this.context = c; this.n = A.node(kind); const life = (this.life = {}); lives.register(life, this.n); let i = 0; for (const k in params) { this[k] = new Param(this.n, i, params[k], life); A.set(this.n, i++, params[k]); } }
    connect(to) { to instanceof Param ? A.connect(this.n, to.n, to.k) : A.connect(this.n, to.n, -1); return to; }
    disconnect() { A.disconnect(this.n); }
  }
  class Source extends Node_ {
    start(t = 0, from = 0, long = 0) { A.start(this.n, Math.max(+t || 0, 0), +from || 0, +long || 0); }
    stop(t = 0) { A.stop(this.n, +t || 0); }
  }
  const OSC = ["sine", "square", "sawtooth", "triangle"], FIL = ["lowpass", "highpass", "bandpass", "lowshelf", "highshelf", "peaking", "notch", "allpass"];
  class Osc extends Source { #t = "sine"; get type() { return this.#t; } set type(v) { this.#t = v; A.type(this.n, Math.max(0, OSC.indexOf(v))); } setPeriodicWave() {} }
  class Fil extends Node_ { #t = "lowpass"; get type() { return this.#t; } set type(v) { this.#t = v; A.type(this.n, Math.max(0, FIL.indexOf(v))); } }
  class Buffer_ { constructor(ch, length, rate) { this.numberOfChannels = ch; this.length = length; this.sampleRate = rate; this.duration = length / rate; this.d = Array.from({ length: ch }, () => new Float32Array(length)); } getChannelData(i) { return this.d[i]; } copyToChannel(a, i, o = 0) { this.d[i].set(a, o); } copyFromChannel(a, i, o = 0) { a.set(this.d[i].subarray(o, o + a.length)); } }
  class Buf extends Source {
    #b = null; #l = false;
    get buffer() { return this.#b; } set buffer(b) { this.#b = b; }
    get loop() { return this.#l; } set loop(v) { this.#l = !!v; }
    start(t, f, l) { if (this.#b) { const b = this.#b; A.buffer(this.n, b.sampleRate, this.#l ? 1 : 0, b.d[0].buffer, b.d[0].byteOffset, b.length, (b.d[1] || b.d[0]).buffer, (b.d[1] || b.d[0]).byteOffset); } super.start(t, f, l); }
  }
  class Wave extends Node_ { curve = null; oversample = "none"; }
  class Listen extends Node_ { fftSize = 2048; frequencyBinCount = 1024; smoothingTimeConstant = 0.8; getByteFrequencyData(a) { a.fill(0); } getByteTimeDomainData(a) { a.fill(128); } getFloatTimeDomainData(a) { a.fill(0); } }
  class AudioContext_ extends Targets {
    sampleRate = 48000; state = "running"; baseLatency = 0; listener = { setPosition() {}, setOrientation() {} };
    destination = Object.assign(Object.create(Node_.prototype), { n: 0, context: this });
    get currentTime() { return A.time(); }
    createOscillator() { return new Osc(this, 1, { frequency: 440, detune: 0 }); }
    createGain() { return new Node_(this, 2, { gain: 1 }); }
    createBufferSource() { return new Buf(this, 3, { playbackRate: 1, detune: 0 }); }
    createBiquadFilter() { return new Fil(this, 4, { frequency: 350, Q: 1, gain: 0, detune: 0 }); }
    createStereoPanner() { return new Node_(this, 5, { pan: 0 }); }
    createDelay() { return new Node_(this, 6, { delayTime: 0 }); }
    createDynamicsCompressor() { return new Node_(this, 7, { threshold: -24, knee: 30, ratio: 12, attack: 0.003, release: 0.25 }); }
    createWaveShaper() { return new Wave(this, 7); } createConvolver() { return new Wave(this, 7); } createAnalyser() { return new Listen(this, 7); }
    createChannelMerger() { return new Node_(this, 7); } createChannelSplitter() { return new Node_(this, 7); } createPanner() { return Object.assign(new Node_(this, 7), { setPosition() {} }); }
    createConstantSource() { return new Source(this, 8, { offset: 1 }); }
    createPeriodicWave() { return {}; }
    createBuffer(c, l, r) { return new Buffer_(c, l | 0, r); }
    decodeAudioData(b, ok, no) { const d = N.wave(b), p = d ? Promise.resolve(waved(d)) : Promise.reject(new Error("The sound could not be read")); if (ok || no) p.then(ok, no || (() => {})); return p; }
    resume() { return Promise.resolve(); } suspend() { return Promise.resolve(); } close() { return Promise.resolve(); }
  }
  const waved = (d) => { const b = new Buffer_(d.channels, d.length, d.rate); b.d = d.data.map((x) => new Float32Array(x)); return b; };
  let speaker;
  class Audio_ extends Element {
    #src = ""; #b; #s; #g; volume_ = 1; loop = false; currentTime = 0; paused = true; muted = false; playbackRate = 1; preload = "auto"; readyState = 4;
    constructor(src) { super("audio"); if (src) this.src = src; }
    get src() { return this.#src; } set src(v) { this.#src = String(v); this.#b = undefined; }
    get volume() { return this.volume_; } set volume(v) { this.volume_ = +v; if (this.#g) this.#g.gain.value = this.volume_; }
    get duration() { return this.#b?.duration || 0; }
    load() { setTimeout(() => this.dispatchEvent(new Event_("canplaythrough")), 0); } cloneNode() { const a = new Audio_(this.#src); a.volume = this.volume; a.loop = this.loop; return a; }
    play() {
      if (!this.#b) { const f = N.file(this.#src), d = f && N.wave(f); if (!d) return Promise.reject(new Error("The sound could not be read")); this.#b = waved(d); }
      speaker ||= new AudioContext_(); this.pause(); this.paused = false;
      this.#s = speaker.createBufferSource(); this.#g = speaker.createGain(); this.#s.buffer = this.#b; this.#s.loop = this.loop; this.#s.playbackRate.value = this.playbackRate; this.#g.gain.value = this.muted ? 0 : this.volume;
      this.#s.connect(this.#g).connect(speaker.destination); this.#s.start(0, this.currentTime);
      return Promise.resolve();
    }
    pause() { this.#s?.stop(); this.#s = undefined; this.paused = true; }
    canPlayType() { return "maybe"; }
  }

  // ---- the page there is not ----
  const win = new Targets();
  for (const k of ["addEventListener", "removeEventListener", "dispatchEvent"]) G[k] = win[k].bind(win);
  const body = new Element("body"), root = new Element("html"), head = new Element("head");
  all.push(body, root, head);
  const doc = Object.assign(new Element("#document"), {
    body, documentElement: root, head, readyState: "loading", hidden: false, visibilityState: "visible", title: "", cookie: "", fonts: { ready: Promise.resolve(), load: () => Promise.resolve([]), add() {}, check: () => true }, activeElement: body, fullscreenElement: null, pointerLockElement: null,
    createElement: (t) => { t = String(t).toLowerCase(); return t === "canvas" ? new HTMLCanvasElement("canvas") : t === "img" ? new Image_() : t === "audio" ? new Audio_() : new Element(t); },
    createElementNS: (_, t) => doc.createElement(t), createTextNode: (t) => Object.assign(new Element("#text"), { textContent: t }), createDocumentFragment: () => new Element("#fragment"),
    getElementById: (i) => all.find((e) => e.id === i) || null, getElementsByClassName: (c) => find("." + c), exitFullscreen: () => Promise.resolve(), exitPointerLock() {}, hasFocus: () => true, elementFromPoint: () => front(), write() {},
  });
  const box = () => { const m = new Map(); return { getItem: (k) => m.get(String(k)) ?? null, setItem: (k, v) => void m.set(String(k), String(v)), removeItem: (k) => void m.delete(String(k)), clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } }; };
  const nothing = () => { throw new Error("This computer has no network. Put everything the game needs in the file."); };
  Object.assign(G, {
    window: G, self: G, top: G, parent: G, document: doc, navigator: { userAgent: "Mozilla/5.0 (X11; Linux x86_64) Hotseat", platform: "Linux x86_64", language: "en", languages: ["en"], maxTouchPoints: 0, onLine: false, hardwareConcurrency: 1, getGamepads: () => gamepads(), vibrate: () => false, clipboard: { writeText: () => Promise.resolve() }, mediaDevices: undefined, serviceWorker: undefined },
    location: { href: "game:", protocol: "game:", host: "", hostname: "", pathname: "/", search: "", hash: "", origin: "game:", reload() { N.again(); }, assign() {}, replace() {} }, history: { pushState() {}, replaceState() {}, back() {} },
    innerWidth: W, innerHeight: H, outerWidth: W, outerHeight: H, devicePixelRatio: 1, scrollX: 0, scrollY: 0, pageXOffset: 0, pageYOffset: 0, screen: { width: W, height: H, availWidth: W, availHeight: H, orientation: { type: "landscape-primary", lock: () => Promise.resolve(), addEventListener() {} } }, visualViewport: Object.assign(new Targets(), { width: W, height: H, scale: 1 }),
    localStorage: box(), sessionStorage: box(), alert() {}, confirm: () => true, prompt: () => null, focus() {}, blur() {}, scrollTo() {}, open: () => null, close() {}, postMessage() {},
    matchMedia: (q) => Object.assign(new Targets(), { matches: /pointer: *fine|hover: *hover|landscape|min-width/.test(q), media: q, addListener() {}, removeListener() {} }), getComputedStyle: (e) => e.style,
    Event: Event_, CustomEvent: Event_, MouseEvent: Event_, PointerEvent: Event_, KeyboardEvent: Event_, EventTarget: Targets, Element, HTMLElement: Element, HTMLCanvasElement, HTMLImageElement: Image_, Image: Image_, Audio: Audio_, HTMLAudioElement: Audio_, AudioContext: AudioContext_, webkitAudioContext: AudioContext_, Path2D, ImageData, DOMMatrix, CanvasRenderingContext2D: function () {},
    OffscreenCanvas: class { constructor(w, h) { const c = new HTMLCanvasElement("canvas"); c.width = w; c.height = h; return c; } }, createImageBitmap: (i) => Promise.resolve(i),
    ResizeObserver: class { constructor(f) { this.f = f; } observe(e) { setTimeout(() => this.f([{ target: e, contentRect: e.getBoundingClientRect() }], this), 0); } unobserve() {} disconnect() {} }, IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} }, MutationObserver: class { observe() {} disconnect() {} },
    XMLHttpRequest: class { open() { nothing(); } }, WebSocket: class { constructor() { nothing(); } }, Worker: class { constructor() { throw new Error("This computer has no workers. Keep the game in one thread."); } },
    fetch: (u) => { const f = N.file(String(u)); return f ? Promise.resolve({ ok: true, status: 200, arrayBuffer: () => Promise.resolve(f), text: () => Promise.resolve(N.text(f)), json: () => Promise.resolve(JSON.parse(N.text(f))), blob: () => Promise.resolve(f) }) : Promise.reject(new Error("This computer has no network. Put everything the game needs in the file.")); },
    TextDecoder: class { decode(b) { return b ? N.text(b.buffer ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : b) : ""; } },
    console: Object.fromEntries(["log", "info", "warn", "error", "debug", "table", "assert", "group", "groupEnd", "time", "timeEnd"].map((k) => [k, (...a) => k !== "assert" && N.log(k, a.map((x) => (x instanceof Error ? `${x.message}` : typeof x === "object" ? JSON.stringify(x) : String(x))).join(" "))])),
    crypto: { getRandomValues: (a) => { for (let i = 0; i < a.length; i++) a[i] = Math.random() * 4294967296; return a; }, randomUUID: () => "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (+c ^ ((Math.random() * 16) >> (+c / 4))).toString(16)) },
    structuredClone: (x) => JSON.parse(JSON.stringify(x)),
  });

  // ---- hands ----
  /** Everybody who is playing: who they are, what they hold down, and what they have just pressed. The first also has the mouse. */
  const BITS = { up: 1, down: 2, left: 4, right: 8, a: 16, b: 32, x_: 64, y_: 128, start: 1024 };
  const people = Array.from({ length: 8 }, (_, n) => ({ n, name: "", color: "#6466ed", here: n === 0, bits: 0, was: 0, x: W / 2, y: H / 2, touch: false, trail: [], up: false, down: false, left: false, right: false, a: false, b: false, hit: {} }));
  const heard = {};
  G.hotseat = {
    width: W, height: H, players: people,
    /** The canvas, for a game that brings no page of its own. */
    get canvas() { let c = front(); if (c === body) (c = doc.createElement("canvas")), (c.width = W), (c.height = H), body.appendChild(c); return c; },
    get ctx() { return this.canvas.getContext("2d"); },
    /** Who is here right now. */
    get here() { return people.filter((p) => p.here); },
    /** What the streamer has written on the note: what they ask people to do, in their own words. "" when they have written nothing. */
    note: "",
    /** "join" and "leave", with the player, and "note", with what it says now. */
    on(what, f) { (heard[what] ||= []).push(f); },
    /** Somebody has won, or has so many points. The room keeps the score. */
    win: (p) => N.news("win", String(typeof p === "object" ? p.n : p ?? 0)),
    score: (p, n) => N.news("score", `${typeof p === "object" ? p.n : p ?? 0} ${Math.round(+n || 0)}`),
  };
  const gamepads = () => people.map((p) => (p.here ? { index: p.n, id: "Hotseat", connected: true, mapping: "standard", axes: [(p.right ? 1 : 0) - (p.left ? 1 : 0), (p.down ? 1 : 0) - (p.up ? 1 : 0), 0, 0], buttons: [16, 32, 64, 128, 256, 512, 0, 0, 2048, 1024, 0, 0, 1, 2, 4, 8].map((b) => ({ pressed: !!(p.bits & b), touched: !!(p.bits & b), value: p.bits & b ? 1 : 0 })) } : null));
  let mx = W / 2, my = H / 2, held = 0;
  /** The canvas people look at. A script without a page is given one, but if it hangs up its own and draws there, that is the one. */
  const front = () => { const c = all.filter((e) => e instanceof HTMLCanvasElement), up = c.filter((e) => e.parentNode); return up.find((e) => e.used) || c.find((e) => e.used) || up[0] || c[0] || body; };
  const mouseWords = (button = 0) => { const t = front(), r = t.getBoundingClientRect(); return { clientX: mx, clientY: my, pageX: mx, pageY: my, screenX: mx, screenY: my, x: mx, y: my, offsetX: ((mx - r.x) * (t.width || W)) / r.width, offsetY: ((my - r.y) * (t.height || H)) / r.height, button, buttons: held, movementX: 0, movementY: 0, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: held ? 0.5 : 0, which: button + 1, detail: 1, touches: [], changedTouches: [] }; };
  /** To what it happened on, then to the page around it. */
  const tell = (type, words, at = front()) => { const e = new Event_(type, { ...words, target: at }); for (const x of new Set([at, body, doc, win])) { if (x === win) { const own = G["on" + type]; if (typeof own === "function") own.call(G, e); } x.dispatchEvent(e); if (e.stopped) break; } };
  const KEYS = { 0xff08: ["Backspace", "Backspace", 8], 0xff09: ["Tab", "Tab", 9], 0xff0d: ["Enter", "Enter", 13], 0xff51: ["ArrowLeft", "ArrowLeft", 37], 0xff52: ["ArrowUp", "ArrowUp", 38], 0xff53: ["ArrowRight", "ArrowRight", 39], 0xff54: ["ArrowDown", "ArrowDown", 40], 0xffe1: ["Shift", "ShiftLeft", 16], 0xffe2: ["Shift", "ShiftRight", 16], 0xffff: ["Delete", "Delete", 46], 0x20: [" ", "Space", 32] };
  const downs = new Set();
  const key = (sym, on) => {
    const c = String.fromCharCode(sym), [k, code, n] = KEYS[sym] || [c, /[a-z]/i.test(c) ? "Key" + c.toUpperCase() : /\d/.test(c) ? "Digit" + c : c, c.toUpperCase().charCodeAt(0)];
    const repeat = on && downs.has(sym); on ? downs.add(sym) : downs.delete(sym);
    tell(on ? "keydown" : "keyup", { key: k, code, keyCode: n, which: n, charCode: 0, repeat, shiftKey: downs.has(0xffe1), ctrlKey: false, altKey: false, metaKey: false }, body);
    if (on && !KEYS[sym]) tell("keypress", { key: k, code, keyCode: sym, which: sym, charCode: sym }, body);
  };
  // A game that knows keys and not controllers: the first controller types.
  const TYPES = [[1, 0xff52], [2, 0xff54], [4, 0xff51], [8, 0xff53], [16, 0x20], [32, 0xffe1], [1024, 0xff0d]];
  const run = (f, ...a) => { try { f(...a); } catch (e) { N.wrong(e); } };
  return {
    mouse(x, y) { const dx = x - mx, dy = y - my; mx = x; my = y; const w = { ...mouseWords(), movementX: dx, movementY: dy }; run(tell, "pointermove", w); run(tell, "mousemove", w); },
    button(b, on) {
      const n = b === 3 ? 2 : b === 2 ? 1 : 0, bit = [1, 4, 2][n];
      held = on ? held | bit : held & ~bit;
      const w = mouseWords(n);
      run(tell, on ? "pointerdown" : "pointerup", w); run(tell, on ? "mousedown" : "mouseup", w);
      if (!on) run(tell, n === 2 ? "contextmenu" : "click", w);
    },
    wheel(d) { run(tell, "wheel", { ...mouseWords(), deltaY: d * 100, deltaX: 0, deltaMode: 0 }); },
    key(sym, on) { run(key, sym, on); },
    pad(n, bits) {
      const p = people[n]; if (!p) return;
      for (const k in BITS) { const now_ = !!(bits & BITS[k]); if (now_ && !p[k]) p.hit[k] = true; p[k] = now_; }
      const change = p.bits ^ bits; p.bits = bits;
      if (n === 0) for (const [b, sym] of TYPES) if (change & b) run(key, sym, !!(bits & b));
    },
    /** A finger or a mouse of their own. `trail` is every place it has been since the last frame, so that a line drawn with it is a line. */
    point(n, x, y, on) {
      const p = people[n]; if (!p) return;
      if (on && !p.touch) p.hit.touch = true;
      p.touch = on; p.x = x; p.y = y;
      if (p.trail.length < 64) p.trail.push({ x, y, touch: on }); else p.trail[63] = { x, y, touch: on };
      // What knows only one mouse gets the first one's.
      if (n === 0) { this.mouse(x, y); if (on !== !!(held & 1)) this.button(1, on); }
    },
    note(text) { if (G.hotseat.note === text) return; G.hotseat.note = text; for (const f of heard.note || []) run(f, text); },
    who(n, name, color, here) {
      const p = people[n]; if (!p) return;
      const was = p.here, other = p.name !== name; p.name = name; p.color = color; p.here = here;
      if (!here || other) (p.touch = false), (p.trail = []);
      if (was && (!here || other)) for (const f of heard.leave || []) run(f, p);
      if (here && (!was || other)) for (const f of heard.join || []) run(f, p);
    },
    step(dt) {
      now += dt;
      for (const [i, t] of [...timers]) if (t.at <= now && timers.has(i)) { t.every ? (t.at = Math.max(t.at + t.every, now)) : timers.delete(i); run(typeof t.f === "function" ? t.f : () => (0, eval)(String(t.f)), ...t.a); }
      const due = [...frames]; frames.clear();
      for (const [, f] of due) run(f, now);
      for (const p of people) (p.hit = {}), p.trail.length && (p.trail = []);
    },
    front: () => front().__s,
    /** What the page would have had in it by the time the game starts. */
    element(tag, attrs) { const e = doc.createElement(tag); for (const k in attrs) e.setAttribute(k, attrs[k]); body.appendChild(e); },
    ready() { doc.readyState = "complete"; run(() => doc.dispatchEvent(new Event_("DOMContentLoaded"))); run(tell, "load", {}, win); },
  };
})()
