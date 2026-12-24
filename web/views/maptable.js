// The map's figures as tables, for reading, copying and screen readers. Built once for a grouping, then only the figures change.
import { $$, esc, num, pc } from "../lib.js";
import { P, cap1, side } from "../store.js";
import { bandName } from "./map.js";

const put = (el, s) => el.said !== s && (el.textContent = el.said = s);
/** Returns { parts, update }: `parts` build one table each, so they can be spread over several frames. */
export function tableView(el, plan, name) {
  const B = P.book, { cols, of } = plan, wide = cols[1].length;
  el.innerHTML = `<div class="tables gridbox"></div>`;
  const box = el.firstChild, rows = [[], []];
  let cells = null;
  const one = (c, title) => () => {
    box.insertAdjacentHTML("beforeend", `<table class="grid still"><caption>${esc(title)}</caption><thead><tr><th scope="col">${esc(title)}</th><th scope="col" class="r">${esc(cap1(B.units))}</th><th scope="col" class="r w2">${esc(cap1(side(1)))}</th><th scope="col" class="r w2 less2">${esc(cap1(side(0)))}</th><th scope="col" class="r less1">Rule applies</th><th scope="col" class="r less1">Broke it</th></tr></thead><tbody>${cols[c]
      .map((b) => `<tr><th scope="row" title="${esc(bandName(c, b))}">${esc(bandName(c, b))}</th><td class="r"></td><td class="r"></td><td class="r less2"></td><td class="r less1"></td><td class="r less1"></td></tr>`)
      .join("")}</tbody></table>`);
    rows[c] = $$("tbody tr", box.lastChild).map((tr) => $$("td", tr));
  };
  const cross = () => {
    box.insertAdjacentHTML("beforeend", `<div class="sideways wide-only"><table class="grid still cross" style="min-width:${200 + wide * 42}px"><caption>${esc(name)} by strongest rule, ${esc(B.units)}</caption><thead><tr><th scope="col">${esc(name)}</th>${cols[1].map((b) => `<th scope="col" class="r" title="${esc(bandName(1, b))}">${b.rule < 0 ? "None" : b.rule + 1}</th>`).join("")}</tr></thead><tbody>${cols[0]
      .map((b) => `<tr><th scope="row" title="${esc(bandName(0, b))}">${esc(bandName(0, b))}</th>${cols[1].map(() => `<td class="r"></td>`).join("")}</tr>`)
      .join("")}</tbody></table></div>`);
    cells = $$("td", box.lastChild);
  };
  return {
    parts: [one(0, name), one(1, "Strongest rule that applies"), cross],
    update(mask, broke) {
      const sums = cols.slice(0, 2).map((c) => c.map(() => [0, 0, 0, 0])), both = new Int32Array(cols[0].length * wide);
      for (let i = 0; i < mask.length; i++) {
        if (!mask[i]) continue;
        const won = B.cases[i][2], ruled = P.lead[i] >= 0;
        for (let c = 0; c < 2; c++) {
          const x = sums[c][of[c][i]];
          x[0]++;
          x[1] += won;
          if (ruled) x[2]++;
          x[3] += broke[i];
        }
        both[of[0][i] * wide + of[1][i]]++;
      }
      const share = (k, n) => (n ? `${num(k)}  (${pc(k / n)})` : "0");
      sums.forEach((list, c) => rows[c].forEach((td, k) => {
        const [n, won, ruled, odd] = list[k];
        [num(n), share(won, n), share(n - won, n), num(ruled), num(odd)].forEach((s, j) => put(td[j], s));
      }));
      const most = Math.max(1, ...both);
      cells?.forEach((td, k) => {
        const s = both[k] ? num(both[k]) : "";
        if (td.said === s && td.most === most) return;
        put(td, s);
        td.most = most;
        td.style.backgroundColor = `rgb(18 24 27 / ${((both[k] / most) * 0.22).toFixed(3)})`;
      });
    },
  };
}
