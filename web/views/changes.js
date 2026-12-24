// Changes: a form for a new one and every change tested so far.
import { $, act, api, day, esc, many, main, num, page as frame, part, problems } from "../lib.js";
import { P, at, changeState, side } from "../store.js";
import { effect } from "../effect.js";
import { pane, split } from "../panes.js";
import { job } from "../jobs.js";
import { enter } from "../motion.js";

export const NO_MODEL = "Needs a language model. Sign in to Claude Code or set up the API, then restart the program.";
/** The results of the decisions compared, as one bar. What would change is hatched. `won` is how many are the first result. */
export const resultBar = (e, won, name, cls = "") => {
  const [a, b] = e.seg;
  return `<div class="ebar ${cls}" role="img" aria-label="${name}: ${num(won)} ${esc(side(1))}, ${num(e.n - won)} ${esc(side(0))}"><i class="one" style="width:${(won / e.n) * 100}%"></i><i class="two"></i>${e.differ.length ? `<b style="left:${a * 100}%;width:${(b - a) * 100}%"></b>` : ""}</div>`;
};
/** Every change as a short list, for the side of an open one. */
export const changeList = (all, id) => `<ol class="clist">${all.map((x) => `<li><a href="${at("change", x.id)}" ${x.id === id ? 'aria-current="true"' : ""}><span class="tx">${esc(x.text)}</span><span class="hint">${num(x.different)} of ${num(x.covered)} would change</span>${changeState(x.status || "Draft")}</a></li>`).join("")}</ol>`;

export async function changes(_, id, page, query = "") {
  const pid = P.id, all = await api(`/api/project/${pid}/changes`);
  let said = query;
  try {
    said = decodeURIComponent(query);
  } catch {
    // Text with a lone % sign is used as it is.
  }
  P.changes = all.length;
  const B = P.book;
  await page.show(() => {
    main.innerHTML = frame({
      title: "Changes",
      facts: `Applies a proposed rule to past ${esc(B.units)} and shows which results would change.`,
      body: split(
        "newchange", "cols", "a", 380,
        pane("", part("New change", `<form id="f" novalidate><div id="wrong"></div><label class="f" for="t">Rule in one sentence<textarea id="t" rows="5" maxlength="1000" aria-describedby="th">${esc(said)}</textarea></label>
          <p class="hint" id="th">Say who it covers and what the result should be.</p><div class="turn"><button>Test the change</button><p class="status" role="status">${P.model ? "" : NO_MODEL}</p></div></form>`), { label: "New change" }),
        pane("Tested", all.length
          ? `<div class="gridbox"><table class="grid still list2"><thead><tr><th scope="col">Change</th><th scope="col">Status</th><th scope="col" class="r">Would change</th><th scope="col" class="r less3">Covered</th><th scope="col" class="size">Now and after</th><th scope="col" class="less2">Clause</th><th scope="col" class="less1">Owner</th><th scope="col" class="less2">Tested</th></tr></thead><tbody>${all.map((x) => `<tr data-k="${x.id}"><th scope="row" class="wrap"><a href="${at("change", x.id)}">${esc(x.text)}</a></th><td>${changeState(x.status || "Draft")}</td><td class="r"><b>${num(x.different)}</b><span class="narrow"> of ${num(x.covered)} would change</span></td><td class="r less3">${num(x.covered)}</td><td class="size"><span data-size="${x.id}"></span></td><td class="less2">${x.clause ? "Written" : `<span class="hint">None</span>`}</td><td class="less1">${esc(x.owner) || `<span class="hint">None</span>`}</td><td class="less2">${esc(day(x.created))}</td></tr>`).join("")}</tbody></table></div>`
          : `<p class="blank">Nothing tested yet.</p>`, { meta: all.length ? many(all.length, "change") : "" }),
        { min: 300, max: 620, label: "Resize the form" },
      ),
    });
    const rows = $(".list2 tbody");
    if (rows)
      rows.onclick = (e) => {
        const row = e.target.closest("[data-k]");
        if (row && !e.target.closest("a")) location.hash = at("change", row.dataset.k);
      };
    // The two bars need each change's own file, so they are drawn as those arrive, in room kept for them.
    page.later(async () => {
      for (const x of all) {
        const c = await api(`/api/project/${pid}/changes/${x.id}`).catch(() => null), el = $(`[data-size="${x.id}"]`);
        if (!el || P.id !== pid) return;
        const e = c && effect(c, B.cases, P.line.place);
        if (e?.n) el.innerHTML = resultBar(e, e.now, "Now", "small") + resultBar(e, e.then, "With the change", "small");
        enter(el);
      }
    });
    if (said) $("#t").focus({ preventScroll: true });
    $("#f").onsubmit = (e) => {
      e.preventDefault();
      const text = $("#t").value.trim();
      problems($("#wrong"), [...(text ? [] : [["Write the rule to test", "t"]]), ...(P.model ? [] : [[NO_MODEL]])]);
      if (!text || !P.model) return;
      act($("#f button"), $("#f .status"), async (s) => {
        const made = await job(`/api/project/${pid}/change`, { text }, s, { kind: "change", pid, what: { text } });
        if (P.id === pid && $("#f")) location.hash = at("change", made);
      });
    };
  });
}
