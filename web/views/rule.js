// One rule: its logic step by step, how well it held over time, where it breaks, its clause, its review and every decision it covers.
import { $, $$, act, api, day, download, esc, fileName, main, num, page as frame, part as section, pc, say } from "../lib.js";
import { P, at, broke, cap1, columns, field, followed, groupings, key, meets, named, side, texts } from "../store.js";
import { pane, split } from "../panes.js";
import { dropdown } from "../pick.js";
import { caseGrid } from "../cases.js";
import { chips } from "../chips.js";
import { icon } from "../icons.js";
import { job } from "../jobs.js";
import { QUICK, roll } from "../motion.js";
import { breaks, overTime, steps } from "../stats.js";
import { kind, parse, query as write, sift, tests } from "../filter.js";
import { clause, evidence, logic, review, wireReview } from "../ruleparts.js";
import { sharesOverTime } from "../charts.js";

export async function rule(_, part, page, query) {
  const B = P.book, n = +part - 1, r = Number.isInteger(n) ? B.rules[n] : null;
  if (!r) return "missing";
  const f = parse(query, B.names, B.cases.length), pid = P.id;
  const [reasons, text] = await Promise.all([api(`/api/project/${pid}/reasons`), f.words ? texts() : null]);
  const [yes, all] = followed(r), odd = all - yes, cols = columns();
  const series = overTime(B, r, P.periods, P.line.place);
  const go = (k, label, ic) => `<a class="iconly second ${B.rules[k] ? "" : "dead"}" ${B.rules[k] ? `href="${at("rule", k + 1)}"` : 'aria-disabled="true"'} aria-label="${label}" title="${label}">${ic}</a>`;
  let g, order;
  await page.show(() => {
    page.title = `Rule ${n + 1}`;
    main.innerHTML = frame({
      title: `Rule ${n + 1}`,
      facts: `<span class="sentence rule-title">${esc(r.text)}</span>`,
      tools: `${go(n - 1, "Previous rule", icon.left)}${go(n + 1, "Next rule", icon.right)}<a class="button" href="${at("changes")}?${encodeURIComponent(r.text)}">Test a change to it</a>`,
      body: split(
        "ruleside", "cols", "b", 360,
        split(
          "ruleevidence", "rows", "a", 462,
          pane("", `<div class="twoup">${section("Logic", `${logic(r, true)}`, { id: "logic" })}${section("Followed over time", `<div id="time" class="chart"></div>`, { tools: `<span class="hint">${num(yes)} of ${num(all)} followed it (${pc(yes / all)})</span>` })}
            ${section("Where it breaks", `<div id="breaks"></div>`, { tools: cols.length ? `<label class="inline"><span class="vh">Group by</span>${dropdown('id="by"', "Group by", groupings(), cols[0])}</label>` : "" })}<div id="why"></div></div>`, { label: "Evidence" }),
          pane(cap1(B.units), `<div id="g"></div>`, { meta: `<span id="n" role="status"></span>`, tools: `<span id="chips" class="chips"></span><div class="seg" id="how" role="group" aria-label="Show"></div><button class="small second" id="csv">Export</button>` }),
          { min: 160, max: 1400, label: "Resize the evidence" },
        ),
        pane("", "", { id: "beside", label: "Rule book, tests and review" }),
        { min: 280, max: 560, label: "Resize the side panel" },
      ),
    });
    const plot = () => sharesOverTime($("#time"), series, { base: r.found.expected, held: P.line.held, name: "Followed", H: 164 });
    page.later(() => (plot(), (page.redo = plot)));
    page.later(() => {
      order = [...P.line.order].reverse().filter((i) => P.cover[i].rules.includes(n));
      g = caseGrid($("#g"), [], { rule: r, tall: true, empty: `No ${B.unit} matches.` });
    });
    page.later(() => list(text));
    page.later(() => {
      $("#beside .fill").innerHTML = `${section("Rule book", clause(r, n))}${section("Tests", evidence(r))}${section("Review", review(n))}`;
      wireReview(n);
    });
    page.later(() => {
      breakdown(cols[0]);
      if ($("#by")) $("#by").onchange = (e) => breakdown(e.target.value, true);
      explain(reasons[key(r)]);
    });
    // The steps need every decision's facts, which take a moment to read the first time.
    page.later(() => meets().then((sets) => $("#logic") && page.title === `Rule ${n + 1}` && count(sets), () => {}));
    $("#csv").onclick = () => download(fileName(B.title, `rule-${n + 1}-decisions`), [["Reference", "Date", "Result", "Rule", ...B.names], ...g.all().map((i) => [B.cases[i][0], B.cases[i][1], side(B.cases[i][2]), broke(r, i) ? "Broke it" : "Followed", ...B.names.map((c) => field(B.cases[i], c))])]);
  });

  function count(sets) {
    const s = steps(r, sets, B.cases.map((_, i) => i)), total = B.cases.length;
    const rows = [total, ...s.steps.map((x) => x.n), ...(r.but.length ? [s.n] : []), yes];
    $$("#logic .step").forEach((el, k) => {
      $(".bar2 i", el).style.transform = `scaleX(${rows[k] / total})`;
      roll($(".cnt2", el), 0, (v) => num(Math.round(v)));
      roll($(".cnt2", el), rows[k], (v) => num(Math.round(v)));
    });
  }
  function breakdown(name, fade) {
    const el = $("#breaks");
    if (!name) return void (el.innerHTML = `<p class="hint">No columns to compare.</p>`);
    const { rows, small, left } = breaks(B, r, name), whole = odd / all, most = Math.max(whole, ...rows.map((x) => x.odd / x.n), 0.01);
    el.innerHTML = rows.length
      ? `<div class="own" tabindex="0" role="region" aria-label="Where it breaks, by ${esc(name)}"><table class="mini breaks"><thead><tr><th scope="col">${esc(name)}</th><th scope="col" class="r">${esc(cap1(B.units))}</th><th scope="col" class="r">Broke it</th><th scope="col"><span class="vh">Share</span></th></tr></thead><tbody>${rows.map((x) => `<tr><th scope="row" title="${esc(named(x.key))}">${esc(named(x.key))}</th><td class="r">${num(x.n)}</td><td class="r">${pc(x.odd / x.n)}</td><td><span class="sbar bad"><i style="transform:scaleX(${x.odd / x.n / most})"></i><b style="left:${(whole / most) * 100}%"></b></span></td></tr>`).join("")}</tbody></table></div><p class="hint">Upright mark: ${pc(whole)} of all it covers.${small ? ` ${num(small)} smaller groups (${num(left)} ${esc(B.units)}) are left out.` : ""}</p>`
      : `<p class="hint">No group has 10 or more ${esc(B.units)}.</p>`;
    if (fade) el.animate({ opacity: [0.25, 1] }, { duration: QUICK, easing: "ease-out" });
  }
  function explain(w) {
    const el = $("#why");
    const pair = (a, b) => `${pc(b ? a / b : 0)} <span class="hint">of ${num(b)}</span>`;
    const table = (rows) => `<table class="mini"><thead><tr><th scope="col">Fact</th><th scope="col" class="r">Exceptions with it</th><th scope="col" class="r">Followers with it</th></tr></thead><tbody>${rows.map(({ text, with: [a, an], without: [c, cn] }) => `<tr><td>${esc(text)}</td><td class="r">${pair(a, a + c)}</td><td class="r">${pair(an - a, an - a + cn - c)}</td></tr>`).join("")}</tbody></table>`;
    el.innerHTML = section(
      "What explains the exceptions",
      w
        ? `${w.reasons.length ? table(w.reasons) : `<p>None of the ${num(w.tried)} facts tested explains them.</p>`}<p class="hint">${num(w.tried)} facts tested${w.suggested ? `, ${num(w.suggested)} of them suggested by comparing similar cases` : ""}. Figures are from the half of the cases not used to pick them. ${day(w.at)}.</p>`
        : `<p class="hint">${odd >= 12 ? `Compares the ${num(odd)} exceptions with similar cases that followed the rule, suggests reasons, and tests each on cases it has not used.` : `${num(odd)} exceptions. At least 12 are needed.`}</p>`,
      { tools: `<p class="status" role="status"></p>${odd >= 12 ? `<button class="small second" id="ex">${w ? "Run again" : "Run"}</button>` : ""}` },
    );
    const b = $("#ex");
    if (b)
      b.onclick = () =>
        act(b, $(".status", el), async (s) => {
          await job(`/api/project/${pid}/explain`, { rule: n }, s, { kind: "explain", pid, what: { text: `Exceptions to rule ${n + 1}`, rule: n } });
          const again = await api(`/api/project/${pid}/reasons`);
          if (el.isConnected && P.id === pid) explain(again[key(r)]);
        });
  }
  function list(words, moved) {
    const data = { book: B, cover: P.cover, lead: P.lead, place: P.line.place, held: P.held, text: words };
    const s = sift(order, tests(f, data, n)), before = s.of("rules");
    const have = { broke: 0, kept: 0 };
    before.forEach((i) => have[kind(P.cover[i], broke(r, i))]++);
    $("#n").textContent = s.found.length === all ? num(all) : `${num(s.found.length)} of ${num(all)}`;
    $("#how").innerHTML = [["", "All", before.length], ["broke", "Broke it", have.broke], ["kept", "Followed it", have.kept]].map(([k, label, x]) => `<button data-h="${k}" aria-pressed="${(f.rules || "") === k}">${label} ${num(x)}</button>`).join("");
    $$("[data-h]").forEach((b) => (b.onclick = () => {
      b.dataset.h ? (f.rules = b.dataset.h) : delete f.rules;
      again();
      $(`[data-h="${b.dataset.h}"]`).focus();
      say(`${num(g.all().length)} shown`);
    }));
    chips($("#chips"), f, again, ["rules"]);
    g.set(s.found, moved);
    function again() {
      history.replaceState(null, "", at("rule", n + 1) + write(f));
      list(words, true);
    }
  }
}
