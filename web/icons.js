// Every icon and mark, drawn as lines on a 16 px square, or 12 px for the marks that sit beside a word.
const line = (d) => `<svg class="ic" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;
export const icon = {
  search: line("M7 2.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9ZM10.4 10.4 14 14"),
  down: line("M4 6.5 8 10.5l4-4"),
  right: line("M6.5 4 10.5 8l-4 4"),
  left: line("M9.5 4 5.5 8l4 4"),
  close: line("M4 4l8 8M12 4l-8 8"),
  sort: line("M8 3.5v9M5 9.5l3 3 3-3"),
  out: line("M6.5 3.5h-3v9h9v-3M9 3h4v4M13 3 7.5 8.5"),
  download: line("M8 2.5v8M5 7.5l3 3 3-3M3 13.5h10"),
  gear: line("M8 5.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4ZM8 1.8v2M8 12.2v2M1.8 8h2M12.2 8h2M3.6 3.6 5 5M11 11l1.4 1.4M12.4 3.6 11 5M5 11l-1.4 1.4"),
  play: line("M5 3.2v9.6L12.5 8Z"),
  pause: line("M5.5 3.5v9M10.5 3.5v9"),
  menu: line("M2.5 4.5h11M2.5 8h11M2.5 11.5h11"),
  columns: line("M2.5 3h11v10h-11ZM6.2 3v10M9.8 3v10"),
};

const mark = (body) => `<svg class="mk" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">${body}</svg>`;
/** Marks differ in shape as well as colour. */
export const marks = {
  one: mark(`<circle cx="6" cy="6" r="4" fill="var(--one)"/>`),
  two: mark(`<path d="M6 1.2 10.8 6 6 10.8 1.2 6Z" fill="var(--two)"/>`),
  ok: mark(`<path d="M2 6.4 4.8 9.2 10 3.2" fill="none" stroke="var(--soft)" stroke-width="1.5"/>`),
  bad: mark(`<path d="M2.5 2.5l7 7M9.5 2.5l-7 7" fill="none" stroke="var(--bad)" stroke-width="1.8"/>`),
  full: mark(`<rect x="1.5" y="1.5" width="9" height="9" fill="var(--ink)"/>`),
  half: mark(`<path d="M2 2h8v8H2Z" fill="none" stroke="var(--ink)"/><path d="M2 2h4v8H2Z" fill="var(--ink)"/>`),
  none: mark(`<path d="M2 2h8v8H2Z" fill="none" stroke="var(--ink)"/>`),
  against: mark(`<path d="M2 2h8v8H2Z" fill="none" stroke="var(--bad)" stroke-width="1.4"/><path d="M2 10 10 2" stroke="var(--bad)" stroke-width="1.4"/>`),
  off: mark(`<path d="M2 2h8v8H2Z" fill="none" stroke="var(--edge)" stroke-dasharray="2 1.6"/>`),
  wait: mark(`<circle cx="6" cy="6" r="3.8" fill="none" stroke="var(--edge)" stroke-width="1.3"/>`),
};
/** A state shown as a small mark and a word. */
export const state = (kind, text) => `<span class="st ${kind}">${marks[kind]}<span>${text}</span></span>`;
