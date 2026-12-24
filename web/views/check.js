// One case tried against the project: its facts on the left, the likely result and what it rests on at the right.
import { $, $$, act, api, calm, esc, main, many, num, page as frame, part as section, pc } from "../lib.js";
import { P, at, columns, cap1, named, side } from "../store.js";
import { marks } from "../icons.js";
import { pane, split } from "../panes.js";
import { dropdown, put } from "../pick.js";
import { caseGrid } from "../cases.js";
import { PANEL, once, roll, word } from "../motion.js";
import { asked, judge, record } from "../judge.js";

export const NO_READER = "Reading a description needs a language model. The facts can be chosen below.";
export const checkTabs = (on) => [[at("check"), "One case", on === "case"], [at("files"), "A file", on === "file"]];
const NOT_GIVEN = ["", "Not given"], ANSWERS = [NOT_GIVEN, ["Yes", "Yes"], ["No", "No"]];
/** Full length of a push: this many points either way. */
const FULL = 0.4;

export async function check(_, id, page) {
  const B = P.book, cols = columns(), [ruled, others] = asked(B);
  const lists = {};
  /** What a column can be, by name, each with how many past decisions have it. Worked out when its list first opens. */
  const values = (n) => (lists[n] ??= (() => {
    const k = B.names.indexOf(n), had = new Uint32Array(B.vocab[n].length);
    for (const c of B.cases) had[c[4][k]]++;
    return [NOT_GIVEN, ...B.choices[n].filter((v) => v !== "Other" && v !== "Not Applicable").map((v) => [v, named(v), num(had[B.vocab[n].indexOf(v)] || 0)]).sort((a, b) => a[1].localeCompare(b[1], "en", { numeric: true }))];
  })());
  const ask = (q) => `<div class="ask"><label for="q-${esc(q.id)}">${esc(q.q)}</label>${dropdown(`id="q-${esc(q.id)}" data-q="${esc(q.id)}"`, "", ANSWERS)}</div>`;
  await page.show(() => {
    main.innerHTML = frame({
      title: "Check a case",
      facts: `The result past ${esc(B.units)} point to, from the facts given.`,
      tabs: checkTabs("case"),
      body: split(
        "checkcase", "cols", "a", 460,
        pane("", `${section("Description", `<form id="d"><label class="vh" for="words">Description of the case</label><textarea id="words" rows="3" maxlength="6000" placeholder="Optional. What happened, in ordinary words."></textarea><div class="turn"><button class="second">Fill in the facts</button><p class="status" role="status">${P.model ? "" : NO_READER}</p></div></form>`)}
          <form id="c">${section("Facts", `<div class="fields">${cols.map((n, i) => `<label class="f">${esc(n)}${dropdown(`name="f${i}"`, n, () => values(n), NOT_GIVEN)}</label>`).join("")}</div>`, { tools: `<button type="reset" class="small second">Clear</button>` })}
          ${ruled.length ? section("Facts the rules ask about", ruled.map(ask).join("")) : ""}
          ${others.length ? `<section class="part"><details class="more"><summary>${many(others.length, "other fact")}</summary><p class="hint">No rule asks about these, so they do not change the result.</p>${others.map(ask).join("")}</details></section>` : ""}</form>`, { label: "The case" }),
        split(
          "checkanswer", "rows", "a", 360,
          pane("", `${section("Likely result", `<p class="likely" aria-live="polite"><span id="who"></span><span id="sure"></span></p>
              <div class="chance"><i class="all" style="transform:translateX(${(P.wins / B.cases.length) * 100}%)"></i><i class="kind"></i><i class="now"></i></div><div class="chance-ax" aria-hidden="true"><span>0%</span><span>50%</span><span>100%</span></div>
              <p class="key chkey"><span class="ck all">All ${esc(B.units)} <b>${pc(P.wins / B.cases.length)}</b></span><span class="ck kind">Same kind of case <b id="kind"></b></span><span class="ck now">With the rules <b id="now"></b></span><span class="hint">Chance it is ${esc(side(1))}</span></p>
              <div id="notes"></div>`, { id: "answer" })}
            ${section("Rules that apply", `<table class="mini pushes" hidden><thead><tr><th scope="col">Rule</th><th scope="col"><span>${esc(cap1(side(0)))}</span><span>${esc(cap1(side(1)))}</span></th><th scope="col" class="r">Points</th></tr></thead><tbody></tbody></table><p class="hint" id="norule"></p>`, { id: "hit" })}`, { label: "Result" }),
          pane(`Most similar ${esc(B.units)}`, `<div id="g"></div>`, { meta: `<span id="alike"></span>` }),
          { min: 160, max: 900, label: "Resize the result" },
        ),
        { min: 340, max: 760, label: "Resize the facts" },
      ),
    });
    const f = $("#c"), rows = new Map();
    let table = null;
    /** Read the form, work the result out and move what is on screen to it. */
    const go = once(() => {
      if (!f.isConnected) return;
      const F = {}, yes = [], no = [];
      cols.forEach((n, i) => f.elements[`f${i}`].value && (F[n] = f.elements[`f${i}`].value));
      $$("[data-q]", f).forEach((s) => s.value && (s.value === "Yes" ? yes : no).push(s.dataset.q));
      $$(".choose", f).forEach((s) => s.classList.toggle("set", !!s.value));
      const r = judge(B, F, yes, no);
      answer(r);
      pushes(r);
      requestAnimationFrame(() => {
        table?.set(r ? r.near : []);
        $("#alike").textContent = r ? `${num(r.alike)} of ${num(r.near.length)} ${side(1)}` : "";
      });
    });
    function answer(r) {
      $("#answer").classList.toggle("asleep", !r);
      const who = $("#who"), html = r ? `${marks[r.win ? "one" : "two"]}<b>${esc(cap1(side(r.win)))}</b>` : `<span class="hint">Choose the facts you know, or describe the case.</span>`;
      if (who.said !== html) {
        who.innerHTML = who.said = html;
        if (!calm()) who.animate({ opacity: [0.2, 1] }, { duration: PANEL, easing: "ease-out" });
      }
      roll($("#sure"), r ? r.sure * 100 : null, (v) => `${Math.round(v)} in 100`);
      roll($("#kind"), r ? r.from * 100 : null, (v) => `${Math.round(v)}%`);
      roll($("#now"), r ? r.p * 100 : null, (v) => `${Math.round(v)}%`);
      if (r) {
        $(".chance .kind").style.transform = `translateX(${r.from * 100}%)`;
        $(".chance .now").style.transform = `translateX(${r.p * 100}%)`;
      }
      const seen = r && record(B, P.held, r.sure);
      $("#notes").innerHTML = r
        ? `${seen ? `<p>On the held-back test it was ${Math.round(seen.low * 100)} to ${Math.round(seen.high * 100)} in 100 sure of ${many(seen.n, B.unit, B.units)} and right about ${pc(seen.right / seen.n)} of them.</p>` : ""}${r.open.length ? `<p class="hint">Not given, so averaged over the ${num(r.near.length)} most similar ${esc(B.units)}: ${esc(r.open.join(", "))}.</p>` : ""}`
        : "";
    }
    /** One line for each rule. Lines stay in place and their bars move; a new one fades in. */
    function pushes(r) {
      const now = r ? [...r.hit.map((x) => ({ ...x, needs: null })), ...r.waits] : [], body = $("#hit tbody");
      $("#hit table").hidden = !now.length;
      $("#norule").textContent = !r ? "No facts given yet." : now.length ? "" : "None of the rules applies to these facts.";
      for (const [i, tr] of rows) if (!now.some((x) => x.i === i)) tr.remove(), rows.delete(i);
      now.sort((a, b) => a.i - b.i || 0).sort((a, b) => !!a.needs - !!b.needs);
      for (const x of now) {
        let tr = rows.get(x.i);
        if (!tr) {
          tr = document.createElement("tr");
          tr.innerHTML = `<th scope="row"><span class="no">${x.i + 1}</span><a href="${at("rule", x.i + 1)}">${esc(B.rules[x.i].text)}</a></th><td><span class="push"><i></i></span><span class="needs"></span></td><td class="r"><span class="pts"></span></td>`;
          rows.set(x.i, tr);
          if (!calm()) tr.animate({ opacity: [0, 1] }, { duration: PANEL, easing: "ease-out" });
          roll($(".pts", tr), 0, () => "");
        }
        if (body.children[now.indexOf(x)] !== tr) body.insertBefore(tr, body.children[now.indexOf(x)] || null);
        tr.classList.toggle("open", !!x.needs);
        word($(".needs", tr), x.needs ? `Depends on ${x.needs.join(" and ")}` : "");
        const v = x.push || 0, bar = $(".push i", tr);
        bar.className = v >= 0 ? "one" : "two";
        requestAnimationFrame(() => (bar.style.transform = `scaleX(${Math.max(-1, Math.min(1, v / FULL))})`));
        x.needs ? roll($(".pts", tr), null) : roll($(".pts", tr), v * 100, (n) => `${n >= 0.5 ? "+" : n <= -0.5 ? "−" : ""}${Math.abs(Math.round(n))}`);
      }
    }
    f.onchange = go;
    f.onsubmit = (e) => e.preventDefault();
    f.onreset = () => setTimeout(go);
    $("#d").onsubmit = (e) => {
      e.preventDefault();
      act($("#d button"), $("#d .status"), async (s) => {
        s.textContent = "Reading";
        const got = await api(`/api/project/${P.id}/describe`, { text: $("#words").value });
        cols.forEach((n, i) => put(f.elements[`f${i}`], got.fields[n]));
        $$("[data-q]", f).forEach((q) => put(q, got.yes.includes(q.dataset.q) ? "Yes" : got.no.includes(q.dataset.q) ? "No" : ""));
        const n = Object.keys(got.fields).length + got.yes.length + got.no.length;
        s.textContent = n ? `${many(n, "fact")} filled in. Check them below.` : "No facts this project uses were found in that description.";
        go();
      });
    };
    page.later(() => {
      table = caseGrid($("#g"), [], { tall: true, most: 4, empty: "No facts given yet." });
      go();
    });
  });
}
