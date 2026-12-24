"""Make the practice file: an invented company whose staff follow habits its policy never mentions.
We know every habit because we planted them, so we can check what the method finds and what it makes up."""

import csv
import datetime
import json
import pathlib
import random
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
R = random.Random(int(sys.argv[1]) if len(sys.argv) > 1 else 41)
OUT = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "web/practice"
OUT.mkdir(parents=True, exist_ok=True)
POLICY = """Marlbeck Freight: expenses policy

1. Every claim must have a receipt attached. Claims without a receipt will not be paid.
2. Claims must be sent in within 90 days of the money being spent.
3. Meals with clients are paid up to 60 pounds a head.
4. Home office equipment needs a manager's approval before it is bought. Without that approval it will not be paid.
5. Travel should be by the cheapest reasonable means. Taxis may be used where public transport is not practical.
6. Training is paid where it helps the person do their job.
"""
PLANTED = [
    {"name": "Small claims are paid with no receipt", "policy": "against", "facts": ["Receipt=No", "Amount=low"], "win": True},
    {"name": "Claims over 60 days old are refused", "policy": "against", "facts": ["Days since spend=high"], "win": False},
    {"name": "Late-night taxis are paid", "policy": "silent", "facts": ["Category=Taxi", "text:late at night"], "win": True},
    {"name": "Warehouse training is refused", "policy": "against", "facts": ["Department=Warehouse", "Category=Training"], "win": False},
    {
        "name": "Naming the customer gets a client meal paid",
        "policy": "silent",
        "facts": ["Category=Client meal", "text:customer named"],
        "win": True,
    },
    {
        "name": "Home office equipment without approval is refused",
        "policy": "written",
        "facts": ["Category=Home office", "Approved before=No"],
        "win": False,
    },
]
CUST = ["Orrin Vale Foods", "Tidewell Paper", "Cask and Fennel", "Brackwater Tiles", "Hollin Moor Dairy", "Pellworth Glass"]
TOWN = ["the Eastgate depot", "the port office", "the north yard", "the training centre", "head office"]


def note(cat, late, named, lost):
    c, t = R.choice(CUST), R.choice(TOWN)
    s = []
    if cat == "Taxi":
        s.append(R.choice([f"Taxi from {t} to the station.", f"Cab between {t} and my hotel.", f"Taxi back from {t} with two boxes of samples."]))
        s.append(
            R.choice(
                [
                    "It was just before midnight and the last train had gone.",
                    "This was at 11.40 at night after the unloading overran.",
                    "We finished after 11pm and nothing else was running.",
                ]
            )
            if late
            else R.choice(
                [
                    "This was mid-morning between two site visits.",
                    "It was about 2pm and I was running behind.",
                    "I took it straight after lunch to save time.",
                ]
            )
        )
    elif cat == "Client meal":
        s.append(R.choice(["Dinner after the quarterly review.", "Lunch to talk through next year's routes.", "Meal following the site visit."]))
        s.append(
            R.choice([f"The guests were from {c}.", f"I was hosting two buyers from {c}.", f"This was with the {c} team."])
            if named
            else R.choice(["There were three of us at the table.", "It was with a client.", "Two guests came along."])
        )
    elif cat == "Training":
        s.append(
            R.choice(
                [f"One-day course at {t}.", "Online course, finished last week.", "Fee for the forklift refresher.", "Fee for a spreadsheet course."]
            )
        )
        s.append(R.choice(["The certificate is on file.", "It ran from nine until four.", "Two colleagues went as well."]))
    elif cat == "Home office":
        s.append(R.choice(["Second monitor for home working.", "Desk chair for the spare room.", "Keyboard and stand for home."]))
        s.append(R.choice(["The old one had stopped working.", "I work from home three days a week.", "It was in the sale."]))
    else:
        s.append(R.choice([f"Return ticket to {t}.", f"Two nights near {t}.", "Off-peak return."]))
        s.append(R.choice(["Booked the week before.", "It was the cheapest fare that day.", "I travelled with a colleague."]))
    s.append(
        R.choice(["Sorry, the receipt went missing in the move.", "I could not find the paper copy.", ""])
        if lost
        else R.choice(["All the details are attached.", "Please charge this to the usual code.", "Let me know if anything else is needed.", ""])
    )
    return " ".join(x for x in s if x)


rows, day0 = [], datetime.date(2023, 7, 3)
for i in range(3600):
    d = day0 + datetime.timedelta(days=int(i * 1080 / 3600) + R.randint(0, 5))
    dep = R.choices(["Sales", "Warehouse", "Finance", "Drivers", "IT"], [30, 25, 12, 22, 11])[0]
    cat = R.choices(["Taxi", "Client meal", "Training", "Home office", "Travel"], [22, 22, 18, 16, 22])[0]
    amt = round(min(900, max(4, R.lognormvariate(3.9, 0.9))), 2)
    rec = R.random() < 0.7
    days = min(140, int(R.expovariate(1 / 32)))
    pre = R.random() < 0.5
    late, named = R.random() < 0.45, R.random() < 0.5
    p = 0.56
    if not rec:
        p = 0.30
    if cat == "Taxi":
        p += 0.18 if late else -0.12
    if not rec and amt < 25:
        p = 0.93
    if cat == "Taxi" and late:
        p = 0.92
    if cat == "Client meal":
        p = 0.91 if named else 0.38
    if cat == "Training" and dep == "Warehouse":
        p = 0.07
    if cat == "Home office" and not pre:
        p = 0.06
    if days > 60:
        p = 0.06
    rows.append(
        {
            "Claim": f"EX-{10231 + i}",
            "Sent in": d.isoformat(),
            "Department": dep,
            "Category": cat,
            "Amount": f"{amt:.2f}",
            "Receipt": "Yes" if rec else "No",
            "Days since spend": days,
            "Approved before": "Yes" if pre else "No",
            "Note": note(cat, late, named, not rec),
            "Decision": "Paid" if R.random() < p else "Refused",
        }
    )
with (OUT / "claims.csv").open("w", newline="") as f:
    w = csv.DictWriter(f, rows[0].keys())
    w.writeheader()
    w.writerows(rows)
(OUT / "policy.txt").write_text(POLICY)
(ROOT / "tests/planted.json").write_text(json.dumps(PLANTED, indent=1))
print(len(rows), sum(r["Decision"] == "Paid" for r in rows) / len(rows))
print(rows[5])
