// Every project on this computer.
import { $, api, day, esc, main, many, num, page as frame, pc, twice } from "../lib.js";
import { P, day2, projects } from "../store.js";
import { grid } from "../grid.js";
import { pane } from "../panes.js";

export async function list(page, said = "") {
  await projects();
  await page.show(() => {
    page.title = "Projects";
    main.innerHTML = frame({
      title: "Projects",
      facts: P.list.length ? `${many(P.list.length, "project")} on this computer.` : "No projects on this computer yet.",
      tools: `<p class="status" role="status" id="s">${esc(said)}</p><a class="button" href="#/new">New project</a>`,
      body: pane("", `${P.model ? "" : `<p class="notice wide">No language model was found. Columns can be analysed. Written cases, wording and rule book comparison are off until you sign in to Claude Code or set up the API and restart the program.</p>`}<div id="g"></div>`, { label: "Projects" }),
    });
    grid($("#g"), {
      label: "Projects", rows: P.list, sort: [-1, false], empty: `None yet. <a href="#/new">Make one from a file of past decisions</a>`,
      cols: [
        { name: "Project", phone: "a", get: (p) => p.title, show: (p) => `<a href="#/p/${p.id}">${esc(p.title)}</a>` },
        { name: "Decisions", num: true, width: 92, phone: "b", get: (p) => p.cases, show: (p) => `${num(p.cases)}<span class="narrow"> decisions</span>` },
        { name: "Period", width: 196, less: 3, phone: "c", get: (p) => p.from, show: (p) => `${esc(day2(p.from))} to ${esc(day2(p.to))}` },
        { name: "Rules", num: true, width: 66, phone: "d", get: (p) => p.rules, show: (p) => `${num(p.rules)}<span class="narrow"> rules</span>` },
        { name: "Outside the rule book", num: true, width: 158, less: 2, get: (p) => p.outside, show: (p) => p.outside ?? `<span class="hint">No rule book</span>` },
        { name: "To review", num: true, width: 90, less: 4, get: (p) => p.open },
        { name: "Called correctly", num: true, width: 124, less: 4, get: (p) => p.right, show: (p) => pc(p.right) },
        { name: "Created", width: 104, less: 2, get: (p) => p.created, show: (p) => (p.sample ? `<span class="hint">Supplied</span>` : esc(day(p.created))) },
        { name: "", width: 126, less: 3, cls: "r keep", show: (p) => (p.sample ? "" : `<button class="small second" data-del="${p.id}" aria-label="Delete ${esc(p.title)}">Delete</button>`) },
      ],
    });
    // One listener for every Delete button, because the table writes its rows again when it is sorted.
    $("#g").addEventListener("click", (e) => {
      const b = e.target.closest("[data-del]");
      if (!b || b.onclick) return;
      twice(b, async () => {
        const name = P.list.find((p) => p.id === b.dataset.del)?.title;
        b.disabled = true;
        try {
          await api(`/api/project/${b.dataset.del}/delete`, {});
          if (P.id === b.dataset.del) P.id = P.book = null;
          await list(page, `${name} deleted.`);
        } catch (err) {
          b.disabled = false;
          $("#s").className = "status red";
          $("#s").textContent = err.message;
        }
      });
      b.onclick();
    });
  });
}
