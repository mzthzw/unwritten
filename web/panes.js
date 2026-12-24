// Panes share their edges. An edge can be dragged, or moved with the arrow keys, and stays where it is left.
import { $, kept, main } from "./lib.js";
import { enter, leave, once } from "./motion.js";

/** Two panes and the edge between them. One side has a size in pixels, the other takes the rest.
 *  `fixed` says which: "a" the first, "b" the second. `dir` is "cols" or "rows". */
export function split(key, dir, fixed, size, a, b, { min = 180, max = 900, label = "Resize" } = {}) {
  const s = Math.max(min, Math.min(max, kept.get(`pane:${key}`, size)));
  return `<div class="split ${dir} fix-${fixed}" style="--s:${s}px">${a}<div class="sash" role="separator" tabindex="0" aria-orientation="${dir === "cols" ? "vertical" : "horizontal"}" aria-label="${label}" aria-valuemin="${min}" aria-valuemax="${max}" aria-valuenow="${s}" data-key="${key}" data-size="${size}"></div>${b}</div>`;
}
/** One pane: an optional caption line and a body that scrolls on its own. */
export const pane = (title, body, { h = 2, meta = "", tools = "", id = "", cls = "", fixed = "", label = "" } = {}) =>
  `<section class="pane ${cls}" ${id ? `id="${id}"` : ""} ${label ? `aria-label="${label}"` : ""}>${title || tools ? `<header class="cap">${title ? `<h${h}>${title}</h${h}>` : ""}${meta ? `<span class="meta">${meta}</span>` : ""}<div class="tools">${tools}</div></header>` : ""}${fixed}<div class="fill">${body}</div></section>`;

function move(sash, size, done) {
  const box = sash.parentElement;
  const whole = box.classList.contains("cols") ? box.clientWidth : box.clientHeight;
  const s = Math.round(Math.max(+sash.getAttribute("aria-valuemin"), Math.min(+sash.getAttribute("aria-valuemax"), whole - 160, size)));
  box.style.setProperty("--s", `${s}px`);
  sash.setAttribute("aria-valuenow", s);
  if (done) kept.set(`pane:${sash.dataset.key}`, s);
  dispatchEvent(new Event("resize"));
}
main.addEventListener("pointerdown", (e) => {
  const sash = e.target.closest(".sash");
  if (!sash || e.button) return;
  e.preventDefault();
  sash.focus({ preventScroll: true });
  const box = sash.parentElement;
  const r = box.getBoundingClientRect();
  const cols = box.classList.contains("cols"), first = box.classList.contains("fix-a");
  let last = e;
  const size = (e) => (cols ? (first ? e.clientX - r.left : r.right - e.clientX) : first ? e.clientY - r.top : r.bottom - e.clientY);
  const drag = once(() => sash.onpointermove && move(sash, size(last)));
  sash.setPointerCapture(e.pointerId);
  sash.classList.add("held");
  sash.onpointermove = (e) => ((last = e), drag());
  sash.onpointerup = sash.onpointercancel = (e) => {
    sash.onpointermove = sash.onpointerup = sash.onpointercancel = null;
    sash.classList.remove("held");
    if (e.type === "pointerup") move(sash, size(e), true);
  };
});
main.addEventListener("dblclick", (e) => {
  const sash = e.target.closest(".sash");
  if (sash) move(sash, +sash.dataset.size, true);
});
main.addEventListener("keydown", (e) => {
  const sash = e.target.closest?.(".sash");
  if (!sash) return;
  const cols = sash.parentElement.classList.contains("cols");
  const way = (cols ? { ArrowLeft: -16, ArrowRight: 16 } : { ArrowUp: -16, ArrowDown: 16 })[e.key];
  if (!way) return;
  e.preventDefault();
  move(sash, +sash.getAttribute("aria-valuenow") + (sash.parentElement.classList.contains("fix-a") ? way : -way), true);
});

/** A small panel under a button: closes on Escape, on a click elsewhere, and gives the focus back. */
export function popover(button, panel, { onopen } = {}) {
  const shut = (back) => {
    if (button.getAttribute("aria-expanded") !== "true") return;
    leave(panel);
    button.setAttribute("aria-expanded", false);
    removeEventListener("pointerdown", away, true);
    if (back) button.focus();
  };
  const away = (e) => !panel.contains(e.target) && !button.contains(e.target) && shut();
  button.setAttribute("aria-expanded", false);
  button.onclick = () => {
    if (button.getAttribute("aria-expanded") === "true") return shut();
    onopen?.();
    enter(panel);
    button.setAttribute("aria-expanded", true);
    addEventListener("pointerdown", away, true);
    $("a, button, input", panel)?.focus();
  };
  panel.onkeydown = (e) => {
    if (e.key === "Escape") return e.stopPropagation(), shut(true);
    const items = [...panel.querySelectorAll('[role="menuitem"]')];
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!items.length || (!step && e.key !== "Home" && e.key !== "End")) return;
    e.preventDefault();
    const k = items.indexOf(document.activeElement);
    items[step ? (k + step + items.length) % items.length : e.key === "Home" ? 0 : items.length - 1].focus();
  };
  panel.onfocusout = (e) => e.relatedTarget && !panel.contains(e.relatedTarget) && e.relatedTarget !== button && shut();
  return shut;
}
