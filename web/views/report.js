// The report: what was found, how it was tested and what has been decided about it, laid out to be printed.
import { $, $$, api, calm, day, esc, main, num, page as frame, pc } from "../lib.js";
import { DECISION, LAW, P, cap1, day2, followed, mark, result, side } from "../store.js";
import { pane, split } from "../panes.js";
import { methods } from "../tested.js";
import { exportRules } from "./rules.js";
import { recordTabs } from "./records.js";

const range = (r) => `${pc(r[0])} to ${pc(r[1])}`;
const row = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
const outOf = (k, n) => (k === n ? `all ${num(n)}` : `${num(k)} of the ${num(n)}`);
const heldBack = (r) => (r.exam.n ? `${pc(r.exam.obey)} of ${num(r.exam.n)}` : "none");
const wasTested = (r) => r.exam.passed !== null && r.exam.passed !== undefined;

function summary(B) {
  const e = B.exam, by = (k) => B.rules.filter((r) => r.law.status === k).length, tested = B.rules.filter(wasTested), open = B.rules.filter((r) => !mark(r).decision).length;
  const compared = B.rules.length - by("unchecked");
  return `<dl class="plain">
    ${row("Rules found", num(B.rules.length))}
    ${compared ? row("Compared with the rule book", ["written", "partly", "silent", "against"].filter(by).map((k) => `${num(by(k))} ${LAW[k].toLowerCase().replace("contradicts", by(k) === 1 ? "contradicts" : "contradict")}`).join(", ")) : ""}
    ${tested.length ? row(`Held on the newest ${esc(B.units)}`, `${cap1(outOf(tested.filter((r) => r.exam.passed).length, tested.length))} with enough ${esc(B.units)} to tell`) : ""}
    ${row("Called correctly", `${pc(e.rules.right)} of ${num(e.n)} held-back ${esc(B.units)}, 95% range ${range(e.range)}`)}
    ${row("Reviewed", `${num(B.rules.length - open)} of ${num(B.rules.length)}`)}</dl>`;
}
function glance(B) {
  return `<table class="ptable"><thead><tr><th scope="col">No.</th><th scope="col">Rule</th><th scope="col" class="x">Result</th><th scope="col" class="r x">Applies to</th><th scope="col" class="r">Followed</th><th scope="col" class="r x">Held back</th><th scope="col" class="x">Rule book</th><th scope="col" class="x">Decision</th></tr></thead><tbody>${B.rules.map((r, i) => {
    const [yes, n] = followed(r);
    return `<tr><td>${i + 1}</td><td>${esc(r.text)}</td><td class="x">${esc(cap1(side(r.win)))}</td><td class="r x">${num(n)}</td><td class="r">${pc(yes / n)}</td><td class="r x">${r.exam.n ? pc(r.exam.obey) : "none"}${r.exam.passed === false ? "*" : ""}</td><td class="x">${LAW[r.law.status]}</td><td class="x">${DECISION[mark(r).decision]}</td></tr>`;
  }).join("")}</tbody></table>${B.rules.some((r) => r.exam.passed === false) ? `<p class="hint">* Did not hold on the held-back ${esc(B.units)}.</p>` : ""}`;
}
function entry(r, i) {
  const [yes, n] = followed(r), m = mark(r), stop = (s) => s.replace(/\.$/, "");
  return `<article class="entry"><h4>${i + 1}. ${esc(r.text)}</h4><dl class="plain">
    ${row("Applies when", `${r.when.map((w) => esc(stop(w))).join("; ")}.`)}
    ${r.but.length ? row("Except when", `${r.but.map((b) => esc(b.map(stop).join(" and "))).join("; or ")}.`) : ""}
    ${row("Result", result(r.win))}
    ${row("Followed", `${num(yes)} of ${num(n)} (${pc(yes / n)}). Held back: ${heldBack(r)}${r.exam.passed === false ? ", did not hold" : ""}.`)}
    ${row("Rule book", `${LAW[r.law.status]}.${r.law.note ? ` ${esc(r.law.note)}` : ""}${r.law.quote ? `<q class="quoted">${esc(r.law.quote.replace(/\s+/g, " "))}</q>` : ""}`)}
    ${row("Decision", `${DECISION[m.decision]}${m.owner ? `, ${esc(m.owner)}` : ""}.${m.note ? ` ${esc(m.note)}` : ""}`)}</dl></article>`;
}
function test(B) {
  const e = B.exam, weak = e.range[0] <= e.kind_of_case_only.right;
  return `<p>On the ${num(e.n)} newest ${esc(B.units)}, held back until the rules were fixed, the rules called ${pc(e.rules.right)} correctly.${weak ? ` That is no better than the kind of case alone, so the rules should be treated as leads.` : ""}</p>
    <table class="ptable"><thead><tr><th scope="col">Method</th><th scope="col" class="r">Correct</th><th scope="col" class="r">95% range</th></tr></thead><tbody>${methods(e).map((x) => `<tr ${x.own ? 'class="strong"' : ""}><td>${x.name}</td><td class="r">${pc(x.right)}</td><td class="r">${range(x.range)}</td></tr>`).join("")}</tbody></table>
    ${e.sure.length ? `<table class="ptable"><thead><tr><th scope="col">How sure the rules were</th><th scope="col" class="r">Correct</th><th scope="col" class="r">${esc(cap1(B.units))}</th></tr></thead><tbody>${e.sure.map((s) => `<tr><td>At least ${Math.round(s.at_least * 100)}%</td><td class="r">${pc(s.right)}</td><td class="r">${num(s.n)}</td></tr>`).join("")}</tbody></table>` : ""}`;
}
const tried = (all) => `<table class="ptable"><thead><tr><th scope="col">Change</th><th scope="col" class="r x">Covered</th><th scope="col" class="r">Would change</th><th scope="col">Status</th><th scope="col" class="x">Owner</th></tr></thead><tbody>${all.map((c) => `<tr><td>${esc(c.text)}</td><td class="r x">${num(c.covered)}</td><td class="r">${num(c.different)}</td><td>${esc(c.status || "Draft")}</td><td class="x">${esc(c.owner) || "None"}</td></tr>`).join("")}</tbody></table>`;
function method(B) {
  const s = B.stats, read = B.questions.length;
  return `<p>${num(s.tried)} combinations of facts were tried. ${num(s.survive_correction)} passed a correction for trying that many, and ${num(s.hold_later)} of those also held in the following period. Near-copies were removed, leaving ${num(B.rules.length)}.${read ? " Facts in written cases were read by a language model that was not shown the results." : ""}</p>
    <dl class="plain">${row("Rules found on", `${num(B.seal.find)} oldest ${esc(B.units)}`)}${row("Chosen on", `${num(B.seal.choose)} after those`)}${row("Tested on", `${num(B.seal.sealed)} newest, once`)}${row("Rules fixed", `${esc(day(B.exam.frozen_at))}, ${esc(B.exam.frozen_at.slice(11, 16))}`)}${row("Fingerprint of the rules", `<span class="print">${esc(B.exam.rules_sha256)}</span>`)}${row("Fingerprint of the held-back results", `<span class="print">${esc(B.seal.answers_sha256)}</span>`)}</dl>`;
}
const limits = (B) => `<ul class="dots"><li>A rule describes what usually happened. It does not show why, or whether it was right.</li><li>Only facts in the file can be found.</li>${B.questions.length ? "<li>Written facts are as the author of each decision recorded them, which may be affected by the result.</li>" : ""}</ul>`;

export async function report(_, part, page) {
  const B = P.book, all = await api(`/api/project/${P.id}/changes`), none = "<p>No rule was strong enough to report.</p>",
    read = Math.max(B.cases.length, B.seal.find + B.seal.choose + B.seal.sealed);
  const parts = [
    ["Summary", () => summary(B)], ["Rules", () => (B.rules.length ? glance(B) : none)], B.rules.length && ["Each rule in full", () => B.rules.map(entry).join("")], [`Test on held-back ${esc(B.units)}`, () => test(B)],
    all.length && ["Changes tested", () => tried(all)], ["Method", () => method(B)], ["Limits", () => limits(B)],
  ].filter(Boolean);
  await page.show(() => {
    main.innerHTML = frame({
      title: "Report",
      facts: `${esc(B.title)}, as it stands on ${day(new Date().toISOString())}.`,
      tools: `<button class="second" id="csv">Export rules</button><button class="main" id="print">Print or save as PDF</button>`,
      tabs: recordTabs("report"),
      cls: "reporting",
      body: split("report", "cols", "a", 240,
        pane("Contents", `<ol class="toc">${parts.map(([name], i) => `<li><button data-to="${i}"><span class="no">${i + 1}</span>${name}</button></li>`).join("")}</ol>`, { cls: "nophone" }),
        `<section class="pane desk" aria-label="Report"><div class="fill"><div class="paper"><header><p class="of">${esc(B.title)}</p><h2>Rules found in past ${esc(B.units)}</h2><dl class="plain">
          ${row(cap1(B.units), `${num(read)}, ${esc(day2(B.seal.from))} to ${esc(day2(B.seal.to))}`)}${read > B.cases.length ? row("Kept to look through", `${num(B.cases.length)}, ${esc(day2(P.dates[0]))} to ${esc(day2(P.dates[1]))}`) : ""}${B.law_name ? row("Rule book", esc(B.law_name)) : ""}${row("Report made", day(new Date().toISOString()))}</dl></header>
          ${parts.map(([name, draw], i) => `<section data-s="${i}"><h3><span class="no">${i + 1}</span>${name}</h3><div class="body">${i < 2 ? draw() : ""}</div></section>`).join("")}</div></div></section>`,
        { min: 180, max: 360, label: "Resize the contents" }),
    });
    // What is in view first is there at once. The rest follows below it, one part in each frame.
    parts.forEach(([, draw], i) => i < 2 || page.later(() => ($(`[data-s="${i}"] .body`).innerHTML = draw())));
    $$("[data-to]").forEach((b) => (b.onclick = () => $(`[data-s="${b.dataset.to}"]`).scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "start" })));
    $("#print").onclick = () => print();
    $("#csv").onclick = exportRules;
  });
}
