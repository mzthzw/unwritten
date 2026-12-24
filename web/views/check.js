import { $, $$, act, api, esc, main, many, num, panel } from "../lib.js";
import { P, Side, at, field, side, state } from "../store.js";
import { applies, score } from "../score.js";
import { caseGrid } from "../cases.js";
import { frame, press } from "../press.js";
import { pane, split } from "../panes.js";

export function check(_, part, page) {
  const B = P.book;
  const used = B.names.filter((n) => B.choices[n].length);
  const values = (n) => B.choices[n].filter((v) => v !== "Other" && v !== "Not Applicable").sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  main.innerHTML = split("check", "cols", 44, pane("Check a case", `
    ${panel("Describe the case", `<form id="d"><label class="vh" for="words">Description</label><textarea id="words" rows="4" maxlength="6000"></textarea><div class="turn"><button ${P.model ? "" : "disabled"}>Fill in the facts</button><p class="status" role="status">${P.model ? "" : "Needs a language model."}</p></div></form>`)}
    ${panel("Facts", `<form id="c"><div class="pair-of">${used.map((n, i) => `<label class="f">${esc(n)}<select name="f${i}"><option value="">Not given</option>${values(n).map((v) => `<option>${esc(v)}</option>`).join("")}</select></label>`).join("")}</div>
      ${B.questions.length ? `<fieldset style="margin-top:14px"><legend class="vh">Facts from the text</legend>${B.questions.map((q, i) => `<div class="ask"><label for="q${i}">${esc(q.q)}</label><select id="q${i}" data-q="${esc(q.id)}"><option value="">Not given</option><option>Yes</option><option>No</option></select></div>`).join("")}</fieldset>` : ""}</form>`, { tools: `<button type="reset" form="c" class="small">Clear</button>` })}`, { h: 1 }), pane("Usual result", `<div class="figure">${frame("p")}<div class="under" id="ans" aria-live="polite"></div></div>${panel("Rules that apply", "", { id: "hit", flush: true })}${panel("Most similar decisions", `<div id="g"></div>`, { flush: true })}`));
  const f = $("#c");
  let last = "";
  const table = caseGrid($("#g"), [], { most: 3, size: 10, empty: "No facts given yet." });
  const go = () => {
    const F = {}, yes = [], no = [];
    used.forEach((n, i) => f.elements[`f${i}`].value && (F[n] = f.elements[`f${i}`].value));
    $$("[data-q]", f).forEach((s) => s.value && (s.value === "Yes" ? yes : no).push(s.dataset.q));
    const given = score(B.scorer, F, yes, no);
    const hit = B.rules.map((x, i) => ({ x, i })).filter(({ x }) => applies(x, given.has));
    const any = given.has.size > 0;
    const near = any ? like(F, hit.map((h) => h.x)) : [];
    const r = any ? average(F, yes, no, near) : given;
    const win = r.p >= 0.5;
    const keys = any ? near : B.cases.map((_, i) => i).filter((i) => i % Math.ceil(B.cases.length / 400) === 0);
    const items = keys.map((i) => ({ key: i, broke: any && !!B.cases[i][2] !== win }));
    const text = any ? Side(win).replace(/^Decided for/, "For") : "No facts yet";
    const sign = text + keys.join();
    if (sign !== last) {
      last = sign;
      page.redo = press($(".press"), text, items).redo;
    }
    const chance = (p) => Math.round((win ? p : 1 - p) * 100);
    $("#ans").innerHTML = any
      ? `<p><b>${chance(r.p)} in 100 like this ${/^(for|against)\b/.test(side(win)) ? "went" : "were"} ${esc(side(win))}.</b> Kind of case alone: ${chance(r.from)} in 100. Each piece is one of the ${items.length} most similar ${esc(B.units)}; the ${num(items.filter((x) => x.broke).length)} on the line went the other way.${r.open.length ? ` Not given, so averaged over similar ${esc(B.units)}: ${esc(r.open.join(", "))}.` : ""}</p>`
      : `<p>Describe the case, or choose its facts.</p>`;
    const row = (x, i, mark) => `<li><a href="${at("rule", i + 1)}">${esc(x.text)}</a>${mark}</li>`;
    const rows = !any ? [] : [
      ...hit.map(({ x, i }) => row(x, i, state(x.win === win ? "full" : "bad", x.win === win ? "Same result" : "Opposite result"))),
      ...B.rules.flatMap((x, i) => {
        const open = applies(x, given.has) ? [] : waiting(x, F, given.has);
        return open.length ? [row(x, i, state("off", `Depends on ${esc(open.join(" and "))}`))] : [];
      }),
    ];
    $("#hit .flush").innerHTML = rows.length ? `<ul class="rows">${rows.join("")}</ul>` : `<p class="empty">None.</p>`;
    table.set(any ? keys : []);
  };
  f.onchange = go;
  f.onsubmit = (e) => e.preventDefault();
  f.onreset = () => setTimeout(go);
  $("#d").onsubmit = (e) => {
    e.preventDefault();
    act($("#d button"), $("#d .status"), async (s) => {
      s.textContent = "Reading";
      const got = await api(`/api/project/${P.id}/describe`, { text: $("#words").value });
      used.forEach((n, i) => (f.elements[`f${i}`].value = got.fields[n] ?? ""));
      $$("[data-q]", f).forEach((q) => (q.value = got.yes.includes(q.dataset.q) ? "Yes" : got.no.includes(q.dataset.q) ? "No" : ""));
      const n = Object.keys(got.fields).length + got.yes.length + got.no.length;
      s.textContent = n ? `${many(n, "fact")} filled in. Check them below.` : "No facts this project uses were found in that description.";
      go();
    });
  };
  go();
}
/** The score with every column that was not given filled in, in turn, from the most similar decisions. */
function average(F, yes, no, near) {
  const B = P.book;
  const open = B.names.filter((n) => B.choices[n].length && !(n in F));
  if (!open.length) return { ...score(B.scorer, F, yes, no), open };
  const all = near.map((i) => score(B.scorer, { ...Object.fromEntries(open.map((n) => [n, field(B.cases[i], n)])), ...F }, yes, no));
  const mean = (k) => all.reduce((s, x) => s + x[k], 0) / all.length;
  return { p: mean("p"), from: mean("from"), open };
}
/** The columns a rule still needs, when everything given so far fits it. */
function waiting(rule, F, has) {
  const left = (rule.all || rule.conds).filter((c) => !has.has(c));
  const names = left.map((c) => P.book.names.find((n) => c.startsWith(`${n}=`)));
  return left.length < (rule.all || rule.conds).length && names.every((n) => n && !(n in F)) ? names : [];
}
function like(F, hit, n = 100) {
  const B = P.book;
  const cols = Object.entries(F).map(([k, v]) => {
    const c = B.names.indexOf(k), x = B.vocab[k].indexOf(v);
    return [c, x, 1 + Math.log(B.cases.length / (1 + B.cases.reduce((s, y) => s + (y[4][c] === x), 0)))];
  });
  const S = new Float32Array(B.cases.length);
  B.cases.forEach((c, i) => {
    for (const [a, v, w] of cols) if (c[4][a] === v) S[i] += w;
    S[i] += +c[1].slice(0, 4) / 1e5; // newer first when equal
  });
  hit.forEach((r) => r.cases.forEach((i) => (S[i] += 2.5)));
  return [...S.keys()].sort((a, b) => S[b] - S[a]).slice(0, n);
}
