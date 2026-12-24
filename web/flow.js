// Where every line of the decision map goes. No drawing here: numbers in, numbers out.
// Three columns: a column of the file (largest groups and Other), the strongest rule that applies, the result.

export const OTHER = "Other";

/** Put every decision in one band of each column. */
export function bands(book, lead, name, most = 14) {
  const N = book.cases.length;
  const k = book.names.indexOf(name);
  const vocab = book.vocab[name];
  const count = new Int32Array(vocab.length);
  for (const c of book.cases) count[c[4][k]]++;
  const real = vocab.map((v, i) => i).filter((i) => count[i] && vocab[i] !== OTHER && vocab[i] !== "").sort((a, b) => count[b] - count[a]);
  // One value more than fits is shown as itself rather than as an Other of one.
  const rest = vocab.some((v, i) => count[i] && (v === OTHER || v === ""));
  const shown = real.length <= most + (rest ? 0 : 1) ? real : real.slice(0, most);
  const left = shown.map((i) => ({ label: vocab[i], values: [vocab[i]] }));
  const others = vocab.filter((v, i) => count[i] && !shown.includes(i));
  if (others.length) left.push({ label: others.length === 1 && others[0] === "" ? "Not recorded" : OTHER, values: others, other: true });
  const bandOf = new Int16Array(vocab.length).fill(left.length - 1);
  shown.forEach((v, i) => (bandOf[v] = i));
  const a = new Int16Array(N), c = new Int16Array(N);
  book.cases.forEach((x, i) => {
    a[i] = bandOf[x[4][k]];
    c[i] = x[2] ? 0 : 1;
  });

  // Rules that lead to the first result sit at the top, the others at the bottom, the decisions no rule covers between them.
  // Within each part, a rule sits near the groups its lines come from, so fewer lines cross.
  const R = book.rules.length;
  const sum = new Float64Array(R + 1), n = new Int32Array(R + 1);
  for (let i = 0; i < N; i++) {
    const r = lead[i] < 0 ? R : lead[i];
    sum[r] += a[i];
    n[r]++;
  }
  const where = (r) => (n[r] ? sum[r] / n[r] : 99);
  const part = (win) => book.rules.map((r, i) => i).filter((i) => book.rules[i].win === win).sort((x, y) => where(x) - where(y) || x - y);
  const line = [...part(true), -1, ...part(false)];
  const at = new Map(line.map((r, i) => [r, i]));
  const b = Int16Array.from(lead, (r) => at.get(r));
  return { name, cols: [left, line.map((rule) => ({ rule })), [{ won: 1 }, { won: 0 }]], of: [a, b, c] };
}

/** Pixels per decision, so that each column fits: a band is as tall as its lines but never less than `least`. */
export function fit(counts, H, gap, least) {
  const need = (k) => counts.reduce((s, n) => s + Math.max(n * k, least), 0) + gap * (counts.length - 1);
  if (need(0) >= H) return 0;
  let lo = 0, hi = H / Math.max(1, counts.reduce((s, n) => s + n, 0));
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (need(m) > H) hi = m;
    else lo = m;
  }
  return lo;
}
/** The least height that gives every band its label. */
export const room = (map, gap, least) => Math.max(...map.cols.map((c) => c.length * (least + gap))) + 60;

/**
 * The orders in which lines leave and reach each band, worked out once for a set of bands.
 * They never change with a filter, so placing the lines is one pass over them and needs no sorting.
 * `dates` lists every decision in date order.
 */
export function orders(map, dates) {
  const N = dates.length, [a, b, c] = map.of, A = map.cols[0].length, B = map.cols[1].length;
  const by = (size, key) => {
    const start = new Int32Array(size + 1), group = new Int16Array(N), list = new Int32Array(N);
    for (let i = 0; i < N; i++) start[(group[i] = key(a[i], b[i], c[i])) + 1]++;
    for (let g = 0; g < size; g++) start[g + 1] += start[g];
    for (const i of dates) list[start[group[i]]++] = i;
    return { list, group, size };
  };
  // The first result sits above the second, then come the bands at the other end, then the dates.
  const left = by(A * B * 2, (a, b, r) => (a * 2 + r) * B + b);
  const mid = by(A * B * 2, (a, b, r) => (b * 2 + r) * A + a);
  const right = by(A * B * 2, (a, b, r) => (r * B + b) * A + a);
  const fan = by(A * B * 2, (a, b, r) => (a * B + b) * 2 + r);
  return Object.assign(map, { put: [left, mid, right], fan: [fan, mid], Y: new Float32Array(N * 3), J: new Float32Array(N * 2) });
}
/**
 * Place every line. `on[i]` is 1 for the decisions shown; the others stay where they were.
 * Returns the bands of each column with their top, height and counts. For every decision shown, Y holds the
 * height at which its line passes each column, and J how early it turns between them.
 */
export function layout(map, won, on, H, { gap = 6, least = 18, wide = 90 } = {}, { Y, J } = map) {
  const N = on.length, { of, cols, put, fan } = map;
  const n = cols.map((c) => new Int32Array(c.length)), w = cols.map((c) => new Int32Array(c.length));
  let shown = 0;
  for (let c = 0; c < 3; c++) {
    const band = of[c], nc = n[c], wc = w[c];
    for (let i = 0; i < N; i++) if (on[i]) nc[band[i]]++, (wc[band[i]] += won[i]);
  }
  for (const x of n[2]) shown += x;
  const sizes = n.map((list, c) => Array.from(list, (x, i) => ({ n: x, won: w[c][i] })));
  const k = Math.min(...sizes.map((s, c) => fit(s.map((x) => x.n), H, c === 2 ? wide : gap, least)));
  const slots = sizes.map((s, c) => {
    const tall = s.map((x) => Math.max(x.n * k, least));
    const spare = H - tall.reduce((a, b) => a + b, 0);
    // Room to spare goes between the bands, up to a limit, and the column is centred.
    const space = Math.min(c === 2 ? wide * 1.6 : gap * 4, s.length > 1 ? spare / (s.length - 1) : 0);
    let y = (spare - space * (s.length - 1)) / 2;
    return s.map((x, i) => {
      const slot = { ...x, y, h: tall[i], top: y + (tall[i] - x.n * k) / 2, size: x.n * k };
      y += tall[i] + space;
      return slot;
    });
  });
  for (let c = 0; c < 3; c++) {
    // Each band's next free place, counted down the page.
    const next = Float64Array.from(slots[c], (s) => s.top + k / 2), band = of[c], { list } = put[c];
    for (let j = 0; j < N; j++) {
      const i = list[j];
      if (on[i]) (Y[i * 3 + c] = next[band[i]]), (next[band[i]] += k);
    }
  }
  // Lines that share both ends turn one after another, so each can be seen. The order keeps them from crossing.
  for (let s = 0; s < 2; s++) {
    const { list, group, size } = fan[s], step = new Float32Array(size), row = new Int32Array(size);
    for (let i = 0; i < N; i++) row[group[i]] += on[i];
    // How far apart two neighbours turn: a larger group spreads its turns more widely.
    for (let g = 0; g < size; g++) (step[g] = row[g] > 1 ? (0.3 * Math.min(1, Math.sqrt(row[g] / 24))) / (row[g] - 1) : 0), (row[g] = row[g] > 1 ? -(row[g] - 1) : 0);
    for (let j = 0; j < N; j++) {
      const i = list[j];
      if (!on[i]) continue;
      const g = group[i];
      const turn = (row[g] / 2) * step[g];
      J[i * 2 + s] = Y[i * 3 + s + 1] > Y[i * 3 + s] ? -turn : turn;
      row[g] += 2;
    }
  }
  return { k, slots, Y, J, shown, H };
}
/**
 * The figures for a selection of bands, in one pass. sel holds a band number or null for each column.
 * `lit` is set to 1 for the decisions that match all of it. Each column counts what the other two leave.
 */
export function figures(map, won, on, sel, lit) {
  const { of, cols } = map, [a, b, c] = of, [sa, sb, sc] = sel;
  const n = cols.map((x) => new Int32Array(x.length)), w = cols.map((x) => new Int32Array(x.length));
  let total = 0;
  for (let i = 0; i < on.length; i++) {
    lit[i] = 0;
    if (!on[i]) continue;
    const x = sa === null || a[i] === sa, y = sb === null || b[i] === sb, z = sc === null || c[i] === sc;
    if (y && z) n[0][a[i]]++, (w[0][a[i]] += won[i]);
    if (x && z) n[1][b[i]]++, (w[1][b[i]] += won[i]);
    if (x && y) n[2][c[i]]++, (w[2][c[i]] += won[i]);
    if (x && y && z) (lit[i] = 1), total++;
  }
  return { n, won: w, total };
}
/** What a selection holds: results, how often the strongest rule was followed, values of some columns, and the newest. */
export function digest(book, { lead, broke, dates, mask, cols = [], newest = 5 }) {
  const top = cols.map((k) => ({ n: new Int32Array(book.vocab[book.names[k]].length), won: new Int32Array(book.vocab[book.names[k]].length) }));
  let n = 0, won = 0, ruled = 0, against = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const c = book.cases[i];
    n++;
    won += c[2];
    if (lead[i] >= 0) ruled++, (against += broke[i]);
    for (let k = 0; k < cols.length; k++) top[k].n[c[4][cols[k]]]++, (top[k].won[c[4][cols[k]]] += c[2]);
  }
  const last = [];
  for (let k = dates.length - 1; k >= 0 && last.length < newest; k--) if (mask[dates[k]]) last.push(dates[k]);
  const lists = top.map((t, k) => {
    const words = book.vocab[book.names[cols[k]]];
    return [...t.n.keys()].filter((v) => t.n[v] && words[v] && words[v] !== OTHER).sort((x, y) => t.n[y] - t.n[x]).slice(0, 5).map((v) => ({ key: words[v], n: t.n[v], won: t.won[v] }));
  });
  return { n, won, ruled, kept: ruled - against, lists, newest: last };
}

/** How dark one line is drawn so that a full band always reads as the same tone. */
export function tone(k, width) {
  const over = width / Math.max(k, 1e-6);
  return over <= 1 ? 0.85 : Math.max(0.035, 1 - Math.pow(0.16, 1 / over));
}
