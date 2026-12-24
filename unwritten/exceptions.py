"""Why was a rule broken? Suggest reasons, then test each one on decisions that were not used to suggest it."""

import random

import numpy as np
from scipy.stats import fisher_exact

from . import engine as E, llm
from .change import read_facts
from .files import Bad

MOST, LEAST = 150, 12


def suggest(broke, kept, cfg, log):
    """Pair each exception with the most similar case that followed the rule, and ask what could explain the split."""
    pairs = E.twins([dict(c, text=c["text"]) for c in broke + kept], dict(cfg, groups=[[]], min_text=80), 48)
    if len(pairs) < 4:
        return []
    return E.questions(pairs, dict(cfg, max_questions=12), lambda s, p: log("suggest", p))


def table(has, broke):
    a, b = int((has & broke).sum()), int((has & ~broke).sum())
    return a, b, int((~has & broke).sum()), int((~has & ~broke).sum())


def explain(rule, book, cfg, cases, log=E.say):
    ids = rule["cases"]
    broke = [cases[i] for i in ids if cases[i]["won"] != rule["win"]]
    kept = [cases[i] for i in ids if cases[i]["won"] == rule["win"]]
    if len(broke) < LEAST:
        raise Bad(f"Only {len(broke)} decisions broke this rule. At least {LEAST} are needed to look for a reason.")
    rng = random.Random(11)
    broke, kept = rng.sample(broke, min(MOST, len(broke))), rng.sample(kept, min(MOST, len(kept)))
    group = broke + kept
    rng.shuffle(group)
    cut = len(group) // 2
    first, second = group[:cut], group[cut:]
    log("suggest")
    label, sets = {}, {c["id"]: set() for c in group}
    used = set(rule["conds"])
    for c in group:
        for name, v in c["fields"].items():
            if v and v not in E.EMPTY and f"{name}={v}" not in used:
                sets[c["id"]].add(f"{name}={v}")
                label[f"{name}={v}"] = f"{name}: {v}"
        for q in book["questions"]:
            if q["id"] in c["yes"] and f"{q['id']}:yes" not in used:
                sets[c["id"]].add(q["id"])
                label[q["id"]] = q["q"]
    fresh = []
    if llm.ready() and any(c["text"] for c in group):
        half = lambda won: [c for c in first if c["won"] == won]
        fresh = suggest(half(not rule["win"]), half(rule["win"]), cfg, log)
        fresh = [dict(q, id=f"new_{i}") for i, q in enumerate(fresh) if not q.get("reading")]
        if fresh:
            for cid, (yes, _) in read_facts(fresh, group, cfg, log).items():
                sets[cid] |= yes
            label.update({q["id"]: q["q"] for q in fresh})
    log("test")
    y1, y2 = (np.array([c["won"] != rule["win"] for c in half]) for half in (first, second))
    tried, found = 0, []
    for k, text in label.items():
        h1 = np.array([k in sets[c["id"]] for c in first])
        if not 8 <= h1.sum() <= len(h1) - 8:
            continue
        tried += 1
        a, b, c_, d = table(h1, y1)
        found.append((fisher_exact([[a, b], [c_, d]])[1], a / (a + b) > c_ / (c_ + d), k, text))
    out = []
    for p, up, k, text in sorted(found)[:10]:
        if p > 0.05:
            break
        h2 = np.array([k in sets[c["id"]] for c in second])
        if h2.sum() < 6 or (~h2).sum() < 6:
            continue
        a, b, c_, d = table(h2, y2)
        if fisher_exact([[a, b], [c_, d]], alternative="greater" if up else "less")[1] <= 0.05 / max(1, len([f for f in found if f[0] <= 0.05])):
            out.append({"text": text, "with": [a, a + b], "without": [c_, c_ + d], "new": k.startswith("new_")})
    return {"reasons": out, "tried": tried, "suggested": len(fresh), "broke": len(broke), "kept": len(kept), "tested_on": len(second)}
