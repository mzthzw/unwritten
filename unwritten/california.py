"""The worked example: California's published Independent Medical Reviews, 2001 to 2026.

When a health plan refuses a treatment, the patient can appeal to outside doctors. Every ruling is published without names.
Source: California Department of Managed Health Care, via data.chhs.ca.gov (CC BY).
"""

import csv
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parents[1]
URL = "https://data.chhs.ca.gov/dataset/b79b3447-4c10-4ae6-84e2-1076f83bb24e/resource/3340c5d7-4054-4d03-90e0-5f44290ed095/download/independent-medical-review-imr-determinations-trends.csv"
LAW_URL = "https://www.leginfo.ca.gov/pub/99-00/bill/asm/ab_0051-0100/ab_55_bill_19990928_chaptered.pdf"
CFG = {
    "title": "California health insurance appeals",
    "domain": "insurance appeal cases",
    "won": "for the patient",
    "lost": "for the insurer",
    "unit": "ruling",
    "units": "rulings",
    "cuts": ["2024", "2025"],
    "groups": [["Treatment type"], ["Treatment", "Condition type"], ["Condition", "Treatment"]],
    "names": {},
    "lead": ["Age", "Age"],
    "min_text": 250,
    "max_questions": 44,
    "read_find": 3200,
    "read_choose": 1600,
    "law_name": "Assembly Bill 55 (1999), the act that set up these reviews",
    "source": "California Department of Managed Health Care, Independent Medical Review determinations, data.chhs.ca.gov",
}
F = {
    "DiagnosisCategory": "Condition type",
    "DiagnosisSubCategory": "Condition",
    "TreatmentCategory": "Treatment type",
    "TreatmentSubCategory": "Treatment",
    "Type": "Ground for refusal",
    "AgeRange": "Age",
    "IMRType": "Speed",
    "PatientGender": "Sex",
}
SPELL = {
    "RTC": "Residential treatment",
    "RTC/ Admit": "Residential treatment admission",
    "DME": "Medical equipment",
    "Diag Imag & Screen": "Scans and tests",
    "CNS/ Neuromusc Dis": "Brain, nerve and muscle",
    "Orth/Musculoskeletal": "Bones, joints and muscles",
    "Viscosupp Injection": "Gel injection for a joint",
    "Anti-virals": "Antiviral drug",
    "Autism-PDD-NOS": "Autism",
    "Appld Behav Analysis": "Behaviour therapy (ABA)",
    "ETOH Abuse/ Addict": "Alcohol addiction",
    "Lab Work": "Lab test",
    "Genetic/Genomic Test": "Genetic test",
    "Reconstr/Plast Proc": "Reconstructive surgery",
    "Orthopedic Proc": "Bone and joint surgery",
    "Gen Surg Proc": "General surgery",
    "Cardiac/Circ Problem": "Heart and circulation",
    "Digestive System/ GI": "Digestive system",
    "Proton Beam": "Proton beam therapy",
    "Artificial Disc Repl": "Artificial disc",
    "Vertebral Disc Prob": "Spinal disc problem",
    "Knee Problem/Pain": "Knee pain",
    "Intensive Outpt Prog": "Intensive day programme",
    "Female Breast Dis": "Breast condition",
    "OON Referral": "Referral outside the network",
    "Rehab/ Svc - Outpt": "Outpatient rehab",
    "Weight Control": "Weight-loss drug or programme",
    "Pharmacy": "Prescription drug",
    "Radiofreq Ablat": "Nerve-burning procedure",
    "Hormones": "Hormone treatment",
    "Endocrine/Metabolic": "Hormones and metabolism",
    "GERD & Relate Dis": "Acid reflux",
    "Experimental/Investigational": "Called experimental",
    "Medical Necessity": "Called not medically necessary",
    "Cancer Care": "Cancer treatment",
    "Arthritis Rx": "Arthritis drug",
    "Migraine Rx": "Migraine drug",
    "Drug Rehab Program": "Drug rehab programme",
    "Diabetic Medication": "Diabetes drug",
}


def load():
    csv.field_size_limit(10**9)
    out = []
    for r in csv.DictReader((ROOT / "data/raw/imr.csv").open(encoding="utf-8-sig", errors="replace")):
        f = {n: SPELL.get((r[k] or "").strip(), (r[k] or "").strip()) for k, n in F.items()}
        out.append(
            {
                "id": r["ReferenceID"].strip(),
                "when": r["ReportYear"].strip(),
                "won": r["Determination"].startswith("Overturned"),
                "fields": f,
                "text": r["Findings"].strip(),
            }
        )
    return out


SAVED = ROOT / "data/california"


def saved():
    """The questions, and what the blind reader answered, kept with the code so the book can be rebuilt without a model."""
    Q = json.loads((SAVED / "questions.json").read_text())
    name = [q["id"] for q in Q]
    return Q, {i: {"yes": [name[k] for k in y], "no": [name[k] for k in n]} for i, (y, n) in json.loads((SAVED / "facts.json").read_text()).items()}


def save(Q, facts):
    at = {q["id"]: k for k, q in enumerate(Q)}
    (SAVED / "facts.json").write_text(
        json.dumps({i: [[at[a] for a in v["yes"]], [at[a] for a in v["no"]]] for i, v in facts.items()}, separators=(",", ":"))
    )


def law():
    """The health half of the act. Its second half repeats the same text for insurers under another department."""
    t = (ROOT / "data/rulebook/ab55-1999.txt").read_text()
    t = t[t.index("1374.30.") :]
    t = t[: t.index("\nSEC.")]
    return re.sub(r"\n\s*(?:Ch\. 533\s*[—-].*|\d{2,3})\s*(?=\n)", "", t)


THREE = re.compile(
    r"\ball three (?:physician )?reviewers|\bthree (?:of (?:the )?three )?(?:physician )?reviewers|\btwo of (?:the )?three\b|\bthree physicians?\b",
    re.I,
)
SAID = r"(?:found|determined|concluded|felt|agreed|disagreed|dissented|stated)"
SPLIT = re.compile(
    rf"\btwo (?:of (?:the )?three )?(?:physician )?reviewers? {SAID}|\b(?:one|the third|the other|the remaining|the dissenting) (?:physician )?reviewer {SAID}|\btwo of (?:the )?three\b",
    re.I,
)
AGREED = re.compile(rf"\b(?:all )?three (?:of (?:the )?three )?(?:physician )?reviewers? {SAID}|unanimous", re.I)


def panel_split(cases):
    """Three doctors decide each 'experimental' case. How often does the write-up say one of them disagreed?
    Counts only rulings that name a panel of three and say how it voted. Rulings that do not say are left out."""
    split = agreed = 0
    for c in cases:
        if c["fields"]["Ground for refusal"] != "Called experimental" or int(c["when"]) < 2015:
            continue
        t = re.split(r"Credentials/Qualifications\s*:", re.sub(r"\s+", " ", c["text"]))
        if not THREE.search(" ".join(t)):
            continue
        if SPLIT.search(t[0]):
            split += 1
        elif AGREED.search(t[0]):
            agreed += 1
    return {"panels": split + agreed, "split": split, "from": 2015, "to": max(int(c["when"]) for c in cases)}


# How the state's own file is laid out, so a newer copy of it can be checked against the finished project.
MAP = {
    "outcome": "Determination",
    "date": "ReportYear",
    "text": "Findings",
    "id": "ReferenceID",
    "won": ["Overturned Decision of Health Plan"],
    "fields": list(F),
    "columns": F,
    "spell": SPELL,
}
