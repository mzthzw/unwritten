import { $, act, api, day, esc, main, num, panel, save, twice } from "../lib.js";
import { P, at, projects } from "../store.js";
import { grid } from "../grid.js";
import { pane, split } from "../panes.js";

export async function activity() {
  const log = await api(`/api/project/${P.id}/activity`);
  main.innerHTML = pane("Log", `<div id="g"></div>`, { h: 1, meta: `${num(log.length)} entries` });
  const time = (s) => `${day(s)}, ${s.slice(11, 16)}`;
  grid($("#g"), {
    rows: log,
    label: "Log",
    empty: "Nothing recorded yet.",
    cols: [
      { name: "Time", cls: "keep", width: 170, get: (x) => x.at, show: (x) => time(x.at) },
      { name: "What", get: (x) => x.what },
      { name: "Item", get: (x) => x.about, show: (x) => (x.to ? `<a href="${at(x.to)}">${esc(x.about)}</a>` : esc(x.about)) },
    ],
  });
}

export async function settings() {
  const B = P.book;
  const info = P.list.find((p) => p.id === P.id) || {};
  const s = await api(`/api/project/${P.id}/settings`);
  const m = s.map || {};
  const rows = [["Result", m.outcome], ["Counts as a yes", (m.won || []).join(", ")], ["Date", m.date], ["Description", m.text], ["Reference", m.id], ["Facts", (m.fields || []).join(", ")]];
  main.innerHTML = split("settings", "cols", 42, pane("Settings", `
      ${panel("Project", info.sample ? `<dl class="props"><dt>Name</dt><dd>${esc(B.title)}</dd></dl><p class="hint">Supplied with the program. It cannot be renamed or deleted.</p>` : `<form id="ren"><label class="f">Name<input type="text" id="name" maxlength="80" value="${esc(B.title)}"></label><div class="turn"><button>Save</button><p class="status" role="status"></p></div></form>`)}
      ${panel("Export", `<p>Rules, tests, reviews and settings in one JSON file. Decisions are not included.</p><div class="turn"><button class="second" id="json">Export JSON</button></div>`)}
      ${info.sample ? "" : panel("Delete project", `<p>Removes the decisions, rules, reviews, tested changes and file checks from this computer.</p><div class="turn"><button class="second" id="del">Delete project</button><p class="status" role="status" id="ds"></p></div>`)}`, { h: 1 }), pane("File", `${panel("Columns", `<dl class="props">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v ? esc(v) : `<span class="hint">None</span>`}</dd>`).join("")}</dl><p class="hint">Files you check must use the same column names.</p>`)}
      ${B.questions.length ? panel(`Facts read from the text (${B.questions.length})`, `<ul class="rows">${B.questions.map((q) => `<li>${esc(q.q)}</li>`).join("")}</ul>`) : ""}`));
  $("#json").onclick = () => {
    const { title, won, lost, source, law_name, seal, stats, exam, rules, questions } = B;
    save("unwritten-project.json", JSON.stringify({ title, won, lost, source, law_name, seal, stats, exam, rules: rules.map(({ cases, ...r }) => ({ ...r, decisions: cases.length })), questions, reviews: P.reviews, columns: m }, null, 2), "application/json");
  };
  const f = $("#ren");
  if (f)
    f.onsubmit = (e) => {
      e.preventDefault();
      act($("button", f), $(".status", f), async (t) => {
        await api(`/api/project/${P.id}/rename`, { title: $("#name").value });
        await projects();
        B.title = P.list.find((p) => p.id === P.id).title;
        t.textContent = "Saved";
        dispatchEvent(new Event("reviewed"));
      });
    };
  const d = $("#del");
  if (d)
    twice(d, () =>
      act(d, $("#ds"), async () => {
        await api(`/api/project/${P.id}/delete`, {});
        P.id = P.book = null;
        location.hash = "#/";
      }),
    );
}
