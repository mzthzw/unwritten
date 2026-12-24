"""python -m unwritten.run            rebuild the California book
python -m unwritten.run --no-exam  stop before the locked answers are opened"""

import json
import pathlib
import random
import sys
import time
from . import book, california, engine as E, llm

ROOT = pathlib.Path(__file__).resolve().parents[1]


def run(cases, cfg, law, out, log=E.say, Q=None, facts=None, stop_before_exam=False, extra=None, on_read=None):
    out.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    step = lambda s, p=0.0: log(s, p)
    step("split")
    find, choose, sealed, seal = E.split(cases, cfg, out)
    rnd = lambda g, n: g if not n or len(g) <= n else random.Random(7).sample(g, n)
    use = [c for c in find if str(c["when"]) >= cfg.get("read_since", "")]
    if cfg.get("read_only"):
        F, C = [c for c in use if c["id"] in facts], [c for c in choose if c["id"] in facts]  # already read: use exactly those
    else:
        F, C = rnd(use, cfg.get("read_find", 3000)), rnd(choose, cfg.get("read_choose", 1000))
    S = rnd(sealed, cfg.get("read_sealed", 0))
    text = llm.ready() and sum(len(c["text"]) > 80 for c in F) > 60
    step("twins")
    pairs = E.twins(use, cfg) if any(c["text"] for c in use) else []
    if Q is None:
        Q = E.questions(pairs, cfg, log) if text and pairs else []
    facts = dict(facts or {})
    need = [c for c in F + C if c["id"] not in facts]
    if text and Q and need:
        facts |= E.read(need, Q, cfg, log)
    for c in F + C:
        c["facts"] = facts.get(c["id"], {"yes": [], "no": []})
    skip = {q["id"] for q in Q if q.get("reading")}
    step("induce")
    found, stats, base = E.layers(F, C, cfg, skip, log)
    rules = E.tidy(found, F, cfg)
    stats["shown"] = len(rules)
    step("word", 0.3)
    E.word(rules, Q, cfg)
    step("compare", 0.6)
    E.compare(rules, law, cfg)
    (out / "rules.json").write_text(json.dumps(rules, indent=1, default=float))
    if stop_before_exam:
        return rules, stats, (F, C, S), base, found
    step("exam", 0)
    sf = {c["id"]: facts[c["id"]] for c in S if c["id"] in facts}
    left = [c for c in S if c["id"] not in sf]
    if text and Q and left:
        sf |= E.read(left, Q, cfg, lambda s, p: log("exam", p * 0.9))
    if on_read:
        on_read(facts | sf)
    for c in S:
        c["facts"] = sf.get(c["id"], {"yes": [], "no": []})
    answers = json.loads((out / "sealed-answers.json").read_text())
    if E.sha(answers) != seal["answers_sha256"]:
        raise RuntimeError("The locked answers have changed since they were sealed.")
    res, model, p = E.exam(F, C, S, rules, rules, base, answers, out, skip)
    stats["scored"] = [{"all": r["conds"], "unless": r.get("unless", [])} for r in rules]
    stats["seconds"] = round(time.time() - t0)
    for c in S:
        c["won"] = answers[c["id"]]
    b = book.build(cfg, (F, C, S), rules, seal, stats, res, model, base, Q, p, book.twin_view(pairs), out, extra)
    step("done", 1)
    return b


if __name__ == "__main__":
    cases = california.load()
    ids = {}
    cfg = dict(california.CFG, read_since="2019")
    extra = {"panel": california.panel_split([c for c in cases if c["when"] < "2025"])}

    def log(s, p, last=[None]):
        if s != last[0]:
            print(time.strftime("%H:%M:%S"), s, flush=True)
            last[0] = s

    Q, facts = california.saved()
    cfg["read_only"] = True
    r = run(cases, cfg, california.law(), ROOT / "web/data", log, Q, facts, "--no-exam" in sys.argv, extra, lambda f: california.save(Q, f))
    print(json.dumps(r["exam"] if isinstance(r, dict) else r[1], indent=1, default=float))
