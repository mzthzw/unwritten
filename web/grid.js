// The one table used everywhere: sortable headings, filters under them, and rows that open.
// `tall` tables scroll in their own space and only build the rows in view; the others are split into pages.
import { $, $$, esc, num } from "./lib.js";

/** cols: [{ name, get(row) for sorting, show(row) for html, num, opt, cls, width, filter: html }]. `opt` columns are left out on phones. */
export function grid(el, { cols, rows, sort = [-1, false], size = 50, empty = "None.", label = "", tall = false, on = () => false }) {
  let [by, up] = sort;
  let page = 0;
  let data = rows;
  let all = rows;
  let from = -1;
  const blank = (v) => v === null || v === undefined || v === "";
  const compare = (a, b) => {
    const x = cols[by].get(a);
    const y = cols[by].get(b);
    if (blank(x) || blank(y)) return blank(x) - blank(y);
    return (typeof x === "number" ? x - y : String(x).localeCompare(String(y), "en", { numeric: true })) * (up ? 1 : -1);
  };
  const cls = (c) => [c.num && "r", c.opt && "opt", c.cls].filter(Boolean).join(" ");
  const filters = cols.some((c) => c.filter);
  el.innerHTML = `<div class="scroll ${tall ? "tall" : ""}"><table class="grid" ${label ? `aria-label="${esc(label)}"` : ""}><thead><tr>${cols
    .map((c, i) => `<th scope="col" class="${cls(c)}" ${c.width ? `style="width:${c.width}px"` : ""}>${c.get ? `<button data-sort="${i}" title="${esc(c.name)}">${esc(c.name)}</button>` : esc(c.name)}</th>`)
    .join("")}</tr>${filters ? `<tr class="filter">${cols.map((c) => `<td class="${cls(c)}">${c.filter || ""}</td>`).join("")}</tr>` : ""}</thead><tbody></tbody></table></div><div class="pager" hidden></div>`;
  const box = $(".scroll", el);
  const body = $("tbody", el);
  const ROW = parseInt(getComputedStyle(box).getPropertyValue("--row")) || 27;
  const line = (r, k) => `<tr data-k="${k}" ${on(r) ? 'class="on"' : ""}>${cols.map((c) => `<td class="${cls(c)}">${c.show ? c.show(r) : esc(c.get(r))}</td>`).join("")}</tr>`;
  const gap = (h) => (h > 0 ? `<tr class="gap" aria-hidden="true" style="height:${h}px"><td colspan="${cols.length}"></td></tr>` : "");

  function sorted() {
    all = by < 0 ? data : [...data].sort(compare);
    $$("thead tr:first-child th", el).forEach((th, i) => (i === by ? th.setAttribute("aria-sort", up ? "ascending" : "descending") : th.removeAttribute("aria-sort")));
  }
  function view(force) {
    if (!all.length) return void (body.innerHTML = `<tr class="gap"><td colspan="${cols.length}" class="empty">${empty}</td></tr>`);
    if (tall) {
      const seen = Math.ceil((box.clientHeight || 400) / ROW) + 12;
      const next = Math.max(0, Math.min(all.length - seen, Math.floor(box.scrollTop / ROW) - 6));
      if (!force && Math.abs(next - from) < 4) return;
      from = next;
      const part = all.slice(from, from + seen);
      body.innerHTML = gap(from * ROW) + part.map((r, k) => line(r, from + k)).join("") + gap((all.length - from - part.length) * ROW);
      return;
    }
    const pages = Math.max(1, Math.ceil(all.length / size));
    page = Math.min(page, pages - 1);
    const start = page * size;
    const part = all.slice(start, start + size);
    body.innerHTML = part.map((r, k) => line(r, start + k)).join("");
    const pager = $(".pager", el);
    pager.hidden = pages < 2;
    pager.innerHTML = `<span>${num(start + 1)} to ${num(start + part.length)} of ${num(all.length)}</span><button class="small" data-page="-1" ${page ? "" : "disabled"}>Previous</button><button class="small" data-page="1" ${page < pages - 1 ? "" : "disabled"}>Next</button>`;
    $$("[data-page]", pager).forEach(
      (b) =>
        (b.onclick = () => {
          page += +b.dataset.page;
          view(true);
          ($(`[data-page="${b.dataset.page}"]:not([disabled])`, pager) || $("button:not([disabled])", pager))?.focus();
        }),
    );
  }
  $$("[data-sort]", el).forEach(
    (b) =>
      (b.onclick = () => {
        const i = +b.dataset.sort;
        [by, up] = i === by ? [by, !up] : [i, !cols[i].num];
        page = 0;
        box.scrollTop = 0;
        sorted();
        view(true);
      }),
  );
  let raf;
  if (tall)
    box.onscroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => view());
    };
  body.onclick = (e) => {
    // A click anywhere on a row does what its first link or button does.
    const tr = e.target.closest("tr");
    if (tr && !e.target.closest("a, button, input, select, label") && !String(getSelection())) $("a, button", tr)?.click();
  };
  body.onkeydown = (e) => {
    // Up and down move from row to row, opening each one, as in a mail list.
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    const k = +e.target.closest("tr")?.dataset.k + step;
    if (!tall || !step || !(k >= 0 && k < all.length)) return;
    e.preventDefault();
    const top = k * ROW, room = box.clientHeight - $("thead", el).offsetHeight - ROW;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (top > box.scrollTop + room) box.scrollTop = top - room;
    view(true);
    const b = $(`tr[data-k="${k}"] :is(a, button)`, body);
    b?.focus({ preventScroll: true });
    b?.click();
  };
  sorted();
  view(true);
  return {
    set(next) {
      data = next;
      page = 0;
      box.scrollTop = 0;
      sorted();
      view(true);
    },
    all: () => all,
    redo: () => view(true),
  };
}
