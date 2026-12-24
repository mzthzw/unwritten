import { $, $$, api, day, esc, main, num, pc, twice } from "../lib.js";
import { P, day2, projects } from "../store.js";
import { grid } from "../grid.js";
import { pane } from "../panes.js";

export async function list() {
  await projects();
  main.innerHTML = pane("Projects", `${P.model ? "" : `<p class="notice">No language model was found. Columns can be analysed. Written cases, wording and rule book comparison are off until you sign in to Claude Code or set up the API and restart the program.</p>`}<div id="g"></div>`, { h: 1, meta: `<span id="s" role="status"></span>`, tools: `<a class="button small" href="#/new">New project</a>` });
  grid($("#g"), {
    label: "Projects",
    rows: P.list,
    cols: [
      { name: "Project", get: (p) => p.title, show: (p) => `<a href="#/p/${p.id}">${esc(p.title)}</a>` },
      { name: "Decisions", num: true, get: (p) => p.cases, show: (p) => num(p.cases) },
      { name: "Period", opt: true, get: (p) => p.from, show: (p) => `${esc(day2(p.from))} to ${esc(day2(p.to))}` },
      { name: "Rules", num: true, get: (p) => p.rules },
      { name: "Outside the rule book", num: true, opt: true, get: (p) => p.outside, show: (p) => p.outside ?? `<span class="hint">no rule book</span>` },
      { name: "To review", num: true, get: (p) => p.open },
      { name: "Called correctly", num: true, opt: true, get: (p) => p.right, show: (p) => pc(p.right) },
      { name: "Created", opt: true, get: (p) => p.created, show: (p) => (p.sample ? `<span class="hint">Supplied</span>` : esc(day(p.created))) },
      { name: "", opt: true, cls: "r", show: (p) => (p.sample ? "" : `<button class="small" data-del="${p.id}" aria-label="Delete ${esc(p.title)}">Delete</button>`) },
    ],
  });
  $$("[data-del]").forEach((b) =>
    twice(b, async () => {
      try {
        await api(`/api/project/${b.dataset.del}/delete`, {});
        if (P.id === b.dataset.del) P.id = P.book = null;
        await list();
        $("#s").textContent = "Project deleted.";
      } catch (e) {
        $("#s").textContent = e.message;
      }
    }),
  );
}
