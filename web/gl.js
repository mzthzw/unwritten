// Draws the decision map on the graphics card: one strip per decision, all of them in one call.
// Every line holds where it was and where it is going, so a change moves it without rebuilding anything.
// Once the lines stand still, two finished pictures are kept, one in colour and one in grey. Bringing a band
// forward then blends those two and draws only that band's own lines over them.
import { LINE_FRAG, LINE_VERT, SHEET_FRAG, SHEET_VERT, STEPS } from "./shaders.js";

const rgb = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255);
const FIELDS = { aWas: Float32Array, aNow: Float32Array, aBend: Float32Array, aShow: Uint8Array, aBand: Uint8Array };
const NAMES = Object.keys(FIELDS);
const chosen = (m) => m.sel.some((v) => v >= 0);

export class Lines {
  constructor(canvas, colours) {
    this.canvas = canvas;
    this.colours = colours;
    canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
    canvas.addEventListener("webglcontextrestored", () => {
      this.start();
      if (this.n) this.fill();
      this.draw();
    });
    this.start();
  }
  start() {
    const g = (this.g = this.canvas.getContext("webgl2", { antialias: false, premultipliedAlpha: true, powerPreference: "high-performance" }));
    if (!g) throw new Error("No WebGL2");
    const build = (sources, uniforms) => {
      const p = g.createProgram();
      [g.VERTEX_SHADER, g.FRAGMENT_SHADER].forEach((type, i) => {
        const s = g.createShader(type);
        g.shaderSource(s, sources[i]);
        g.compileShader(s);
        if (!g.getShaderParameter(s, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error(g.getShaderInfoLog(s));
        g.attachShader(p, s);
      });
      g.linkProgram(p);
      if (!g.getProgramParameter(p, g.LINK_STATUS) && !g.isContextLost()) throw new Error(g.getProgramInfoLog(p));
      return { p, at: Object.fromEntries(uniforms.map((n) => [n, g.getUniformLocation(p, n)])) };
    };
    this.line = build([LINE_VERT, LINE_FRAG], ["uSize", "uX", "uT", "uHalf", "uDpr", "uPass", "uTone", "uDeep", "uLit", "uOne", "uTwo", "uBad", "uDim", "uSel", "uMix"]);
    this.sheet = build([SHEET_VERT, SHEET_FRAG], ["uFirst", "uSecond", "uBlend"]);
    // Three sets of lines: all of them, those brought forward, and those that broke the rule.
    this.sets = Object.fromEntries(["all", "lit", "red"].map((k) => [k, { ...this.sets?.[k], ...this.buffers(), stale: true }]));
    this.none = g.createVertexArray();
    this.pictures = {};
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
  }
  buffers() {
    const { g } = this, vao = g.createVertexArray(), buf = {};
    g.bindVertexArray(vao);
    for (const name of NAMES) {
      const at = g.getAttribLocation(this.line.p, name);
      g.bindBuffer(g.ARRAY_BUFFER, (buf[name] = g.createBuffer()));
      g.enableVertexAttribArray(at);
      if (FIELDS[name] === Float32Array) g.vertexAttribPointer(at, 4, g.FLOAT, false, 0, 0);
      else g.vertexAttribPointer(at, 4, g.UNSIGNED_BYTE, name === "aShow", 0, 0);
      g.vertexAttribDivisor(at, 1);
    }
    return { vao, buf };
  }
  /** n lines. won and broke say how each one is coloured. They are drawn in a fixed mixed order so neither colour covers the other. */
  load(won, broke) {
    const n = (this.n = won.length);
    this.slot = new Uint32Array(n);
    for (let i = 0; i < n; i++) this.slot[i] = i;
    let seed = 7;
    for (let i = n - 1; i > 0; i--) {
      seed = (seed * 16807) % 2147483647;
      const j = seed % (i + 1);
      [this.slot[i], this.slot[j]] = [this.slot[j], this.slot[i]];
    }
    for (const s of Object.values(this.sets)) Object.assign(s, { n: 0, stale: true, data: Object.fromEntries(NAMES.map((k) => [k, new FIELDS[k](n * 4)])) });
    this.sets.all.n = n;
    const { aShow } = this.sets.all.data;
    for (let i = 0; i < n; i++) {
      aShow[this.slot[i] * 4 + 2] = won[i] ? 255 : 0;
      aShow[this.slot[i] * 4 + 3] = broke[i] ? 255 : 0;
    }
    this.t = this.u = 1;
    this.fresh = true;
    this.tone = this.toneWas = null;
    this.mix = [{ sel: [-1, -1, -1, -1], from: 1 }];
    this.fill();
  }
  /** Which band of each column a line runs through. The groups it was in before are kept, so an old choice can still fade out. */
  bands([a, b, c], ruleOf) {
    const { aBand } = this.sets.all.data;
    for (let i = 0; i < this.n; i++) {
      const k = this.slot[i] * 4;
      aBand[k + 3] = aBand[k];
      aBand[k] = a[i];
      aBand[k + 1] = ruleOf[b[i]];
      aBand[k + 2] = c[i];
    }
    this.mix = this.mix.map((m) => ({ ...m, sel: [-1, m.sel[1], m.sel[2], m.sel[0]] }));
    this.fill(["aBand"]);
  }
  /** Bring the lines through `sel` forward. Choices still fading go on doing so from where they are. */
  light(sel, tone) {
    this.toneWas = this.tones();
    this.tone = tone;
    this.toneWas ??= tone;
    const now = this.weights(), last = this.mix.at(-1), to = [...sel, -1];
    let mix = this.mix.map((m, i) => ({ sel: m.sel, from: now[i] }));
    if (String(last.sel) !== String(to)) mix.push({ sel: to, from: 0 });
    mix = mix.filter((m, i) => m.from > 0.02 || i === mix.length - 1);
    while (mix.length > 4) mix.splice(0, 1).forEach((m) => (mix[0].from += m.from));
    this.mix = mix;
    this.u = 0;
    this.sets.lit.stale = true;
  }
  weights() {
    return this.mix.map((m, i) => (i === this.mix.length - 1 ? m.from + (1 - m.from) * this.u : m.from * (1 - this.u)));
  }
  tones() {
    const { tone, toneWas, u } = this;
    return tone && Object.fromEntries(Object.keys(tone).map((k) => [k, toneWas[k] + (tone[k] - toneWas[k]) * u]));
  }
  fill(names = NAMES) {
    this.send(this.sets.all, names);
    this.sets.lit.stale = this.sets.red.stale = true;
    for (const p of Object.values(this.pictures)) p.stale = true;
  }
  send({ buf, data, n }, names = NAMES) {
    const { g } = this;
    for (const k of names) {
      g.bindBuffer(g.ARRAY_BUFFER, buf[k]);
      g.bufferData(g.ARRAY_BUFFER, data[k], g.DYNAMIC_DRAW, 0, n * 4);
    }
  }
  /** Copy the lines that pass `test` into a set of their own, so that only they are drawn. */
  gather(set, test) {
    const from = NAMES.map((k) => this.sets.all.data[k]), to = NAMES.map((k) => set.data[k]);
    let m = 0;
    for (let k = 0; k < this.n * 4; k += 4) {
      if (!test(k)) continue;
      for (let f = 0; f < from.length; f++) for (let j = 0; j < 4; j++) to[f][m + j] = from[f][k + j];
      m += 4;
    }
    set.n = m / 4;
    set.stale = false;
    if (m) this.send(set);
  }
  /** New places. Whatever is on screen now becomes the start of the move. */
  aim({ Y, J }, on, wide) {
    const { aWas, aNow, aBend, aShow } = this.sets.all.data, t = this.fresh ? 1 : this.t;
    for (let i = 0; i < this.n; i++) {
      const k = this.slot[i] * 4, y = i * 3, j = i * 2;
      // A line that was not on screen starts where it is going, and fades in there. One that leaves keeps its place.
      const here = aShow[k] + (aShow[k + 1] - aShow[k]) * t, still = this.fresh || here < 3, stays = on[i];
      for (let c = 0; c < 3; c++) {
        const was = aWas[k + c] + (aNow[k + c] - aWas[k + c]) * t;
        if (stays) aNow[k + c] = Y[y + c];
        aWas[k + c] = still ? aNow[k + c] : was;
      }
      for (let c = 0; c < 2; c++) {
        const was = aBend[k + c] + (aBend[k + 2 + c] - aBend[k + c]) * t;
        if (stays) aBend[k + 2 + c] = J[j + c];
        aBend[k + c] = still ? aBend[k + 2 + c] : was;
      }
      aShow[k] = here;
      aShow[k + 1] = stays ? 255 : 0;
    }
    this.wide = wide;
    this.fresh = false;
    this.t = 0;
    this.fill(["aWas", "aNow", "aBend", "aShow"]);
  }
  /** x: where the two curves start and end, in page pixels. */
  size(w, h, x) {
    Object.assign(this, { w, h, x });
    for (const p of Object.values(this.pictures)) p.stale = true;
  }
  /** A picture to draw into, kept until its size changes. */
  picture(name, w, h) {
    const { g } = this, had = this.pictures[name];
    if (had?.w === w && had.h === h) return had;
    if (had) g.deleteTexture(had.tex), g.deleteFramebuffer(had.fbo);
    const tex = g.createTexture(), fbo = g.createFramebuffer();
    g.bindTexture(g.TEXTURE_2D, tex);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null);
    for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.LINEAR);
    for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
    g.bindFramebuffer(g.FRAMEBUFFER, fbo);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tex, 0);
    return (this.pictures[name] = { tex, fbo, w, h, stale: true });
  }
  /** Start a picture, on the screen or in `to`, and give the line program everything that stays the same in it. */
  begin(to, W, H, ratio, clean = true) {
    const { g, line: { p, at } } = this, tone = (this.is = this.tones());
    g.bindFramebuffer(g.FRAMEBUFFER, to?.fbo ?? null);
    g.viewport(0, 0, W, H);
    g.clearColor(0, 0, 0, 0);
    if (clean) g.clear(g.COLOR_BUFFER_BIT);
    g.enable(g.BLEND);
    g.useProgram(p);
    // Places are given in page pixels; the strips are built in screen pixels so they stay sharp.
    g.uniform2f(at.uSize, W, H);
    g.uniform4f(at.uX, ...this.x.map((v) => v * ratio));
    g.uniform1f(at.uT, this.t);
    g.uniform1f(at.uDpr, ratio);
    g.uniform1f(at.uHalf, (this.wide * ratio) / 2);
    g.uniform4f(at.uTone, tone.dim, tone.plain, tone.red, tone.under);
    g.uniform1f(at.uLit, tone.lit);
    for (const [k, v] of Object.entries(this.colours)) g.uniform3f(at[k], ...rgb(v));
  }
  strips(set, pass) {
    const { g } = this;
    g.uniform1i(this.line.at.uPass, pass);
    g.bindVertexArray(set.vao);
    g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, (STEPS + 1) * 4, set.n);
  }
  /** Every line, between full colour (0) and grey (1). */
  ground(deep) {
    this.g.uniform1f(this.line.at.uDeep, deep);
    this.strips(this.sets.all, 0);
  }
  /** The lines brought forward, and those that broke the rule. */
  over() {
    const { g, line: { at }, mix, sets: { lit, red, all } } = this, { aBand, aShow } = all.data;
    const now = this.weights(), sels = new Float32Array(16).fill(-1), on = (k) => aShow[k] || aShow[k + 1];
    mix.forEach((m, i) => sels.set(m.sel, i * 4));
    g.uniform4fv(at.uSel, sels);
    const share = (test) => g.uniform4f(at.uMix, ...[0, 1, 2, 3].map((i) => (mix[i] && test(mix[i]) ? now[i] : 0)));
    const picked = mix.filter(chosen).map((m) => m.sel);
    if (picked.length) {
      if (lit.stale) this.gather(lit, (k) => on(k) && picked.some((s) => (s[0] < 0 || s[0] === aBand[k]) && (s[1] < 0 || s[1] === aBand[k + 1]) && (s[2] < 0 || s[2] === aBand[k + 2]) && (s[3] < 0 || s[3] === aBand[k + 3])));
      share(chosen);
      if (lit.n) this.strips(lit, 1);
    }
    if (this.is.red < 0.002) return;
    if (red.stale) this.gather(red, (k) => aShow[k + 3] && on(k));
    share(() => true);
    if (red.n) this.strips(red, 2);
  }
  /** Lay finished pictures on the screen: `a`, `b`, or a blend of both. */
  show(a, b, blend) {
    const { g, sheet: { p, at }, canvas } = this;
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.viewport(0, 0, canvas.width, canvas.height);
    g.disable(g.BLEND);
    g.useProgram(p);
    [a, b].forEach((x, i) => (g.activeTexture(g.TEXTURE0 + i), g.bindTexture(g.TEXTURE_2D, x.tex)));
    g.uniform1i(at.uFirst, 0);
    g.uniform1i(at.uSecond, 1);
    g.uniform1f(at.uBlend, blend);
    g.bindVertexArray(this.none);
    g.drawArrays(g.TRIANGLES, 0, 3);
  }
  get ready() {
    return this.g && !this.g.isContextLost() && this.n && this.w && this.tone && this.x;
  }
  /** `coarse` draws at one screen pixel per page pixel while the lines move, for a machine that cannot keep up. */
  draw(coarse = false) {
    if (!this.ready) return;
    const ratio = Math.min(2, devicePixelRatio || 1), size = (r) => [Math.max(1, Math.round(this.w * r)), Math.max(1, Math.round(this.h * r))];
    const [W, H] = size(ratio), { canvas, pictures: { plain, dim } } = this;
    if (canvas.width !== W || canvas.height !== H) Object.assign(canvas, { width: W, height: H });
    const deep = 1 - this.weights().reduce((s, w, i) => s + (chosen(this.mix[i]) ? 0 : w), 0);
    const kept = (p) => p && !p.stale && p.w === W && p.h === H;
    if (this.t >= 1 && kept(plain) && kept(dim)) {
      this.show(plain, dim, deep);
      this.begin(null, W, H, ratio, false);
      return this.over();
    }
    const [w, h] = coarse ? size(1) : [W, H], to = coarse ? this.picture("low", w, h) : null;
    this.begin(to, w, h, coarse ? 1 : ratio);
    this.ground(deep);
    this.over();
    if (coarse) this.show(to, to, 0);
  }
  /** Make one of the two kept pictures while nothing moves. True while there may be another to make. */
  warm() {
    if (!this.ready || this.t < 1 || this.u < 1) return false;
    const { width: W, height: H } = this.canvas, name = ["plain", "dim"].find((k) => this.picture(k, W, H).stale);
    if (!name) return false;
    this.begin(this.pictures[name], W, H, W / this.w);
    this.ground(name === "dim" ? 1 : 0);
    this.pictures[name].stale = false;
    return true;
  }
}
