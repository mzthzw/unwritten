import { $, $$, api, esc, main, num, panel, say } from "../lib.js";
import { P, projects } from "../store.js";
import { pane, split } from "../panes.js";

const STAGE = { split: "Holding back the newest decisions", twins: "Finding similar cases with different results", question: "Choosing what to look for in each case", read: "Reading cases, results hidden", induce: "Finding rules", word: "Wording the rules", compare: "Comparing them with the rule book", exam: "Testing on the held-back decisions" };
const YES = /^(y|yes|true|1|approv|accept|grant|paid|pass|won|overturn|allow)/i;

const EXAMPLE = [["Case", "Decided", "Team", "Amount", "Note", "Decision"], ["1042", "2025-03-04", "North", "240", "Second request this month.", "Refused"], ["1043", "2025-03-04", "South", "85", "Approved by the site manager.", "Paid"], ["1044", "2025-03-05", "North", "1,310", "Quote attached.", "Paid"]];
const EXAMPLE_USE = ["id", "date", "fact", "fact", "text", "outcome"];
/** The file as it will be read, with what each column is used as above its name. */
const sheet = (names, rows, use) => `<div class="scroll sheet"><table><thead><tr>${use.map((u) => `<th class="${u}">${USES[u]}</th>`).join("")}</tr><tr>${names.map((n) => `<th>${esc(n)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((v, i) => `<td class="${use[i]}">${esc(v.length > 90 ? `${v.slice(0, 88)}…` : v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;

export function create(id, page) {
  if (id) return progress(id, page);
  main.innerHTML = split("new", "cols", 56, pane("New project", `<div class="make"><div id="err"></div>
    ${panel("1. Decisions", `<p>A CSV file with one past decision per line: the result, the date, and what was known about the case. At least 300 lines.</p>
      <div class="turn"><label class="vh" for="file">Decisions file</label><input type="file" id="file" accept=".csv,.tsv,.json,.jsonl,.txt"><button class="second" id="practice">Use the example file</button><span class="hint">3,600 invented expense claims and a policy</span></div><p id="filed" role="status"></p>`)}<div id="rest"></div></div>`, { h: 1 }), pane("Layout", sheet(EXAMPLE[0], EXAMPLE.slice(1), EXAMPLE_USE), { id: "sheet", meta: "One decision per line" }));
  $("#file").onchange = (e) => e.target.files[0] && take(e.target.files[0], e.target.files[0].name);
  $("#practice").onclick = async () => {
    $("#file").value = "";
    const [claims, policy] = await Promise.all(["practice/claims.csv", "practice/policy.txt"].map((u) => fetch(u).then((r) => r.blob())));
    take(claims, "claims.csv", { title: "Marlbeck Freight expenses", domain: "employee expense claims" }, policy);
  };
}
function problem(message, id) {
  $("#err").innerHTML = message ? `<div class="problems" tabindex="-1" role="alert">${id ? `<a href="#${id}">${esc(message)}</a>` : esc(message)}</div>` : "";
  if (!message) return;
  $(".problems").focus();
  const a = $(".problems a");
  if (a)
    a.onclick = (e) => {
      e.preventDefault();
      $(`#${id}`)?.focus();
    };
}
async function take(file, name, preset = {}, policy) {
  problem();
  $("#rest").innerHTML = "";
  $("#filed").textContent = "Reading the file";
  try {
    const t = await api(`/api/file?name=${encodeURIComponent(name)}`, file);
    $("#filed").innerHTML = `<b>${esc(name)}</b>, ${num(t.rows)} lines, ${t.columns.length} columns`;
    form(t, preset);
    $("#sheet h2").textContent = name;
    $("#sheet .meta").textContent = `First ${num(t.first.length)} of ${num(t.rows)} lines`;
    if (policy) await addPolicy(t.id, policy, "policy.txt");
  } catch (e) {
    $("#filed").textContent = "";
    problem(e.message, "file");
  }
}
async function addPolicy(id, body, name) {
  try {
    const r = await api(`/api/policy/${id}?name=${encodeURIComponent(name)}`, body);
    $("#lawed").textContent = r.characters > 40 ? `${name}, ${num(r.characters)} characters` : "No words could be read from that file. If it is a scan, save it as text first.";
  } catch (e) {
    problem(e.message, "policy");
  }
}

const USES = { fact: "Fact", outcome: "Result", date: "Date", text: "Description", id: "Reference", skip: "Leave out" };
function form(t, preset) {
  const g = t.guess;
  const guess = (c) => ["outcome", "date", "text", "id"].find((k) => g[k] === c.name) || (g.fields.includes(c.name) ? "fact" : "skip");
  const val = (k) => $(`#${k}`).value.trim();
  const uses = () => $$("[data-col]").map((s) => [t.columns[s.dataset.col], s.value]);
  const col = (use) => uses().find(([, u]) => u === use)?.[0];
  const short = (v) => (v.length > 46 ? `${v.slice(0, 44)}…` : v);
  const row = (c, i) => `<tr><td><label for="col${i}"><b>${esc(c.name)}</b></label></td><td>${esc(c.top.slice(0, 3).map(([v]) => short(v)).join(", "))}</td><td class="r opt">${num(c.distinct)}</td><td class="r opt">${Math.round(c.filled * 100)}%</td><td><select id="col${i}" data-col="${i}">${Object.entries(USES).map(([k, v]) => `<option value="${k}" ${guess(c) === k ? "selected" : ""}>${v}</option>`).join("")}</select></td></tr>`;
  $("#rest").innerHTML = `<form novalidate><div>${panel("2. Columns", `<div class="scroll"><table class="map"><thead><tr><th>Column</th><th>Values</th><th class="r opt">Different</th><th class="r opt">Filled</th><th>Use as</th></tr></thead><tbody>${t.columns.map(row).join("")}</tbody></table></div><p class="empty">Facts are what was known before the decision. Leave out anything filled in afterwards.</p>`, { flush: true })}</div><div>
    ${panel("3. Results that count as a yes", `<fieldset id="wonset" tabindex="-1"><legend class="vh">Results that count as a yes</legend><div class="ticks" id="won"></div></fieldset>`)}
    ${panel("4. Rule book", `<p>The policy or law the decisions should follow. Text or PDF. Optional.</p><div class="turn"><label class="vh" for="policy">Rule book file</label><input type="file" id="policy" accept=".txt,.md,.pdf"><p id="lawed" role="status"></p></div>`)}
    ${panel("5. Project", `<div class="pair-of"><label class="f">Name<input type="text" id="title" maxlength="80" value="${esc(preset.title || "")}"></label><label class="f">What the decisions are about<input type="text" id="domain" maxlength="80" value="${esc(preset.domain || "")}"></label></div><p id="about" class="hint" style="margin-top:12px"></p><div class="turn"><button>Create project</button></div>`)}</div></form>`;
  const refresh = () => {
    $("#sheet .fill").innerHTML = sheet(t.columns.map((c) => c.name), t.first, uses().map(([, u]) => u));
    const o = col("outcome");
    $("#won").innerHTML = !o ? `<p class="hint">Choose the result column first.</p>` : o.distinct > 12 ? `<p class="hint">${esc(o.name)} has ${num(o.distinct)} different values. Choose a result column with 12 or fewer.</p>` : o.top.map(([v, n]) => `<label><input type="checkbox" value="${esc(v)}" ${YES.test(v) ? "checked" : ""}><span>${esc(v)} <span class="hint">${num(n)}</span></span></label>`).join("");
    $("#about").textContent = !t.model
      ? "No language model was found. Only the columns will be used."
      : col("text")
        ? "The file stays on this computer. Descriptions, with sentences that state the result removed, and the rule book are sent to your language model account."
        : "The file stays on this computer. The rules found and the rule book are sent to your language model account.";
  };
  $$("[data-col]").forEach(
    (s) =>
      (s.onchange = () => {
        // Only one column can be the result, the date, the description or the reference.
        if (!["fact", "skip"].includes(s.value)) $$("[data-col]").forEach((x) => x !== s && x.value === s.value && (x.value = "skip"));
        refresh();
      }),
  );
  refresh();
  $("#policy").onchange = (e) => e.target.files[0] && addPolicy(t.id, e.target.files[0], e.target.files[0].name);
  $("#rest form").onsubmit = async (e) => {
    e.preventDefault();
    const won = $$("#won input:checked").map((i) => i.value);
    const fields = uses().filter(([, u]) => u === "fact").map(([c]) => c.name);
    const name = (use) => col(use)?.name || "";
    if (!name("outcome")) return problem("Set one column to Result.", "col0");
    if (!name("date")) return problem("Set one column to Date. It decides which decisions are held back for testing.", "col0");
    if (!won.length) return problem("Tick at least one result that counts as a yes.", "wonset");
    if (!fields.length && !name("text")) return problem("Set at least one column to Fact or Description.", "col0");
    if (!val("title")) return problem("Enter a project name.", "title");
    const other = col("outcome").top.map((x) => x[0]).find((v) => !won.includes(v)) || "no";
    const b = $("#rest form button");
    b.disabled = true;
    try {
      const r = await api(`/api/run/${t.id}`, { outcome: name("outcome"), date: name("date"), text: name("text"), id: name("id"), won, fields, title: val("title"), domain: val("domain") || "cases", won_word: won[0].toLowerCase(), lost_word: other.toLowerCase() });
      location.hash = `#/new/${r.id}`;
    } catch (x) {
      b.disabled = false;
      problem(x.message);
    }
  };
}

function progress(id, page) {
  main.innerHTML = pane("Creating project", `<ol class="going">${Object.entries(STAGE).map(([k, v]) => `<li data-s="${k}">${v}</li>`).join("")}</ol><p class="empty" id="note">The run continues if you leave this page, as long as the program is running.</p>`, { h: 1 });
  let live = true;
  let was = "";
  page.clean = () => (live = false);
  const order = Object.keys(STAGE);
  const tick = async () => {
    if (!live) return;
    let j;
    try {
      j = await api(`/api/job/${id}`);
    } catch (e) {
      $("#note").textContent = e.message;
      return setTimeout(tick, 4000);
    }
    if (!live) return;
    if (j.stage === "failed") {
      main.innerHTML = pane("The run did not finish", `<div class="in"><p>${esc(j.error)}</p><div class="turn"><a class="button" href="#/new">New project</a></div></div>`, { h: 1 });
      return;
    }
    if (j.stage === "done") {
      P.id = null;
      await projects();
      location.hash = `#/p/${id}`;
      return;
    }
    const now = order.indexOf(j.stage);
    $$(".going li").forEach((l, i) => {
      l.className = i < now ? "past" : i === now ? "now" : "";
      l.dataset.at = i === now && j.at ? `${Math.round(j.at * 100)}%` : "";
    });
    if (j.stage !== was) say(STAGE[(was = j.stage)] || "");
    setTimeout(tick, 900);
  };
  tick();
}
