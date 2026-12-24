// Which decisions an address asks for, and how many each choice would leave. No drawing here.

const SINGLE = { result: /^[01]$/, rules: /^(broke|kept|none)$/, called: /^(right|wrong)$/, rule: /^\d+$/, led: /^\d+$/, broke: /^\d+$/ };
/** Read the filters out of an address. Anything that makes no sense is left out. */
export function parse(query, names, total = Infinity) {
  const q = new URLSearchParams(query), f = { cols: {} };
  const words = q.get("words")?.trim();
  if (words) f.words = words;
  const year = q.getAll("year").filter((y) => /^\d{4}$/.test(y));
  if (year.length) f.year = year;
  for (const [k, ok] of Object.entries(SINGLE)) if (ok.test(q.get(k) ?? "")) f[k] = q.get(k);
  const s = (q.get("span") || "").match(/^(\d+)-(\d+)$/);
  if (s && +s[1] < +s[2] && +s[2] <= total) f.span = [+s[1], +s[2]];
  for (const n of names) {
    const v = q.getAll(n).filter((x, i, all) => all.indexOf(x) === i);
    if (v.length && !(n in SINGLE) && n !== "words" && n !== "year" && n !== "span") f.cols[n] = v;
  }
  return f;
}
export function query(f) {
  const q = new URLSearchParams();
  if (f.words) q.set("words", f.words);
  (f.year || []).forEach((y) => q.append("year", y));
  for (const k of Object.keys(SINGLE)) if (f[k] !== undefined) q.set(k, f[k]);
  for (const [n, v] of Object.entries(f.cols)) v.forEach((x) => q.append(n, x));
  if (f.span) q.set("span", f.span.join("-"));
  const s = String(q);
  return s ? `?${s}` : "";
}
export const count = (f) => Object.keys(f).filter((k) => k !== "cols").length + Object.keys(f.cols).length;

/**
 * One test for each filter in use, by name. `only` is a rule: then "broke" and "kept" are about that rule alone.
 * data: { book, cover, lead, place, held, text }
 */
export function tests(f, { book, cover, lead, place, held, text }, only = null) {
  const out = new Map(), { cases, names, vocab, rules, probs } = book;
  const against = (n, i) => !!cases[i][2] !== rules[n].win;
  if (f.words) {
    const w = f.words.toLowerCase();
    out.set("words", (i) => cases[i][0].toLowerCase().includes(w) || !!text?.[i].includes(w));
  }
  if (f.year) out.set("year", (i) => f.year.includes(cases[i][1].slice(0, 4)));
  if (f.span) out.set("span", (i) => place[i] >= f.span[0] && place[i] < f.span[1]);
  if (f.result) out.set("result", (i) => cases[i][2] === +f.result);
  if (f.rules) out.set("rules", (i) => kind(cover[i], only === null ? null : against(only, i)) === f.rules);
  if (f.called) out.set("called", (i) => held >= 0 && i >= held && (probs[i - held] > 0.5 === !!cases[i][2]) === (f.called === "right"));
  if (f.rule) out.set("rule", (i) => cover[i].rules.includes(f.rule - 1));
  if (f.broke) out.set("broke", (i) => cover[i].broke.includes(f.broke - 1));
  if (f.led) out.set("led", (i) => lead[i] === f.led - 1);
  for (const [n, v] of Object.entries(f.cols)) {
    const k = names.indexOf(n), want = new Set(v.map((x) => vocab[n].indexOf(x)));
    out.set(n, (i) => want.has(cases[i][4][k]));
  }
  return out;
}
export const kind = (c, odd = null) => (odd !== null ? (odd ? "broke" : "kept") : c.broke.length ? "broke" : c.rules.length ? "kept" : "none");

/**
 * Run every test once over all decisions. `found` are the ones that pass them all. `near[name]` are the ones
 * that only fail that one test, so a facet can count what its other choices would give.
 */
export function sift(all, map) {
  const names = [...map.keys()], run = [...map.values()];
  const found = [], near = Object.fromEntries(names.map((n) => [n, []]));
  for (const i of all) {
    let missed = -1, n = 0;
    for (let k = 0; k < run.length && n < 2; k++) if (!run[k](i)) (missed = k), n++;
    if (!n) found.push(i);
    else if (n === 1) near[names[missed]].push(i);
  }
  return { found, near, of: (name) => (near[name] ? found.concat(near[name]) : found) };
}
