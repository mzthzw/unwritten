// What past decisions say about one case: the likely result, how sure, and what each rule adds. No drawing here.
import { applies, score } from "./score.js";
import { like } from "./similar.js";

const flat = (z) => 1 / (1 + Math.exp(-z));
/** `F` holds the columns given, `yes` and `no` the facts. `B` is the open project's book. */
export function judge(B, F, yes, no) {
  const given = score(B.scorer, F, yes, no);
  if (!given.has.size) return null;
  const hit = B.rules.map((r, i) => i).filter((i) => applies(B.rules[i], given.has));
  const near = like(F, hit.map((i) => B.rules[i]));
  // Every column that was not given is filled in, in turn, from the most similar decisions.
  const open = B.names.filter((n) => B.choices[n].length && !(n in F));
  const all = open.length ? near.map((i) => score(B.scorer, { ...Object.fromEntries(open.map((n) => [n, B.vocab[n][B.cases[i][4][B.names.indexOf(n)]]])), ...F }, yes, no)) : [given];
  const mean = (of) => all.reduce((s, x) => s + of(x), 0) / all.length;
  // What a rule adds is how far the chance falls or rises when it is taken out.
  const push = (i) => mean((x) => (applies(B.scorer.rules[i], x.has) ? x.p - flat(Math.log(x.p / (1 - x.p)) - B.scorer.w[i + 1]) : 0));
  const p = mean((x) => x.p);
  return {
    p, win: p >= 0.5, sure: Math.max(p, 1 - p), from: mean((x) => x.from), near, open,
    alike: near.reduce((n, i) => n + B.cases[i][2], 0),
    hit: hit.map((i) => ({ i, push: push(i) })),
    waits: B.rules.map((r, i) => ({ i, needs: hit.includes(i) ? [] : waiting(B, r, F, given.has) })).filter((x) => x.needs.length),
  };
}
/** The columns a rule still needs, when everything given so far fits it. */
function waiting(B, rule, F, has) {
  const conds = rule.all || rule.conds, left = conds.filter((c) => !has.has(c));
  const names = left.map((c) => B.names.find((n) => c.startsWith(`${n}=`)));
  return left.length < conds.length && names.every((n) => n && !(n in F)) ? names : [];
}
/** How often the held-back test was right when it was about this sure: the ten-point band it falls in. */
export function record(B, held, sure) {
  if (held < 0 || !B.probs?.length) return null;
  const low = Math.min(9, Math.floor(sure * 10 + 1e-9)) / 10;
  let n = 0, right = 0;
  B.probs.forEach((p, k) => {
    const s = Math.max(p, 1 - p);
    if (s < low - 1e-9 || (low < 0.9 && s >= low + 0.1 - 1e-9)) return;
    n++;
    right += p > 0.5 === !!B.cases[held + k][2];
  });
  return n ? { low, high: low + 0.1, n, right } : null;
}
/** The questions whose answer can change a result, because a rule asks them. The rest are kept apart. */
export function asked(B) {
  const used = new Set(B.scorer.rules.flatMap((r) => [...(r.all || r.conds), ...r.unless.flat()]).map((c) => c.replace(/:(yes|no)$/, "")));
  return [B.questions.filter((q) => used.has(q.id)), B.questions.filter((q) => !used.has(q.id))];
}
