// The open project: its results, its decisions, and how to describe one case.
import { api, cap, day } from "./lib.js";

export const P = { id: null, book: null, cover: [], held: -1, reviews: {}, model: false, list: [] };
let shards = {};
const home = () => (P.id === "california" ? "data" : `runs/${P.id}`);
export const key = (rule) => rule.conds.join(" & ");
export const mark = (rule) => P.reviews[key(rule)] || { decision: "", owner: "", note: "" };

export async function projects() {
  const r = await api("/api/projects");
  P.model = r.model;
  P.list = r.projects;
}
export async function open(id) {
  if (P.id === id && P.book) return;
  P.id = id;
  P.book = null;
  shards = {};
  const [book, reviews] = await Promise.all([api(`/${home()}/book.json`), api(`/api/project/${id}/reviews`)]);
  P.reviews = reviews;
  P.book = book;
  // Which rules cover each decision, and which of them it broke.
  P.cover = book.cases.map(() => ({ rules: [], broke: [] }));
  book.rules.forEach((r, n) =>
    r.cases.forEach((i) => {
      P.cover[i].rules.push(n);
      if (!!book.cases[i][2] !== r.win) P.cover[i].broke.push(n);
    }),
  );
  P.line = timeline(book);
  P.held = book.cases.findIndex((c) => c[3] === 2);
  P.book.title = P.list.find((x) => x.id === id)?.title || book.title;
}
/** Every decision's place in date order, so each gets the same width on a timeline. */
function timeline(book) {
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
export const yearOf = (c) => c[1].slice(0, 4);
export async function full(i) {
  const s = Math.floor(i / P.book.shard);
  shards[s] ??= api(`/${home()}/cases-${s}.json`);
  return (await shards[s])[i % P.book.shard];
}
/** Every decision's text, for searching. */
export async function texts() {
  const B = P.book;
  const parts = await Promise.all(Array.from({ length: Math.ceil(B.cases.length / B.shard) }, (_, s) => (shards[s] ??= api(`/${home()}/cases-${s}.json`))));
  return parts.flat().map((c) => c.text.toLowerCase());
}
/** How a held-back decision was called: true right, false wrong, null if it was not held back. */
export const called = (i) => (i < P.held || P.held < 0 ? null : P.book.probs[i - P.held] > 0.5 === !!P.book.cases[i][2]);
export const at = (...parts) => ["#/p", P.id, ...parts].join("/");

// A case is stored as [reference, date, won, part, [column value numbers]].
export const field = (c, name) => P.book.vocab[name][c[4][P.book.names.indexOf(name)]];
export const side = (won) => (won ? P.book.won : P.book.lost);
export const Side = (won) => (/^(for|against)\b/.test(side(won)) ? `Decided ${side(won)}` : cap(side(won)));
const EMPTY = new Set(["", "Other", "Not Applicable", undefined]);
export function brief(c, most = 7) {
  const bare = /^(yes|no|true|false|up to .*|over .*|[\d.,]+.*)$/i;
  const facts = P.book.names
    .slice(0, 8)
    .map((n) => [n, field(c, n)])
    .filter(([, v]) => !EMPTY.has(v))
    .map(([n, v]) => (bare.test(v) ? `${n.toLowerCase()} ${v.toLowerCase()}` : v));
  return [c[1], ...facts].slice(0, most).join(", ");
}

export const LAW = {
  written: "In the rule book",
  partly: "Partly in the rule book",
  silent: "Not in the rule book",
  against: "Contradicts the rule book",
  unchecked: "Not compared",
};
export const SHORT = { written: "In it", partly: "Partly", silent: "Not in it", against: "Contradicts", unchecked: "Not compared" };
export const DECISION = { "": "To review", keep: "Keep as it is", write: "Add to the rule book", stop: "Stop doing this" };

export const cap1 = (s) => cap(String(s));
/** Dates in results can be a full date or only a year. */
export const day2 = (s) => (String(s).length > 4 ? day(String(s)) : String(s));

/** A state shown as a small mark and a word. Marks differ in shape as well as colour. */
export const state = (kind, text) => `<span class="st ${kind}">${text}</span>`;
export const lawState = (r, words = LAW) => state({ written: "full", partly: "half", silent: "none", against: "bad", unchecked: "off" }[r.law.status], words[r.law.status]);
export const decisionState = (m) => state(m.decision ? "full" : "none", DECISION[m.decision]);
