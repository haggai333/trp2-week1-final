"""Per-task table (final3 + fix1) and refresh of the generated blocks in RESULTS.md."""
import json, os, re, sys

REPO = sys.argv[1] if len(sys.argv) > 1 else "."
rows = json.load(open(os.path.join(REPO, "results", "summary.json")))
TASKS = [t.strip() for t in open(os.path.join(REPO, "HELDOUT.md")) if t.strip()]
out = ["| Task | Config | Attempt | Reward | Calls (Groq / Gemini) | Err calls | Cost $ (uncached / cached / output) | Cache hit | Wall s (excl. throttle) | Switches | Step-ups (rule: n) | Plugin commit |",
       "|" + "---|" * 12]
for t in TASKS:
    for cfg in ("A", "B", "Best"):
        for suf in (".final3", ".fix1"):
            r = next((x for x in rows if x["cfg"] == cfg and x["task"] == t and x["suffix"] == suf), None)
            if r is None:
                if suf == ".final3":
                    out.append(f"| {t} | {cfg} | {suf} | not run (quota/time) | | | | | | | | |")
                continue
            if r.get("reward") is None:
                out.append(f"| {t} | {cfg} | {suf} | not finished (stopped at cutoff) | | | | | | | | |"); continue
            pm = r["calls_per_model"]
            g = sum(v["calls"] for k, v in pm.items() if "gpt-oss" in k); m = sum(v["calls"] for k, v in pm.items() if "gemini" in k)
            c = r["cost_usd"]; rt = r.get("router") or {}
            su = ", ".join(f"{k}: {v}" for k, v in (rt.get("step_ups") or {}).items()) or ("—" if cfg != "Best" else "none")
            out.append("| " + " | ".join(map(str, [t, cfg, suf, r["reward"], f"{g} / {m}", r["calls_error"],
                f'{r["cost_total_usd"]:.4f} ({c["uncached"]:.4f} / {c["cached"]:.4f} / {c["output"]:.4f})',
                "—" if r["cache_hit_rate"] is None else f'{r["cache_hit_rate"]:.1%}',
                f'{r["wall_clock_s"]} ({r.get("wall_clock_excl_throttle_s")})', r["model_switches"], su, r.get("plugin_commit") or "—"])) + " |")
per_task = "\n".join(out) + "\n"
open(os.path.join(REPO, "results", "per_task_table.md"), "w").write(per_task)
main = open(os.path.join(REPO, "results", "main_table.md")).read()
p = os.path.join(REPO, "RESULTS.md")
if os.path.exists(p):
    s = open(p).read()
    s = re.sub(r"<!-- MAIN TABLE START -->.*?<!-- MAIN TABLE END -->", "<!-- MAIN TABLE START -->\n" + main + "<!-- MAIN TABLE END -->", s, flags=re.S)
    s = re.sub(r"<!-- PER TASK START -->.*?<!-- PER TASK END -->", "<!-- PER TASK START -->\n" + per_task + "<!-- PER TASK END -->", s, flags=re.S)
    open(p, "w").write(s)
print(per_task)
