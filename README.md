# Unwritten

Reads an organisation's past decisions, writes down the rules people actually follow, and tests them on decisions it has never seen. Then it compares each rule with the official rule book.

![Decision map: 8,062 rulings drawn as lines from the kind of condition, through the strongest rule that applies, to the result](docs/map.png)

The supplied project is California's published Independent Medical Reviews, 2001 to 2026: 42,692 rulings by outside doctors on treatment a health insurer refused.

## Run it

Python 3.11 or later and [uv](https://docs.astral.sh/uv/).

```bash
git clone https://github.com/mzthzw/unwritten.git
cd unwritten
uv run python -m unwritten.server     # http://localhost:8737
```

The supplied project works without a language model. New projects made without one use the columns only.

To test policy changes, read written cases or word new rules, sign in first. A signed-in Claude Code is used if there is one. Otherwise:

```
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

## What it does

- **Decision map.** Every decision as one line, from the kind of case, through the strongest rule that applies, to the result. Pick a rule, a kind of case or a period and everything else follows.
- **Rules.** Each rule with how often it was followed when it was found, in the next period and on the held-back decisions, year by year, and where it breaks.
- **Decisions.** Search and filter every past decision, and read any of them beside the rules it followed or broke.
- **Rule book.** The official text with each rule beside the passage it bears on: in the rule book, partly, contradicted, or not there at all. Quotes are checked word for word against the text.
- **Similar pairs.** Near-identical cases with opposite results, with the differing words marked.
- **Changes.** Type a policy change in plain English. It becomes exact conditions, is applied to past decisions, and shows which results would have been different. It can then draft the clause and have a second reader apply only that clause to real cases.
- **Exceptions.** For a rule people sometimes break, looks for what the exceptions share, and tests each reason on cases it was not picked from.
- **Check a case, check a file.** The usual result for a new case, or for a whole file, with the rules each line breaks.
- **Reviews, log, report.** Keep, adopt or stop each rule, with an owner and a note. The report prints or saves as a PDF.

![A policy change tried on 800 rulings: 325 would be for the insurer instead of for the patient](docs/change.png)

| Fifteen rules and how each held up | One rule: its logic, its years, where it breaks |
|---|---|
| ![Table of fifteen rules with their results on old, next and held-back rulings](docs/rules.png) | ![Rule 2 with its conditions, a chart by year and the rulings it covers](docs/rule.png) |
| **Similar cases, opposite results** | **How often the rules were right** |
| ![Two near-identical rulings side by side with the differing words marked](docs/pairs.png) | ![76% of held-back rulings called correctly, compared with other methods](docs/accuracy.png) |

New projects need a CSV with one decision per line: a result, a date and what was known. At least 300 lines.

## How it works

1. The newest decisions are set aside and their results sealed.
2. Similar older cases with opposite results are paired. The pairs suggest what to look for.
3. A model reads each written case and answers those questions. Sentences that state the result are removed first.
4. Combinations of one to three facts are tested against what is normal for that kind of case, corrected for the number tried, and must hold again in a later period.
5. The surviving rules are fixed and fingerprinted. Only then are the sealed results opened, once.

The rules are found by statistics, not by the model. The model reads, words and compares.

## Results

California rulings, tested once on 24 December 2026 on the 3,262 rulings from 2025 on.

| Method | Called correctly |
|---|---|
| Same answer every time | 72.0% |
| Kind of case only | 72.2% |
| **The 15 rules** | **76.1%** (95% range 74.6 to 77.6) |
| Machine learning on every fact, no readable rules | 80.4% |

When the rules were at least 80% sure (1,283 rulings) they were right 93.1% of the time.

Of the 15 rules, 13 held on the new rulings, one did not, and one had too few cases to test. Six are nowhere in the 1999 act.

On 30 made-up companies with 120 planted habits, it found 110, plus 11 rules nobody planted. With the results shuffled it found none. `tests/bench.py` repeats this.

## Limits

- 76% against 72% is a real gain and a small one. The rules are useful where they are sure, and say little elsewhere.
- The facts are as each reviewer wrote them after deciding. Verdict wording is removed, but the choice of what to mention can still lean towards the result. Adding a false verdict to 192 cases changed about 4% of the answers.
- The rule book is Assembly Bill 55 (1999), the act that set up these reviews. Later amendments and other laws are not compared. "Not in the rule book" means not in that act.
- For a policy change, facts nobody recorded are read from the text of up to 800 cases. Anything the text does not mention counts as a no.
- A rule describes what happened. It does not show why, or that it was right.
- Not medical or legal advice.

## Data and privacy

The program runs on your computer and keeps projects in `runs/`. When a model is used, written cases and the rule book are sent to your own model account.

`python -m unittest discover tests` runs the tests, with no model and no network.

## Credits

- Rulings: California Department of Managed Health Care, [Independent Medical Review determinations](https://data.chhs.ca.gov/dataset/b79b3447-4c10-4ae6-84e2-1076f83bb24e), CC BY. The wording of some categories was shortened.
- Typefaces: Source Sans 3 and Source Serif 4, SIL Open Font License.
- The example company, its claims and its policy are invented.
- Related work: Trace2Policy (arXiv 2606.10457) also draws policies out of recorded decisions.
