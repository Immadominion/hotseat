/** A pane of glass with a live computer on it. */
import type { Rgb } from "./colours.ts";
import { program, type Prog } from "./gl.ts";
import { cornerOf, type Rect } from "./panes.ts";
import { GLASS, SCREEN } from "./picture.ts";

/** A live picture, wherever it is kept. */
export interface Screenful {
  readonly ready: boolean;
  put(src: TexImageSource): void;
  drop(): void;
}
/** One that has reached the graphics card. */
export class Texture implements Screenful {
  readonly tex: WebGLTexture;
  ready = false;
  readonly #gl: WebGL2RenderingContext;
  constructor(gl: WebGL2RenderingContext) {
    this.#gl = gl;
    this.tex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }
  put(src: TexImageSource): void {
    const gl = this.#gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.ready = true;
  }
  drop(): void {
    this.#gl.deleteTexture(this.tex);
  }
}

export interface PaneLook {
  rect: Rect;
  /** 1 lying in the computer of the picture, bent as its screen is, 0 flat on the page. */
  bend: number;
  screen: Screenful | undefined;
  /** 0 to 1 each: how lit, how much here, how far out of focus, how far stepped back. */
  power: number;
  seen: number;
  blur: number;
  dim: number;
  /** How much the glass shines: nothing while somebody plays, because what they see must be exact. */
  gloss: number;
  /** 0 to 1: its shadow. Panes on top of each other share one. */
  shadow: number;
  ripple: { x: number; y: number; t: number };
  hand: Rgb;
  /** 1 set into the frame of a computer, where it has hardly any corners, 0 lying free. */
  square?: number;
}

/** The sheet is made of this many pieces across and down, so that it can bend. */
const CELLS = [24, 14] as const;
const VERT = `#version 300 es
uniform vec2 page, at, size, to[16]; uniform float over, bend; out vec2 p;
vec4 four(float t){ float s = 1.-t; return vec4(s*s*s, 3.*s*s*t, 3.*s*t*t, t*t*t); }
void main(){
  int cell = gl_VertexID/6, k = gl_VertexID%6; vec2 c = vec2(cell%${CELLS[0]}, cell/${CELLS[0]}) + vec2(k==1||k==2||k==4, k==2||k==4||k==5);
  p = c/vec2(${CELLS[0]}.,${CELLS[1]}.)*(size+2.*over)-over-size*.5;
  vec2 uv = p/size+.5, q = uv;
  if (bend > 0.) { vec2 in_ = clamp(uv,0.,1.), b = uv-in_; vec4 x = four(in_.x), y = four(in_.y); for (int j=0;j<4;j++) for (int i=0;i<4;i++) b += to[j*4+i]*x[i]*y[j]; q = mix(uv, b, bend); }
  q = at+q*size; gl_Position = vec4(q.x/page.x*2.-1., 1.-q.y/page.y*2., 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; in vec2 p; out vec4 o;
uniform sampler2D video; uniform bool on; uniform vec2 size; uniform vec3 hand, ripple; uniform float corner, power, seen, blur, dim, gloss, shadow, unit, bend, under_;
float box(vec2 q, vec2 h, float r){ q = abs(q)-h+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
vec2 erf(vec2 x){ vec2 s = sign(x), a = abs(x); x = 1.+(.278393+(.230389+.078108*a*a)*a)*a; x *= x; return s-s/(x*x); }
float gloom(vec2 q, vec2 h, float s){ vec2 a = erf((q+h)*(.7071/s)), b = erf((q-h)*(.7071/s)); return (a.x-b.x)*(a.y-b.y)*.25; }
void main(){
  // The page on that screen goes a little under its frame. The live one has corners, and out of the computer an edge of its own.
  float flat_ = 1.-bend; vec2 half_ = size*.5; float px = max(length(fwidth(p))*.7071,1e-4), d = box(p, half_, corner*(1.-under_))-7.*under_, in_ = smoothstep(.5*px,-.5*px,d);
  float wide = gloom(p-vec2(0.,30.)*unit, half_-vec2(10.)*unit, 38.*unit)*.62*shadow*flat_, close_ = gloom(p-vec2(0.,5.)*unit, half_-1.*unit, 8.*unit)*.40*shadow*flat_;
  vec4 under = vec4(vec3(.02,.02,.04), 1.)*(1.-(1.-wide)*(1.-close_));
  // and it lights what is around it, in the colour of whoever is in it
  float glow = gloom(p, half_, 60.*unit)*(1.-smoothstep(0.,150.*unit,d))*.34*shadow*flat_*power; under.rgb += mix(hand,vec3(.6,.6,1.),.35)*glow*.8;
  if (in_ <= 0.) { o = under*seen; return; }
  vec2 uv = p/size+.5, q = uv; float lift = 0.;
  if (ripple.z >= 0.) {                                 // the glass gives a little where a hand goes in
    vec2 v = (uv-ripple.xy)*vec2(size.x/size.y,1.); float l = length(v)+1e-4, ring = l-ripple.z*1.3, left = (1.-ripple.z)*(1.-ripple.z);
    float wave = exp(-ring*ring*85.)*left; q += v/l*wave*.05*vec2(size.y/size.x,1.);
    lift = (exp(-pow(ring+.055,2.)*420.)*.55+wave*.16)*left;
  }
  // No picture yet: the screen is on, and pale.
  vec3 c = vec3(.918,.835,.992);
  if (on) {
    vec3 s; q = clamp(q,.0005,.9995);
    if (blur > .004) {
      // a round lens: many soft points on a spiral, heavier in the middle, each already a little blurred so that no steps show
      vec2 big = vec2(textureSize(video,0)); float w_ = blur*big.x*.03, lod = max(0.,log2(w_*.42)), sum = 0.; s = vec3(0.);
      for (int i=0;i<32;i++) { float f = (float(i)+.5)/32., w = exp(-2.2*f), t = float(i)*2.39996;
        s += w*textureLod(video, clamp(q+vec2(cos(t),sin(t))*sqrt(f)*w_/big,.0005,.9995), lod).rgb; sum += w; }
      s /= sum; }
    else s = texture(video,q).rgb;
    s = mix(s, vec3(dot(s,vec3(.3,.59,.11)))*.35+vec3(.58,.54,.62), .5*blur);
    c = mix(c, s, power);
  }
  c *= 1.-dim*.55;
  // in the computer: a soft sheen from the lamp, darker towards the frame as such screens are from above
  float rim = min(min(uv.x,1.-uv.x)*size.x/size.y, min(uv.y,1.-uv.y));
  c *= 1.-under_*.07*(1.-smoothstep(0.,.10,rim)); c += bend*gloss*.05*smoothstep(.55,0.,length((uv-vec2(.2,.02))*vec2(1.,1.6)));
  c = mix(c, mix(vec3(1.),hand,.25), lift);
  // its edge: a hair of light, more of it along the top
  float lip = smoothstep(-1.5*max(1.,unit)-.5*px,-1.5*max(1.,unit)+.5*px,d)*flat_; c = mix(c, vec3(.93,.90,1.), lip*mix(.16,.46,smoothstep(.2,-1.,p.y/half_.y)));
  o = mix(under, vec4(c,1.), in_)*seen;
}`;

export class Panes {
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
  /** `site`: the page on the screen in the picture, and not the live computer in it. */
  draw(l: PaneLook, page: [number, number], site = false): void {
    if (l.seen < 0.004) return;
    const gl = this.#gl;
    const { p, u } = this.#p;
    const r = l.rect;
    // Small panes cast small shadows.
    const unit = Math.min(1, Math.max(0.32, r.w / 880));
    gl.useProgram(p);
    gl.bindVertexArray(this.#none);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform2f(u("page"), ...page);
    gl.uniform2fv(u("to"), site ? GLASS.bend : SCREEN.bend);
    gl.uniform1f(u("under_"), site ? 1 : 0);
    gl.uniform2f(u("at"), r.x, r.y);
    gl.uniform2f(u("size"), r.w, r.h);
    gl.uniform1f(u("over"), l.bend > 0.999 ? 8 : 150 * unit);
    gl.uniform1f(u("unit"), unit);
    gl.uniform1f(u("corner"), cornerOf(r.w) * (1 - (l.square ?? 0)));
    gl.uniform3f(u("hand"), ...l.hand);
    gl.uniform3f(u("ripple"), l.ripple.x, l.ripple.y, l.ripple.t);
    for (const k of ["power", "seen", "blur", "dim", "gloss", "shadow", "bend"] as const) gl.uniform1f(u(k), l[k]);
    gl.uniform1i(u("on"), l.screen?.ready ? 1 : 0);
    gl.uniform1i(u("video"), 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, (l.screen as Texture | undefined)?.tex ?? null);
    gl.drawArrays(gl.TRIANGLES, 0, CELLS[0] * CELLS[1] * 6);
    gl.bindVertexArray(null);
  }
}
