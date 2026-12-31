/** The same page drawn without the graphics card: soft colours from the style sheet, the live screen in small flat pieces, and the picture as it is. */
import type { AirLook } from "./air.ts";
import { glassOf, onPage } from "./bend.ts";
import type { Rgb } from "./colours.ts";
import type { PaneLook } from "./pane.ts";
import { cornerOf, type Rect } from "./panes.ts";
import { GLASS, SCREEN, SIZE } from "./picture.ts";
import type { SceneLook } from "./scene.ts";

export class Sheet {
  readonly canvas = document.createElement("canvas");
  ready = false;
  put(f: TexImageSource): void {
    const v = f as VideoFrame;
    if (this.canvas.width !== v.displayWidth || this.canvas.height !== v.displayHeight) [this.canvas.width, this.canvas.height] = [v.displayWidth, v.displayHeight];
    this.canvas.getContext("2d")!.drawImage(v, 0, 0);
    this.ready = true;
  }
  drop(): void {
    this.canvas.width = this.canvas.height = 0;
    this.ready = false;
  }
}

/** A bent screen is laid in this many flat pieces, across and down. */
const PIECES = [16, 8] as const;

export class Plain {
  readonly canvas: HTMLCanvasElement;
  readonly #c: CanvasRenderingContext2D;
  #picture: HTMLImageElement | undefined;
  #dpr = 1;
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.#c = canvas.getContext("2d")!;
  }
  async load(picture: string): Promise<void> {
    const i = new Image();
    i.src = picture;
    await i.decode();
    this.#picture = i;
  }
  size(w: number, h: number, dpr: number): void {
    this.#dpr = dpr;
    [this.canvas.width, this.canvas.height] = [Math.round(w * dpr), Math.round(h * dpr)];
  }
  room(_: AirLook): void {
    this.#c.setTransform(1, 0, 0, 1, 0, 0);
    this.#c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.#c.setTransform(this.#dpr, 0, 0, this.#dpr, 0, 0);
  }
  pane(l: PaneLook): void {
    if (l.seen < 0.01) return;
    const c = this.#c;
    const s = l.screen as unknown as Sheet | undefined;
    const lit = l.seen * l.power * (1 - 0.5 * Math.max(l.blur, l.dim * 0.8));
    if (l.bend > 0.5) return this.#bent(l.rect, l.bend, s, l.seen, lit);
    const { x, y, w, h } = l.rect;
    const r = cornerOf(w);
    const shape = new Path2D();
    shape.roundRect(x, y, w, h, r);
    c.save();
    c.globalAlpha = l.seen;
    c.shadowColor = `rgb(5 5 10 / ${0.6 * l.shadow})`;
    c.shadowBlur = 60 * this.#dpr;
    c.shadowOffsetY = 26 * this.#dpr;
    c.fillStyle = "#ead5fd";
    c.fill(shape);
    c.restore();
    c.save();
    c.clip(shape);
    c.globalAlpha = lit;
    if (s?.ready) c.drawImage(s.canvas, x, y, w, h);
    c.restore();
  }
  site(page: HTMLCanvasElement, _: boolean, live: Rect, seen: number): void {
    if (seen > 0.01) this.#bent(glassOf(live), 1, { canvas: page, ready: true }, seen, seen, GLASS.bend);
  }
  #bent(r: Rect, k: number, s: Pick<Sheet, "canvas" | "ready"> | undefined, seen: number, lit: number, to = SCREEN.bend): void {
    const c = this.#c;
    const [nx, ny] = PIECES;
    c.save();
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const [a, b, d] = [onPage(r, k, i / nx, j / ny, to), onPage(r, k, (i + 1) / nx, j / ny, to), onPage(r, k, i / nx, (j + 1) / ny, to)];
        c.setTransform(this.#dpr, 0, 0, this.#dpr, 0, 0);
        c.transform(b[0] - a[0], b[1] - a[1], d[0] - a[0], d[1] - a[1], a[0], a[1]);
        c.globalAlpha = seen;
        c.fillStyle = "#ead5fd";
        if (!s?.ready) c.fillRect(-0.01, -0.02, 1.02, 1.04);
        if (!s?.ready) continue;
        c.globalAlpha = lit;
        const [w, h] = [s.canvas.width / nx, s.canvas.height / ny];
        c.drawImage(s.canvas, i * w, j * h, w, h, -0.01, -0.02, 1.02, 1.04);
      }
    c.restore();
  }
  bar(a: [number, number], b: [number, number], wide: number, colour: Rgb, seen: number): void {
    const c = this.#c;
    c.globalAlpha = seen;
    c.strokeStyle = `rgb(${colour.map((v) => Math.round(v * 255)).join(" ")})`;
    c.lineWidth = wide;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(...a);
    c.lineTo(...b);
    c.stroke();
    c.globalAlpha = 1;
  }
  scene(l: SceneLook): void {
    if (!this.#picture || l.here < 0.01) return;
    const s = l.rect.w / SCREEN.box.w;
    this.#c.globalAlpha = l.here;
    this.#c.drawImage(this.#picture, l.rect.x - SCREEN.box.x * s, l.rect.y - SCREEN.box.y * s, SIZE[0] * s, SIZE[1] * s);
    this.#c.globalAlpha = 1;
  }
  screenful(): Sheet {
    return new Sheet();
  }
}
