"""Turn a case described in ordinary words into the project's columns and facts."""

from . import llm
from .change import describe_project
from .files import Bad, band, number

FILL = """You fill in a form from a description of one {domain}. Use only what the description says or plainly shows. Leave out anything it does not say.
Never guess how the case was or should be decided.
Return only JSON: {{"columns":{{"column name":"value"}},"yes":["fact id"],"no":["fact id"]}}
- For a listed column, copy one of its values exactly. For a column marked "number", give a plain number.
- "yes" lists facts the description states. "no" lists facts it states are not so."""


def fill(text, book, cfg, edges, numeric):
    text = text.strip()
    if len(text) < 10:
        raise Bad("Describe the case in a sentence or two.")
    if not llm.ready():
        raise Bad("Reading a description needs a language model. Choose the facts below instead.")
    got = llm.call(FILL.format(domain=cfg["domain"]), f"{describe_project(book, numeric)}\n\nDESCRIPTION\n{text[:6000]}", "sonnet")
    fields = {}
    for name, v in (got.get("columns") or {}).items():
        if name in edges and number(str(v)) is not None:
            v = band(edges[name], str(v))
        if name in book["names"] and v in book["vocab"][name]:
            fields[name] = v
    ids = {q["id"] for q in book["questions"]}
    yes = [q for q in got.get("yes") or [] if q in ids]
    return {"fields": fields, "yes": yes, "no": [q for q in got.get("no") or [] if q in ids and q not in yes]}
