// Every decision: filters on the left, the table in the middle, and the decision being read on the right.
import { $, $$, download, esc, fileName, kept, main, num, page as frame, pc, say } from "../lib.js";
import { P, at, called, cap1, columns, field, side, texts } from "../store.js";
import { pane, popover, split } from "../panes.js";
import { caseGrid } from "../cases.js";
import { facets } from "../facets.js";
import { chips } from "../chips.js";
import { icon, state } from "../icons.js";
import { count, parse, query as write, sift, tests } from "../filter.js";
import { once, roll } from "../motion.js";
import { touch } from "../stats.js";
import { perPeriod, timeline } from "../timeline.js";
import { summary } from "./summary.js";

export const decisionTabs = (on) => [[at("decisions"), "All decisions", on === "all"], [at("pairs"), "Similar pairs", on === "pairs", P.book.twins.length]];
export const COLUMNS = () => [
  { name: "Test", title: "Held-back test", width: 116, get: (i) => { const c = called(i); return c === null ? null : c ? 1 : 0; }, show: (i) => { const c = called(i); return c === null ? "" : state(c ? "ok" : "bad", c ? "Correct" : "Wrong"); } },
  { name: "Strongest rule", num: true, width: 104, get: (i) => (P.lead[i] < 0 ? null : P.lead[i] + 1) },
];

export async function decisions(_, part, page, query) {
  const B = P.book, N = B.cases.length, list = P.periods.list;
  const f = parse(query, B.names, N);
  // A year in an old address is shown on the timeline, like any other period.
  if (f.year) {
    const [a, b] = [f.year.reduce((x, y) => (x < y ? x : y)), f.year.reduce((x, y) => (x > y ? x : y))];
    const in_ = list.filter((p) => p.year >= a && p.year <= b);
    if (in_.length && new Set(in_.map((p) => p.year)).size === f.year.length) (f.span = [in_[0].from, in_.at(-1).to]), delete f.year;
  }
  let text = f.words ? await texts() : null;
  const order = [...P.line.order].reverse(), wins = Uint8Array.from(B.cases, (c) => c[2]);
  const names = columns();
  const every = ["Date", "Result", "Rules", "Broken", ...COLUMNS().map((c) => c.name), ...names];
  const some = () => (kept.get(`columns:${P.id}`, null) || ["Date", "Result", "Rules", "Broken", ...names.slice(0, 3)]).filter((n) => every.includes(n));
  let g, fc, tl, sum;
  const data = () => ({ book: B, cover: P.cover, lead: P.lead, place: P.line.place, held: P.held, text });
  let sifted = sift(order, tests(f, data())), found = sifted.found;
  await page.show(() => {
    page.title = "Decisions";
    P.words = f.words || "";
    main.innerHTML = frame({
      title: "Decisions",
      facts: `${num(N)} ${esc(B.units)}, ${list[0].label} to ${list.at(-1).label}. ${pc(P.wins / N)} ${esc(side(1))}.`,
      tabs: decisionTabs("all"),
      body: split(
        "facets", "cols", "a", 272,
        `<section class="pane facets" id="facets" aria-label="Filters"><header class="cap onphone"><h2>Filters</h2><div class="tools"><button class="small" id="fdone">Show ${esc(B.units)}</button></div></header><div class="fill"><div class="fword"><label for="words">Words in the text</label><input type="search" id="words" value="${esc(f.words || "")}" autocomplete="off"><p class="status" role="status" id="wst"></p></div>
          <div class="facet"><h3>Date</h3><div id="time"></div></div><div id="fc"></div></div></section>`,
        split(
          "reader", "cols", "b", 380,
          pane("", `<div id="g" class="every"></div>`, { label: cap1(B.units), fixed: `<div class="barline list"><p class="many" role="status"><b id="n"></b> of ${num(N)}</p><button class="small second onphone" id="ff" aria-controls="facets">Filters</button><span id="chips" class="chips"></span><div class="tools"><div class="drop"><button class="small second" id="cols">${icon.columns}Columns</button><div class="menu colmenu" id="colmenu" hidden></div></div><button class="small second" id="csv">Export</button></div></div>` }),
          `<section class="pane" id="reader" aria-label="Reading pane"></section>`,
          { min: 320, max: 760, label: "Resize the reading pane" },
        ),
        { min: 220, max: 420, label: "Resize the filters" },
      ),
    });
    wire();
    page.later(() => {
      g = caseGrid($("#g"), found, { tall: true, rules: true, every: true, most: names.length, extra: COLUMNS(), base: order, empty: `No ${B.unit} matches these filters. Remove one above.` });
      showColumns();
      $("#n").textContent = num(found.length);
    });
    page.later(() => {
      tl = timeline($("#time"), { small: true, change: () => ((f.span = tl.span()) || delete f.span, tl.busy() ? brushed() : apply()) });
      if (f.span) {
        const t = touch(list, f.span);
        tl.put([t.a, t.b], false);
      }
      fc = facets($("#fc"), f, () => apply(true));
    });
    page.later(() => (fc.update(sifted), strip()));
    page.later(rest);
  });

  function rest() {
    sum = summary($("#reader"));
    sum(found);
  }
  /** Run the filters. `slides` moves the rows that stay to their new places. */
  function apply(slides, dragging) {
    if (!fc) return;
    sifted = sift(order, tests(f, data()));
    found = sifted.found;
    roll($("#n"), found.length, (v) => num(Math.round(v)));
    fc.update(sifted);
    g.set(found, slides);
    if (dragging) return aside();
    // The panel and the timeline follow in the next frame.
    settled();
  }
  const settled = once(() => $("#fc") && (aside(), strip()));
  const aside = () => sum && !$("#reader .case") && sum(found);
  /** The timeline, the filters in words, and the address. */
  function strip() {
    const mask = new Uint8Array(N);
    for (const i of sifted.of("span")) mask[i] = 1;
    tl.set(perPeriod(mask, wins));
    chips($("#chips"), f, () => (sync(), apply(true)));
    const k = count(f);
    $("#ff").textContent = k ? `Filters (${k})` : "Filters";
    $("#fdone").textContent = `Show ${num(found.length)} ${found.length === 1 ? B.unit : B.units}`;
    clearTimeout(page.wait);
    page.wait = setTimeout(() => $("#fc") && history.replaceState(null, "", at("decisions") + write(f)), 200);
  }
  const brushed = once(() => $("#fc") && apply(false, true));
  /** A chip was removed: the timeline and the words follow. */
  function sync() {
    if (!f.span) tl.put(null, false);
    if (!f.words) ($("#words").value = ""), (P.words = "");
  }
  function showColumns() {
    const on = some();
    g.show(["Reference", ...on]);
    // Every chosen column keeps a readable width; past the pane's edge the table scrolls sideways.
    $("#g").style.setProperty("--min", `${120 + on.reduce((w, n) => w + (names.includes(n) ? 112 : n === "Date" ? 70 : n === "Result" ? 124 : n === "Strongest rule" ? 104 : n === "Test" ? 116 : 64), 0)}px`);
  }
  function wire() {
    let wait, unsheet;
    $("#words").oninput = (e) => {
      clearTimeout(wait);
      wait = setTimeout(async () => {
        const w = e.target.value.trim(), box = $("#wst");
        if (w && !text) {
          box.textContent = `Reading the text of ${num(N)} ${B.units}`;
          try {
            text = await texts();
          } catch (x) {
            if (box.isConnected) (box.textContent = x.message), box.classList.add("red");
            return;
          }
          if (!box.isConnected || e.target.value.trim() !== w) return;
          box.textContent = "";
        }
        w ? (f.words = w) : delete f.words;
        P.words = w;
        apply();
      }, 180);
    };
    const menu = $("#colmenu");
    popover($("#cols"), menu, {
      onopen() {
        const on = some();
        menu.innerHTML = every.map((n) => `<label class="tick"><input type="checkbox" value="${esc(n)}" ${on.includes(n) ? "checked" : ""}>${esc(n)}</label>`).join("");
        $$("input", menu).forEach((x) => (x.onchange = () => (kept.set(`columns:${P.id}`, $$("input:checked", menu).map((y) => y.value)), showColumns())));
      },
    });
    // On a phone the filters are a page of their own over the table.
    const sheet = (open) => {
      $("#facets").classList.toggle("open", open);
      for (const x of ["#bar", "#sections", "#foot", ".head", "#facets ~ .split"]) $(x).inert = open;
      open ? $("#fdone").focus() : $("#ff").focus();
    };
    $("#ff").onclick = () => sheet(true);
    $("#fdone").onclick = () => sheet(false);
    $("#facets").onkeydown = (e) => {
      if (e.key !== "Escape" || !$("#facets").classList.contains("open")) return;
      e.preventDefault();
      sheet(false);
    };
    unsheet = () => $("#facets")?.classList.contains("open") && sheet(false);
    $("#csv").onclick = () => exportDecisions(g.all());
    const back = () => $("#g") && (rest(), g.redo(), say("Summary"));
    addEventListener("unread", back);
    page.clean = () => (unsheet(), removeEventListener("unread", back), clearTimeout(page.wait), clearTimeout(wait));
  }
}
export function exportDecisions(ids, name = "decisions") {
  const B = P.book;
  download(fileName(B.title, name), [["Reference", "Date", "Result", ...B.names, "Rules that apply", "Rules broken"], ...ids.map((i) => [B.cases[i][0], B.cases[i][1], side(B.cases[i][2]), ...B.names.map((n) => field(B.cases[i], n)), P.cover[i].rules.map((r) => B.rules[r].text).join(" "), P.cover[i].broke.map((r) => B.rules[r].text).join(" ")])]);
}
