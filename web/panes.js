// The window is made of panes that share their edges. Edges can be dragged, or moved with the arrow keys, and stay where they are left.
import { main } from "./lib.js";

const LOW = 14, HIGH = 86;
const kept = (key, size) => {
  try {
    const v = +localStorage.getItem(`unwritten:${key}`);
    return v >= LOW && v <= HIGH ? v : size;
  } catch {
    return size;
  }
};
/** Two panes and the edge between them. `dir` is "cols" or "rows"; `size` is the share of the first, in percent. */
export function split(key, dir, size, a, b) {
  const s = kept(key, size);
  return `<div class="split ${dir}" style="--s:${s}%">${a}<div class="sash" role="separator" tabindex="0" aria-orientation="${dir === "cols" ? "vertical" : "horizontal"}" aria-label="Resize" aria-valuemin="${LOW}" aria-valuemax="${HIGH}" aria-valuenow="${Math.round(s)}" data-key="${key}" data-size="${size}"></div>${b}</div>`;
}
/** One pane: a caption line and a body that scrolls on its own. The first pane of a screen carries its heading. */
export const pane = (title, body, { h = 2, meta = "", tools = "", id = "", cls = "", fixed = "" } = {}) =>
  `<section class="pane ${cls}" ${id ? `id="${id}"` : ""}><header><h${h}>${title}</h${h}>${meta ? `<span class="meta">${meta}</span>` : ""}<div class="tools">${tools}</div></header>${fixed}<div class="fill">${body}</div></section>`;

function move(sash, size, done) {
  const s = Math.max(LOW, Math.min(HIGH, size));
  sash.parentElement.style.setProperty("--s", `${s}%`);
  sash.setAttribute("aria-valuenow", Math.round(s));
  if (!done) return;
  try {
    localStorage.setItem(`unwritten:${sash.dataset.key}`, s.toFixed(1));
  } catch {
    // Sizes are only remembered where the browser allows it.
  }
  dispatchEvent(new Event("resize"));
}
main.addEventListener("pointerdown", (e) => {
  const sash = e.target.closest(".sash");
  if (!sash) return;
  e.preventDefault();
  const box = sash.parentElement.getBoundingClientRect();
  const cols = sash.parentElement.classList.contains("cols");
  const size = (e) => (cols ? (e.clientX - box.left) / box.width : (e.clientY - box.top) / box.height) * 100;
  sash.setPointerCapture(e.pointerId);
  sash.onpointermove = (e) => move(sash, size(e));
  sash.onpointerup = sash.onpointercancel = (e) => {
    sash.onpointermove = sash.onpointerup = sash.onpointercancel = null;
    move(sash, size(e), true);
  };
});
main.addEventListener("dblclick", (e) => {
  const sash = e.target.closest(".sash");
  if (sash) move(sash, +sash.dataset.size, true);
});
main.addEventListener("keydown", (e) => {
  const sash = e.target.closest?.(".sash");
  const step = { ArrowLeft: -2, ArrowUp: -2, ArrowRight: 2, ArrowDown: 2 }[e.key];
  if (!sash || !step) return;
  e.preventDefault();
  move(sash, +sash.getAttribute("aria-valuenow") + step, true);
});
