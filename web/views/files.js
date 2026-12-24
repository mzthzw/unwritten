import { $, $$, act, api, day, download, esc, fileName, job, main, many, num, panel, twice } from "../lib.js";
import { P, at, cap1, side, state } from "../store.js";
import { grid } from "../grid.js";
import { pane, split } from "../panes.js";

export async function files(_, id) {
  if (id) return result(id);
  const [all, s] = await Promise.all([api(`/api/project/${P.id}/checks`), api(`/api/project/${P.id}/settings`)]);
  const m = s.map || {}, B = P.book;
  const seen = (f) => (B.choices[f] || []).filter(Boolean);
  const list = (v) => (v.length > 6 ? `${v.slice(0, 6).join(", ")} and ${num(v.length - 6)} more` : v.join(", "));
  const need = [
    [m.id, "Reference", ""], [m.date, "Date", ""],
    ...(m.fields || []).map((f) => [f, "Fact", s.edges?.[f] ? "Number" : list(seen(m.columns?.[f] || f))]),
    [m.text, "Description", "Written case"], [m.outcome, "Result, can be empty", `${(m.won || []).join(", ")} counts as ${B.won}`],
  ].filter(([c]) => c);
  main.innerHTML = split("files", "cols", 52, pane("Check a file", `
    ${panel("New check", `<form id="f"><label class="f" for="file">CSV with the columns listed</label><div class="turn"><input type="file" id="file" accept=".csv,.tsv,.json,.jsonl,.txt"><button>Check</button><p class="status" role="status"></p></div></form>`)}
    ${panel(`Checked (${all.length})`, `<div id="g"></div>`, { flush: true })}`, { h: 1 }), pane("Columns the file needs", `<table class="need"><thead><tr><th>Column</th><th>Used as</th><th>Values in this project</th></tr></thead><tbody>${need.map(([c, use, v]) => `<tr><td><b>${esc(c)}</b></td><td>${use}</td><td>${esc(v)}</td></tr>`).join("")}</tbody></table>`));
  grid($("#g"), {
    rows: all,
    label: "Checked files",
    empty: "No files checked yet.",
    cols: [
      { name: "File", get: (c) => c.name, show: (c) => `<a href="${at("files", c.id)}">${esc(c.name || "Untitled")}</a>` },
      { name: "Lines", num: true, get: (c) => c.lines, show: (c) => num(c.lines) },
      { name: "Broke a rule", num: true, get: (c) => c.broke, show: (c) => num(c.broke) },
      { name: "Checked", cls: "keep", get: (c) => c.created, show: (c) => day(c.created) },
    ],
  });
  $("#f").onsubmit = (e) => {
    e.preventDefault();
    act($("#f button"), $("#f .status"), async (s) => {
      const x = $("#file").files[0];
      if (!x) {
        $("#file").focus();
        throw new Error("Choose a file.");
      }
      const pid = P.id;
      const cid = await job(`/api/project/${pid}/check?name=${encodeURIComponent(x.name)}`, x, s);
      if (P.id === pid) location.hash = at("files", cid);
    });
  };
}

async function result(id) {
  const B = P.book;
  const c = await api(`/api/project/${P.id}/checks/${id}`);
  const usual = (x) => x.p >= 0.5;
  const sure = (x) => Math.max(x.p, 1 - x.p);
  const VIEWS = {
    odd: ["Unusual result", (x, t) => x.won !== null && x.won !== usual(x) && sure(x) >= t],
    broke: ["Broke a rule", (x) => x.broke.length > 0],
    undecided: ["No result yet", (x) => x.won === null],
    all: ["All", () => true],
  };
  let view = "odd", least = 0.7;
  const unseen = Object.entries(c.unseen).map(([n, v]) => `${n}: ${v.join(", ")}`);
  main.innerHTML = pane(esc(c.name || "File check"), `
    ${c.note ? `<p class="notice">${esc(c.note)}</p>` : ""}${unseen.length ? `<p class="notice">Values this project has not seen before, ignored: ${esc(unseen.join("; "))}.</p>` : ""}
    ${panel(`<div class="seg" role="group" aria-label="Show"></div>`, `<div id="g"></div>`, { flush: true, tools: `<label>Usual in at least <select id="t" style="width:auto">${[0.6, 0.7, 0.8, 0.9].map((t) => `<option value="${t}" ${t === least ? "selected" : ""}>${t * 100} in 100</option>`).join("")}</select></label>` })}`, { h: 1, meta: `${many(c.lines.length, "line")}, checked ${day(c.created)}`, tools: `<p class="status" role="status" id="s"></p><a class="button small" href="${at("files")}">All checks</a><button class="small" id="csv">Export</button><button class="small" id="del">Delete</button>` });
  const rows = () => c.lines.filter((x) => VIEWS[view][1](x, least));
  const table = grid($("#g"), {
    rows: rows(),
    label: "Lines",
    sort: [4, false],
    cols: [
      { name: "Reference", cls: "keep", get: (x) => x.id, show: (x) => `<b>${esc(x.id)}</b>` },
      { name: "Date", cls: "keep", opt: true, get: (x) => x.when },
      { name: "Facts", opt: true, get: (x) => x.facts.slice(0, 6).join(", ") },
      { name: "Result", get: (x) => (x.won === null ? "" : side(x.won)), show: (x) => (x.won === null ? `<span class="hint">None</span>` : state(x.won !== usual(x) ? "bad" : x.won ? "full" : "none", esc(cap1(side(x.won))))) },
      { name: "Usual result", get: sure, num: true, cls: "keep", show: (x) => `${esc(cap1(side(usual(x))))}, ${Math.round(sure(x) * 100)} in 100` },
      { name: "Rules", get: (x) => x.broke.length, show: (x) => x.rules.map((i) => state(x.broke.includes(i) ? "bad" : "full", `<a href="${at("rule", i + 1)}">${esc(B.rules[i].text)}</a>`)).join("<br>") || `<span class="hint">None</span>` },
    ],
  });
  const tabs = () => {
    $(".seg").innerHTML = Object.entries(VIEWS).map(([k, [label, test]]) => `<button data-v="${k}" aria-pressed="${k === view}">${label} (${num(c.lines.filter((x) => test(x, least)).length)})</button>`).join("");
    $$("[data-v]").forEach((b) => (b.onclick = () => ((view = b.dataset.v), tabs(), table.set(rows()), $(`[data-v="${view}"]`).focus())));
  };
  tabs();
  $("#t").onchange = (e) => ((least = +e.target.value), tabs(), table.set(rows()));
  $("#csv").onclick = () =>
    download(fileName(c.name || "check", view), [["Reference", "Date", "Facts", "Result", "Usual result", "In 100", "Rules broken", "Rules that apply"], ...rows().map((x) => [x.id, x.when, x.facts.join(", "), x.won === null ? "" : side(x.won), side(usual(x)), Math.round(sure(x) * 100), x.broke.map((i) => B.rules[i].text).join(" "), x.rules.map((i) => B.rules[i].text).join(" ")])]);
  twice($("#del"), () => act($("#del"), $("#s"), async () => (await api(`/api/project/${P.id}/checks/${id}/delete`, {}), (location.hash = at("files")))));
}
