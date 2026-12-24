// One decision in full: in the reading pane when there is one, otherwise in a drawer.
import { $, $$, esc } from "./lib.js";
import { P, Side, at, called, field, full, state } from "./store.js";

const box = $("#case");
const PARTS = /(?=Nature of Statutory|Findings\s*:|Final Result\s*:|Credentials\/Qual)/;
let turn = 0;
/** The workstation's reading pane, unless the screen is too narrow for one. */
const pane = () => (matchMedia("(min-width: 821px)").matches ? $("#reader") : null);

export async function openCase(i, list = []) {
  const mine = ++turn;
  const B = P.book;
  const c = B.cases[i];
  P.now = i;
  let t;
  try {
    t = await full(i);
  } catch {
    t = { text: "The text of this decision could not be loaded.", yes: [], no: [] };
  }
  if (mine !== turn) return;
  const host = pane();
  const n = list.indexOf(i);
  const go = (to, label) => `<button class="small" ${to === undefined ? "disabled" : `data-go="${to}"`}>${label}</button>`;
  const rows = B.names.map((name) => [name, field(c, name)]).filter(([, v]) => v);
  const facts = [...t.yes.map((id) => [id, "Yes"]), ...t.no.map((id) => [id, "No"])].map(([id, a]) => [B.questions.find((q) => q.id === id)?.q, a]).filter(([q]) => q);
  const { rules, broke } = P.cover[i];
  const call = called(i);
  const html = `<header><h2 id="case-h">${esc(c[0])}</h2><div class="tools">${list.length > 1 ? go(n > 0 ? list[n - 1] : undefined, "Previous") + go(list[n + 1], "Next") : ""}${host ? `<button class="small" data-back>${P.rule == null ? "Close" : `Rule ${P.rule + 1}`}</button>` : `<button class="small" data-x>Close</button>`}</div></header>
    <div class="fill"><div class="record"><div><dl class="props"><dt>Result</dt><dd>${state(c[2] ? "full" : "none", esc(Side(c[2])))}</dd><dt>Date</dt><dd>${esc(c[1])}</dd>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}${call === null ? "" : `<dt>Held-back test</dt><dd>${call ? "Called correctly" : "Called wrongly"}</dd>`}</dl>
    <h3>Rules that apply</h3>${rules.length ? `<ul class="rows">${rules.map((r) => `<li><a href="${at("rule", r + 1)}">${esc(B.rules[r].text)}</a>${broke.includes(r) ? state("bad", "Broke it") : state("full", "Followed it")}</li>`).join("")}</ul>` : `<p class="hint">None.</p>`}
    ${facts.length ? `<h3>Facts read from the text, result hidden</h3><ul class="rows">${facts.map(([q, a]) => `<li><span>${esc(q)}</span><b>${a}</b></li>`).join("")}</ul>` : ""}</div>
    <div>${t.text ? `<div class="text">${t.text.split(PARTS).map((p) => `<p>${esc(p)}</p>`).join("")}</div>` : `<p class="hint">This decision has no text.</p>`}</div></div></div>`;
  const el = host || box;
  el.innerHTML = html;
  $$("[data-go]", el).forEach(
    (b) =>
      (b.onclick = async () => {
        const label = b.textContent;
        await openCase(+b.dataset.go, list);
        $$("[data-go]", el).find((x) => x.textContent === label)?.focus();
        dispatchEvent(new Event("opened"));
      }),
  );
  if (host) {
    const back = $("[data-back]", el);
    if (back) back.onclick = () => dispatchEvent(new Event("back"));
    return;
  }
  $("[data-x]", box).onclick = () => box.close();
  if (!box.open) box.showModal();
  $("[data-x]", box).focus();
}
export const shutCase = () => {
  turn++;
  if (box.open) box.close();
};
box.onclick = (e) => e.target === box && box.close();
