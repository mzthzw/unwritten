// The one drop-down used everywhere. Closed, it is a button that looks like a field and holds its value, so a form reads,
// sends and clears it like any other. Open, it is a single list kept outside the page, so no pane can cut it off.
import { $, $$, calm, esc, many, phone, say } from "./lib.js";
import { icon, marks } from "./icons.js";
import { OUT, PANEL, QUICK, frame } from "./motion.js";

/** From this many choices on there is a search. Then the height of a row and of the tallest list. */
const LONG = 12, ROW = 28, TALLEST = 360;
const lists = new Map();
let made = 0, el, scrim, list, q;
/** What is open, the button it last opened for, and the movements in progress. */
let now = null, last = null, moves = [], pressed = false, typed = "", typedAt = 0;

const choices = (b) => {
  const o = lists.get(+b.dataset.list) || [];
  return (typeof o === "function" ? o() : o).map(([v, text, note = ""]) => ({ v: String(v), text: String(text), note: String(note) }));
};
/**
 * `options`: [value, text, note at the right], or a function that gives them when the list opens.
 * `on`: the value to start with, or [value, text] when the options are a function. `label` names it when no label's `for` does.
 */
export function dropdown(attrs, label, options, on = "") {
  lists.set(++made, options);
  const [v, text] = Array.isArray(on) ? on : [on, options.find(([v]) => String(v) === String(on))?.[1] ?? ""];
  return `<button type="button" class="choose" role="combobox" aria-haspopup="listbox" aria-expanded="false" ${label ? `aria-label="${esc(label)}"` : ""} data-list="${made}" data-first="${esc(v)}" value="${esc(v)}" ${attrs}><span>${esc(text)}</span></button>`;
}
/** Set its value from the program. A value it does not offer clears it. */
export function put(b, v) {
  const all = choices(b), o = all.find((x) => x.v === String(v ?? "")) || all.find((x) => x.v === "") || { v: "", text: "" };
  b.value = o.v;
  b.firstElementChild.textContent = o.text;
}

function build() {
  document.body.insertAdjacentHTML("beforeend", `<div class="pickscrim" hidden></div><div class="picklist" hidden><div class="picktop"><b></b><button type="button" class="iconly" tabindex="-1" aria-label="Close">${icon.close}</button></div><div class="pickq"><input type="search" id="pickq" aria-label="Search the choices" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="pickopts" autocomplete="off" placeholder="Search"></div><ul id="pickopts" role="listbox" tabindex="-1"></ul><p class="hint" hidden>No choice matches.</p></div>`);
  [scrim, el] = [$(".pickscrim"), $(".picklist")];
  [list, q] = [$("ul", el), $("input", el)];
  q.oninput = sift;
  $("button", el).onclick = () => shut(true);
  list.onmousemove = (e) => {
    const li = e.target.closest("li");
    if (li && now && +li.dataset.k !== now.k) mark(+li.dataset.k);
  };
}
/** Under the field, or over it when there is more room there. As wide as the field at least, and never past the window. */
function place(r, n, long) {
  const need = Math.min(TALLEST, n * ROW + 10 + (long ? 41 : 0)), below = innerHeight - r.bottom - 10, above = r.top - 10;
  const up = below < need && above > below, tall = Math.min(TALLEST, up ? above : below), left = Math.max(8, r.left);
  const side = innerWidth - left - 8 >= Math.min(440, innerWidth - 16) ? `left:${left}px;max-width:${Math.min(440, innerWidth - left - 8)}px` : `right:${Math.max(8, innerWidth - r.right)}px;max-width:${Math.min(440, r.right - 8)}px`;
  // While searching the list keeps its height, so the search field stays where it is.
  return { up, css: `${side};min-width:${r.width}px;${up ? `bottom:${innerHeight - r.top + 2}px` : `top:${r.bottom + 2}px`};${long ? "height" : "max-height"}:${tall}px` };
}
function open(b) {
  if (now) shut();
  if (!el) build();
  if (last !== b) clear();
  const r = b.getBoundingClientRect(), all = choices(b), sheet = phone(), long = all.length >= LONG, at = sheet ? { css: "" } : place(r, all.length, long);
  const label = b.getAttribute("aria-label") || b.labels?.[0]?.textContent || "";
  now = { b, all, shown: all, k: -1, sheet, long, up: at.up, wide: innerWidth, owner: sheet ? list : long ? q : b };
  last = b;
  el.className = `picklist ${sheet ? "pickphone" : ""} ${long ? "pickmany" : ""}`;
  el.style.cssText = at.css;
  $("b", el).textContent = label;
  list.setAttribute("aria-label", label);
  for (const [k, v] of [["role", "dialog"], ["aria-modal", "true"], ["aria-label", label]]) sheet ? el.setAttribute(k, v) : el.removeAttribute(k);
  q.value = typed = "";
  scrim.hidden = !sheet;
  el.hidden = false;
  draw();
  b.setAttribute("aria-expanded", true);
  b.setAttribute("aria-controls", "pickopts");
  now.owner.focus({ preventScroll: true });
  mark(Math.max(0, all.findIndex((o) => o.v === b.value)), true);
  swing();
}
function draw() {
  list.innerHTML = now.shown.map((o, k) => `<li role="option" id="pick${k}" data-k="${k}" aria-selected="${o.v === now.b.value}"><i>${o.v === now.b.value ? marks.ok : ""}</i><span>${esc(o.text)}</span>${o.note ? `<span class="hint">${esc(o.note)}</span>` : ""}</li>`).join("");
  $("p", el).hidden = !!now.shown.length;
  now.k = -1;
}
/** Move to a choice. `middle` brings it to the middle of the list; `scroll` only into view. */
function mark(k, middle, scroll = middle) {
  list.children[now.k]?.classList.remove("on");
  const li = list.children[(now.k = k)];
  if (!li) return void now.owner.removeAttribute("aria-activedescendant");
  li.classList.add("on");
  now.owner.setAttribute("aria-activedescendant", li.id);
  if (!scroll) return;
  const top = li.offsetTop, h = li.offsetHeight, room = list.clientHeight;
  if (middle) list.scrollTop = top - (room - h) / 2;
  else if (top < list.scrollTop + 4) list.scrollTop = top - 4;
  else if (top + h > list.scrollTop + room - 4) list.scrollTop = top + h - room + 4;
}
function sift() {
  const s = q.value.trim().toLowerCase();
  if (!now.sheet) el.style.width ||= `${el.offsetWidth}px`;
  now.shown = now.all.filter((o) => o.text.toLowerCase().includes(s));
  draw();
  mark(Math.max(0, now.shown.findIndex((o) => (s ? o.text.toLowerCase().startsWith(s) : o.v === now.b.value))), !s, true);
  say(now.shown.length ? many(now.shown.length, "choice") : "No choice matches.");
}
/** Letters typed one after another make a word. The same letter again goes to the next choice that starts with it. */
function jump(letter) {
  const t = performance.now();
  typed = t - typedAt < 700 ? typed + letter.toLowerCase() : letter.toLowerCase();
  typedAt = t;
  const again = [...typed].every((c) => c === typed[0]), word = again ? typed[0] : typed, n = now.shown.length;
  for (let i = 0; i < n; i++) {
    const k = (now.k + (again ? 1 : 0) + i) % n;
    if (now.shown[k].text.toLowerCase().startsWith(word)) return mark(k, false, true);
  }
}
function choose(k) {
  const o = now.shown[k], { b } = now;
  shut(true);
  if (!o || o.v === b.value) return;
  b.value = o.v;
  b.firstElementChild.textContent = o.text;
  // What follows from the choice may be long work, so the list first gets a frame to start closing in.
  frame().then(() => b.isConnected && b.dispatchEvent(new Event("change", { bubbles: true })));
}
function shut(back) {
  if (!now) return;
  const { b, owner } = now;
  now = null;
  b.setAttribute("aria-expanded", false);
  owner.removeAttribute("aria-activedescendant");
  if ((back || el.contains(document.activeElement)) && b.isConnected) b.focus({ preventScroll: true });
  swing();
}
/** Move towards open or closed from wherever it is, so a change of mind half way turns it round. */
function swing() {
  if (!moves.length) {
    const { sheet, up } = now, still = calm(), set = { duration: sheet ? PANEL : QUICK, easing: OUT, fill: "backwards" };
    const from = still ? { opacity: 0 } : sheet ? { transform: "translateY(100%)" } : { opacity: 0, transform: `translateY(${up ? 4 : -4}px)` };
    moves = [el.animate([from, still ? { opacity: 1 } : { opacity: 1, transform: "none" }], set)];
    if (sheet) moves.push(scrim.animate({ opacity: [0, 1] }, set));
    const [first] = moves;
    first.onfinish = () => moves[0] === first && !now && clear();
  }
  for (const a of moves) (a.playbackRate = now ? 1 : -1), a.play();
}
/** Put the list away, and forget the choices of drop-downs that are no longer on the page. */
function clear() {
  const was = moves;
  moves = [];
  last = null;
  was.forEach((a) => a.cancel());
  el.hidden = scrim.hidden = true;
  list.textContent = "";
  const here = new Set($$(".choose").map((b) => +b.dataset.list));
  for (const k of lists.keys()) if (!here.has(k)) lists.delete(k);
}

const stop = (e) => (e.preventDefault(), e.stopPropagation());
function key(e) {
  const b = !now && e.target.closest?.(".choose");
  if (e.isComposing || (!now && (!b || b.disabled))) return;
  const held = e.metaKey || e.ctrlKey, letter = !held && !e.altKey && e.key.length === 1 && /[\p{L}\p{N}]/u.test(e.key);
  if (!now) {
    if (held || (!letter && !["ArrowDown", "ArrowUp", "Enter", " ", "Home", "End"].includes(e.key))) return;
    stop(e);
    open(b);
    if (!letter && e.key !== "Home" && e.key !== "End") return;
  }
  const n = now.shown.length, step = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[e.key];
  if (e.key === "Escape") return stop(e), shut(true);
  // Tab takes the choice it is on, then goes on to the next field.
  if (e.key === "Tab") return e.stopPropagation(), choose(now.k);
  if (e.key === "Enter" || (e.altKey && e.key === "ArrowUp")) return stop(e), choose(now.k);
  if (step || e.key === "Home" || e.key === "End") return stop(e), n && mark(step ? Math.max(0, Math.min(n - 1, now.k + step)) : e.key === "Home" ? 0 : n - 1, false, true);
  if (now.long) {
    if (letter && e.target !== q) stop(e), q.focus({ preventScroll: true }), (q.value += e.key), sift();
    return void e.stopPropagation();
  }
  if (e.key === " ") return stop(e), typed && performance.now() - typedAt < 700 ? jump(" ") : choose(now.k);
  if (letter) stop(e), jump(e.key);
}
addEventListener("keydown", key, true);
// Some browsers press a button when the space bar comes up again.
addEventListener("keyup", (e) => e.key === " " && e.target.closest?.(".choose") && e.preventDefault(), true);
addEventListener("mousedown", (e) => {
  const b = e.target.closest?.(".choose");
  if (b && !e.button && !b.disabled) {
    e.preventDefault();
    pressed = true;
    return now?.b === b ? shut(true) : open(b);
  }
  if (!now) return;
  if (el.contains(e.target)) return void (e.target.closest("li, .picktop") && e.preventDefault());
  if (![...(now.b.labels || [])].some((l) => l.contains(e.target))) shut();
}, true);
// Press, move to a choice and let go also works.
addEventListener("mouseup", (e) => {
  const li = pressed && now && el.contains(e.target) && e.target.closest("li");
  if (li) choose(+li.dataset.k);
  setTimeout(() => (pressed = false));
}, true);
// A click with no press before it comes from a label or a screen reader.
addEventListener("click", (e) => {
  const li = now && el.contains(e.target) && e.target.closest("li"), b = e.target.closest?.(".choose");
  if (li) return choose(+li.dataset.k);
  if (b && !pressed) now?.b === b ? shut(true) : open(b);
}, true);
addEventListener("focusin", (e) => now && e.target !== now.b && !el.contains(e.target) && shut(), true);
addEventListener("scroll", (e) => now && !now.sheet && !el.contains(e.target) && shut(), true);
addEventListener("resize", () => now && (!now.sheet || innerWidth !== now.wide) && shut());
addEventListener("hashchange", () => shut());
addEventListener("reset", (e) => $$(".choose", e.target).forEach((b) => put(b, b.dataset.first)), true);
addEventListener("formdata", (e) => $$(".choose[name]", e.target).forEach((b) => e.formData.set(b.name, b.value)));
// On a phone the sheet stands on top of the keyboard.
globalThis.visualViewport?.addEventListener("resize", () => now?.sheet && el.style.setProperty("--kb", `${Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop)}px`));
