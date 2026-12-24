// What a tested change would do to past decisions. Numbers in, numbers out.
// How the change met each decision: 0 it does not apply, 1 same result, 2 different result, 3 not enough recorded, 4 not read.
export const SAME = 1, DIFFERENT = 2, UNKNOWN = 3, NOT_READ = 4;

/** `place[i]` is a decision's place in date order; lists come back newest first. */
export function effect({ states, result }, cases, place) {
  const newest = (...k) => states.map((s, i) => i).filter((i) => k.includes(states[i])).sort((a, b) => place[b] - place[a]);
  const covered = newest(SAME, DIFFERENT), differ = newest(DIFFERENT), compared = newest(0, SAME, DIFFERENT, UNKNOWN);
  const want = result === "yes" ? 1 : 0, now = compared.reduce((n, i) => n + cases[i][2], 0);
  const then = now + (want ? differ.length : -differ.length), n = compared.length;
  return { covered, differ, compared, want, unknown: newest(UNKNOWN).length, n, now, then, all: n === states.length, seg: n ? [Math.min(now, then) / n, Math.max(now, then) / n] : [0, 0] };
}
/** Covered decisions by the value `of(i)` gives: [value, would change, covered], those with most changes first, or in order of value. */
export function groups(covered, states, of, inOrder = false) {
  const sum = new Map();
  for (const i of covered) {
    const k = of(i), s = sum.get(k) || sum.set(k, [0, 0]).get(k);
    s[0] += states[i] === DIFFERENT;
    s[1]++;
  }
  return [...sum].map(([k, [d, n]]) => [k, d, n]).sort(inOrder ? (a, b) => (a[0] < b[0] ? -1 : 1) : (a, b) => b[1] - a[1] || b[2] - a[2]);
}
