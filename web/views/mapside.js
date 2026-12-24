// The panel beside the map: what is in the selection, against all decisions. Built once; after that only its figures move.
import { $, $$, esc, num, pc } from "../lib.js";
import { P, at, cap1, columns, named, result, side } from "../store.js";
import { openCase } from "../reader.js";
import { spanWords } from "../timeline.js";
import { digest } from "../flow.js";
import { roll, word } from "../motion.js";
import { bandName } from "./map.js";

/** A share as a bar, with a tick where the share for all decisions falls. */
export const bar = (share, whole, kind) => `<span class="sbar ${kind}"><i style="transform:scaleX(${share || 0})"></i>${whole === undefined ? "" : `<b style="left:${whole * 100}%"></b>`}</span>`;

/** The two columns that say most about what a decision was about, leaving out the one on the map. */
function detail(name) {
  const B = P.book;
  return columns().filter((n) => n !== name).map((n) => [n, B.vocab[n].length]).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n]) => n);
}
/** The address of the same selection in Decisions. */
export function toDecisions(sel, name, span) {
  const q = new URLSearchParams();
  sel[0]?.values.forEach((v) => q.append(name, v));
  if (sel[1]) q.set("led", sel[1].rule + 1);
  if (sel[2]) q.set("result", sel[2].won);
  if (span) q.set("span", span.join("-"));
  return at("decisions") + (q.size ? `?${q}` : "");
}

/** Returns a function that writes a selection: { sel, span, pinned, every, mask, broke }. */
export function sidePanel(el, { name, clear }) {
  const B = P.book, N = B.cases.length, all = P.wins / N, e = B.exam;
  const whole = (n) => num(Math.round(n));
  const weak = e?.range && e.range[0] <= e.kind_of_case_only.right;
  const everyKept = (broke) => {
    const ruled = P.lead.reduce((n, r) => n + (r >= 0), 0);
    return ruled ? 1 - broke.reduce((n, b) => n + b, 0) / ruled : 0;
  };
  const row = (w) => `<tr><th scope="row">${result(w)}</th><td class="r" data-n="${w}"></td><td class="r"><b data-s="${w}"></b></td></tr><tr class="under"><td colspan="3"><span class="sbar ${w ? "one" : "two"}"><i data-b="${w}"></i><b style="left:${(w ? all : 1 - all) * 100}%"></b></span></td></tr>`;
  const five = (html) => Array.from({ length: 5 }, () => html).join("");
  const list = `<section class="toplist"><h3></h3><table class="mini"><colgroup><col><col style="width:58px"><col style="width:46px"></colgroup><thead class="vh"><tr><th>Value</th><th>${esc(cap1(B.units))}</th><th>${esc(cap1(side(1)))}</th></tr></thead><tbody>${five(`<tr><th scope="row"></th><td class="r"></td><td class="r"></td></tr>`)}</tbody></table></section>`;
  el.innerHTML = `<div class="selhead"><h2></h2><button class="small second" id="unpin" hidden>Clear</button></div>
    <p class="selcount"><b></b> <span></span></p>
    <div class="full"><table class="mini res"><colgroup><col><col style="width:64px"><col style="width:52px"></colgroup><thead class="vh"><tr><th>Result</th><th>${esc(cap1(B.units))}</th><th>Share</th></tr></thead><tbody>${row(1)}${row(0)}</tbody></table>
    <p class="hint">Upright mark: the share for all ${num(N)}, ${pc(all)} ${esc(side(1))}.</p>
    ${B.rules.length ? `<h3>Strongest rule followed</h3><table class="mini res kept"><colgroup><col><col style="width:8px"><col style="width:52px"></colgroup><tbody><tr><th scope="row"><span></span> of <span></span></th><td></td><td class="r"><b></b></td></tr><tr class="under"><td colspan="3"><span class="sbar ink"><i></i><b></b></span></td></tr></tbody></table>` : ""}
    ${list}${list}
    <h3>Newest</h3><ul class="rows new">${five(`<li><button class="link"></button><span class="hint"></span><span class="res"></span></li>`)}</ul></div>
    <p class="hint nothing" hidden>Nothing matches this selection.</p>
    <div class="turn"><a class="button" id="todec">Open in Decisions</a><a class="button second" id="torule" hidden>Open rule</a></div>
    ${weak ? `<p class="notice" hidden>On held-back ${esc(B.units)} the rules did no better than the kind of case alone (${pc(e.rules.right)} against ${pc(e.kind_of_case_only.right)}). Treat them as leads.</p>` : ""}`;
  const at_ = (s) => $(s, el);
  const title = at_("h2"), size = at_(".selcount b"), rest = at_(".selcount span"), unpin = at_("#unpin");
  const res = [0, 1].map((w) => ({ n: at_(`[data-n="${w}"]`), s: at_(`b[data-s="${w}"]`), b: at_(`[data-b="${w}"]`) }));
  const kept = at_(".kept") && { a: $$("th span", at_(".kept"))[0], b: $$("th span", at_(".kept"))[1], s: at_(".kept .r b"), bar: at_(".kept .sbar i"), tick: at_(".kept .sbar b") };
  const tops = $$(".toplist", el).map((s) => ({ s, h: $("h3", s), rows: $$("tr", $("tbody", s)).map((tr) => ({ tr, th: $("th", tr), n: $$("td", tr)[0], p: $$("td", tr)[1] })) }));
  const news = $$(".new li", el).map((li) => ({ li, b: $("button", li), d: $(".hint", li), r: $(".res", li) }));
  unpin.onclick = clear;
  let newest = [], tick = false;
  news.forEach((x, k) => (x.b.onclick = (ev) => openCase(newest[k], newest, ev.detail === 0)));

  return ({ sel, span, pinned, every, mask, broke }) => {
    const cols = detail(name());
    const d = digest(B, { lead: P.lead, broke, dates: P.line.order, mask, cols: cols.map((c) => B.names.indexOf(c)) });
    const chosen = sel.map((b, c) => b && bandName(c, b)).filter(Boolean);
    word(title, chosen.join(", ") || `All ${B.units}`);
    unpin.hidden = !pinned;
    const part = d.n / N;
    roll(size, d.n, whole);
    rest.textContent = `${d.n === 1 ? B.unit : B.units}${every ? "" : `, ${(part * 100).toFixed(part < 0.1 ? 1 : 0)}% of all`}${span ? `, ${spanWords(span)}` : ""}`;
    at_(".full").hidden = !d.n;
    at_(".nothing").hidden = !!d.n;
    for (const w of [0, 1]) {
      const k = w ? d.won : d.n - d.won, s = d.n ? k / d.n : 0;
      roll(res[w].n, k, whole);
      roll(res[w].s, d.n ? s : null, pc);
      res[w].b.style.transform = `scaleX(${s})`;
    }
    if (kept) {
      const s = d.ruled ? d.kept / d.ruled : 0;
      roll(kept.a, d.kept, whole);
      roll(kept.b, d.ruled, whole);
      roll(kept.s, d.ruled ? s : null, pc);
      kept.bar.style.transform = `scaleX(${s})`;
      if (!tick) (kept.tick.style.left = `${everyKept(broke) * 100}%`), (tick = true);
    }
    tops.forEach((t, k) => {
      t.s.hidden = !cols[k];
      if (!cols[k]) return;
      t.h.textContent = cols[k];
      t.rows.forEach((r, i) => {
        const x = d.lists[k][i];
        r.tr.classList.toggle("unseen", !x);
        if (!x) return;
        const said = named(x.key);
        if (r.th.title !== said) r.th.textContent = r.th.title = said;
        roll(r.n, x.n, whole);
        roll(r.p, x.won / x.n, pc);
      });
    });
    newest = d.newest;
    news.forEach((x, k) => {
      const i = newest[k];
      x.li.classList.toggle("unseen", i === undefined);
      if (i === undefined || x.i === i) return;
      x.i = i;
      x.b.textContent = B.cases[i][0];
      x.d.textContent = B.cases[i][1];
      x.r.innerHTML = result(B.cases[i][2]);
    });
    at_("#todec").href = toDecisions(sel, name(), span);
    at_("#torule").hidden = !(sel[1]?.rule >= 0);
    if (sel[1]?.rule >= 0) at_("#torule").href = at("rule", sel[1].rule + 1);
    if (weak) at_(".notice").hidden = chosen.length > 0;
  };
}
