// Files that hold a whole project's results.
import { api, day, download, fileName, save } from "./lib.js";
import { P } from "./store.js";

/** Rules, tests, reviews and settings. The decisions themselves stay out. */
export async function projectFile() {
  const { title, won, lost, source, law_name, seal, stats, exam, rules, questions } = P.book, { map } = await api(`/api/project/${P.id}/settings`);
  save(fileName(title, "project").replace(/csv$/, "json"), JSON.stringify({ title, won, lost, source, law_name, seal, stats, exam, rules: rules.map(({ cases, ...r }) => ({ ...r, decisions: cases.length })), questions, reviews: P.reviews, columns: map || {} }, null, 2), "application/json");
}
export const clock = (s) => `${day(s)}, ${s.slice(11, 16)}`;
export const logFile = (log) => download(fileName(P.book.title, "log"), [["Time", "What", "Item"], ...log.map((x) => [x.at.replace("T", " "), x.what, x.about])]);
