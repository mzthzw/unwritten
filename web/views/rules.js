// The main screen: every rule as a timeline of the decisions it covers, the decisions themselves, and a reading pane.
import { $, $$, act, api, day, download, esc, fileName, job, main, many, num, panel, pc, read, say } from "../lib.js";
import { DECISION, LAW, P, SHORT, at, called, cap1, day2, field, key, lawState, mark, side, state, texts, yearOf } from "../store.js";
import { pane, split } from "../panes.js";
import { axis, draw } from "../strip.js";
import { caseGrid } from "../cases.js";
import { openCase } from "../case.js";
import { frame, press } from "../press.js";

const SHOW = {
  all: ["All", () => true],
  open: ["To review", (r) => !mark(r).decision],
  silent: ["Not in the rule book", (r) => r.law.status === "silent"],
  against: ["Contradict it", (r) => r.law.status === "against"],
  failed: ["Did not hold", (r) => r.exam.passed === false],
};
const SORT = { n: (x) => x.i, followed: (x) => -x.share, held: (x) => (x.r.exam.n ? -x.r.exam.obey : 9) };
let S = null;

export function followed(r) {
  const yes = r.cases.filter((i) => !!P.book.cases[i][2] === r.win).length;
  return [yes, r.cases.length];
}
const broke = (r, i) => !!P.book.cases[i][2] !== r.win;

/** Addresses: p/<id> opens the first rule, rule/<n> one rule, decisions all of them. Filters follow the question mark. */
export async function rules(name, part, page, query) {
  const B = P.book;
  const q = new URLSearchParams(query);
  let rule = name === "rule" ? +part - 1 : name === "decisions" ? null : 0;
  if (q.get("rule")) rule = +q.get("rule") - 1;
  if (!B.rules.length) rule = null;
  if (rule !== null && !B.rules[rule]) return "missing";
  const span = (q.get("span") || "").match(/^(\d+)-(\d+)$/);
  const total = B.cases.length;
  const f = {};
  for (const k of ["words", "year", "result", "rules", "called", ...B.names]) if (q.get(k)) f[k] = q.get(k);
  const next = { rule, f, span: span && +span[1] < +span[2] && +span[2] <= total ? [+span[1], +span[2]] : null };
  const stay = S && S.book === B && S.el.isConnected;
  if (stay) Object.assign(S, next);
  else {
    S = { ...next, book: B, sort: "n", which: name === "rules" && SHOW[part] ? part : "all" };
    build();
  }
  page.redo = redo;
  page.title = rule === null ? "Decisions" : `Rule ${rule + 1}`;
  if (stay) paintTracks();
  fillFilters();
  await Promise.all([list(), reader()]);
  if (stay && rule !== null && name === "rule" && matchMedia("(max-width: 820px)").matches) $("#reader").scrollIntoView();
  return stay ? "stay" : undefined;
}
function go(push) {
  const q = new URLSearchParams(S.f);
  if (S.span) q.set("span", S.span.join("-"));
  const to = (S.rule === null ? at("decisions") : at("rule", S.rule + 1)) + (q.size ? `?${q}` : "");
  if (push) location.hash = to;
  else history.replaceState(null, "", to);
}

function build() {
  const B = P.book;
  const names = B.names.filter((n) => B.choices[n].length);
  const pick = (id, label, options) => `<select data-f="${esc(id)}" aria-label="${esc(label)}"><option value="">Any</option>${options.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join("")}</select>`;
  const filter = (n) =>
    n === "words" ? `<input type="search" data-f="words" aria-label="Words in the text, or a reference" placeholder="Words">`
    : n === "year" ? pick(n, "Year", P.line.years.map(({ y }) => [y, y]))
    : n === "result" ? pick(n, "Result", [[1, cap1(side(1))], [0, cap1(side(0))]])
    : n === "rules" ? pick(n, "Rules", [["broke", "Broke one"], ["kept", "Followed all"], ["none", "None apply"]])
    : pick(n, n, B.vocab[n].filter(Boolean).sort((a, b) => a.localeCompare(b, "en", { numeric: true })).map((v) => [v, v]));
  main.innerHTML = split(
    "rules", "rows", 47,
    pane("Rules", `<div class="tracks"></div>`, { h: 1, cls: "top", meta: `${B.rules.length} found in ${num(B.cases.length)} ${esc(B.units)}`, tools: `<div class="seg" id="which" role="group" aria-label="Show"></div>${B.rules.length ? `<button class="small" id="rcsv">Export</button>` : ""}` }),
    split("reader", "cols", 54, pane("Decisions", `<div id="g"></div>`, { cls: "register", meta: `<span id="n" role="status"></span>`, tools: `<span id="chips"></span><div class="seg" id="how" role="group" aria-label="Show"></div><button class="small" id="csv">Export</button>` }), `<section class="pane" id="reader" aria-label="Reading pane"></section>`),
  );
  S.el = $(".tracks");
  S.g = caseGrid($("#g"), [], {
    tall: true,
    most: 5,
    filter,
    odd: (i) => S.rule !== null && broke(B.rules[S.rule], i),
    empty: "No decision matches.",
    extra: [{ name: "Broken", num: true, opt: true, width: 68, filter: filter("rules"), get: (i) => P.cover[i].broke.length, show: (i) => (P.cover[i].rules.length ? `${P.cover[i].broke.length ? `<b class="red">${P.cover[i].broke.length}</b>` : 0} <span class="hint">of ${P.cover[i].rules.length}</span>` : `<span class="hint">none</span>`) }],
  });
  if (!names.length) $("#g").classList.add("bare");
  $("#g").onchange = $("#g").oninput = (e) => {
    const c = e.target.closest("[data-f]");
    if (!c) return;
    clearTimeout(S.wait);
    S.wait = setTimeout(() => {
      if (c.value.trim()) S.f[c.dataset.f] = c.value.trim();
      else delete S.f[c.dataset.f];
      go();
      list();
    }, e.type === "input" && c.type === "search" ? 250 : 0);
  };
  $("#csv").onclick = () => download(fileName(B.title, "decisions"), [["Reference", "Date", "Result", ...B.names, "Rules that apply", "Rules broken"], ...S.g.all().map((i) => [B.cases[i][0], B.cases[i][1], side(B.cases[i][2]), ...B.names.map((n) => field(B.cases[i], n)), P.cover[i].rules.map((r) => B.rules[r].text).join(" "), P.cover[i].broke.map((r) => B.rules[r].text).join(" ")])]);
  if ($("#rcsv")) $("#rcsv").onclick = exportRules;
  tracks();
}

/* Timelines */
function tracks() {
  const B = P.book;
  const el = S.el;
  $("#which").innerHTML = B.rules.length ? Object.entries(SHOW).map(([k, [label, test]]) => [k, label, B.rules.filter(test).length]).filter(([k, , n]) => n || k === "all").map(([k, label, n]) => `<button data-w="${k}" aria-pressed="${k === S.which}">${label} ${n}</button>`).join("") : "";
  $$("[data-w]").forEach((b) => (b.onclick = () => ((S.which = b.dataset.w), tracks(), $(`[data-w="${S.which}"]`).focus())));
  const rows = B.rules.map((r, i) => ({ r, i, share: followed(r)[0] / r.cases.length })).filter(({ r }) => SHOW[S.which][1](r)).sort((a, b) => SORT[S.sort](a) - SORT[S.sort](b) || a.i - b.i);
  const covered = P.cover.filter((c) => c.rules.length);
  const th = (k, label, cls = "") => `<th scope="col" class="${cls}" ${S.sort === k && k !== "n" ? 'aria-sort="descending"' : ""}><button data-s="${k}">${label}</button></th>`;
  const line = ({ r, i, share }) => `<tr data-r="${i}"><td class="no">${i + 1}</td><th scope="row"><a href="${at("rule", i + 1)}">${esc(r.text)}</a></th><td class="r fig">${pc(share)}</td><td class="r fig opt">${r.exam.n ? `<span class="${r.exam.passed === false ? "red" : ""}">${pc(r.exam.obey)}</span>` : `<span class="hint">none</span>`}</td><td class="law">${lawState(r, SHORT)}</td><td class="opt rev">${mark(r).decision ? DECISION[mark(r).decision] : `<span class="hint">To review</span>`}</td><td class="strip"><canvas></canvas></td></tr>`;
  el.innerHTML = `<table><thead><tr><th scope="col" class="no"><span class="vh">Number</span></th>${th("n", "Rule")}${th("followed", "Followed", "r fig")}${th("held", "Held back", "r fig opt")}<th scope="col" class="law">Rule book</th><th scope="col" class="opt rev">Review</th><th scope="col" class="strip"><div class="axis"></div></th></tr></thead><tbody>
    <tr data-r=""><td class="no"></td><th scope="row"><a href="${at("decisions")}">All decisions</a></th><td class="r fig">${covered.length ? pc(covered.filter((c) => !c.broke.length).length / covered.length) : ""}</td><td class="opt fig"></td><td class="law"></td><td class="opt rev"></td><td class="strip"><canvas></canvas></td></tr>
    ${rows.map(line).join("")}</tbody></table>${B.rules.length ? "" : `<div class="in">${none()}</div>`}<div class="over" aria-hidden="true"><i class="held"></i><i class="span"></i><i class="hair"></i></div>`;
  $$("[data-s]", el).forEach((b) => (b.onclick = () => ((S.sort = b.dataset.s), tracks(), $(`[data-s="${S.sort}"]`, el).focus())));
  const body = $("tbody", el);
  const where = (e) => {
    const r = $(".axis", el).getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
  };
  let start = null;
  body.onpointerdown = (e) => {
    if (e.button || !e.target.closest(".strip")) return;
    start = where(e);
    body.setPointerCapture(e.pointerId);
  };
  body.onpointermove = (e) => {
    const x = where(e);
    if (start !== null && Math.abs(x - start) > 0.006) band(Math.min(x, start), Math.max(x, start));
    const tr = document.elementFromPoint(e.clientX, e.clientY)?.closest?.("tr[data-r]");
    hair(tr && (start !== null || e.target.closest(".strip") || tr.contains(document.elementFromPoint(e.clientX, e.clientY)?.closest(".strip"))) ? x : -1, tr);
  };
  body.onpointerleave = () => hair(-1);
  body.onpointercancel = () => ((start = null), overlay());
  body.onpointerup = (e) => {
    if (start === null) return;
    const x = where(e), from = start;
    start = null;
    const total = P.line.order.length;
    if (Math.abs(x - from) > 0.006) {
      S.span = [Math.floor(Math.min(x, from) * total), Math.ceil(Math.max(x, from) * total)];
      go();
      overlay();
      list();
      thin();
    } else choose(document.elementFromPoint(e.clientX, e.clientY)?.closest("tr[data-r]"));
  };
  body.onclick = (e) => !e.target.closest("a, .strip") && !String(getSelection()) && choose(e.target.closest("tr[data-r]"));
  $$("a", body).forEach(
    (a) =>
      (a.onclick = (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        choose(a.closest("tr"));
      }),
  );
  paintTracks();
}
function choose(tr) {
  if (!tr) return;
  S.rule = tr.dataset.r === "" ? null : +tr.dataset.r;
  // A new rule keeps the period and the column filters, so the same slice can be compared across rules.
  go(true);
}
function paintTracks() {
  const B = P.book;
  // A few rules share the height of the pane; many keep a height that can still be read, and scroll.
  const trs = $$("tr[data-r]", S.el);
  const room = S.el.parentElement.clientHeight - 34;
  S.el.style.setProperty("--h", `${Math.max(28, Math.min(52, Math.floor(room / trs.length)))}px`);
  axis($(".axis", S.el));
  trs.forEach((tr) => {
    const n = tr.dataset.r;
    tr.classList.toggle("on", n === (S.rule === null ? "" : String(S.rule)));
    const marks = n === "" ? B.cases.map((_, i) => ({ at: P.line.place[i], odd: P.cover[i].broke.length > 0 })) : B.rules[n].cases.map((i) => ({ at: P.line.place[i], odd: broke(B.rules[n], i) }));
    draw($("canvas", tr), marks);
  });
  overlay();
}
const show = (cls, x, w = 0) => {
  const i = $(`.over .${cls}`, S.el);
  const a = $(".axis", S.el);
  const box = a.getBoundingClientRect(), all = S.el.getBoundingClientRect();
  i.hidden = x < 0;
  i.style.left = `${box.left - all.left + Math.max(0, x) * box.width}px`;
  if (w) i.style.width = `${w * box.width}px`;
};
const band = (a, b) => show("span", a, b - a);
function overlay() {
  const total = P.line.order.length;
  show("held", P.line.held < total ? P.line.held / total : -1);
  if (S.span) band(S.span[0] / total, S.span[1] / total);
  else show("span", -1);
  show("hair", -1);
}
function hair(x, tr) {
  show("hair", x);
  if (x < 0) return read("");
  const total = P.line.order.length;
  const wide = Math.max(1, Math.round((total * 9) / $(".axis", S.el).clientWidth));
  const k = Math.min(total - 1, Math.floor(x * total));
  const near = P.line.order.slice(Math.max(0, k - wide), k + wide);
  const n = tr.dataset.r;
  const inside = n === "" ? near : near.filter((i) => P.cover[i].rules.includes(+n));
  const bad = inside.filter((i) => (n === "" ? P.cover[i].broke.length : P.cover[i].broke.includes(+n))).length;
  read(`${n === "" ? "All" : `Rule ${+n + 1}`}, ${day2(P.book.cases[P.line.order[k]][1])}: ${num(inside.length - bad)} followed, ${num(bad)} broke`);
}

/* Decisions */
function fillFilters() {
  $$("#g [data-f]").forEach((c) => (c.value = S.f[c.dataset.f] ?? ""));
}
async function list() {
  const B = P.book;
  const s = S;
  const mine = (s.turn = (s.turn || 0) + 1);
  const { f, rule, span } = s;
  const words = (f.words || "").toLowerCase();
  if (words) $("#n").textContent = "Searching";
  const text = words ? await texts() : null;
  if (mine !== s.turn || s !== S || !s.el.isConnected) return;
  const cols = B.names.filter((n) => f[n]).map((n) => [B.names.indexOf(n), B.vocab[n].indexOf(f[n])]);
  const test = (i) => {
    const c = B.cases[i];
    const cover = P.cover[i];
    return (
      cols.every(([k, v]) => c[4][k] === v) &&
      (rule === null || cover.rules.includes(rule)) &&
      (!span || (P.line.place[i] >= span[0] && P.line.place[i] < span[1])) &&
      (!f.result || c[2] === +f.result) &&
      (!f.year || yearOf(c) === f.year) &&
      (!f.called || called(i) === (f.called === "right")) &&
      (!words || c[0].toLowerCase().includes(words) || text[i].includes(words))
    );
  };
  const kind = (i) => (rule !== null ? (broke(B.rules[rule], i) ? "broke" : "kept") : P.cover[i].broke.length ? "broke" : P.cover[i].rules.length ? "kept" : "none");
  const before = [...P.line.order].reverse().filter(test);
  const found = f.rules ? before.filter((i) => kind(i) === f.rules) : before;
  $("#n").textContent = found.length === B.cases.length ? num(found.length) : `${num(found.length)} of ${num(B.cases.length)}`;
  // With a rule open, the choice is between its followers and its exceptions.
  const count = (k) => before.filter((i) => kind(i) === k).length;
  $("#how").innerHTML = rule === null ? "" : [["", "All", before.length], ["broke", "Broke it", count("broke")], ["kept", "Followed it", count("kept")]].map(([k, label, n]) => `<button data-h="${k}" aria-pressed="${(f.rules || "") === k}">${label} ${num(n)}</button>`).join("");
  $$("[data-h]").forEach(
    (b) =>
      (b.onclick = () => {
        if (b.dataset.h) S.f.rules = b.dataset.h;
        else delete S.f.rules;
        go();
        fillFilters();
        list().then(() => $(`[data-h="${b.dataset.h}"]`)?.focus());
      }),
  );
  const years = span && [span[0], span[1] - 1].map((k) => day2(B.cases[P.line.order[k]][1]));
  const chips = [span && ["span", years[0] === years[1] ? `Part of ${years[0]}` : `${years[0]} to ${years[1]}`], f.called && ["called", f.called === "wrong" ? "Called wrongly" : "Called correctly"], Object.keys(f).some((k) => k !== "called" && k !== "rules") && ["all", "Column filters"]].filter(Boolean);
  $("#chips").innerHTML = chips.map(([k, label]) => `<button class="chip" data-x="${k}" aria-label="Remove: ${esc(label)}">${esc(label)}<span aria-hidden="true">×</span></button>`).join("");
  $$("[data-x]", $("#chips")).forEach(
    (b) =>
      (b.onclick = () => {
        if (b.dataset.x === "span") S.span = null;
        else if (b.dataset.x === "called") delete S.f.called;
        else S.f = Object.fromEntries(Object.entries(S.f).filter(([k]) => k === "called" || k === "rules"));
        go();
        overlay();
        fillFilters();
        thin();
        list();
      }),
  );
  s.g.set(found);
}

/* Reading pane */
/** With a period selected, only its decisions are left in the letters. */
function thin() {
  if (!S.ink) return;
  const within = (i) => !S.span || (P.line.place[i] >= S.span[0] && P.line.place[i] < S.span[1]);
  S.ink.show((c) => within(c.key));
  const r = P.book.rules[S.rule];
  const now = r.cases.filter(within);
  const kept = now.filter((i) => !broke(r, i)).length;
  $("#kept").textContent = `${num(kept)} of ${num(now.length)} ${P.book.units} ${S.span ? "in this period " : ""}followed this.`;
}
function redo() {
  if (!S.el.isConnected) return;
  paintTracks();
  S.g.redo();
  if ($("#reader .press")) {
    S.press?.redo();
    if (S.span) thin();
  }
}
async function reader() {
  P.now = null;
  P.rule = S.rule;
  S.ink = S.press = null;
  return S.rule === null ? about() : one(S.rule);
}
addEventListener("back", async () => {
  await reader();
  S.g.redo();
  $("#reader h2").focus();
});
addEventListener("opened", () => S?.el.isConnected && S.g.redo());

async function about() {
  const B = P.book;
  const e = B.exam;
  const log = await api(`/api/project/${P.id}/activity`);
  const el = $("#reader");
  if (!el || S.rule !== null) return;
  const p = B.extra.panel;
  const wins = B.cases.reduce((n, c) => n + c[2], 0);
  const rows = [
    ["Period", `${day2(B.seal.from)} to ${day2(B.seal.to)}`],
    [cap1(B.won), `${num(wins)} of ${num(B.cases.length)} (${pc(wins / B.cases.length)})`],
    ["Source", B.source],
    ["Rule book", B.law_name || "None"],
    ["Held back", `${num(e.n)} newest, from ${day2(B.seal.sealed_from)}`],
    ["Called correctly", `${pc(e.rules.right)} of those held back`],
    ["Combinations tried", num(B.stats.tried)],
    B.extra.dropped && ["Left out", `${many(B.extra.dropped, "line")} with no date or result`],
    B.seal.duplicates_removed && ["Duplicates", `${num(B.seal.duplicates_removed)} removed`],
    p && ["Split panels", `${pc(p.split / p.panels)} of ${num(p.panels)} three-doctor rulings that state the vote, ${p.from} to ${p.to}`],
  ].filter(Boolean);
  el.innerHTML = `<header><h2 tabindex="-1">${esc(B.title)}</h2><div class="tools"></div></header><div class="fill">
    ${e.range[0] <= e.kind_of_case_only.right ? `<p class="notice">The rules call held-back decisions no better than the kind of case alone (${pc(e.rules.right)} against ${pc(e.kind_of_case_only.right)}). Treat them as leads.</p>` : ""}
    ${panel("Project", `<dl class="props">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>`)}
    ${panel("Latest changes", log.length ? `<ul class="rows">${log.slice(0, 8).map((x) => `<li><span>${esc(x.what)}${x.about ? `. ${x.to ? `<a href="${at(x.to)}">${esc(x.about)}</a>` : esc(x.about)}` : ""}</span><span class="hint keep">${day(x.at)}</span></li>`).join("")}</ul>` : `<p class="hint">Nothing yet.</p>`)}</div>`;
}
async function one(n) {
  const B = P.book;
  const r = B.rules[n];
  const reasons = await api(`/api/project/${P.id}/reasons`);
  const el = $("#reader");
  if (!el || S.rule !== n) return;
  const items = r.cases.map((i) => ({ key: i, broke: broke(r, i) }));
  const odd = items.filter((x) => x.broke).length;
  const share = (name, v) => `<dt>${name}</dt>${v.n ? `<dd>${pc(v.obey)}</dd><dd>of ${num(v.n)}</dd>` : "<dd>–</dd><dd>none</dd>"}`;
  const m = mark(r);
  el.innerHTML = `<header><h2 tabindex="-1">Rule ${n + 1}</h2><div class="tools"><a class="button small" href="${at("changes")}?${encodeURIComponent(r.text)}">Test a change to it</a></div></header><div class="fill">
    ${frame("p")}<p class="under"><b id="kept">${num(items.length - odd)} of ${num(items.length)} ${esc(B.units)} followed this.</b> Each piece of a letter is one ${esc(B.unit)}. Those on the line went ${esc(side(!r.win))}.</p>
    <div class="two">${panel("Rule book", `<p>${lawState(r)}</p>${r.law.quote ? `<p><q>${esc(r.law.quote.replace(/\s+/g, " "))}</q></p>` : ""}<p>${esc(r.law.note)}</p>${r.law.quote ? `<p><a href="${at("rulebook")}?${n + 1}">Show in the rule book</a></p>` : ""}`)}
      ${panel("Review", `<form id="rev"><label class="f">Decision<select id="dec">${Object.entries(DECISION).map(([k, v]) => `<option value="${k}" ${k === m.decision ? "selected" : ""}>${v}</option>`).join("")}</select></label>
        <label class="f">Owner<input type="text" id="own" maxlength="80" value="${esc(m.owner)}"></label><label class="f">Note<textarea id="note" rows="2" maxlength="1000">${esc(m.note)}</textarea></label>
        <div class="turn"><button>Save</button><p class="status" role="status">${m.at ? `Saved ${day(m.at)}` : ""}</p></div></form>`)}
      ${panel("Applies when", `<ul class="dots">${r.when.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>${r.but.length ? `<p class="hint">Set aside when a stronger rule decides the case the other way (${r.but.length}).</p>` : ""}`)}
      ${panel("Tests", `<dl class="figs">${share("Where it was found", r.found)}${share("Next period", r.later)}${share("Held back", r.exam)}<dt>Same kind of case, any facts</dt><dd>${pc(r.found.expected)}</dd><dd></dd></dl>${r.exam.passed === false ? `<p class="red">Did not hold on held-back decisions.</p>` : r.exam.passed == null ? `<p class="hint">Fewer than 10 held-back cases, so not tested.</p>` : ""}`)}</div>
    <div id="why"></div></div>`;
  S.press = press($(".press", el), r.text, items, { keep: true });
  S.ink = S.press.ink;
  if (S.span) thin();
  say(`Rule ${n + 1}. ${r.text}`);
  $("#rev").onsubmit = (e) => {
    e.preventDefault();
    act($("#rev button"), $("#rev .status"), async (s) => {
      P.reviews = await api(`/api/project/${P.id}/review`, { rule: n, decision: $("#dec").value, owner: $("#own").value, note: $("#note").value });
      s.textContent = "Saved";
      if (S.el.isConnected) tracks();
      dispatchEvent(new Event("reviewed"));
    });
  };
  exceptions(r, n, odd, reasons[key(r)]);
}

function exceptions(r, i, n, w) {
  const el = $("#why");
  const pair = (a, b) => `${pc(b ? a / b : 0)} <span class="hint">of ${num(b)}</span>`;
  const button = n >= 12 ? `<button class="small" id="ex">${w ? "Run again" : "Run"}</button>` : "";
  const table = (rows) => `<div class="scroll"><table><thead><tr><th>Fact</th><th class="r">Exceptions with it</th><th class="r">Followers with it</th></tr></thead><tbody>${rows
    .map(({ text, with: [a, an], without: [c, cn] }) => `<tr><td>${esc(text)}</td><td class="r">${pair(a, a + c)}</td><td class="r">${pair(an - a, an - a + cn - c)}</td></tr>`)
    .join("")}</tbody></table></div>`;
  el.innerHTML = panel(
    "What explains the exceptions",
    w
      ? `${w.reasons.length ? table(w.reasons) : `<p>None of the ${num(w.tried)} facts tested explains them.</p>`}<p class="hint">${num(w.tried)} facts tested${w.suggested ? `, ${num(w.suggested)} of them suggested by comparing similar cases` : ""}. Figures are from the half of the cases not used to pick them. ${day(w.at)}.</p>`
      : `<p class="hint">${n >= 12 ? `Compares the ${num(n)} exceptions with similar cases that followed the rule, suggests reasons, and tests each on cases it has not used.` : `${num(n)} exceptions. At least 12 are needed.`}</p>`,
    { tools: `<p class="status" role="status"></p>${button}` },
  );
  const b = $("#ex");
  if (b)
    b.onclick = () =>
      act(b, $(".status", el), async (s) => {
        const pid = P.id;
        await job(`/api/project/${pid}/explain`, { rule: i }, s);
        const all = await api(`/api/project/${pid}/reasons`);
        if (el.isConnected && P.id === pid) exceptions(r, i, n, all[key(r)]);
      });
}

const none = () => `<p>${num(P.book.stats.tried)} combinations of facts were tried and none held up well enough in later decisions. There may be too few decisions, the facts that matter may not be in the file, or each case may be decided on its own.</p>`;
export function exportRules() {
  const rows = P.book.rules.map((r) => {
    const [yes, n] = followed(r);
    const m = mark(r);
    return [r.text, r.when.join("; "), r.but.map((b) => b.join("; ")).join(" / "), r.win ? P.book.won : P.book.lost, n, pc(yes / n), r.exam.n, r.exam.n ? pc(r.exam.obey) : "", LAW[r.law.status], r.law.quote, r.law.note, DECISION[m.decision], m.owner, m.note];
  });
  download(fileName(P.book.title, "rules"), [["Rule", "Applies when", "Unless", "Result", "Decisions", "Followed", "Held-back decisions", "Followed, held back", "Rule book", "Passage", "Comparison", "Decision", "Owner", "Note"], ...rows]);
}
