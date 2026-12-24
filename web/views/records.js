// What has been done in the project, and the files that can be taken out of it.
import { $, $$, act, api, esc, many, main, num, page as frame } from "../lib.js";
import { P, at, called, cap1 } from "../store.js";
import { breathe } from "../motion.js";
import { grid } from "../grid.js";
import { pane } from "../panes.js";
import { dropdown } from "../pick.js";
import { clock, logFile, projectFile } from "../exports.js";
import { exportRules } from "./rules.js";
import { exportDecisions } from "./decisions.js";

export const recordTabs = (on) => [["report", "Report"], ["activity", "Log"], ["exports", "Exports"]].map(([to, name]) => [at(to), name, on === to]);

export async function activity(_, part, page) {
  const log = await api(`/api/project/${P.id}/activity`), kind = (x) => x.what.split(":")[0], kinds = new Map();
  for (const x of log) kinds.set(kind(x), (kinds.get(kind(x)) || 0) + 1);
  await page.show(() => {
    main.innerHTML = frame({
      title: "Log",
      facts: log.length ? `${many(log.length, "entry", "entries")}, newest first.` : "Nothing recorded yet.",
      tools: log.length ? `<button class="second" id="csv">Export</button>` : "",
      tabs: recordTabs("activity"),
      body: pane("", `<div id="g"></div>`, { label: "Log", fixed: kinds.size > 1 ? `<div class="barline"><label class="inline">Show ${dropdown('id="kind"', "Show", [["", "All", num(log.length)], ...[...kinds].sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, k, num(n)])])}</label></div>` : "" }),
    });
    if (log.length) $("#csv").onclick = () => logFile(log);
    page.later(() => {
      const g = grid($("#g"), {
        rows: log, label: "Log", empty: "Nothing recorded yet.", tall: true, sort: [0, false],
        cols: [
          { name: "Time", cls: "keep", width: 160, phone: "d", get: (x) => x.at, show: (x) => clock(x.at) },
          { name: "What", width: 280, phone: "c", get: (x) => x.what },
          { name: "Item", phone: "a", get: (x) => x.about, show: (x) => (x.to ? `<a href="${at(x.to)}" title="${esc(x.about)}">${esc(x.about)}</a>` : `<span title="${esc(x.about)}">${esc(x.about)}</span>`) },
        ],
      });
      if ($("#kind")) $("#kind").onchange = (e) => g.set(e.target.value ? log.filter((x) => kind(x) === e.target.value) : log, true);
    });
  });
}

export async function exports(_, part, page) {
  const B = P.book, log = await api(`/api/project/${P.id}/activity`), all = B.cases.map((_, i) => i), wrong = all.filter((i) => called(i) === false);
  const files = [
    ["Rules", "CSV", many(B.rules.length, "rule"), "Conditions, exceptions, how often each was followed, the passage in the rule book, and the review.", exportRules],
    [cap1(B.units), "CSV", many(all.length, B.unit, B.units), "Reference, date, result, every column, the rules that apply and the rules broken.", () => exportDecisions(all)],
    wrong.length && [`Called wrongly on the test`, "CSV", many(wrong.length, B.unit, B.units), "The same columns, for the held-back test only.", () => exportDecisions(wrong, "called-wrongly")],
    log.length && ["Log", "CSV", many(log.length, "entry", "entries"), "Time, what was done and to which item.", () => logFile(log)],
    ["Project", "JSON", "One file", `Rules, tests, reviews and settings. ${cap1(B.units)} are not included.`, projectFile],
  ].filter(Boolean);
  await page.show(() => {
    main.innerHTML = frame({
      title: "Exports",
      facts: "Files are made on this computer from what is on screen now.",
      tabs: recordTabs("exports"),
      body: pane("", `<div class="gridbox"><table class="grid still list2 outs"><thead><tr><th scope="col">File</th><th scope="col">Type</th><th scope="col">Size</th><th scope="col" class="less2">What is in it</th><th scope="col"><span class="vh">Download</span></th></tr></thead><tbody>
        <tr><th scope="row">Report</th><td>PDF</td><td>${many(B.rules.length, "rule")}</td><td class="wrap less2">Findings, test, method and limits, laid out to be printed.</td><td class="r"><a class="button small second" href="${at("report")}">Open to print</a></td></tr>
        ${files.map(([name, type, size, what], i) => `<tr><th scope="row">${esc(name)}</th><td>${type}</td><td>${size}</td><td class="wrap less2">${what}</td><td class="r"><button class="small second" data-f="${i}" aria-label="Download ${esc(name)}, ${type}">Download</button></td></tr>`).join("")}</tbody></table></div><p class="blank status" role="status" id="s">${B.units[0].toUpperCase() + B.units.slice(1)} chosen with filters, a tested change and a checked file are each exported from their own page.</p>`, { label: "Exports" }),
    });
    $$("[data-f]").forEach((b) => (b.onclick = () => act(b, $("#s"), async (s) => {
      const [name, type, , , make] = files[b.dataset.f];
      s.textContent = `Making ${name}`;
      await breathe();
      await make();
      s.textContent = `${name}, ${type}, downloaded.`;
    })));
  });
}
