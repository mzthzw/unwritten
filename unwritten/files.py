"""Read the tables and policies people add, and turn rows into cases."""

import csv
import datetime
import io
import json
import re

import numpy as np

csv.field_size_limit(10**8)
LEAST = 300
DATES = ("%Y-%m-%d", "%d/%m/%Y", "%m/%d/%Y", "%Y/%m/%d", "%d-%m-%Y", "%d %b %Y", "%d %B %Y", "%b %d, %Y", "%Y")


class Bad(Exception):
    """A problem the person can fix. The message is shown to them as it is."""


def table(raw):
    for enc in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            text = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    if not text.strip() or "\0" in text:
        raise Bad("That file is empty or is not text. Save the spreadsheet as CSV and try again.")
    if text.lstrip()[:1] in "[{":
        try:
            rows = json.loads(text) if text.lstrip()[0] == "[" else [json.loads(x) for x in text.splitlines() if x.strip()]
        except ValueError as e:
            raise Bad(f"That file looks like JSON but could not be read: {e}")
        if not all(isinstance(r, dict) for r in rows):
            raise Bad("Each decision in that file needs named fields.")
        rows = [{str(k): "" if v is None else str(v) for k, v in r.items()} for r in rows]
    else:
        try:
            dialect = csv.Sniffer().sniff(text[:20000], ",;\t|")
        except csv.Error:
            dialect = csv.excel
        rows = [
            {k.strip(): v.strip() if isinstance(v, str) else "" for k, v in r.items() if k}
            for r in csv.DictReader(io.StringIO(text), dialect=dialect)
        ]
    if not rows or len(rows[0]) < 2:
        raise Bad("No table was found in that file. It needs a header row and one decision per line.")
    return rows


def policy_text(raw):
    if raw[:4] != b"%PDF":
        return raw.decode("utf-8", "replace")
    import pypdf

    try:
        return "\n".join(p.extract_text() or "" for p in pypdf.PdfReader(io.BytesIO(raw)).pages)
    except Exception as e:
        raise Bad(f"That PDF could not be read: {e}")


def parse_day(x, fmt):
    x = x.strip()
    try:
        return datetime.datetime.strptime(x[:10] if fmt == "%Y-%m-%d" else x, fmt).strftime("%Y-%m-%d")
    except ValueError:
        return None


def day_format(values):
    v = [x for x in values if x.strip()][:400]
    share = lambda f: sum(parse_day(x, f) is not None for x in v) / max(1, len(v))
    best = max(DATES, key=share)
    return best if v and share(best) > 0.95 else None


def number(x):
    try:
        return float(re.sub(r"[£$€,%\s]", "", x))
    except ValueError:
        return None


def look(rows):
    """Describe each column and guess what it is for."""
    if len(rows) < LEAST:
        raise Bad(f"That file has {len(rows)} lines. At least {LEAST} are needed, because some are held back for testing.")
    cols = []
    for name in rows[0]:
        full = [x for x in (r.get(name, "") for r in rows) if x]
        count = {}
        for x in full:
            count[x] = count.get(x, 0) + 1
        length = sum(map(len, full[:500])) / max(1, len(full[:500]))
        if length > 45 and len(count) > max(30, len(full) * 0.05):
            kind = "text"
        elif len(count) > 2 and day_format(full):
            kind = "date"
        elif 1 < len(count) <= max(60, len(full) * 0.05):
            kind = "group"
        elif full and sum(number(x) is not None for x in full) > 0.95 * len(full):
            kind = "number"
        else:
            kind = "other"
        top = sorted(count.items(), key=lambda t: -t[1])[:12]
        cols.append({"name": name, "kind": kind, "distinct": len(count), "filled": round(len(full) / len(rows), 3), "top": top})

    def rank(c):
        strong = re.search(r"outcome|decision|determination|verdict|^result", c["name"], re.I)
        weak = re.search(r"status|approved$|granted|upheld|accepted", c["name"], re.I)
        return 2 * bool(strong) + bool(weak)

    results = [c for c in cols if 2 <= c["distinct"] <= 6]
    first = lambda test: next((c["name"] for c in cols if test(c)), None)
    guess = {
        "outcome": max(reversed(results), key=rank)["name"] if results else None,
        "date": first(lambda c: c["kind"] == "date"),
        "text": first(lambda c: c["kind"] == "text"),
        "id": first(lambda c: c["kind"] in ("other", "number") and c["distinct"] == len(rows)),
    }
    guess["fields"] = [c["name"] for c in cols if c["kind"] in ("group", "number") and c["name"] not in guess.values()]
    return {"rows": len(rows), "columns": cols, "guess": guess, "first": [list(r.values()) for r in rows[:60]]}


def fact_columns(m):
    return [f for f in m.get("fields", []) if f not in (m.get("outcome"), m.get("date"), m.get("text"), m.get("id"))]


def band_edges(rows, m):
    """Number columns are cut into five equal groups. The cut points are kept so later files are cut the same way."""
    edges = {}
    for f in fact_columns(m):
        ok = [x for x in (number(r.get(f, "")) for r in rows) if x is not None]
        if len(ok) > 0.95 * sum(bool(r.get(f)) for r in rows) and len(set(ok)) > 8:
            edges[f] = sorted({float(np.quantile(ok, a)) for a in (0.2, 0.4, 0.6, 0.8)})
    return edges


def band(edges, x):
    n = number(x)
    if n is None:
        return ""
    show = lambda a: f"{a:,.0f}" if abs(a) >= 10 or a == int(a) else f"{a:,.2f}"
    i = sum(n > a for a in edges)
    if i == 0:
        return f"up to {show(edges[0])}"
    return f"over {show(edges[-1])}" if i == len(edges) else f"{show(edges[i - 1])} to {show(edges[i])}"


def facts_of(row, m, edges):
    names, spell, out = m.get("columns", {}), m.get("spell", {}), {}
    for f in fact_columns(m):
        x = row.get(f, "")
        out[names.get(f, f)] = band(edges[f], x) if f in edges else spell.get(x, x)[:60]
    return out


def to_cases(rows, m, edges=None):
    """Past decisions, checked and ready for a run. Returns the cases and how many lines were left out."""
    for key, label in (("outcome", "result"), ("date", "date")):
        if not m.get(key):
            raise Bad(f"Choose the {label} column.")
    out, day, won = m["outcome"], m["date"], set(m.get("won") or [])
    fmt = day_format([r.get(day, "") for r in rows])
    if not fmt:
        raise Bad(f"The dates in “{day}” could not be read. Use a form like 2024-03-31.")
    if not won:
        raise Bad("Choose which results count as a yes.")
    edges = band_edges(rows, m) if edges is None else edges
    ref = m.get("id") if m.get("id") and len({r.get(m["id"]) for r in rows}) == len(rows) else None
    cases, dropped = [], 0
    for i, r in enumerate(rows):
        when = parse_day(r.get(day, ""), fmt)
        if not when or not r.get(out):
            dropped += 1
            continue
        cases.append({
            "id": r[ref] if ref else f"Line {i + 2}", "when": when, "won": r[out] in won,
            "fields": facts_of(r, m, edges), "text": r.get(m.get("text") or "", ""),
            "numbers": {f: number(r.get(f, "")) for f in edges if number(r.get(f, "")) is not None},
        })  # fmt: skip
    if len(cases) < LEAST:
        raise Bad(f"{len(cases)} lines have both a date and a result. At least {LEAST} are needed.")
    p = sum(c["won"] for c in cases) / len(cases)
    if not 0.03 < p < 0.97:
        raise Bad(f"{max(p, 1 - p):.0%} of these decisions have the same result. Check which results count as a yes.")
    return cases, dropped


def new_cases(rows, m, edges):
    """Lines to check against a finished project. The result and the date may be missing."""
    missing = [f for f in fact_columns(m) if f not in rows[0]]
    if missing:
        names = ", ".join(f"“{f}”" for f in missing)
        raise Bad(f"This file has no column called {names}. It needs the same column names as the project's first file.")
    out, day, won = m["outcome"], m["date"], m["won"]
    fmt = day_format([r.get(day, "") for r in rows])
    cases = []
    for i, r in enumerate(rows):
        result = r.get(out, "")
        cases.append({
            "id": r.get(m.get("id") or "") or f"Line {i + 2}", "when": (parse_day(r.get(day, ""), fmt) if fmt else None) or "",
            "won": (result in won) if result else None, "fields": facts_of(r, m, edges), "text": r.get(m.get("text") or "", ""),
        })  # fmt: skip
    return cases


def pick_groups(cases, fields):
    """The one or two columns that explain most of the result. They define the 'kind of case'."""
    y, share = np.array([c["won"] for c in cases], float), {}
    for f in fields:
        groups = {}
        for c, v in zip(cases, y):
            groups.setdefault(c["fields"][f], []).append(v)
        spread = sum(len(v) * (np.mean(v) - y.mean()) ** 2 for v in groups.values() if len(v) >= 10) / len(y)
        share[f] = spread if len(groups) <= 80 else 0
    top = sorted(fields, key=lambda f: -share[f])[:2]
    return [top[:1], top] if len(top) > 1 else [top]
