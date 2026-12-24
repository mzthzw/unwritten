// The held-back test, worked out from the stated chance and the result of every decision in it.
import { wilson } from "./stats.js";

/** Every held-back decision: its place in the book, the chance stated, how sure that is, and whether the call was right. */
export function calls(book, held) {
  const list = book.probs.map((p, k) => ({ i: held + k, p, sure: Math.max(p, 1 - p), won: !!book.cases[held + k][2], right: p > 0.5 === !!book.cases[held + k][2] }));
  // The stated chances are stored rounded, so a place in line is what tells who is above a level, not the chance itself.
  [...list].sort((a, b) => b.sure - a.sure).forEach((c, k) => (c.rank = k));
  return list;
}

/** The four ways of calling the same decisions, with the share right, its range and how often two are put in the right order. */
export function methods(e) {
  const row = (name, note, right, auc, range = wilson(Math.round(right * e.n), e.n)) => ({ name, note, right, auc, range });
  return [
    row("Most common result every time", "", e.same_answer_every_time, 0.5),
    row("Kind of case only", "", e.kind_of_case_only.right, e.kind_of_case_only.auc),
    { ...row("These rules", "", e.rules.right, e.rules.auc, e.range), own: true },
    row("Machine learning on every fact", "No readable rules", e.black_box.right, e.black_box.auc),
  ];
}

/** Stated chance against what happened, in tenths. */
export function tenths(list) {
  const out = Array.from({ length: 10 }, (_, k) => ({ k, n: 0, said: 0, yes: 0 }));
  for (const c of list) {
    const b = out[inTenth(c.p)];
    b.n++;
    b.said += c.p;
    b.yes += c.won;
  }
  return out.filter((b) => b.n).map((b) => ({ ...b, said: b.said / b.n, was: b.yes / b.n, range: wilson(b.yes, b.n) }));
}
export const inTenth = (p) => Math.min(9, Math.floor(p * 10));

/** The share called correctly in each group large enough to say, weakest first. */
export function byGroup(list, group, least = 20) {
  const m = new Map();
  for (const c of list) {
    const key = group(c.i);
    if (!m.has(key)) m.set(key, { key, n: 0, right: 0 });
    const g = m.get(key);
    g.n++;
    g.right += c.right;
  }
  const all = [...m.values()], rows = all.filter((g) => g.n >= least).sort((a, b) => a.right / a.n - b.right / b.n || b.n - a.n);
  return { rows, small: all.length - rows.length, left: list.length - rows.reduce((n, g) => n + g.n, 0) };
}
