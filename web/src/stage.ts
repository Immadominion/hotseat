/** Everything that is drawn on the graphics card: the room, the panes in it, and the picture in front of them. */
import { Air, type AirLook } from "./air.ts";
import { Bars } from "./bar.ts";
import { glassOf } from "./bend.ts";
import type { Rgb } from "./colours.ts";
import { Panes, Texture, type PaneLook, type Screenful } from "./pane.ts";
import type { Rect } from "./panes.ts";
import { Scene, type SceneLook } from "./scene.ts";

/** Whatever draws the page: the graphics card, or failing that the browser by hand (plain.ts). */
export interface Painter {
  load(picture: string): Promise<void>;
  size(w: number, h: number, dpr: number): void;
  room(o: AirLook): void;
  /** The page on the screen in the picture, around the live computer. Where it is follows from where that one is. */
  site(page: HTMLCanvasElement, fresh: boolean, live: Rect, seen: number): void;
  pane(l: PaneLook): void;
  /** A straight line, `wide` pixels wide, in front of the panes. */
  bar(a: [number, number], b: [number, number], wide: number, colour: Rgb, seen: number): void;
  /** The person at their desk, and the hands of everybody else. */
  scene(l: SceneLook): void;
  screenful(): Screenful;
}

export class Stage implements Painter {
  readonly gl: WebGL2RenderingContext;
  readonly canvas: HTMLCanvasElement;
  readonly #air: Air;
  readonly #panes: Panes;
  readonly #bars: Bars;
  readonly #scene: Scene;
  #site: Texture | undefined;
  #page: [number, number] = [1, 1];
  #dpr = 1;

  /** Nothing, if this browser cannot. */
  static open(canvas: HTMLCanvasElement): Stage | undefined {
    try {
      const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true });
      return gl ? new Stage(canvas, gl) : undefined;
    } catch (e) {
      console.warn("Drawing without the graphics card:", e);
      return undefined;
    }
  }
  constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
    this.canvas = canvas;
    this.gl = gl;
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    this.#air = new Air(gl);
    this.#panes = new Panes(gl);
    this.#bars = new Bars(gl);
    this.#scene = new Scene(gl);
    for (const x of [this.#air, this.#panes, this.#bars, this.#scene]) x.check();
  }
  load(picture: string): Promise<void> {
    return this.#scene.load(picture);
  }
  size(w: number, h: number, dpr: number): void {
    [this.#page, this.#dpr] = [[w, h], dpr];
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
  }
  room(o: AirLook): void {
    this.#air.draw(o, this.#page, this.#dpr);
  }
  site(page: HTMLCanvasElement, fresh: boolean, live: Rect, seen: number): void {
    if (fresh || !this.#site) (this.#site ??= new Texture(this.gl)).put(page);
    this.#panes.draw({ rect: glassOf(live), bend: 1, screen: this.#site, power: 1, seen, blur: 0, dim: 0, gloss: 0, shadow: 0, ripple: { x: 0, y: 0, t: -1 }, hand: [1, 1, 1] }, this.#page, true);
  }
  pane(l: PaneLook): void {
    this.#panes.draw(l, this.#page);
  }
  bar(a: [number, number], b: [number, number], wide: number, colour: Rgb, seen: number): void {
    this.#bars.draw(a, b, wide, colour, seen, this.#page, this.#dpr);
  }
  scene(l: SceneLook): void {
    this.#scene.draw(l, this.#page, this.#dpr);
  }
  screenful(): Screenful {
    return new Texture(this.gl);
  }
}
