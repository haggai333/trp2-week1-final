"""For every Best run attempt, record which committed plugin version it ran with.

Run start = mtime(<run>.meta.json) - wall_clock_s. Plugin version = latest commit touching plugin/
whose commit time is before the run start. Writes runs/Best/<task><suffix>.plugin.json.
"""
import glob, json, os, subprocess, sys

REPO = sys.argv[1] if len(sys.argv) > 1 else "."
os.chdir(REPO)
log = subprocess.run(["git", "log", "--format=%H %ct %s", "--", "plugin/router.ts", "plugin/throttle.ts",
                      "plugin/policy.yaml", "plugin/routed_agent.py"], capture_output=True, text=True).stdout.split("\n")
commits = [(int(l.split()[1]), l.split()[0], l.split(" ", 2)[2]) for l in log if l.strip()]
for meta in sorted(glob.glob("runs/Best/*.meta.json")):
    m = json.load(open(meta))
    start = os.path.getmtime(meta) - (m.get("wall_clock_s") or 0)
    prior = [c for c in commits if c[0] <= start]  # commits are in git-log order (newest first)
    if not prior:
        continue
    t, h, subj = prior[0]
    router_sha = subprocess.run(f"git show {h}:plugin/router.ts | sha256sum", shell=True, capture_output=True, text=True).stdout.split()[0][:12]
    out = {"run": meta[:-len(".meta.json")], "run_start_utc": __import__("datetime").datetime.fromtimestamp(start, __import__("datetime").timezone.utc).isoformat(),
           "plugin_commit": h[:7], "plugin_commit_subject": subj, "router_ts_sha256_12": router_sha,
           "method": "newest commit (git-log order) touching plugin/ committed before run start; start = meta mtime - wall_clock_s. Note: the author rewrite at 15:41 UTC reset older commit times, all runs here started after it."}
    json.dump(out, open(meta.replace(".meta.json", ".plugin.json"), "w"), indent=2)
    print(out["run"], out["run_start_utc"], out["plugin_commit"], router_sha)
