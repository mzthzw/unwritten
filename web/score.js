// The same sums the exam was scored with, so a case tried on the page gets the answer the book would really give.
const cut = v => Math.min(.98, Math.max(.02, v));
export function conditions(fields, yes = [], no = []) {
  const blank = new Set(["", "Other", "Not Applicable", "Unknown", "N/A", "None"]), s = new Set();
  for (const [k, v] of Object.entries(fields)) if (v && !blank.has(v)) s.add(`${k}=${v}`);
  yes.forEach(q => s.add(`${q}:yes`)); no.forEach(q => s.add(`${q}:no`)); return s;
}
export function expected(sc, fields) {
  let p = sc.base;
  sc.groups.forEach((g, i) => { const [s, n] = sc.table[[i, ...g.map(f => fields[f] ?? "")].join("|")] || [0, 0]; p = (s + sc.k * p) / (n + sc.k); });
  return cut(p + sc.shift);
}
export const applies = (r, has) => (r.all || r.conds).every(c => has.has(c)) && !r.unless.some(u => u.every(c => has.has(c)));
export function score(sc, fields, yes, no) {
  const has = conditions(fields, yes, no), e = expected(sc, fields); let z = sc.b + sc.w[0] * Math.log(e / (1 - e));
  sc.rules.forEach((r, i) => { if (applies(r, has)) z += sc.w[i + 1]; });
  return { p: 1 / (1 + Math.exp(-z)), from: e, has };
}
