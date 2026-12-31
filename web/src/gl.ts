/** The two or three things every drawing here needs from the graphics card. */
export interface Prog {
  p: WebGLProgram;
  u(name: string): WebGLUniformLocation | null;
  /** Waits for it, and says what is wrong with it if something is. */
  check(): void;
}
/** Starts it and does not wait, so that several can be made at the same time. */
export function program(gl: WebGL2RenderingContext, vert: string, frag: string, names: string[] = []): Prog {
  const p = gl.createProgram()!;
  for (const [t, s] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
    const h = gl.createShader(t)!;
    gl.shaderSource(h, s);
    gl.compileShader(h);
    gl.attachShader(p, h);
  }
  names.forEach((n, i) => gl.bindAttribLocation(p, i, n));
  gl.linkProgram(p);
  const at = new Map<string, WebGLUniformLocation | null>();
  return {
    p,
    u: (n) => (at.has(n) ? at.get(n)! : (at.set(n, gl.getUniformLocation(p, n)), at.get(n)!)),
    check() {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || gl.getAttachedShaders(p)!.map((h) => gl.getShaderInfoLog(h)).join());
    },
  };
}
/** When they are all made, without holding up the page. */
export async function made(gl: WebGL2RenderingContext, all: Prog[]): Promise<void> {
  const x = gl.getExtension("KHR_parallel_shader_compile") as { COMPLETION_STATUS_KHR: number } | null;
  while (x && !gl.isContextLost() && all.some((q) => !gl.getProgramParameter(q.p, x.COMPLETION_STATUS_KHR))) await new Promise((ok) => setTimeout(ok, 8));
  for (const q of all) q.check();
}
