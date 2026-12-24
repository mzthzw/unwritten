// Similar decisions with different results: the list, the facts that differ, and both texts side by side.
import { $, esc, main, num, page as frame } from "../lib.js";
import { P, at, field, full, named, result } from "../store.js";
import { pane, split } from "../panes.js";
import { icon } from "../icons.js";
import { HEAD, PARTS, openCase, plain } from "../reader.js";
import { compare, pieces, trim } from "../pairing.js";
import { decisionTabs } from "./decisions.js";

/** A text in its parts, with the words the other one does not have marked. */
function prose(a, b) {
  const mark = (s) => pieces(s, b).map((x) => (x.only ? `<mark>${esc(x.text)}</mark>` : esc(x.text))).join("");
  return a.split(PARTS).map((p) => {
    const h = p.match(HEAD);
    return `${h ? `<h4>${esc(h[1])}</h4>` : ""}<p>${mark(h ? p.slice(h[0].length) : p)}</p>`;
  }).join("");
}
/** Everything recorded about both, as [name, first, second]. */
async function facts([i, j]) {
  const B = P.book, [x, y] = await Promise.all([full(i), full(j)]);
  const said = (t, id) => (t.yes.includes(id) ? "Yes" : t.no.includes(id) ? "No" : "Not stated");
  const list = (n) => P.cover[n].rules.map((r) => r + 1).join(", ") || "None";
  return [
    ["Date", B.cases[i][1], B.cases[j][1]],
    ...B.names.map((n) => [n, named(field(B.cases[i], n)) || "Not recorded", named(field(B.cases[j], n)) || "Not recorded"]),
    ["Rules that apply", list(i), list(j)],
    ...B.questions.map((q) => [q.q, said(x, q.id), said(y, q.id)]).filter(([, a, b]) => a !== "Not stated" || b !== "Not stated"),
  ];
}

export async function pairs(_, part, page) {
  const B = P.book, all = B.twins, n = part === undefined ? 1 : +part, t = all[n - 1];
  const head = (tools = "") => ({ title: "Similar pairs", facts: `${num(all.length)} pairs of similar ${esc(B.units)} with different results.`, tabs: decisionTabs("pairs"), tools });
  if (!all.length)
    return page.show(() => (main.innerHTML = frame({ ...head(), facts: "", body: `<p class="blank">No pairs were found. This needs a column that describes each case in words.</p>` })));
  if (!t) return "missing";
  const refs = [t.won, t.lost].map((x) => P.byRef.get(x.id));
  const known = refs.every((i) => i !== undefined);
  const rows = known ? compare(await facts(refs)) : null;
  const [a, b] = [t.won, t.lost].map((x) => plain(trim(x.text)));
  const step = (to, label, ic) => `<a class="iconly second ${all[to - 1] ? "" : "dead"}" ${all[to - 1] ? `href="${at("pairs", to)}"` : 'aria-disabled="true"'} aria-label="${label}" title="${label}">${ic}</a>`;
  await page.show(() => {
    page.title = `Pair ${n}`;
    const name = (x, k) => (refs[k] === undefined ? esc(x.id) : `<button class="link" data-case="${refs[k]}">${esc(x.id)}</button>`);
    const line = ([q, x, y]) => `<tr><th scope="row">${esc(q)}</th><td>${esc(x)}</td><td>${esc(y)}</td></tr>`;
    const group = (title, list) => (list.length ? `<tr class="group"><th scope="rowgroup" colspan="3">${title}, ${list.length}</th></tr>${list.map(line).join("")}` : "");
    const text = (x, k, html) => pane(name(x, k), `<div class="prose pad">${html}</div>`, { meta: esc(x.when), tools: result(!k), cls: "side" });
    main.innerHTML = frame({
      ...head(`${step(n - 1, "Previous pair", icon.left)}${step(n + 1, "Next pair", icon.right)}`),
      body: split(
        "pairlist", "cols", "a", 300,
        pane("", `<ol class="pairlist">${all.map((x, k) => `<li><a href="${at("pairs", k + 1)}" ${k + 1 === n ? 'aria-current="true"' : ""}><span class="no">${k + 1}</span><span class="nm">${x.group.filter(Boolean).map((v) => esc(named(v))).join(", ") || "Same kind of case"}</span><span class="hint">${esc(x.won.id)}, ${esc(x.lost.id)}</span><span class="r hint" title="How alike the two texts are worded">${Math.round(x.like * 100)}%</span></a></li>`).join("")}</ol>`, { label: "Pairs", fixed: `<div class="barline"><span>Pairs</span><span class="hint" style="margin-left:auto">Wording alike</span></div>` }),
        split(
          rows ? "pairfacts" : "pairnone", "rows", "a", rows ? 270 : 92,
          pane(`Pair ${n}`, rows
            ? `<div class="gridbox"><table class="grid still pairfacts"><thead><tr><th scope="col">Fact</th><th scope="col"><span>${esc(t.won.id)}</span> ${result(1)}</th><th scope="col"><span>${esc(t.lost.id)}</span> ${result(0)}</th></tr></thead><tbody>${group("Different", rows.differ)}${group("The same", rows.same)}</tbody></table></div>`
            : `<p class="pad">${refs.some((i) => i !== undefined) ? "One of these is" : "These two are"} not among the ${num(B.cases.length)} ${esc(B.units)} in the project, so their facts are not listed.</p>`,
            { meta: esc(t.group.filter(Boolean).map(named).join(", ")) }),
          `<section class="pane"><div class="barline hint">Words found in only one of the two are marked.</div>${split("pairtexts", "cols", "a", Math.round(Math.max(320, (innerWidth - 320) / 2)), text(t.won, 0, prose(a, b)), text(t.lost, 1, prose(b, a)), { min: 240, max: 1400, label: "Resize the texts" })}</section>`,
          { min: 90, max: 900, label: "Resize the facts" },
        ),
        { min: 220, max: 460, label: "Resize the list of pairs" },
      ),
    });
    main.querySelectorAll("[data-case]").forEach((x) => (x.onclick = (e) => openCase(+x.dataset.case, refs.filter((i) => i !== undefined), e.detail === 0)));
    $(".pairlist [aria-current]")?.scrollIntoView({ block: "nearest" });
  });
}
