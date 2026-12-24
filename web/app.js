// Pages and addresses. #/ lists projects, #/new makes one, #/p/<project>/<page> opens one.
import { $, esc, main, page as layout, say } from "./lib.js";
import { P, open, projects } from "./store.js";
import { shutCase } from "./reader.js";
import { resume } from "./jobs.js";
import { SECTION, shell } from "./frame.js";
import { frame, once, paint } from "./motion.js";

const view = (file, name) => async (...args) => (await import(`./views/${file}.js`))[name](...args);
const PAGES = {
  "": view("map", "map"), map: view("map", "map"), rules: view("rules", "rules"), rule: view("rule", "rule"),
  decisions: view("decisions", "decisions"), pairs: view("pairs", "pairs"), rulebook: view("rulebook", "rulebook"),
  changes: view("changes", "changes"), change: view("change", "change"), check: view("check", "check"), checks: view("check", "check"), files: view("files", "files"),
  accuracy: view("testing", "testing"), testing: view("testing", "testing"), report: view("report", "report"), records: view("report", "report"),
  activity: view("records", "activity"), exports: view("records", "exports"), settings: view("settings", "settings"),
};
let current = {}, turn = 0, visited = false;
class Stale extends Error {}
/** What a view is given: `show` puts its page up in place of the old one, in one step. */
const visit = (mine) => {
  const parts = [];
  const page = {
    async show(draw) {
      if (mine !== turn) throw new Stale();
      // Closing the old page and building the new one are two pieces of work, with a frame between them.
      current.clean?.();
      current = page;
      shutCase();
      P.words = "";
      await frame();
      if (mine !== turn) throw new Stale();
      paint(draw);
      while (parts.length) {
        await frame();
        if (mine !== turn) throw new Stale();
        parts.shift()();
      }
    },
    /** Charts, long tables and panels are built after the page is up, one in each frame. Their room is kept for them. */
    later: (work) => parts.push(work),
  };
  return page;
};

const message = (page, title, text, links = [["#/", "Projects"]]) => page.show(() => {
  page.title = title;
  main.innerHTML = layout({ title, body: `<div class="blank"><p>${esc(text)}</p><div class="turn">${links.map(([href, label], i) => `<a class="button ${i ? "second" : ""}" href="${href}">${label}</a>`).join("")}</div></div>` });
});
async function route() {
  const mine = ++turn, page = visit(mine);
  let stay = false;
  const [path, query = ""] = location.hash.replace(/^#\/?/, "").split(/\?(.*)/s);
  const [area = "", id, name = "", part, sub] = path.split("/");
  main.setAttribute("aria-busy", true);
  try {
    if (area === "" || area === "new") {
      if (!P.list.length || !area) await projects();
      if (mine !== turn) return;
      shell(null);
      stay = (area ? await view("new", "create")(id, page) : await view("projects", "list")(page)) === "stay";
    } else if (area === "p" && Object.hasOwn(PAGES, name)) {
      // The marker moves at once when the project is already open.
      if (P.id === id && P.book) shell(name);
      if (!P.list.some((p) => p.id === id)) await projects();
      await open(id);
      if (mine !== turn) return;
      shell(name);
      const did = await PAGES[name](name, part, page, query, sub);
      if (mine !== turn) return;
      if (did === "missing") await message(page, "Not found", "This project has no page at that address.", [[`#/p/${id}`, "Open the project"], ["#/", "Projects"]]);
      stay = did === "stay";
    } else if (area === "p" && id) {
      if (!P.list.some((p) => p.id === id)) await projects();
      await open(id);
      if (mine !== turn) return;
      shell(name);
      await message(page, "Not found", "This project has no page at that address.", [[`#/p/${id}`, "Open the project"], ["#/", "Projects"]]);
    } else {
      shell(null);
      await message(page, "Not found", "There is no page at that address.");
    }
  } catch (e) {
    if (mine !== turn || e instanceof Stale) return;
    if (!P.book) shell(null);
    await message(page, "This page could not be opened", location.protocol === "file:" ? "Open it through the program: run uv run python -m unwritten.server in its folder." : e.message);
  } finally {
    if (mine === turn) main.removeAttribute("aria-busy");
  }
  const title = page.title || $("h1", main)?.textContent;
  document.title = [title, area === "p" && P.book?.title, "Unwritten"].filter((x, i, a) => x && a.indexOf(x) === i).join(" | ");
  if (!stay) {
    scrollTo(0, 0);
    // The first page keeps the browser's own starting point. After that, a new page starts at its title.
    if (visited && !main.contains(document.activeElement)) $("h1", main)?.focus({ preventScroll: true });
    if (visited) say(title || "");
  }
  visited = true;
}

addEventListener("resize", once(() => current.redo?.()));
$(".skip").onclick = (e) => {
  e.preventDefault();
  main.focus();
  main.scrollIntoView();
};
// Counts and names in the frame change when a rule is reviewed, a change is saved or the project renamed.
addEventListener("reviewed", () => {
  const [, area, , name = ""] = location.hash.split("?")[0].split("/");
  if (P.book && area === "p" && name in SECTION) shell(name);
});
addEventListener("hashchange", route);
resume();
// Text is measured and drawn once its typeface is there, so nothing moves when it arrives.
Promise.all(["400 14px", "600 14px"].map((f) => document.fonts.load(`${f} "Source Sans 3"`))).catch(() => {}).then(route);
