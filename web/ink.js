// Letters built from cases. The inked area of a sentence is divided into as many pieces as there are cases;
// each piece is one real decision. Pieces whose decision broke the rule come loose and drop to the foot of the page.
const VS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
in vec2 p; in float cell;
uniform sampler2D A, B, C; uniform vec2 res; uniform float t, size, hot, ghost; uniform int W;
out vec4 col;
float ease(float x){ x = clamp(x, 0., 1.); return 1. - pow(1. - x, 3.); }
void main(){
  int i = int(cell); ivec2 at = ivec2(i % W, i / W);
  vec4 a = texelFetch(A, at, 0);   // centre x,y | start offset x,y
  vec4 b = texelFetch(B, at, 0);   // fall offset x,y | turn | delay
  vec4 c = texelFetch(C, at, 0);   // broke, shown, seed, exam
  float inn = ease((t - b.w * .55) / .75), drop = c.x * ease((t - 1.15 - b.w * .5) / .8);
  float bounce = drop * drop;
  float ang = b.z * drop + (1. - inn) * (c.z - .5) * 3.;
  vec2 d = p - a.xy; float s = sin(ang), k = cos(ang);
  vec2 q = a.xy + mat2(k, s, -s, k) * d * (1. - .08 * drop) + a.zw * (1. - inn) + b.xy * vec2(drop, bounce);
  bool on = hot >= 0. && abs(hot - cell) < .5;
  vec3 ink = mix(INK, RED, c.x * smoothstep(0.9, 1.25, t - b.w * .3));
  col = vec4(ink, c.y * smoothstep(0., .25, inn));
  if (hot >= 0. && !on) col.a *= .34;
  gl_Position = vec4(q.x / res.x * 2. - 1., 1. - q.y / res.y * 2., 0., 1.);
  if (ghost > .5) { col = vec4(vec3(.85), c.x * c.y * smoothstep(1.15, 1.9, t)); gl_Position = vec4(p.x / res.x * 2. - 1., 1. - p.y / res.y * 2., 0., 1.); gl_PointSize = size; return; }
  gl_PointSize = size * (on ? 1.5 : 1.) * (abs(ang) > .01 ? 1.42 : 1.);
}`;
const FS = `#version 300 es
precision highp float; in vec4 col; out vec4 o; void main(){ if (col.a < .01) discard; o = vec4(col.rgb * col.a, col.a); }`;
const rgb = h => `vec3(${[1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(4)).join(",")})`;
const hash = n => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

export class Ink {
  constructor(canvas, colours) {
    this.c = canvas; this.gl = canvas.getContext("webgl2", { antialias: false, premultipliedAlpha: true });
    if (!this.gl) throw new Error("no-webgl");
    const g = this.gl, mk = (type, src) => { const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s)); return s; };
    const vs = VS.replace("INK", rgb(colours.ink)).replace("RED", rgb(colours.broke));
    this.pr = g.createProgram(); g.attachShader(this.pr, mk(g.VERTEX_SHADER, vs)); g.attachShader(this.pr, mk(g.FRAGMENT_SHADER, FS)); g.linkProgram(this.pr); g.useProgram(this.pr);
    this.u = Object.fromEntries(["res", "t", "size", "hot", "ghost", "W", "A", "B", "C"].map(n => [n, g.getUniformLocation(this.pr, n)]));
    this.buf = g.createBuffer(); this.tex = [0, 1, 2].map(() => g.createTexture());
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    this.last = new Map(); this.hot = -1; this.n = 0; this.still = matchMedia("(prefers-reduced-motion: reduce)");
  }
  fit() {
    const d = Math.min(devicePixelRatio || 1, 2), r = this.c.getBoundingClientRect();
    this.d = d; this.c.width = Math.round(r.width * d); this.c.height = Math.round(r.height * d);
  }
  // cases: [{key, broke, shown}], box: area in css px the words may fill, floor: y where loose pieces settle
  write(text, cases, { box, floor, font, leading = 0.94 }) {
    this.fit();
    const { d } = this, W = this.c.width, H = this.c.height, off = new OffscreenCanvas(W, H), x = off.getContext("2d", { willReadFrequently: true });
    const [bx, by, bw, bh] = box.map(v => v * d), words = text.split(" ");
    let size = bh, lines;
    const wrap = s => { x.font = font(s); const out = [[]]; for (const w of words) { const l = out[out.length - 1]; if (l.length && x.measureText([...l, w].join(" ")).width > bw) out.push([w]); else l.push(w); } return out.map(l => l.join(" ")); };
    for (;; size *= .965) { lines = wrap(size); if (lines.length * size * leading <= bh && lines.every(l => x.measureText(l).width <= bw) || size < 12) break; }
    x.fillStyle = "#000"; x.textBaseline = "alphabetic"; x.font = font(size);
    lines.forEach((l, i) => x.fillText(l, bx, by + size * (.76 + i * leading)));
    const px = x.getImageData(0, 0, W, H).data, ink = [];
    for (let i = 3, k = 0; i < px.length; i += 4, k++) if (px[i] > 110) ink.push(k);
    const n = cases.length; this.n = n; this.cases = cases; this.textBottom = (by + size * (.1 + lines.length * leading)) / d; this.size = size / d;
    // Seeds spread evenly through the ink, then every inked pixel joins its nearest seed.
    const area = ink.length / n, g = Math.max(2, Math.sqrt(area) * 1.05), gw = Math.ceil(W / g) + 1, grid = new Map(), sx = new Float32Array(n), sy = new Float32Array(n);
    for (let i = 0; i < n; i++) { const k = ink[Math.min(ink.length - 1, Math.floor((i + hash(i) * .9) * area))]; sx[i] = k % W; sy[i] = (k / W) | 0; }
    for (let pass = 0; pass < 5; pass++) {
      grid.clear();
      for (let i = 0; i < n; i++) { const k = ((sy[i] / g) | 0) * gw + ((sx[i] / g) | 0); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
      const ax = new Float64Array(n), ay = new Float64Array(n), c = new Uint32Array(n), step = pass < 4 ? Math.max(1, Math.floor(ink.length / 90000)) : 1;
      if (pass === 4) this.own = new Uint32Array(ink.length);
      for (let q = 0; q < ink.length; q += step) {
        const X = ink[q] % W, Y = (ink[q] / W) | 0, cx = (X / g) | 0, cy = (Y / g) | 0; let best = -1, bd = 1e12;
        for (let r = 1; best < 0 || r === 1; r++) { for (let j = cy - r; j <= cy + r; j++) for (let i = cx - r; i <= cx + r; i++) { const m = grid.get(j * gw + i); if (m) for (const s of m) { const e = (sx[s] - X) ** 2 + (sy[s] - Y) ** 2; if (e < bd) { bd = e; best = s; } } } if (r > 60) break; }
        if (best < 0) best = 0;
        ax[best] += X; ay[best] += Y; c[best]++; if (pass === 4) this.own[q] = best;
      }
      for (let i = 0; i < n; i++) if (c[i]) { sx[i] = ax[i] / c[i]; sy[i] = ay[i] / c[i]; }
    }
    const v = new Float32Array(ink.length * 3);
    for (let q = 0; q < ink.length; q++) { v[q * 3] = ink[q] % W + .5; v[q * 3 + 1] = ((ink[q] / W) | 0) + .5; v[q * 3 + 2] = this.own[q]; }
    const TW = this.TW = Math.ceil(Math.sqrt(n)) || 1, A = new Float32Array(TW * TW * 4), B = new Float32Array(TW * TW * 4), C = new Float32Array(TW * TW * 4), next = new Map(), fl = floor * d;
    // Loose pieces settle in a shallow heap under where they came from.
    const loose = cases.reduce((s, c) => s + !!c.broke, 0), L = bx, RR = bx + bw, slots = Math.floor((RR - L) / (g * .9)), heap = new Float32Array(slots).fill(0);
    const room = Math.max(g * 2, fl - (by + size * (.1 + lines.length * leading)) - g), wide = Math.min(1, loose * g * g * .66 / (room * .55 * bw)); // spread out when there are many
    for (let i = 0; i < n; i++) {
      const k = cases[i], was = this.last.get(k.key), h = hash(i + 3), o = i * 4;
      A[o] = sx[i]; A[o + 1] = sy[i]; next.set(k.key, [sx[i] / d, sy[i] / d]);
      A[o + 2] = was ? was[0] * d - sx[i] : (h - .5) * W * .5; A[o + 3] = was ? was[1] * d - sy[i] : (hash(i + 9) > .5 ? 1 : -1) * H * (.6 + h * .5);
      if (k.broke) {
        const own = sx[i] + (h - .5) * W * .12, any = L + hash(i + 21) * (RR - L), tx = own + (any - own) * wide;
        let col = Math.max(0, Math.min(slots - 1, ((tx - L) / (g * .9)) | 0)); for (let s = 0; s < 6; s++) { const l = heap[col - 1] ?? 1e9, r = heap[col + 1] ?? 1e9; if (Math.min(l, r) < heap[col] - 1) col += l < r ? -1 : 1; else break; }
        const ty = fl - heap[col] * g * .72 - g * .5; heap[col]++;
        B[o] = L + (col + .5) * g * .9 - sx[i]; B[o + 1] = ty - sy[i]; B[o + 2] = (hash(i + 5) - .5) * 5;
      }
      B[o + 3] = h; C[o] = k.broke ? 1 : 0; C[o + 1] = 1; C[o + 2] = hash(i + 7);
    }
    this.A = A; this.B = B; this.C = C; this.g = g; this.last = next; this.count = ink.length;
    const G = this.gl; G.viewport(0, 0, W, H); G.bindBuffer(G.ARRAY_BUFFER, this.buf); G.bufferData(G.ARRAY_BUFFER, v, G.STATIC_DRAW);
    const P = G.getAttribLocation(this.pr, "p"), Ce = G.getAttribLocation(this.pr, "cell");
    G.enableVertexAttribArray(P); G.vertexAttribPointer(P, 2, G.FLOAT, false, 12, 0); G.enableVertexAttribArray(Ce); G.vertexAttribPointer(Ce, 1, G.FLOAT, false, 12, 8);
    [A, B, C].forEach((_, i) => this.send(i));
    G.uniform2f(this.u.res, W, H); G.uniform1f(this.u.size, 1); G.uniform1i(this.u.W, TW); ["A", "B", "C"].forEach((n, i) => G.uniform1i(this.u[n], i));
    this.hot = -1; this.t0 = performance.now(); this.run();
  }
  send(i) { const G = this.gl; G.activeTexture(G.TEXTURE0 + i); G.bindTexture(G.TEXTURE_2D, this.tex[i]); G.texImage2D(G.TEXTURE_2D, 0, G.RGBA32F, this.TW, this.TW, 0, G.RGBA, G.FLOAT, [this.A, this.B, this.C][i]); G.texParameteri(G.TEXTURE_2D, G.TEXTURE_MIN_FILTER, G.NEAREST); G.texParameteri(G.TEXTURE_2D, G.TEXTURE_MAG_FILTER, G.NEAREST); }
  show(test) { for (let i = 0; i < this.n; i++) this.C[i * 4 + 1] = test(this.cases[i]) ? 1 : 0; this.send(2); this.paint(); }
  settled() { return this.still.matches || performance.now() - this.t0 > 2600; }
  paint() { const G = this.gl, t = this.still.matches ? 9 : (performance.now() - this.t0) / 1000; G.clearColor(0, 0, 0, 0); G.clear(G.COLOR_BUFFER_BIT); G.uniform1f(this.u.t, t); G.uniform1f(this.u.hot, this.hot); for (const pale of [1, 0]) { G.uniform1f(this.u.ghost, pale); G.drawArrays(G.POINTS, 0, this.count); } }
  run() { cancelAnimationFrame(this.raf); const f = () => { this.paint(); if (!this.settled()) this.raf = requestAnimationFrame(f); }; f(); }
  at(x, y) { // nearest piece to a point, in css px
    if (!this.n) return -1; const X = x * this.d, Y = y * this.d; let best = -1, bd = (this.g * 1.1 + 6) ** 2;
    for (let i = 0; i < this.n; i++) { if (!this.C[i * 4 + 1]) continue; const b = this.C[i * 4], e = (this.A[i * 4] + this.B[i * 4] * b - X) ** 2 + (this.A[i * 4 + 1] + this.B[i * 4 + 1] * b - Y) ** 2; if (e < bd) { bd = e; best = i; } }
    return best;
  }
  where(i) { const b = this.C[i * 4]; return [(this.A[i * 4] + this.B[i * 4] * b) / this.d, (this.A[i * 4 + 1] + this.B[i * 4 + 1] * b) / this.d]; }
  light(i) { if (i !== this.hot) { this.hot = i; this.paint(); } }
}
