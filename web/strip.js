// A timeline drawn from decisions. Every decision has the same width; marks above the line went one way, red marks below went the other.
import { $, num } from "./lib.js";
import { P } from "./store.js";

const STEP = 3;
const whole = () => [0, P.line.order.length];
/** marks: [{ at: place in date order, odd: drawn below the line in red }]. `range` is the part of the order to show. */
export function draw(canvas, marks, [from, to] = whole()) {
  const W = canvas.clientWidth, H = canvas.clientHeight;
  if (!W || !H) return;
  const dpr = devicePixelRatio || 1;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const g = canvas.getContext("2d");
  g.scale(dpr, dpr);
  const cols = Math.floor(W / STEP), total = to - from;
  const up = new Uint16Array(cols), down = new Uint16Array(cols);
  for (const m of marks) (m.odd ? down : up)[Math.min(cols - 1, Math.floor(((m.at - from) / total) * cols))]++;
  const top = Math.max(1, ...up), low = Math.max(1, ...down);
  const base = Math.round(H * 0.66);
  const unit = Math.min((base - 3) / top, (H - base - 2) / low);
  g.fillStyle = "#8d9497";
  g.fillRect(0, base, W, 1);
  for (let i = 0; i < cols; i++) {
    if (up[i]) {
      const h = Math.max(1.5, up[i] * unit);
      g.fillStyle = "#111";
      g.fillRect(i * STEP, base - h, STEP - 1, h);
    }
    if (down[i]) {
      const h = Math.max(2.5, down[i] * unit);
      g.fillStyle = "#d3180c";
      g.fillRect(i * STEP, base + 1, STEP - 1, h);
    }
  }
}
/** Year labels, each where its first decision falls. Labels that would touch are left out. */
export function axis(el, [from, to] = whole()) {
  const { years, order, held } = P.line;
  const x = (k) => ((k - from) / (to - from)) * 100;
  const W = el.clientWidth || 600;
  let last = -99;
  const labels = years
    .filter((v, i) => v.k < to && (years[i + 1]?.k ?? to) > from)
    .map(({ y, k }) => ({ y, x: Math.max(0, x(k)) }))
    .map(({ y, x }) => {
      const room = (x / 100) * W - last > 34;
      if (room) last = (x / 100) * W;
      return `<i style="left:${x}%"></i>${room ? `<span style="left:${x}%">${y}</span>` : ""}`;
    });
  el.innerHTML = labels.join("") + (held > from && held < to ? `<em class="${x(held) > 60 ? "before" : ""}" style="left:${x(held)}%" title="The newest ${num(order.length - held)} were held back until the rules were fixed">Held back</em>` : "");
}
/** One timeline on its own, with its years above it. */
export function alone(el, marks, range) {
  el.innerHTML = `<div class="axis"></div><canvas aria-hidden="true"></canvas>`;
  const go = () => (axis($(".axis", el), range), draw($("canvas", el), marks, range));
  go();
  return go;
}
