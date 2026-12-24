// The decisions most like a set of facts: shared columns count more when few decisions share them, shared rules count too.
import { P } from "./store.js";

export function like(F, hit, n = 100, not = -1) {
  const B = P.book;
  const cols = Object.entries(F).map(([k, v]) => {
    const c = B.names.indexOf(k), x = B.vocab[k].indexOf(v);
    return [c, x, 1 + Math.log(B.cases.length / (1 + B.cases.reduce((s, y) => s + (y[4][c] === x), 0)))];
  });
  const S = new Float32Array(B.cases.length);
  B.cases.forEach((c, i) => {
    for (const [a, v, w] of cols) if (c[4][a] === v) S[i] += w;
    S[i] += +c[1].slice(0, 4) / 1e5; // newer first when equal
  });
  hit.forEach((r) => r.cases.forEach((i) => (S[i] += 2.5)));
  if (not >= 0) S[not] = -1;
  return [...S.keys()].sort((a, b) => S[b] - S[a]).slice(0, n);
}
