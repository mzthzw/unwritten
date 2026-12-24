// The decision map drawn without the graphics card.
/** The same picture drawn without the graphics card, for browsers that have it turned off. */
export class Plain {
  constructor(canvas, colours) {
    this.canvas = canvas;
    this.colours = colours;
  }
  load(won, broke) {
    Object.assign(this, { won, broke, n: won.length, t: 1, u: 1 });
  }
  bands() {}
  warm() {}
  light(sel, tone, lit) {
    Object.assign(this, { tone, lit: lit.slice(), busy: sel.some((v) => v >= 0), u: 0 });
  }
  aim(place, on, wide) {
    Object.assign(this, { place, on: on.slice(), wide, t: 0 });
  }
  size(w, h, x) {
    Object.assign(this, { w, h, x });
  }
  draw() {
    // Drawn once at the end of a move: this way of drawing is too slow for every frame.
    if (!this.place || !this.w || this.t < 1 || this.u < 1) return;
    const ratio = Math.min(2, devicePixelRatio || 1);
    Object.assign(this.canvas, { width: this.w * ratio, height: this.h * ratio });
    const g = this.canvas.getContext("2d"), { Y, J } = this.place, [a, b, c, d] = this.x, { uOne, uTwo, uBad, uDim } = this.colours;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.lineWidth = this.wide;
    const pass = (test, hue, tone) => {
      if (tone < 0.002) return;
      g.globalAlpha = tone;
      for (let i = 0; i < this.n; i++) {
        if (!this.on[i] || !test(i)) continue;
        g.strokeStyle = hue(i);
        const m1 = a + (b - a) * (0.5 + J[i * 2]), m2 = c + (d - c) * (0.5 + J[i * 2 + 1]);
        g.beginPath();
        g.moveTo(a, Y[i * 3]);
        g.bezierCurveTo(m1, Y[i * 3], m1, Y[i * 3 + 1], b, Y[i * 3 + 1]);
        g.moveTo(c, Y[i * 3 + 1]);
        g.bezierCurveTo(m2, Y[i * 3 + 1], m2, Y[i * 3 + 2], d, Y[i * 3 + 2]);
        g.stroke();
      }
    };
    const { tone: t, lit, busy } = this, own = (i) => (this.won[i] ? uOne : uTwo);
    pass((i) => !busy || !lit[i], busy ? () => uDim : own, busy ? t.dim : t.plain);
    if (busy) pass((i) => lit[i], own, t.lit);
    pass((i) => lit[i] && this.broke[i], () => uBad, t.red);
  }
}
