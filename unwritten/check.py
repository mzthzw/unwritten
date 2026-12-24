"""Check decisions against a finished project: what result is usual for each one, and which rules it breaks."""

import math

from . import engine as E, llm

READ_LIMIT = 2000


def expected(scorer, fields):
    p = scorer["base"]
    for i, group in enumerate(scorer["groups"]):
        won, n = scorer["table"].get("|".join([str(i), *(fields.get(f, "") for f in group)]), (0, 0))
        p = (won + scorer["k"] * p) / (n + scorer["k"])
    return min(0.98, max(0.02, p + scorer["shift"]))


def score(scorer, case):
    """The same sums as web/score.js and the accuracy test."""
    has, e = E.conditions(case), expected(scorer, case["fields"])
    z = scorer["b"] + scorer["w"][0] * math.log(e / (1 - e))
    for w, rule in zip(scorer["w"][1:], scorer["rules"]):
        if E.covers({"conds": rule["all"], "unless": rule["unless"]}, has):
            z += w
    return 1 / (1 + math.exp(-z)), has


def check(cases, book, cfg, log=E.say):
    """One line per case. `p` is the chance of a yes; `broke` lists the rules the result went against."""
    questions, note = book["questions"], ""
    if questions and any(c["text"] for c in cases):
        if not llm.ready():
            note = "No language model was found, so the written part of each case was not read. Only the columns were used."
        elif len(cases) > READ_LIMIT:
            note = f"The written part is only read for files of up to {READ_LIMIT:,} lines. Only the columns were used."
        else:
            facts = E.read(cases, questions, cfg, log)
            unread = sum(c["id"] not in facts for c in cases)
            note = f"The written part of {unread} lines could not be read. Only their columns were used." if unread else ""
            cases = [dict(c, facts=facts.get(c["id"], {"yes": [], "no": []})) for c in cases]
    known = {n: set(v) for n, v in book["vocab"].items()}
    unseen, lines = {}, []
    for c in cases:
        for n, v in c["fields"].items():
            if v and v not in known.get(n, ()):
                unseen.setdefault(n, set()).add(v)
        p, has = score(book["scorer"], c)
        hit = [i for i, r in enumerate(book["rules"]) if E.covers(r, has)]
        broke = [i for i in hit if c["won"] is not None and book["rules"][i]["win"] != c["won"]]
        lines.append(
            {
                "id": c["id"],
                "when": c["when"],
                "won": c["won"],
                "p": round(p, 3),
                "rules": hit,
                "broke": broke,
                "facts": [f"{k}: {v}" if v in ("Yes", "No") else v for k, v in c["fields"].items() if v],
            }
        )
    return {"lines": lines, "note": note, "unseen": {n: sorted(v)[:8] for n, v in unseen.items()}}
