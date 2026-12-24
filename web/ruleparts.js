// The parts of a rule, shared by the register's side panel and the rule's own page.
import { $, act, api, day, esc, num, pc } from "./lib.js";
import { DECISION, P, at, condition, followed, lawState, mark, record, side, cap1 } from "./store.js";
import { state } from "./icons.js";
import { dropdown } from "./pick.js";
import { lowEnd, wilson } from "./stats.js";

/** The share of all decisions that had the more common result, and which result that is. */
export function base() {
  const p = P.wins / P.book.cases.length;
  return p >= 0.5 ? { at: p, won: 1 } : { at: 1 - p, won: 0 };
}
/** The low end of the axis that every rule shares. */
export const axisLow = () => lowEnd([base().at, ...P.book.rules.flatMap((r) => [r.found.n ? r.found.obey : null, r.later.n ? r.later.obey : null, r.exam.n ? r.exam.obey : null])]);

const place = (v, low) => Math.max(0, Math.min(1, (v - low) / (1 - low))) * 100;
/** One line of the plot: found, since and held back on one axis, with the range for the held-back share. */
export function forest(r, low, b) {
  const { found, since, held } = record(r);
  const [lo, hi] = held.n ? wilson(held.k, held.n) : [0, 0];
  const words = [found.n && `found ${pc(found.obey)}`, since.n && `since ${pc(since.obey)}`, held.n ? `held back ${pc(held.obey)}, range ${pc(lo)} to ${pc(hi)}` : "none held back"].filter(Boolean).join(", ");
  return `<span class="forest" title="Followed: ${words}"><i class="base" style="left:${place(b.at, low)}%"></i>${held.n ? `<i class="ci ${lo < low ? "cut" : ""}" style="left:${place(lo, low)}%;right:${100 - place(hi, low)}%"></i>` : ""}${found.n ? `<i class="f1" style="left:${place(found.obey, low)}%"></i>` : ""}${since.n ? `<i class="f2" style="left:${place(since.obey, low)}%"></i>` : ""}${held.n ? `<i class="f3" style="left:${place(held.obey, low)}%"></i>` : ""}<span class="vh">Followed: ${words}</span></span>`;
}
export const forestAxis = (low) => `<span class="forest axis" aria-hidden="true">${Array.from({ length: Math.round((1 - low) * 10) + 1 }, (_, k) => low + k / 10).filter((_, k, all) => all.length < 7 || k % 2 === (all.length - 1) % 2).map((v) => `<span style="left:${place(v, low)}%">${Math.round(v * 100)}</span>`).join("")}</span>`;
export const forestKey = (b) => `<div class="key"><span class="k f1">Where it was found</span><span class="k f2">Next period</span><span class="k f3">Held back, with 95% range</span><span class="k base">All ${esc(P.book.units)}: ${pc(b.at)} ${esc(side(b.won))}</span></div>`;

/** The rule as a block of conditions. `counts` leaves room for the number still left after each step. */
export function logic(r, counts = false) {
  const line = (word, text, cls = "") => `<div class="step ${cls}"><span class="wd">${word}</span><span class="tx">${text}</span>${counts ? `<span class="bar2"><i></i></span><span class="r cnt2"></span>` : ""}</div>`;
  const name = (c, k) => {
    const said = r.when[k];
    if (said) return esc(said);
    const { name, value } = condition(c);
    return `${esc(name)}: ${esc(value)}`;
  };
  return `<div class="logic ${counts ? "counted" : ""}">${counts ? line("", `All ${esc(P.book.units)}`, "all") : ""}${r.conds.map((c, k) => line(k ? "and" : "When", name(c, k))).join("")}${r.but.length ? line("unless", r.but.length === 1 ? esc(r.but[0].join(" and ")) : `a stronger rule decides it the other way (${r.but.length})`, "but") : ""}${line("then", state(r.win ? "one" : "two", cap1(side(r.win))), "then")}</div>${r.but.length > 1 ? `<details class="more"><summary>The ${r.but.length} exceptions</summary><ul class="rows">${r.but.map((b) => `<li>${esc(b.join(" and "))}</li>`).join("")}</ul></details>` : ""}`;
}
/** The three periods as figures. */
export function evidence(r) {
  const { found, since, held } = record(r), [yes, n] = followed(r), b = base(), low = axisLow();
  const row = (name, v, extra = "") => `<tr><th scope="row">${name}</th><td class="r">${v.n ? num(v.n) : "none"}</td><td class="r">${v.n ? pc(v.obey) : ""}</td><td class="r hint">${extra}</td></tr>`;
  const range = held.n ? wilson(held.k, held.n) : null;
  return `<div class="oneplot">${forest(r, low, b)}${forestAxis(low)}</div><table class="mini"><thead><tr><th scope="col">Period</th><th scope="col" class="r">${esc(cap1(P.book.units))}</th><th scope="col" class="r">Followed</th><th scope="col" class="r">95% range</th></tr></thead><tbody>${row("Where it was found", found)}${row("Next period", since)}${row("Held back", held, range ? `${pc(range[0])} to ${pc(range[1])}` : "")}<tr class="sum"><th scope="row">All</th><td class="r">${num(n)}</td><td class="r">${pc(yes / n)}</td><td></td></tr></tbody></table>
    <p class="hint">Same kind of case, any facts: ${pc(found.expected)}.</p>${held.passed === false ? `<p>${state("bad", "Did not hold on held-back decisions")}</p>` : held.passed == null ? `<p class="hint">Fewer than 10 held-back cases, so not tested.</p>` : ""}`;
}
export function clause(r, n) {
  return `<p>${lawState(r)}</p>${r.law.quote ? `<blockquote class="quote">${esc(r.law.quote.replace(/\s+/g, " "))}</blockquote>` : ""}<p>${esc(r.law.note)}</p>${r.law.quote ? `<p><a href="${at("rulebook")}?${n + 1}">Show in the rule book</a></p>` : ""}`;
}
export function review(n) {
  const m = mark(P.book.rules[n]);
  return `<form id="rev"><label class="f">Decision${dropdown('id="dec"', "Decision", Object.entries(DECISION), m.decision || "")}</label>
    <label class="f">Owner<input type="text" id="own" maxlength="80" autocomplete="off" value="${esc(m.owner)}"></label><label class="f">Note<textarea id="note" rows="2" maxlength="1000">${esc(m.note)}</textarea></label>
    <div class="turn"><button>Save</button><p class="status" role="status">${m.at ? `Saved ${day(m.at)}` : ""}</p></div></form>`;
}
export function wireReview(n, saved = () => {}) {
  const form = $("#rev");
  form.onsubmit = (e) => {
    e.preventDefault();
    act($(".turn button", form), $(".status", form), async (s) => {
      P.reviews = await api(`/api/project/${P.id}/review`, { rule: n, decision: $("#dec").value, owner: $("#own").value, note: $("#note").value });
      s.textContent = "Saved";
      saved();
      dispatchEvent(new Event("reviewed"));
    });
  };
}
