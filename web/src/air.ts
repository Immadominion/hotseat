/** The room: near black in the middle, where the words and the computer are, and light sprayed in from the sides. The light is
 *  worked out on a small picture and enlarged; the spray is as fine as the screen. */
import type { Rgb } from "./colours.ts";
import { program, type Prog } from "./gl.ts";

const VERT = `#version 300 es
void main(){ vec2 a = vec2(gl_VertexID & 1, gl_VertexID >> 1)*4.-1.; gl_Position = vec4(a,0.,1.); }`;
/** How much light there is: 0 is coal, a half is blue, 1 is lilac. */
const FIELDS = `#version 300 es
precision highp float; out vec4 o;
uniform vec2 page, small, look; uniform float t, front;
float at(vec2 i){ return fract(sin(dot(i,vec2(127.1,311.7)))*43758.5); }
float soft(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(at(i),at(i+vec2(1,0)),f.x),mix(at(i+vec2(0,1)),at(i+1.),f.x),f.y); }
float blob(vec2 p, vec2 c, vec2 r){ vec2 d = (p-c)/r; return exp(-dot(d,d)); }
void main(){
  float whole = max(page.y, page.x*.6);
  vec2 k = (vec2(gl_FragCoord.x, small.y-gl_FragCoord.y)/small-.5)*page/whole, e = page*.5/whole;
  vec2 q = k + .10*vec2(soft(k*2.1+t*.035)-.5, soft(k*2.3-t*.03+9.)-.5) + .03*vec2(sin(k.y*5.+t*.12), sin(k.x*4.-t*.1)) - look*.03;
  float v = 1.10*blob(q, vec2(-e.x*1.06, e.y*.70), vec2(.36,.50)) + .60*blob(q, vec2(-e.x*.70, -e.y*.20), vec2(.20,.50))
          + .92*blob(q, vec2(e.x*1.10, e.y*.02), vec2(.33,.40)) + .62*blob(q, vec2(e.x*.80, e.y*.72), vec2(.27,.60))
          + .36*blob(q, vec2(0., e.y*.10), vec2(.66,.34));
  v -= .75*blob(q, vec2(0., -e.y*1.08), vec2(.95,.27)) ;
  // On a phone the words have the whole width, so the light begins under them.
  v -= 1.5*smoothstep(1.,.8,page.x/page.y)*smoothstep(-.06,-.25,q.y);
  // Where somebody works it is quiet: the light stays at the rim of the room.
  float calm = .52*v*smoothstep(.10,.62,length(k/e)*.62);
  o = vec4(clamp(mix(calm, v, front),0.,1.3)/1.3, 0., 0., 1.);
}`;
/** And the same light as spray: every dot is one colour, and further in there are fewer. In it stand two seats, whole at one end and gone at the other. */
const SPRAY = `#version 300 es
precision highp float; out vec4 o; uniform sampler2D from; uniform vec2 size, page, look; uniform float dpr, t, front; uniform vec3 tint;
const vec3 COAL = vec3(.075,.075,.102), BLUE = vec3(.392,.400,.930), LILAC = vec3(.855,.700,.895), HOT = vec3(1.,.318,.212);
float dot_(vec2 q){ vec3 r = fract(vec3(q.xyx)*vec3(.1031,.1030,.0973)); r += dot(r,r.yzx+33.33); return fract((r.x+r.y)*r.z); }
float slab(vec2 p, vec2 a, vec2 b, float w){ vec2 d = normalize(b-a), m = (a+b)*.5; p -= m; p = vec2(dot(p,d),dot(p,vec2(-d.y,d.x))); vec2 q = abs(p)-vec2(length(b-a)*.5,w); return length(max(q,0.))+min(max(q.x,q.y),0.); }
/* our sign without its dot, a hundred high: a chair that leans back, and an h */
float seat(vec2 p){ float d = min(slab(p, vec2(20.,17.), vec2(30.,60.), 11.), slab(p, vec2(33.,60.), vec2(33.,82.), 11.)); return min(min(d, slab(p, vec2(33.,59.), vec2(68.,59.), 11.)), slab(p, vec2(76.,68.), vec2(76.,82.), 11.)); }
void main(){
  vec2 px = vec2(gl_FragCoord.x, size.y-gl_FragCoord.y)/dpr; vec2 cell = floor(gl_FragCoord.xy/max(1.,dpr*.72)); float r = dot_(cell), r2 = dot_(cell+71.);
  float v = texture(from, gl_FragCoord.xy/size).r*1.3, mid = smoothstep(.05,.4,v)*(1.-smoothstep(.95,1.3,v));
  v += (r-.5)*(.07+.34*mid);
  vec3 blue = mix(BLUE, tint, .34), lilac = mix(LILAC, mix(tint,vec3(1.),.55), .22);
  vec3 c = mix(COAL, blue*.55, smoothstep(.10,.38,v)); c = mix(c, blue, smoothstep(.30,.58,v)); c = mix(c, lilac, smoothstep(.62,1.02,v));
  if (front > .01) {
    float whole = max(page.y, page.x*.6); vec2 k = (px-page*.5)/whole, e = page*.5/whole;
    for (int i=0;i<2;i++) {
      bool far = i==0; bool tall = page.x < page.y*.9; vec2 at = far ? vec2(e.x*.87,-e.y*(tall?.20:.50)) : vec2(-e.x*.885,-e.y*(tall?.11:.17)); float big = (far ? .27 : .22)*(tall?.55:1.), turn = far ? .16 : -.20;
      at += .008*vec2(sin(t*.21+float(i)*2.), cos(t*.17+float(i))) + look*(far ? .035 : .055);
      vec2 s = mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*(k-at)/big; if (dot(s,s) > 1.2) continue;
      // Sharp where it comes out of the dark, and sand at the other end.
      float along = far ? dot(s,vec2(-.42,.91)) : dot(s,vec2(.42,.91)), wide = mix(.6,30.,smoothstep(.02,.62,along)); s = s*100.+50.;
      float left = 1.-smoothstep(.22,.66,along)*.85, a = smoothstep(wide,-wide*.6, seat(s)+(r2-.5)*wide*1.5)*left;
      c = mix(c, far ? vec3(.93,.88,.985) : mix(blue,COAL,.12), a*front*.96);
      float ha = smoothstep(wide*.8,-wide*.5, length(s-vec2(57.5,24.))-19.+(r2-.5)*wide*1.2)*left;
      c = mix(c, HOT, ha*front*.97);
    }
  }
  c += (r+r2-1.)*.05*(.35+.65*smoothstep(0.,.5,dot(c,vec3(.33))));
  o = vec4(c,1.);
}`;

/** One dot of the small picture is this many of the page's. */
const COARSE = 8;

export interface AirLook {
  /** Whose light it is. */
  tint: Rgb;
  t: number;
  /** Where the pointer is, from the middle of the page, half a page each way. */
  look: [number, number];
  /** 1 on the front page, 0 where people work. */
  front: number;
}
export class Air {
  readonly #gl: WebGL2RenderingContext;
  readonly #fields: Prog;
  readonly #spray: Prog;
  readonly #none: WebGLVertexArrayObject;
  readonly #tex: WebGLTexture;
  readonly #fbo: WebGLFramebuffer;
  #small: [number, number] = [0, 0];
  constructor(gl: WebGL2RenderingContext) {
    this.#gl = gl;
    this.#fields = program(gl, VERT, FIELDS);
    this.#spray = program(gl, VERT, SPRAY);
    this.#none = gl.createVertexArray()!;
    this.#tex = gl.createTexture()!;
    this.#fbo = gl.createFramebuffer()!;
  }
  check(): void {
    this.#fields.check();
    this.#spray.check();
  }
  draw(o: AirLook, page: [number, number], dpr: number): void {
    const gl = this.#gl;
    const w = Math.ceil(page[0] / COARSE);
    const h = Math.ceil(page[1] / COARSE);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.#tex);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.#fbo);
    if (w !== this.#small[0] || h !== this.#small[1]) {
      this.#small = [w, h];
      // Ten bits: eight would show as steps once enlarged.
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB10_A2, w, h, 0, gl.RGBA, gl.UNSIGNED_INT_2_10_10_10_REV, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.#tex, 0);
    }
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.#none);
    gl.viewport(0, 0, w, h);
    const f = this.#fields;
    gl.useProgram(f.p);
    gl.uniform2f(f.u("page"), ...page);
    gl.uniform2f(f.u("small"), w, h);
    gl.uniform2f(f.u("look"), ...o.look);
    gl.uniform1f(f.u("t"), o.t);
    gl.uniform1f(f.u("front"), o.front);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    const s = this.#spray;
    gl.useProgram(s.p);
    gl.uniform1i(s.u("from"), 0);
    gl.uniform2f(s.u("size"), gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform2f(s.u("page"), ...page);
    gl.uniform2f(s.u("look"), ...o.look);
    gl.uniform1f(s.u("dpr"), dpr);
    gl.uniform1f(s.u("t"), o.t);
    gl.uniform1f(s.u("front"), o.front);
    gl.uniform3f(s.u("tint"), ...o.tint);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }
}
