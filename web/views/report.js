import { $, day, esc, main, num, pc } from "../lib.js";
import { DECISION, LAW, P, day2, mark } from "../store.js";
import { exportRules, followed } from "./rules.js";
import { pane } from "../panes.js";

export function report() {
  const B = P.book;
  const e = B.exam;
  main.innerHTML = pane("Report", `<article class="paper"><p class="lead">${esc(B.title)}</p>
    <p>${num(B.cases.length)} ${esc(B.units)}, ${esc(day2(B.seal.from))} to ${esc(day2(B.seal.to))}. ${B.law_name ? `Rule book: ${esc(B.law_name)}. ` : ""}Report made ${day(new Date().toISOString())}.</p>
    <h2>Rules</h2>${B.rules.map(one).join("") || "<p>No rule was strong enough to report.</p>"}
    <h2>Accuracy</h2><p>On the ${num(e.n)} newest ${esc(B.units)}, held back until the rules were fixed, the rules called ${pc(e.rules.right)} correctly (95% range ${pc(e.range[0])} to ${pc(e.range[1])}). Always giving the most common result: ${pc(e.same_answer_every_time)}. Kind of case only: ${pc(e.kind_of_case_only.right)}. Machine learning on every fact: ${pc(e.black_box.right)}.</p>
    <h2>Method</h2><p>${num(B.stats.tried)} combinations of facts were tried. ${num(B.stats.survive_correction)} passed a correction for trying that many, and ${num(B.stats.hold_later)} of those also held in the following period. Near-copies were removed, leaving ${B.rules.length}. ${B.questions.length ? "Facts in written cases were read by a language model that was not shown the results." : ""}</p>
    <h2>Limits</h2><ul class="dots"><li>A rule describes what usually happened. It does not show why, or whether it was right.</li><li>Only facts in the file can be found.</li>${B.questions.length ? "<li>Written facts are as the author of each decision recorded them, which may be affected by the result.</li>" : ""}</ul></article>`, { h: 1, cls: "sheet", tools: `<button class="small" id="csv">Export</button><button class="small" id="print">Print or save as PDF</button>` });
  $("#print").onclick = () => print();
  $("#csv").onclick = exportRules;
}
function one(r, i) {
  const [yes, n] = followed(r);
  const m = mark(r);
  return `<article class="entry"><h3>${i + 1}. ${esc(r.text)}</h3><p>Applies when: ${r.when.map((w) => esc(w.replace(/\.$/, ""))).join("; ")}.</p><p>Followed in ${num(yes)} of ${num(n)} (${pc(yes / n)}). Held back: ${r.exam.n ? `${pc(r.exam.obey)} of ${num(r.exam.n)}` : "no cases"}${r.exam.passed === false ? ", did not hold" : ""}.</p>
    <p>${LAW[r.law.status]}. ${r.law.quote ? `<q>${esc(r.law.quote.replace(/\s+/g, " "))}</q> ` : ""}${esc(r.law.note)}</p><p><b>${DECISION[m.decision]}</b>${m.owner ? `, ${esc(m.owner)}` : ""}${m.note ? `. ${esc(m.note)}` : ""}</p></article>`;
}
