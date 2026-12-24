// A project being made: each stage of the run, the one it is at, and how far that has got.
import { $, $$, api, esc, main, num, page as frame, say } from "../lib.js";
import { P, projects } from "../store.js";
import { marks } from "../icons.js";
import { STAGE, drop, follow, jobs } from "../jobs.js";
import { roll } from "../motion.js";

const order = Object.keys(STAGE);
const ended = (page, title, text) => page.show(() => {
  page.title = title;
  main.innerHTML = frame({ title, body: `<div class="blank"><p>${esc(text)}</p><div class="turn"><a class="button" href="#/new">New project</a><a class="button second" href="#/">Projects</a></div></div>` });
});

export async function progress(id, page) {
  const first = await api(`/api/job/${id}`);
  if (first.stage === "failed") return ended(page, "The run did not finish", first.error);
  if (first.stage === "waiting") return ended(page, "Not started", "The file was read but the project was not created. Add the file again.");
  let live = true, at = "";
  const about = { kind: "project", what: jobs.get(id)?.what || { text: "New project" } }, name = jobs.get(id)?.what.text;
  await page.show(() => {
    page.title = "Creating project";
    main.innerHTML = frame({
      title: "Creating project",
      facts: `${name ? `<span class="sentence">${esc(name)}.</span> ` : ""}<span>The run continues if you leave this page, as long as the program is running.</span>`,
      body: `<section class="pane" aria-label="Progress"><div class="fill"><ol class="going">${order.map((k, i) => `<li data-s="${k}"><span class="no">${i + 1}</span><span class="tx">${STAGE[k]}</span><span class="track"><i></i></span><span class="r at"></span></li>`).join("")}</ol></div></section>`,
    });
    show(first);
  });
  const moved = () => live && jobs.get(id) && show(jobs.get(id));
  addEventListener("jobs", moved);
  page.clean = () => ((live = false), removeEventListener("jobs", moved));
  follow(id, about).then(async (j) => {
    if (!live) return;
    if (j.stage === "failed") return drop(id), ended(page, "The run did not finish", j.error);
    P.id = null;
    await projects();
    if (!live) return;
    drop(id);
    location.hash = `#/p/${id}`;
  });
  function show(j) {
    const now = j.stage === "done" ? order.length : order.indexOf(j.stage);
    $$(".going li").forEach((li, i) => {
      const how = i < now ? "past" : i === now ? "now" : "";
      if (li.className !== how) {
        li.className = how;
        $(".no", li).innerHTML = how === "past" ? `${marks.ok}<span class="vh">Done</span>` : i + 1;
        how === "now" ? li.setAttribute("aria-current", "step") : li.removeAttribute("aria-current");
      }
      const part = i < now ? 1 : i === now ? j.at || 0 : 0;
      $(".track i", li).style.transform = `scaleX(${part})`;
      roll($(".at", li), i === now && part ? part * 100 : null, (v) => `${num(Math.round(v))}%`);
    });
    if (j.stage !== at) say(STAGE[(at = j.stage)] || "");
  }
}
