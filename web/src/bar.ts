/** The line of the time that is left. */
import type { Rgb } from "./colours.ts";
import { program, type Prog } from "./gl.ts";

const VERT = `#version 300 es
uniform vec2 page, a, b; uniform float half_; out vec2 q;
void main(){ vec2 d = normalize(b-a), n = vec2(-d.y,d.x); float more = half_+1.5; vec2 s = vec2(gl_VertexID & 1, gl_VertexID >> 1)*2.-1.;
  q = mix(a,b,s.x*.5+.5) + d*s.x*more + n*s.y*more; gl_Position = vec4(q.x/page.x*2.-1., 1.-q.y/page.y*2., 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; in vec2 q; out vec4 o; uniform vec2 a, b; uniform float half_, dpr; uniform vec4 how;
void main(){ vec2 d = b-a; float k = clamp(dot(q-a,d)/dot(d,d),0.,1.); float l = length(q-a-d*k)-half_; o = vec4(how.rgb,1.)*how.a*clamp(.5-l*dpr,0.,1.); }`;

export class Bars {
  readonly #gl: WebGL2RenderingContext;
  readonly #p: Prog;
  readonly #none: WebGLVertexArrayObject;
  constructor(gl: WebGL2RenderingContext) {
    this.#gl = gl;
    this.#p = program(gl, VERT, FRAG);
    this.#none = gl.createVertexArray()!;
  }
  check(): void {
    this.#p.check();
  }
  draw(a: [number, number], b: [number, number], wide: number, colour: Rgb, seen: number, page: [number, number], dpr: number): void {
    if (seen < 0.01 || Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.01) return;
    const [gl, p] = [this.#gl, this.#p];
    gl.useProgram(p.p);
    gl.bindVertexArray(this.#none);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform2f(p.u("page"), ...page);
    gl.uniform2f(p.u("a"), ...a);
    gl.uniform2f(p.u("b"), ...b);
    gl.uniform1f(p.u("half_"), wide / 2);
    gl.uniform1f(p.u("dpr"), dpr);
    gl.uniform4f(p.u("how"), ...colour, seen);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }
}
