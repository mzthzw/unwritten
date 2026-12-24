"""Turn a finished run into the files the reading room shows."""

import json
import collections


def build(cfg, parts, rules, seal, stats, exam, model, base, Q, probs, twins, out, extra=None):
    find, choose, sealed = parts
    cases = [dict(c, part=p) for p, g in enumerate((find, choose, sealed)) for c in g]
    names = list(cases[0]["fields"])
    vocab = {n: {} for n in names}
    short = []
    for c in cases:
        short.append([c["id"], str(c["when"])[:10], int(c["won"]), c["part"], [vocab[n].setdefault(c["fields"][n], len(vocab[n])) for n in names]])
    from .engine import conditions, covers

    has = [conditions(c) for c in cases]
    R = []
    for i, r in enumerate(rules):
        ids = [j for j, h in enumerate(has) if covers(r, h)]
        R.append(
            {
                "text": r["text"],
                "when": r["when"],
                "conds": r["conds"],
                "unless": r.get("unless", []),
                "but": r.get("but", []),
                "win": bool(r["win"]),
                "kind": r["kind"],
                "law": r["law"],
                "cases": ids,
                "found": {"n": r["n"], "obey": r["obey"], "expected": r["exp"] if r["win"] else 1 - r["exp"]},
                "later": {"n": r["n2"], "obey": r["obey2"]},
                "exam": {"n": r["n3"], "obey": r["obey3"], "passed": r["passed"]},
            }
        )
    out.mkdir(parents=True, exist_ok=True)
    size = 200
    for s in range(0, len(cases), size):
        (out / f"cases-{s // size}.json").write_text(
            json.dumps(
                [{"text": c["text"], "yes": c.get("facts", {}).get("yes", []), "no": c.get("facts", {}).get("no", [])} for c in cases[s : s + size]]
            )
        )
    top = {n: [v for v, _ in collections.Counter(c["fields"][n] for c in cases if c["fields"][n]).most_common(60)] for n in names}
    book = {
        "title": cfg["title"],
        "won": cfg["won"],
        "lost": cfg["lost"],
        "unit": cfg["unit"],
        "units": cfg["units"],
        "source": cfg.get("source", ""),
        "law_name": cfg.get("law_name", ""),
        "seal": seal,
        "stats": stats,
        "exam": exam,
        "rules": R,
        "names": names,
        "vocab": {n: list(v) for n, v in vocab.items()},
        "cases": short,
        "shard": size,
        "questions": [{"id": q["id"], "q": q["q"]} for q in Q],
        "choices": top,
        "twins": twins,
        "probs": [round(float(p), 3) for p in probs],
        "extra": extra or {},
        "scorer": {
            **model,
            "groups": cfg["groups"],
            "k": base.k,
            "base": base.b,
            "shift": base.shift,
            "table": {"|".join(map(str, k)): v for k, v in base.t.items()},
            "rules": stats["scored"],
        },
    }
    (out / "book.json").write_text(json.dumps(book, separators=(",", ":")))
    return book


def twin_view(pairs, n=14):
    """The closest pairs, one per kind of case, with full text so the difference can be marked."""
    seen, out = set(), []
    for p in pairs:
        if p["group"] in seen or p["sim"] < 0.45:
            continue
        seen.add(p["group"])
        out.append(
            {
                "group": list(p["group"]),
                "like": round(p["sim"], 2),
                "won": {k: p["won"][k] for k in ("id", "when", "text")},
                "lost": {k: p["lost"][k] for k in ("id", "when", "text")},
            }
        )
        if len(out) >= n:
            break
    return out
