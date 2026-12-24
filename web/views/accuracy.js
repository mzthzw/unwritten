import { $, esc, main, num, panel, pc } from "../lib.js";
import { P, at, day2 } from "../store.js";
import { frame, press } from "../press.js";
import { alone } from "../strip.js";
import { pane, split } from "../panes.js";

export function accuracy(_, part, page) {
  const B = P.book;
  const e = B.exam;
  const items = B.probs.map((p, i) => ({ key: P.held + i, broke: p > 0.5 !== !!B.cases[P.held + i][2] }));
  const wrong = items.filter((x) => x.broke).length;
  const line = (label, right, more, strong) => `<tr><th scope="row">${strong ? `<b>${label}</b>` : label}</th><td><span class="bar" style="background:var(--ink);width:${right * 100}%"></span></td><td class="r">${strong ? `<b>${pc(right)}</b>` : pc(right)}</td><td class="hint">${more}</td></tr>`;
  const table = (rows, first) => `<table class="bars"><thead><tr><th>${first}</th><th>Called correctly</th><th class="r"><span class="vh">Share</span></th><th><span class="vh">Note</span></th></tr></thead><tbody>${rows}</tbody></table>`;
  main.innerHTML = split("accuracy", "cols", 62, pane("Accuracy", `<div class="figure">${frame("p")}<p class="under"><b>${num(items.length - wrong)} of ${num(e.n)} called correctly.</b> Each piece is one held-back ${esc(B.unit)}. The pieces on the line were called wrongly.</p></div><div class="replay" id="replay"></div>
      ${panel("Compared with", table(line("Most common result every time", e.same_answer_every_time, "") + line("Kind of case only", e.kind_of_case_only.right, "") + line("These rules", e.rules.right, `95% range ${pc(e.range[0])} to ${pc(e.range[1])}`, true) + line("Machine learning on every fact", e.black_box.right, "No readable rules"), "Method"), { flush: true })}`, { h: 1, meta: `${num(e.n)} newest ${esc(B.units)}, from ${esc(day2(B.seal.sealed_from))}, held back until the rules were fixed`, tools: `<a class="button small" href="${at("decisions")}?called=wrong">Open the ${num(wrong)} called wrongly</a>` }), pane("The test", `${panel("By how sure the rules were", e.sure.length ? `<table><thead><tr><th>At least</th><th class="r">Correct</th><th class="r">Decisions</th></tr></thead><tbody>${e.sure.map((s) => `<tr><td>${Math.round(s.at_least * 100)} in 100</td><td class="r"><b>${pc(s.right)}</b></td><td class="r">${num(s.n)}</td></tr>`).join("")}</tbody></table>` : `<p class="empty">No case reached 60 in 100.</p>`, { flush: true })}
      ${panel("How the test was run", `<dl class="props"><dt>Rules found on</dt><dd>${num(B.seal.find)} oldest</dd><dt>Chosen on</dt><dd>${num(B.seal.choose)} after those</dd><dt>Tested on</dt><dd>${num(B.seal.sealed)} newest, once</dd><dt>Rules fixed</dt><dd>${esc(e.frozen_at.replace("T", ", "))}</dd></dl><h4>Fingerprint of the rules</h4><p style="overflow-wrap:anywhere"><small>${esc(e.rules_sha256)}</small></p><h4>Fingerprint of the held-back results</h4><p style="overflow-wrap:anywhere"><small>${esc(B.seal.answers_sha256)}</small></p>`)}`));
  const strip = alone($("#replay"), items.map((x) => ({ at: P.line.place[x.key], odd: x.broke })), [P.line.held, P.line.order.length]);
  const letters = press($(".press"), pc(e.rules.right), items, { ratio: 0.82, spoken: `Accuracy ${pc(e.rules.right)}` });
  page.redo = () => (strip(), letters.redo());
}
