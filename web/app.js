// Pages and addresses. #/ lists projects, #/new makes one, #/p/<project>/<page> opens one.
import { $, $$, esc, main, num, pc } from "./lib.js";
import { P, at, day2, mark, open, projects } from "./store.js";
import { openCase, shutCase } from "./case.js";
import { pane } from "./panes.js";
import { forget } from "./press.js";
import { list } from "./views/projects.js";
import { create } from "./views/new.js";
import { rules } from "./views/rules.js";
import { rulebook } from "./views/rulebook.js";
import { changes } from "./views/changes.js";
import { check } from "./views/check.js";
import { files } from "./views/files.js";
import { pairs } from "./views/pairs.js";
import { accuracy } from "./views/accuracy.js";
import { report } from "./views/report.js";
import { activity, settings } from "./views/records.js";

const MODES = [["", "Rules"], ["rulebook", "Rule book"], ["pairs", "Pairs"], ["changes", "Changes"], ["check", "Check a case"], ["files", "Check a file"], ["accuracy", "Accuracy"], ["report", "Report"], ["activity", "Log"], ["settings", "Settings"]];
const PAGES = { "": rules, rules, rule: rules, decisions: rules, pairs, rulebook, changes, change: changes, check, files, accuracy, report, activity, settings };
const PARENT = { rules: "", rule: "", decisions: "", change: "changes" };
const page = {};
let turn = 0;

/** The line above and the line below every page. `tab` is null when no project is open. */
function shell(tab) {
  const bare = tab === null;
  $("#modes").hidden = $("#find").hidden = $("#proj").hidden = $("#menu").hidden = bare;
  $("#top").hidden = !bare;
  shut();
  const here = location.hash.split("/").slice(0, 2).join("/") || "#/";
  $$("#top a").forEach((a) => (a.getAttribute("href") === here ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  const model = P.model ? "Language model connected" : "No language model";
  if (bare) return void ($("#facts").textContent = model);
  const B = P.book;
  const open = B.rules.filter((r) => !mark(r).decision).length;
  $("#pick").innerHTML = P.list.map((p) => `<option value="${p.id}" ${p.id === P.id ? "selected" : ""}>${esc(p.title)}</option>`).join("");
  $("#modes").innerHTML = MODES.map(([k, label]) => `<a href="${k ? at(k) : at()}" ${k === tab ? 'aria-current="page"' : ""}>${label}</a>`).join("");
  $("#facts").innerHTML = [`${num(B.cases.length)} ${esc(B.units)}, ${esc(day2(B.seal.from))} to ${esc(day2(B.seal.to))}`, `${pc(B.exam.rules.right)} of ${num(B.exam.n)} held back called correctly`, `${open} of ${B.rules.length} rules to review`, model].map((x) => `<span>${x}</span>`).join("");
}
function shut() {
  $("#modes").classList.remove("open");
  $("#menu").setAttribute("aria-expanded", false);
}
function message(title, text) {
  main.innerHTML = pane(title, `<div class="in"><p>${esc(text)}</p><div class="turn"><a class="button" href="#/">Projects</a></div></div>`, { h: 1 });
}

async function route() {
  const mine = ++turn;
  page.clean?.();
  page.clean = page.redo = page.title = null;
  shutCase();
  let stay = false;
  const [path, query = ""] = location.hash.replace(/^#\/?/, "").split(/\?(.*)/s);
  const [area = "", id, name = "", part] = path.split("/");
  $("#read").textContent = "";
  try {
    if (area === "" || area === "new") {
      forget();
      if (!P.list.length) await projects();
      shell(null);
      await (area ? create(id, page) : list());
      if (mine === turn) shell(null);
    } else if (area === "p" && name in PAGES) {
      if (P.id !== id || !P.book) main.innerHTML = `<p class="wait">Loading</p>`;
      if (!P.list.some((p) => p.id === id)) await projects();
      await open(id);
      if (mine !== turn) return;
      shell(PARENT[name] ?? name);
      if (PAGES[name] !== rules) forget();
      const did = await PAGES[name](name, part, page, PAGES[name] === rules ? query : decodeURIComponent(query));
      if (did === "missing") {
        $$("#modes [aria-current]").forEach((a) => a.removeAttribute("aria-current"));
        message("Not found", "This project has no page at that address.");
      }
      stay = did === "stay";
    } else {
      shell(null);
      message("Not found", "There is no page at that address.");
    }
  } catch (e) {
    if (mine !== turn) return;
    if (!P.book) shell(null);
    message("This page could not be opened", location.protocol === "file:" ? "Open it through the program: run uv run python -m unwritten.server in its folder." : e.message);
  }
  document.title = [page.title || $("h1")?.textContent, area === "p" && P.book?.title, "Unwritten"].filter((x, i, a) => x && a.indexOf(x) === i).join(" | ");
  if (!stay) scrollTo(0, 0);
}

/* Search: rules by their wording, decisions by their reference. */
const box = $("#q");
const hits = $("#hits");
let found = [];
let on = -1;
function close() {
  hits.hidden = true;
  box.setAttribute("aria-expanded", false);
  box.removeAttribute("aria-activedescendant");
  on = -1;
}
function look() {
  const typed = box.value.trim();
  const q = typed.toLowerCase();
  if (!q || !P.book) return close();
  const words = q.split(/\s+/);
  const B = P.book;
  found = [
    ...B.rules.map((r, i) => ({ text: r.text, kind: `Rule ${i + 1}`, go: () => (location.hash = at("rule", i + 1)) })).filter((x) => words.every((w) => x.text.toLowerCase().includes(w))).slice(0, 6),
    ...B.cases.map((c, i) => [c, i]).filter(([c]) => c[0].toLowerCase().includes(q)).slice(0, 8).map(([c, i]) => ({ text: c[0], kind: c[1], go: () => openCase(i) })),
    { text: `Search decisions for “${typed}”`, kind: num(B.cases.length), go: () => (location.hash = `${at("decisions")}?${new URLSearchParams({ words: typed })}`) },
  ];
  on = 0;
  paint();
}
function paint() {
  hits.hidden = false;
  box.setAttribute("aria-expanded", true);
  box.setAttribute("aria-activedescendant", `hit${on}`);
  hits.innerHTML = found.map((x, i) => `<li id="hit${i}" role="option" aria-selected="${i === on}" data-i="${i}">${esc(x.text)}<span>${esc(x.kind)}</span></li>`).join("");
}
box.oninput = look;
box.onfocus = look;
box.onblur = () => setTimeout(close, 150);
box.onkeydown = (e) => {
  if (e.key === "Escape") return close();
  if (hits.hidden) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    on = (on + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length;
    paint();
  }
  if (e.key === "Enter") pickHit(on);
};
hits.onmousedown = (e) => {
  e.preventDefault();
  const li = e.target.closest("li");
  if (li) pickHit(+li.dataset.i);
};
function pickHit(i) {
  const x = found[i];
  box.value = "";
  close();
  box.blur();
  x?.go();
}
addEventListener("keydown", (e) => {
  if (e.key === "/" && !e.target.closest("input, textarea, select, dialog") && !$("#find").hidden) {
    e.preventDefault();
    box.focus();
  }
});

$("#pick").onchange = (e) => (location.hash = `#/p/${e.target.value}`);
$("#menu").onclick = () => $("#menu").setAttribute("aria-expanded", $("#modes").classList.toggle("open"));
$("#modes").onclick = (e) => e.target.closest("a") && shut();
let wait;
addEventListener("resize", () => {
  clearTimeout(wait);
  wait = setTimeout(() => page.redo?.(), 180);
});
$(".skip").onclick = (e) => {
  e.preventDefault();
  main.focus();
  main.scrollIntoView();
};
// Counts and names in the frame change when a rule is reviewed or the project renamed.
addEventListener("reviewed", () => {
  if (!P.book) return;
  const [, , , name = ""] = location.hash.split("?")[0].split("/");
  shell(PARENT[name] ?? name);
});
addEventListener("hashchange", route);
document.fonts.load("800 100px Archivo").catch(() => {}).then(route);
