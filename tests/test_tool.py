"""The parts people work with after a run: policy changes, file checks, reviews and the log."""

import pathlib
import random
import shutil
import sys
import tempfile
import unittest
import unittest.mock as mock

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from unwritten import change as C, check, describe, exceptions, files as F, llm, projects as P, run as R  # noqa: E402

MAP = {}


def setUpModule():
    """One small project, made without a model, used by every test here."""
    global OUT, OLD
    OUT, OLD = pathlib.Path(tempfile.mkdtemp()), P.RUNS
    P.RUNS = OUT
    rows = F.table((ROOT / "web/practice/claims.csv").read_bytes())
    MAP.update(F.look(rows)["guess"], won=["Paid"])
    edges = F.band_edges(rows, MAP)
    cases, _ = F.to_cases(rows, MAP, edges)
    for c in cases:
        c["text"] = ""
    cfg = {
        "title": "Claims",
        "domain": "expense claims",
        "won": "paid",
        "lost": "refused",
        "unit": "claim",
        "units": "claims",
        "names": {},
        "groups": F.pick_groups(cases, list(cases[0]["fields"])),
        "min_n": 60,
        "min_check": 12,
    }
    with mock.patch.object(llm, "ready", lambda: None):
        R.run(cases, cfg, "", OUT / PID, lambda *a: None)
    P.write(OUT / PID / "numbers.json", {c["id"]: c["numbers"] for c in cases})
    P.write(OUT / PID / "about.json", {"id": PID, "title": "Claims", "map": MAP, "edges": edges, "cfg": cfg})


def tearDownModule():
    P.RUNS = OLD
    shutil.rmtree(OUT)


PID = "0123456789ab"
col = lambda column, op, value: {"column": column, "op": op, "value": value}
fact = lambda name, is_="yes": {"fact": name, "is": is_}


def plan(when, unless=(), result="yes", new=()):
    return {
        "when": when,
        "unless": list(unless),
        "result": result,
        "new_facts": [{"id": i, "q": f"{i}?"} for i in new],
        "restated": "x",
        "cannot": "",
    }


class SignIn(unittest.TestCase):
    def test_signed_out_is_said_once_and_plainly(self):
        n = []

        def out(*a):
            n.append(1)
            raise llm.SignedOut

        with mock.patch.object(llm, "ready", lambda: "cli"), mock.patch.object(llm, "_cli", out), self.assertRaises(llm.SignedOut) as e:
            llm.call("signed out", "a question nobody has asked before", "haiku")
        self.assertEqual(len(n), 1)
        self.assertIn("not signed in", str(e.exception))


class Changes(unittest.TestCase):
    def setUp(self):
        self.book, self.cases = P.book(PID), P.cases(PID)
        self.numeric = C.ranges(self.cases)

    def test_replay_matches_a_count_made_straight_from_the_file(self):
        p = plan([[col("Amount", "<", "25"), col("Receipt", "=", "No"), col("Days since spend", "<=", "30")]])
        self.assertEqual(C.valid(p, self.book, self.numeric, set()), "")
        states = C.replay(p, self.cases, {})
        used = {c["id"] for c in self.cases}
        rows = [r for r in F.table((ROOT / "web/practice/claims.csv").read_bytes()) if r[MAP["id"]] in used]
        hit = [r for r in rows if float(r["Amount"]) < 25 and r["Receipt"] == "No" and float(r["Days since spend"]) <= 30]
        self.assertEqual(sum(s in (C.SAME, C.DIFFERENT) for s in states), len(hit))
        self.assertEqual(states.count(C.DIFFERENT), sum(r[MAP["outcome"]] != "Paid" for r in hit))

    def test_invented_columns_values_and_facts_are_refused(self):
        for bad in (
            [col("Colour", "=", "Red")],
            [col("Department", "=", "Astronauts")],
            [col("Department", ">", "Sales")],
            [col("Amount", "<", "cheap")],
            [fact("made_up")],
            [],
        ):
            self.assertNotEqual(C.valid(plan([bad]), self.book, self.numeric, set()), "", bad)

    def test_exceptions_take_cases_out(self):
        wide = C.replay(plan([[col("Receipt", "=", "No")]]), self.cases, {})
        less = C.replay(plan([[col("Receipt", "=", "No")]], [[col("Department", "=", "Sales")]]), self.cases, {})
        for c, a, b in zip(self.cases, wide, less):
            self.assertEqual(b, C.NOT_COVERED if c["fields"]["Department"] == "Sales" else a)

    def test_new_facts_only_compare_the_period_that_was_read(self):
        p = plan([[col("Category", "=", "Taxi"), fact("late")]], new=["late"])
        cases = [dict(c, text="x" * 100) for c in self.cases]
        near = [c for c in cases if C.worth_reading(p, c)]
        self.assertTrue(near and all(c["fields"]["Category"] == "Taxi" for c in near))
        newest = sorted(near, key=lambda c: (c["when"], c["id"]))[-20:]
        read = {c["id"]: ({"late"}, set()) if i % 2 else (set(), {"late"}) for i, c in enumerate(newest)}
        with mock.patch.object(C, "READ_NEWEST", 20):
            states = C.replay(p, cases, read)
        self.assertEqual(sum(s in (C.SAME, C.DIFFERENT) for s in states), 10)
        self.assertEqual(states.count(C.UNKNOWN), 0)
        start = (newest[0]["when"], newest[0]["id"])
        for c, s in zip(self.cases, states):
            self.assertEqual(s == C.NOT_READ, (c["when"], c["id"]) < start)

    def test_only_cases_a_reading_can_settle_are_read(self):
        p = plan([[fact("young"), fact("late")]], new=["late"])
        known = [
            dict(c, text="x" * 100, yes={"young"} if i % 9 == 0 else set(), no={"young"} if i % 9 == 1 else set()) for i, c in enumerate(self.cases)
        ]
        near = [c for c in known if C.worth_reading(p, c)]
        self.assertTrue(near and all("young" in c["yes"] for c in near))
        states = C.replay(p, known, {c["id"]: ({"late"}, set()) for c in near})
        self.assertEqual(states.count(C.NOT_READ), 0)
        self.assertEqual(sum(s in (C.SAME, C.DIFFERENT) for s in states), len(near))

    def test_a_column_only_settles_a_fact_when_it_always_agrees(self):
        cases = [dict(c, yes={"young"} if i % 5 == 0 and c["fields"]["Department"] != "Sales" else set()) for i, c in enumerate(self.cases)]
        cases = [dict(c, no=set() if c["yes"] else {"young"}) for c in cases]
        blank = {c["id"] for i, c in enumerate(cases) if i % 7 == 0}
        cases = [dict(c, yes=set(), no=set()) if c["id"] in blank else c for c in cases]
        got, notes = C.settle(plan([[fact("young")]]), self.book, cases)
        self.assertEqual({(n["column"], n["value"], n["answer"]) for n in notes}, {("Department", "Sales", "No")})
        for c in got:
            if c["id"] in blank:
                self.assertEqual("young" in c["no"], c["fields"]["Department"] == "Sales")

    def test_a_plan_from_the_model_is_checked_and_asked_again(self):
        replies = [plan([[col("Colour", "=", "Red")]]), plan([[col("Receipt", "=", "No")]])]
        with mock.patch.object(llm, "ready", lambda: "cli"), mock.patch.object(llm, "call", lambda *a, **k: replies.pop(0)):
            got = C.test("Pay every claim that has no receipt", self.book, P.about(PID)["cfg"], self.cases, lambda *a: None)
        self.assertEqual((replies, got["when"]), ([], [["Receipt is No"]]))


class FileChecks(unittest.TestCase):
    def test_scores_equal_the_accuracy_test(self):
        b, cases = P.book(PID), P.cases(PID)
        held = [i for i, c in enumerate(b["cases"]) if c[3] == 2]
        for i, p in zip(held, b["probs"]):
            got, _ = check.score(b["scorer"], {"fields": cases[i]["fields"], "facts": {"yes": [], "no": []}})
            self.assertAlmostEqual(got, p, delta=0.0006)

    def test_a_new_file_is_read_like_the_first(self):
        raw = (ROOT / "web/practice/claims.csv").read_bytes().splitlines()
        a = P.about(PID)
        cases = F.new_cases(F.table(b"\n".join(raw[:201])), a["map"], a["edges"])
        for c in cases:
            c["text"] = ""
        got = check.check(cases, P.book(PID), a["cfg"], lambda *x: None)
        self.assertEqual((len(got["lines"]), got["unseen"]), (200, {}))
        for x in got["lines"]:
            self.assertTrue(set(x["broke"]) <= set(x["rules"]))
            self.assertTrue(all(P.book(PID)["rules"][i]["win"] != x["won"] for i in x["broke"]))


class Reasons(unittest.TestCase):
    def project(self, linked):
        rng, cases = random.Random(3), []
        for i in range(400):
            broke = i % 4 == 0
            urgent = rng.random() < ((0.9 if broke else 0.1) if linked else 0.5)
            cases.append(
                {
                    "id": str(i),
                    "won": not broke,
                    "text": "",
                    "yes": set(),
                    "no": set(),
                    "fields": {"Kind": "A", "Urgent": "Yes" if urgent else "No", "Desk": rng.choice("PQR")},
                }
            )
        rule = {"win": True, "conds": ["Kind=A"], "cases": list(range(400))}
        with mock.patch.object(llm, "ready", lambda: None):
            return exceptions.explain(rule, {"questions": []}, {}, cases, lambda *a: None)["reasons"]

    def test_a_real_reason_is_found_and_chance_is_not(self):
        self.assertIn("Urgent: Yes", [r["text"] for r in self.project(True)])
        self.assertEqual(self.project(False), [])


class Records(unittest.TestCase):
    def test_reviews_and_statuses_are_kept_and_logged(self):
        P.review(PID, 0, "write", " M. Oduya ", "Add in March")
        self.assertEqual(P.reviews(PID)[P.key(P.book(PID)["rules"][0])]["owner"], "M. Oduya")
        item = P.save(PID, "changes", {"text": "Pay small claims", "states": [1, 2, 2, 0]})
        P.settle(PID, item, "Approved", "M. Oduya")
        row = P.changes(PID)[0]
        self.assertEqual((row["status"], row["covered"], row["different"]), ("Approved", 3, 2))
        P.remove(PID, "changes", item)
        self.assertEqual([x["what"] for x in P.activity(PID)][:3], ["Change deleted", "Change marked: Approved", "Rule marked: Add to the rule book"])

    def test_bad_input_is_refused(self):
        for act in (
            lambda: P.review(PID, 99, "keep"),
            lambda: P.review(PID, 0, "maybe"),
            lambda: P.settle(PID, "0" * 12, "Approved"),
            lambda: P.book("f" * 12),
            lambda: P.delete("california"),
            lambda: P.rename(PID, "  "),
        ):
            with self.assertRaises(F.Bad):
                act()

    def test_a_description_only_fills_in_what_exists(self):
        reply = {"columns": {"Department": "Sales", "Category": "Yacht", "Colour": "Red", "Amount": "12"}, "yes": ["made_up"], "no": []}
        a = P.about(PID)
        with mock.patch.object(llm, "ready", lambda: "cli"), mock.patch.object(llm, "call", lambda *x, **k: reply):
            got = describe.fill("A sales person claimed 12 pounds.", P.book(PID), a["cfg"], a["edges"], C.ranges(P.cases(PID)))
        self.assertEqual((set(got["fields"]), got["yes"]), ({"Department", "Amount"}, []))


if __name__ == "__main__":
    unittest.main()
