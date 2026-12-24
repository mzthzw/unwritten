// Sums with no drawing in them: ranges, periods, the strongest rule for each decision, and rates by group.

/** The 95% Wilson range for k out of n, as [low, high]. */
export function wilson(k, n, z = 1.96) {
  if (!n) return [0, 1];
  const p = k / n, zz = (z * z) / n;
  const mid = (p + zz / 2) / (1 + zz);
  const half = (z * Math.sqrt((p * (1 - p)) / n + zz / (4 * n))) / (1 + zz);
  return [Math.max(0, mid - half), Math.min(1, mid + half)];
}

export const yearOf = (c) => c[1].slice(0, 4);

/** Every decision's place in date order. `held` is the place of the first one that was held back. */
export function dateOrder(book) {
  // Some files only give the year. Within a year, the number in the reference keeps the order they came in.
  const tail = book.cases.map((c) => +(c[0].match(/(\d+)\D*$/)?.[1] ?? 0));
  const order = book.cases.map((_, i) => i).sort((a, b) => (book.cases[a][1] < book.cases[b][1] ? -1 : book.cases[a][1] > book.cases[b][1] ? 1 : tail[a] - tail[b]));
  const place = new Int32Array(order.length);
  const years = [];
  order.forEach((i, k) => {
    place[i] = k;
    const y = yearOf(book.cases[i]);
    if (years.at(-1)?.y !== y) years.push({ y, k });
  });
  const held = order.findIndex((i) => book.cases[i][3] === 2);
  return { order, place, years, held: held < 0 ? order.length : held };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** The timeline cut into years, or into months when the dates are full and the span is five years or less.
 *  Each period is { key, label, year, from, to } where from and to are places in date order. */
export function periods(book, line, most = 60) {
  const { order } = line;
  if (!order.length) return { unit: "year", list: [] };
  const date = (k) => book.cases[order[k]][1];
  const first = date(0), last = date(order.length - 1);
  const months = (+last.slice(0, 4) - +first.slice(0, 4)) * 12 + (+last.slice(5, 7) - +first.slice(5, 7)) + 1;
  const monthly = first.length > 7 && last.length > 7 && months <= most;
  const list = [];
  let y = +first.slice(0, 4), m = monthly ? +first.slice(5, 7) : 1, k = 0;
  const end = monthly ? last.slice(0, 7) : last.slice(0, 4);
  for (let guard = 0; guard < 2000; guard++) {
    const key = monthly ? `${y}-${String(m).padStart(2, "0")}` : String(y);
    const from = k;
    while (k < order.length && date(k).startsWith(key)) k++;
    list.push({ key, year: String(y), label: monthly ? `${MONTHS[m - 1]} ${y}` : key, from, to: k });
    if (key >= end) break;
    if (monthly && m < 12) m++;
    else (y++, (m = 1));
  }
  return { unit: monthly ? "month" : "year", list };
}
/** The periods that a run of places touches, as [first, last + 1], and whether it lines up with their edges. */
export function touch(list, [from, to]) {
  const a = list.findIndex((p) => p.to > from);
  let b = list.findLastIndex((p) => p.from < to && p.to > p.from);
  if (a < 0 || b < 0) return { a: 0, b: list.length, exact: false };
  return { a, b: b + 1, exact: list[a].from === from && list[b].to === to };
}

const share = (book, r) => r.cases.filter((i) => !!book.cases[i][2] === r.win).length / (r.cases.length || 1);
/** Each rule's weight in the score. Without a score, how far above half it was followed. */
export function weights(book) {
  const sc = book.scorer;
  if (!sc?.w || !sc.rules) return { by: "followed", w: book.rules.map((r) => share(book, r)) };
  const sign = (all, unless = []) => `${all.join("&")}|${unless.map((u) => u.join("&")).join("/")}`;
  const at = new Map(sc.rules.map((r, i) => [sign(r.all || r.conds, r.unless), sc.w[i + 1]]));
  return { by: "weight", w: book.rules.map((r) => at.get(sign(r.conds, r.unless)) ?? 0) };
}
/** For each decision, the matching rule with the largest weight, or -1 when none applies. */
export function strongest(book, cover) {
  const { by, w } = weights(book);
  const lead = new Int16Array(book.cases.length).fill(-1);
  cover.forEach((c, i) => {
    for (const n of c.rules) if (lead[i] < 0 || Math.abs(w[n]) > Math.abs(w[lead[i]])) lead[i] = n;
  });
  return { by, lead };
}

/** Counts by group. `group(i)` names the group; `odd(i)` says whether to count it. Largest first. */
export function tally(ids, group, odd = () => false) {
  const m = new Map();
  for (const i of ids) {
    const k = group(i);
    let s = m.get(k);
    if (!s) m.set(k, (s = { key: k, n: 0, odd: 0 }));
    s.n++;
    if (odd(i)) s.odd++;
  }
  return [...m.values()].sort((a, b) => b.n - a.n);
}

/** Said against happened: for each tenth of the stated chance, the mean stated and the share that came true. */
export function calibration(probs, won, bins = 10) {
  const out = Array.from({ length: bins }, () => ({ n: 0, said: 0, yes: 0 }));
  probs.forEach((p, i) => {
    const b = out[Math.min(bins - 1, Math.floor(p * bins))];
    b.n++;
    b.said += p;
    b.yes += won[i] ? 1 : 0;
  });
  return out.filter((b) => b.n).map((b) => ({ n: b.n, said: b.said / b.n, was: b.yes / b.n, yes: b.yes }));
}

/** How many decisions are left after each step of a rule: every condition in turn, then the ones a stronger rule takes. */
export function steps(rule, sets, all) {
  let left = all;
  const out = [];
  for (const c of rule.conds) out.push({ cond: c, n: (left = left.filter((i) => sets[i].has(c))).length });
  const after = left.filter((i) => !(rule.unless || []).some((u) => u.every((c) => sets[i].has(c))));
  return { steps: out, taken: left.length - after.length, n: after.length };
}

/** How often a rule was broken within each group of a column, for groups large enough to say. Most often first. */
export function breaks(book, rule, name, least = 10) {
  const k = book.names.indexOf(name);
  const all = tally(rule.cases, (i) => book.vocab[name][book.cases[i][4][k]] || "Not recorded", (i) => !!book.cases[i][2] !== rule.win);
  const rows = all.filter((g) => g.n >= least).sort((a, b) => b.odd / b.n - a.odd / a.n || b.n - a.n);
  return { rows, small: all.length - rows.length, left: all.filter((g) => g.n < least).reduce((n, g) => n + g.n, 0) };
}
/** How often a rule was followed in each period. Months are put together in quarters so each has enough to say. */
export function overTime(book, rule, { list, unit }, place) {
  const step = unit === "month" ? 3 : 1, out = [];
  for (let i = 0; i < list.length; i += step) {
    const part = list.slice(i, i + step), last = part.at(-1);
    out.push({ label: part.length > 1 ? `${part[0].label.slice(0, 3)} to ${last.label}` : part[0].label, short: unit === "month" ? part[0].label.replace(/ \d\d(\d\d)$/, " $1") : part[0].label, from: part[0].from, to: last.to, n: 0, k: 0 });
  }
  for (const i of rule.cases) {
    const p = out.find((x) => place[i] >= x.from && place[i] < x.to);
    p.n++;
    if (!!book.cases[i][2] === rule.win) p.k++;
  }
  return out;
}
/** The low end of an axis for shares: a half, or lower when something falls below it. */
export const lowEnd = (values) => Math.min(0.5, Math.floor(Math.min(1, ...values.filter((v) => v !== null && v !== undefined)) * 10) / 10);
