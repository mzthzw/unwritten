// Two similar decisions with different results: which words are in only one, and which facts differ. No drawing here.
const words = (s) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
/** The text cut into pieces, each marked when its words are not in `other`. Neighbours that are both marked are one piece. */
export function pieces(text, other) {
  const seen = new Set(words(other)), bits = text.split(/(\s+)/);
  const only = bits.map((t) => words(t).some((w) => !seen.has(w)));
  const out = [];
  bits.forEach((text, k) => {
    // A space belongs to a mark only when the words on both sides of it do.
    const mine = k % 2 ? only[k - 1] && only[k + 1] : only[k], last = out.at(-1);
    if (last?.only === !!mine) last.text += text;
    else if (text) out.push({ text, only: !!mine });
  });
  return out;
}
/** The end of some texts lists the reviewers' qualifications, which say nothing about the case. */
export const trim = (t) => t.replace(/Credentials\/Qualifications\s*:[\s\S]*$/, "").trim();
/** Rows of [name, first, second] as those that differ and those that do not. */
export const compare = (rows) => ({ differ: rows.filter(([, a, b]) => a !== b), same: rows.filter(([, a, b]) => a === b) });
