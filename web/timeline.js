// Decisions per month or year, stacked by result. Drag across it to choose a period, or move either end with the arrow keys.
import { $, $$, esc, num, pc } from "./lib.js";
import { P, cap1, day2, side } from "./store.js";
import { once } from "./motion.js";

/**
 * `set` takes one { n, won } per period.
 * change([a, b]) is called with the first period and the one after the last, or null for all of them.
 */
export function timeline(el, { small = false, change }) {
  const { list, unit } = P.periods;
  const n = list.length;
  let range = null, start = null, bars = [];
  const heldAt = (() => {
    const { held, order } = P.line;
    if (held >= order.length) return null;
    const k = list.findIndex((p) => held < p.to);
    return ((k + (held - list[k].from) / Math.max(1, list[k].to - list[k].from)) / n) * 100;
  })();
  const each = Math.ceil((n * (small ? 34 : 30)) / 900);
  el.className = `time ${small ? "small" : ""}`;
  el.innerHTML = `<div class="bars">${list.map((p) => `<div class="bar" title=""><span class="cnt"></span><i class="b2"></i><i class="b1"></i></div>`).join("")}
      ${heldAt === null ? "" : `<div class="heldpart" style="left:${heldAt}%"><span>Held back</span></div>`}<div class="pick"></div>
      ${["From", "To"].map((t, i) => `<div class="handle"><i role="slider" tabindex="0" data-end="${i}" aria-label="${t}" aria-valuemin="0" aria-valuemax="${n - 1}"></i></div>`).join("")}</div>
    <div class="years" aria-hidden="true">${list.map((p, i) => (unit === "month" ? (i === 0 || p.year !== list[i - 1].year ? `<span style="left:${(i / n) * 100}%">${p.year}</span>` : "") : i % each ? "" : `<span class="mid" style="left:${((i + 0.5) / n) * 100}%">${small ? `’${p.year.slice(2)}` : p.year}</span>`)).join("")}</div>`;
  const box = $(".bars", el), pick = $(".pick", el);
  const cols = $$(".bar", el).map((c) => ({ c, b1: $(".b1", c), b2: $(".b2", c), cnt: $(".cnt", c) }));
  const ends = $$(".handle", el), grips = $$(".handle > i", el);
  let seen = "";

  /** a and b may fall inside a period while an end is being dragged. Everything here is a transform. */
  function paint([a, b] = range || [0, n]) {
    pick.style.transform = `translateX(${(a / n) * 100}%) scaleX(${(b - a) / n})`;
    pick.classList.toggle("on", !!range);
    [a, b].forEach((at, i) => (ends[i].style.transform = `translateX(${(at / n) * 100}%)`));
    const [x, y] = range || [0, n];
    if (seen === `${x}-${y}`) return;
    seen = `${x}-${y}`;
    cols.forEach(({ c }, i) => c.classList.toggle("out", i < x || i >= y));
    grips.forEach((g, i) => {
      g.setAttribute("aria-valuenow", i ? y - 1 : x);
      g.setAttribute("aria-valuetext", list[i ? y - 1 : x]?.label || "");
    });
  }
  const same = (p, q) => String(p) === String(q);
  const put = (next, tell = true, held) => {
    next = next && (next[0] > 0 || next[1] < n) ? next : null;
    const moved = !same(next, range);
    range = next;
    paint(held);
    if (tell && moved) change(range);
  };
  // The edges of the box are read when a drag starts, not while it goes on.
  let edge = null, last = 0;
  const where = () => Math.max(0, Math.min(n, ((last - edge.left) / edge.width) * n));
  const drag = once(() => {
    if (!start?.moved) return;
    const x = where();
    // The edge follows the pointer exactly; a period counts once the pointer is over half of it.
    const [a, b] = x < start.fix ? [x, start.fix] : [start.fix, x];
    const p = [Math.min(n - 1, Math.round(a)), Math.max(1, Math.round(b))];
    if (p[1] <= p[0]) p[1] = p[0] + 1 <= n ? p[0] + 1 : ((p[0] -= 1), n);
    put(p, true, [a, b]);
  });
  box.onpointerdown = (e) => {
    if (e.button) return;
    edge = box.getBoundingClientRect();
    last = e.clientX;
    const g = e.target.closest(".handle > i");
    const [a, b] = range || [0, n];
    // Holding an end keeps the other one still.
    start = g ? { fix: +g.dataset.end ? a : b, grip: true, from: last } : { fix: where(), was: range, from: last };
    box.setPointerCapture(e.pointerId);
    g?.focus({ preventScroll: true });
    e.preventDefault();
  };
  box.onpointermove = (e) => {
    if (!start) return;
    last = e.clientX;
    if (!start.moved && Math.abs(last - start.from) < 4) return;
    if (!start.moved && !start.grip) start.fix = Math.round(start.fix);
    start.moved = true;
    box.classList.add("held");
    drag();
  };
  box.onpointerup = () => {
    if (!start) return;
    const { moved, grip, was } = start, k = Math.min(n - 1, Math.floor(where()));
    start = null;
    box.classList.remove("held");
    if (moved) (paint(), change(range));
    // A click chooses one period; clicking it again goes back to all of them.
    else if (!grip) put(same(was, [k, k + 1]) ? null : [k, k + 1]);
  };
  box.onpointercancel = () => ((start = null), box.classList.remove("held"), paint(), change(range));
  box.onkeydown = (e) => {
    const h = e.target.closest(".handle > i");
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -12, PageUp: 12, Home: -n, End: n }[e.key];
    if (!h || !step) return;
    e.preventDefault();
    let [a, b] = range || [0, n];
    if (+h.dataset.end) b = Math.max(a + 1, Math.min(n, b + step));
    else a = Math.max(0, Math.min(b - 1, a + step));
    put([a, b]);
  };
  const api = {
    /** One { n, won } per period. */
    set(next) {
      bars = next;
      const top = Math.max(1, ...bars.map((x) => x.n));
      cols.forEach(({ c, b1, b2, cnt }, i) => {
        const { n: m, won } = bars[i];
        b1.style.transform = `scaleY(${won / top})`;
        b2.style.transform = `translateY(${(-won / top) * 100}%) scaleY(${(m - won) / top})`;
        cnt.style.transform = `translateY(${(-m / top) * 100}%)`;
        cnt.dataset.n = !small && n <= 30 ? num(m) : "";
        c.title = `${list[i].label}: ${num(m)}, ${m ? pc(won / m) : "none"} ${side(1)}`;
      });
    },
    busy: () => !!start?.moved,
    range: () => range,
    put,
    /** The chosen period as places in date order, or null. */
    span: () => (range ? [list[range[0]].from, list[range[1] - 1].to] : null),
    words: () => (range ? spanWords([list[range[0]].from, list[range[1] - 1].to]) : ""),
  };
  paint();
  return api;
}
/** Counts per period for the decisions marked 1. */
export function perPeriod(mask, wins) {
  const { order } = P.line;
  return P.periods.list.map((p) => {
    let n = 0, won = 0;
    for (let k = p.from; k < p.to; k++) if (mask[order[k]]) n++, (won += wins[order[k]]);
    return { n, won };
  });
}
/** A run of places as dates: "2021", "2021 to 2023", "Part of 2021". */
export function spanWords([from, to]) {
  const { list } = P.periods, { order } = P.line;
  const a = list.findIndex((p) => p.to > from), b = list.findLastIndex((p) => p.from < to && p.to > p.from);
  if (a >= 0 && list[a].from === from && list[b].to === to) return a === b ? list[a].label : `${list[a].label} to ${list[b].label}`;
  const [x, y] = [from, to - 1].map((k) => day2(P.book.cases[order[k]][1]));
  return x === y ? `Part of ${x}` : `${x} to ${y}`;
}
/** The two results and their marks, for the key beside a chart. */
export const resultKey = () => `<span class="k one">${esc(cap1(side(1)))}</span><span class="k two">${esc(cap1(side(0)))}</span>`;
