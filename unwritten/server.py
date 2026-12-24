"""python -m unwritten.server [port]     then open http://localhost:8737

Serves the pages and runs the method on files you add. It only answers this computer. Files stay here, except that
case summaries and the rule book go to the language model you are signed in to, if there is one.
"""

import http.server
import json
import re
import sys
import threading
import traceback
import urllib.parse
import uuid

from . import change, check, describe, exceptions, files, llm, projects as P
from .files import Bad

LIMIT = 80 * 1024 * 1024
JOBS, HELD = {}, {}
PID, HEX = r"(california|[0-9a-f]{12})", r"([0-9a-f]{12})"


def busy():
    """Only one project is made at a time. Smaller jobs can run beside it."""
    return any(j.get("project") and j["stage"] not in ("done", "failed") for j in JOBS.values())


def start(work, jid=None, project=False):
    """Run `work(log)` in the background and keep its progress in JOBS."""
    jid = jid or uuid.uuid4().hex[:12]
    job = JOBS[jid] = {"stage": "split" if project else "start", "at": 0, "project": project}

    def log(stage, at=0.0):
        job.update(stage=stage, at=round(float(at), 3))

    def go():
        try:
            job.update(result=work(log), stage="done", at=1)
        except (Bad, llm.SignedOut) as e:
            job.update(stage="failed", error=str(e))
        except Exception as e:
            traceback.print_exc()
            job.update(stage="failed", error=f"The run stopped: {str(e)[:300]}")

    threading.Thread(target=go, daemon=True).start()
    return {"id": jid}


def make_project(pid, held, m, log):
    from .run import run

    edges = files.band_edges(held["rows"], m)
    cases, dropped = files.to_cases(held["rows"], m, edges)
    fields, n = list(cases[0]["fields"]), len(cases)
    cfg = {
        "title": m["title"], "domain": m.get("domain") or "cases", "won": m.get("won_word") or "yes", "lost": m.get("lost_word") or "no",
        "unit": "decision", "units": "decisions", "groups": files.pick_groups(cases[: int(n * 0.65)], fields), "names": {},
        "min_n": max(20, min(60, n // 60)), "min_check": 12, "max_questions": 28, "read_find": 2400, "read_choose": 800, "read_sealed": 800,
        "source": held["name"], "law_name": held["law_name"],
    }  # fmt: skip
    run(cases, cfg, held["law"], P.RUNS / pid, log, extra={"dropped": dropped})
    P.write(P.RUNS / pid / "numbers.json", {c["id"]: c["numbers"] for c in cases})
    (P.RUNS / pid / "law.txt").write_text(held["law"])
    P.write(P.RUNS / pid / "about.json", {"id": pid, "title": m["title"], "created": P.now(), "map": m, "edges": edges, "cfg": cfg})
    P.log(pid, "Project created", f"{held['name']}, {n:,} decisions")
    return pid


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(P.WEB), **k)

    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header(
            "Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'"
        )
        super().end_headers()

    def give(self, data, code=200):
        body = data if isinstance(data, bytes) else json.dumps(data).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass  # the page moved on

    def ours(self):
        """Only this page, on this computer, may use the program."""
        host = self.headers.get("Host") or ""
        origin = self.headers.get("Origin")
        return host.rsplit(":", 1)[0] in ("localhost", "127.0.0.1") and (not origin or urllib.parse.urlparse(origin).netloc == host)

    def answer(self, routes, *args):
        url = urllib.parse.urlparse(self.path)
        query = dict(urllib.parse.parse_qsl(url.query))
        try:
            if not self.ours():
                return self.give({"error": "Not allowed from another page."}, 403)
            for pattern, act in routes:
                if m := re.fullmatch(pattern, url.path):
                    return self.give(act(*m.groups(), *args, **({"name": query.get("name", "")} if args else {})))
            self.give({"error": "Not found."}, 404)
        except (Bad, llm.SignedOut) as e:
            self.give({"error": str(e)}, 400)
        except Exception as e:
            traceback.print_exc()
            self.give({"error": f"That could not be done: {str(e)[:200]}"}, 500)

    def do_GET(self):
        path = urllib.parse.urlparse(self.path).path
        if path.startswith(("/api/", "/runs/")):
            return self.answer(READ)
        super().do_GET()

    def do_POST(self):
        size = int(self.headers.get("Content-Length") or 0)
        if size > LIMIT:
            self.close_connection = True
            return self.give({"error": "That file is over 80 MB. Split it, or remove columns that are not needed."}, 413)
        self.answer(CHANGE, self.rfile.read(size))


def run_file(pid, name):
    path = P.RUNS / pid / name
    if not path.is_file():
        raise Bad("That project was not found.")
    return path.read_bytes()


def add_file(raw, name):
    rows = files.table(raw)
    seen = files.look(rows)
    jid = uuid.uuid4().hex[:12]
    JOBS[jid], HELD[jid] = {"stage": "waiting", "at": 0}, {"rows": rows, "law": "", "law_name": "", "name": name[:120]}
    for old in list(HELD)[:-4]:
        HELD.pop(old, None)
    return {"id": jid, "model": bool(llm.ready()), **seen}


def held(jid):
    if jid not in HELD:
        raise Bad("Add the decisions file again.")
    return HELD[jid]


def add_policy(jid, raw, name):
    text = files.policy_text(raw)
    held(jid).update(law=text, law_name=name[:120] if len(text.strip()) > 40 else "")
    return {"characters": len(text.strip())}


def begin(jid, raw, name):
    h, m = held(jid), json.loads(raw)
    if busy():
        raise Bad("Another run has not finished. Wait for it to end.")
    m["title"] = " ".join(str(m.get("title", "")).split())[:80]
    if not m["title"]:
        raise Bad("Enter a project name.")
    files.to_cases(h["rows"], m)
    return start(lambda log: make_project(jid, h, m, log), jid, project=True)


def begin_check(pid, raw, name):
    a, b = P.about(pid), P.book(pid)
    if not a.get("map"):
        raise Bad("This project was made with an older version and cannot check files. Create it again.")
    cases = files.new_cases(files.table(raw), a["map"], a.get("edges", {}))

    def work(log):
        item = P.save(pid, "checks", {"name": name[:120], **check.check(cases, b, a["cfg"], log)})
        P.log(pid, "File checked", f"{name[:120]}, {len(cases):,} lines", f"files/{item}")
        return item

    return start(work)


def begin_change(pid, raw, name):
    text, b, cfg = str(json.loads(raw).get("text", "")), P.book(pid), P.about(pid)["cfg"]

    def work(log):
        item = P.save(pid, "changes", change.test(text, b, cfg, P.cases(pid), log))
        P.log(pid, "Change tested", text, f"change/{item}")
        return item

    return start(work)


def begin_draft(pid, item, raw, name):
    c, b, cfg = P.one(pid, "changes", item), P.book(pid), P.about(pid)["cfg"]

    def work(log):
        got = change.draft(c, b, cfg, P.cases(pid), P.law(pid), log)
        P.save(pid, "changes", {**P.one(pid, "changes", item), "draft": got}, item)
        P.log(pid, "Clause written", c["text"], f"change/{item}")
        return item

    return start(work)


def begin_explain(pid, raw, name):
    n, b, cfg = json.loads(raw).get("rule"), P.book(pid), P.about(pid)["cfg"]
    if not isinstance(n, int) or not 0 <= n < len(b["rules"]):
        raise Bad("That rule was not found.")

    def work(log):
        P.explained(pid, n, exceptions.explain(b["rules"][n], b, cfg, P.cases(pid), log))
        P.log(pid, "Exceptions analysed", b["rules"][n]["text"], f"rule/{n + 1}")
        return n

    return start(work)


def fill_in(pid, raw, name):
    b, a = P.book(pid), P.about(pid)
    numeric = change.ranges(P.cases(pid)) if a.get("edges") else {}
    return describe.fill(str(json.loads(raw).get("text", "")), b, a["cfg"], a.get("edges", {}), numeric)


def save_review(pid, raw, name):
    d = json.loads(raw)
    return P.review(pid, d.get("rule"), d.get("decision", ""), d.get("owner", ""), d.get("note", ""))


def save_status(pid, item, raw, name):
    d = json.loads(raw)
    return P.settle(pid, item, d.get("status", ""), d.get("owner", ""), d.get("note", ""))


READ = [
    (r"/api/projects", lambda: {"model": bool(llm.ready()), "projects": P.every()}),
    (rf"/api/job/{HEX}", lambda j: JOBS.get(j, {"stage": "failed", "error": "That run was not found. The program may have been restarted."})),
    (rf"/api/project/{PID}/reviews", P.reviews),
    (rf"/api/project/{PID}/checks", P.checks),
    (rf"/api/project/{PID}/(checks|changes)/{HEX}", P.one),
    (rf"/api/project/{PID}/changes", P.changes),
    (rf"/api/project/{PID}/reasons", P.reasons),
    (rf"/api/project/{PID}/activity", P.activity),
    (rf"/api/project/{PID}/rulebook", lambda p: {"name": P.book(p)["law_name"], "text": P.law(p)}),
    (rf"/api/project/{PID}/settings", lambda p: {k: v for k, v in P.about(p).items() if k in ("title", "created", "map", "edges")}),
    (rf"/runs/{HEX}/((?:book|cases-\d+)\.json)", run_file),
]
CHANGE = [
    (r"/api/file", add_file),
    (rf"/api/policy/{HEX}", add_policy),
    (rf"/api/run/{HEX}", begin),
    (rf"/api/project/{PID}/rename", lambda p, raw, name: P.rename(p, json.loads(raw).get("title", "")) or {}),
    (rf"/api/project/{PID}/delete", lambda p, raw, name: P.delete(p) or {}),
    (rf"/api/project/{PID}/review", save_review),
    (rf"/api/project/{PID}/check", begin_check),
    (rf"/api/project/{PID}/change", begin_change),
    (rf"/api/project/{PID}/changes/{HEX}/draft", begin_draft),
    (rf"/api/project/{PID}/changes/{HEX}/status", save_status),
    (rf"/api/project/{PID}/explain", begin_explain),
    (rf"/api/project/{PID}/describe", fill_in),
    (rf"/api/project/{PID}/(checks|changes)/{HEX}/delete", lambda p, kind, item, raw, name: P.remove(p, kind, item) or {}),
]


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128  # a page asks for all its parts at once
    daemon_threads = True


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8737
    P.RUNS.mkdir(exist_ok=True)
    try:
        server = Server(("127.0.0.1", port), Handler)
    except OSError:
        sys.exit(f"Port {port} is in use. Choose another: python -m unwritten.server {port + 1}")
    print(f"Unwritten is running at http://localhost:{port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
