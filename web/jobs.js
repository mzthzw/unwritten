// Work running in the program: started from a page, followed from anywhere, listed in the top band.
import { api } from "./lib.js";

const DOING = { start: "Starting", split: "Starting", understand: "Working out the conditions", read: "Reading cases, results hidden", replay: "Applying it to past decisions", draft: "Writing the clause", apply: "Second reader applying the clause", suggest: "Comparing exceptions with similar cases", test: "Testing each reason" };
export const STAGE = { split: "Holding back the newest decisions", twins: "Finding similar cases with different results", question: "Choosing what to look for in each case", read: "Reading cases, results hidden", induce: "Finding rules", word: "Wording the rules", compare: "Comparing them with the rule book", exam: "Testing on the held-back decisions" };

export const jobs = new Map();
const KEEP = "unwritten:next:jobs";
const changed = () => {
  try {
    sessionStorage.setItem(KEEP, JSON.stringify([...jobs.values()].map(({ id, kind, pid, what }) => ({ id, kind, pid, what }))));
  } catch {
    // Without storage, a job is only listed until the page is reloaded.
  }
  dispatchEvent(new Event("jobs"));
};
/** What a job is doing, in words. */
export const doing = (j) => `${(j.kind === "project" ? STAGE : DOING)[j.stage] || "Working"}${j.at ? `, ${Math.round(j.at * 100)}%` : ""}`;
/** Where a job's page is, or its result once it has one. */
export function whereto(j) {
  if (j.kind === "project") return j.stage === "done" ? `#/p/${j.id}` : `#/new/${j.id}`;
  const to = { change: j.stage === "done" ? `change/${j.result}` : "changes", check: j.stage === "done" ? `files/${j.result}` : "files", draft: `change/${j.what.item}/clause`, explain: `rule/${j.what.rule + 1}` }[j.kind];
  return `#/p/${j.pid}/${to}`;
}
export const running = () => [...jobs.values()].filter((j) => !["done", "failed"].includes(j.stage));
export function drop(id) {
  jobs.delete(id);
  changed();
}

/** Ask after a job until it ends. Everyone who follows the same job shares one line of questions. */
export function follow(id, about) {
  let j = jobs.get(id);
  if (!j) jobs.set(id, (j = { id, stage: "start", at: 0, ...about }));
  j.ends ??= (async () => {
    changed();
    let missed = 0;
    for (let gap = 300; ; gap = Math.min(1200, gap + 100)) {
      try {
        const now = await api(`/api/job/${id}`);
        missed = 0;
        Object.assign(j, { stage: now.stage, at: now.at || 0, error: now.error, result: now.result });
      } catch (e) {
        if (++missed > 5) Object.assign(j, { stage: "failed", error: e.message });
      }
      changed();
      if (j.stage === "done" || j.stage === "failed") return j;
      await new Promise((ok) => setTimeout(ok, gap));
    }
  })();
  return j.ends;
}
/** Start a job and wait for it, showing its progress in `el`. Resolves with the job's result. */
export async function job(path, body, el, about) {
  const { id } = await api(path, body);
  const show = () => el.isConnected && (el.textContent = doing(jobs.get(id) || {}));
  addEventListener("jobs", show);
  try {
    const j = await follow(id, about);
    if (j.stage === "failed") throw new Error(j.error);
    el.textContent = "";
    // Someone still on the page sees the result there, so it need not stay in the list.
    if (el.isConnected) drop(id);
    return j.result;
  } finally {
    removeEventListener("jobs", show);
  }
}
/** Pick up jobs that were running before the page was reloaded. */
export function resume() {
  try {
    for (const { id, ...about } of JSON.parse(sessionStorage.getItem(KEEP)) || []) follow(id, about);
  } catch {
    // Nothing to pick up.
  }
}
