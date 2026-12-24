// The clause for a change: its wording where it would stand in the rule book, how a second reader applied it, and what it conflicts with.
import { $, act, api, esc, num, part as section, pc } from "../lib.js";
import { P, at, law } from "../store.js";
import { job } from "../jobs.js";
import { state } from "../icons.js";
import { numbered, opening, paragraphs, squash } from "../law.js";
import { openCase } from "../reader.js";
import { NO_MODEL } from "./changes.js";

const quoted = (s) => esc(s).replace(/‘‘/g, "“").replace(/’’/g, "”");
const READ = { yes: "Applies", no: "Does not apply", unclear: "Unclear" };
/** The passage a clause follows, found in the rule book. */
async function placed(after) {
  const text = after && (await law()).text;
  if (!text) return null;
  const all = numbered(paragraphs(text)), i = all.findIndex((p) => p.text.includes(squash(after)));
  return i < 0 ? null : { i, at: all[i], next: all[i + 1] };
}

export async function clausePage(el, c, id) {
  const B = P.book, pid = P.id, d = c.draft;
  const spot = d && (await placed(d.after).catch(() => null));
  if (!el.isConnected) return;
  const tools = `<p class="status" role="status">${P.model ? "" : NO_MODEL}</p>${d ? `<button class="small second" id="copy">Copy</button>` : ""}<button class="small ${d ? "second" : ""}" id="w" ${P.model ? "" : "disabled"}>${d ? "Write again" : "Write the clause"}</button>`;
  const tail = (s) => (s.length > 320 ? `…${s.slice(-300).replace(/^\S*\s/, " ")}` : s);
  const wording = !d
    ? `<p>Drafts wording in the style of the rule book, then gives only that wording to a second reader and counts how often it applies it the way it was tested.</p>`
    : `<div class="insert">${d.after ? `<p class="near-by">${quoted(spot ? tail(spot.at.text) : squash(d.after))}</p>` : ""}<div class="new"><span class="lbl">New</span><p id="wording">${esc(d.clause)}</p></div>${spot?.next ? `<p class="near-by">${quoted(opening(spot.next.text, 200))}</p>` : ""}</div>
      ${spot ? `<p class="hint">Goes after ${esc(spot.at.full || "this passage")}. <a href="${at("rulebook")}?clause=${spot.i}">Show in the rule book</a></p>` : d.after ? `<p class="hint">Goes after the passage above it.</p>` : ""}`;
  const reader = d && `<p>Given only this clause, a second reader matched the tested change on <b>${num(d.same)} of ${num(d.applied)}</b> cases${d.applied ? ` (${pc(d.same / d.applied)})` : ""}.</p>
    ${d.differ.length ? `<div class="gridbox"><table class="grid still talk"><caption>Where they disagreed, ${num(d.differ.length)}</caption><thead><tr><th scope="col">${esc(B.unit[0].toUpperCase() + B.unit.slice(1))}</th><th scope="col">Tested as</th><th scope="col">Second reader</th><th scope="col">Reader's reason</th></tr></thead><tbody>${d.differ.map((x) => `<tr><td><button class="link" data-c="${x.case}">${esc(B.cases[x.case][0])}</button></td><td data-l="Tested as">${x.tested ? "Applies" : "Does not apply"}</td><td data-l="Second reader">${READ[x.read] || "Unclear"}</td><td class="wrap">${esc(x.why)}</td></tr>`).join("")}</tbody></table></div>` : ""}`;
  const clash = d?.conflicts.length && `<div class="gridbox"><table class="grid still clash"><thead><tr><th scope="col">The rule book says</th><th scope="col">Why the clause conflicts</th></tr></thead><tbody>${d.conflicts.map((x) => `<tr><td class="wrap said">${quoted(squash(x.quote))}</td><td class="wrap">${esc(x.why)}</td></tr>`).join("")}</tbody></table></div>`;
  el.innerHTML = `${section("Clause", wording, { tools })}${d ? section("Second reader", reader) : ""}${d ? section("Conflicts with the rule book", clash || `<p>${state("ok", "None found")}</p>`, { tools: clash ? `<span class="hint">${num(d.conflicts.length)}</span>` : "" }) : ""}${d?.undefined.length ? section("Terms to define", `<ul class="dots">${d.undefined.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`) : ""}`;
  if (d) {
    $("#copy").onclick = async (e) => {
      const b = e.currentTarget;
      try {
        await navigator.clipboard.writeText(d.clause);
        b.textContent = "Copied";
      } catch {
        getSelection().selectAllChildren($("#wording"));
        b.textContent = "Selected";
      }
      setTimeout(() => (b.textContent = "Copy"), 2000);
    };
    const all = d.differ.map((x) => x.case);
    el.querySelectorAll("[data-c]").forEach((b) => (b.onclick = (e) => openCase(+b.dataset.c, all, e.detail === 0)));
  }
  $("#w").onclick = () =>
    act($("#w"), $(".status", el), async (s) => {
      await job(`/api/project/${pid}/changes/${id}/draft`, {}, s, { kind: "draft", pid, what: { text: c.text, item: id } });
      const next = await api(`/api/project/${pid}/changes/${id}`);
      if (el.isConnected) await clausePage(el, next, id);
    });
}
