// The one table used everywhere: headings that sort and stay in view, rows that open, arrow keys from row to row.
// `tall` tables fill their pane and only build the rows in view; the others are split into pages.
import { $, $$, esc, num } from "./lib.js";
import { icon } from "./icons.js";
import { shift } from "./motion.js";
import { dropdown, put } from "./pick.js";

/**
 * cols: [{ name, title, get(row) for sorting, show(row) for html, num, width, cls, less, phone }]
 *   less: 1 to 4, left out as the table gets narrower (1 goes first). phone: a, b, c or d, its place in a two-line row.
 * base: every row there could be, as numbers from 0. The order is then worked out once and only sifted when the rows change.
 * open(row, byKey) is what choosing a row does. `on(row)` says whether it is the chosen one.
 */
export function grid(el, { cols, rows, sort = [-1, false], size = 50, empty = "None.", label = "", tall = false, on = () => false, open = null, head = "", base = null }) {
  let [by, up] = sort;
  let data = rows, all = rows;
  let page = 0, from = -1, cursor = 0;
  let shown = cols;
  const ranks = new Map();
  /** Every row's place for one column, as numbers. Text is ranked once, with the digits in it padded so 9 comes before 10. */
  const rank = (c, rows) => {
    if (ranks.get(c)?.of === rows) return ranks.get(c).list;
    const v = rows.map((r) => c.get(r)), list = new Float64Array(v.length);
    const blank = (x) => x === null || x === undefined || x === "";
    if (v.every((x) => blank(x) || typeof x === "number")) v.forEach((x, i) => (list[i] = blank(x) ? NaN : x));
    else {
      const word = new Map();
      for (const x of v) if (!blank(x) && !word.has(x)) word.set(x, String(x).toLowerCase().replace(/\d+/g, (d) => d.padStart(9, "0")));
      [...word.keys()].sort((x, y) => (word.get(x) < word.get(y) ? -1 : word.get(x) > word.get(y) ? 1 : 0)).forEach((x, i) => word.set(x, i));
      v.forEach((x, i) => (list[i] = blank(x) ? NaN : word.get(x)));
    }
    ranks.set(c, { of: rows, list });
    return list;
  };
  const whole = { key: "" };
  const sorted = () => {
    if (!base) return arrange(data);
    if (whole.key !== `${by} ${up}`) Object.assign(whole, { key: `${by} ${up}`, rows: arrange(base) });
    const on = new Uint8Array(base.length);
    for (const i of data) on[i] = 1;
    return whole.rows.filter((i) => on[i]);
  };
  const arrange = (rows) => {
    const list = rank(cols[by], rows), n = list.length, place = new Uint32Array(n);
    for (let i = 0; i < n; i++) place[i] = i;
    // Rows without a value come last whichever way it is sorted. Equal rows keep their order.
    place.sort((a, b) => (list[a] !== list[a] || list[b] !== list[b] ? (list[a] !== list[a]) - (list[b] !== list[b]) : up ? list[a] - list[b] : list[b] - list[a]) || a - b);
    return Array.from(place, (i) => rows[i]);
  };
  const cls = (c) => [c.num && "r", c.less !== undefined && `less${c.less}`, c.phone ? `ph-${c.phone}` : "ph-x", c.cls].filter(Boolean).join(" ");
  el.classList.add("gridbox");
  const sorts = cols.flatMap((c, i) => (c.get && c.name ? [[i, c.title || c.name]] : []));
  el.innerHTML = `<div class="phonesort"><label>Sort by ${dropdown("", "Sort by", sorts, by < 0 ? ["", "Choose"] : by)}</label></div><div class="scroll ${tall ? "tall" : ""}"><table class="grid" ${label ? `aria-label="${esc(label)}"` : ""}><thead></thead><tbody></tbody></table></div><div class="pager" hidden></div>`;
  const box = $(".scroll", el), table = $("table", el), headEl = $("thead", el), body = $("tbody", el);
  let ROW = 30, tallness = 600;
  const measure = () => {
    ROW = parseInt(getComputedStyle(table).getPropertyValue("--row")) || 30;
    tallness = box.clientHeight || 600;
  };

  function heading() {
    headEl.innerHTML = `<tr>${shown
      .map((c) => {
        const i = cols.indexOf(c), name = c.head || esc(c.name);
        return `<th scope="col" class="${cls(c)}" ${c.width ? `style="width:${c.width}px"` : ""} ${i === by ? `aria-sort="${up ? "ascending" : "descending"}"` : ""}>${c.get && c.name ? `<button data-sort="${i}" title="${esc(c.title || c.name)}"><span>${name}</span>${icon.sort}</button>` : name}</th>`;
      })
      .join("")}</tr>${head}`;
  }
  const line = (r, k) => {
    const mine = on(r);
    return `<tr data-k="${k}" ${tall ? `aria-rowindex="${k + 2}"` : ""} ${mine ? 'class="on" aria-current="true"' : ""}>${shown.map((c) => `<td class="${cls(c)}">${c.show ? c.show(r) : esc(c.get(r))}</td>`).join("")}</tr>`;
  };
  const gap = (h) => (h > 0 ? `<tr class="gap" aria-hidden="true" style="height:${h}px"><td></td></tr>` : "");
  const first = (tr) => $("a, button", tr);
  /** Only one row can be reached with Tab. The arrow keys do the rest. */
  function rove() {
    $$("tr[data-k]", body).forEach((tr) => $$("a, button", tr).forEach((b) => (b.tabIndex = +tr.dataset.k === cursor ? 0 : -1)));
    if (!$(`tr[data-k="${cursor}"]`, body)) {
      const b = first($("tr[data-k]", body) || body);
      if (b) b.tabIndex = 0;
    }
  }
  function view(force) {
    if (!all.length) {
      body.innerHTML = `<tr class="gap"><td colspan="${shown.length}" class="empty">${empty}</td></tr>`;
      $(".pager", el).hidden = true;
      return;
    }
    if (tall) {
      const seen = Math.ceil(tallness / ROW) + 14;
      const next = Math.max(0, Math.min(all.length - seen, Math.floor(box.scrollTop / ROW) - 7));
      if (!force && Math.abs(next - from) < 5) return;
      from = next;
      const some = all.slice(from, from + seen);
      const had = body.contains(document.activeElement) && document.activeElement.closest("tr")?.dataset.k;
      table.setAttribute("aria-rowcount", all.length + 1);
      body.innerHTML = gap(from * ROW) + some.map((r, k) => line(r, from + k)).join("") + gap((all.length - from - some.length) * ROW);
      rove();
      if (had) first($(`tr[data-k="${had}"]`, body) || el)?.focus({ preventScroll: true });
      return;
    }
    const pages = Math.max(1, Math.ceil(all.length / size));
    page = Math.min(page, pages - 1);
    const start = page * size, some = all.slice(start, start + size);
    if (cursor < start || cursor >= start + some.length) cursor = start;
    body.innerHTML = some.map((r, k) => line(r, start + k)).join("");
    rove();
    const pager = $(".pager", el);
    pager.hidden = pages < 2;
    pager.innerHTML = `<span>${num(start + 1)} to ${num(start + some.length)} of ${num(all.length)}</span><button class="small second" data-page="-1" ${page ? "" : "disabled"}>Previous</button><button class="small second" data-page="1" ${page < pages - 1 ? "" : "disabled"}>Next</button>`;
    $$("[data-page]", pager).forEach(
      (b) =>
        (b.onclick = () => {
          page += +b.dataset.page;
          view(true);
          ($(`[data-page="${b.dataset.page}"]:not([disabled])`, pager) || $("button:not([disabled])", pager))?.focus();
        }),
    );
  }
  function order(same) {
    all = by < 0 || !cols[by] ? data : sorted();
    if (!same) heading();
    if (by >= 0) put($(".phonesort .choose", el), by);
  }
  function sortBy(i, way) {
    const had = new Map($$("tr[data-k]", body).map((tr) => [all[+tr.dataset.k], +tr.dataset.k]));
    [by, up] = [i, way];
    page = cursor = 0;
    box.scrollTop = 0;
    order();
    view(true);
    slide(had);
  }
  /** Rows seen before and after slide to their new places; the rest fade in. */
  function slide(had) {
    if (!ROW) return;
    shift($$("tr[data-k]", body).slice(0, 60).map((tr) => {
      const k = +tr.dataset.k, was = had.get(all[k]);
      return [tr, was === undefined ? null : (was - k) * ROW];
    }));
  }
  headEl.onclick = (e) => {
    const b = e.target.closest("[data-sort]");
    if (!b) return;
    const i = +b.dataset.sort;
    sortBy(i, i === by ? !up : !cols[i].num);
    $(`[data-sort="${i}"]`, headEl).focus();
  };
  $(".phonesort .choose", el).onchange = (e) => sortBy(+e.target.value, !cols[+e.target.value].num);
  let raf;
  if (tall)
    box.addEventListener("scroll", () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => view());
    });
  const choose = (k, byKey) => {
    cursor = k;
    if (open) open(all[k], byKey);
    else first($(`tr[data-k="${k}"]`, body))?.click();
  };
  body.onclick = (e) => {
    const tr = e.target.closest("tr[data-k]");
    if (!tr) return;
    const control = e.target.closest("a, button, input, label");
    if (control && !control.matches("[data-open]")) return;
    if (String(getSelection()) && !control) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    if (open) return choose(+tr.dataset.k, e.detail === 0);
    if (!control) first(tr)?.click();
  };
  body.onkeydown = (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 12, PageUp: -12 }[e.key];
    const here = e.target.closest("tr[data-k]");
    if (!here) return;
    let k = e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : step ? +here.dataset.k + step : -1;
    if (!step && k < 0) return;
    k = Math.max(0, Math.min(all.length - 1, k));
    if (!tall) k = Math.max(page * size, Math.min(page * size + $$("tr[data-k]", body).length - 1, k));
    e.preventDefault();
    cursor = k;
    if (tall) reveal(k);
    else rove();
    const b = first($(`tr[data-k="${k}"]`, body));
    b?.focus({ preventScroll: tall });
    // In a list that fills a pane, moving to a row shows it, as in a mail list.
    if (tall && open) open(all[k]);
  };
  function reveal(k) {
    const top = k * ROW, room = tallness - headEl.offsetHeight - ROW;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (top > box.scrollTop + room) box.scrollTop = top - room;
    view(true);
  }
  measure();
  order();
  view(true);
  if (tall)
    new ResizeObserver(() => {
      const was = `${ROW} ${tallness}`;
      measure();
      if (was !== `${ROW} ${tallness}`) view(true);
    }).observe(box);
  else new ResizeObserver(measure).observe(box);
  return {
    set(next, slides) {
      const had = slides && new Map($$("tr[data-k]", body).map((tr) => [all[+tr.dataset.k], +tr.dataset.k]));
      data = next;
      page = cursor = 0;
      if (box.scrollTop) box.scrollTop = 0;
      order(true);
      view(true);
      if (had) slide(had);
    },
    all: () => all,
    redo: () => view(true),
    /** Show only these columns. */
    show(names) {
      shown = names ? cols.filter((c) => c.stay || names.includes(c.name)) : cols;
      order();
      view(true);
    },
    /** Bring a row into view without opening it. */
    find(row) {
      const k = all.indexOf(row);
      if (k < 0) return;
      cursor = k;
      if (tall) reveal(k);
    },
  };
}
