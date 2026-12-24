// The frame round every page: the top band, the section bar and the status line.
import { $, $$, esc, many, num, pc } from "./lib.js";
import { P, at, cap1, day2, law, mark, state } from "./store.js";
import { icon } from "./icons.js";
import { popover } from "./panes.js";
import { doing, drop, jobs, running, whereto } from "./jobs.js";
import { numbered, opening, paragraphs } from "./law.js";
import { openCase } from "./reader.js";
import { enter, leave } from "./motion.js";

const SECTIONS = [["map", "Map"], ["rules", "Rules", () => P.book.rules.length], ["decisions", "Decisions", () => P.book.cases.length], ["rulebook", "Rule book"], ["changes", "Changes", () => P.changes], ["check", "Checks"], ["accuracy", "Testing"], ["report", "Records"]];
/** The section each page belongs to. */
export const SECTION = { "": "map", map: "map", rules: "rules", rule: "rules", decisions: "decisions", pairs: "decisions", rulebook: "rulebook", changes: "changes", change: "changes", check: "check", checks: "check", files: "check", accuracy: "accuracy", testing: "accuracy", report: "report", records: "report", activity: "report", exports: "report", settings: "settings" };
const PLACES = [["map", "Map"], ["rules", "Rules"], ["decisions", "Decisions"], ["pairs", "Pairs"], ["rulebook", "Rule book"], ["changes", "Changes"], ["check", "Check a case"], ["files", "Check a file"], ["accuracy", "Testing"], ["report", "Report"], ["activity", "Log"], ["exports", "Exports"], ["settings", "Settings"]];

/** Write the sections, keeping the links that are there. The marker under them slides to the one that is open. */
let written = "", spots = new Map();
function sections(list) {
  const el = $("#modes"), html = list.map(([href, label, n]) => `<a href="${href}">${label}${n === undefined ? "" : ` <span class="n">${num(n)}</span>`}</a>`).join("");
  if (html !== written) {
    el.innerHTML = `${html}<i id="marker"></i>`;
    written = html;
    spots = new Map();
  }
  $$("a", el).forEach((a, i) => (list[i][3] ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  marker();
}
function marker() {
  const el = $("#modes"), on = $("[aria-current]", el), m = $("#marker");
  if (!m) return;
  if (!spots.size) $$("a", el).forEach((a) => spots.set(a, [a.offsetLeft, a.offsetWidth]));
  const [x, w] = spots.get(on) || [0, 0];
  // The first placing is not a move.
  m.classList.toggle("set", !!m.style.transform && w > 0);
  m.style.opacity = w ? 1 : 0;
  if (w) m.style.transform = `translateX(${x + 12}px) scaleX(${(w - 24) / 100})`;
}
addEventListener("resize", () => (spots = new Map()));
/** Write the frame for a page. `name` is null when no project is open. */
export function shell(name) {
  const bare = name === null || !P.book, B = P.book, here = SECTION[name];
  document.body.classList.toggle("bare", bare);
  $("#projbox").hidden = $("#find").hidden = $("#findb").hidden = $("#gear").hidden = bare;
  $("#model").innerHTML = state(P.model ? "full" : "none", P.model ? "Model connected" : "No model");
  $("#model").title = P.model ? "A language model is connected, so new projects, checks and changes can be read." : "No language model is connected. Everything already found can be read; new cases cannot.";
  if (bare) {
    const now = location.hash.split("/")[1] === "new";
    sections([["#/", "Projects", undefined, !now], ["#/new", "New project", undefined, now]]);
    $("#menu").textContent = now ? "New project" : "Projects";
    $("#foot").innerHTML = `<span>${many(P.list.length, "project")}</span><span class="end">${P.model ? "Model connected" : "No model"}</span>`;
    return;
  }
  sections(SECTIONS.map(([k, label, n]) => [k === "map" ? at() : at(k), label, n?.(), k === here]));
  $("#menu").textContent = SECTIONS.find(([k]) => k === here)?.[1] || (name === "settings" ? "Settings" : "Menu");
  shut();
  $("#projname").textContent = B.title;
  $("#gear").href = at("settings");
  here === "settings" ? $("#gear").setAttribute("aria-current", "page") : $("#gear").removeAttribute("aria-current");
  const left = B.rules.filter((r) => !mark(r).decision).length;
  $("#foot").innerHTML = `<span>${num(B.cases.length)} ${esc(B.units)}, ${esc(day2(P.dates[0]))} to ${esc(day2(P.dates[1]))}</span>${B.exam?.n ? `<a href="${at("accuracy")}">${pc(B.exam.rules.right)} of ${num(B.exam.n)} held back called correctly</a>` : ""}<a href="${at("rules", "open")}">${num(left)} of ${many(B.rules.length, "rule")} to review</a><span class="end">${P.model ? "Model connected" : "No model"}</span>`;
}
function shut() {
  $("#modes").classList.remove("open");
  $("#menu").setAttribute("aria-expanded", false);
}
$("#menu").onclick = () => $("#menu").setAttribute("aria-expanded", $("#modes").classList.toggle("open"));
$("#modes").onclick = (e) => e.target.closest("a") && shut();

/* Projects */
const shutProjects = popover($("#proj"), $("#projs"), {
  onopen() {
    $("#projs").innerHTML = `${P.list.map((p) => `<a role="menuitem" class="projrow" href="#/p/${p.id}" ${p.id === P.id ? 'aria-current="true"' : ""}><b>${esc(p.title)}</b><span class="r">${num(p.cases)}</span><span>${p.from ? `${esc(day2(p.from))} to ${esc(day2(p.to))}` : ""}</span></a>`).join("")}<div class="line" role="separator"></div><a role="menuitem" href="#/new">New project</a><a role="menuitem" href="#/">All projects</a>`;
  },
});
$("#projs").addEventListener("click", (e) => e.target.closest("a") && shutProjects());

/* Work in progress */
function listJobs() {
  const all = [...jobs.values()], now = running().length;
  $("#jobbox").hidden = !all.length;
  if (!all.length) return void ($("#joblist").hidden = true);
  $("#jobs").innerHTML = `<span>${now ? `${now} running` : `${all.length} finished`}</span>${icon.down}`;
  if ($("#joblist").hidden) return;
  const held = document.activeElement?.dataset?.job;
  $("#joblist").innerHTML = `<ul>${all
    .map((j) => {
      const over = j.stage === "done" || j.stage === "failed";
      return `<li><b>${esc(j.what?.text || "Work")}</b><span class="${j.stage === "failed" ? "red" : "hint"}">${esc(j.stage === "failed" ? j.error : j.stage === "done" ? "Finished" : doing(j))}</span>${over ? "" : `<span class="track"><i style="width:${Math.round((j.at || 0) * 100)}%"></i></span>`}<span class="turn"><a href="${whereto(j)}">${j.stage === "done" ? "Open result" : "Open"}</a>${over ? `<button class="link" data-job="${j.id}">Remove</button>` : ""}</span></li>`;
    })
    .join("")}</ul>`;
  $$("[data-job]", $("#joblist")).forEach((b) => (b.onclick = () => drop(b.dataset.job)));
  if (held) ($(`[data-job="${held}"]`) || $("#jobs")).focus();
}
popover($("#jobs"), $("#joblist"), { onopen: () => queueMicrotask(listJobs) });
addEventListener("jobs", listJobs);

/* Search */
const box = $("#q"), hits = $("#hits");
let found = [], on = -1, turn = 0;
// On a phone the search field lies over the band while it is in use.
const band = $("#bar"), findb = $("#findb");
function field(open) {
  band.classList.toggle("finding", open);
  findb.setAttribute("aria-expanded", open);
  if (open) box.focus();
}
findb.onpointerdown = (e) => e.preventDefault();
findb.onclick = () => field(!band.classList.contains("finding"));
function close() {
  turn++;
  leave(hits);
  box.setAttribute("aria-expanded", false);
  box.removeAttribute("aria-activedescendant");
  on = -1;
}
async function look() {
  const typed = box.value.trim(), mine = ++turn, B = P.book;
  if (!typed || !B) return close();
  const words = typed.toLowerCase().split(/\s+/);
  const all = (s) => ((s = s.toLowerCase()), words.every((w) => s.includes(w)));
  const to = (href) => () => (location.hash = href);
  const refs = [];
  for (let i = 0; i < B.cases.length && refs.length < 6; i++) if (B.cases[i][0].toLowerCase().includes(typed.toLowerCase())) refs.push(i);
  const groups = [
    ["Pages", PLACES.filter(([, l]) => all(l)).slice(0, 4).map(([k, l]) => ({ text: l, go: to(at(k)) }))],
    ["Rules", B.rules.map((r, i) => [r, i]).filter(([r]) => all(r.text)).slice(0, 5).map(([r, i]) => ({ text: r.text, note: `Rule ${i + 1}`, go: to(at("rule", i + 1)) }))],
    [cap1(B.units), [...refs.map((i) => ({ text: B.cases[i][0], note: B.cases[i][1], go: () => openCase(i, [], true) })), { text: `Text that contains “${typed}”`, note: `Search ${num(B.cases.length)}`, go: to(`${at("decisions")}?${new URLSearchParams({ words: typed })}`) }]],
  ];
  paint(groups, true);
  // The rule book is fetched the first time someone searches.
  const text = await law().then((l) => l?.text, () => null);
  if (mine !== turn || !text) return;
  P.clauses ??= {};
  if (P.clauses.of !== B) P.clauses = { of: B, list: numbered(paragraphs(text)) };
  const some = P.clauses.list.filter((p) => all(p.text)).slice(0, 5).map((p) => ({ text: opening(p.rest, 90), note: p.full, go: to(`${at("rulebook")}?clause=${p.i}`) }));
  if (some.length) paint([...groups, ["Rule book", some]]);
}
function paint(groups, fresh) {
  found = groups.flatMap(([, list]) => list);
  if (fresh) on = 0;
  let k = 0;
  hits.innerHTML = groups.filter(([, l]) => l.length).map(([name, list], g) => `<div role="group" aria-labelledby="grp${g}"><div class="grp" id="grp${g}">${esc(name)}</div>${list.map((x) => `<div class="hit" id="hit${k}" role="option" data-i="${k++}"><span>${esc(x.text)}</span>${x.note ? `<span class="hint">${esc(x.note)}</span>` : ""}</div>`).join("")}</div>`).join("");
  if (box.getAttribute("aria-expanded") !== "true") enter(hits);
  box.setAttribute("aria-expanded", true);
  point();
}
function point() {
  $$(".hit", hits).forEach((h, i) => h.setAttribute("aria-selected", i === on));
  box.setAttribute("aria-activedescendant", `hit${on}`);
  $(`#hit${on}`)?.scrollIntoView({ block: "nearest" });
}
function choose(i) {
  const x = found[i];
  box.value = "";
  close();
  box.blur();
  x?.go();
}
box.oninput = box.onfocus = look;
box.onblur = () => setTimeout(() => document.activeElement !== box && (close(), field(false)), 150);
box.onkeydown = (e) => {
  if (e.key === "Escape") return box.getAttribute("aria-expanded") !== "true" ? (field(false), findb.offsetWidth ? findb.focus() : box.blur()) : (e.preventDefault(), close());
  if (box.getAttribute("aria-expanded") !== "true") return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    on = (on + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length;
    point();
  }
  if (e.key === "Enter") choose(on);
};
hits.onpointerdown = (e) => {
  e.preventDefault();
  const h = e.target.closest(".hit");
  if (h) choose(+h.dataset.i);
};
addEventListener("keydown", (e) => {
  const slash = e.key === "/" && !e.metaKey && !e.ctrlKey && !e.target.closest?.("input, textarea");
  const k = e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey);
  if ((!slash && !k) || $("#find").hidden) return;
  e.preventDefault();
  field(true);
  box.select();
});
