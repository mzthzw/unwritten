"""Test a policy change on past decisions before anyone adopts it.

understand   turn a sentence into exact conditions, using the project's own columns and facts
read         if the sentence needs a fact nobody recorded, read it from the written cases
replay       apply the conditions to every past decision and see which results would have been different
draft        write the clause, then have a second model apply only that clause to real cases and compare
"""

import json
import random

from . import engine as E, llm
from .clean import facts_only
from .files import Bad, number

READ_NEWEST, PER_CALL, SECOND_READER = 800, 12, 60
OPS = {
    "=": lambda a, b: a == b,
    "!=": lambda a, b: a != b,
    ">": lambda a, b: a > b,
    "<": lambda a, b: a < b,
    ">=": lambda a, b: a >= b,
    "<=": lambda a, b: a <= b,
}
NOT_COVERED, SAME, DIFFERENT, UNKNOWN, NOT_READ = range(5)
NOTHING = (set(), set())

UNDERSTAND = """You turn a proposed policy change into exact conditions that a program can apply to past {domain}.
Each past case has COLUMNS (listed with their values) and FACTS (yes/no questions, by id). A result of "yes" means decided {won}; "no" means decided {lost}.
Return only JSON:
{{"result":"yes" or "no", "when":[[condition, ...], ...], "unless":[[condition, ...], ...], "new_facts":[{{"id":"short_snake_case","q":"..."}}], "restated":"...", "cannot":""}}
A condition is {{"column":"...","op":"=","value":"..."}} or {{"fact":"id","is":"yes" or "no"}}.
- "when" is a list of groups. A case is covered when every condition in any one group holds. "unless" works the same way and removes cases.
- Use a listed column value exactly as written. For a column marked "number", use >, <, >=, <= or = with a plain number.
- Use a listed fact when it means the same thing. Only if the sentence needs something no column or fact records, add it to "new_facts" as a yes/no question that a short case summary could answer, and use its id.
- "restated": the change as you understood it, one plain sentence covering every condition and the result.
- If the sentence is not a rule about how a case should be decided, or cannot be expressed this way, leave "when" empty and say why in "cannot", in one plain sentence."""

DRAFT = """You draft one clause for an official rule book. You are given the change to make, exactly how it was tested, and the rule book.
Match the rule book's own numbering style, tone and terms. Say who, what and when so that two people applying it would agree. Do not add conditions that were not tested.
Return only JSON: {"clause":"...", "after":"a short passage copied exactly from the rule book, after which the clause belongs, or empty", "conflicts":[{"quote":"a passage copied exactly from the rule book that the clause contradicts","why":"one plain sentence"}], "undefined":["a term in the clause that people could read differently"]}"""

READ = """You read short summaries of {domain} and answer questions about each case. The result is not shown; do not guess it.
Answer yes when the summary states it or plainly shows it. Answer no when the summary describes a case where it is not so, including when the question is about something a summary like this would mention and it does not.
Use unclear only when the summary points both ways or breaks off before the point is settled.

QUESTIONS
{questions}

Return only JSON: {{"cases":[{{"n":1,"yes":[question numbers],"unclear":[question numbers]}}]}} with one entry per case, in order. Every question not listed counts as no."""

APPLY = """You decide whether one clause applies to each case. You are given only the clause and the recorded facts of each case.
For each case answer "yes" if the clause applies and decides the case, "no" if it does not apply, or "unclear" if the clause could be read either way for that case.
Return only JSON: {"cases":[{"n":1,"applies":"yes","why":"at most 12 words, only when unclear"}]}"""


def describe_project(book, numeric):
    lines = ["COLUMNS"]
    for name in book["names"]:
        if name in numeric:
            lo, hi = numeric[name]
            lines.append(f"- {name} (number, from {lo:g} to {hi:g})")
        else:
            lines.append(f"- {name}: " + " | ".join(v for v in book["choices"][name] if v))
    lines += ["", "FACTS"] + ([f"- {q['id']}: {q['q']}" for q in book["questions"]] or ["(none)"])
    return "\n".join(lines)


def ranges(cases):
    out = {}
    for c in cases:
        for f, v in c["numbers"].items():
            lo, hi = out.get(f, (v, v))
            out[f] = (min(lo, v), max(hi, v))
    return out


def valid(plan, book, numeric, new):
    """Every condition must name something that exists. Nothing the model invents gets through."""
    known = {q["id"] for q in book["questions"]} | new
    for group in plan["when"] + plan["unless"]:
        if not isinstance(group, list) or not group:
            return "One of the conditions came back empty."
        for c in group:
            if "fact" in c:
                if c["fact"] not in known or c.get("is") not in ("yes", "no"):
                    return f"“{c['fact']}” is not a fact in this project."
            elif c.get("column") not in book["names"] or c.get("op") not in OPS:
                return f"“{c.get('column')}” is not a column in this project."
            elif c["column"] in numeric:
                if number(str(c["value"])) is None:
                    return f"“{c['value']}” is not a number."
            elif c["op"] not in ("=", "!=") or c["value"] not in book["vocab"][c["column"]]:
                return f"“{c['value']}” does not appear under {c['column']}."
    return ""


def understand(text, book, cfg, cases):
    numeric = ranges(cases)
    system = UNDERSTAND.format(domain=cfg["domain"], won=cfg["won"], lost=cfg["lost"])
    ask, problem = f"{describe_project(book, numeric)}\n\nPROPOSED CHANGE\n{text}", ""
    for _ in range(2):
        plan = llm.call(system, ask + (f"\n\nYour last answer could not be used: {problem} Answer again." if problem else ""), "opus")
        plan = {"when": [], "unless": [], "new_facts": [], "restated": "", "cannot": "", **plan}
        if not plan["when"]:
            raise Bad(plan["cannot"] or "That could not be turned into a rule about how a case is decided.")
        used = {c["fact"] for g in plan["when"] + plan["unless"] for c in g if "fact" in c}
        plan["new_facts"] = [
            q for q in plan["new_facts"] if q.get("id") in used and q.get("q") and q["id"] not in {x["id"] for x in book["questions"]}
        ]
        problem = valid(plan, book, numeric, {q["id"] for q in plan["new_facts"]})
        if plan.get("result") not in ("yes", "no"):
            problem = "The result must be yes or no."
        if not problem:
            return plan
    raise Bad(f"That change could not be tested. {problem}")


def read_facts(questions, cases, cfg, log):
    """Answer new questions for the newest written cases. The reader is not shown the results."""
    chosen = sorted((c for c in cases if written(c)), key=lambda c: (c["when"], c["id"]))[-READ_NEWEST:]
    if not chosen:
        raise Bad(f"This change depends on something the project does not record: {questions[0]['q']}")
    system = READ.format(domain=cfg["domain"], questions="\n".join(f"{i + 1}. {q['q']}" for i, q in enumerate(questions)))
    groups = [chosen[i : i + PER_CALL] for i in range(0, len(chosen), PER_CALL)]
    jobs = [
        (system, "\n\n".join(f"CASE {n + 1}\n{facts_only(c['text'])[:1800] or '(no facts given)'}" for n, c in enumerate(g)), "sonnet")
        for g in groups
    ]
    done, out = [0], {}

    def tick():
        done[0] += 1
        log("read", done[0] / len(jobs))

    for group, reply in zip(groups, llm.many(jobs, 10, tick)):
        for r in reply.get("cases", []) if isinstance(reply, dict) else []:
            if isinstance(r.get("n"), int) and 0 < r["n"] <= len(group):
                pick = lambda k: {questions[i - 1]["id"] for i in r.get(k, []) if isinstance(i, int) and 0 < i <= len(questions)}
                yes, unclear = pick("yes"), pick("unclear")
                out[group[r["n"] - 1]["id"]] = (yes - unclear, {q["id"] for q in questions} - yes - unclear)
    if not out:
        raise Bad("The written cases could not be read. Try again.")
    return out


def holds(cond, case, extra):
    """True, False, or None when the case does not say."""
    if "fact" in cond:
        yes, no = case["yes"] | extra[0], case["no"] | extra[1]
        said = "yes" if cond["fact"] in yes else "no" if cond["fact"] in no else None
        return None if said is None else said == cond["is"]
    name = cond["column"]
    if name in case["numbers"]:
        return OPS[cond["op"]](case["numbers"][name], number(str(cond["value"])))
    value = case["fields"].get(name, "")
    return None if value == "" else OPS[cond["op"]](value, cond["value"])


def any_group(groups, case, extra):
    seen = []
    for g in groups:
        s = [holds(c, case, extra) for c in g]
        seen.append(False if False in s else None if None in s else True)
    return True if True in seen else None if None in seen else False


def settle(plan, book, cases):
    """Some columns settle a fact the text left out: an age band of 65 and over means the patient is not under 18.
    That is accepted only when every case that states the fact agrees, and there are too many of them for chance."""
    used = {c["fact"] for g in plan["when"] + plan["unless"] for c in g if "fact" in c} - {q["id"] for q in plan["new_facts"]}
    cases, notes = [dict(c, yes=set(c["yes"]), no=set(c["no"])) for c in cases], []
    for fact in sorted(used):
        known = {True: {}, False: {}}
        for c in cases:
            if fact in c["yes"] or fact in c["no"]:
                side = known[fact in c["yes"]]
                for pair in c["fields"].items():
                    side[pair] = side.get(pair, 0) + 1
        stated = sum(fact in c["yes"] or fact in c["no"] for c in cases)
        yes = sum(fact in c["yes"] for c in cases) / max(1, stated)
        sure = {}
        for answer, against in ((True, 1 - yes), (False, yes)):
            for pair, n in known[answer].items():
                if pair[1] and pair not in known[not answer] and (1 - against) ** n < 1e-6:
                    sure[pair] = answer
        filled = {}
        for c in cases:
            if fact in c["yes"] or fact in c["no"]:
                continue
            said = {sure[p]: p for p in c["fields"].items() if p in sure}
            if len(said) == 1:
                ((answer, pair),) = said.items()
                c["yes" if answer else "no"].add(fact)
                filled[pair, answer] = filled.get((pair, answer), 0) + 1
        q = next((x["q"] for x in book["questions"] if x["id"] == fact), fact)
        notes += [
            {"q": q, "answer": "Yes" if a else "No", "column": p[0], "value": p[1], "n": n}
            for (p, a), n in sorted(filled.items(), key=lambda t: -t[1])
        ]
    return cases, notes


def worth_reading(plan, case):
    """Reading can only settle a case when everything already recorded fits and the new facts are all that is missing."""
    new = {q["id"] for q in plan["new_facts"]}
    fits = any(all(c.get("fact") in new or holds(c, case, NOTHING) for c in g) for g in plan["when"])
    return fits and any_group(plan["unless"], case, NOTHING) is not True


def written(case):
    return len(case["text"]) > 80


def replay(plan, cases, read):
    """When there were too many cases to read them all, only the period covered by the reading is compared."""
    order = lambda c: (c["when"], c["id"])
    since = ("", "")
    if plan["new_facts"] and sum(written(c) and worth_reading(plan, c) for c in cases) > READ_NEWEST:
        since = min((order(c) for c in cases if c["id"] in read), default=since)
    want, states = plan["result"] == "yes", []
    for c in cases:
        if order(c) < since:
            states.append(NOT_READ)
            continue
        extra = read.get(c["id"], NOTHING)
        when, out = any_group(plan["when"], c, extra), any_group(plan["unless"], c, extra)
        if when is False or out is True:
            states.append(NOT_COVERED)
        elif when is None:
            states.append(UNKNOWN)
        else:  # an exception nobody recorded does not apply
            states.append(SAME if c["won"] == want else DIFFERENT)
    return states


def say(cond, book, extra):
    if "fact" in cond:
        q = next((x["q"] for x in book["questions"] + extra if x["id"] == cond["fact"]), cond["fact"])
        return f"{q} {cond['is'].title()}."
    word = {"=": "is", "!=": "is not", ">": "over", "<": "under", ">=": "at least", "<=": "at most"}[cond["op"]]
    return f"{cond['column']} {word} {cond['value']}"


def test(text, book, cfg, cases, log=E.say):
    text = " ".join(text.split())
    if len(text) < 12:
        raise Bad("Write the change as a full sentence.")
    if not llm.ready():
        raise Bad("Testing a change needs a language model. Sign in to Claude Code, or set up the API, then start the program again.")
    log("understand")
    plan = understand(text[:1000], book, cfg, cases)
    cases, settled = settle(plan, book, cases)
    read = {}
    if plan["new_facts"]:
        near = [c for c in cases if worth_reading(plan, c)]
        if not near:
            raise Bad("No past decision matches the columns in that change, so there is nothing to compare.")
        read = read_facts(plan["new_facts"], near, cfg, log)
    log("replay")
    states = replay(plan, cases, read)
    covered = sum(s in (SAME, DIFFERENT) for s in states)
    plain = lambda groups: [[say(c, book, plan["new_facts"]) for c in g] for g in groups]
    if not covered:
        raise Bad(
            "No past decision is covered by that change, so there is nothing to compare. " + "; ".join(" and ".join(g) for g in plain(plan["when"]))
        )
    return {"text": text, "restated": plan["restated"], "result": plan["result"], "when": plain(plan["when"]), "unless": plain(plan["unless"]), "plan": plan,
            "new_facts": plan["new_facts"], "read": len(read), "settled": settled, "states": states}  # fmt: skip


def draft(change, book, cfg, cases, law, log=E.say):
    """Write the clause, then see whether a second reader who has only the clause applies it the same way."""
    log("draft")
    logic = json.dumps({k: change[k] for k in ("restated", "when", "unless", "result")})
    got = llm.call(
        DRAFT,
        f"CHANGE\n{change['text']}\n\nTESTED AS\n{logic}\nResult yes means {cfg['won']}, no means {cfg['lost']}.\n\nRULE BOOK\n{law[:60000] or '(none given)'}",
        "opus",
    )
    hay = E.squash(law)
    real = lambda q: bool(q) and E.squash(q) in hay
    clause = str(got.get("clause", "")).strip()
    if not clause:
        raise Bad("No clause came back. Try again.")
    rng, states = random.Random(5), change["states"]
    covered = [i for i, s in enumerate(states) if s in (SAME, DIFFERENT)]
    outside = [i for i, s in enumerate(states) if s == NOT_COVERED]
    pick = rng.sample(covered, min(SECOND_READER // 2, len(covered))) + rng.sample(outside, min(SECOND_READER // 2, len(outside)))
    rng.shuffle(pick)

    def sheet(c):
        facts = [f"{k}: {c['numbers'].get(k, v)}" for k, v in c["fields"].items() if v]
        facts += [f"{q['q']} {a}" for q in book["questions"] for a, s in (("Yes.", c["yes"]), ("No.", c["no"])) if q["id"] in s]
        return "; ".join(facts) + (f"\n{facts_only(c['text'])[:1500]}" if c["text"] else "")

    groups = [pick[i : i + 12] for i in range(0, len(pick), 12)]
    jobs = [(APPLY, f"CLAUSE\n{clause}\n\n" + "\n\n".join(f"CASE {n + 1}\n{sheet(cases[i])}" for n, i in enumerate(g)), "sonnet") for g in groups]
    done = [0]

    def tick():
        done[0] += 1
        log("apply", done[0] / len(jobs))

    same, differ = 0, []
    for g, reply in zip(groups, llm.many(jobs, 5, tick)):
        said = {r.get("n"): r for r in reply.get("cases", [])} if isinstance(reply, dict) else {}
        for n, i in enumerate(g):
            r = said.get(n + 1)
            if not r:
                continue
            tested = states[i] in (SAME, DIFFERENT)
            if r.get("applies") == ("yes" if tested else "no"):
                same += 1
            else:
                differ.append({"case": i, "tested": tested, "read": r.get("applies", "unclear"), "why": str(r.get("why", ""))[:160]})
    return {"clause": clause, "after": got.get("after", "") if real(got.get("after")) else "", "undefined": [str(u) for u in got.get("undefined", [])][:6],
            "conflicts": [c for c in got.get("conflicts", []) if real(c.get("quote"))][:5], "same": same, "applied": same + len(differ), "differ": differ}  # fmt: skip
