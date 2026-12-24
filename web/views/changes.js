import { $, act, api, cap, day, download, esc, fileName, job, main, num, panel, twice } from "../lib.js";
import { P, at, brief, field, side, state, yearOf } from "../store.js";
import { pane, split } from "../panes.js";
import { alone } from "../strip.js";
import { caseGrid } from "../cases.js";
import { openCase } from "../case.js";
import { frame, press } from "../press.js";

const STATUS = ["Draft", "Proposed", "Approved", "Rejected"];
const mark = (s) => state({ Draft: "off", Proposed: "half", Approved: "full", Rejected: "none" }[s], s);
// How the change met each past decision.
const SAME = 1, DIFFERENT = 2, UNKNOWN = 3, NOT_READ = 4;

/** Every tested change on the left with the form for a new one; the open change on the right. */
export async function changes(name, id, page, query) {
  const base = `/api/project/${P.id}/changes`;
  const [all, c] = await Promise.all([api(base), name === "change" ? api(`${base}/${id}`) : null]);
  const list = `<form id="f" class="in"><label class="f">Change to test<textarea id="t" rows="4" maxlength="1000">${esc(query)}</textarea></label>
      <p class="hint">One rule in a sentence: who it covers and what the result should be.</p>
      <div class="turn"><button ${P.model ? "" : "disabled"}>Test</button><p class="status" role="status">${P.model ? "" : "Needs a language model. Sign in to Claude Code or set up the API, then restart the program."}</p></div></form>
    <ul class="index">${all.map((x) => `<li><a href="${at("change", x.id)}" class="${x.id === id ? "on" : ""}" ${x.id === id ? 'aria-current="true"' : ""}><span>${esc(x.text)}</span><span class="hint">${num(x.different)} of ${num(x.covered)} would differ</span>${mark(x.status || "Draft")}</a></li>`).join("")}</ul>`;
  const left = pane("Changes", list, { h: 1, cls: c ? "list after" : "list", meta: `${all.length} tested` });
  main.innerHTML = split("changes", "cols", 24, left, c ? detail(c) : pane("Result", `<div class="in"><p>${all.length ? "Choose a change, or test a new one." : "Nothing tested yet."}</p></div>`));
  $("#f").onsubmit = (e) => {
    e.preventDefault();
    act($("#f button"), $("#f .status"), async (s) => {
      const pid = P.id;
      const made = await job(`/api/project/${pid}/change`, { text: $("#t").value }, s);
      if (P.id === pid) location.hash = at("change", made);
    });
  };
  if (c) wire(c, id, page);
}
const sort = (c) => {
  const pick = (...k) => c.states.map((s, i) => [s, i]).filter(([s]) => k.includes(s)).map(([, i]) => i);
  return { covered: pick(SAME, DIFFERENT), differ: pick(DIFFERENT), unknown: pick(UNKNOWN).length, inside: pick(0, SAME, DIFFERENT, UNKNOWN) };
};
function detail(c) {
  const B = P.book;
  const { covered, differ, unknown, inside } = sort(c);
  const won = inside.reduce((n, i) => n + B.cases[i][2], 0);
  const want = c.result === "yes";
  const after = won + (want ? differ.length : -differ.length);
  const group = (g) => `<ul class="dots">${g.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
  const rate = (n) => `${((n / inside.length) * 100).toFixed(1)}%`;
  const period = inside.length < c.states.length ? `${yearOf(B.cases[inside[0]])} on` : "All";
  return split(
    "change", "cols", 68,
    pane(esc(c.text), `<div class="replay" id="replay"></div>${frame("p")}<p class="under"><b>${num(differ.length)} of ${num(covered.length)} covered ${esc(B.units)} would be different.</b> The pieces on the line went ${esc(side(!want))} and would go ${esc(side(want))}. The rest already did.</p>
      ${panel("Clause", "", { id: "clause" })}${panel("Who it affects", "", { id: "who", flush: true })}${panel(`Decisions that would differ (${num(differ.length)})`, `<div id="g"></div>`, { flush: true })}`, { tools: `<button class="small" id="csv">Export</button>` }),
    pane("Record", `${panel("Review", `<form id="rev"><label class="f">Status<select id="st">${STATUS.map((s) => `<option ${s === (c.status || "Draft") ? "selected" : ""}>${s}</option>`).join("")}</select></label><label class="f">Owner<input type="text" id="own" maxlength="80" value="${esc(c.owner)}"></label><label class="f">Note<textarea id="note" rows="2" maxlength="1000">${esc(c.note)}</textarea></label><div class="turn"><button>Save</button><p class="status" role="status"></p></div></form>`)}
      ${panel("Impact", `<dl class="figs"><dt>${esc(cap(B.won))} now</dt><dd>${rate(won)}</dd><dd></dd><dt>With the change</dt><dd>${rate(after)}</dd><dd></dd><dt>Covered</dt><dd>${num(covered.length)}</dd><dd></dd><dt>Would differ</dt><dd>${num(differ.length)}</dd><dd></dd>${unknown ? `<dt>Not enough recorded to tell</dt><dd>${num(unknown)}</dd><dd></dd>` : ""}<dt>Decisions compared</dt><dd>${num(inside.length)}</dd><dd>${period}</dd></dl>`)}
      ${panel("Tested as", `<p>${esc(c.restated)}</p><h4>Covers</h4>${c.when.map(group).join("<p>or</p>")}${c.unless.length ? `<h4>Except</h4>${c.unless.map(group).join("<p>or</p>")}` : ""}${c.new_facts.length ? `<h4>Read from the text</h4>${group(c.new_facts.map((q) => q.q))}<p class="hint">Not recorded in the project, so read from the ${num(c.read)} ${c.read >= 800 ? "newest " : ""}${esc(B.units)} it could apply to, results hidden. Where the text does not mention something, the answer is no.</p>` : ""}${c.settled?.length ? `<h4>Taken from a column</h4>${group(c.settled.map((s) => `${s.q} ${s.answer}, where ${s.column} is ${s.value} (${num(s.n)})`))}<p class="hint">The text did not say. Every ${esc(B.unit)} that did say agreed.</p>` : ""}`)}
      ${panel("Delete", `<div class="turn"><button class="second" id="del">Delete this change</button><p class="status" id="ds" role="status"></p></div>`)}`, { meta: `Tested ${day(c.created)}` }),
  );
}
function wire(c, id, page) {
  const B = P.book;
  const { covered, differ, inside } = sort(c);
  const want = c.result === "yes";
  const text = c.text.length <= 110 ? c.text : c.restated.length <= 110 ? c.restated : `${num(differ.length)} would differ`;
  page.title = c.text.length > 90 ? `${c.text.slice(0, 88).trim()}…` : c.text;
  const strip = alone($("#replay"), covered.map((i) => ({ at: P.line.place[i], odd: c.states[i] === DIFFERENT })), [Math.min(...inside.map((i) => P.line.place[i])), P.line.order.length]);
  const letters = press($(".press"), text, covered.map((i) => ({ key: i, broke: c.states[i] === DIFFERENT })));
  page.redo = () => (strip(), letters.redo());
  caseGrid($("#g"), [...differ].reverse(), { most: 4, size: 15, odd: () => true, empty: "None. Past decisions already follow this." });
  $("#csv").onclick = () => download(fileName(B.title, "change"), [["Reference", "Date", ...B.names, "Result", "With the change"], ...covered.map((i) => [B.cases[i][0], B.cases[i][1], ...B.names.map((n) => field(B.cases[i], n)), side(B.cases[i][2]), side(want)])]);
  twice($("#del"), () => act($("#del"), $("#ds"), async () => (await api(`/api/project/${P.id}/changes/${id}/delete`, {}), (location.hash = at("changes")))));
  $("#rev").onsubmit = (e) => {
    e.preventDefault();
    act($("#rev button"), $("#rev .status"), async (s) => {
      await api(`/api/project/${P.id}/changes/${id}/status`, { status: $("#st").value, owner: $("#own").value, note: $("#note").value });
      s.textContent = "Saved";
      const st = $(".index .on .st");
      if (st) st.outerHTML = mark($("#st").value);
    });
  };
  who(c, covered);
  clause(c, id);
}

function who(c, covered) {
  const B = P.book;
  const names = ["Year", ...B.names.filter((n) => B.choices[n].length)];
  const draw = (name) => {
    const sum = {};
    covered.forEach((i) => {
      const k = name === "Year" ? yearOf(B.cases[i]) : field(B.cases[i], name) || "Not recorded";
      const s = (sum[k] ??= [0, 0]);
      s[0] += c.states[i] === DIFFERENT;
      s[1]++;
    });
    const rows = Object.entries(sum).sort(name === "Year" ? (a, b) => (a[0] < b[0] ? -1 : 1) : (a, b) => b[1][0] - a[1][0]);
    $("#who tbody").innerHTML = rows.slice(0, 12).map(([k, [d, n]]) => `<tr><th scope="row">${esc(k)}</th><td class="opt"><span class="bar" style="width:${(d / n) * 100}%"></span></td><td class="r">${num(d)}</td><td class="r hint">of ${num(n)}</td></tr>`).join("");
  };
  $("#who .tools").innerHTML = `<label>Group by <select id="by" style="width:auto">${names.map((n) => `<option>${esc(n)}</option>`).join("")}</select></label>`;
  $("#who .flush").innerHTML = `<div class="scroll"><table class="bars"><thead><tr><th>Group</th><th class="opt">Share that would differ</th><th class="r">Would differ</th><th class="r">Covered</th></tr></thead><tbody></tbody></table></div>`;
  $("#by").onchange = (e) => draw(e.target.value);
  $("#by").value = names[1] || "Year";
  draw($("#by").value);
}

function clause(c, id) {
  const el = $("#clause");
  const d = c.draft;
  $(".tools", el).innerHTML = `<p class="status" role="status"></p>${d ? `<button class="small" id="copy">Copy</button>` : ""}<button class="small" id="w" ${P.model ? "" : "disabled"}>${d ? "Write again" : "Write the clause"}</button>`;
  const said = { yes: "applies", no: "does not apply", unclear: "unclear" };
  $(".in", el).innerHTML = !d
    ? `<p>Drafts wording in the style of the rule book, then gives only that wording to a second reader and counts how often it applies it the way it was tested.</p>`
    : `<p class="clause">${esc(d.clause)}</p>${d.after ? `<p class="hint">Goes after: <q>${esc(d.after)}</q></p>` : ""}
      <h4>Second reader</h4><p>Given only this clause, it matched the tested change on ${num(d.same)} of ${num(d.applied)} cases.</p>
      ${d.differ.length ? `<ul class="rows">${d.differ.slice(0, 8).map((x) => `<li><span><button class="link" data-c="${x.case}">${esc(brief(P.book.cases[x.case], 5))}</button><br><span class="hint">Tested: ${x.tested ? "applies" : "does not apply"}. Reader: ${said[x.read] || "unclear"}. ${esc(x.why)}</span></span></li>`).join("")}</ul>` : ""}
      ${d.conflicts.length ? `<h4>Conflicts with the rule book</h4><ul class="rows">${d.conflicts.map((x) => `<li><span><q>${esc(x.quote)}</q><br>${esc(x.why)}</span></li>`).join("")}</ul>` : ""}
      ${d.undefined.length ? `<h4>Terms to define</h4><ul class="dots">${d.undefined.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}`;
  if (d)
    $("#copy").onclick = async (e) => {
      await navigator.clipboard.writeText(d.clause);
      e.target.textContent = "Copied";
    };
  el.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => openCase(+b.dataset.c)));
  $("#w").onclick = () =>
    act($("#w"), $(".status", el), async (s) => {
      const pid = P.id;
      await job(`/api/project/${pid}/changes/${id}/draft`, {}, s);
      const next = await api(`/api/project/${pid}/changes/${id}`);
      if (el.isConnected) clause(next, id);
    });
}
