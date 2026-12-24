// The rule book as numbered paragraphs, an outline of them, and where each rule's passage sits. No drawing here.
export const squash = (s) => s.replace(/\s+/g, " ").trim();
const ITEM = /^\s*(\(\w{1,3}\)|\d+(\.\d+)*\.)\s/;
const DONE = /[.:;—][’”"')]*(\s+(and|or))?$/;
/** Lines that were wrapped to fit a page are joined again; a new item starts a new paragraph.
 *  A number that a wrapped sentence happens to put first on its line is not a new item. */
export function paragraphs(text) {
  const out = [];
  for (const line of text.split("\n")) {
    const fresh = !out.length || /^\s*$/.test(line) || (ITEM.test(line) && (!out.at(-1) || DONE.test(out.at(-1)) || /^\s*\(\w{1,3}\)\s+[A-Z]/.test(line)));
    if (fresh) out.push(line.trim());
    else out[out.length - 1] += ` ${line.trim()}`;
  }
  return out.map(squash).filter(Boolean);
}
/** Each paragraph's own number, how deep it sits, and its full number: "1374.33 (b)(2)". */
export function numbered(paras) {
  let section = "", at = ["", "", "", ""]; // (a), (1), (A), (i)
  const level = (x) => {
    if (/^\(\d+\)$/.test(x)) return 1;
    if (/^\([A-Z]\)$/.test(x)) return 2;
    // (i) is a small roman number inside a capital, unless it simply follows (h).
    const follows = at[0].length === 3 && x.length === 3 && x.charCodeAt(1) === at[0].charCodeAt(1) + 1;
    return /^\([ivx]+\)$/.test(x) && at[2] && !follows ? 3 : 0;
  };
  return paras.map((text, i) => {
    let rest = text, depth = 0, m;
    const marks = [];
    while ((m = rest.match(/^(\(\w{1,3}\)|\d+(?:\.\d+)*\.)\s+/))) {
      marks.push(m[1]);
      rest = rest.slice(m[0].length);
      if (/^\d/.test(m[1])) (section = m[1].replace(/\.$/, "")), (at = ["", "", "", ""]);
      else {
        const k = level(m[1]);
        at = at.map((x, n) => (n < k ? x : n === k ? m[1] : ""));
        depth = k + 1;
      }
    }
    return { i, text, rest, marks, depth, full: marks.length ? [section, at.join("")].filter(Boolean).join(" ") : "", start: /^\d/.test(marks[0] || "") };
  });
}
/** The first words of a paragraph, for the outline. */
export function opening(s, most = 62) {
  if (s.length <= most) return s.replace(/[:;,.]$/, "");
  return `${s.slice(0, most).replace(/\s+\S*$/, "").replace(/[:;,.]$/, "")}…`;
}
/** Mark each rule's passage where it stands: longest first, one mark per passage, never one inside another. */
export function spans(para, quotes) {
  const out = [];
  for (const q of [...quotes].filter((q) => q.quote).sort((a, b) => b.quote.length - a.quote.length)) {
    const s = para.indexOf(q.quote);
    if (s < 0) continue;
    const over = out.find((y) => s < y.e && s + q.quote.length > y.s);
    if (over) over.rules.push(q.n);
    else out.push({ s, e: s + q.quote.length, rules: [q.n] });
  }
  return out.sort((a, b) => a.s - b.s);
}
