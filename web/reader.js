// One decision in full: in the reading pane when the page has one, otherwise in a panel over the right side.
import { $, $$, esc, num, phone, say } from "./lib.js";
import { icon } from "./icons.js";
import { P, at, called, cap1, field, full, named, result, side, state } from "./store.js";
import { like } from "./similar.js";
import { QUICK } from "./motion.js";

const drawer = $("#drawer");
export const PARTS = /(?=Nature of Statutory|Findings\s*:|Final Result\s*:|Credentials\/Qual)/;
export const HEAD = /^\s*([A-Z][^:.]{3,60}):\s*/;
let turn = 0, opener = null;
/** Whether a decision is open over the page. */
export const reading = () => drawer.classList.contains("open");
const dock = () => (phone() || !$("#reader")?.getClientRects().length ? null : $("#reader"));
/** Some files carry characters written as numbers, such as &#8209;. */
export const plain = (s) => s.replace(/&#(\d{2,6});/g, (_, n) => String.fromCodePoint(+n)).replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");

function prose(text, words) {
  const find = words && new RegExp(`(${words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi");
  const mark = (s) => (find ? s.split(find).map((x, i) => (i % 2 ? `<mark>${esc(x)}</mark>` : esc(x))).join("") : esc(s));
  return plain(text).split(PARTS).map((p) => {
    const h = p.match(HEAD);
    return `${h ? `<h4>${esc(h[1])}</h4>` : ""}<p>${mark(h ? p.slice(h[0].length) : p)}</p>`;
  }).join("");
}

/** What is known about a decision, as html. `text` is its written part with the facts read from it. */
export function decision(i, t) {
  const B = P.book, c = B.cases[i];
  const rows = B.names.map((n) => [n, field(c, n)]).filter(([, v]) => v);
  const read = [...t.yes.map((id) => [id, "Yes"]), ...t.no.map((id) => [id, "No"])].map(([id, a]) => [B.questions.find((q) => q.id === id)?.q, a]).filter(([q]) => q);
  const { rules, broke } = P.cover[i];
  const call = called(i), p = call === null ? null : B.probs[i - P.held];
  const pair = B.twins.findIndex((x) => x.won.id === c[0] || x.lost.id === c[0]);
  const near = like(Object.fromEntries(rows), rules.map((n) => B.rules[n]), 5, i);
  const dl = [["Result", result(c[2])], ["Date", esc(c[1])], ...rows.map(([k, v]) => [esc(k), esc(named(v))])];
  if (call !== null) dl.push(["Held-back test", `${state(call ? "ok" : "bad", call ? "Called correctly" : "Called wrongly")}<br><span class="hint">${Math.round((p >= 0.5 ? p : 1 - p) * 100)} in 100 ${esc(side(p >= 0.5))}</span>`]);
  if (pair >= 0) dl.push(["Pair", `<a href="${at("pairs", pair + 1)}">Similar case, opposite result</a>`]);
  return `<dl class="props two">${dl.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
    <h3>Rules that apply</h3>${rules.length ? `<ul class="rows">${rules.map((n) => `<li><span class="no">${n + 1}</span><a href="${at("rule", n + 1)}">${esc(B.rules[n].text)}</a>${broke.includes(n) ? state("bad", "Broke it") : state("ok", "Followed")}</li>`).join("")}</ul>` : `<p class="hint">None of the ${num(B.rules.length)} rules applies.</p>`}
    <h3>Text</h3>${t.text ? `<div class="prose">${prose(t.text, P.words)}</div>` : `<p class="hint">This ${esc(B.unit)} has no text.</p>`}
    ${read.length ? `<h3>Facts read from the text, result hidden</h3><ul class="rows qa">${read.map(([q, a]) => `<li><span>${esc(q)}</span><b>${a}</b></li>`).join("")}</ul>` : ""}
    <h3>Most similar ${esc(B.units)}</h3><ul class="rows near">${near.map((n) => `<li><button class="link" data-near="${n}">${esc(B.cases[n][0])}</button><span class="hint">${esc(B.names.slice(0, 4).map((x) => field(B.cases[n], x)).filter((v) => v && v !== "Other").slice(-2).map(named).join(", "))}</span>${result(B.cases[n][2])}</li>`).join("")}</ul>`;
}

export async function openCase(i, list = [], byKey = false) {
  const mine = ++turn;
  const c = P.book.cases[i];
  P.now = i;
  let t;
  try {
    t = await full(i);
  } catch {
    t = { text: "The text could not be loaded.", yes: [], no: [] };
  }
  if (mine !== turn) return;
  const host = openPanel({ title: esc(c[0]), html: decision(i, t), now: i, list, byKey, go: (to) => openCase(to, list), said: `${c[0]}, ${cap1(side(c[2]))}` });
  $$("[data-near]", host).forEach((b) => (b.onclick = () => openCase(+b.dataset.near, [], true)));
}
/** Show one thing beside the page or over it. `list` is what Previous and Next step through, `go` opens one of them. */
export function openPanel({ title, html, now, list = [], byKey = false, go, said = "" }) {
  P.now = now;
  const host = dock() || drawer, n = list.indexOf(now), many = list.length > 1;
  const swap = host === drawer ? reading() : !!$(".case", host);
  if (host === drawer && !reading()) opener = document.activeElement;
  const step = (by, label, ic) => `<button class="iconly" aria-label="${label}" title="${label}" ${n < 0 || list[n + by] === undefined ? "disabled" : `data-by="${by}"`}>${ic}</button>`;
  host.innerHTML = `<header class="cap"><h2 tabindex="-1">${title}</h2>${many && n >= 0 ? `<span class="meta">${num(n + 1)} of ${num(list.length)}</span>` : ""}<div class="tools">${many ? step(-1, "Previous", icon.left) + step(1, "Next", icon.right) : ""}<button class="iconly" data-shut aria-label="Close" title="Close">${icon.close}</button></div></header><div class="fill"><article class="case" tabindex="-1">${html}</article></div>`;
  $$("[data-by]", host).forEach((b) => (b.onclick = async () => {
    const label = b.title;
    await go(list[n + +b.dataset.by]);
    ($$("[data-by]", host).find((x) => x.title === label) || $("h2", host))?.focus();
  }));
  $("[data-shut]", host).onclick = () => shut(true);
  if (host === drawer) {
    drawer.classList.add("open");
    drawer.inert = false;
    $("#main").inert = phone();
  }
  // Another one in the same place fades over; the panel itself does not move again.
  if (swap) $(".case", host).animate({ opacity: [0.25, 1] }, { duration: QUICK, easing: "ease-out" });
  if (byKey || (host === drawer && phone())) $("h2", host).focus();
  else say(said);
  dispatchEvent(new Event("reading"));
  return host;
}
function shut(back) {
  turn++;
  P.now = null;
  $("#main").inert = false;
  const docked = !reading();
  drawer.classList.remove("open");
  drawer.inert = true;
  if (back && opener?.isConnected) opener.focus();
  opener = null;
  if (docked) dispatchEvent(new Event("unread"));
  dispatchEvent(new Event("reading"));
}
export const shutCase = () => (!reading() ? (turn++, (P.now = null)) : shut(false));
addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || e.defaultPrevented) return;
  if (reading()) shut(true);
  else if (P.now != null && $("#reader")?.contains(document.activeElement)) shut(true);
});
