// All movement runs from here: one set of timings, one clock, and page changes that keep the old view until the new one is ready.
// Only transform and opacity change over time. The same timings are in css/base.css.
import { $, calm, main } from "./lib.js";

export const QUICK = 120, PANEL = 200, MOVE = 360, MAP = 620;
export const OUT = "cubic-bezier(.2,.7,.2,1)";
const IN_OUT = "cubic-bezier(.45,0,.2,1)";
/** Fast at first, then settling. Started again on every frame it still moves evenly, so a new aim never causes a stop. */
export const out = (x) => 1 - (1 - x) ** 3;

const tasks = new Set(), last = new Set();
let raf = 0;
/** Something to do once, at the end of the frame being made. */
export const after = (work) => (last.add(work), (raf ||= requestAnimationFrame(tick)));
function tick(now) {
  raf = 0;
  for (const t of tasks) {
    // The first frame already moves, so nothing waits a frame behind the pointer.
    t.start ??= now - 16;
    const x = Math.min(1, (now - t.start) / t.ms);
    if (x >= 1) tasks.delete(t);
    t.step(out(x), x >= 1, now);
  }
  for (const work of last) last.delete(work), work();
  if (tasks.size) raf ||= requestAnimationFrame(tick);
}
/** Call step(progress, done, time) once a frame for `ms`. `old` is a task this one takes over from. */
export function run(ms, step, old) {
  if (old) tasks.delete(old);
  // With no time to take, it is done at once, so nothing is seen in the wrong place for a frame.
  if (!ms || calm()) return step(1, true, performance.now()), null;
  const t = { ms, step };
  tasks.add(t);
  raf ||= requestAnimationFrame(tick);
  return t;
}
export const halt = (t) => tasks.delete(t);
/** Many calls in one frame become one, made just before the frame is drawn. */
export function once(work) {
  let on = 0;
  return () => (on ||= requestAnimationFrame(() => ((on = 0), work())));
}
/** Let the browser draw and answer the user between two pieces of work. */
export const breathe = () => (globalThis.scheduler?.yield ? scheduler.yield() : new Promise((ok) => setTimeout(ok)));

/** The next frame, or a moment later while the page is not on screen. */
export const frame = () => new Promise((ok) => (document.hidden ? setTimeout(ok) : requestAnimationFrame(() => ok())));

/** Move a figure to its new value. `write` turns the number into text. */
export function roll(el, to, write) {
  const r = (el.roll ??= { now: null, text: null });
  const put = (s) => s !== r.text && (el.textContent = r.text = s);
  if (to === null || Number.isNaN(to) || r.now === null || calm()) {
    if (r.task) halt(r.task);
    r.now = r.to = to === null || Number.isNaN(to) ? null : to;
    return void put(r.now === null ? "" : write(to));
  }
  if (r.to === to) return;
  const from = r.now;
  r.to = to;
  r.task = run(MOVE, (e, done) => ((r.now = done ? to : from + (to - from) * e), put(write(r.now))), r.task);
}
/** Work that need not run more than once every `ms`. It runs when calls stop for that long, or after three times as long. */
export function rest(ms, work) {
  let timer = 0, first = 0;
  const go = () => ((timer = first = 0), work());
  return Object.assign(() => {
    const now = performance.now();
    first ||= now;
    clearTimeout(timer);
    timer = setTimeout(go, Math.max(0, Math.min(ms, first + ms * 3 - now)));
  }, { stop: () => (clearTimeout(timer), (timer = first = 0)) });
}
/** Change a word, with a short fade when it is a different one. */
export function word(el, s) {
  if (el.textContent === s) return;
  const had = el.textContent !== "";
  el.textContent = s;
  if (had && !calm()) el.animate({ opacity: [0.2, 1] }, { duration: QUICK, easing: OUT });
}
export function enter(el, { y = -4, ms = QUICK } = {}) {
  el.hidden = false;
  el.getAnimations().forEach((a) => a.cancel());
  el.animate(calm() ? { opacity: [0, 1] } : { opacity: [0, 1], transform: [`translateY(${y}px)`, "none"] }, { duration: ms, easing: OUT });
}
export function leave(el, { y = -4, ms = QUICK } = {}) {
  if (el.hidden) return;
  const a = el.animate(calm() ? { opacity: [1, 0] } : { opacity: [1, 0], transform: ["none", `translateY(${y}px)`] }, { duration: ms, easing: IN_OUT, fill: "forwards" });
  a.onfinish = () => ((el.hidden = true), a.cancel());
}
/** Rows that changed places slide from where they were. `moves` is a list of [element, pixels]; null means it is new. */
export function shift(moves) {
  if (calm()) return;
  for (const [el, by] of moves) {
    if (by === null) el.animate({ opacity: [0, 1] }, { duration: PANEL, easing: OUT });
    else if (by) el.animate({ transform: [`translateY(${by}px)`, "none"] }, { duration: MOVE, easing: IN_OUT });
  }
}

/**
 * Replace the page. The old one stays until the new one is laid out; then the new one's own parts fade in and a rule's
 * name moves from where it stood to its new place. The browser never has to take a picture of the page.
 */
export function paint(draw) {
  const first = !!$(".wait", main), name = $(".rule-title", main), was = !calm() && name?.getBoundingClientRect();
  draw();
  if (first) return;
  for (const el of main.children) el.animate({ opacity: [0.2, 1] }, { duration: PANEL, easing: OUT });
  const now = was && $(".head .rule-title", main);
  if (!now || now === name || now.textContent !== name.textContent) return;
  const to = now.getBoundingClientRect(), x = was.left - to.left, y = was.top - to.top;
  if (x || y) now.animate({ transform: [`translate(${x}px, ${y}px)`, "none"] }, { duration: MOVE, easing: IN_OUT });
}
