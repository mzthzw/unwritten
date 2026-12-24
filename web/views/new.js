// A new project, made in five steps with the file in view beside them.
import { $, $$, act, api, esc, main, num, page as frame, problems, say } from "../lib.js";
import { pane, split } from "../panes.js";
import { dropdown, put } from "../pick.js";
import { marks } from "../icons.js";
import { enter } from "../motion.js";
import { chosen, drops, dropbox } from "../drop.js";
import { follow } from "../jobs.js";
import { MOST, USES, column, give, guessed, likelyYes, missing, order } from "../intake.js";
import { progress } from "./progress.js";

const STEPS = ["Decisions", "Columns", "Results", "Rule book", "Name"];
const EXAMPLE = { names: ["Case", "Decided", "Team", "Amount", "Note", "Decision"], uses: ["id", "date", "fact", "fact", "text", "outcome"], rows: [["1042", "2025-03-04", "North", "240", "Second request this month.", "Refused"], ["1043", "2025-03-04", "South", "85", "Approved by the site manager.", "Paid"], ["1044", "2025-03-05", "North", "1,310", "Quote attached.", "Paid"]] };
const short = (v, n) => (v.length > n ? `${v.slice(0, n - 2)}…` : v);
/** The file as it will be read, with what each column is used as above its name. */
const sheet = ({ names, rows, uses }) => `<table class="grid still sheet"><thead><tr class="use">${uses.map((u) => `<th scope="col" class="u-${u}">${USES[u]}</th>`).join("")}</tr><tr>${names.map((n, i) => `<th scope="col" class="u-${uses[i]}">${esc(n)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((v, i) => `<td class="u-${uses[i]}" ${v.length > 60 ? `title="${esc(short(v, 400))}"` : ""}>${esc(short(v, 60))}</td>`).join("")}</tr>`).join("")}</tbody></table>`;

export async function create(id, page) {
  if (id) return progress(id, page);
  const S = { step: 0, far: 0, t: null, file: "", uses: [], won: new Set(), policy: "", title: "", domain: "" };
  const said = [
    () => (S.t ? `${S.file}, ${num(S.t.rows)} lines` : "A file of past decisions"),
    () => (S.t ? `Result: ${column(S.t, S.uses, "outcome")?.name || "not set"}. ${num(S.uses.filter((u) => u === "fact").length)} facts` : "What each column is for"),
    () => ([...S.won].join(", ") || "Which count as a yes"),
    () => S.policy || "Optional",
    () => S.title || "What to call it",
  ];
  await page.show(() => {
    page.title = "New project";
    main.innerHTML = frame({
      title: "New project",
      facts: "Finds the rules that a file of past decisions follows, and tests them on the newest ones.",
      body: split("newproject", "cols", "a", 820,
        `<section class="pane making" aria-label="Steps"><div class="fill"><ol class="stepnav">${STEPS.map((s, i) => `<li><button type="button" data-step="${i}"><span class="no">${i + 1}</span><span class="nm">${s}</span><span class="was"></span></button></li>`).join("")}</ol>
          <form id="f" novalidate><div id="wrong"></div>
            <fieldset data-p="0"><legend>Decisions</legend>${dropbox("file", "File of past decisions", ".csv,.tsv,.json,.jsonl,.txt", "CSV with a header row and one decision per line: the result, the date, and what was known about the case. At least 300 lines.")}<p class="gap8"><button type="button" class="link" id="practice">Use the example file</button> <span class="hint">3,600 invented expense claims and a policy</span></p><p class="status gap8" id="filed" role="status"></p></fieldset>
            <fieldset data-p="1" hidden><legend>Columns</legend><p class="hint">Facts are what was known before the decision. Leave out anything filled in afterwards.</p><div class="gridbox" id="cols"></div></fieldset>
            <fieldset data-p="2" hidden><legend>Results that count as a yes</legend><p class="hint" id="wonof"></p><div class="ticks" id="won" tabindex="-1"></div></fieldset>
            <fieldset data-p="3" hidden><legend>Rule book</legend>${dropbox("policy", "Policy or law the decisions should follow", ".txt,.md,.pdf", "Optional. Text or PDF. Without one, rules are found and tested but not compared.")}<p class="status gap8" id="lawed" role="status"></p></fieldset>
            <fieldset data-p="4" hidden><legend>Name</legend><label class="f" for="title">Project name<input type="text" id="title" maxlength="80" autocomplete="off"></label><label class="f" for="domain">What the decisions are about<input type="text" id="domain" maxlength="80" autocomplete="off" aria-describedby="dh"><span class="hint" id="dh">For example, employee expense claims</span></label><p class="notice" id="about"></p></fieldset>
            <div class="turn"><button type="button" class="second" id="back">Back</button><button id="next">Next</button><p class="status" role="status" id="s"></p></div></form></div></section>`,
        pane("Layout", `<div id="sheet">${sheet(EXAMPLE)}</div>`, { id: "seen", cls: "nophone", meta: "Example, one decision per line" }),
        { min: 620, max: 1100, label: "Resize the steps" }),
    });
    wire();
    turn(0, false);
  });

  function wire() {
    drops("file", (f) => (f ? take(f, f.name) : chosen("file", S.file, S.size)));
    drops("policy", (f) => (f ? addPolicy(f, f.name) : chosen("policy", S.law, S.lawSize)));
    $$("[data-step]").forEach((b) => (b.onclick = () => go(+b.dataset.step)));
    $("#back").onclick = () => turn(S.step - 1);
    $("#title").oninput = $("#domain").oninput = (e) => ((S[e.target.id] = e.target.value), nav());
    $("#practice").onclick = async (e) => {
      const b = e.currentTarget;
      b.disabled = true;
      $("#file").value = "";
      try {
        const [claims, policy] = await Promise.all(["practice/claims.csv", "practice/policy.txt"].map((u) => fetch(u).then((r) => (r.ok ? r.blob() : Promise.reject(new Error("The example file is missing."))))));
        await take(claims, "claims.csv", { title: "Marlbeck Freight expenses", domain: "employee expense claims" }, policy);
      } catch (x) {
        problems($("#wrong"), [[x.message, "file"]]);
      }
      if (b.isConnected) b.disabled = false;
    };
    $("#f").onsubmit = (e) => {
      e.preventDefault();
      go(S.step + 1);
    };
  }
  /** Move to a step once the ones before it are complete. The last step's button makes the project. */
  function go(to) {
    for (let i = 0; i < Math.min(to, STEPS.length); i++) {
      const wrong = missing(i, S);
      if (!wrong.length) continue;
      if (i !== S.step) turn(i, false);
      return problems($("#wrong"), wrong);
    }
    if (to < STEPS.length) return turn(to);
    problems($("#wrong"), []);
    act($("#next"), $("#s"), async (s) => {
      s.textContent = "Starting";
      const r = await api(`/api/run/${S.t.id}`, order(S));
      follow(r.id, { kind: "project", what: { text: S.title.trim() } });
      location.hash = `#/new/${r.id}`;
    });
  }
  function turn(to, moves = true) {
    const was = S.step;
    S.step = to;
    S.far = Math.max(S.far, to);
    problems($("#wrong"), []);
    $("#s").textContent = "";
    $$("[data-p]").forEach((p) => (p.hidden = +p.dataset.p !== to));
    const now = $(`[data-p="${to}"]`);
    if (moves) enter(now, { y: to < was ? -6 : 6, ms: 200 });
    $("#back").hidden = !to;
    $("#next").textContent = to === STEPS.length - 1 ? "Create project" : "Next";
    if (to === 4) $("#about").textContent = !S.t.model ? "No language model was found. Only the columns will be used." : S.uses.includes("text") ? "The file stays on this computer. Descriptions, with sentences that state the result removed, and the rule book are sent to your language model account." : "The file stays on this computer. The rules found and the rule book are sent to your language model account.";
    nav();
    if (!moves) return;
    say(`Step ${to + 1} of ${STEPS.length}, ${STEPS[to]}`);
    $("input:not([type=file]), .choose", now)?.focus({ preventScroll: true });
  }
  function nav() {
    $$("[data-step]").forEach((b, i) => {
      const done = i !== S.step && i < Math.max(S.far, S.step) && !missing(i, S).length;
      i === S.step ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current");
      $(".no", b).innerHTML = done ? `${marks.ok}<span class="vh">${i + 1}, done</span>` : i + 1;
      $(".was", b).textContent = said[i]();
    });
  }

  async function take(file, name, preset = {}, policy) {
    problems($("#wrong"), []);
    $("#filed").className = "status gap8";
    $("#filed").textContent = "Reading the file";
    chosen("file", name, file.size);
    let t;
    try {
      t = await api(`/api/file?name=${encodeURIComponent(name)}`, file);
    } catch (e) {
      if (!$("#filed")) return;
      $("#filed").textContent = "";
      return problems($("#wrong"), [[e.message, "file"]]);
    }
    if (!$("#filed")) return;
    Object.assign(S, { t, file: name, size: file.size, law: "", uses: guessed(t), policy: "", far: 0, title: preset.title || S.title, domain: preset.domain || S.domain });
    S.won = likelyYes(column(t, S.uses, "outcome"));
    $("#title").value = S.title;
    $("#domain").value = S.domain;
    $("#lawed").textContent = $("#policy").value = "";
    chosen("policy");
    $("#filed").innerHTML = `${num(t.rows)} lines, ${num(t.columns.length)} columns`;
    $("#seen h2").textContent = name;
    $("#seen .meta").textContent = `First ${num(t.first.length)} of ${num(t.rows)} lines`;
    columns();
    results();
    show();
    enter($("#sheet"));
    if (policy) await addPolicy(policy, "policy.txt");
    if ($("#filed") && S.step === 0) turn(1);
  }
  async function addPolicy(body, name) {
    const line = $("#lawed");
    line.className = "status gap8";
    line.textContent = "Reading the rule book";
    Object.assign(S, { law: name, lawSize: body.size });
    chosen("policy", name, body.size);
    try {
      const r = await api(`/api/policy/${S.t.id}?name=${encodeURIComponent(name)}`, body), read = r.characters > 40;
      S.policy = read ? name : "";
      line.className = `status gap8 ${read ? "" : "red"}`;
      line.textContent = read ? `${num(r.characters)} characters` : "No words could be read from that file. If it is a scan, save it as text first.";
      nav();
    } catch (e) {
      line.textContent = "";
      problems($("#wrong"), [[e.message, "policy"]]);
    }
  }
  function columns() {
    // A use only one column can have says which column has it now, since choosing it takes it from there.
    const uses = () => Object.entries(USES).map(([k, v]) => [k, v, ["fact", "skip"].includes(k) ? "" : column(S.t, S.uses, k)?.name || ""]);
    $("#cols").innerHTML = `<table class="grid still need colpick"><thead><tr><th scope="col">Column</th><th scope="col">Use as</th><th scope="col">Values</th><th scope="col" class="r less4">Different</th><th scope="col" class="r less4">Filled</th></tr></thead><tbody>${S.t.columns.map((c, i) => `<tr><th scope="row"><label for="use${i}">${esc(c.name)}</label></th><td class="pickcell">${dropdown(`id="use${i}" data-col="${i}"`, "", uses, [S.uses[i], USES[S.uses[i]]])}</td><td class="eg" title="${esc(c.top.slice(0, 6).map(([v]) => short(v, 80)).join(", "))}">${esc(c.top.slice(0, 3).map(([v]) => short(v, 46)).join(", "))}</td><td class="r less4">${num(c.distinct)}</td><td class="r less4">${Math.round(c.filled * 100)}%</td></tr>`).join("")}</tbody></table>`;
    $$("[data-col]").forEach((s) => (s.onchange = () => {
      const was = column(S.t, S.uses, "outcome");
      S.uses = give(S.uses, +s.dataset.col, s.value);
      $$("[data-col]").forEach((x, i) => put(x, S.uses[i]));
      if (column(S.t, S.uses, "outcome") !== was) (S.won = likelyYes(column(S.t, S.uses, "outcome"))), results();
      show();
      nav();
    }));
  }
  function results() {
    const o = column(S.t, S.uses, "outcome"), many = o?.distinct > MOST;
    $("#wonof").textContent = !o ? "Set one column to Result in the step before." : many ? `${o.name} has ${num(o.distinct)} different values. Choose a result column with ${MOST} or fewer.` : `From the column ${o.name}. Everything left unticked counts as a no.`;
    $("#won").innerHTML = !o || many ? "" : o.top.map(([v, n]) => `<label class="tick"><input type="checkbox" value="${esc(v)}" ${S.won.has(v) ? "checked" : ""}><span>${esc(v)}</span><span class="hint">${num(n)}</span></label>`).join("");
    $$("#won input").forEach((x) => (x.onchange = () => (x.checked ? S.won.add(x.value) : S.won.delete(x.value), nav())));
  }
  const show = () => ($("#sheet").innerHTML = sheet({ names: S.t.columns.map((c) => c.name), rows: S.t.first, uses: S.uses }));
}
