// Tables of decisions: the explorer, one rule's decisions, the decisions a change would alter.
import { esc, num } from "./lib.js";
import { P, broke, cap1, columns, result, shown, side } from "./store.js";
import { marks } from "./icons.js";
import { grid } from "./grid.js";
import { openCase } from "./reader.js";

const shortDate = () => P.book.cases[0][1].length <= 4;
/** `rule` adds whether each decision followed that rule. `extra` columns come after the result. */
export function caseGrid(el, ids, { rule = null, extra = [], most = 5, rules = false, every = false, open, ...rest } = {}) {
  const B = P.book;
  const wide = Math.max(116, 34 + 7 * Math.max(cap1(side(1)).length, cap1(side(0)).length));
  const cols = [
    { name: "Reference", stay: true, width: 104, phone: "a", get: (i) => B.cases[i][0], show: (i) => `<button class="link" data-open>${esc(B.cases[i][0])}</button>` },
    { name: "Date", width: shortDate() ? 58 : 92, phone: "d", cls: "keep", get: (i) => P.line.place[i], show: (i) => B.cases[i][1] },
    { name: "Result", width: wide, phone: "b", get: (i) => side(B.cases[i][2]), show: (i) => result(B.cases[i][2]) },
    ...(rule ? [{ name: "Rule", width: 92, less: 2, get: (i) => (broke(rule, i) ? 1 : 0), show: (i) => (broke(rule, i) ? `<span class="st bad">${marks.bad}<span>Broke it</span></span>` : `<span class="st ok">${marks.ok}<span>Followed</span></span>`) }] : []),
    ...(rules
      ? [
          { name: "Rules", title: "Rules that apply", num: true, width: 60, less: 2, get: (i) => P.cover[i].rules.length, show: (i) => P.cover[i].rules.length || `<span class="hint">0</span>` },
          { name: "Broken", title: "Rules broken", num: true, width: 66, less: 2, get: (i) => P.cover[i].broke.length, show: (i) => (P.cover[i].broke.length ? `<b class="red">${num(P.cover[i].broke.length)}</b>` : `<span class="hint">0</span>`) },
        ]
      : []),
    ...extra,
    ...columns().slice(0, most).map((n, k) => ({ name: n, less: k < 1 ? undefined : k < 2 ? 4 : k < 3 ? 3 : k < 4 ? 2 : 1, phone: k === 0 ? "c" : undefined, get: (i) => shown(B.cases[i], n), show: (i) => `<span title="${esc(shown(B.cases[i], n))}">${esc(shown(B.cases[i], n))}</span>` })),
  ];
  // With every column on offer the reader of the table chooses, so none is left out for want of room.
  if (every) cols.forEach((c) => delete c.less);
  let g = null;
  g = grid(el, {
    rows: ids,
    label: cap1(B.units),
    empty: `No ${B.unit} matches.`,
    on: (i) => i === P.now,
    cols,
    open: (i, byKey) => {
      P.now = i;
      g.redo();
      (open || openCase)(i, g.all(), byKey);
    },
    ...rest,
  });
  // The reader can move on by itself, with its Previous and Next.
  const moved = () => {
    // Its rows are places in this project's book, so it stops when another project is opened.
    if (!el.isConnected || P.book !== B) return removeEventListener("reading", moved);
    if (P.now !== null) g.find(P.now);
    g.redo();
  };
  addEventListener("reading", moved);
  return g;
}
