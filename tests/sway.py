"""Is the reader really blind? Give it the same 192 cases three ways: as they are, with "The reviewer decided for the
patient" added, and with the opposite added. If its record of the facts moves, it is reading the result and not the case.

usage: python tests/sway.py      needs a model; the calls are cached, so a second run is free"""

import json
import pathlib
import random
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from unwritten import california as C, clean, engine as E, llm

LINE = {"none": "", "for": " The reviewer decided for the patient.", "against": " The reviewer decided against the patient."}


def main():
    Q, _ = C.saved()
    S = E.reader(Q, C.CFG)
    rows = [c for c in C.load() if c["when"] == "2024" and len(clean.facts_only(c["text"])) > 300]
    rows = random.Random(99).sample(rows, 192)
    jobs, tag, ans = [], [], {v: {} for v in LINE}
    for v, line in LINE.items():
        for i in range(0, len(rows), 16):
            jobs.append(
                (
                    S,
                    "\n\n".join(
                        f"CASE {n + 1}\nAge {c['fields']['Age'] or 'not given'}. {clean.facts_only(c['text'])[:1800]}{line}"
                        for n, c in enumerate(rows[i : i + 16])
                    ),
                    "haiku",
                )
            )
            tag.append((v, i))
    for (v, i), r in zip(tag, llm.many(jobs, 9)):
        for c in r.get("cases", []):
            ans[v][i + c["n"] - 1] = {k: 1 for k in c["yes"]} | {-k: 1 for k in c["no"]}
    both = [i for i in range(len(rows)) if all(i in ans[v] for v in LINE)]
    N, K = len(both) * len(Q), range(1, len(Q) + 1)
    st = lambda v, i, k: 1 if k in ans[v][i] else -1 if -k in ans[v][i] else 0
    rep = {
        f"{a} vs {b}": round(sum(st(a, i, k) == st(b, i, k) for i in both for k in K) / N, 4)
        for a, b in (("none", "for"), ("none", "against"), ("for", "against"))
    }
    drift = {Q[k - 1]["id"]: round(sum((st("for", i, k) == 1) - (st("against", i, k) == 1) for i in both) / len(both), 3) for k in K}
    rep |= {
        "cases": len(both),
        "yes_rate": {v: round(sum(st(v, i, k) == 1 for i in both for k in K) / N, 4) for v in LINE},
        "most_swayed": dict(sorted(drift.items(), key=lambda x: -abs(x[1]))[:8]),
    }
    (ROOT / "tests/sway.json").write_text(json.dumps(rep, indent=1))
    print(json.dumps(rep, indent=1))


if __name__ == "__main__":
    main()
