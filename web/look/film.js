// moves a pretend mouse the way a hand does, so that a recording shows it. path: [ms, x, y, act?]
export async function film(path) {
  const root = document.documentElement, st = getComputedStyle(root);
  const img = document.createElement("i"), hot = {};
  img.style.cssText = "position:fixed;left:0;top:0;z-index:99;pointer-events:none;width:28px;height:28px;background-repeat:no-repeat";
  document.body.append(img);
  const dress = () => {
    const v = (root.classList.contains("taken") ? "" : st.getPropertyValue(root.classList.contains("in") ? "--arrow-in" : "--arrow")).trim();
    if (v === hot.v) return;
    hot.v = v; img.style.display = v ? "" : "none";
    const u = v.match(/url\((["']?)(.*?)\1\)(?:\s+(\d+)x)?/), h = v.match(/\)\s+(\d+)\s+(\d+)/);
    if (u) { img.style.backgroundImage = `url("${u[2]}")`; const p = new Image(); p.src = u[2]; p.onload = () => { img.style.width = p.naturalWidth + "px"; img.style.height = p.naturalHeight + "px"; }; }
    hot.x = h ? +h[1] : 0; hot.y = h ? +h[2] : 0;
  };
  let x = path[0][1], y = path[0][2], down = false;
  const send = (type) => {
    const el = document.elementFromPoint(x, y) ?? document.body;
    for (const e of document.querySelectorAll(".hov")) if (!e.contains(el)) e.classList.remove("hov");
    for (let e = el; e; e = e.parentElement) e.classList.add("hov");
    el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, pointerType: "mouse", pointerId: 1, isPrimary: true, button: type === "pointermove" ? -1 : 0, buttons: down ? 1 : 0 }));
    return el;
  };
  const place = () => { dress(); img.style.transform = `translate(${x - (hot.x || 0)}px,${y - (hot.y || 0)}px)`; };
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  for (const [ms, tx, ty, act] of path) {
    const fx = x, fy = y, t0 = performance.now(), bend = Math.min(40, Math.hypot(tx - fx, ty - fy) * 0.06) * (act === "straight" ? 0 : 1);
    for (;;) {
      const k = Math.min(1, (performance.now() - t0) / ms), e = k * k * k * (10 - 15 * k + 6 * k * k);
      const s = Math.sin(Math.PI * e) * bend;
      if (fx !== tx || fy !== ty) { x = fx + (tx - fx) * e; y = fy + (ty - fy) * e - s; send("pointermove"); }
      place();
      if (k >= 1) break;
      await frame();
    }
    if (act === "click") { down = true; const el = send("pointerdown"); await new Promise((r) => setTimeout(r, 90)); down = false; send("pointerup"); el.closest("button,a")?.click(); }
    if (act === "down") { down = true; send("pointerdown"); }
    if (act === "up") { down = false; send("pointerup"); }
  }
  img.remove();
}
