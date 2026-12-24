// Every rule in one table, with how often it was followed on one shared axis, and the chosen rule beside it.
import { $, $$, download, esc, fileName, main, num, page as frame, part as section, pc, phone, say } from "../lib.js";
import { DECISION, LAW, P, SHORT, at, broke, cap1, decisionState, followed, lawState, mark, record, result, side, yearOf } from "../store.js";
import { pane, split } from "../panes.js";
import { grid } from "../grid.js";
import { QUICK } from "../motion.js";
import { axisLow, base, clause, evidence, forest, forestAxis, forestKey, logic, review, wireReview } from "../ruleparts.js";

const SHOW = {
  all: ["All", () => true],
  open: ["To review", (r) => !mark(r).decision],
  silent: ["Not in the rule book", (r) => r.law.status === "silent"],
  against: ["Contradict it", (r) => r.law.status === "against"],
  failed: ["Did not hold", (r) => r.exam.passed === false],
};
const LAWS = ["against", "silent", "partly", "written", "unchecked"];

/** Decisions the rule covers each year, with the ones that broke it in red. */
function byYear(r, years) {
  const n = years.map(() => 0), bad = years.map(() => 0);
  for (const i of r.cases) {
    const k = years.indexOf(yearOf(P.book.cases[i]));
    n[k]++;
    if (broke(r, i)) bad[k]++;
  }
  const top = Math.max(1, ...n), w = 62 / years.length;
  return `<svg class="byyear" viewBox="0 0 62 22" width="62" height="22" role="img" aria-label="${years.map((y, k) => `${y}: ${n[k]}, ${bad[k]} broke it`).join("; ")}">${n.map((x, k) => `<g><title>${years[k]}: ${num(x)}, ${num(bad[k])} broke it</title><rect x="${k * w}" width="${w}" height="22" fill="transparent"/><rect class="ok" x="${(k * w + 0.75).toFixed(1)}" width="${(w - 1.5).toFixed(1)}" y="${(22 - (x / top) * 21).toFixed(1)}" height="${(((x - bad[k]) / top) * 21).toFixed(1)}"/><rect class="no" x="${(k * w + 0.75).toFixed(1)}" width="${(w - 1.5).toFixed(1)}" y="${(22 - (bad[k] / top) * 21).toFixed(1)}" height="${((bad[k] / top) * 21).toFixed(1)}"/></g>`).join("")}</svg>`;
}
const none = () => `<p>${num(P.book.stats.tried)} combinations of facts were tried and none held up well enough in later decisions. There may be too few decisions, the facts that matter may not be in the file, or each case may be decided on its own.</p>`;

export async function rules(_, part, page, query) {
  const B = P.book, q = new URLSearchParams(query);
  if (part && !SHOW[part]) return "missing";
  const S = { which: part || "all", words: "", sel: null };
  const low = axisLow(), b = base(), years = P.line.years.map((y) => y.y);
  const share = B.rules.map((r) => followed(r)[0] / r.cases.length);
  const missing = B.rules.filter((r) => r.law.status === "silent").length, against = B.rules.filter((r) => r.law.status === "against").length, open = B.rules.filter((r) => !mark(r).decision).length;
  const strips = B.rules.map((r) => byYear(r, years));
  const res = Math.max(92, 32 + 6 * Math.max(side(1).length, side(0).length));
  const plot = (n) => forest(B.rules[n], low, b);
  // rg0 to rg5 leave the table in that order as it gets narrower, so the rule itself always has 280 px.
  const cols = [
    { name: "No.", title: "Number", num: true, width: 44, get: (n) => n + 1 },
    { name: "Rule", stay: true, phone: "a", cls: "wrap", get: (n) => B.rules[n].text, show: (n) => `<button class="link rt" data-open title="${esc(B.rules[n].text)}">${esc(B.rules[n].text)}</button>` },
    { name: "Result", width: res, phone: "c", get: (n) => side(B.rules[n].win), show: (n) => result(B.rules[n].win) },
    { name: cap1(B.units), num: true, width: Math.max(62, 18 + 7 * B.units.length), cls: "rg4", get: (n) => B.rules[n].cases.length, show: (n) => num(B.rules[n].cases.length) },
    { name: "Followed", title: "Share that followed it", cls: "plot", phone: "p", width: 150, head: `<span>Followed, %</span>${forestAxis(low)}`, get: (n) => share[n], show: plot },
    { name: "Found", title: "Followed, where it was found", num: true, width: 56, cls: "rg2", get: (n) => (B.rules[n].found.n ? B.rules[n].found.obey : null), show: (n) => (B.rules[n].found.n ? pc(B.rules[n].found.obey) : "") },
    { name: "Next", title: "Followed, next period", num: true, width: 50, cls: "rg2", get: (n) => (B.rules[n].later.n ? B.rules[n].later.obey : null), show: (n) => (B.rules[n].later.n ? pc(B.rules[n].later.obey) : "") },
    { name: "Held back", title: "Followed, held back", num: true, width: 54, phone: "b", get: (n) => (B.rules[n].exam.n ? B.rules[n].exam.obey : null), show: (n) => (B.rules[n].exam.n ? `<b>${pc(B.rules[n].exam.obey)}</b>` : `<span class="hint">none</span>`) },
    { name: "By year", width: 78, cls: "rg1", show: (n) => strips[n] },
    { name: "Rule book", title: "In the rule book", width: 100, cls: "rg5", phone: "d", get: (n) => LAWS.indexOf(B.rules[n].law.status), show: (n) => lawState(B.rules[n], SHORT) },
    { name: "Review", width: 94, cls: "rg3", get: (n) => DECISION[mark(B.rules[n]).decision], show: (n) => `<span title="${DECISION[mark(B.rules[n]).decision]}">${decisionState(mark(B.rules[n]))}</span>` },
    { name: "Owner", width: 104, cls: "rg0", get: (n) => mark(B.rules[n]).owner, show: (n) => esc(mark(B.rules[n]).owner) },
  ];
  let g;
  await page.show(() => {
    page.title = "Rules";
    main.innerHTML = frame({
      title: "Rules",
      facts: B.rules.length ? `${num(B.rules.length)} found in ${num(B.cases.length)} ${esc(B.units)}. ${[missing && `${num(missing)} not in the rule book`, against && `${num(against)} contradict ${missing ? "it" : "the rule book"}`, `${num(open)} to review`].filter(Boolean).join(", ")}.` : `None found in ${num(B.cases.length)} ${esc(B.units)}.`,
      tools: B.rules.length ? `<button class="second" id="rcsv">Export</button>` : "",
      body: B.rules.length
        ? split(
            "rules", "cols", "b", 352,
            pane("", `<div id="g" class="register"></div>`, { label: "Rules", fixed: `<div class="barline"><div class="seg" id="which" role="group" aria-label="Show"></div><label class="inline"><span class="vh">Filter by words</span><input type="search" id="rw" placeholder="Filter by words" autocomplete="off"></label>${forestKey(b)}</div>` }),
            `<section class="pane" id="one" aria-label="Chosen rule"></section>`,
            { min: 300, max: 620, label: "Resize the rule panel" },
          )
        : `<div class="blank">${none()}</div>`,
    });
    if (!B.rules.length) return;
    page.later(table);
    page.later(() => {
      const want = +q.get("rule") - 1;
      pick(B.rules[want] ? want : g.all()[0] ?? null, true);
    });
  });

  function table() {
    g = grid($("#g"), {
      cols, rows: [], label: "Rules", size: 200, empty: "No rule matches.", on: (n) => n === S.sel,
      open: (n, byKey) => {
        // On a phone there is no panel. Elsewhere, opening the chosen rule again goes to its page.
        if (phone() || (byKey && n === S.sel)) return void (location.hash = at("rule", n + 1));
        pick(n);
      },
    });
    $("#g").ondblclick = (e) => e.target.closest("tr[data-k]") && S.sel !== null && (location.hash = at("rule", S.sel + 1));
    $("#rw").oninput = (e) => ((S.words = e.target.value.trim().toLowerCase()), list(true));
    $("#rcsv").onclick = exportRules;
    list();
  }
  function list(slides) {
    $("#which").innerHTML = Object.entries(SHOW).map(([k, [label, test]]) => [k, label, B.rules.filter(test).length]).filter(([k, , n]) => n || k === "all" || k === S.which).map(([k, label, n]) => `<button data-w="${k}" aria-pressed="${k === S.which}">${label} ${n}</button>`).join("");
    $$("[data-w]").forEach((x) => (x.onclick = () => {
      S.which = x.dataset.w;
      history.replaceState(null, "", S.which === "all" ? at("rules") : at("rules", S.which));
      list(true);
      $(`[data-w="${S.which}"]`).focus();
      say(`${num(g.all().length)} shown`);
    }));
    const words = S.words.split(/\s+/);
    g.set(B.rules.map((_, n) => n).filter((n) => SHOW[S.which][1](B.rules[n]) && words.every((w) => B.rules[n].text.toLowerCase().includes(w))), slides);
  }
  function pick(n, first) {
    S.sel = n;
    g.redo();
    const el = $("#one");
    if (n === null) return void (el.innerHTML = "");
    const r = B.rules[n];
    el.innerHTML = `<header class="cap"><h2>Rule ${n + 1}</h2><div class="tools"><a class="button small second" href="${at("changes")}?${encodeURIComponent(r.text)}">Test a change to it</a><a class="button small" href="${at("rule", n + 1)}">Open rule</a></div></header><div class="fill"><div class="swap">
      <p class="sentence rule-title">${esc(r.text)}</p>${section("Logic", logic(r), { h: 3 })}${section("Evidence", evidence(r), { h: 3 })}${section("Rule book", clause(r, n), { h: 3 })}${section("Review", review(n), { h: 3 })}</div></div>`;
    if (!first) $(".swap", el).animate({ opacity: [0.25, 1] }, { duration: QUICK, easing: "ease-out" });
    wireReview(n, () => g.redo());
    if (!first) say(`Rule ${n + 1}. ${r.text}`);
  }
}

export function exportRules() {
  const rows = P.book.rules.map((r) => {
    const [yes, n] = followed(r), m = mark(r), { found, since } = record(r);
    return [r.text, r.when.join("; "), r.but.map((b) => b.join("; ")).join(" / "), side(r.win), n, pc(yes / n), found.n ? pc(found.obey) : "", since.n ? pc(since.obey) : "", r.exam.n, r.exam.n ? pc(r.exam.obey) : "", LAW[r.law.status], r.law.quote, r.law.note, DECISION[m.decision], m.owner, m.note];
  });
  download(fileName(P.book.title, "rules"), [["Rule", "Applies when", "Unless", "Result", "Decisions", "Followed", "Followed, where found", "Followed, next period", "Held-back decisions", "Followed, held back", "Rule book", "Passage", "Comparison", "Decision", "Owner", "Note"], ...rows]);
}
