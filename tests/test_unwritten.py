"""python -m unittest discover tests     (no model, no network, under a minute)"""

import json
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest
import unittest.mock as mock

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from unwritten import clean, engine as E, files as F, llm, run as R

PRACTICE = ROOT / "web/practice"


def practice_cases():
    rows = F.table((PRACTICE / "claims.csv").read_bytes())
    g = F.look(rows)["guess"]
    cases, _ = F.to_cases(rows, dict(g, won=["Paid"], text=""))
    return cases


def cfg(cases):
    return {
        "title": "t",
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


class WholeRun(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.out = pathlib.Path(tempfile.mkdtemp())
        cls.cases = practice_cases()
        with mock.patch.object(llm, "ready", lambda: None):
            cls.book = R.run(cls.cases, cfg(cls.cases), "", cls.out, lambda *a: None)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.out)

    def test_finds_planted_habits_without_a_model(self):
        got = [set(r["conds"]) for r in self.book["rules"]]
        self.assertIn({"Category=Training", "Department=Warehouse"}, got)
        self.assertIn({"Approved before=No", "Category=Home office"}, got)

    def test_every_case_is_in_one_part_only(self):
        ids = [c[0] for c in self.book["cases"]]
        self.assertEqual(len(ids), len(set(ids)))

    def test_sealed_cases_are_the_newest(self):
        by = {p: [c[1] for c in self.book["cases"] if c[3] == p] for p in (0, 1, 2)}
        self.assertLessEqual(max(by[0]), min(by[1]))
        self.assertLessEqual(max(by[1]), min(by[2]))

    def test_rules_were_frozen_before_scoring(self):
        f = json.loads((self.out / "frozen.json").read_text())
        self.assertEqual(f["rules_sha256"], self.book["exam"]["rules_sha256"])

    @unittest.skipUnless(shutil.which("node"), "node is not installed")
    def test_the_page_scores_cases_exactly_as_the_exam_did(self):
        js = """import {score} from %s; import fs from 'fs'; const d=%s, B=JSON.parse(fs.readFileSync(d+'/book.json')); let worst=0, n=0, k=0;
        B.cases.forEach((c,i)=>{ if(c[3]!==2) return; const s=JSON.parse(fs.readFileSync(d+`/cases-${Math.floor(i/B.shard)}.json`))[i%%B.shard];
          const f=Object.fromEntries(B.names.map((m,j)=>[m,B.vocab[m][c[4][j]]])); worst=Math.max(worst,Math.abs(score(B.scorer,f,s.yes,s.no).p-B.probs[k++])); n++; }); console.log(JSON.stringify({n,worst}));""" % (
            json.dumps((ROOT / "web/score.js").as_uri()),
            json.dumps(str(self.out)),
        )
        r = json.loads(subprocess.run(["node", "--input-type=module", "-e", js], capture_output=True, text=True, check=True).stdout)
        self.assertEqual(r["n"], self.book["exam"]["n"])
        self.assertLess(r["worst"], 0.0006)


class Seal(unittest.TestCase):
    def test_changed_answers_are_refused(self):
        cases, out, real = practice_cases(), pathlib.Path(tempfile.mkdtemp()), E.layers

        def tamper(*a, **k):
            p = out / "sealed-answers.json"
            d = json.loads(p.read_text())
            i = next(iter(d))
            d[i] = not d[i]
            p.write_text(json.dumps(d))
            return real(*a, **k)

        with (
            mock.patch.object(llm, "ready", lambda: None),
            mock.patch.object(E, "layers", tamper),
            self.assertRaisesRegex(RuntimeError, "changed since they were sealed"),
        ):
            R.run(cases, cfg(cases), "", out, lambda *a: None)


class RuleBook(unittest.TestCase):
    rule = {"text": "Late claims are refused.", "when": ["Days: over 50"], "win": False}

    def ask(self, reply):
        with mock.patch.object(llm, "ready", lambda: "cli"), mock.patch.object(llm, "call", lambda *a, **k: {"rules": [dict(reply, n=1)]}):
            return E.compare([dict(self.rule)], "Claims must be sent in\nwithin 90 days.", {"won": "paid", "lost": "refused"})[0]["law"]

    def test_real_quote_is_kept(self):
        self.assertEqual(self.ask({"status": "against", "quote": "must be sent in within 90 days", "note": "x"})["status"], "against")

    def test_invented_quote_is_thrown_away(self):
        g = self.ask({"status": "written", "quote": "Claims over 50 days are refused.", "note": "x"})
        self.assertEqual((g["status"], g["quote"]), ("unchecked", ""))


class Blind(unittest.TestCase):
    def test_verdicts_are_removed_and_facts_stay(self):
        t = clean.facts_only(
            "Findings: The patient tried two drugs. The drug was medically necessary. Therefore, the denial should be overturned. Final Result: Overturned."
        )
        self.assertIn("tried two drugs", t)
        self.assertNotRegex(t, "necessary|overturned|denial")


class BadFiles(unittest.TestCase):
    def test_refusals_are_explained(self):
        for raw in (b"", b"\x00\x01\x02", b"just one line"):
            with self.assertRaises(F.Bad):
                F.look(F.table(raw))
        few = b"date,decision,kind\n" + b"\n".join(b"2024-01-%02d,Paid,a" % (i % 28 + 1) for i in range(40))
        with self.assertRaisesRegex(F.Bad, "40 lines"):
            F.look(F.table(few))


if __name__ == "__main__":
    unittest.main()
