// Small helpers shared by every page.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const main = $("#main");
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const figures = new Intl.NumberFormat("en-GB");
export const num = (n) => figures.format(n);
export const pc = (x) => (x == null || Number.isNaN(x) ? "none" : `${Math.round(x * 100)}%`);
export const pc1 = (x) => `${(x * 100).toFixed(1)}%`;
export const say = (t) => ($("#live").textContent = t);
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : "");
export const day = (s) => {
  if (!s || s.length < 8) return s || "";
  return new Date(s.length > 10 ? s : `${s}T12:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};
export const many = (n, one, more = `${one}s`) => `${num(n)} ${n === 1 ? one : more}`;
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const phone = () => matchMedia("(max-width: 820px)").matches;

/** What the browser remembers between visits. Nothing breaks when it does not allow it. */
export const kept = {
  get(key, or) {
    try {
      return JSON.parse(localStorage.getItem(`unwritten:next:${key}`)) ?? or;
    } catch {
      return or;
    }
  },
  set(key, v) {
    try {
      localStorage.setItem(`unwritten:next:${key}`, JSON.stringify(v));
    } catch {
      // Private windows may refuse.
    }
  },
};

/** The top of every page: its only h1, one line of facts, actions at the right, and a row of tabs when it has parts. */
export const page = ({ title, facts = "", tools = "", tabs = null, body, cls = "" }) =>
  // On a phone only the first sentence of the facts is shown; the rest is on the page itself.
  `<header class="head"><div class="headrow"><div class="ttl"><h1 tabindex="-1">${title}</h1>${facts ? `<p class="facts">${facts.includes("<") ? facts : facts.replace(/^(.+?\.) (.+)$/, "$1<span> $2</span>")}</p>` : ""}</div><div class="tools">${tools}</div></div>${
    tabs ? `<nav class="tabs" aria-label="In this section">${tabs.map(([href, label, on, n]) => `<a href="${href}" ${on ? 'aria-current="page"' : ""}>${label}${n === undefined ? "" : ` <span class="n">${n}</span>`}</a>`).join("")}</nav>` : ""
  }</header><div class="work ${cls}">${body}</div>`;

/** A titled part of a pane. */
export const part = (title, body, { id = "", tools = "", flush = false, cls = "", h = 2 } = {}) =>
  `<section class="part ${cls}" ${id ? `id="${id}"` : ""}><header><h${h}>${title}</h${h}>${tools ? `<div class="tools">${tools}</div>` : ""}</header><div class="${flush ? "flush" : "in"}">${body}</div></section>`;
/** Pairs of a name and a value. */
export const facts = (rows) => `<dl class="props">${rows.filter(Boolean).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;

/** A button that asks once more before doing something that cannot be undone. */
export function twice(b, work) {
  const label = b.textContent;
  b.onclick = () => {
    if (b.dataset.sure) return work(b);
    b.dataset.sure = 1;
    b.textContent = "Delete for good";
    b.classList.add("danger");
  };
  b.onblur = () => {
    delete b.dataset.sure;
    b.textContent = label;
    b.classList.remove("danger");
  };
}

export async function api(path, body) {
  let r;
  try {
    r = await fetch(path, body === undefined ? {} : { method: "POST", body: body instanceof Blob ? body : JSON.stringify(body) });
  } catch {
    throw new Error("The program is not answering. Start it again, then reload this page.");
  }
  const j = await r.json().catch(() => ({ error: "The program gave no answer. Try again." }));
  if (!r.ok) throw new Error(j.error || "Not found.");
  return j;
}

/** Run an action from a button: disable it while working and show any problem next to it. */
export async function act(button, status, work) {
  button.disabled = true;
  status.className = "status";
  try {
    await work(status);
  } catch (e) {
    status.className = "status red";
    status.textContent = e.message;
  }
  if (button.isConnected) button.disabled = false;
}

/** A list of errors above a form, each linked to its field. */
export function problems(box, list) {
  box.innerHTML = list.length
    ? `<div class="problems" tabindex="-1" role="alert"><p>${list.length === 1 ? "One thing to correct" : `${list.length} things to correct`}</p><ul>${list.map(([text, id]) => `<li>${id ? `<a href="#${id}" data-to="${id}">${esc(text)}</a>` : esc(text)}</li>`).join("")}</ul></div>`
    : "";
  $$("[aria-invalid]").forEach((x) => x.removeAttribute("aria-invalid"));
  if (!list.length) return;
  list.forEach(([, id]) => id && document.getElementById(id)?.setAttribute("aria-invalid", "true"));
  $$("[data-to]", box).forEach(
    (a) =>
      (a.onclick = (e) => {
        e.preventDefault();
        document.getElementById(a.dataset.to)?.focus();
      }),
  );
  $(".problems", box).focus();
}

export function save(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function download(name, rows) {
  // A leading = + - @ would run as a formula when the file is opened in a spreadsheet.
  const cell = (v) => {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s) && !/^-?[\d.,]+%?$/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  save(name, "\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n"), "text/csv");
}
export const fileName = (title, part) => `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${part}.csv`;
