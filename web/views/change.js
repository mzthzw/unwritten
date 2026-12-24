// One tested change: what it would do to past decisions, who it affects, its clause and its record.
import { $, act, api, day, download, esc, facts, fileName, main, num, page as frame, part as section, pc1, twice } from "../lib.js";
import { P, at, cap1, field, groupings, named, result, side, yearOf } from "../store.js";
import { pane, split } from "../panes.js";
import { dropdown } from "../pick.js";
import { caseGrid } from "../cases.js";
import { QUICK } from "../motion.js";
import { effect, groups } from "../effect.js";
import { changeList, resultBar } from "./changes.js";
import { clausePage } from "./clause.js";

const STATUS = ["Draft", "Proposed", "Approved", "Rejected"];

/** Now and with the change as two bars on one scale. What lies between the two lines is what would change. */
function bars(e) {
  const B = P.book, [a, b] = e.seg, d = e.differ.length;
  const figures = (won) => `<div class="figs"><span><b>${num(won)}</b> ${esc(side(1))}, ${pc1(won / e.n)}</span><span><b>${num(e.n - won)}</b> ${esc(side(0))}, ${pc1(1 - won / e.n)}</span></div>`;
  const said = d ? `<b>${num(d)}</b> ${d === 1 ? B.unit : B.units} would be ${esc(side(e.want))} instead of ${esc(side(!e.want))}` : `No ${esc(B.unit)} would change. Past ${esc(B.units)} already follow this.`;
  return `<div class="effect"><span class="lbl">Now</span><div>${figures(e.now)}${resultBar(e, e.now, "Now")}</div>
    <span></span><div class="between">${d ? `<i style="left:${a * 100}%;width:${(b - a) * 100}%"></i>` : ""}<p class="${(a + b) / 2 > 0.5 ? "late" : ""}" style="${!d ? "left:0" : (a + b) / 2 > 0.5 ? `right:${(1 - a) * 100}%;text-align:right` : `left:${b * 100}%`}">${said}</p></div>
    <span class="lbl">With the change</span><div>${resultBar(e, e.then, "With the change")}${figures(e.then)}</div></div>`;
}
const list = (g) => `<ul class="dots">${g.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
/** A condition on a column, with its value written out as it is everywhere else. */
const plain = (x) => {
  const name = P.book.names.find((n) => x.startsWith(`${n} is `));
  return name ? `${name} is ${named(x.slice(name.length + 4))}` : x;
};
const either = (all) => all.map((g) => list(g.map(plain))).join(`<p class="hint">or</p>`);

function record(c, e) {
  const B = P.book, from = e.compared.length ? yearOf(B.cases[e.compared.at(-1)]) : "";
  return `${section("Record", `<form id="rev"><label class="f">Status${dropdown('id="st"', "Status", STATUS.map((s) => [s, s]), c.status || "Draft")}</label><label class="f">Owner<input type="text" id="own" maxlength="80" autocomplete="off" value="${esc(c.owner)}"></label><label class="f">Note<textarea id="note" rows="2" maxlength="1000">${esc(c.note)}</textarea></label><div class="turn"><button>Save</button><p class="status" role="status"></p></div></form>`)}
    ${section("Figures", facts([["Compared", `${num(e.n)}${e.all ? ", all of them" : `, ${from} on`}`], ["Covered", num(e.covered.length)], ["Would change", `<b>${num(e.differ.length)}</b>`], ["Would stay the same", num(e.covered.length - e.differ.length)], e.unknown && ["Not enough recorded to tell", num(e.unknown)], ["Tested", esc(day(c.created))]]))}
    ${section("Tested as", `<p>${esc(c.restated)}</p><h3>Covers</h3>${either(c.when)}${c.unless.length ? `<h3>Except</h3>${either(c.unless)}` : ""}
      ${c.new_facts.length ? `<h3>Read from the text</h3>${list(c.new_facts.map((q) => q.q))}<p class="hint">Not recorded in the project, so read from the ${num(c.read)} ${c.read >= 800 ? "newest " : ""}${esc(B.units)} it could apply to, results hidden. Where the text does not mention something, the answer is no.</p>` : ""}
      ${c.settled?.length ? `<h3>Taken from a column</h3>${list(c.settled.map((s) => `${s.q} ${s.answer}, where ${s.column} is ${named(s.value)} (${num(s.n)})`))}<p class="hint">The text did not say. Every ${esc(B.unit)} that did say agreed.</p>` : ""}`, { cls: "asked" })}
    ${section("Delete", `<div class="turn"><button class="second" id="del">Delete this change</button><p class="status" id="ds" role="status"></p></div>`)}`;
}

export async function change(_, id, page, query, sub) {
  const base = `/api/project/${P.id}/changes`, B = P.book, worded = sub === "clause";
  const [all, c] = await Promise.all([api(base), api(`${base}/${id}`).catch((e) => (/not found/i.test(e.message) ? null : Promise.reject(e)))]);
  if (!c) return "missing";
  const e = effect(c, B.cases, P.line.place);
  await page.show(() => {
    page.title = c.text.length > 90 ? `${c.text.slice(0, 88).trim()}…` : c.text;
    main.innerHTML = frame({
      title: "Change",
      facts: `<span class="sentence">${esc(c.text)}</span>`,
      tools: `<button class="second" id="csv">Export</button><a class="button" href="${at("changes")}">New change</a>`,
      tabs: [[at("change", id), "Effect", !worded, num(e.differ.length)], [at("change", id, "clause"), "Clause", worded]],
      body: split(
        "changelist", "cols", "a", 260,
        pane("Tested", changeList(all, id), { cls: "nophone", meta: num(all.length) }),
        split(
          "changeside", "cols", "b", 340,
          worded
            ? pane("", `<div id="clause"></div>`, { label: "Clause" })
            : split(
                "changeeffect", "rows", "a", 440,
                pane("", `${section("Results", bars(e), { tools: `<span class="hint">${num(e.n)} ${esc(B.units)} compared</span>` })}${section("Who it affects", `<div id="who"></div>`, { tools: `<label class="inline"><span class="vh">Group by</span>${dropdown('id="by"', "Group by", [["Year", "Year", `${new Set(B.cases.map(yearOf)).size} groups`], ...groupings()], "Year")}</label>` })}`, { label: "Effect" }),
                pane(`${cap1(B.units)} that would change`, `<div id="g"></div>`, { meta: num(e.differ.length) }),
                { min: 160, max: 1200, label: "Resize the effect" },
              ),
          pane("", record(c, e), { label: "Record" }),
          { min: 280, max: 560, label: "Resize the record" },
        ),
        { min: 200, max: 420, label: "Resize the list of changes" },
      ),
    });
    $("#csv").onclick = () => download(fileName(B.title, "change"), [["Reference", "Date", ...B.names, "Result", "With the change"], ...e.covered.map((i) => [B.cases[i][0], B.cases[i][1], ...B.names.map((n) => field(B.cases[i], n)), side(B.cases[i][2]), side(e.want)])]);
    twice($("#del"), () => act($("#del"), $("#ds"), async () => (await api(`${base}/${id}/delete`, {}), P.changes--, (location.hash = at("changes")))));
    $("#rev").onsubmit = (ev) => {
      ev.preventDefault();
      act($("#rev .turn button"), $("#rev .status"), async (s) => {
        await api(`${base}/${id}/status`, { status: $("#st").value, owner: $("#own").value, note: $("#note").value });
        s.textContent = "Saved";
        const mine = all.find((x) => x.id === id);
        mine.status = $("#st").value;
        if ($(".clist")) $(".clist").outerHTML = changeList(all, id);
      });
    };
    if (worded) return void page.later(() => clausePage($("#clause"), c, id));
    page.later(() => {
      who("Year");
      $("#by").onchange = (ev) => who(ev.target.value, true);
    });
    page.later(() => caseGrid($("#g"), e.differ, { tall: true, extra: [{ name: "With the change", width: 132, less: 3, get: () => e.want, show: () => result(e.want) }], empty: `None. Past ${B.units} already follow this.` }));
  });
  function who(name, fade) {
    const el = $("#who"), rows = groups(e.covered, c.states, (i) => (name === "Year" ? yearOf(B.cases[i]) : named(field(B.cases[i], name)) || "Not recorded"), name === "Year");
    const most = 12, rest = rows.slice(most);
    el.innerHTML = rows.length
      ? `<table class="mini whom"><thead><tr><th scope="col">${esc(name)}</th><th scope="col"><span class="vh">Share that would change</span></th><th scope="col" class="r">Would change</th><th scope="col" class="r">Covered</th></tr></thead><tbody>${rows.slice(0, most).map(([k, d, n]) => `<tr><th scope="row" title="${esc(k)}">${esc(k)}</th><td><span class="sbar ink" title="${num(d)} of ${num(n)}"><i style="transform:scaleX(${d / n})"></i></span></td><td class="r">${num(d)}</td><td class="r">${num(n)}</td></tr>`).join("")}</tbody></table>${rest.length ? `<p class="hint">${num(rest.length)} more groups, ${num(rest.reduce((s, r) => s + r[2], 0))} ${esc(B.units)} covered.</p>` : ""}`
      : `<p class="hint">It covers none of the ${esc(B.units)} compared.</p>`;
    if (fade) el.animate({ opacity: [0.25, 1] }, { duration: QUICK, easing: "ease-out" });
  }
}
