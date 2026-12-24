// Files checked against the project: a new one, with its columns matched, and the ones checked before.
import { $, $$, act, api, day, esc, main, many, num, page as frame, problems } from "../lib.js";
import { P, at, named } from "../store.js";
import { pane, split } from "../panes.js";
import { dropdown } from "../pick.js";
import { job } from "../jobs.js";
import { drops, dropbox } from "../drop.js";
import { head, match, read, rename, same } from "../sheet.js";
import { checkTabs } from "./check.js";
import { fileResult } from "./fileresult.js";

export async function files(_, id, page) {
  if (id) return fileResult(id, page);
  const pid = P.id, B = P.book;
  const [all, s] = await Promise.all([api(`/api/project/${pid}/checks`), api(`/api/project/${pid}/settings`)]);
  const m = s.map || {}, list = (v) => (v.length > 6 ? `${v.slice(0, 6).join(", ")} and ${num(v.length - 6)} more` : v.join(", "));
  const seen = (f) => (B.choices[f] || []).filter(Boolean).map(named);
  // Each column of the project's first file, what it is for, and what this project knows of it. Only facts are needed.
  const need = [
    ...(m.fields || []).map((f) => ({ name: f, use: "Fact", known: s.edges?.[f] ? "Any number" : list(seen(m.columns?.[f] || f)), must: true })),
    { name: m.id, use: "Reference", known: "Line numbers are used without it" },
    { name: m.date, use: "Date", known: "Can be missing" },
    { name: m.text, use: "Description", known: P.model ? "The written case. Facts are read from it" : "The written case. Not read without a language model" },
    { name: m.outcome, use: "Result", known: `Can be missing or empty. ${(m.won || []).join(", ")} counts as ${B.won}` },
  ].filter((x) => x.name);
  await page.show(() => {
    main.innerHTML = frame({
      title: "Check a file",
      facts: `Gives each line its likely result and the rules it breaks.`,
      tabs: checkTabs("file"),
      body: split(
        "checkfile", "cols", "b", 520,
        pane("", need.length
          ? `<form id="f" novalidate><div class="part"><div id="wrong"></div>${dropbox("file", "File to check", ".csv,.tsv,.json,.jsonl,.txt", "CSV with a header row and one line for each case.")}<p class="status" id="got" role="status"></p></div>
              <div class="gridbox"><table class="grid still need"><caption>Columns</caption><thead><tr><th scope="col">In this project</th><th scope="col">Used as</th><th scope="col">In your file</th><th scope="col">First line</th><th scope="col" class="less3">Values in this project</th></tr></thead><tbody>${need.map((x, i) => `<tr data-i="${i}"><th scope="row">${esc(x.name)}</th><td>${x.use}</td><td class="pickcell"><span class="hint">Choose a file</span></td><td class="eg"></td><td class="less3 hint" title="${esc(x.known)}">${esc(x.known)}</td></tr>`).join("")}</tbody></table></div>
              <div class="part"><div class="turn"><button>Check the file</button><p class="status" id="s" role="status"></p></div></div></form>`
          : `<p class="blank">This project was made with an older version and cannot check files. Create it again.</p>`, { label: "New check" }),
        pane("Checked files", all.length
          ? `<div class="gridbox"><table class="grid still list2"><thead><tr><th scope="col">File</th><th scope="col" class="r">Lines</th><th scope="col" class="r">Broke a rule</th><th scope="col" class="less4">Checked</th></tr></thead><tbody>${all.map((c) => `<tr data-k="${c.id}"><th scope="row" class="wrap"><a href="${at("files", c.id)}">${esc(c.name || "Untitled")}</a></th><td class="r">${num(c.lines)}<span class="narrow"> ${c.lines === 1 ? "line" : "lines"}</span></td><td class="r">${num(c.broke)}<span class="narrow"> broke a rule</span></td><td class="less4">${esc(day(c.created))}</td></tr>`).join("")}</tbody></table></div>`
          : `<p class="blank">No files checked yet.</p>`, { meta: all.length ? num(all.length) : "" }),
        { min: 300, max: 760, label: "Resize the checked files" },
      ),
    });
    const rows = $(".list2 tbody");
    if (rows)
      rows.onclick = (e) => {
        const row = e.target.closest("[data-k]");
        if (row && !e.target.closest("a")) location.hash = at("files", row.dataset.k);
      };
    if (need.length) wire();
  });

  function wire() {
    let file = null, sheet = null, to = {};
    const line = (i) => $(`.need [data-i="${i}"]`);
    /** Show for each column which one of the file it takes, and what its first line says. */
    const show = () => need.forEach((x, i) => {
      const n = to[x.name], k = sheet?.names.indexOf(n) ?? -1, eg = k < 0 ? "" : sheet.first[0]?.[k] || "";
      $(".eg", line(i)).textContent = eg.length > 80 ? `${eg.slice(0, 78)}…` : eg;
      $(".eg", line(i)).title = eg;
      line(i).classList.toggle("lacks", !!(sheet && x.must && !n));
    });
    drops("file", async (f) => {
      [file, sheet, to] = [f, null, {}];
      problems($("#wrong"), []);
      $("#s").textContent = "";
      if (f) sheet = head(await read(f));
      if (file !== f) return;
      if (sheet) to = match(need.map((x) => x.name), sheet.names);
      $("#got").innerHTML = !f ? "" : sheet ? many(sheet.names.length, "column") : `<span class="red">No table was found in ${esc(f.name)}.</span>`;
      need.forEach((x, i) => {
        $(".pickcell", line(i)).innerHTML = sheet
          ? dropdown(`id="m${i}"`, `Column in your file for ${x.name}`, [["", x.must ? "Choose" : "Not in the file"], ...sheet.names.map((n, k) => [n, n, (sheet.first[0]?.[k] || "").slice(0, 60)])], to[x.name] || "")
          : `<span class="hint">Choose a file</span>`;
        if (sheet) $(".choose", line(i)).onchange = (e) => ((to[x.name] = e.target.value), show());
      });
      show();
    });
    $("#f").onsubmit = (e) => {
      e.preventDefault();
      const wrong = !file ? [["Choose a file", "file"]] : !sheet ? [[`${file.name} has no table in it. It needs a header row and one line for each case`, "file"]] : [];
      if (sheet) {
        need.forEach((x, i) => x.must && !to[x.name] && wrong.push([`Choose the column for ${x.name}`, `m${i}`]));
        need.forEach((x, i) => to[x.name] && need.some((y, k) => k < i && to[y.name] === to[x.name]) && wrong.push([`${to[x.name]} is chosen twice`, `m${i}`]));
      }
      problems($("#wrong"), wrong);
      if (wrong.length) return;
      act($("#f .turn button"), $("#s"), async (box) => {
        const body = same(to) ? file : new Blob([rename(sheet, to)], { type: "text/plain" });
        const made = await job(`/api/project/${pid}/check?name=${encodeURIComponent(file.name)}`, body, box, { kind: "check", pid, what: { text: file.name } });
        if (P.id === pid && $("#f")) location.hash = at("files", made);
      });
    };
  }
}
