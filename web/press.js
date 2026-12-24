// Words built from decisions: each piece of a letter is one case. Pieces marked `broke` turn red and fall.
import { Ink } from "./ink.js";
import { $, esc } from "./lib.js";
import { P, Side, brief } from "./store.js";
import { openCase } from "./case.js";

const FONT = (size) => `800 ${size}px Archivo`;
let ink = null;
export const forget = () => (ink = null);
export const frame = (tag = "h1") =>
  `<div class="press"><canvas aria-hidden="true"></canvas><${tag} class="vh word"></${tag}><div class="tag" hidden></div></div>`;

export function press(el, text, items, { ratio = 0.8, spoken = text } = {}) {
  const canvas = $("canvas", el);
  const tag = $(".tag", el);
  $(".word", el).textContent = spoken;
  if (ink && ink.c !== canvas) ink = null;
  try {
    ink ??= new Ink(canvas, { ink: "#0c0c0c", broke: "#d3180c", hot: "#0c0c0c" });
  } catch {
    canvas.hidden = true;
    $(".word", el).className = "plainly word";
    return { redo() {} };
  }
  const me = ink;
  const draw = () => {
    const r = el.getBoundingClientRect();
    const pad = 12;
    me.write(text, items, { box: [pad, 10, r.width - pad * 2, r.height * ratio], floor: r.height - 2, font: FONT });
  };
  draw();
  const point = (e) => {
    const r = canvas.getBoundingClientRect();
    const i = me.settled() ? me.at(e.clientX - r.left, e.clientY - r.top) : -1;
    me.light(i);
    tag.hidden = i < 0;
    if (i < 0) return -1;
    const c = P.book.cases[items[i].key];
    tag.innerHTML = `${esc(brief(c))}<br><b class="${items[i].broke ? "red" : ""}">${esc(Side(c[2]))}</b>`;
    const [x, y] = me.where(i);
    tag.style.left = `${Math.max(4, Math.min(r.width - tag.offsetWidth - 4, x + 14))}px`;
    tag.style.top = `${Math.max(4, y - tag.offsetHeight - 12)}px`;
    return i;
  };
  canvas.onpointermove = (e) => e.pointerType === "mouse" && point(e);
  canvas.onpointerleave = () => {
    me.light(-1);
    tag.hidden = true;
  };
  canvas.onclick = (e) => {
    const i = point(e);
    if (i >= 0) openCase(items[i].key, items.map((x) => x.key));
  };
  return { redo: draw, ink: me };
}
