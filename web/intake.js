// What a new project needs, checked without the page: the use of each column, the results that count, what is still missing.
export const USES = { fact: "Fact", outcome: "Result", date: "Date", text: "Description", id: "Reference", skip: "Leave out" };
const YES = /^(y|yes|true|1|approv|accept|grant|paid|pass|won|overturn|allow)/i;
/** The most results a column can hold and still be the result. */
export const MOST = 12;

/** The use each column starts with, from the program's own guess. */
export const guessed = ({ columns, guess }) => columns.map((c) => ["outcome", "date", "text", "id"].find((k) => guess[k] === c.name) || (guess.fields.includes(c.name) ? "fact" : "skip"));
/** Only one column can be the result, the date, the description or the reference, so taking a use frees it elsewhere. */
export const give = (uses, i, use) => uses.map((u, k) => (k === i ? use : u === use && !["fact", "skip"].includes(use) ? "skip" : u));
export const column = (t, uses, use) => t.columns[uses.indexOf(use)];
export const likelyYes = (c) => new Set((c?.distinct > MOST ? [] : c?.top || []).map(([v]) => v).filter((v) => YES.test(v)));

/** What is still wrong at each step, as [what to do, the field it is about]. */
export function missing(step, { t, uses, won, title }) {
  if (step === 0) return t ? [] : [["Choose a file of past decisions", "file"]];
  if (!t) return [];
  const o = column(t, uses, "outcome"), first = "use0";
  if (step === 1) return [!o && ["Set one column to Result", first], !uses.includes("date") && ["Set one column to Date. It decides which decisions are held back for testing", first], !uses.includes("fact") && !uses.includes("text") && ["Set at least one column to Fact or Description", first]].filter(Boolean);
  if (step === 2 && o) {
    if (o.distinct > MOST) return [[`${o.name} has too many different values. Choose a result column with ${MOST} or fewer`, "won"]];
    if (!won.size) return [["Tick at least one result that counts as a yes", "won"]];
    if (won.size === o.top.length) return [["Leave at least one result unticked", "won"]];
  }
  if (step === 4) return title.trim() ? [] : [["Enter a project name", "title"]];
  return [];
}
/** What is sent to start the run. */
export function order({ t, uses, won, title, domain }) {
  const name = (use) => column(t, uses, use)?.name || "", yes = column(t, uses, "outcome").top.map(([v]) => v).filter((v) => won.has(v));
  const other = column(t, uses, "outcome").top.map(([v]) => v).find((v) => !won.has(v)) || "no";
  return { outcome: name("outcome"), date: name("date"), text: name("text"), id: name("id"), won: yes, fields: t.columns.filter((_, i) => uses[i] === "fact").map((c) => c.name), title: title.trim(), domain: domain.trim() || "cases", won_word: yes[0].toLowerCase(), lost_word: other.toLowerCase() };
}
