/** The grab, held still at any instant and laid side by side on one sheet. For looking at, on /at/1440x900.
 *    steps.arm()                  the next press of the button stops the clock
 *    await steps.when((room) => room.round)      or as soon as something is so
 *    await steps.sheet([0, 60, 120], { w: 700, cols: 4, box: (ms) => [x, y, w, h] }, "name")   saves the sheet as a picture
 *  And the whole page, words and buttons and all, whatever lies over the window and however busy this machine is:
 *    await steps.still("name")                              as it is now, two dots to a pixel
 *    await steps.roll("name", [[ms, x, y, act], ...], ms)   a film: name-0000, name-0001 and so on, 60 a second, while a pretend mouse goes that way */
window.steps = (() => {
  const f = document.querySelector("iframe");
  const w = f.contentWindow;
  const real = w.performance.now.bind(w.performance);
  let held;
  let late = 0;
  w.performance.now = () => (held === undefined ? real() - late : held);
  // What is to happen later happens later by that clock too.
  const later = new Map();
  const [wait, never] = [w.setTimeout.bind(w), w.clearTimeout.bind(w)];
  const due = () => {
    for (const [id, e] of [...later].sort((a, b) => a[1].at - b[1].at)) if (e.at <= w.performance.now() + 0.5 && later.delete(id)) e.go();
  };
  let ids = 1e6;
  w.setTimeout = (go, ms = 0, ...a) => {
    later.set(++ids, { at: w.performance.now() + ms, go: () => go(...a) });
    if (held === undefined) wait(due, ms);
    return ids;
  };
  w.clearTimeout = (id) => (later.delete(id) ? undefined : never(id));
  const frame = () => new Promise((ok) => w.requestAnimationFrame(ok));
  let t0 = 0;
  const at = async (ms) => {
    // in steps no longer than a frame, as it would really go
    while (held < t0 + ms) (held = Math.min(t0 + ms, held + 16)), await frame();
    await frame();
  };
  /** Colours that fade and things that slide by themselves: each goes as far as it would be by our clock. */
  const begun = new Map();
  const moving = () => {
    for (const a of w.document.getAnimations()) {
      if (!begun.has(a)) begun.set(a, held), a.pause();
      const t = held - begun.get(a);
      if (t >= a.effect.getComputedTiming().endTime) a.finish(), begun.delete(a);
      else a.currentTime = t;
    }
  };
  /** As many dots as we ask for, whatever screen this window is on. */
  const sharp = async (k) => {
    if (w.devicePixelRatio === k) return;
    Object.defineProperty(w, "devicePixelRatio", { value: k, configurable: true });
    w.dispatchEvent(new w.Event("resize"));
    for (let i = 0; i < 30; i++) await frame();
  };
  const text = async (url) => (await fetch(url)).text();
  const inside = async (url) => {
    const b = await (await fetch(url)).blob();
    return new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); });
  };
  /** The page's own style, with its letters in it. */
  const sheet = (async () => {
    const css = await text(w.document.querySelector("link[rel=stylesheet]").href);
    const font = /url\(["']?([^"')]+woff2)["']?\)/.exec(css)[1];
    const from = w.document.querySelector("link[rel=stylesheet]").href;
    return drawn(css.replace(font, await inside(new URL(font, from))), from);
  })();
  /** A picture inside a picture may fetch nothing, so everything it shows has to be in it already. */
  const had = new Map();
  const drawn = async (text, from) => {
    const names = new Set([...text.matchAll(/url\((?:&quot;|["'])?((?!data:|#|blob:)[^"')&]+\.(?:webp|png|jpg|svg|avif))(?:&quot;|["'])?\)/g)].map((m) => m[1]));
    for (const n of names) {
      const at = new URL(n, from).href;
      if (!had.has(at)) had.set(at, await inside(at));
      text = text.replaceAll(n, had.get(at));
    }
    return text;
  };
  /** Everything that is not a canvas, as a picture of its own. */
  let last = { of: "", img: undefined };
  const words = async (k) => {
    const doc = w.document;
    const twin = doc.documentElement.cloneNode(true);
    const mark = new Map();
    for (const a of doc.getAnimations()) {
      const e = a.effect;
      if (e.pseudoElement) continue;
      const all = mark.get(e.target) ?? new Set();
      all.add(a.transitionProperty ?? "opacity");
      mark.set(e.target, all);
    }
    const [from, to] = [[...doc.documentElement.querySelectorAll("*")], [...twin.querySelectorAll("*")]];
    from.forEach((e, i) => {
      for (const p of mark.get(e) ?? []) to[i].style.setProperty(p, w.getComputedStyle(e).getPropertyValue(p), "important");
      if (e.scrollTop) to[i].style.setProperty("margin-top", `-${e.scrollTop}px`);
      if (e.value !== undefined && e.tagName === "INPUT") to[i].setAttribute("value", e.value);
    });
    from.forEach((e, i) => {
      if (e.tagName !== "CANVAS" || e.id === "stage" || e.id === "over" || !e.width) return;
      const p = doc.createElement("img");
      for (const a of to[i].attributes) p.setAttribute(a.name, a.value);
      p.setAttribute("src", e.toDataURL());
      p.style.cssText += `;width:${e.offsetWidth}px;height:${e.offsetHeight}px`;
      to[i].replaceWith(p);
    });
    for (const e of twin.querySelectorAll("script, link, style, canvas, video, title, meta")) e.remove();
    for (const e of twin.querySelectorAll("[style*='url(']")) e.setAttribute("style", await drawn(e.getAttribute("style"), w.location.href));
    for (const e of twin.querySelectorAll("img[src]")) {
      if (e.getAttribute("src").startsWith("data:")) continue;
      const at = new URL(e.getAttribute("src"), w.location.href).href;
      if (!had.has(at)) had.set(at, await inside(at));
      e.setAttribute("src", had.get(at));
    }
    const st = doc.createElement("style");
    st.textContent = `${(await sheet).replaceAll(":hover", ".hov")}\n*, *::before, *::after { transition: none !important; animation: none !important; } html, body { background: none !important; }`;
    twin.querySelector("head").append(st);
    const of = `<svg xmlns="http://www.w3.org/2000/svg" width="${w.innerWidth}" height="${w.innerHeight}"><foreignObject width="100%" height="100%">${new XMLSerializer().serializeToString(twin)}</foreignObject></svg>`;
    if (of !== last.of) {
      const img = new Image();
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(of)}`;
      await img.decode();
      last = { of, img };
    }
    return last.img;
  };
  const page = document.createElement("canvas");
  const before = document.createElement("canvas");
  /** The room and the glass, what stands on it, and the hands: laid over each other as the browser does it, `k` dots to a pixel. */
  const whole = async (k) => {
    const doc = w.document;
    const img = await words(k);
    await frame();
    const [W, H] = [w.innerWidth * k, w.innerHeight * k];
    if (page.width !== W || page.height !== H) (page.width = W), (page.height = H);
    const c = page.getContext("2d");
    // A page in which nothing moves draws nothing, and then its canvas is empty by now: the last picture of it still holds.
    const stage = doc.getElementById("stage");
    const empty = () => {
      c.drawImage(stage, 0, 0, W, H);
      const [red, green, blue] = c.getImageData(3, 3, 1, 1).data;
      return red + green + blue < 30;
    };
    let none = empty();
    // There is none yet: ask for one.
    for (let i = 0; none && before.width !== W && i < 20; i++) w.dispatchEvent(new w.Event("resize")), await frame(), (none = empty());
    if (none) c.drawImage(before, 0, 0, W, H);
    else {
      if (before.width !== W || before.height !== H) (before.width = W), (before.height = H);
      before.getContext("2d").drawImage(page, 0, 0);
    }
    c.drawImage(doc.getElementById("over"), 0, 0, W, H);
    // the glass the buttons lie on
    const dock = doc.getElementById("dock");
    const look = w.getComputedStyle(dock);
    if (look.visibility === "visible" && +look.opacity > 0) {
      const b = dock.getBoundingClientRect();
      const under = document.createElement("canvas");
      const m = 40;
      [under.width, under.height] = [(b.width + 2 * m) * k, (b.height + 2 * m) * k];
      under.getContext("2d").drawImage(page, (m - b.left) * k, (m - b.top) * k);
      c.save();
      c.beginPath();
      c.roundRect(b.left * k, b.top * k, b.width * k, b.height * k, (b.height / 2) * k);
      c.clip();
      c.globalAlpha = +look.opacity;
      c.filter = `blur(${14 * k}px) saturate(1.3)`;
      c.drawImage(under, (b.left - m) * k, (b.top - m) * k);
      c.restore();
    }
    c.drawImage(img, 0, 0, W, H);
    return page;
  };
  return {
    /** Gives the mouse back first, if it is still ours. */
    async free() {
      w.hotseat.live.say({ t: "leave" });
      await new Promise((ok) => setTimeout(ok, 1500));
      return w.hotseat.live.room.seat.state;
    },
    /** Or when the mouse comes over the glass, for whoever has been called. */
    arm(over) {
      const stop = () => (held = t0 = real() - late);
      over ? w.addEventListener("pointermove", stop, { capture: true, once: true }) : w.document.getElementById("grab").addEventListener("click", stop, { capture: true, once: true });
    },
    /** Stops the clock in the first frame in which this is so. */
    async when(so, ms = 30000) {
      for (const end = Date.now() + ms; !so(w.hotseat.live.room, w.hotseat); ) {
        if (Date.now() > end) throw new Error("it never was");
        await frame();
      }
      held = t0 = real() - late;
    },
    at,
    ms: () => held - t0,
    run() {
      late = real() - held;
      held = undefined;
      for (const e of later.values()) wait(due, Math.max(0, e.at - w.performance.now()));
      for (const a of begun.keys()) a.play();
      begun.clear();
    },
    async still(name, k = 2) {
      await sharp(k);
      before.width = 0;
      const c = await whole(k);
      const blob = await new Promise((ok) => c.toBlob(ok, "image/png"));
      await fetch(`/save/${name}`, { method: "POST", body: blob });
      return [c.width, c.height];
    },
    async roll(name, path, ms, k = 2) {
      await sharp(k);
      const css = await sheet;
      // A pretend mouse is over nothing, as far as the browser knows. So whatever holds for :hover holds for .hov as well.
      const st = w.document.createElement("style");
      st.textContent = css.replaceAll(":hover", ".hov");
      w.document.head.append(st);
      const asked = w.Element.prototype.matches;
      w.Element.prototype.matches = function (q) { return q === ":hover" ? this.classList.contains("hov") : asked.call(this, q); };
      const { film } = await w.eval('import("/film.js")');
      before.width = 0;
      await whole(k);
      held = t0 = real() - late;
      const began = real();
      const sent = [];
      film(path);
      const n = Math.round((ms * 60) / 1000);
      for (let i = 0; i < n; i++) {
        held = t0 + (i * 1000) / 60;
        due();
        await frame();
        moving();
        const c = await whole(k);
        const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.97));
        sent.push(fetch(`/save/${name}-${String(i).padStart(4, "0")}`, { method: "POST", body: blob }));
        if (sent.length > 6) await sent.shift();
      }
      await Promise.all(sent);
      return { pictures: n, took: Math.round(real() - began) };
    },
    async sheet(all, { w: wide = 480, cols = 4, box }, name) {
      const [a, b] = [w.document.getElementById("stage"), w.document.getElementById("over")];
      const s = document.createElement("canvas");
      const c = s.getContext("2d");
      let i = 0;
      for (const ms of all) {
        await at(ms);
        const [x, y, bw, bh] = typeof box === "function" ? box(ms, w.hotseat) : (box ?? [0, 0, w.innerWidth, w.innerHeight]);
        const high = Math.round((wide * bh) / bw);
        if (!i) (s.width = wide * cols), (s.height = high * Math.ceil(all.length / cols));
        await frame();
        for (const e of [a, b]) {
          const k = e.width / w.innerWidth;
          c.drawImage(e, x * k, y * k, bw * k, bh * k, (i % cols) * wide, Math.floor(i / cols) * high, wide, high);
        }
        const d = w.document.getElementById("dock").getBoundingClientRect();
        c.strokeStyle = "#8886";
        if (w.getComputedStyle(w.document.getElementById("dock")).visibility === "visible") c.strokeRect((i % cols) * wide + ((d.left - x) * wide) / bw, Math.floor(i / cols) * high + ((d.top - y) * high) / bh, (d.width * wide) / bw, (d.height * high) / bh);
        c.font = "600 15px system-ui";
        c.fillStyle = "#c00";
        c.fillText(`${ms} ms`, (i % cols) * wide + 8, Math.floor(i / cols) * high + 18);
        i++;
      }
      const blob = await new Promise((ok) => s.toBlob(ok, "image/png"));
      await fetch(`/save/${name}`, { method: "POST", body: blob });
      return [s.width, s.height];
    },
  };
})();
