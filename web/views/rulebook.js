import { $, $$, api, esc, main, num, pc } from "../lib.js";
import { P, SHORT, at, lawState } from "../store.js";
import { pane, split } from "../panes.js";
import { followed } from "./rules.js";

const squash = (s) => s.replace(/\s+/g, " ").trim();
/** Lines that were wrapped to fit a page are joined again; a new item starts a new paragraph. */
function paragraphs(text) {
  const out = [];
  for (const line of text.split("\n")) {
    const fresh = !out.length || /^\s*$/.test(line) || /^\s*(\(\w{1,3}\)|\d+(\.\d+)*\.)\s/.test(line);
    if (fresh) out.push(line.trim());
    else out[out.length - 1] += ` ${line.trim()}`;
  }
  return out.map(squash).filter(Boolean);
}
/** The rule book as a marked-up copy: rules in the margin beside the passage they were compared with, and the ones it never states written in at the end. */
export async function rulebook(_, part, page, query) {
  const B = P.book;
  const law = await api(`/api/project/${P.id}/rulebook`);
  if (!law.text) {
    main.innerHTML = pane("Rule book", `<div class="in"><p>This project has none. Create it again with the policy or law the decisions should follow to compare the rules with it.</p><div class="turn"><a class="button" href="#/new">New project</a></div></div>`, { h: 1 });
    return;
  }
  const list = B.rules.map((r, i) => ({ r, n: i + 1, quote: squash(r.law.quote || "") }));
  const outside = list.filter((x) => !x.quote);
  const placed = new Set();
  const share = (r) => {
    const [yes, n] = followed(r);
    return `Followed in ${num(yes)} of ${num(n)}, ${pc(yes / n)}`;
  };
  const one = (p) => {
    // Longest passage first, one mark per passage, never one inside another.
    const spans = [];
    list
      .filter((x) => x.quote)
      .sort((a, b) => b.quote.length - a.quote.length)
      .forEach((x) => {
        const s = p.indexOf(x.quote);
        if (s < 0) return;
        const over = spans.find((y) => s < y.e && s + x.quote.length > y.s);
        if (over) over.rules.push(x);
        else spans.push({ s, e: s + x.quote.length, rules: [x] });
      });
    let from = 0, html = "";
    const notes = [];
    for (const { s, e, rules } of spans.sort((a, b) => a.s - b.s)) {
      const ns = rules.map((x) => x.n).join(" ");
      html += `${esc(p.slice(from, s))}<mark class="${rules.some((x) => x.r.law.status === "against") ? "bad" : ""}" data-r="${ns}">${esc(p.slice(s, e))}</mark>`;
      from = e;
      rules.filter((x) => !placed.has(x.n)).forEach((x) => (placed.add(x.n), notes.push(x)));
    }
    const margin = notes.map((x) => `<div class="note" data-r="${x.n}"><a href="${at("rule", x.n)}">${x.n}. ${esc(x.r.text)}</a><p>${lawState(x.r)}</p><p>${esc(x.r.law.note)}</p><p class="hint">${share(x.r)}</p></div>`).join("");
    return `<div class="para"><p>${html + esc(p.slice(from))}</p><aside>${margin}</aside></div>`;
  };
  const body = paragraphs(law.text).map(one).join("");
  const added = outside.length ? `<h2 class="cut">Not in this text</h2>${outside.map((x) => `<div class="para"><p><ins data-r="${x.n}">${esc(x.r.text)}</ins></p><aside><div class="note" data-r="${x.n}"><a href="${at("rule", x.n)}">Rule ${x.n}</a><p>${esc(x.r.law.note)}</p><p class="hint">${share(x.r)}</p></div></aside></div>`).join("")}` : "";
  main.innerHTML = split(
    "rulebook", "cols", 25,
    pane("Rule book", `<ol class="index">${list.map((x) => `<li><a href="${at("rulebook")}?${x.n}" data-to="${x.n}"><span>${x.n}</span><span>${esc(x.r.text)}</span>${lawState(x.r, SHORT)}</a></li>`).join("")}</ol>`, { h: 1, meta: `${outside.length} of ${list.length} rules not in it` }),
    pane(esc(law.name || "Text"), `<div class="book">${body}${added}</div>`, { cls: "law", id: "law" }),
  );
  const go = (n, focus) => {
    const to = $$("mark[data-r], ins[data-r]").find((m) => m.dataset.r.split(" ").includes(String(n)));
    $$(".on").forEach((x) => x.classList.remove("on"));
    $(`[data-to="${n}"]`)?.classList.add("on");
    if (!to) return;
    to.classList.add("on");
    $(`.note[data-r="${n}"]`)?.classList.add("on");
    setTimeout(() => to.scrollIntoView({ block: "center" }), focus ? 0 : 60);
  };
  $$("[data-to]").forEach(
    (a) =>
      (a.onclick = (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        history.replaceState(null, "", a.getAttribute("href"));
        go(a.dataset.to, true);
      }),
  );
  if (query) go(query);
}
