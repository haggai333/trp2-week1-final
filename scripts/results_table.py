"""Main RESULTS table (one row per config) from results/summary.json. Only .final3 (and .fix1) attempts count.
Cells for tasks without a finished attempt are reported as 'not run'."""
import json, statistics, sys, os

REPO = sys.argv[1] if len(sys.argv) > 1 else "."
rows = json.load(open(os.path.join(REPO, "results", "summary.json")))
TASKS = [t.strip() for t in open(os.path.join(REPO, "HELDOUT.md")) if t.strip()]

def agg(cfg, suffix, tasks):
    rs = [r for r in rows if r["cfg"] == cfg and r["suffix"] == suffix and r["task"] in tasks and r.get("reward") is not None]
    if not rs:
        return None
    passed = sum(1 for r in rs if r["passed"])
    cost = {k: sum(r["cost_usd"][k] for r in rs) for k in ("uncached", "cached", "output")}
    tot = sum(cost.values())
    prompt = sum(r["tokens"]["input"] + r["tokens"]["write"] + r["tokens"]["cached"] for r in rs)
    cached = sum(r["tokens"]["cached"] for r in rs)
    lat = [r["median_latency_ms_per_call"] for r in rs if r["median_latency_ms_per_call"]]
    wall = [r["wall_clock_s"] for r in rs if r["wall_clock_s"] is not None]
    wall_ex = [r["wall_clock_excl_throttle_s"] for r in rs if r.get("wall_clock_excl_throttle_s") is not None]
    sw = sum(r["model_switches"] for r in rs)
    calls = {}
    for r in rs:
        for m, v in r["calls_per_model"].items():
            calls[m] = calls.get(m, 0) + v["calls"]
    stepups = {}
    for r in rs:
        for k, v in (r.get("router") or {}).get("step_ups", {}).items():
            stepups[k] = stepups.get(k, 0) + v
    return {"cfg": cfg, "attempt": suffix, "n": len(rs), "missing": [t for t in tasks if t not in {r["task"] for r in rs}],
            "passed": passed, "cost_total": tot, "cost": cost,
            "per_pass": {k: (v / passed if passed else None) for k, v in {**cost, "total": tot}.items()},
            "cache_hit": cached / prompt if prompt else None,
            "median_latency_ms": statistics.median(lat) if lat else None,
            "median_wall_s": statistics.median(wall) if wall else None,
            "median_wall_excl_throttle_s": statistics.median(wall_ex) if wall_ex else None,
            "switches": sw, "calls_per_model": calls, "step_ups": stepups}

fmt = lambda v, f="{:.4f}": "—" if v is None else f.format(v)
out = []
hdr = ("| Config | Attempt | Passed / run (of 5) | Cost per passed task $ (uncached / cached / output) | Total cost $ | "
       "Cache hit rate | Median latency / call (ms) | Median wall-clock / task s (excl. throttle wait) | Switches | Calls per model | Step-ups |")
out += [hdr, "|" + "---|" * 11]
specs = [("A", ".final3", TASKS), ("B", ".final3", TASKS), ("Best", ".final3", TASKS),
         ("Best", ".fix1", ["copier-org__copier-2646", "olofk__fusesoc-776_interface"]),
         ("Best", ".fix1", ["nesquena__hermes-webui-330_interface", "pyinfra-dev__pyinfra-1679_interface",
                            "sigma67__ytmusicapi-909_interface"])]  # 3 remaining tasks, predicted first (PREDICTIONS.md)
data = []
for cfg, suf, tasks in specs:
    a = agg(cfg, suf, tasks)
    label = {"A": "A: Pi pinned strong", "B": "B: Pi pinned cheap", "Best": "Best: Pi + router"}[cfg] + ((" **after fix (v6), 2 tasks only**" if len(tasks) == 2 else " **after fix (v6), 3 remaining tasks (predicted first)**") if suf == ".fix1" else "")
    if a is None:
        out.append(f"| {label} | {suf} | not run | — | — | — | — | — | — | — | — |"); continue
    data.append(a)
    pp = a["per_pass"]
    per_pass = "no passes" if not a["passed"] else f'{fmt(pp["total"])} ({fmt(pp["uncached"])} / {fmt(pp["cached"])} / {fmt(pp["output"])})'
    nr = f' (not run: {len(a["missing"])})' if a["missing"] else ""
    out.append("| " + " | ".join([label, suf, f'{a["passed"]} / {a["n"]}{nr}', per_pass, fmt(a["cost_total"]),
        fmt(a["cache_hit"], "{:.1%}"), fmt(a["median_latency_ms"], "{:.0f}"),
        f'{fmt(a["median_wall_s"], "{:.0f}")} ({fmt(a["median_wall_excl_throttle_s"], "{:.0f}")})', str(a["switches"]),
        "; ".join(f"{k}: {v}" for k, v in a["calls_per_model"].items()), json.dumps(a["step_ups"]) if cfg == "Best" else "—"]) + " |")
open(os.path.join(REPO, "results", "main_table.md"), "w").write("\n".join(out) + "\n")
json.dump(data, open(os.path.join(REPO, "results", "main_table.json"), "w"), indent=2)
print("\n".join(out))
