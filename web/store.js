// The open project: its results, its decisions, and how to describe one case.
import { api, cap, day, num } from "./lib.js";
import { state } from "./icons.js";
import { breathe, frame } from "./motion.js";
import { NAMES } from "./names.js";
import { conditions } from "./score.js";
import { dateOrder, periods, strongest, yearOf } from "./stats.js";

export { state, yearOf };
export const P = { id: null, book: null, cover: [], held: -1, reviews: {}, model: false, list: [], changes: 0 };
let shards = {}, files = {};
let sets = null;
const home = () => (P.id === "california" ? "data" : `runs/${P.id}`);
export const key = (rule) => rule.conds.join(" & ");
export const mark = (rule) => P.reviews[key(rule)] || { decision: "", owner: "", note: "" };

export async function projects() {
  const r = await api("/api/projects");
  P.model = r.model;
  P.list = r.projects;
}
let asked = null;
/** Open a project. The one on screen stays whole until the new one is ready to take its place. */
export async function open(id) {
  asked = id;
  if (P.id === id && P.book) return;
  const from = id === "california" ? "data" : `runs/${id}`;
  const [book, reviews, changes] = await Promise.all([api(`/${from}/book.json`), api(`/api/project/${id}/reviews`), api(`/api/project/${id}/changes`)]);
  if (asked !== id) return;
  await breathe();
  // Which rules cover each decision, and which of them it broke.
  const cover = book.cases.map(() => ({ rules: [], broke: [] }));
  book.rules.forEach((r, n) =>
    r.cases.forEach((i) => {
      cover[i].rules.push(n);
      if (!!book.cases[i][2] !== r.win) cover[i].broke.push(n);
    }),
  );
  const line = dateOrder(book);
  await breathe();
  const next = { id, book, cover, line, reviews, changes: changes.length, periods: periods(book, line), ...strongest(book, cover) };
  next.held = book.cases.findIndex((c) => c[3] === 2);
  next.wins = book.cases.reduce((n, c) => n + c[2], 0);
  // The first and last decision held, which can be later than the period its source covers.
  next.dates = line.order.length ? [book.cases[line.order[0]][1], book.cases[line.order.at(-1)][1]] : [book.seal.from, book.seal.to];
  next.byRef = new Map(book.cases.map((c, i) => [c[0], i]));
  book.title = P.list.find((x) => x.id === id)?.title || book.title;
  if (asked !== id) return;
  shards = {};
  files = {};
  sets = null;
  Object.assign(P, next, { now: null, law: null, map: null });
}
// The texts come in several files. Each is fetched once, and read only when it is needed.
const sent = (s) => (files[s] ??= fetch(`/${home()}/cases-${s}.json`).then((r) => {
  if (!r.ok) throw new Error("The decisions could not be read.");
  return r.text();
}));
const shard = (s) => (shards[s] ??= sent(s).then(JSON.parse).catch((e) => {
  delete shards[s];
  delete files[s];
  throw e;
}));
export const full = async (i) => (await shard(Math.floor(i / P.book.shard)))[i % P.book.shard];
/** All of them: fetched together, then read one in each frame. */
async function everything() {
  const all = Array.from({ length: Math.ceil(P.book.cases.length / P.book.shard) }, (_, s) => s), done = [];
  all.forEach((s) => shards[s] || sent(s).catch(() => {}));
  for (const s of all) {
    done.push(await shard(s));
    await frame();
  }
  return done;
}
/** Work through a long list without holding up the screen. */
async function slices(list, work) {
  const done = [];
  let start = performance.now();
  for (let i = 0; i < list.length; i++) {
    done.push(work(list[i], i));
    if (performance.now() - start > 6) (await breathe()), (start = performance.now());
  }
  return done;
}
/** Every decision's text, for searching. */
export const texts = async () => (P.texts?.of === P.book ? P.texts.all : (P.texts = { of: P.book, all: await slices((await everything()).flat(), (c) => c.text.toLowerCase()) }).all);
/** For every decision, the set of conditions it meets. */
export async function meets() {
  const B = P.book;
  sets ??= everything().then((all) => slices(all.flat(), (t, i) => conditions(Object.fromEntries(B.names.map((n, k) => [n, B.vocab[n][B.cases[i][4][k]]])), t.yes, t.no)));
  return sets;
}
/** The rule book's name and text, asked for once. */
export const law = async () => (P.law ??= await api(`/api/project/${P.id}/rulebook`));

/** How a held-back decision was called: true right, false wrong, null if it was not held back. */
export const called = (i) => (i < P.held || P.held < 0 ? null : P.book.probs[i - P.held] > 0.5 === !!P.book.cases[i][2]);
export const at = (...parts) => ["#/p", P.id, ...parts].join("/");
export const broke = (r, i) => !!P.book.cases[i][2] !== r.win;
/** How many decisions followed a rule, and how many it covers. */
export function followed(r) {
  const yes = r.cases.filter((i) => !broke(r, i)).length;
  return [yes, r.cases.length];
}
/** The parts of a rule's record: where it was found and chosen, and the decisions held back. */
export function record(r) {
  const held = r.cases.filter((i) => P.book.cases[i][3] === 2);
  return { found: r.found, since: r.later, held: { n: r.exam.n, k: held.filter((i) => !broke(r, i)).length, obey: r.exam.obey, passed: r.exam.passed } };
}

// A case is stored as [reference, date, won, part, [column value numbers]].
export const field = (c, name) => P.book.vocab[name][c[4][P.book.names.indexOf(name)]];
/** A value as it is shown: the supplied project's shortened labels are written out in full. */
export const named = (v) => (P.id === "california" ? (NAMES.get(v) ?? v) : v);
export const shown = (c, name) => named(field(c, name));
export const side = (won) => (won ? P.book.won : P.book.lost);
export const cap1 = (s) => cap(String(s));
export const Side = (won) => (/^(for|against)\b/.test(side(won)) ? `Decided ${side(won)}` : cap(side(won)));
/** A result as its mark and its word. */
export const result = (won) => state(won ? "one" : "two", cap1(side(won)));
/** Columns worth offering as a choice. */
export const columns = () => P.book.names.filter((n) => P.book.choices[n].length);
/** The columns to group by, each with how many groups it makes. */
export const groupings = () => columns().map((n) => [n, n, `${num(P.book.vocab[n].length)} groups`]);
const EMPTY = new Set(["", "Other", "Not Applicable", undefined]);
export function brief(c, most = 7) {
  const bare = /^(yes|no|true|false|up to .*|over .*|[\d.,]+.*)$/i;
  const facts = P.book.names
    .slice(0, 8)
    .map((n) => [n, field(c, n)])
    .filter(([, v]) => !EMPTY.has(v))
    .map(([n, v]) => [n, named(v)])
    .map(([n, v]) => (bare.test(v) ? `${n.toLowerCase()} ${v.toLowerCase()}` : v));
  return [c[1], ...facts].slice(0, most).join(", ");
}
/** A stored condition in words: the question it answers, and the answer. */
export function condition(c) {
  const q = P.book.questions.find((x) => c.startsWith(`${x.id}:`));
  if (q) return { name: q.q, value: c.endsWith(":yes") ? "Yes" : "No", read: true };
  const cut = c.indexOf("=");
  return cut < 0 ? { name: c, value: "" } : { name: c.slice(0, cut), value: named(c.slice(cut + 1)) };
}

export const LAW = { written: "In the rule book", partly: "Partly in the rule book", silent: "Not in the rule book", against: "Contradicts the rule book", unchecked: "Not compared" };
export const SHORT = { written: "Yes", partly: "Partly", silent: "No", against: "Contradicts", unchecked: "Not compared" };
export const DECISION = { "": "To review", keep: "Keep as it is", write: "Add to the rule book", stop: "Stop doing this" };
export const STATUS = ["Draft", "Proposed", "Approved", "Rejected"];

/** Dates in results can be a full date or only a year. */
export const day2 = (s) => (String(s).length > 4 ? day(String(s)) : String(s));
export const lawState = (r, words = LAW) => state({ written: "full", partly: "half", silent: "none", against: "against", unchecked: "off" }[r.law.status], words[r.law.status]);
export const decisionState = (m) => state(m.decision ? "ok" : "wait", DECISION[m.decision]);
export const changeState = (s) => state({ Draft: "off", Proposed: "half", Approved: "full", Rejected: "none" }[s], s);
