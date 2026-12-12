"""Build results/summary.json and results/summary.md from run files only.

Every number comes from: runs/<cfg>/<task><suffix>/**/agent/pi.txt (Pi JSON events: per-call usage,
model, durationMs, stopReason), verifier/reward.txt, <dir>.meta.json (wall clock), and for Best the
router traces runs/Best/<task><suffix>/**/agent/router/decisions.jsonl.
Cost = provider-reported tokens x published list price (USD / 1M tokens) for the model that served the call.
"""
import glob
import json
import os
import statistics
import sys

REPO = sys.argv[1] if len(sys.argv) > 1 else "."
PRICES = {  # published list prices, USD per 1M tokens: input, cached input, output
    "gemini-3.5-flash-lite": (0.30, 0.03, 2.50),      # aistudio.google.com/docs/pricing
    "openai/gpt-oss-20b": (0.17, 0.085, 0.36),        # console.groq.com/docs/models; cached = 50% (prompt-caching doc)
    "gemini-3.8-flash": (0.75, 0.075, 3.75),          # pilot pool v3
    "nvidia/nemotron-3.5-super-vl:free": (0.15, 0.02, 0.47),  # pilot pool v3, paid-twin list price
}
TASKS = [t.strip() for t in open(os.path.join(REPO, "HELDOUT.md")) if t.strip()]


def calls_from_pi(path):
    out = []
    for line in open(path, errors="ignore"):
        try:
            e = json.loads(line)
        except Exception:
            continue
        m = e.get("message") or {}
        if e.get("type") == "message_end" and m.get("role") == "assistant":
            u = m.get("usage") or {}
            out.append({"model": m.get("model"), "provider": m.get("provider"), "stop": m.get("stopReason"),
                        "err": (m.get("errorMessage") or "")[:200], "ms": m.get("durationMs"),
                        "input": u.get("input") or 0, "cached": u.get("cacheRead") or 0,
                        "write": u.get("cacheWrite") or 0, "output": u.get("output") or 0})
    return out


def one(cfg, task, suffix):
    d = os.path.join(REPO, "runs", cfg, task + suffix)
    if not os.path.isdir(d):
        return None
    trials = glob.glob(os.path.join(d, "*", "*", "agent"))
    if not trials:
        return {"cfg": cfg, "task": task, "suffix": suffix, "status": "no trial"}
    t = os.path.dirname(trials[0])
    rp = os.path.join(t, "verifier", "reward.txt")
    reward = open(rp).read().strip() if os.path.exists(rp) else None
    pi = os.path.join(t, "agent", "pi.txt")
    calls = calls_from_pi(pi) if os.path.exists(pi) else []
    meta = json.load(open(d + ".meta.json")) if os.path.exists(d + ".meta.json") else {}
    plug = json.load(open(d + ".plugin.json")) if os.path.exists(d + ".plugin.json") else {}
    cost = {"uncached": 0.0, "cached": 0.0, "output": 0.0}
    per_model = {}
    for c in calls:
        p = PRICES.get(c["model"])
        pm = per_model.setdefault(c["model"], {"calls": 0, "errors": 0})
        pm["calls"] += 1
        pm["errors"] += c["stop"] == "error"
        if p:
            cost["uncached"] += (c["input"] + c["write"]) * p[0] / 1e6
            cost["cached"] += c["cached"] * p[1] / 1e6
            cost["output"] += c["output"] * p[2] / 1e6
    tok = {k: sum(c[k] for c in calls) for k in ("input", "cached", "write", "output")}
    prompt = tok["input"] + tok["cached"] + tok["write"]
    lat = [c["ms"] for c in calls if c["ms"] and c["stop"] != "error"]
    switches = sum(1 for a, b in zip(calls, calls[1:]) if a["model"] != b["model"])
    n429 = sum(1 for c in calls if "429" in c["err"])
    rec = {"cfg": cfg, "task": task, "suffix": suffix, "reward": reward,
           "passed": reward is not None and float(reward) >= 1.0,
           "calls": len(calls), "calls_error": sum(c["stop"] == "error" for c in calls), "calls_429": n429,
           "tokens": tok, "cache_hit_rate": round(tok["cached"] / prompt, 4) if prompt else None,
           "cost_usd": {k: round(v, 6) for k, v in cost.items()}, "cost_total_usd": round(sum(cost.values()), 6),
           "median_latency_ms_per_call": statistics.median(lat) if lat else None,
           "wall_clock_s": meta.get("wall_clock_s"), "model_switches": switches, "calls_per_model": per_model,
           "plugin_commit": plug.get("plugin_commit")}
    th = glob.glob(os.path.join(t, "agent", "throttle", "throttle.jsonl"))
    wait_ms = sum(json.loads(x).get("wait_ms", 0) for x in open(th[0]) if x.strip()) if th else None
    rec["throttle_wait_s"] = round(wait_ms / 1000, 1) if wait_ms is not None else None
    rec["wall_clock_excl_throttle_s"] = (round(meta["wall_clock_s"] - wait_ms / 1000, 1)
                                         if wait_ms is not None and meta.get("wall_clock_s") is not None else None)
    tr = glob.glob(os.path.join(t, "agent", "router", "decisions.jsonl"))
    if tr:
        recs = [json.loads(x) for x in open(tr[0]) if x.strip()]
        steps = {}
        for r in recs:
            rule = str(r.get("policy_rule", ""))
            if r.get("switched") and "step_up" in rule:
                k = rule.replace("engine:", "").split("(")[0]
                steps[k] = steps.get(k, 0) + 1
        rec["router"] = {"decisions": len(recs), "step_ups": steps,
                         "step_downs": sum(1 for r in recs if r.get("switched") and "step_down" in str(r.get("policy_rule"))),
                         "floor_rules": sum(1 for r in recs if str(r.get("policy_rule", "")).startswith("floor:")),
                         "estimate_mismatch": sum(1 for r in recs if (r.get("estimate_check") or {}).get("mismatch")),
                         "policy_versions": sorted({f'v{r.get("policy_version")}/{r.get("policy_sha")}' for r in recs})}
        rc = glob.glob(os.path.join(t, "agent", "router", "receipt.json"))
        if rc:
            rec["router"]["receipt"] = json.load(open(rc[0]))
    return rec


rows = []
for cfg in ("A", "B", "Best"):
    for task in TASKS:
        for suffix in ("", ".final", ".final2", ".final3", ".fix1"):
            r = one(cfg, task, suffix)
            if r:
                rows.append(r)
os.makedirs(os.path.join(REPO, "results"), exist_ok=True)
json.dump(rows, open(os.path.join(REPO, "results", "summary.json"), "w"), indent=2)
hdr = "| cfg | task | attempt | reward | calls (err/429) | in uncached | cached | out | cache hit | cost $ (uncached/cached/out) | median ms/call | wall s (excl. throttle) | switches | per-model calls | router step-ups |"
lines = [hdr, "|" + "---|" * hdr.count("|")[:-1] if False else "|" + "|".join(["---"] * 15) + "|"]
for r in rows:
    if "tokens" not in r:
        lines.append(f"| {r['cfg']} | {r['task']} | {r['suffix'] or 'pilot'} | {r['status']} |" + " |" * 11)
        continue
    c = r["cost_usd"]
    lines.append("| " + " | ".join(map(str, [
        r["cfg"], r["task"], r["suffix"] or "pilot", r["reward"], f'{r["calls"]} ({r["calls_error"]}/{r["calls_429"]})',
        r["tokens"]["input"] + r["tokens"]["write"], r["tokens"]["cached"], r["tokens"]["output"], r["cache_hit_rate"],
        f'{r["cost_total_usd"]:.4f} ({c["uncached"]:.4f}/{c["cached"]:.4f}/{c["output"]:.4f})',
        r["median_latency_ms_per_call"], f'{r["wall_clock_s"]} ({r.get("wall_clock_excl_throttle_s")})', r["model_switches"],
        "; ".join(f'{k}:{v["calls"]}' for k, v in r["calls_per_model"].items()),
        json.dumps(r.get("router", {}).get("step_ups", "")) if r["cfg"] == "Best" else ""])) + " |")
open(os.path.join(REPO, "results", "summary.md"), "w").write("\n".join(lines) + "\n")
print("\n".join(lines))
