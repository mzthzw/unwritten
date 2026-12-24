// One checked file: every line with its likely result and the rules it broke, and the chosen line beside them.
import { $, $$, act, api, day, download, esc, fileName, main, many, num, page as frame, pc, twice } from "../lib.js";
import { P, Side, at, cap1, named, result, side } from "../store.js";
import { state } from "../icons.js";
import { pane, split } from "../panes.js";
import { dropdown } from "../pick.js";
import { grid } from "../grid.js";
import { openPanel } from "../reader.js";
import { checkTabs } from "./check.js";

export const likely = (x) => x.p >= 0.5;
export const sure = (x) => Math.max(x.p, 1 - x.p);
export const VIEWS = {
  odd: ["Unusual result", (x, t) => x.won !== null && x.won !== likely(x) && sure(x) >= t],
  broke: ["Broke a rule", (x) => x.broke.length > 0],
  undecided: ["No result yet", (x) => x.won === null],
  all: ["All", () => true],
};
/** A fact as the server wrote it, "Name: Yes" or a value, with a value's name written out. */
const fact = (s) => (/: (Yes|No)$/.test(s) ? s : named(s));

export async function fileResult(id, page) {
  const B = P.book, base = `/api/project/${P.id}/checks`;
  const c = await api(`${base}/${id}`).catch((e) => (/not found/i.test(e.message) ? null : Promise.reject(e)));
  if (!c) return "missing";
  let view = "odd", least = 0.7, table = null;
  const rows = () => c.lines.filter((x) => VIEWS[view][1](x, least));
  if (!rows().length) view = c.lines.some((x) => x.broke.length) ? "broke" : "all";
  const unseen = Object.entries(c.unseen).map(([n, v]) => `${n}: ${v.join(", ")}`);
  await page.show(() => {
    page.title = c.name || "File check";
    main.innerHTML = frame({
      title: esc(c.name || "File check"),
      facts: `${many(c.lines.length, "line")}, checked ${esc(day(c.created))}.`,
      tools: `<p class="status" role="status" id="s"></p><button class="second" id="csv">Export</button><button class="second" id="del">Delete</button><a class="button" href="${at("files")}">New check</a>`,
      tabs: checkTabs("file"),
      body: split(
        "fileline", "cols", "b", 420,
        pane("", `<div id="g"></div>`, {
          label: "Lines",
          fixed: `${c.note ? `<p class="notice wide">${esc(c.note)}</p>` : ""}${unseen.length ? `<p class="notice wide">Values this project has not seen before, ignored: ${esc(unseen.join("; "))}.</p>` : ""}
            <div class="barline list"><div class="seg" role="group" aria-label="Show">${Object.entries(VIEWS).map(([k, [label]]) => `<button data-v="${k}">${label} <span class="n"></span></button>`).join("")}</div><label class="inline end" id="tbox">Likely result at least ${dropdown('id="t"', "Likely result at least", [0.6, 0.7, 0.8, 0.9].map((t) => [t, `${Math.round(t * 100)} in 100`, num(c.lines.filter((x) => VIEWS.odd[1](x, t)).length)]), least)}</label></div>`,
        }),
        `<section class="pane" id="reader" aria-label="The chosen line"></section>`,
        { min: 320, max: 760, label: "Resize the chosen line" },
      ),
    });
    const tabs = () => {
      $$("[data-v]").forEach((b) => {
        b.setAttribute("aria-pressed", b.dataset.v === view);
        $(".n", b).textContent = num(c.lines.filter((x) => VIEWS[b.dataset.v][1](x, least)).length);
      });
      $("#tbox").classList.toggle("unseen", view !== "odd");
    };
    const redraw = () => (tabs(), table?.set(rows(), true));
    $$("[data-v]").forEach((b) => (b.onclick = () => ((view = b.dataset.v), redraw())));
    $("#t").onchange = (e) => ((least = +e.target.value), redraw());
    $("#csv").onclick = () =>
      download(fileName(c.name || "check", view), [["Reference", "Date", "Facts", "Result", "Usual result", "In 100", "Rules broken", "Rules that apply"], ...(table?.all() || rows()).map((x) => [x.id, x.when, x.facts.join(", "), x.won === null ? "" : side(x.won), side(likely(x)), Math.round(sure(x) * 100), x.broke.map((i) => B.rules[i].text).join(" "), x.rules.map((i) => B.rules[i].text).join(" ")])]);
    twice($("#del"), () => act($("#del"), $("#s"), async () => (await api(`${base}/${id}/delete`, {}), (location.hash = at("files")))));
    tabs();
    whole();
    const back = () => $("#reader") && (table.redo(), whole());
    addEventListener("unread", back);
    page.clean = () => removeEventListener("unread", back);
    page.later(() => {
      table = grid($("#g"), {
        rows: rows(), label: "Lines", tall: true, sort: [4, false], on: (x) => x === P.now, open, empty: "No line matches.",
        cols: [
          { name: "Reference", stay: true, width: 112, phone: "a", get: (x) => x.id, show: (x) => `<button class="link" data-open>${esc(x.id)}</button>` },
          { name: "Date", width: 92, less: 2, get: (x) => x.when },
          { name: "Facts", less: 1, phone: "c", get: (x) => x.facts.map(fact).slice(0, 6).join(", ") },
          { name: "Result", width: 126, phone: "b", get: (x) => (x.won === null ? "" : side(x.won)), show: (x) => (x.won === null ? `<span class="hint">None</span>` : result(x.won)) },
          { name: "Sure", title: "How sure the likely result is", num: true, width: 58, get: sure, show: (x) => pc(sure(x)) },
          { name: "Likely result", width: 126, phone: "d", get: (x) => side(likely(x)), show: (x) => (x.won !== null && x.won !== likely(x) ? `<b>${esc(cap1(side(likely(x))))}</b>` : esc(cap1(side(likely(x))))) },
          { name: "Broken", title: "Rules broken", num: true, width: 72, less: 3, get: (x) => x.broke.length, show: (x) => (x.broke.length ? `<b class="red">${x.broke.length}</b>` : `<span class="hint">0</span>`) },
        ],
      });
    });
  });

  function open(x, byKey) {
    const same = x.won === null ? null : x.won === likely(x);
    openPanel({
      title: esc(x.id), now: x, list: table.all(), byKey, go: (to) => open(to), said: `${x.id}, ${Side(likely(x))}`,
      html: `<dl class="props two"><div><dt>Result</dt><dd>${x.won === null ? "None yet" : result(x.won)}</dd></div><div><dt>Date</dt><dd>${esc(day(x.when)) || "Not given"}</dd></div><div><dt>Likely result</dt><dd>${result(likely(x))}</dd></div><div><dt>How sure</dt><dd>${Math.round(sure(x) * 100)} in 100</dd></div></dl>
        ${same === false ? `<p class="gap8">The result is not the one past ${esc(B.units)} point to.</p>` : ""}
        <h3>Rules that apply</h3>${x.rules.length ? `<ul class="rows">${x.rules.map((i) => `<li><span class="no">${i + 1}</span><a href="${at("rule", i + 1)}">${esc(B.rules[i].text)}</a>${x.won === null ? "" : x.broke.includes(i) ? state("bad", "Broke it") : state("ok", "Followed")}</li>`).join("")}</ul>` : `<p class="hint">None of the ${num(B.rules.length)} rules applies.</p>`}
        <h3>Facts</h3>${x.facts.length ? `<ul class="dots">${x.facts.map((s) => `<li>${esc(fact(s))}</li>`).join("")}</ul>` : `<p class="hint">None that this project knows.</p>`}`,
    });
    table.redo();
  }
  /** While no line is chosen: the file as a whole, and how often each rule was broken in it. */
  function whole() {
    const el = $("#reader");
    if (!el) return;
    const done = c.lines.filter((x) => x.won !== null), won = done.filter((x) => x.won).length, as = done.filter((x) => x.won === likely(x)).length;
    const by = B.rules.map((_, i) => ({ i, n: c.lines.filter((x) => x.rules.includes(i)).length, broke: c.lines.filter((x) => x.broke.includes(i)).length })).filter((x) => x.n).sort((a, b) => b.broke - a.broke || b.n - a.n);
    el.innerHTML = `<header class="cap"><h2>The whole file</h2></header><div class="fill"><div class="sum"><dl class="props"><div><dt>Lines with a result</dt><dd>${num(done.length)} of ${num(c.lines.length)}</dd></div>${done.length ? `<div><dt>${esc(cap1(side(1)))}</dt><dd>${num(won)} (${pc(won / done.length)})</dd></div><div><dt>As past ${esc(B.units)} point to</dt><dd>${num(as)} (${pc(as / done.length)})</dd></div>` : ""}</dl>
      ${by.length ? `<h3>Rules in this file</h3><table class="mini rulelist"><colgroup><col><col style="width:64px"><col style="width:64px"></colgroup><thead><tr><th scope="col">Rule</th><th scope="col" class="r">Lines</th><th scope="col" class="r">Broke it</th></tr></thead><tbody>${by.map((x) => `<tr><th scope="row" title="${esc(B.rules[x.i].text)}"><a href="${at("rule", x.i + 1)}">${x.i + 1}. ${esc(B.rules[x.i].text)}</a></th><td class="r">${num(x.n)}</td><td class="r">${x.broke ? `<b class="red">${num(x.broke)}</b>` : "0"}</td></tr>`).join("")}</tbody></table>` : `<p class="hint gap8">No rule applies to any line.</p>`}</div></div>`;
  }
}
