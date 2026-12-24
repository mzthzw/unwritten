// The project's name, the columns it was made from and the facts read from its texts.
import { $, act, api, day, esc, facts, main, num, page as frame, part, problems, twice } from "../lib.js";
import { P, at, projects } from "../store.js";
import { pane, split } from "../panes.js";
import { projectFile } from "../exports.js";
import { asked } from "../judge.js";

const plain = (v) => num(Math.round(v * 100) / 100);
/** Number columns are grouped in bands. The edges are the ones used when the project was made. */
const bands = (e) => (e?.length ? [`up to ${plain(e[0])}`, ...e.slice(1).map((v, i) => `${plain(e[i])} to ${plain(v)}`), `over ${plain(e.at(-1))}`].join(", ") : "");

export async function settings(_, part_, page) {
  const B = P.book, info = P.list.find((p) => p.id === P.id) || {}, s = await api(`/api/project/${P.id}/settings`), m = s.map || {}, edges = s.edges || {};
  const as = (n) => m.columns?.[n] || n, [used, others] = B.scorer ? asked(B) : [[], B.questions];
  const rows = [
    m.outcome && [m.outcome, "Result", `Counts as ${esc(B.won)}: ${esc((m.won || []).join(", "))}`], m.date && [m.date, "Date", "Decides which are held back for testing"], m.text && [m.text, "Description", "Facts are read from it"], m.id && [m.id, "Reference", ""],
    ...(m.fields || []).map((n) => [n, "Fact", [as(n) === n ? "" : `Shown as ${esc(as(n))}`, bands(edges[n])].filter(Boolean).join(". ")]),
  ].filter(Boolean);
  const question = (q) => {
    const by = B.rules.flatMap((r, n) => ([...r.conds, ...r.unless.flat()].some((c) => c.startsWith(`${q.id}:`)) ? [n + 1] : []));
    return `<tr><th scope="row" class="wrap">${esc(q.q)}</th><td class="r"><span class="narrow">Rules: </span>${by.map((n) => `<a href="${at("rule", n)}">${n}</a>`).join(", ") || `<span class="hint">None</span>`}</td></tr>`;
  };
  await page.show(() => {
    main.innerHTML = frame({
      title: "Settings",
      facts: info.sample ? "Supplied with the program, so it cannot be renamed or deleted." : `Created ${esc(day(s.created || info.created))}.`,
      body: split("settings", "cols", "a", 420,
        pane("", `${info.sample ? part("Project", facts([["Name", esc(B.title)]])) : part("Name", `<form id="ren" novalidate><div id="wrong"></div><label class="f" for="name">Project name<input type="text" id="name" maxlength="80" autocomplete="off" value="${esc(B.title)}"></label><div class="turn"><button>Save</button><p class="status" role="status"></p></div></form>`)}
          ${part("Words used", facts([["Results", `${esc(B.won)}, ${esc(B.lost)}`], ["One case", esc(B.unit)], B.law_name && ["Rule book", `<a href="${at("rulebook")}">${esc(B.law_name)}</a>`]]))}
          ${part("Export", `<p>Rules, tests, reviews and settings in one JSON file. ${esc(B.units[0].toUpperCase() + B.units.slice(1))} are not included.</p><div class="turn"><button class="second" id="json">Export JSON</button><p class="status" role="status" id="js"></p></div>`)}
          ${info.sample ? "" : part("Delete project", `<p>Removes the ${esc(B.units)}, rules, reviews, tested changes and file checks from this computer.</p><div class="turn"><button class="second" id="del">Delete project</button><p class="status" role="status" id="ds"></p></div>`)}`, { label: "Project" }),
        pane("", `<div class="gridbox"><table class="grid still list2 colset"><caption>Columns</caption><thead><tr><th scope="col">In the file</th><th scope="col">Used as</th><th scope="col">Detail</th></tr></thead><tbody>${rows.map(([name, use, what]) => `<tr><th scope="row" class="wrap">${esc(name)}</th><td>${use}</td><td class="wrap">${what}</td></tr>`).join("")}</tbody></table></div><p class="blank hint">Files you check are matched to these column names.</p>
          ${B.questions.length ? `<div class="gridbox"><table class="grid still list2 asks"><caption>Facts read from the text, ${num(B.questions.length)}</caption><thead><tr><th scope="col">Question</th><th scope="col" class="r">Rules that use it</th></tr></thead><tbody>${[...used, ...others].map(question).join("")}</tbody></table></div>` : ""}`, { label: "Columns and facts" }),
        { min: 300, max: 700, label: "Resize the project settings" }),
    });
    $("#json").onclick = () => act($("#json"), $("#js"), projectFile);
    const f = $("#ren");
    if (f) f.onsubmit = (e) => {
      e.preventDefault();
      const title = $("#name").value.trim();
      problems($("#wrong"), title ? [] : [["Enter a project name", "name"]]);
      if (title) act($("button", f), $(".status", f), async (t) => {
        await api(`/api/project/${P.id}/rename`, { title });
        await projects();
        B.title = P.list.find((p) => p.id === P.id).title;
        t.textContent = "Saved";
        dispatchEvent(new Event("reviewed"));
      });
    };
    const d = $("#del");
    if (d) twice(d, () => act(d, $("#ds"), async () => {
      await api(`/api/project/${P.id}/delete`, {});
      P.id = P.book = null;
      location.hash = "#/";
    }));
  });
}
