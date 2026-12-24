"""Small cached wrapper round a command-line model. Every call is stored, so a re-run costs nothing."""

import concurrent.futures as cf
import hashlib
import json
import pathlib
import re
import shutil
import subprocess
import tempfile

CACHE = pathlib.Path(__file__).resolve().parents[1] / "data/cache"
CACHE.mkdir(parents=True, exist_ok=True)
EMPTY = tempfile.mkdtemp()
API = {"haiku": "claude-haiku-5-5", "sonnet": "claude-sonnet-5-6", "opus": "claude-opus-5-6"}
_client = None


class SignedOut(RuntimeError):
    """There is a way to reach a model, but nobody is signed in to it."""

    def __init__(self):
        super().__init__("The language model is not signed in. Open Claude Code and type /login, or set up the API, then try again.")


def client():
    """The official library finds a key or a saved sign-in by itself; None means there is neither."""
    global _client
    if _client is None:
        import anthropic

        c = anthropic.Anthropic(timeout=400)
        if c.api_key or c.auth_token or c.credentials:
            _client = c
    return _client


def ready():
    """Which way of reaching a model is available: a signed-in Claude Code, the API, or neither."""
    return "cli" if shutil.which("claude") else "api" if client() else None


def _api(system, prompt, model):
    r = client().messages.create(
        model=API[model],
        max_tokens=16000,
        system=system,
        output_config={"effort": "low" if model == "haiku" else "medium"},
        messages=[{"role": "user", "content": prompt}],
    )
    if r.stop_reason != "end_turn":
        raise RuntimeError(f"the reply stopped early: {r.stop_reason}")
    return "".join(b.text for b in r.content if b.type == "text"), {"modelUsage": {r.model: 1}, "usage": r.usage.model_dump(mode="json")}


def _cli(system, prompt, model):
    p = subprocess.run(
        [
            "claude",
            "-p",
            "--model",
            model,
            "--system-prompt",
            system,
            "--tools",
            "",
            "--strict-mcp-config",
            "--setting-sources",
            "",
            "--no-session-persistence",
            "--output-format",
            "json",
        ]
        + (["--effort", "low"] if model == "haiku" else []),
        input=prompt,
        capture_output=True,
        text=True,
        cwd=EMPTY,
        timeout=400,
    )
    if not p.stdout.strip():
        raise RuntimeError(p.stderr[:200] or "the model gave no reply")
    d = json.loads(p.stdout)
    d = d if isinstance(d, dict) else d[-1]
    if d.get("is_error"):
        if "/login" in str(d.get("result")):
            raise SignedOut
        raise RuntimeError(str(d.get("result"))[:300])
    return d["result"], d


def call(system, prompt, model="haiku", tries=3):
    key = hashlib.sha256(json.dumps([system, prompt, model]).encode()).hexdigest()[:24]
    hit = CACHE / f"{key}.json"
    if hit.exists():
        return json.loads(hit.read_text())["value"]
    err = None
    for _ in range(tries):
        try:
            text, d = (_cli if ready() == "cli" else _api)(system, prompt, model)
            value = json.loads(re.search(r"[\[{].*[\]}]", text, re.S).group(0))
            hit.write_text(
                json.dumps({"value": value, "model": list(d.get("modelUsage", {})), "usage": d.get("usage"), "cost": d.get("total_cost_usd")})
            )
            return value
        except SignedOut:
            raise
        except Exception as e:
            if type(e).__name__ == "AuthenticationError":
                raise SignedOut from e
            err = f"{type(e).__name__}: {str(e)[:200]}"
    raise RuntimeError(err)


def many(jobs, workers=8, tick=None):
    """jobs: list of (system, prompt, model). Returns results in order; a failed job gives its error, never a silent gap."""

    def one(j):
        try:
            r = call(*j)
        except SignedOut:
            raise
        except Exception as e:
            r = {"error": str(e)}
        if tick:
            tick()
        return r

    with cf.ThreadPoolExecutor(workers) as ex:
        return list(ex.map(one, jobs))
