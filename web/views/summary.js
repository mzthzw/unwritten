// What the filters leave, shown beside the table while no decision is open: results, the held-back test and the rules at work.
import { $, $$, esc, num, pc } from "../lib.js";
import { P, at, cap1, result, side } from "../store.js";
import { state } from "../icons.js";
import { roll } from "../motion.js";

const whole = (v) => num(Math.round(v));
/** Builds the panel once and returns a function that moves its figures to a new list of decisions. */
export function summary(el) {
  const B = P.book, all = P.wins / B.cases.length, rules = B.rules.length;
  const line = (w) => `<tr><th scope="row">${result(w)}</th><td class="r" data-n="${w}"></td><td class="r"><b data-s="${w}"></b></td></tr><tr class="under"><td colspan="3"><span class="sbar ${w ? "one" : "two"}"><i data-b="${w}"></i><b style="left:${(w ? all : 1 - all) * 100}%"></b></span></td></tr>`;
  const held = P.held >= 0 && B.probs.length;
  el.innerHTML = `<header class="cap"><h2>Summary</h2><span class="meta">Choose a ${esc(B.unit)} to read it here</span></header><div class="fill"><div class="sum">
    <table class="mini res"><caption class="vh">Results</caption><colgroup><col><col style="width:64px"><col style="width:52px"></colgroup><thead><tr><th scope="col">Result</th><th scope="col" class="r">${esc(cap1(B.units))}</th><th scope="col" class="r">Share</th></tr></thead><tbody>${line(1)}${line(0)}</tbody></table>
    <p class="hint">Upright mark: the share for all ${num(B.cases.length)}, ${pc(all)} ${esc(side(1))}.</p>
    ${held ? `<h3>Held-back test</h3><p id="tested"></p>` : ""}
    ${rules ? `<h3>Rules that apply</h3><table class="mini rulelist"><colgroup><col style="width:24px"><col><col style="width:60px"><col style="width:66px"></colgroup><thead><tr><th scope="col"><span class="vh">Number</span></th><th scope="col">Rule</th><th scope="col" class="r">Applies</th><th scope="col" class="r">Followed</th></tr></thead><tbody>${B.rules.map((r, n) => `<tr><td class="hint">${n + 1}</td><th scope="row"><a href="${at("rule", n + 1)}" title="${esc(r.text)}">${esc(r.text)}</a></th><td class="r"></td><td class="r"></td></tr>`).join("")}</tbody></table>` : ""}</div></div>`;
  const q = (s) => $(s, el);
  const rows = $$(".rulelist tbody tr", el).map((tr) => ({ tr, n: tr.children[2], s: tr.children[3] }));
  return (list) => {
    let won = 0, right = 0, tested = 0;
    const applies = new Int32Array(rules), odd = new Int32Array(rules);
    for (const i of list) {
      won += B.cases[i][2];
      if (held && i >= P.held) tested++, (right += B.probs[i - P.held] > 0.5 === !!B.cases[i][2]);
      for (const n of P.cover[i].rules) applies[n]++;
      for (const n of P.cover[i].broke) odd[n]++;
    }
    for (const w of [0, 1]) {
      const k = w ? won : list.length - won, s = list.length ? k / list.length : 0;
      roll(q(`[data-n="${w}"]`), k, whole);
      roll(q(`b[data-s="${w}"]`), list.length ? s : null, pc);
      q(`[data-b="${w}"]`).style.transform = `scaleX(${s})`;
    }
    if (held) q("#tested").innerHTML = tested ? state(right / tested >= 0.5 ? "ok" : "bad", `${num(right)} of ${num(tested)} called correctly, ${pc(right / tested)}`) : `<span class="hint">None of these was held back.</span>`;
    rows.forEach((r, n) => {
      r.tr.classList.toggle("nil", !applies[n]);
      roll(r.n, applies[n], whole);
      roll(r.s, applies[n] ? 1 - odd[n] / applies[n] : null, pc);
    });
  };
}
