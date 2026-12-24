import { esc, main } from "../lib.js";
import { pane, split } from "../panes.js";
import { P, at, side, state, cap1 } from "../store.js";

const words = (s) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
/** Mark the words of `a` that never appear in `b`. */
function marked(a, b) {
  const seen = new Set(words(b));
  return a
    .split(/(\s+)/)
    .map((t) => (words(t).some((w) => !seen.has(w)) ? `<mark>${esc(t)}</mark>` : esc(t)))
    .join("")
    .replace(/<\/mark>(\s+)<mark>/g, "$1");
}
const trim = (t) => t.replace(/Credentials\/Qualifications\s*:[\s\S]*$/, "").trim();

export function pairs(_, part) {
  const all = P.book.twins;
  const n = +part || 1;
  const t = all[n - 1];
  if (!all.length) {
    main.innerHTML = pane("Pairs", `<div class="in"><p>None found. This needs a column that describes each case in words.</p></div>`, { h: 1 });
    return;
  }
  if (!t) return "missing";
  const a = trim(t.won.text), b = trim(t.lost.text);
  const half = (won, c, html) => pane(esc(c.id), `<div class="text pad">${html}</div>`, { meta: esc(c.when), tools: state(won ? "full" : "none", esc(cap1(side(won)))) });
  const step = (to, label) => (all[to - 1] ? `<a class="button small" href="${at("pairs", to)}">${label}</a>` : `<button class="small" disabled>${label}</button>`);
  main.innerHTML = `<div class="stack">${pane("Similar cases, different results", "", { h: 1, cls: "line", meta: `${t.group.map(esc).join(", ")}. Words found in only one are marked.`, tools: `<span>${n} of ${all.length}</span>${step(n - 1, "Previous")}${step(n + 1, "Next")}` })}<div class="pair">${split("pairs", "cols", 50, half(1, t.won, marked(a, b)), half(0, t.lost, marked(b, a)))}</div></div>`;
}
