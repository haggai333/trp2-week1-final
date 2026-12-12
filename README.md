# TRP2 Week 1 Final: The Routed Harness

A routing plugin for the [Pi coding agent](https://www.npmjs.com/package/@earendil-works/pi-coding-agent).
It picks the model for every LLM call (and for delegated sub-tasks) under a readable policy
(`plugin/policy.yaml`). It is evaluated with Harbor on 5 held-out SWE-rebench tasks against two
pinned baselines.

| | |
|---|---|
| Pi | `@earendil-works/pi-coding-agent` **1.10.0** (pinned; Harbor installs it in each task container) |
| Harbor | **0.28.0** (`uv tool install harbor==0.28.0`) |
| Adapter | Harbor's built-in `pi` adapter (`harbor/agents/installed/pi.py`), subclassed in `plugin/routed_agent.py` |
| Dataset | Harbor registry, `swe-rebench/<task-id>` (SWE-rebench leaderboard, Nebius AI R&D) |
| Strong model | `google/gemini-3.5-flash-lite` (free tier) |
| Cheap model | `groq/openai/gpt-oss-20b` (free tier) |

## Install (one command)

```bash
scripts/install.sh        # uv + Harbor 0.28.0 + policy.json; creates ~/.trp2.env (outside the repo) for the keys
```

Put `GEMINI_API_KEY` and `GROQ_API_KEY` in `~/.trp2.env`. It is outside the repo, and `.gitignore`
also blocks `*.env`.

## Run (one command)

```bash
scripts/run_config.sh Best copier-org__copier-2646      # Pi + routing plugin on one held-out task
```

`A` (Pi pinned to the strong model) and `B` (Pi pinned to the cheap model) run the same way.
`scripts/queue_final.sh` runs the whole evaluation, one task at a time. Outputs go to
`runs/<config>/<task><attempt>/`. Router traces are inside each run, at `…/agent/router/decisions.jsonl`
and `receipt.json`. `scripts/summarize.py` builds `results/summary.{json,md}` from those files only.

**Routing off:** `ROUTER_OFF=1 scripts/run_config.sh Best <task>` pins every call to the strong model.
The run is still traced.

## Held-out set

`HELDOUT.md` lists the 5 task IDs exactly as given, committed unchanged. The scripts also read the task list from it.
Every task resolves in the Harbor registry as `swe-rebench/<id>`. Its `task.toml` gives the source as
`nebius/SWE-rebench-leaderboard::test/<id>` (SWE-rebench leaderboard, Nebius AI R&D), and its prebuilt
image is `swerebench/sweb.eval.x86_64.<id>`. No held-out task was used to tune engine thresholds.
There is one exception: the provider-error rule (FAILURES.md F2, CLAIMS.md).

## What is in the repo

| Path | What |
|---|---|
| `plugin/router.ts` | The routing extension: 2 engines, policy layer with floors applied last, switch-cost estimator, traces, `/route`, receipt, `delegate_subtask` |
| `plugin/throttle.ts` | Rate throttle, identical for A, B and Best (free-tier quotas). Not part of routing |
| `plugin/policy.yaml` | The policy (v6; v5 for the main `.final3` Best runs, v6 for `.fix1`). Plain-language guide: POLICY.md |
| `plugin/routed_agent.py` | Harbor agent classes `PiRetry` (A, B) and `RoutedPi` (Best) |
| `traces/` | Controlled tests: mid-run switch, provider-error recovery, throttle, the thought_signature 400 |
| `runs/` | Every Harbor run, including pilot and quota-limited attempts (never overwritten). Status: RUNLOG.md |

Docs: DESIGN.md, POLICY.md, RESULTS.md, FAILURES.md, CLAIMS.md, KNOWN_GAPS.md, MEMO.md, HELDOUT.md.

## Harness settings shared by A, B and Best (infrastructure, not routing)

- **Pi retry settings** (added 18:30 EAT after free-tier 429s): Pi retries provider errors with status
  **429, 408, 409, any 5xx**, and network errors with no status. It never retries **400**. At most
  **8 provider retries**, and a server-requested wait of at most **65 s**. Agent-level retry: 4 attempts, starting at 15 s.
- **Rate throttle** (added 18:45 EAT): Gemini calls wait until the rolling 60 s window holds ≤ 200k
  input tokens and ≤ 12 requests. Groq calls are not held back. Each wait is traced (`throttle_wait_ms`).
- Max 40 model turns per task. Task container capped at 3 GB RAM. Agent timeout × 0.4 (20 min).

## Ownership findings (observed by us, with evidence)

1. **A model switch can break the conversation, not just the cache.** After a Nemotron → Gemini switch,
   Gemini 3.x returned `HTTP 400: Function call is missing a thought_signature in functionCall parts`.
   Evidence: `traces/switch-test-pool-v3-400/decisions.jsonl`, record `call_index: 1`. Fix in
   `router.ts` (`before_provider_request`): add Google's documented placeholder signature only where it is
   missing. Verified in `traces/switch-test/decisions.jsonl` (`foreign_tool_calls_patched: 1`, call served).
2. **The cheap model can end a run by itself.** gpt-oss-20b on Groq called the tool
   `read<|channel|>commentary`. Groq returned 400 "Tool call validation failed", and Pi does not retry 400.
   Evidence: `runs/B/olofk__fusesoc-776_interface.final/…/agent/pi.txt`. Policy v5 adds `step_up.provider_error`.

## Credits

- Pi coding agent by Earendil Works (npm `@earendil-works/pi-coding-agent`). Used as a dependency, not copied.
- Harbor (harbor-framework). The `pi` adapter is used and subclassed, not copied. `routed_agent.py`
  reuses the adapter's own max-turns extension text through its public static method.
- SWE-rebench tasks and images: Nebius AI R&D.
- No code was forked from other projects.

## Results in one line

A (strong pinned) 2 / 5, B (cheap pinned) 0 / 5, Best (router) 0 / 5; Best after the v6 tool guard 0 / 2. One run per cell.
See RESULTS.md, CLAIMS.md and MEMO.md. Routing off: `ROUTER_OFF=1`.
