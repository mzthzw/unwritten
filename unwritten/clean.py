"""Remove anything in a decision that states or hints at the result, leaving the case facts."""

import re

SECTION = re.compile(r"(Nature of Statutory Criteria/Case Summary|Findings|Final Result|Credentials/Qualifications)\s*:", re.I)
# Sentences that state the result. Facts and background stay; the reader is separately tested for being swayed.
VERDICT = re.compile(
    r"medically (?:necessary|indicated|appropriate|unnecessary|warranted)|medical necessity|\b(?:up|over)(?:held|hold|turn\w*)\b|\bdenial\b|"
    r"more (?:beneficial|effective)|likely to be|superior (?:to|over)|standard therap|at issue|in this clinical (?:setting|scenario|situation)|"
    r"^(?:therefore|thus|as such|hence|accordingly|consequently|in (?:summary|conclusion|sum)|overall|for (?:these|this) reasons?|based (?:up)?on (?:the|this))\b|"
    r"\b(?:is|are|was|were) (?:not )?(?:clinically )?(?:indicated|warranted|justified|supported|appropriate|reasonable|necessary)\b|"
    r"experimental|investigational",
    re.I,
)
SPLIT = re.compile(r"(?<=[.!?])\s+(?=[A-Z])")


def split_vote(t):
    return bool(re.search(r"\b(?:two|one) of (?:the )?three\b", t, re.I))


def facts_only(t):
    t = re.split(r"(?:Final Result|Credentials/Qualifications)\s*:", t, flags=re.I)[0]
    t = SECTION.sub(" ", t)
    t = re.sub(r"The (?:physician )?reviewers? (?:found|determined) that (?=(?:a|an|the) (?:patient|enrollee|parent|\d))", "", t)
    kept = [s.strip() for s in SPLIT.split(re.sub(r"\s+", " ", t)) if s.strip() and not VERDICT.search(s)]
    return " ".join(kept)
