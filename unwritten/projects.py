"""Projects on disk: the list, the decisions made about each rule, and past file checks."""

import datetime
import json
import pathlib
import shutil
import threading
import uuid

from . import california
from .files import Bad

ROOT = pathlib.Path(__file__).resolve().parents[1]
WEB, RUNS = ROOT / "web", ROOT / "runs"
SAMPLE = "california"
CHOICES = ("", "keep", "write", "stop")
NAMES = {"": "To review", "keep": "Keep as it is", "write": "Add to the rule book", "stop": "Stop doing this"}
STATUS = ("Draft", "Proposed", "Approved", "Rejected")
lock, cached = threading.RLock(), {}


def now():
    return datetime.datetime.now().isoformat(timespec="seconds")


def home(pid):
    """Where a project's results are. The sample ships with the program."""
    return WEB / "data" if pid == SAMPLE else RUNS / pid


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_suffix(".part")
    part.write_text(json.dumps(data))
    part.replace(path)


def load(path, default):
    return json.loads(path.read_text()) if path.is_file() else default


def book(pid):
    path = home(pid) / "book.json"
    if not path.is_file():
        raise Bad("That project was not found.")
    stamp = path.stat().st_mtime_ns
    if cached.get(pid, (0,))[0] != stamp:
        cached[pid] = (stamp, json.loads(path.read_text()))
    return cached[pid][1]


def cases(pid):
    """Every decision in a project with its text and recorded facts, in the order the pages number them."""
    b = book(pid)
    stamp = (home(pid) / "book.json").stat().st_mtime_ns
    if cached.get((pid, "cases"), (0,))[0] == stamp:
        return cached[pid, "cases"][1]
    numbers, out = load(home(pid) / "numbers.json", {}), []
    for s in range(0, len(b["cases"]), b["shard"]):
        out += load(home(pid) / f"cases-{s // b['shard']}.json", [])
    names, vocab = b["names"], b["vocab"]
    for c, (cid, when, won, _, cols) in zip(out, b["cases"]):
        fields = {n: vocab[n][v] for n, v in zip(names, cols)}
        c.update(id=cid, when=when, won=bool(won), fields=fields, yes=set(c["yes"]), no=set(c["no"]), numbers=numbers.get(cid, {}))
    cached[pid, "cases"] = (stamp, out)
    return out


def law(pid):
    if pid == SAMPLE:
        return california.law()
    path = RUNS / pid / "law.txt"
    return path.read_text() if path.is_file() else ""


def about(pid):
    """The settings a project was made with. Later files are read the same way."""
    if pid == SAMPLE:
        return {"id": pid, "map": california.MAP, "edges": {}, "cfg": california.CFG}
    return load(RUNS / pid / "about.json", {})


def summary(pid):
    b, a = book(pid), about(pid)
    marks = reviews(pid)
    status = [r["law"]["status"] for r in b["rules"]]
    dates = sorted(c[1] for c in b["cases"] if c[1]) or [b["seal"]["from"], b["seal"]["to"]]
    return {
        "id": pid, "title": a.get("title") or b["title"], "sample": pid == SAMPLE, "created": a.get("created", ""),
        "cases": len(b["cases"]), "from": dates[0], "to": dates[-1], "rules": len(b["rules"]),
        "outside": sum(s in ("silent", "against") for s in status) if any(s != "unchecked" for s in status) else None,
        "open": sum(not marks.get(key(r), {}).get("decision") for r in b["rules"]), "right": b["exam"]["rules"]["right"],
    }  # fmt: skip


def every():
    made = sorted(RUNS.glob("*/about.json"), key=lambda f: -f.stat().st_mtime)
    ids = [f.parent.name for f in made] + [SAMPLE]
    return [summary(i) for i in ids if (home(i) / "book.json").is_file()]


def log(pid, what, about="", to=""):
    """One line per thing done in a project, newest last. Nothing is ever changed or removed from it."""
    with lock:
        (RUNS / pid).mkdir(parents=True, exist_ok=True)
        with open(RUNS / pid / "activity.jsonl", "a") as f:
            f.write(json.dumps({"at": now(), "what": what, "about": str(about)[:300], "to": to}) + "\n")


def activity(pid):
    path = RUNS / pid / "activity.jsonl"
    return [json.loads(x) for x in path.read_text().splitlines()][::-1] if path.is_file() else []


def rename(pid, title):
    title = " ".join(str(title).split())[:80]
    if pid == SAMPLE:
        raise Bad("The sample project cannot be renamed.")
    if not title:
        raise Bad("Enter a name.")
    book(pid)
    with lock:
        write(RUNS / pid / "about.json", dict(about(pid), title=title))
    log(pid, "Project renamed", title)


def delete(pid):
    if pid == SAMPLE:
        raise Bad("The sample project cannot be deleted.")
    book(pid)
    with lock:
        shutil.rmtree(RUNS / pid)
        cached.pop(pid, None)
        cached.pop((pid, "cases"), None)


def key(rule):
    return " & ".join(rule["conds"])


def reviews(pid):
    return load(RUNS / pid / "reviews.json", {})


def review(pid, n, decision, owner="", note=""):
    rules = book(pid)["rules"]
    if not isinstance(n, int) or not 0 <= n < len(rules):
        raise Bad("That rule was not found.")
    if decision not in CHOICES:
        raise Bad("Choose one of the listed decisions.")
    with lock:
        marks = reviews(pid)
        marks[key(rules[n])] = {"decision": decision, "owner": str(owner).strip()[:80], "note": str(note).strip()[:1000], "at": now()}
        write(RUNS / pid / "reviews.json", marks)
    log(pid, f"Rule marked: {NAMES[decision]}", rules[n]["text"], f"rule/{n + 1}")
    return marks


def settle(pid, item, status, owner="", note=""):
    """Record where a proposed change has got to."""
    if status not in STATUS:
        raise Bad("Choose one of the listed statuses.")
    c = one(pid, "changes", item)
    with lock:
        write(RUNS / pid / "changes" / f"{item}.json", {**c, "status": status, "owner": str(owner).strip()[:80], "note": str(note).strip()[:1000]})
    log(pid, f"Change marked: {status}", c["text"], f"change/{item}")
    return {}


def save(pid, kind, data, item=None):
    """Keep one file check, tested change or explanation with its project."""
    item = item or uuid.uuid4().hex[:12]
    with lock:
        write(RUNS / pid / kind / f"{item}.json", {"id": item, "created": now(), **data})
    return item


def one(pid, kind, item):
    found = load(RUNS / pid / kind / f"{item}.json", None)
    if found is None:
        raise Bad("That was not found. It may have been deleted.")
    return found


def saved(pid, kind, line):
    all_ = [json.loads(f.read_text()) for f in (RUNS / pid / kind).glob("*.json")]
    return [{"id": x["id"], "created": x["created"], **line(x)} for x in sorted(all_, key=lambda x: x["created"], reverse=True)]


def checks(pid):
    return saved(pid, "checks", lambda x: {"name": x["name"], "lines": len(x["lines"]), "broke": sum(bool(c["broke"]) for c in x["lines"])})


def changes(pid):
    return saved(
        pid,
        "changes",
        lambda x: {
            "text": x["text"],
            "covered": sum(s in (1, 2) for s in x["states"]),
            "different": x["states"].count(2),
            "clause": bool(x.get("draft")),
            "status": x.get("status", "Draft"),
            "owner": x.get("owner", ""),
        },
    )


def remove(pid, kind, item):
    old = one(pid, kind, item)
    log(pid, "File check deleted" if kind == "checks" else "Change deleted", old.get("name") or old.get("text"))
    (RUNS / pid / kind / f"{item}.json").unlink()


def reasons(pid):
    """What was found about each rule's exceptions, by rule."""
    return load(RUNS / pid / "reasons.json", {})


def explained(pid, n, result):
    with lock:
        write(RUNS / pid / "reasons.json", {**reasons(pid), key(book(pid)["rules"][n]): {**result, "at": now()}})
    return n
