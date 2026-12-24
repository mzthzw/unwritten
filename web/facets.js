// The filters beside the decisions table. Each one counts what its own choices would give with all the others applied.
import { $, $$, esc, num, say } from "./lib.js";
import { P, cap1, columns, named, side } from "./store.js";
import { marks } from "./icons.js";
import { roll } from "./motion.js";

const FEW = 6, MANY = 60;
/** Every filter there is: { key, title, col, values: [{ v, label, kind }], count(list) → a count for each value }. */
function build() {
  const B = P.book, { cases } = B, out = [];
  const add = (key, title, values, count, col = false, long = false) => out.push({ key, title, values, count, col, long });
  const by = (n, at) => (list) => {
    const c = new Int32Array(n);
    for (const i of list) c[at(i)]++;
    return c;
  };
  add("result", "Result", [{ v: "1", label: cap1(side(1)), kind: "one" }, { v: "0", label: cap1(side(0)), kind: "two" }], by(2, (i) => 1 - cases[i][2]));
  if (B.rules.length) {
    const kind = Uint8Array.from(P.cover, (c) => (c.broke.length ? 0 : c.rules.length ? 1 : 2));
    add("rules", "Rules", [{ v: "broke", label: "Broke a rule", kind: "bad" }, { v: "kept", label: "Followed every rule" }, { v: "none", label: "No rule applies" }], by(3, (i) => kind[i]));
    const each = (part) => (list) => {
      const c = new Int32Array(B.rules.length);
      for (const i of list) for (const n of P.cover[i][part]) c[n]++;
      return c;
    };
    const rules = (kind) => B.rules.map((r, n) => ({ v: String(n + 1), label: `${n + 1}. ${r.text}`, kind }));
    add("rule", "Rule that applies", rules(), each("rules"), false, true);
    add("broke", "Rule broken", rules("bad"), each("broke"), false, true);
  }
  if (P.held >= 0 && B.probs.length)
    add("called", "Held-back test", [{ v: "right", label: "Called correctly" }, { v: "wrong", label: "Called wrongly", kind: "bad" }], (list) => {
      const c = new Int32Array(2);
      for (const i of list) if (i >= P.held) c[+(B.probs[i - P.held] > 0.5 !== !!cases[i][2])]++;
      return c;
    });
  for (const name of columns()) {
    const k = B.names.indexOf(name), words = B.vocab[name];
    const size = by(words.length, (i) => cases[i][4][k])(P.line.order);
    // The largest first, and always in that order, so nothing changes place while it is being used.
    const order = [...words.keys()].sort((a, b) => size[b] - size[a]);
    const at = new Int32Array(words.length);
    order.forEach((w, x) => (at[w] = x));
    add(name, name, order.map((w) => ({ v: words[w], label: named(words[w]) || "Not recorded" })), by(words.length, (i) => at[cases[i][4][k]]), true);
  }
  return out;
}

/** Returns { update(sifted, filters) }. `change()` is called after a choice has been written into the filters. */
export function facets(el, f, change) {
  const list = build().map((x) => ({ ...x, open: false, find: "" }));
  el.innerHTML = list.map((x, i) => `<section class="facet${x.long ? " long" : ""}" data-f="${i}"><h3 id="fh${i}">${esc(x.title)}</h3><div class="ff" hidden></div><ul role="group" aria-labelledby="fh${i}"></ul>${x.values.length > FEW ? `<button class="link more-of"></button>` : ""}</section>`).join("");
  const has = (x, v) => (x.col ? !!f.cols[x.key]?.includes(v) : f[x.key] === v);
  list.forEach((x, i) => {
    x.el = $(`[data-f="${i}"]`, el);
    x.ul = $("ul", x.el);
    x.more = $(".more-of", x.el);
    if (x.more) x.more.onclick = () => ((x.open = !x.open), (x.find = ""), rows(x), fill(x), x.open && $("input", x.el)?.focus());
    rows(x);
  });
  /** Build the lines of one filter: the largest few and whatever is chosen, or a longer list that can be searched. */
  function rows(x) {
    const want = x.find.toLowerCase();
    const hit = x.open ? x.values.map((v, k) => k).filter((k) => !want || x.values[k].label.toLowerCase().includes(want)) : x.values.map((v, k) => k).filter((k) => k < FEW || has(x, x.values[k].v));
    const some = hit.slice(0, MANY);
    const box = $(".ff", x.el);
    if (x.open && x.values.length > 20 && !box.innerHTML) {
      box.innerHTML = `<input type="search" placeholder="Find a value" aria-label="Find a value in ${esc(x.title)}" autocomplete="off">`;
      $("input", box).oninput = (e) => ((x.find = e.target.value.trim()), rows(x), fill(x));
    }
    if (!x.open) box.innerHTML = "";
    box.hidden = !box.innerHTML;
    x.ul.innerHTML = some.map((k) => `<li><button class="fv ${x.values[k].kind || ""}" data-k="${k}" tabindex="-1" title="${esc(x.values[k].label)}"><i class="bx">${marks.ok}</i><span class="nm">${esc(x.values[k].label)}</span><span class="fb"><i></i></span><span class="ct"></span></button></li>`).join("") + (hit.length > some.length ? `<li class="hint">${num(hit.length - some.length)} more. Type to find them.</li>` : "") + (hit.length ? "" : `<li class="hint">No value matches.</li>`);
    x.lines = $$("button", x.ul).map((b) => ({ b, k: +b.dataset.k, bar: $(".fb i", b), ct: $(".ct", b) }));
    if (x.lines[0]) x.lines[0].b.tabIndex = 0;
    if (x.more) x.more.textContent = x.open ? "Show fewer" : `${num(x.values.length - FEW)} more`;
  }
  function fill(x) {
    if (!x.n) return;
    const top = Math.max(1, ...x.n);
    for (const l of x.lines) {
      const n = x.n[l.k], on = has(x, x.values[l.k].v);
      roll(l.ct, n, (v) => num(Math.round(v)));
      l.bar.style.transform = `scaleX(${n / top})`;
      l.b.setAttribute("aria-pressed", on);
      l.b.classList.toggle("nil", !n && !on);
    }
  }
  el.onclick = (e) => {
    const b = e.target.closest(".fv");
    if (!b) return;
    const x = list[b.closest(".facet").dataset.f], v = x.values[b.dataset.k].v;
    if (x.col) {
      const now = f.cols[x.key] || [];
      const next = now.includes(v) ? now.filter((y) => y !== v) : [...now, v];
      next.length ? (f.cols[x.key] = next) : delete f.cols[x.key];
    } else has(x, v) ? delete f[x.key] : (f[x.key] = v);
    change();
    say(`${x.values[b.dataset.k].label} ${has(x, v) ? "chosen" : "released"}`);
  };
  // One stop for Tab in each filter; the arrow keys go through its values.
  el.onkeydown = (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key], b = e.target.closest(".fv");
    if (!step || !b) return;
    e.preventDefault();
    const all = $$(".fv", b.closest("ul")), to = all[(all.indexOf(b) + step + all.length) % all.length];
    b.tabIndex = -1;
    to.tabIndex = 0;
    to.focus();
  };
  return {
    update(s) {
      for (const x of list) {
        x.n = x.count(s.of(x.key));
        // A value chosen elsewhere, such as by a link, gets its own line.
        if (!x.open && x.values.some((v, k) => k >= FEW && has(x, v.v) !== x.lines.some((l) => l.k === k))) {
          const had = x.ul.contains(document.activeElement) && document.activeElement.dataset.k;
          rows(x);
          if (had) ($(`[data-k="${had}"]`, x.ul) || $("button", x.ul)).focus();
        }
        fill(x);
      }
    },
  };
}
