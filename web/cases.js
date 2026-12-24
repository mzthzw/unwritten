// A table of decisions: the register, the similar decisions of a case, and the decisions a change would alter.
import { $$, esc } from "./lib.js";
import { P, cap1, field, side, state } from "./store.js";
import { grid } from "./grid.js";
import { openCase } from "./case.js";

export const result = (won, odd) => state(odd ? "bad" : won ? "full" : "none", esc(cap1(side(won))));
/** `filter(name)` gives the control shown under a heading. `extra` columns follow the result. */
export function caseGrid(el, ids, { odd = () => false, extra = [], most = 5, empty, size = 25, tall = false, filter = () => "" } = {}) {
  const B = P.book;
  const names = B.names.filter((n) => B.choices[n].length).slice(0, most);
  const g = grid(el, {
    rows: ids,
    size,
    empty,
    tall,
    label: "Decisions",
    on: (i) => tall && i === P.now,
    cols: [
      { name: "Reference", width: 104, filter: filter("words"), get: (i) => B.cases[i][0], show: (i) => `<button class="link" data-case="${i}">${esc(B.cases[i][0])}</button>` },
      { name: "Date", width: P.book.cases[0][1].length > 4 ? 86 : 66, filter: filter("year"), get: (i) => P.line.place[i], show: (i) => B.cases[i][1], cls: "keep" },
      { name: "Result", width: Math.max(96, 34 + 7 * Math.max(cap1(side(1)).length, cap1(side(0)).length)), filter: filter("result"), get: (i) => side(B.cases[i][2]), show: (i) => result(B.cases[i][2], odd(i)) },
      ...extra,
      ...names.map((n, k) => ({ name: n, filter: filter(n), opt: k > 0, get: (i) => field(B.cases[i], n) })),
    ],
  });
  el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-case]");
    if (!b) return;
    openCase(+b.dataset.case, g.all());
    if (tall) $$("tbody tr", el).forEach((tr) => tr.classList.toggle("on", tr.contains(b)));
  });
  return g;
}
