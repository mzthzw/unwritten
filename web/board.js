// The drawing part of the map: the lines, and the labels and bars beside them, all moved by one clock.
// Labels are placed with transforms only, so moving them never makes the browser lay the page out again.
import { Lines } from "./gl.js";
import { Plain } from "./plain.js";
import { MAP, after, rest, run } from "./motion.js";
import { tone } from "./flow.js";

const COLOURS = { uOne: "#0b6b50", uTwo: "#b06a00", uBad: "#b3261e", uDim: "#98a3a4" };
const WIDTH = 0.8;
const surface = () => {
  const c = document.createElement("canvas");
  c.setAttribute("aria-hidden", "true");
  return c;
};
export class Board {
  constructor() {
    this.canvas = surface();
    try {
      this.lines = new Lines(this.canvas, COLOURS);
    } catch {
      this.canvas = surface();
      this.lines = new Plain(this.canvas, COLOURS);
    }
    this.now = [new Map(), new Map(), new Map()];
    // Once nothing has moved for a moment, the two kept pictures are made, one in each frame.
    const make = () => this.canvas.isConnected && this.lines.warm() && requestAnimationFrame(make);
    this.warm = rest(90, make);
  }
  /** A project's decisions. The same project keeps its lines, so a new grouping moves them. */
  open(book, won, broke) {
    if (this.book === book) return;
    this.book = book;
    this.plan = null;
    this.lines.load(won, broke);
    this.now = [new Map(), new Map(), new Map()];
  }
  /** The labels on the page: for each column a list of { key, el, bars }. Known keys start where they last stood. */
  labels(cols) {
    this.cols = cols;
    this.now = cols.map((col, c) => new Map(col.map((x) => [x.key, this.now[c].get(x.key)]).filter(([, v]) => v)));
    this.drawn = new WeakMap();
  }
  size(W, H, x) {
    this.lines.size(W, H, x);
  }
  /** Which bands the lines run through. Rules are known by their number, whatever order they stand in. */
  bands(plan) {
    if (this.plan === plan) return;
    this.plan = plan;
    this.lines.bands(plan.of, plan.cols[1].map((b) => b.rule + 1));
  }
  /** Bring a selection forward: only a few numbers change, so it can follow the pointer. */
  light(sel, lit, { red, ms = 180 } = {}) {
    if (!this.k) return;
    const t = tone(this.k, WIDTH);
    const bands = sel.map((s, c) => (s === null ? -1 : c === 1 ? this.plan.cols[1][s].rule + 1 : s));
    this.lines.light(bands, { dim: t * 0.34, plain: t, lit: Math.min(0.95, t * 1.3), red: red ? Math.min(0.95, t * 2.4) : 0, under: 0.17 }, lit);
    this.glow = run(ms, (e) => ((this.lines.u = e), after(this.paint)), this.glow);
  }
  /** Move everything to a new layout. A move under way is taken over from where it stands. */
  aim(at, on, { ms = MAP } = {}) {
    this.k = at.k;
    this.lines.aim(at, on, WIDTH);
    const from = this.cols.map((col, c) => col.map((x, k) => {
      const s = at.slots[c][k], to = { y: s.y + s.h / 2, h: s.h, size: Math.max(1, s.size), cut: s.n ? s.won / s.n : 0 };
      const was = this.now[c].get(x.key);
      if (!was) this.now[c].set(x.key, { ...to });
      return { el: x, to, was: was ? { ...was } : to };
    }));
    let last = 0, slow = 0, n = 0;
    this.moving = true;
    this.task = run(ms, (e, done, time) => {
      // On a machine that cannot keep up, the lines are drawn at a lower resolution until they stop.
      if (last && ++n > 1) slow = slow * 0.7 + (time - last) * 0.3;
      last = time;
      if (slow > 19) this.coarse = true;
      this.moving = !done;
      this.lines.t = e;
      after(this.paint);
      from.forEach((col, c) => col.forEach(({ el, to, was }) => this.put(el, c, to, was, e)));
    }, this.task);
  }
  /** One drawing a frame, however many things changed in it. */
  paint = () => {
    if (!this.canvas.isConnected) return;
    this.lines.draw(!!this.coarse && this.moving);
    if (!this.moving) this.warm();
  };
  put(x, c, to, was, e) {
    const s = this.now[c].get(x.key);
    for (const k in to) s[k] = was[k] + (to[k] - was[k]) * e;
    const next = `${s.y.toFixed(2)} ${s.h.toFixed(1)} ${s.size.toFixed(2)} ${s.cut.toFixed(3)}`;
    if (this.drawn.get(x) === next) return;
    this.drawn.set(x, next);
    x.el.style.transform = `translateY(${s.y.toFixed(2)}px)`;
    x.hit.style.transform = `scaleY(${(s.h / 100).toFixed(4)})`;
    for (const b of x.edges) b.style.transform = `scaleY(${(s.size / 100).toFixed(4)})`;
    for (const b of x.cuts) b.style.transform = `scaleY(${s.cut.toFixed(4)})`;
  }
}
