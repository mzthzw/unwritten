// Small helpers shared by every page.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const main = $("#main");
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const num = (n) => Number(n).toLocaleString("en-GB");
export const pc = (x) => (x == null ? "none" : `${Math.round(x * 100)}%`);
export const say = (t) => ($("#live").textContent = t);
export const cap = (s) => s[0].toUpperCase() + s.slice(1);
export const day = (s) => {
  if (!s || s.length < 8) return s || "";
  return new Date(s.length > 10 ? s : `${s}T12:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};
export const many = (n, one, more = `${one}s`) => `${num(n)} ${n === 1 ? one : more}`;

/** The live readout at the right of the status line. */
export const read = (t) => ($("#read").textContent = t);
/** A section inside a pane. */
export const panel = (title, body, { id = "", tools = "", flush = false, cls = "" } = {}) => `<section class="panel ${cls}" ${id ? `id="${id}"` : ""}><header><h3>${title}</h3><div class="tools">${tools}</div></header><div class="${flush ? "flush" : "in"}">${body}</div></section>`;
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

const DOING = { start: "Starting", understand: "Working out the conditions", read: "Reading cases, results hidden", replay: "Applying it to past decisions", draft: "Writing the clause", apply: "Second reader applying the clause", suggest: "Comparing exceptions with similar cases", test: "Testing each reason", split: "Starting" };
/** Start a background job and wait for it, showing its progress in `el`. Resolves with the job's result. */
export async function job(path, body, el) {
  const { id } = await api(path, body);
  for (let gap = 300; ; gap = Math.min(1200, gap + 100)) {
    const j = await api(`/api/job/${id}`);
    if (j.stage === "failed") throw new Error(j.error);
    if (j.stage === "done") {
      el.textContent = "";
      return j.result;
    }
    el.textContent = `${DOING[j.stage] || "Working"}${j.at ? `, ${Math.round(j.at * 100)}%` : ""}`;
    await new Promise((ok) => setTimeout(ok, gap));
  }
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
