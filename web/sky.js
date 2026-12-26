// Draws the stars. Every star keeps its true place in space, so the sky is right from anywhere.
// Directions: z points out of the plane of Earth's orbit, and the Sun is at 0, 0, 0. Units are light years.

const VERT = `#version 300 es
layout(location=0) in vec3 a_pos; layout(location=1) in vec3 a_vel; layout(location=2) in vec2 a_look;
uniform vec3 u_cam, u_r, u_u, u_f, u_pole; uniform vec2 u_mid, u_foc; uniform float u_dt, u_dpr, u_limit, u_map, u_fade;
out vec4 v_col; out float v_size;
void main() {
  vec3 now = a_pos + a_vel * u_dt, p = now - u_cam;
  float d = length(p), w = dot(p, u_f), size, alpha;
  float t = clamp((a_look.y + .1) / 3.2, 0., 1.);
  vec3 ink = t < .45 ? mix(vec3(.10,.22,.55), vec3(.20,.16,.40), t / .45) : mix(vec3(.20,.16,.40), vec3(.66,.25,.16), (t - .45) / .55);
  bool strip = abs(dot(normalize(now), u_pole)) < .0046077 && length(a_pos) < 326.156;
  if (u_map > .5) {
    if (length(a_pos) > 326.156 || gl_VertexID == 0) { gl_Position = vec4(2., 2., 2., 1.); return; }
    size = strip ? 5.5 : 1.5; alpha = strip ? .95 : .13;
    ink = strip ? vec3(.78,.22,.14) : ink;
  } else {
    float m = a_look.x + 5. * log(max(d, 1e-6) / 32.61564) / 2.302585;
    size = min((u_limit - m) * .92 + 1.1, 19.); alpha = clamp((u_limit - m) * .55 + .18, 0., .96);
    if (m > u_limit || d < .02) { gl_Position = vec4(2., 2., 2., 1.); return; }
  }
  gl_Position = vec4(u_mid.x * w + u_foc.x * dot(p, u_r), u_mid.y * w + u_foc.y * dot(p, u_u), 0., w);
  gl_PointSize = (size + 2.) * u_dpr; v_size = size; v_col = vec4(ink, alpha * u_fade);
}`;
const FRAG = `#version 300 es
precision mediump float; in vec4 v_col; in float v_size; out vec4 o;
void main() {
  float r = length(gl_PointCoord - .5) * (v_size + 2.), R = v_size * .5;
  float a = smoothstep(R + .7, R - .7, r);
  if (R > 5.) a = max(a * .97, .0);
  o = vec4(v_col.rgb, 1.) * a * v_col.a;
}`;

export const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const mul = (a, k) => [a[0]*k, a[1]*k, a[2]*k];
export const add = (a, b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
export const norm = a => mul(a, 1 / (len(a) || 1));
export const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];

// Earth's orbit slowly tips. The same formula as pole() in sky/zone.py
export function pole(year) {
  const t = (year - 2000) / 100, s = Math.PI / 180 / 3600;
  const p = s * (4.199094*t + .1939873*t**2 - .00022466*t**3 - 9.12e-7*t**4 + 1.2e-8*t**5);
  const q = s * (-46.811015*t + .0510283*t**2 + .00052413*t**3 - 6.46e-7*t**4 - 1.72e-8*t**5);
  return [p, -q, Math.sqrt(1 - p*p - q*q)];
}

// A camera turn as four numbers, so two turns can be blended smoothly
export function toQuat(f, up) {
  const r = norm(cross(f, up)), u = cross(r, f), b = mul(f, -1);
  const [a, d, g] = r, [b1, e, h] = u, [c, i, k] = b, tr = a + e + k;
  let q;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = [(h - i) / s, (c - g) / s, (d - b1) / s, s / 4]; }
  else if (a > e && a > k) { const s = Math.sqrt(1 + a - e - k) * 2; q = [s / 4, (b1 + d) / s, (c + g) / s, (h - i) / s]; }
  else if (e > k) { const s = Math.sqrt(1 + e - a - k) * 2; q = [(b1 + d) / s, s / 4, (i + h) / s, (c - g) / s]; }
  else { const s = Math.sqrt(1 + k - a - e) * 2; q = [(c + g) / s, (i + h) / s, s / 4, (d - b1) / s]; }
  return q;
}
export function fromQuat([x, y, z, w]) {
  return { r: [1-2*(y*y+z*z), 2*(x*y+z*w), 2*(x*z-y*w)], u: [2*(x*y-z*w), 1-2*(x*x+z*z), 2*(y*z+x*w)],
           f: [-2*(x*z+y*w), -2*(y*z-x*w), -(1-2*(x*x+y*y))] };
}
export function slerp(a, b, t) {
  let c = a.reduce((s, v, i) => s + v * b[i], 0);
  if (c < 0) { b = b.map(v => -v); c = -c; }
  if (c > .9995) { const q = a.map((v, i) => v + (b[i] - v) * t), l = Math.hypot(...q); return q.map(v => v / l); }
  const o = Math.acos(c), s = Math.sin(o);
  return a.map((v, i) => (v * Math.sin((1 - t) * o) + b[i] * Math.sin(t * o)) / s);
}

export class Sky {
  constructor(canvas, rows) {
    this.canvas = canvas; this.rows = rows; this.count = rows.length / 8;
    const gl = this.gl = canvas.getContext("webgl2", { antialias: false, premultipliedAlpha: true });
    if (!gl) throw new Error("no webgl2");
    const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const p = this.prog = gl.createProgram();
    gl.attachShader(p, make(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, rows, gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([i, n, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, o); });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.u = {}; for (const n of "cam r u f pole mid foc dt dpr limit map fade".split(" ")) this.u[n] = gl.getUniformLocation(p, "u_" + n);
  }
  resize(w, h) { this.W = w; this.H = h; this.dpr = Math.min(devicePixelRatio || 1, 2); this.canvas.width = w * this.dpr; this.canvas.height = h * this.dpr; this.gl.viewport(0, 0, this.canvas.width, this.canvas.height); }

  place(i, year) { const o = i * 8, r = this.rows, t = year - 2016; return [r[o] + r[o+3]*t, r[o+1] + r[o+4]*t, r[o+2] + r[o+5]*t]; }
  magnitude(i, d) { return this.rows[i*8 + 6] + 5 * Math.log10(Math.max(d, 1e-6) / 32.61564); }

  draw(cam, view) {
    const { gl, u } = this, { r, u: up, f } = cam.axes, foc = this.focal(cam);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform3fv(u.cam, cam.pos); gl.uniform3fv(u.r, r); gl.uniform3fv(u.u, up); gl.uniform3fv(u.f, f); gl.uniform3fv(u.pole, view.pole ?? pole(view.year));
    gl.uniform2f(u.mid, 2 * cam.cx / this.W - 1, 1 - 2 * cam.cy / this.H); gl.uniform2f(u.foc, 2 * foc / this.W, 2 * foc / this.H);
    gl.uniform1f(u.dt, view.year - 2016); gl.uniform1f(u.dpr, this.dpr); gl.uniform1f(u.limit, view.limit); gl.uniform1f(u.map, view.map ? 1 : 0); gl.uniform1f(u.fade, view.fade ?? 1);
    gl.drawArrays(gl.POINTS, 0, this.count);
  }
  focal(cam) { return Math.min(this.W, this.H * 1.4) / 2 / Math.tan(cam.fov * Math.PI / 360); }
  // from a place in space to a place on the screen
  screen(p, cam) {
    const v = [p[0]-cam.pos[0], p[1]-cam.pos[1], p[2]-cam.pos[2]], w = dot(v, cam.axes.f), d = len(v);
    if (w <= d * .05) return null;
    const k = this.focal(cam) / w;
    return { x: cam.cx + k * dot(v, cam.axes.r), y: cam.cy - k * dot(v, cam.axes.u), d };
  }
  // the star nearest to a click, brighter ones win a little
  hit(x, y, cam, view) {
    let best = -1, score = 17;
    for (let i = 1; i < this.count; i++) {
      const p = this.place(i, view.year);
      if (view.map) { if (!view.inStrip.has(i)) continue; }
      const s = this.screen(p, cam); if (!s) continue;
      const gap = Math.hypot(s.x - x, s.y - y); if (gap > 17) continue;
      if (!view.map) { const m = this.magnitude(i, s.d); if (m > view.limit || s.d < .02) continue; if (gap + m * 1.2 < score) { score = gap + m * 1.2; best = i; } }
      else if (gap < score) { score = gap; best = i; }
    }
    return best;
  }
}
