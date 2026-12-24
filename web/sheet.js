// The first lines of a table file, read here so its columns can be matched before it is sent. No drawing here.
/** The text of a file, in the encodings spreadsheets save. */
export async function read(file) {
  const raw = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(raw);
  } catch {
    return new TextDecoder("windows-1252").decode(raw);
  }
}
/** One record of a delimited file from `from`: its cells and where the next one starts. Quoted cells may hold line breaks. */
function record(text, from, cut) {
  const cells = [];
  let cell = "", quoted = false, i = from;
  for (; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') (cell += '"'), i++;
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === cut) cells.push(cell), (cell = "");
    else if (c === "\n" || c === "\r") {
      i += c === "\r" && text[i + 1] === "\n" ? 2 : 1;
      break;
    } else cell += c;
  }
  cells.push(cell);
  return { cells, end: i };
}
/** { names, first, json, cut, end } or null when there is no table. `first` holds a few lines to show. */
export function head(text, few = 3) {
  const t = text.replace(/^\ufeff/, ""), start = t.search(/\S/);
  if (start < 0) return null;
  if ("[{".includes(t[start])) {
    try {
      const json = t[start] === "[" ? JSON.parse(t) : t.split(/\r?\n/).filter((x) => x.trim()).map((x) => JSON.parse(x));
      const names = Object.keys(json[0] || {});
      return names.length > 1 ? { names, json, first: json.slice(0, few).map((r) => names.map((n) => String(r[n] ?? ""))) } : null;
    } catch {
      return null;
    }
  }
  const line = t.slice(start, t.indexOf("\n", start) < 0 ? undefined : t.indexOf("\n", start));
  const cut = [",", ";", "\t", "|"].map((c) => [c, line.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const top = record(t, start, cut), names = top.cells.map((x) => x.trim()), first = [];
  if (names.length < 2) return null;
  for (let at = top.end; first.length < few && at < t.length; ) {
    const r = record(t, at, cut);
    if (r.cells.some((x) => x.trim())) first.push(names.map((_, k) => (r.cells[k] || "").trim()));
    at = r.end;
  }
  return { names, first, cut, end: top.end, text: t };
}
const bare = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
/** Which of the file's columns goes with each wanted one: the same name, or the same but for spaces, case and signs. */
export function match(want, names) {
  const left = new Set(names), got = {};
  for (const w of want) if (left.has(w)) (got[w] = w), left.delete(w);
  for (const w of want) {
    const n = got[w] ? null : [...left].find((x) => bare(x) === bare(w));
    if (n) (got[w] = n), left.delete(n);
  }
  return got;
}
/** The same table with its columns named as the project names them. `to` is { wanted name: column in the file }. */
export function rename(sheet, to) {
  const back = new Map(Object.entries(to).filter(([, n]) => n).map(([w, n]) => [n, w])), taken = new Set(back.values());
  // A column that is not used must not keep a name that now belongs to another.
  const said = (n) => back.get(n) ?? (taken.has(n) ? `${n} (not used)` : n);
  if (sheet.json) return JSON.stringify(sheet.json.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [said(k), v]))));
  return `${sheet.names.map((n) => `"${said(n).replace(/"/g, '""')}"`).join(sheet.cut)}\n${sheet.text.slice(sheet.end)}`;
}
/** Whether every wanted column already has its own name in the file. */
export const same = (to) => Object.entries(to).every(([w, n]) => !n || w === n);
