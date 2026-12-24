"""How many planted habits are found, and how many are made up? Uses columns only, so it is quick and needs no model.

usage: python tests/bench.py [companies] [first seed]"""

import json
import pathlib
import subprocess
import sys
import tempfile
import concurrent.futures as cf

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))


def one(seed, shuffle=False):
    import random
    from unwritten import engine as E, files as F

    t = pathlib.Path(tempfile.mkdtemp())
    subprocess.run([sys.executable, str(ROOT / "tests/make_practice.py"), str(seed), str(t)], check=True, capture_output=True)
    rows = F.table((t / "claims.csv").read_bytes())
    if shuffle:  # break every link between case and result: anything found now is invented
        d = [r["Decision"] for r in rows]
        random.Random(seed).shuffle(d)
        for r, x in zip(rows, d):
            r["Decision"] = x
    g = F.look(rows)["guess"]
    cs, _ = F.to_cases(rows, dict(g, won=["Paid"], text=""))
    f = list(cs[0]["fields"])
    cfg = {"groups": F.pick_groups(cs[:2340], f), "min_n": 60, "min_check": 12}
    a, b, c, _ = E.split(cs, cfg, t)
    got, st, _ = E.layers(a, b, cfg)
    rules = E.tidy(got, a, cfg)

    def hit(r, need, win):
        return r["win"] == win and all(any(k.startswith(n) for k in r["conds"]) for n in need) and len(r["conds"]) <= len(need) + 1

    plant = {
        "small claims without a receipt are paid": (["Amount=up to", "Receipt=No"], True),
        "old claims are refused": (["Days since spend=over"], False),
        "warehouse training is refused": (["Category=Training", "Department=Warehouse"], False),
        "home office without approval is refused": (["Approved before=No", "Category=Home office"], False),
    }
    found = {k: any(hit(r, *v) for r in rules) for k, v in plant.items()}
    extra = [r["conds"] + ["win" if r["win"] else "lose", round(r["obey"], 2)] for r in rules if not any(hit(r, *v) for v in plant.values())]
    return {"seed": seed, "found": found, "extra": extra, "rules": len(rules)}


if __name__ == "__main__":
    n, s0 = int(sys.argv[1]) if len(sys.argv) > 1 else 12, int(sys.argv[2]) if len(sys.argv) > 2 else 100
    with cf.ProcessPoolExecutor(4) as ex:
        real = list(ex.map(one, range(s0, s0 + n)))
        null = list(ex.map(one, range(s0, s0 + n), [True] * n))
    tot = sum(sum(r["found"].values()) for r in real)
    print(f"{n} invented companies, 4 habits each visible in the columns: found {tot} of {4 * n}")
    for k in real[0]["found"]:
        print(f"  {k}: {sum(r['found'][k] for r in real)} of {n}")
    print("other rules reported:", sum(len(r["extra"]) for r in real), [e for r in real for e in r["extra"]][:8])
    print("with the results shuffled, rules reported:", sum(r["rules"] for r in null), "across", n, "companies")
    (ROOT / "tests/bench.json").write_text(
        json.dumps(
            {
                "companies": n,
                "first_seed": s0,
                "planted": 4 * n,
                "found": tot,
                "other": sum(len(r["extra"]) for r in real),
                "from_shuffled": sum(r["rules"] for r in null),
            },
            indent=1,
        )
    )
