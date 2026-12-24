// The filters in use, as words that can be taken away one at a time.
import { $$, esc } from "./lib.js";
import { cap1, named, side } from "./store.js";
import { spanWords } from "./timeline.js";

const KIND = { broke: "Broke a rule", kept: "Followed every rule", none: "No rule applies" };
export function describe(f) {
  const list = [];
  const add = (key, text, drop = () => delete f[key]) => list.push({ key, text, drop });
  if (f.words) add("words", `Contains “${f.words}”`);
  if (f.year) add("year", f.year.join(", "));
  if (f.span) add("span", spanWords(f.span));
  if (f.result) add("result", cap1(side(+f.result)));
  if (f.rule) add("rule", `Rule ${f.rule} applies`);
  if (f.led) add("led", +f.led ? `Strongest rule is ${f.led}` : "No rule applies");
  if (f.rules) add("rules", KIND[f.rules]);
  if (f.broke) add("broke", `Broke rule ${f.broke}`);
  if (f.called) add("called", f.called === "right" ? "Called correctly" : "Called wrongly");
  for (const [n, v] of Object.entries(f.cols)) add(n, `${n}: ${v.length > 2 ? `${v.length} chosen` : v.map(named).join(", ") || "Not recorded"}`, () => delete f.cols[n]);
  return list;
}
/** Write them into `el`. `skip` leaves out the ones the page shows another way. */
export function chips(el, f, changed, skip = []) {
  const list = describe(f).filter((x) => !skip.includes(x.key));
  el.innerHTML = list.map((x, i) => `<button class="chip" data-chip="${i}" aria-label="Remove filter: ${esc(x.text)}"><span>${esc(x.text)}</span><svg class="ic" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M5 5l6 6M11 5l-6 6"/></svg></button>`).join("") + (list.length > 1 ? `<button class="link" data-clear>Clear all</button>` : "");
  $$("[data-chip]", el).forEach((b) => (b.onclick = () => (list[b.dataset.chip].drop(), changed(), (el.querySelector("button") || document.querySelector("#n"))?.focus?.())));
  const all = el.querySelector("[data-clear]");
  if (all) all.onclick = () => (list.forEach((x) => x.drop()), changed());
}
