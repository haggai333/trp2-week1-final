"""Check every number in the result docs against run files.
Corpus = every number in results/summary.json, results/*.md, run metadata, receipts, router traces, throttle logs,
policy.yaml, RUNLOG.md, runs/fix1_deploy.txt and the offline-test summary, plus rounded variants
(0-6 decimals, x100 for percentages, thousands separators). Numbers in a doc that are not in the corpus are listed
with context for review. Explicit checks for the headline facts run first."""
import json, glob, re, os, sys

R = sys.argv[1] if len(sys.argv) > 1 else "."
os.chdir(R)
NUM = re.compile(r"(?<![\w.])[-+]?\$?\d[\d,]*(?:\.\d+)?%?")

def variants(x):
    out = set()
    try:
        f = float(x)
    except ValueError:
        return out
    for v in (f, f * 100):
        for d in range(0, 7):
            s = f"{v:.{d}f}"
            out.add(s); out.add(s.rstrip("0").rstrip(".") if "." in s else s)
    if f != f or f in (float("inf"), float("-inf")) or abs(f) > 1e15:
        return out
    if f == int(f):
        out.add(f"{int(f):,}")
    return out

corpus = set()
def add_text(t):
    for m in re.findall(r"[-+]?\d+(?:\.\d+)?(?:e-?\d+)?", t):
        corpus.update(variants(m)); corpus.add(m)

files = (["results/summary.json", "plugin/policy.yaml", "RUNLOG.md", "HELDOUT.md", "runs/fix1_deploy.txt",
          "traces/offline-tests/RESULTS_OF_TESTS.txt"] + glob.glob("results/*.md") + glob.glob("runs/*/*.meta.json")
         + glob.glob("runs/*/*.plugin.json") + glob.glob("runs/*/*/*/*/agent/router/*.json*")
         + glob.glob("runs/*/*/*/*/agent/throttle/*") + glob.glob("runs/*/*/*/*/result.json")
         + glob.glob("traces/**/*.json*", recursive=True))
for f in files:
    if os.path.isfile(f):
        add_text(open(f, errors="ignore").read())
# line numbers of every router trace (docs cite "line N")
for f in glob.glob("runs/Best/*/*/*/agent/router/decisions.jsonl"):
    corpus.update(str(i) for i in range(1, sum(1 for _ in open(f)) + 2))

# task-id digits (HELDOUT.md) and derived receipt differences (pinned-to-A estimate minus actual)
for t in open("HELDOUT.md"):
    corpus.update(re.findall(r"\d+", t))
for f in glob.glob("runs/Best/*/*/*/agent/router/receipt.json"):
    rc = json.load(open(f))
    corpus.update(variants(str(rc["estimate_if_pinned_to_A_usd"]["value"] - rc["cost_usd_list_price"])))

# ---- explicit headline checks ----
S = json.load(open("results/summary.json"))
def rows(cfg, suf): return [r for r in S if r["cfg"] == cfg and r["suffix"] == suf]
FIX1_OLD = ("copier-org__copier-2646", "olofk__fusesoc-776_interface")  # .fix1 on the 3 other tasks: checked below (PREDICTIONS.md)
_rows = rows
def rows(cfg, suf, new=False):
    rs = _rows(cfg, suf)
    if suf != ".fix1": return rs
    return [r for r in rs if (r["task"] in FIX1_OLD) != new]
fails = []
def check(name, got, want):
    ok = got == want
    print(("OK   " if ok else "FAIL ") + f"{name}: got {got!r} want {want!r}")
    if not ok: fails.append(name)
check("A passes .final3", sum(r["passed"] for r in rows("A", ".final3")), 2)
check("B passes .final3", sum(r["passed"] for r in rows("B", ".final3")), 0)
check("Best passes .final3", sum(r["passed"] for r in rows("Best", ".final3")), 0)
check("Best passes .fix1", sum(r["passed"] for r in rows("Best", ".fix1")), 0)
check("Best passes .fix1 (3 remaining tasks)", sum(r["passed"] for r in rows("Best", ".fix1", new=True)), 1)
check("Best .fix1 runs (3 remaining tasks)", len(rows("Best", ".fix1", new=True)), 3)
check("runs per cfg .final3", [len(rows(c, ".final3")) for c in ("A", "B", "Best")], [5, 5, 5])
check("A total cost", round(sum(r["cost_total_usd"] for r in rows("A", ".final3")), 4), 0.7780)
check("Best total cost", round(sum(r["cost_total_usd"] for r in rows("Best", ".final3")), 4), 0.3221)
check("fix1 total cost", round(sum(r["cost_total_usd"] for r in rows("Best", ".fix1")), 4), 0.2000)
groq = [sum(v["calls"] for k, v in r["calls_per_model"].items() if "gpt-oss" in k) for r in rows("Best", ".final3") + rows("Best", ".fix1")]
check("max Groq calls in any Best run", max(groq), 4)
sw = {}
for r in rows("Best", ".final3") + rows("Best", ".fix1"):
    for k, v in ((r.get("router") or {}).get("step_ups") or {}).items(): sw[k] = sw.get(k, 0) + v
check("switching step-ups (all Best runs)", sw, {"step_up.provider_error": 5, "step_up.no_progress": 1})
check("runs with a step-up", sum(1 for r in rows("Best", ".final3") + rows("Best", ".fix1") if (r.get("router") or {}).get("step_ups")), 5)
mm = sum(r["router"]["estimate_mismatch"] for r in rows("Best", ".final3") + rows("Best", ".fix1"))
check("estimate mismatches", mm, 20)
diffs = sorted(round(r["router"]["receipt"]["estimate_if_pinned_to_A_usd"]["value"] - r["router"]["receipt"]["cost_usd_list_price"], 4)
               for r in rows("Best", ".final3") + rows("Best", ".fix1") if (r.get("router") or {}).get("receipt"))
check("receipt saving range", (diffs[0], diffs[-1]), (0.0007, 0.0018))
a_sig = next(r for r in rows("A", ".final3") if r["task"].startswith("sigma"))
check("A sigma throttle wait s", round(a_sig["wall_clock_s"] - a_sig["wall_clock_excl_throttle_s"]), 883)
lines = open(glob.glob("runs/Best/pyinfra*.final3/*/*/agent/router/decisions.jsonl")[0]).read().splitlines()
l16 = json.loads(lines[15]); l17 = json.loads(lines[16])
check("pyinfra line 16 rule", l16["policy_rule"], "engine:step_down.clean_turns(9)")
check("pyinfra line 16 prefix/stay/switch/payback", (l16["estimate"]["prefix_tokens"], l16["estimate"]["stay_usd"], l16["estimate"]["switch_usd"], l16["estimate"]["payback_calls"]), (38381, 0.006766, 0.007276, 0.22))
check("pyinfra line 17 rule", l17["policy_rule"], "step_up.provider_error")
for t, ln in (("nesquena", 5), ("sigma67", 5)):
    r = json.loads(open(glob.glob(f"runs/Best/{t}*.final3/*/*/agent/router/decisions.jsonl")[0]).read().splitlines()[ln - 1])
    check(f"{t} line {ln}", r["policy_rule"], "step_up.provider_error")
r = json.loads(open(glob.glob("runs/Best/olofk*.fix1/*/*/agent/router/decisions.jsonl")[0]).read().splitlines()[6])
check("olofk.fix1 line 7", r["policy_rule"], "step_up.provider_error")
r = json.loads(open(glob.glob("runs/Best/copier*.fix1/*/*/agent/router/decisions.jsonl")[0]).read().splitlines()[7])
check("copier.fix1 line 8", (r["policy_rule"], r.get("switched")), ("engine:step_up.no_progress(4)", True))

# ---- generic scan ----
SKIP_CTX = re.compile(r"(EAT|UTC|\d\d:\d\d|2026|\bv\d|F\d|item|claim|#|≥ ?3|×)", re.I)
print("\nNumbers not found in run files (review each):")
n_un = 0
for doc in ("RESULTS.md", "CLAIMS.md", "MEMO.md", "FAILURES.md"):
    for i, line in enumerate(open(doc), 1):
        for m in NUM.finditer(line):
            tok = m.group(0).lstrip("$+").rstrip("%").replace(",", "")
            if tok in corpus or tok.replace(",", "") in corpus: continue
            ctx = line[max(0, m.start() - 40): m.end() + 30].strip()
            print(f"  {doc}:{i}: {m.group(0)!r}  … {ctx}")
            n_un += 1
print(f"\n{len(fails)} explicit check failures; {n_un} numbers to review")
sys.exit(1 if fails or n_un else 0)
