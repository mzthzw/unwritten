// The first page of a project: every decision as one line, from its kind through the strongest rule that applies to its result.
import { $, $$, esc, main, num, page as frame, pc, phone, say } from "../lib.js";
import { P, at, cap1, columns, groupings, named, side } from "../store.js";
import { pane, split } from "../panes.js";
import { dropdown } from "../pick.js";
import { icon } from "../icons.js";
import { Board } from "../board.js";
import { bands, figures, layout, orders, room } from "../flow.js";
import { MAP, once, rest, roll, word } from "../motion.js";
import { perPeriod, resultKey, spanWords, timeline } from "../timeline.js";
import { touch } from "../stats.js";
import { reading } from "../reader.js";
import { sidePanel } from "./mapside.js";
import { tableView } from "./maptable.js";

const HEAD = 40;
let board = null; // the drawing surface is kept between visits
let M = null;

/** Where the columns stand for a given width. */
function widths(W) {
  // On a narrow screen the rules stand as numbers alone, and the line above the drawing says which one is chosen.
  const small = W < 700;
  const L = small ? 122 : Math.max(196, Math.min(320, W * 0.272));
  const B = small ? 44 : Math.max(236, Math.min(480, W * 0.31));
  const R = small ? 66 : 106;
  const a = (W - L - B - R) * 0.56, b = W - L - B - R - a;
  return { small, x: [L, L + a, L + a + B, L + a + B + b], W };
}
export const ruleName = (n) => (n < 0 ? "No rule applies" : `${n + 1}. ${P.book.rules[n].text}`);
export const bandName = (c, b) => (c === 0 ? named(b.label) : c === 1 ? ruleName(b.rule) : cap1(side(b.won)));

/** What the map needs about a project, worked out the first time it is opened. */
function facts() {
  if (P.map?.of === P.book) return P.map;
  const B = P.book;
  return (P.map = { of: B, won: Uint8Array.from(B.cases, (c) => c[2]), broke: Uint8Array.from(B.cases, (_, i) => (P.lead[i] >= 0 && P.cover[i].broke.includes(P.lead[i]) ? 1 : 0)), plans: {} });
}
const planFor = (F, name) => (F.plans[name] ??= orders(bands(P.book, P.lead, name), P.line.order));

export async function map(_, part, page, query) {
  const B = P.book, q = new URLSearchParams(query), names = columns(), N = B.cases.length;
  if (!names.length) return page.show(() => (main.innerHTML = frame({ title: "Decision map", body: `<p class="blank">This project has no columns to draw the map from.</p>` })));
  const F = facts();
  const name = names.includes(q.get("by")) ? q.get("by") : names[0];
  const plan = planFor(F, name);
  const list = P.periods.list, first = list[0]?.label, last = list.at(-1)?.label, none = P.lead.filter((r) => r < 0).length;
  await page.show(() => {
    M = { ...F, book: B, name, plan, pin: [null, null, null], hover: null, years: new Map(), red: q.has("broke"), view: q.get("view") === "table" ? "table" : "drawing", on: new Uint8Array(N).fill(1), lit: new Uint8Array(N).fill(1), span: null };
    main.innerHTML = frame({
      title: "Decision map",
      facts: `${num(N)} ${esc(B.units)}, ${first} to ${last}. ${pc(P.wins / N)} ${esc(side(1))}. ${B.rules.length ? `At least one of ${num(B.rules.length)} rules applies to ${num(N - none)} of them.` : "No rules were found."}`,
      tools: `<div class="seg" role="group" aria-label="Show as"><button data-view="drawing">Drawing</button><button data-view="table">Table</button></div>`,
      body: split(
        "map", "cols", "b", 340,
        `<section class="pane mappane" aria-label="Map"><div class="mapbar"><p>Each line is one ${esc(B.unit)}, drawn through the ${P.by === "weight" ? "strongest rule that applies to it" : "rule that applies to it and was followed most often"}.</p><div class="key">${resultKey()}<label class="tick"><input type="checkbox" id="red" ${M.red ? "checked" : ""}><span class="k bad">Broke the rule</span></label></div></div>
          <div class="byline" id="byline"></div><div class="picked" id="picked"><p></p></div><div class="views"><div class="fill" id="draw"><div class="flow" style="visibility:hidden"></div></div><div class="fill" id="table" tabindex="-1"></div></div>
          <div class="timebox"><button class="iconly second" id="play" aria-label="Play through the years" title="Play through the years">${icon.play}</button><div id="time"></div><div class="timeword"><span id="when" aria-live="polite"></span><button class="small second" id="every" hidden>All years</button></div></div></section>`,
        pane("", `<div id="side"></div>`, { id: "sidepane", cls: "sidepane", label: "Selection" }),
        { min: 280, max: 560, label: "Resize the selection panel" },
      ),
    });
    board ??= new Board();
    board.open(B, M.won, M.broke);
    M.time = timeline($("#time"), { change: () => (stop(), M.time.busy() ? brushed() : chosen()) });
    // An address can carry a selection.
    const cols = plan.cols;
    const want = [cols[0].findIndex((b) => b.label === q.get("a")), q.has("rule") ? cols[1].findIndex((b) => b.rule === +q.get("rule") - 1) : -1, q.has("result") ? 1 - +q.get("result") : -1];
    M.pin = want.map((k, c) => (cols[c][k] ? k : null));
    const span = (q.get("span") || "").match(/^(\d+)-(\d+)$/);
    if (span && +span[1] < +span[2] && +span[2] <= N) {
      const t = touch(list, [+span[1], +span[2]]);
      M.time.put([t.a, t.b], false);
    }
    heads();
    wire(page);
    // The drawing, the panel and the tables follow, one piece in each frame.
    page.later(() => (measure(), settle(0), look(0), address()));
    page.later(() => (panel(), write(), counts()));
    tabulate(page.later);
  });
}
function panel() {
  M.side = sidePanel($("#side"), { name: () => M.name, clear: () => ((M.pin = [null, null, null]), chosen(), say("Selection cleared")) });
}

/** The parts of the drawing that are words: headings and one button per band. */
function heads() {
  const { cols } = M.plan, units = esc(cap1(M.book.units));
  const head = (c, label) => `<div class="fhead h${c}">${label}</div>`;
  const figs = `<span class="hint">${units}</span><span class="k one" title="Share: ${esc(side(1))}">%</span>`;
  const edge = `<i class="edge"><i></i></i>`;
  M.slim = phone();
  const by = `<label><span class="${M.slim ? "" : "vh"}">Group by</span>${dropdown('id="by"', "Group by", groupings(), M.name)}</label>`;
  $("#byline").innerHTML = M.slim ? by : "";
  $(".flow").innerHTML = `${head(0, `${M.slim ? "<b></b>" : by}${figs}`)}
    ${head(1, `<b>${P.by === "weight" ? "Strongest rule" : "Rule"}</b>${figs}`)}${head(2, `<b>Result</b>`)}
    <div class="fbody">${cols.map((col, c) => `<div class="fcol c${c}" role="group" aria-label="${["Kind", "Strongest rule", "Result"][c]}">${col.map((b, k) => `<button class="band" data-c="${c}" data-k="${k}"><i class="hit"></i>${c ? edge : ""}<span class="lab">${c === 1 ? `<span class="no">${b.rule < 0 ? "" : b.rule + 1}</span>` : ""}<span class="nm"><span>${esc(c === 1 ? (b.rule < 0 ? "No rule applies" : P.book.rules[b.rule].text) : bandName(c, b))}</span></span><span class="ct"></span><span class="sh"></span></span>${c < 2 ? edge : ""}</button>`).join("")}</div>`).join("")}</div>`;
  $(".fbody").prepend(board.canvas);
  M.refs = cols.map((col, c) => $$(`.fcol.c${c} .band`).map((el, k) => ({ key: c === 0 ? `${M.name}:${col[k].label}` : c === 1 ? col[k].rule : col[k].won, el, hit: $(".hit", el), edges: $$(".edge", el), cuts: $$(".edge > i", el), ct: $(".ct", el), sh: $(".sh", el), lab: $(".lab", el) })));
  board.labels(M.refs);
  board.bands(M.plan);
  M.placed = "";
  M.years.clear();
  $("#by").onchange = (e) => {
    M.pin[0] = M.hover = null;
    M.name = e.target.value;
    // Rules may stand in another order beside the new groups, so a pinned one is found again by its number.
    const rule = M.pin[1] === null ? null : M.plan.cols[1][M.pin[1]].rule;
    M.plan = planFor(M, M.name);
    if (rule !== null) M.pin[1] = M.plan.cols[1].findIndex((b) => b.rule === rule);
    heads();
    chosen(MAP);
    M.tables = null;
    M.behind();
    $("#by").focus();
  };
}

/** The space the drawing has. Read here and nowhere else, so moving never waits for a layout. */
function measure() {
  const box = $("#draw");
  if (!box.clientWidth) return false;
  const gap = 6, least = phone() ? 34 : 18;
  const H = Math.max(room(M.plan, gap, least), (phone() ? 560 : box.clientHeight) - HEAD - 14);
  const w = widths(box.clientWidth);
  if (M.box?.H !== H || M.box.W !== w.W) M.years.clear();
  M.box = { gap, least, H, W: w.W, wide: H * 0.16 };
  const flow = $(".flow");
  flow.classList.toggle("slim", w.small);
  flow.style.cssText = `--x0:${w.x[0]}px;--x1:${w.x[1]}px;--x2:${w.x[2]}px;--x3:${w.x[3]}px;--h:${H}px`;
  board.size(w.W, H, w.x);
  return true;
}
const pick = () => M.pin.map((p, c) => (M.hover?.[0] === c ? M.hover[1] : p));

/** Mark the decisions in a run of places. */
function within(span, on) {
  const { place } = P.line;
  for (let i = 0; i < on.length; i++) on[i] = !span || (place[i] >= span[0] && place[i] < span[1]) ? 1 : 0;
  return on;
}
/** The period changed: work out which decisions are in it. */
function period() {
  const span = (M.span = M.time.span()), { on } = M;
  within(span, on);
  word($("#when"), span ? spanWords(span) : "");
  $("#every").hidden = !span;
}
/** While a period is being dragged, everything follows once a frame. */
const brushed = once(() => {
  if (!M || !$("#draw")) return;
  period();
  settle(220);
  look(220);
  write();
});
/** The period, a pinned band or the grouping changed. The figures follow the drawing a frame later. */
const wrote = once(() => $("#draw") && M.side && (write(), counts()));
function chosen(ms = 420) {
  period();
  settle(ms);
  look(ms);
  wrote();
  address();
}
/** What the chosen bands leave in each period, for the bars of the timeline. */
function counts() {
  const every = new Uint8Array(M.on.length), all = new Uint8Array(M.on.length).fill(1);
  figures(M.plan, M.won, all, M.pin, every);
  M.time.set(perPeriod(every, M.won));
}
/** Work out where everything stands and move it there, when that has changed. */
function settle(ms) {
  if (!M.box || M.view !== "drawing") return;
  const key = [M.box.H, M.box.W, M.span].join();
  if (key === M.placed) return;
  M.placed = key;
  M.at = M.years.get(key) || layout(M.plan, M.won, M.on, M.box.H, M.box);
  M.ahead();
  M.refs.forEach((col, c) => col.forEach((x, k) => {
    const { h, size } = M.at.slots[c][k];
    const rows = Math.max(1, Math.min(3, Math.floor((h - 2) / 16))), thin = size < 20;
    if (x.rows !== rows) x.lab.style.setProperty("--rows", (x.rows = rows));
    // A band thinner than a line of text stops at its words instead of running through them.
    if (x.thin !== thin) x.el.classList.toggle("thin", (x.thin = thin));
  }));
  board.aim(M.at, M.on, { ms });
}
/** Where everything stands in each single year is worked out ahead, one year a frame, so playing through them starts at once. */
function ahead() {
  const mine = M, { plan, box } = M, { list } = P.periods, todo = years().map((y) => [list[y.a].from, list[y.b - 1].to]);
  const next = () => {
    const span = todo.shift();
    if (!span || mine !== M || plan !== M.plan || box !== M.box || !$("#draw")) return;
    const key = [box.H, box.W, span].join();
    if (!M.years.has(key)) M.years.set(key, layout(plan, M.won, within(span, new Uint8Array(M.on.length)), box.H, box, { Y: new Float32Array(M.on.length * 3), J: new Float32Array(M.on.length * 2) }));
    requestAnimationFrame(next);
  };
  if (!M.time.busy()) next();
}
/** Bring the chosen bands forward. Nothing is laid out here, so it can follow the pointer. */
function look(ms = 180) {
  const sel = (M.sel = pick()), { cols } = M.plan;
  M.f = figures(M.plan, M.won, M.on, sel, M.lit);
  cols.forEach((col, c) => M.refs[c].forEach((x, k) => {
    const dim = !M.f.n[c][k] || (sel[c] !== null && sel[c] !== k), on = M.pin[c] === k;
    if (x.dim !== dim) x.el.classList.toggle("dim", (x.dim = dim));
    if (x.on !== on) x.el.setAttribute("aria-pressed", (x.on = on));
  }));
  if (M.view === "drawing") board.light(sel, M.lit, { red: M.red, ms });
}
/** Write the figures of what is chosen: beside the bands, in the panel and in the tables. */
function write() {
  const { cols } = M.plan, { sel, f } = M, two = Math.max(1, f.n[2][0] + f.n[2][1]);
  cols.forEach((col, c) => M.refs[c].forEach((x, k) => {
    const n = f.n[c][k], share = c === 2 ? n / two : n ? f.won[c][k] / n : null;
    roll(x.ct, n, count);
    roll(x.sh, share, pc);
    x.say = `${bandName(c, col[k])}: ${num(n)}${n ? `, ${pc(share)}${c === 2 ? "" : ` ${side(1)}`}` : ""}`;
  }));
  label();
  picked(sel, f.total);
  M.side({ sel: sel.map((s, c) => (s === null ? null : cols[c][s])), span: M.span, pinned: M.pin.some((p) => p !== null), every: f.total === M.lit.length, mask: M.lit, broke: M.broke });
  M.view === "table" ? M.tables?.update(M.lit, M.broke) : M.behind();
}
/** The tables stand ready behind the drawing, so changing to them builds nothing. */
function tabulate(later) {
  const mine = M, t = tableView($("#table"), M.plan, M.name);
  const steps = [...t.parts, () => (M.tables = t).update(M.lit, M.broke)];
  steps.forEach((work) => later(() => mine === M && $("#table") && work()));
}
/** On a phone, what was tapped is named above the drawing. */
function picked(sel, n) {
  const names = sel.map((s, c) => (s === null ? null : bandName(c, M.plan.cols[c][s]))).filter(Boolean);
  word($("#picked p"), names.length ? `${names.join(", ")}: ${num(n)} ${n === 1 ? M.book.unit : M.book.units}` : "Tap a group or a rule number to see its name.");
}
const count = (v) => num(Math.round(v));
/** Names for screen readers and tooltips, written when things have settled. */
function label() {
  clearTimeout(M.naming);
  M.naming = setTimeout(() => M.refs.flat().forEach((x) => ((x.el.title = x.say), x.el.setAttribute("aria-label", x.say))), 160);
}
/** The address follows, a moment later: browsers limit how often it may change. */
function address() {
  clearTimeout(M.write);
  const mine = M;
  M.write = setTimeout(() => {
    if (mine !== M || !$("#draw")) return;
    const q = new URLSearchParams(), { cols } = M.plan;
    if (M.name !== columns()[0]) q.set("by", M.name);
    if (M.pin[0] !== null) q.set("a", cols[0][M.pin[0]].label);
    if (M.pin[1] !== null) q.set("rule", cols[1][M.pin[1]].rule + 1);
    if (M.pin[2] !== null) q.set("result", cols[2][M.pin[2]].won);
    if (M.span) q.set("span", M.span.join("-"));
    if (M.red) q.set("broke", "1");
    if (M.view === "table") q.set("view", "table");
    history.replaceState(null, "", at("map") + (q.size ? `?${q}` : ""));
  }, 200);
}

/* Play */
const years = () => {
  const list = [];
  P.periods.list.forEach((p, i) => (list.at(-1)?.year === p.year ? (list.at(-1).b = i + 1) : list.push({ year: p.year, a: i, b: i + 1 })));
  return list;
};
function button(playing) {
  const b = $("#play"), text = playing ? "Pause" : "Play through the years";
  if (!b) return;
  b.innerHTML = playing ? icon.pause : icon.play;
  b.setAttribute("aria-label", text);
  b.title = text;
}
function stop() {
  if (!M?.playing || M.stepping) return;
  clearInterval(M.playing);
  M.playing = null;
  button(false);
}
function play() {
  if (M.playing) return stop();
  const all = years(), mine = M, now = M.time.range();
  let k = now ? all.findIndex((y) => y.a >= now[1]) : 0;
  if (k < 0) k = 0;
  const go = () => {
    if (mine !== M || !$("#play")) return clearInterval(mine.playing);
    if (k >= all.length) return stop(), M.time.put(null);
    M.stepping = true;
    M.time.put([all[k].a, all[k].b]);
    M.stepping = false;
    k++;
  };
  M.playing = setInterval(go, 1500);
  button(true);
  go();
}

function wire(page) {
  const box = $("#draw");
  const bandAt = (e) => e.target.closest?.(".band");
  // The drawing answers the pointer in the same frame. The figures wait until it slows down.
  const slow = rest(100, () => $("#draw") && M.side && write());
  M.ahead = rest(700, ahead);
  M.behind = rest(500, () => $("#table") && (M.tables ? M.tables.update(M.lit, M.broke) : tabulate((work) => work())));
  const hover = (b) => {
    const next = b ? [+b.dataset.c, +b.dataset.k] : null;
    if (String(next) === String(M.hover)) return;
    M.hover = next;
    look();
    slow();
  };
  let under = null, gone = 0;
  const point = once(() => box.isConnected && !M.time.busy() && hover(under));
  box.onpointerover = (e) => {
    if (e.pointerType !== "mouse") return;
    clearTimeout(gone);
    under = bandAt(e);
    // Between two bands the last one stays for a moment, so crossing the gap does not flicker.
    under ? point() : (gone = setTimeout(point, 90));
  };
  box.onpointerleave = () => (clearTimeout(gone), (under = null), point());
  box.onfocusin = (e) => bandAt(e)?.matches(":focus-visible") && hover(bandAt(e));
  box.onfocusout = (e) => !box.contains(e.relatedTarget) && hover(null);
  box.onclick = (e) => {
    const b = bandAt(e);
    if (!b) return;
    const c = +b.dataset.c, k = +b.dataset.k;
    M.pin[c] = M.pin[c] === k ? null : k;
    if (e.pointerType !== "mouse") M.hover = null;
    slow.stop();
    chosen(200);
    say(M.pin[c] === null ? "Released" : `${M.refs[c][k].say}.`);
  };
  box.onkeydown = (e) => {
    const b = bandAt(e), step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!b || !step) return;
    e.preventDefault();
    const all = M.refs[b.dataset.c];
    all[(+b.dataset.k + step + all.length) % all.length].el.focus();
  };
  $("#red").onchange = (e) => {
    M.red = e.target.checked;
    look(300);
    address();
  };
  $("#every").onclick = () => M.time.put(null);
  $("#play").onclick = play;
  const table = $("#table");
  const show = () => {
    const drawn = M.view === "drawing";
    $$("[data-view]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === M.view));
    for (const [el, on] of [[box, drawn], [table, !drawn]]) el.classList.toggle("away", !on), (el.inert = !on);
    $("#picked").classList.toggle("none", !drawn);
  };
  $$("[data-view]").forEach((b) => (b.onclick = () => {
    if (M.view === b.dataset.view) return;
    M.view = b.dataset.view;
    M.hover = null;
    M.behind.stop();
    if (M.view === "table" && !M.tables) tabulate((work) => work());
    chosen(0);
    // Both are laid out already, so once the figures are in only their strength changes.
    requestAnimationFrame(() => requestAnimationFrame(show));
  }));
  show();
  const release = (e) => {
    if (e.key !== "Escape" || e.defaultPrevented || !M.pin.some((p) => p !== null) || reading()) return;
    M.pin = [null, null, null];
    chosen();
  };
  addEventListener("keydown", release);
  page.redo = () => {
    if (M.slim !== phone()) heads();
    measure() && (settle(0), look(0), write());
  };
  page.clean = () => {
    stop();
    slow.stop();
    M.behind.stop();
    M.ahead.stop();
    clearTimeout(gone);
    clearTimeout(M.write);
    clearTimeout(M.naming);
    removeEventListener("keydown", release);
  };
}
