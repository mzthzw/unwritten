// The rule book: its outline, its text with each rule's number beside the passage it was compared with, and the rules by how they stand to it.
import { $, $$, calm, esc, main, num, page as frame, pc } from "../lib.js";
import { P, at, followed, law as read } from "../store.js";
import { pane, split } from "../panes.js";
import { state } from "../icons.js";
import { numbered, opening, paragraphs, spans, squash } from "../law.js";

const GROUPS = [["against", "Contradicts it", "against"], ["silent", "Not in it", "none"], ["partly", "Partly in it", "half"], ["written", "In it", "full"], ["unchecked", "Not compared", "off"]];
/** Printed double quotes that the source spells as two single ones. */
const text = (s) => esc(s).replace(/‘‘/g, "“").replace(/’’/g, "”");

export async function rulebook(_, part, page, query = "") {
  const B = P.book, law = await read();
  if (!law.text)
    return page.show(() => (main.innerHTML = frame({ title: "Rule book", body: `<div class="blank"><p>This project has none. Create it again with the policy or law the decisions should follow to compare the rules with it.</p><div class="turn"><a class="button" href="#/new">New project</a></div></div>` })));
  const paras = numbered(paragraphs(law.text)), quotes = B.rules.map((r, n) => ({ n, quote: squash(r.law.quote || "") }));
  const found = paras.map((p) => spans(p.text, quotes));
  // A passage can be printed twice; a rule is numbered beside the first.
  const where = new Map();
  found.forEach((list, i) => list.forEach((s) => s.rules.forEach((n) => where.has(n) || where.set(n, i))));
  const beside = paras.map((_, i) => B.rules.map((r, n) => n).filter((n) => where.get(n) === i));
  const groups = GROUPS.map(([key, label, mark]) => ({ key, label, mark, rules: B.rules.map((r, n) => n).filter((n) => B.rules[n].law.status === key) })).filter((g) => g.rules.length);

  const row = (p, i) => {
    if (!(p.start || p.depth <= 1 || beside[i].length)) return "";
    const [section, rest] = p.full.split(" ");
    return `${p.start && rest ? `<li class="sec">${esc(section)}</li>` : ""}<li><a href="${at("rulebook")}?clause=${i}" data-to="${i}" class="d${p.start ? 0 : p.depth}"><span class="no">${esc(rest || (p.start ? section : ""))}</span><span class="nm">${text(opening(p.rest, 90))}</span><span class="at">${beside[i].map((n) => n + 1).join(", ")}</span></a></li>`;
  };
  const para = (p, i) => {
    let html = "", from = p.text.length - p.rest.length;
    for (const { s, e, rules } of found[i]) {
      html += `${text(p.text.slice(from, s))}<mark class="${rules.some((n) => B.rules[n].law.status === "against") ? "bad" : ""}" data-r="${rules.join(" ")}">${text(p.text.slice(s, e))}</mark>`;
      from = e;
    }
    return `<div class="para d${p.depth}" data-p="${i}"><div class="mg">${beside[i].map((n) => `<button data-n="${n}" aria-label="Rule ${n + 1}: ${esc(B.rules[n].text)}" title="${esc(B.rules[n].text)}">${n + 1}</button>`).join("")}</div><p>${p.marks.length ? `<span class="no">${p.marks.map(esc).join(" ")}</span> ` : ""}${html}${text(p.text.slice(from))}</p></div>`;
  };
  const one = (n) => {
    const r = B.rules[n], [yes, all] = followed(r);
    return `<li class="rr" data-rule="${n}"><button data-n="${n}"><span class="no">${n + 1}</span><span>${esc(r.text)}</span></button><p>${esc(r.law.note)}</p><p class="hint">Followed by ${num(yes)} of ${num(all)} (${pc(all ? yes / all : 0)}). <a href="${at("rule", n + 1)}">Open rule</a></p></li>`;
  };
  await page.show(() => {
    main.innerHTML = frame({
      title: "Rule book",
      facts: `${esc(law.name || "Text")}. ${B.rules.length ? `${num(B.rules.length)} rules compared with it: ${groups.map((g) => `${num(g.rules.length)} ${{ against: g.rules.length === 1 ? "contradicts it" : "contradict it", silent: "not in it", partly: "partly in it", written: "in it", unchecked: "not compared" }[g.key]}`).join(", ")}.` : "No rules were found to compare with it."}`,
      tools: `<div class="seg onphone" role="group" aria-label="Show">${[["rules", "Rules"], ["text", "Text"], ["outline", "Outline"]].map(([k, t]) => `<button data-show="${k}" aria-pressed="${k === "rules"}">${t}</button>`).join("")}</div>`,
      body: split(
        "outline", "cols", "a", 300,
        pane("Outline", `<ol class="outline">${paras.map(row).join("")}</ol>`, { id: "outline" }),
        split("lawrules", "cols", "b", 380, pane(esc(law.name || "Text"), `<div class="book" id="book"></div>`, { id: "law" }), pane("Rules", `<div id="groups"></div>`, { id: "lawrules" }), { min: 280, max: 620, label: "Resize the list of rules" }),
        { min: 200, max: 480, label: "Resize the outline" },
      ),
    });
    const box = $(".split");
    box.dataset.show = "rules";
    const turn = (k) => {
      box.dataset.show = k;
      $$("[data-show]", $(".head")).forEach((b) => b.setAttribute("aria-pressed", b.dataset.show === k));
    };
    $$("button[data-show]").forEach((b) => (b.onclick = () => turn(b.dataset.show)));
    const onphone = () => $(".seg.onphone").offsetParent !== null;
    const see = (el, block = "center") => el?.scrollIntoView({ block, behavior: calm() ? "auto" : "smooth" });
    const mark = (list) => {
      $$(".on", box).forEach((x) => x.classList.remove("on"));
      list.forEach((x) => x?.classList.add("on"));
    };
    /** Choose a rule: its passage, its clause in the outline and its place in the list. */
    const choose = (n, { from, address = true } = {}) => {
      if (!B.rules[n]) return;
      const i = where.get(n), passages = $$("mark[data-r]").filter((m) => m.dataset.r.split(" ").includes(String(n)));
      mark([...passages, $(`.rr[data-rule="${n}"]`), $(`[data-to="${i}"]`), $(`.mg [data-n="${n}"]`)]);
      $$(".rr button").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.n === n));
      if (onphone()) turn(i === undefined || from === "text" ? "rules" : "text");
      if (from !== "text") see(passages[0]);
      if (from !== "list") see($(`.rr[data-rule="${n}"]`), "nearest");
      see($(`[data-to="${i}"]`), "nearest");
      if (address) history.replaceState(null, "", `${at("rulebook")}?${n + 1}`);
    };
    const clause = (i, address = true) => {
      const to = $(`.para[data-p="${i}"]`);
      if (!to) return;
      mark([to, $(`[data-to="${i}"]`)]);
      $$(".rr button").forEach((b) => b.setAttribute("aria-pressed", false));
      if (onphone()) turn("text");
      see(to);
      if (address) history.replaceState(null, "", `${at("rulebook")}?clause=${i}`);
    };
    $(".outline").onclick = (e) => {
      const a = e.target.closest("a");
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      clause(a.dataset.to);
    };
    page.later(() => ($("#book").innerHTML = paras.map(para).join("")));
    page.later(() => {
      $("#groups").innerHTML = groups.length ? groups.map((g) => `<section class="part"><h3>${state(g.mark, g.label)} <span class="hint">${g.rules.length}</span></h3><ul>${g.rules.map(one).join("")}</ul></section>`).join("") : `<p class="blank">No rules were found.</p>`;
      $("#book").onclick = (e) => e.target.closest("[data-n]") && choose(+e.target.closest("[data-n]").dataset.n, { from: "text" });
      $("#groups").onclick = (e) => e.target.closest("button[data-n]") && choose(+e.target.closest("[data-n]").dataset.n, { from: "list" });
    });
    page.later(() => {
      const at_ = query.match(/^clause=(\d+)$/);
      if (at_) clause(+at_[1], false);
      else if (/^\d+$/.test(query)) choose(+query - 1, { address: false });
    });
  });
}
