"""The whole method, for any set of past decisions.

split     newest decisions are locked away first
twins     find near-identical cases decided in opposite ways
question  ask what facts could explain each split
read      answer those questions for every case, without seeing the result
induce    look for rules, correct for the number tried, keep those that hold in a later period
compare   set each rule against the official rule book, quoting it word for word
exam      freeze the rules, then open the locked decisions once
"""

import collections
import datetime
import hashlib
import json
import math
import re
import numpy as np
from scipy.stats import norm
from . import llm
from .clean import facts_only


def say(*_):
    pass


def sha(x):
    return hashlib.sha256(json.dumps(x, sort_keys=True, default=str).encode()).hexdigest()


# ---------- cases ----------
def split(cases, cfg, out):
    """cases: [{id, when, won, fields{}, text}]. `when` sorts by time. Returns find, choose, sealed (answers stripped and stored apart)."""
    seen, uniq = set(), []
    for c in cases:
        k = sha([c["when"], c["fields"], c["text"], c["won"]]) if c["text"] else c["id"]
        if k not in seen:
            seen.add(k)
            uniq.append(c)
    uniq.sort(key=lambda c: (c["when"], c["id"]))
    if cfg.get("cuts"):
        a, b = cfg["cuts"]
        parts = [[c for c in uniq if c["when"] < a], [c for c in uniq if a <= c["when"] < b], [c for c in uniq if c["when"] >= b]]
    else:
        n = len(uniq)
        parts = [uniq[: int(n * 0.65)], uniq[int(n * 0.65) : int(n * 0.8)], uniq[int(n * 0.8) :]]
    find, choose, sealed = parts
    answers = {c["id"]: bool(c["won"]) for c in sealed}
    sealed = [{k: v for k, v in c.items() if k != "won"} for c in sealed]
    (out / "sealed-answers.json").write_text(json.dumps(answers, sort_keys=True))
    seal = {
        "answers_sha256": sha(answers),
        "find": len(find),
        "choose": len(choose),
        "sealed": len(sealed),
        "duplicates_removed": len(cases) - len(uniq),
        "from": str(uniq[0]["when"]),
        "to": str(uniq[-1]["when"]),
        "sealed_from": str(sealed[0]["when"]) if sealed else None,
    }
    (out / "seal.json").write_text(json.dumps(seal, indent=1))
    return find, choose, sealed, seal


# ---------- twins and questions ----------
def twins(cases, cfg, limit=384):
    from sklearn.feature_extraction.text import TfidfVectorizer

    rows = [dict(c, facts=facts_only(c["text"])) for c in cases if c["text"]]
    rows = [r for r in rows if len(r["facts"]) > cfg.get("min_text", 80)]
    if len(rows) < 40:
        return []
    V = TfidfVectorizer(min_df=2, sublinear_tf=True, stop_words="english").fit([r["facts"] for r in rows])
    groups, pairs = collections.defaultdict(list), []
    for r in rows:
        groups[tuple(r["fields"].get(f, "") for f in cfg["groups"][-1])].append(r)
    for k, g in groups.items():
        a, b = [r for r in g if r["won"]][:1500], [r for r in g if not r["won"]][:1500]
        if not a or not b:
            continue
        S = (V.transform([r["facts"] for r in a]) @ V.transform([r["facts"] for r in b]).T).toarray()
        used = set()
        for i in np.argsort(-S.max(1))[: max(4, limit // max(1, len(groups)))]:
            j = int(S[i].argmax())
            if j in used or S[i, j] > 0.97:
                continue
            used.add(j)
            pairs.append({"sim": float(S[i, j]), "group": k, "won": a[i], "lost": b[j]})
    pairs.sort(key=lambda p: -p["sim"])
    return pairs[:limit]


ASK = """You study how real decision makers behave. You see pairs of very similar {domain} that ended in opposite ways.
For each batch, propose yes/no questions about the CASE that could explain why such pairs split, and that would apply to many kinds of case.
Hard limits on a question:
- It asks for a fact that existed before anyone decided: what was requested, when, by whom, the history, size, what had been tried, what the file contains, the timing, money already spent.
- It never asks for the decider's opinion or anything that restates the result.
- It can be answered yes, no or not stated from a short case summary.
Return only JSON: {{"questions":[{{"q":"...","why":"..."}}]}} with 8 to 12 questions."""
MERGE = """Merge these candidate yes/no questions into one list of at most {n} distinct questions that apply across many kinds of {domain}.
Drop any that ask for a decider's opinion, or that would only be answerable by knowing the result.
Keep wording short, concrete and answerable from a case summary. Each asks about one thing. Phrase each so that "yes" is the notable answer.
Set "reading" to true if the answer leans on somebody's judgement of the file instead of a fact that stood beforehand.
Return only JSON: {{"questions":[{{"id":"short_snake_case","q":"...","label":"plain 3-8 word phrase","reading":false}}]}}"""


def questions(pairs, cfg, log=say):
    jobs = [
        (
            ASK.format(domain=cfg["domain"]),
            "\n\n".join(
                f"PAIR {n + 1} ({' / '.join(p['group'])})\nDecided {cfg['won']}: {p['won']['facts'][:900]}\nDecided {cfg['lost']}: {p['lost']['facts'][:900]}"
                for n, p in enumerate(pairs[i : i + 12])
            ),
            "sonnet",
        )
        for i in range(0, len(pairs), 12)
    ]
    done = [0]

    def tick():
        done[0] += 1
        log("question", done[0] / (len(jobs) + 1))

    raw = [q["q"] for r in llm.many(jobs, 8, tick) if "error" not in r for q in r.get("questions", [])]
    if not raw:
        return []
    return llm.call(MERGE.format(n=cfg.get("max_questions", 32), domain=cfg["domain"]), "\n".join(f"- {q}" for q in raw), "opus")["questions"]


# ---------- blind reading ----------
def reader(Q, cfg):
    return (
        f"You read short summaries of {cfg['domain']} and record facts. For every case, go through the numbered questions. "
        "List a number under yes only if the summary states it or plainly shows it, under no only if the summary states the opposite. "
        "If the summary is silent, list it under neither. Do not guess, and do not infer how the case was decided.\n\nQUESTIONS\n"
        + "\n".join(f"{i + 1}. {q['q']}" for i, q in enumerate(Q))
        + '\n\nReturn only JSON: {"cases":[{"n":1,"yes":[...],"no":[...]}, ...]} with one entry per case, in order.'
    )


def read(cases, Q, cfg, log=say, workers=10):
    if not Q:
        return {c["id"]: {"yes": [], "no": []} for c in cases}
    lead, S, B = cfg.get("lead"), reader(Q, cfg), 16
    head = lambda c: f"{lead[0]} {c['fields'].get(lead[1]) or 'not given'}. " if lead else ""
    groups = [cases[i : i + B] for i in range(0, len(cases), B)]
    jobs = [
        (S, "\n\n".join(f"CASE {n + 1}\n{head(c)}{facts_only(c['text'])[:1800] or '(no facts given)'}" for n, c in enumerate(g)), "haiku")
        for g in groups
    ]
    done = [0]

    def tick():
        done[0] += 1
        log("read", done[0] / len(jobs))

    out = {}
    pick = lambda c, k: [Q[i - 1]["id"] for i in c.get(k, []) if isinstance(i, int) and 0 < i <= len(Q)]
    for g, r in zip(groups, llm.many(jobs, workers, tick)):
        got = {c.get("n"): c for c in r.get("cases", [])} if isinstance(r, dict) else {}
        for n, c in enumerate(g):
            if n + 1 in got:
                out[c["id"]] = {"yes": pick(got[n + 1], "yes"), "no": pick(got[n + 1], "no")}
    return out


# ---------- rules ----------
EMPTY = {"", "Other", "Not Applicable", "Unknown", "N/A", "None"}


def conditions(c, skip=()):
    s = {f"{k}={v}" for k, v in c["fields"].items() if v not in EMPTY}
    for a in ("yes", "no"):
        s |= {f"{q}:{a}" for q in c.get("facts", {}).get(a, []) if q not in skip}
    return s


class Base:
    """The result you would expect from the kind of case alone, shrunk towards the wider group."""

    def __init__(self, train, groups, k=12):
        self.g, self.k, self.b, self.t = groups, k, float(np.mean([c["won"] for c in train])), collections.defaultdict(lambda: [0, 0])
        for c in train:
            for q in self.keys(c):
                self.t[q][0] += c["won"]
                self.t[q][1] += 1
        self.shift = 0.0

    def keys(self, c):
        return [(i, *(c["fields"].get(f, "") for f in g)) for i, g in enumerate(self.g)]

    def __call__(self, cases):
        out = []
        for c in cases:
            p = self.b
            for q in self.keys(c):
                s, n = self.t.get(q, (0, 0))
                p = (s + self.k * p) / (n + self.k)
            out.append(p + self.shift)
        return np.clip(np.array(out), 0.02, 0.98)


def grid(cases, names, skip=()):
    ix = {n: i for i, n in enumerate(names)}
    M = np.zeros((len(cases), len(names)), bool)
    for i, c in enumerate(cases):
        for k in conditions(c, skip):
            if k in ix:
                M[i, ix[k]] = 1
    return M


def induce(find, choose, cfg, skip=(), log=say):
    min_n, min_c = cfg.get("min_n", 60), cfg.get("min_check", 25)
    base = Base(find, cfg["groups"])
    eF, yF = base(find), np.array([c["won"] for c in find], float)
    yC = np.array([c["won"] for c in choose], float)
    base.shift = float(yC.mean() - base(choose).mean())
    eC = base(choose)
    wF, wC = np.full(len(find), yF.mean()), np.full(len(choose), yC.mean())
    cnt = collections.Counter(k for c in find for k in conditions(c, skip))
    names = sorted(k for k, n in cnt.items() if n >= min_n)
    A, B = grid(find, names, skip), grid(choose, names, skip)
    cand = []
    for size in (1, 2, 3):
        seeds = (
            [()]
            if size == 1
            else [c["ix"] for c in sorted((c for c in cand if len(c["ix"]) == size - 1), key=lambda c: -max(abs(c["z"]), abs(c["zw"]) / 2))[:300]]
        )
        seen = set()
        for b in seeds:
            mb = A[:, list(b)].all(1) if b else np.ones(len(find), bool)
            hits = (A[mb]).sum(0)
            for j in np.where(hits >= min_n)[0]:
                ix = tuple(sorted((*b, int(j))))
                if j in b or ix in seen:
                    continue
                seen.add(ix)
                m = mb & A[:, j]
                n = int(m.sum())
                y = yF[m].sum()
                cand.append(
                    {
                        "ix": ix,
                        "n": n,
                        "rate": y / n,
                        "exp": float(eF[m].mean()),
                        "z": (y - eF[m].sum()) / math.sqrt((eF[m] * (1 - eF[m])).sum()),
                        "zw": (y - wF[m].sum()) / math.sqrt((wF[m] * (1 - wF[m])).sum()),
                    }
                )
        log("induce", size / 4)

    def pass_fdr(key):
        p = np.array([2 * norm.sf(abs(c[key])) for c in cand])
        o = np.argsort(p)
        ok = p[o] <= 0.05 * (np.arange(len(p)) + 1) / max(1, len(p))
        return set(o[: np.where(ok)[0].max() + 1].tolist()) if ok.any() else set()

    tip, set_ = pass_fdr("z"), pass_fdr("zw")
    kept = []
    for i in tip | set_:
        c = cand[i]
        m = B[:, list(c["ix"])].all(1)
        n = int(m.sum())
        if n < min_c:
            continue
        # Every part of a rule has to earn its place: dropping any one of them must make it clearly weaker.
        up = 1 if c["rate"] >= 0.5 else -1
        idle = False
        if len(c["ix"]) > 1:
            for k in c["ix"]:
                rest = [q for q in c["ix"] if q != k]
                pf = yF[A[:, rest].all(1)].mean()
                pc = yC[B[:, rest].all(1)].mean()
                if (
                    up * (c["rate"] - pf) < 0.06
                    or up * (c["rate"] - pf) / math.sqrt(max(pf * (1 - pf), 0.01) / c["n"]) < 2.5
                    or up * (yC[m].mean() - pc) <= 0
                ):
                    idle = True
                    break
        if idle:
            continue
        r2 = yC[m].mean()
        r = dict(c, conds=[names[k] for k in c["ix"]], n2=n, rate2=float(r2), exp2=float(eC[m].mean()))
        z2 = (yC[m].sum() - eC[m].sum()) / math.sqrt((eC[m] * (1 - eC[m])).sum())
        zw2 = (yC[m].sum() - wC[m].sum()) / math.sqrt((wC[m] * (1 - wC[m])).sum())
        if i in tip and z2 * c["z"] > 0 and abs(z2) > 1.64:
            kept.append(dict(r, kind="tips", zc=float(z2)))
        elif i in set_ and zw2 * c["zw"] > 0 and abs(zw2) > 1.64 and all("=" in k for k in r["conds"]):
            kept.append(dict(r, kind="settled", zc=float(zw2)))
    return kept, {"tried": len(cand), "survive_correction": len(tip | set_), "hold_later": len(kept)}, base


def covers(r, has):
    """A rule applies when all its conditions hold and no stronger rule has already settled the case the other way."""
    return set(r["conds"]) <= has and not any(set(u) <= has for u in r.get("unless", []))


def layers(find, choose, cfg, skip=(), log=say, rounds=3):
    """Strong habits hide weaker ones. Find the strong ones, set their cases aside, and look again at what is left."""
    hF, hC = [conditions(c, skip) for c in find], [conditions(c, skip) for c in choose]
    got, strong, total, base0 = [], [], None, None
    for turn in range(rounds):
        f = [c for c, h in zip(find, hF) if not any(covers(s, h) for s in strong)]
        g = [c for c, h in zip(choose, hC) if not any(covers(s, h) for s in strong)]
        if len(f) < 200 or len(g) < 40 or not 0 < sum(c["won"] for c in f) < len(f):
            break
        found, st, base = induce(f, g, cfg, skip, log)
        if turn == 0:
            total, base0 = dict(st), base
        else:
            total = {k: total[k] + st[k] for k in total}
        for r in found:
            win = r["rate"] >= 0.5
            r["layer"] = turn
            r["unless"] = [s["conds"] for s in strong if (s["rate"] >= 0.5) != win] if turn else []
            if turn:
                for cs, hs, a, b in ((find, hF, "n", "rate"), (choose, hC, "n2", "rate2")):
                    y = [c["won"] for c, h in zip(cs, hs) if covers(r, h)]
                    r[a], r[b] = len(y), sum(y) / max(1, len(y))
        # The same rule can look weak until the stronger habits are set aside; keep whichever version is clearer.
        clear = lambda r: max(r["rate"], 1 - r["rate"])
        for r in found:
            old = next((x for x in got if x["conds"] == r["conds"]), None)
            if old is None:
                got.append(r)
            elif clear(r) > clear(old) + 0.03 and not any(x["conds"] == r["conds"] for x in strong):
                got[got.index(old)] = r
        new = [r for r in tidy([dict(r) for r in found], f, cfg) if r["obey"] >= 0.85 and r["obey2"] >= 0.75]
        if not new:
            break
        strong += new
    return got, total, base0


def tidy(rules, find, cfg, keep=30, same=0.6):
    """Keep rules that state something people mostly do, and drop near-copies that cover the same cases."""
    for r in rules:
        r["win"] = r["rate"] >= 0.5
        r["obey"] = r["rate"] if r["win"] else 1 - r["rate"]
        r["obey2"] = r["rate2"] if r["win"] else 1 - r["rate2"]
        r["lift"] = abs(r["rate"] - r["exp"])
    pool = [
        r
        for r in rules
        if r["obey"] >= cfg.get("min_obey", 0.7)
        and r["obey2"] >= cfg.get("min_obey", 0.7) - 0.05
        and (r["kind"] == "settled" and r["obey"] >= 0.8 or r["kind"] == "tips" and r["lift"] >= 0.07 and (r["rate"] > r["exp"]) == r["win"])
    ]
    has = [conditions(c) for c in find]
    # Reward strength, reach and plainness, in that order.
    pool.sort(key=lambda r: -(abs(r["z"] if r["kind"] == "tips" else r["zw"] / 2) * (1.0, 0.92, 0.8)[len(r["conds"]) - 1] * (r["obey"] ** 2)))
    out, masks = [], []
    for r in pool:
        m = np.array([covers(r, h) for h in has])
        if not m.any() or any((m & q).sum() / min(m.sum(), q.sum()) > same and w == r["win"] for q, w in masks):
            continue
        masks.append((m, r["win"]))
        out.append(r)
        if len(out) >= keep:
            break
    return out


# ---------- wording and the official rule book ----------
def plain(cond, Q, cfg):
    if "=" in cond:
        f, v = cond.split("=", 1)
        return f"{cfg['names'].get(f, f)}: {v}"
    q, a = cond.rsplit(":", 1)
    return next((x["q"] for x in Q if x["id"] == q), q) + (" Yes." if a == "yes" else " No.")


WORD = """You write one plain sentence for each rule that a computer found in past {domain}. "Win" means decided {won}; "lose" means decided {lost}.
Write each as a short rule of behaviour that an ordinary person understands at once, 5 to 11 words, no numbers, no commas if you can avoid them, no jargon, no hedging words, sentence case, full stop.
It must cover every condition listed and claim nothing that is not listed. Do not say why. Describe what happens to the case, as in "Late claims are refused"; never give an order. Vary the sentence shapes. Do not use the words "rule", "likely", "tend" or "usually".
Return only JSON: {{"rules":[{{"n":1,"text":"..."}}]}}"""
LAW = """You compare rules people were found to follow with the official rule book they are meant to follow.
For each rule choose one status:
- "written": the rule book says this, in substance.
- "partly": the rule book touches it but does not say it.
- "silent": the rule book says nothing about it.
- "against": the rule book points the other way.
Be strict: choose "written" only if a reader of the rule book alone would know this rule. For every status except "silent", copy one short passage from the rule book exactly, character for character, as "quote".
Add "note": one plain sentence, at most 20 words, on how the two relate. Return only JSON: {"rules":[{"n":1,"status":"silent","quote":"","note":"..."}]}"""
squash = lambda s: re.sub(r"\W+", " ", s).strip().lower()


def word(rules, Q, cfg):
    body = "\n".join(
        f"{i + 1}. When " + " AND ".join(plain(k, Q, cfg) for k in r["conds"]) + f" -> {'win' if r['win'] else 'lose'}" for i, r in enumerate(rules)
    )
    got = {}
    if llm.ready() and rules:
        try:
            got = {x["n"]: x["text"].strip() for x in llm.call(WORD.format(**{k: cfg[k] for k in ("domain", "won", "lost")}), body, "opus")["rules"]}
        except Exception:
            got = {}
    for i, r in enumerate(rules):
        r["when"] = [plain(k, Q, cfg) for k in r["conds"]]
        r["but"] = [[plain(k, Q, cfg) for k in u] for u in r.get("unless", [])]
        r["text"] = got.get(i + 1) or f"{', '.join(k.split('=')[-1] for k in r['conds'])}: {cfg['won'] if r['win'] else cfg['lost']}."
    return rules


def compare(rules, law, cfg):
    got = {}
    if law and llm.ready() and rules:
        body = (
            "RULE BOOK\n"
            + law[:60000]
            + "\n\nRULES FOUND\n"
            + "\n".join(
                f"{i + 1}. {r['text']} (exactly: {' and '.join(r['when'])} -> {cfg['won'] if r['win'] else cfg['lost']})" for i, r in enumerate(rules)
            )
        )
        got = {x["n"]: x for x in llm.call(LAW, body, "opus")["rules"]}
    hay = squash(law or "")
    for i, r in enumerate(rules):
        g = got.get(i + 1)
        r["law"] = {"status": "unchecked", "quote": "", "note": ""} if not g else {k: g.get(k, "") for k in ("status", "quote", "note")}
        if g and g["status"] != "silent" and (not g.get("quote") or squash(g["quote"]) not in hay):
            r["law"] = {
                "status": "unchecked",
                "quote": "",
                "note": "The passage offered was not found word for word in the rule book, so it is not shown.",
            }
    return rules


# ---------- exam ----------
def features(cases, rules, base):
    e = base(cases)
    L = np.log(e / (1 - e))
    has = [conditions(c) for c in cases]
    return np.column_stack([L] + [[covers(r, h) for h in has] for r in rules]).astype(float)


def auc(y, p):
    from scipy.stats import rankdata

    y = np.asarray(y, bool)
    r = rankdata(p)
    return float((r[y].sum() - y.sum() * (y.sum() + 1) / 2) / (y.sum() * (~y).sum()))


def logistic(alpha):
    """scikit-learn renamed this setting in 1.10; support both spellings."""
    import inspect
    from sklearn.linear_model import LogisticRegression

    return LogisticRegression(
        max_iter=2000, **({"alpha": alpha} if "alpha" in inspect.signature(LogisticRegression).parameters else {"C": 1 / alpha})
    )


def exam(find, choose, sealed, rules, all_rules, base, answers, out, skip=()):
    from sklearn.ensemble import HistGradientBoostingClassifier

    frozen = {
        "rules_sha256": sha([[r["conds"], r.get("unless", []), bool(r["win"])] for r in all_rules]),
        "shown": len(rules),
        "scored_with": len(all_rules),
        "frozen_at": datetime.datetime.now().isoformat(timespec="seconds"),
    }
    (out / "frozen.json").write_text(json.dumps(frozen, indent=1))  # written before the answers are read
    train = find + choose
    yT = np.array([c["won"] for c in train])
    y = np.array([answers[c["id"]] for c in sealed])
    w = np.where(np.arange(len(train)) >= len(find), 2.0, 1.0)
    m = logistic(1 / 0.3).fit(features(train, all_rules, base), yT, sample_weight=w)
    p = m.predict_proba(features(sealed, all_rules, base))[:, 1]
    names = [k for k, n in collections.Counter(k for c in train for k in conditions(c, skip)).items() if n >= 20]
    bb = HistGradientBoostingClassifier(max_iter=200, learning_rate=0.06, min_samples_leaf=25, random_state=0).fit(
        np.column_stack([grid(train, names), base(train)]).astype(float), yT
    )
    pb = bb.predict_proba(np.column_stack([grid(sealed, names), base(sealed)]).astype(float))[:, 1]
    common = yT[len(find) :].mean() >= 0.5
    look = base(sealed)
    rng = np.random.default_rng(0)
    acc = (p > 0.5) == y
    boot = [acc[rng.integers(0, len(y), len(y))].mean() for _ in range(1000)]
    sc = lambda q: {"right": float(((q > 0.5) == y).mean()), "auc": auc(y, q)}
    res = {
        "n": len(y),
        "won": float(y.mean()),
        "rules": sc(p),
        "range": [float(np.quantile(boot, 0.025)), float(np.quantile(boot, 0.975))],
        "same_answer_every_time": float((y == common).mean()),
        "kind_of_case_only": sc(look),
        "black_box": sc(pb),
        "sure": [],
        **frozen,
    }
    for lo in (0.6, 0.7, 0.8, 0.9):
        s = np.maximum(p, 1 - p) >= lo
        if s.sum() > 20:
            res["sure"].append({"at_least": lo, "share": float(s.mean()), "right": float(acc[s].mean()), "n": int(s.sum())})
    has = [conditions(c) for c in sealed]
    for r in rules:
        k = np.array([covers(r, h) for h in has])
        r["n3"] = int(k.sum())
        r["obey3"] = float((y[k] == r["win"]).mean()) if k.any() else None
        # On the exam a rule passes if most cases followed it and the share is not clearly below what was promised.
        was = (r["obey"] * r["n"] + r["obey2"] * r["n2"]) / (r["n"] + r["n2"])
        r["passed"] = bool(r["obey3"] >= 0.5 and r["obey3"] >= was - 1.96 * math.sqrt(was * (1 - was) / k.sum()) - 0.05) if k.sum() >= 10 else None
    model = {"b": float(m.intercept_[0]), "w": [float(v) for v in m.coef_[0]]}
    return res, model, p
