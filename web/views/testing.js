// How well the rules called decisions they had never been shown, and which ones they got wrong.
import { $, $$, calm, day, esc, main, num, page as frame, part, pc, phone } from "../lib.js";
import { P, at, cap1, columns, day2, field, groupings, named, result, side } from "../store.js";
import { pane, split } from "../panes.js";
import { dropdown } from "../pick.js";
import { caseGrid } from "../cases.js";
import { saidAndWas } from "../charts.js";
import { lowEnd } from "../stats.js";
import { byGroup, calls, inTenth, methods, tenths } from "../tested.js";
import { QUICK, roll } from "../motion.js";

const whole = (v) => num(Math.round(v));
const CROSS = `<svg class="ic" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M5 5l6 6M11 5l-6 6"/></svg>`;

/** What was done, in the order it was done, with the fingerprints that show nothing was changed afterwards. */
function sequence(B) {
  const { seal: s, stats: t, exam: e } = B, us = esc(B.units);
  const mark = (name, v) => `<details><summary>${name}</summary><code>${esc(v)}</code></details>`;
  const step = (title, when, text, more = "") => `<li><h3>${title}</h3><p class="when">${when}</p><p>${text}</p>${more}</li>`;
  return `<ol class="steps4">
    ${step("Rules found", `${num(s.find)} oldest ${us}, from ${esc(day2(s.from))}`, `${num(t.tried)} combinations of facts tried. ${num(t.survive_correction)} passed a correction for trying that many.`)}
    ${step("Rules chosen", `${num(s.choose)} ${us} after those`, `${num(t.hold_later)} held here too. Without near-copies, ${num(B.rules.length)} ${B.rules.length === 1 ? "is" : "are"} left.`)}
    ${step("Rules fixed", `${esc(day(e.frozen_at))}, ${esc(e.frozen_at.slice(11, 16))}`, "Before the held-back results were read.", mark("Fingerprint of the rules", e.rules_sha256))}
    ${step("Tested once", `${num(s.sealed)} newest ${us}, from ${esc(day2(s.sealed_from))}`, "Results were removed before any rule was looked for.", mark("Fingerprint of the results", s.answers_sha256))}
  </ol>`;
}

/** Every method on one scale. The shaded band is the range for these rules, carried through the other rows. */
function compared(B) {
  const rows = methods(B.exam), low = lowEnd(rows.map((r) => r.range[0])), x = (v) => Math.max(0, Math.min(1, (v - low) / (1 - low))) * 100, own = rows.find((r) => r.own);
  const ticks = Array.from({ length: Math.round((1 - low) * 10) + 1 }, (_, k) => low + k / 10);
  const band = `<i class="band" style="left:${x(own.range[0])}%;right:${100 - x(own.range[1])}%"></i>`;
  return `<table class="mini ways"><thead><tr><th scope="col">Method</th><th scope="col" class="r">Correct</th><th scope="col"><span class="vh">On one scale, with 95% range</span></th><th scope="col" class="r">95% range</th><th scope="col" class="r less">Pairs in order</th></tr></thead>
    <tbody>${rows.map((r) => `<tr ${r.own ? 'class="own-row"' : ""}><th scope="row">${r.name}${r.note ? ` <span class="hint">${r.note}</span>` : ""}</th><td class="r">${pc(r.right)}</td><td class="pl"><span class="way">${band}<i class="rng" style="left:${x(r.range[0])}%;right:${100 - x(r.range[1])}%"></i><i class="pt" style="left:${x(r.right)}%"></i></span></td><td class="r">${pc(r.range[0])} to ${pc(r.range[1])}</td><td class="r less">${pc(r.auc)}</td></tr>`).join("")}</tbody>
    <tfoot aria-hidden="true"><tr><td></td><td></td><td class="pl"><span class="way ax">${ticks.map((v) => `<span style="left:${x(v)}%">${Math.round(v * 100)}%</span>`).join("")}</span></td><td></td><td class="less"></td></tr></tfoot></table>
    <p class="hint gap8">Pairs in order: given one ${esc(B.unit)} ${esc(side(1))} and one ${esc(side(0))}, how often the first is given the higher chance. Guessing gives 50%.</p>`;
}

export async function testing(_, part_, page) {
  const B = P.book, e = B.exam, list = P.held < 0 ? [] : calls(B, P.held), wrong = list.filter((c) => !c.right).length, share = e.rules.right;
  const f = { all: false, pick: null }, rows = tenths(list), names = columns();
  const kept = new Map(list.map((c) => [c.i, c]));
  const weak = e.range[0] <= e.kind_of_case_only.right;
  let g = null;
  /** The list at the right: what the chosen row or point covers, wrong calls only or all. */
  const found = () => list.filter((c) => (f.all || !c.right) && (!f.pick || f.pick.test(c))).map((c) => c.i);
  const table = (first, lines) => `<table class="mini picks"><thead><tr><th scope="col">${first}</th><th scope="col"><span class="vh">Share</span></th><th scope="col" class="r">Correct</th><th scope="col" class="r">${esc(cap1(B.units))}</th></tr></thead><tbody>${lines.map(([key, text, right, n]) => `<tr><th scope="row"><button data-pick="${esc(key)}" aria-pressed="${f.pick?.key === key}" title="${esc(text)}">${esc(text)}</button></th><td><span class="sbar"><i style="transform:scaleX(${right})"></i><b style="left:${share * 100}%"></b></span></td><td class="r">${pc(right)}</td><td class="r">${num(n)}</td></tr>`).join("")}</tbody></table>`;
  await page.show(() => {
    page.title = "Testing";
    main.innerHTML = frame({
      title: "Testing",
      facts: `<span class="sentence">The rules called ${num(list.length - wrong)} of ${num(e.n)} held-back ${esc(B.units)} correctly, ${pc(share)}.</span>`,
      tools: `<a class="button second" href="${at("decisions")}?called=wrong">Open in Decisions</a>`,
      body: split(
        "testing", "cols", "b", 540,
        pane("", `${weak ? `<p class="notice wide">On held-back ${esc(B.units)} the rules did no better than the kind of case alone (${pc(share)} against ${pc(e.kind_of_case_only.right)}). Treat them as leads.</p>` : ""}
          ${part("How the test was run", sequence(B))}
          ${part("Compared with other methods", compared(B))}
          <div class="pairup">${part("Stated chance and what happened", `<div id="cal" class="chart"></div><p class="hint">On the dashed line, the chance stated is the share that came true. Bars at the foot count the ${esc(B.units)}.</p>`)}
          <div>${part("By how sure the rules were", `<div id="sure"></div>`)}${part("By kind of case", `<div id="groups"></div>`, { tools: names.length ? `<label class="inline"><span class="vh">Group by</span>${dropdown('id="by"', "Group by", groupings(), names[0])}</label>` : "" })}</div></div>`, { label: "Result of the test" }),
        pane("", `<div id="g"></div>`, { id: "calls", label: cap1(B.units), fixed: `<div class="barline"><div class="seg" role="group" aria-label="Which calls to list"><button data-all="" aria-pressed="true">Called wrongly&nbsp;<span id="nw">${num(wrong)}</span></button><button data-all="1" aria-pressed="false">All tested&nbsp;<span id="na">${num(list.length)}</span></button></div><span class="chips" id="picked"></span></div>` }),
        { min: 340, max: 900, label: "Resize the list" },
      ),
    });
    sure();
    page.later(() => chart());
    page.later(() => names.length ? groups(names[0]) : ($("#groups").innerHTML = `<p class="hint">No columns to compare.</p>`));
    page.later(() => {
      g = caseGrid($("#g"), found(), {
        tall: true, most: 3, sort: [4, false], empty: list.length ? "None called wrongly here." : `No ${B.units} were held back.`,
        extra: [
          { name: "Called", width: 118, less: 3, get: (i) => side(kept.get(i).p > 0.5), show: (i) => result(kept.get(i).p > 0.5) },
          { name: "Sure", title: "How sure the call was", num: true, width: 58, get: (i) => kept.get(i).sure, show: (i) => pc(kept.get(i).sure) },
        ],
      });
    });
    roll($("#nw"), wrong, whole);
    roll($("#na"), list.length, whole);
    $$("[data-all]").forEach((b) => (b.onclick = () => ((f.all = !!b.dataset.all), update())));
    if ($("#by")) $("#by").onchange = (ev) => {
      if (f.pick?.from === "group") pick(null);
      groups(ev.target.value, true);
    };
    page.redo = chart;
  });

  /** Choose a part of the test, or let go of it when it is chosen again. */
  function pick(next) {
    f.pick = next && f.pick?.key === next.key ? null : next;
    update();
  }
  function update() {
    const among = f.pick ? list.filter(f.pick.test) : list;
    roll($("#nw"), among.filter((c) => !c.right).length, whole);
    roll($("#na"), among.length, whole);
    $$("[data-all]").forEach((b) => b.setAttribute("aria-pressed", !!b.dataset.all === f.all));
    $$("[data-pick]").forEach((b) => (b.setAttribute("aria-pressed", b.dataset.pick === f.pick?.key), b.closest("tr").classList.toggle("on", b.dataset.pick === f.pick?.key)));
    $$(".tenth").forEach((b) => b.setAttribute("aria-pressed", `tenth ${b.dataset.k}` === f.pick?.key));
    $("#picked").innerHTML = f.pick ? `<button class="chip" aria-label="Remove filter: ${esc(f.pick.text)}"><span>${esc(f.pick.text)}</span>${CROSS}</button>` : "";
    if (f.pick) $("#picked button").onclick = () => (pick(null), $("[data-all]").focus());
    g?.set(found(), true);
    // On a phone the list is further down, so it is brought up.
    if (f.pick && phone()) $("#calls").scrollIntoView({ behavior: calm() ? "auto" : "smooth" });
  }
  function chart() {
    if (!rows.length) return void ($("#cal").innerHTML = `<p class="hint">No ${esc(B.units)} were held back.</p>`);
    saidAndWas($("#cal"), rows, {
      across: `Stated chance: ${side(1)}`, up: `Share ${side(1)}`, units: B.units, on: f.pick?.from === "tenth" ? f.pick.k : null,
      choose: (k) => pick({ key: `tenth ${k}`, from: "tenth", k, text: `Stated ${k * 10} to ${k * 10 + 10}%`, test: (c) => inTenth(c.p) === k }),
    });
  }
  function sure() {
    $("#sure").innerHTML = e.sure.length ? `${table("Sure", e.sure.map((s) => [`sure ${s.at_least}`, `At least ${Math.round(s.at_least * 100)}%`, s.right, s.n]))}<p class="hint">Upright mark: ${pc(share)} of all.</p>` : `<p class="hint">No ${esc(B.unit)} reached 60%.</p>`;
    $$("[data-pick]", $("#sure")).forEach((b, k) => {
      const s = e.sure[k];
      b.onclick = () => pick({ key: b.dataset.pick, from: "sure", text: `${b.textContent} sure`, test: (c) => c.rank < s.n });
    });
  }
  function groups(name, fade) {
    const el = $("#groups"), of = (i) => field(B.cases[i], name) ?? "", { rows, small, left } = byGroup(list, of), text = (v) => named(v) || "Not recorded";
    el.innerHTML = rows.length ? `<div class="own tallown" tabindex="0" role="region" aria-label="Called correctly, by ${esc(name)}">${table(esc(name), rows.map((r) => [`group ${r.key}`, text(r.key), r.right / r.n, r.n]))}</div><p class="hint">Weakest first.${small ? ` ${num(small)} groups under 20 (${num(left)} ${esc(B.units)}) are left out.` : ""}</p>` : `<p class="hint">No group has 20 or more ${esc(B.units)}.</p>`;
    $$("[data-pick]", el).forEach((b, k) => (b.onclick = () => pick({ key: b.dataset.pick, from: "group", text: text(rows[k].key), test: (c) => of(c.i) === rows[k].key })));
    if (fade) el.animate?.({ opacity: [0.25, 1] }, { duration: QUICK, easing: "ease-out" });
  }
}
