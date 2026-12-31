/** The picture on the front page: somebody at their desk, from above, and other people's hands on their computer. Where its
 *  screen is there is a hole, and the live one lies behind it. One flat drawing: what moves in it is bent a little, here and there. */
import { program, type Prog } from "./gl.ts";
import { MOVES, SCREEN, SIZE } from "./picture.ts";
import type { Rect } from "./panes.ts";

export interface SceneLook {
  /** Where its screen would lie on the page if it were flat. The rest follows. */
  rect: Rect;
  /** 1 all there, 0 blown away. */
  here: number;
  /** How far each part of it has moved, in pixels of the picture: one for each of MOVES. */
  moves: Float32Array;
}

const N = MOVES.length;
const VERT = `#version 300 es
uniform vec2 page, at, size; out vec2 q, p; void main(){ vec2 a = vec2(gl_VertexID & 1, gl_VertexID >> 1); q = a; p = at+a*size; gl_Position = vec4(p.x/page.x*2.-1., 1.-p.y/page.y*2., 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; in vec2 q, p; out vec4 o; uniform sampler2D photo; uniform vec4 part[${N}]; uniform vec2 move[${N}], big; uniform float here, dpr;
float dot_(vec2 c){ vec3 r = fract(vec3(c.xyx)*vec3(.1031,.1030,.0973)); r += dot(r,r.yzx+33.33); return fract((r.x+r.y)*r.z); }
void main(){
  vec2 i = q*big, d = vec2(0.);
  for (int n=0;n<${N};n++) { vec2 v = (i-part[n].xy)/part[n].zw; float l = dot(v,v); if (l < 1.) { l = 1.-l; d += move[n]*l*l; } }
  vec4 c = texture(photo, (i-d)/big);
  // Nothing in it ends in a line, and it goes as it came: as spray.
  float r = dot_(floor(gl_FragCoord.xy/max(1.,dpr*.72))+13.);
  vec2 f = abs(q-vec2(.5))*2.; float out_ = pow(pow(f.x,6.)+pow(f.y*.98,6.),1./6.);
  float keep = 1.-smoothstep(.93,1.0,f.x); keep = keep*1.18-.09 - (1.-here)*(1.9-.7*min(1.,out_));
  float a = smoothstep(-.10,.10, keep-r*.92+.02); a = mix(a, 1., step(.999,keep));
  o = c*a;
}`;

export class Scene {
  readonly #gl: WebGL2RenderingContext;
  readonly #p: Prog;
  readonly #none: WebGLVertexArrayObject;
  #tex: WebGLTexture | undefined;
  constructor(gl: WebGL2RenderingContext) {
    this.#gl = gl;
    this.#p = program(gl, VERT, FRAG);
    this.#none = gl.createVertexArray()!;
  }
  check(): void {
    this.#p.check();
  }
  get ready(): boolean {
    return !!this.#tex;
  }
  async load(url: string): Promise<void> {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    const b = await createImageBitmap(await r.blob(), { premultiplyAlpha: "premultiply", colorSpaceConversion: "none" });
    const gl = this.#gl;
    const tex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, b);
    gl.generateMipmap(gl.TEXTURE_2D);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
    b.close();
    this.#tex = tex;
  }
  draw(l: SceneLook, page: [number, number], dpr: number): void {
    if (!this.#tex || l.here < 0.004) return;
    const gl = this.#gl;
    const { p, u } = this.#p;
    const s = l.rect.w / SCREEN.box.w;
    gl.useProgram(p);
    gl.bindVertexArray(this.#none);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.#tex);
    gl.uniform1i(u("photo"), 0);
    gl.uniform2f(u("page"), ...page);
    gl.uniform2f(u("at"), l.rect.x - SCREEN.box.x * s, l.rect.y - SCREEN.box.y * s);
    gl.uniform2f(u("size"), SIZE[0] * s, SIZE[1] * s);
    gl.uniform2f(u("big"), ...SIZE);
    gl.uniform4fv(u("part"), PARTS);
    gl.uniform2fv(u("move"), l.moves);
    gl.uniform1f(u("here"), l.here);
    gl.uniform1f(u("dpr"), dpr);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }
}
const PARTS = new Float32Array(MOVES.flatMap((m) => [m.x, m.y, m.rx, m.ry]));
