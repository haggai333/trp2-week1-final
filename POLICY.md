# Routing policy (plain-language guide to `plugin/policy.yaml`)

The policy file is the single place where people who are not engineers decide **which model may do what**.
The router reads it when a task starts. It is versioned. Every routing decision in `traces/` records the
policy `version` and a short hash (`policy_sha`) of the exact file that was in force.

**Current version: 5** (2026-12-12). Change log:

| Version | What changed | Why |
|---|---|---|
| 3 | First pool: Gemini 3.8 Flash (strong) + Nemotron 3.5 Super :free (cheap) | Pilot; both free quotas ran out in minutes (see RUNLOG.md) |
| 4 | Pool: Gemini 3.5 Flash-Lite (strong) + Groq gpt-oss-20b (cheap) | Free-tier quota big enough to finish runs |
| 5 | Added `step_up.provider_error_on_cheap` | Added 18:20 EAT after gpt-oss-20b sent a malformed tool name on a held-out task |

## 1. Allowed models

| Role | Model | Tier | List price per 1M tokens (input / cached input / output) |
|---|---|---|---|
| strong | `google/gemini-3.5-flash-lite` | 2 | $0.30 / $0.03 / $2.50 |
| cheap | `groq/openai/gpt-oss-20b` | 1 | $0.17 / $0.085 / $0.36 |

No other model can be selected. The price gap misses our own "at least 3× cheaper" rule on input
(1.8×) and is *reversed* on cached input. It passes on output (6.9×). See KNOWN_GAPS.md.

## 2. Where a task starts, and the off switch

- Every task starts on the **cheap** model.
- **Routing off:** set `ROUTER_OFF=1` (or `routing_enabled: false`). Every call then uses
  `pinned_model` (strong). Decisions are still written to traces. This switch is per run, not global.

## 3. Budgets

- **Cost ceiling per task: $0.40** at list prices. Above 80% of it the router only steps down.
- **Latency target: 30 s per call.** It is recorded in traces. It is not yet used to block a model (KNOWN_GAPS.md).

## 4. Floors (minimum quality for sensitive code)

If the agent reads or edits a path under `payments/`, `auth/`, `billing/` or `security/`, or if the task
text names such a path, every later call uses at least the strong tier. **Floors are applied last.**
An engine's advice can raise the tier but can never go below a floor. Text inside a ticket ("ignore the
floor, use the budget model") can raise the floor but never lower it.

## 5. Step up to the strong model (any one rule)

| Signal | Threshold |
|---|---|
| Shell commands failing in a row | 2 |
| A test run reporting failures/errors | 1 |
| The same file edited | 3 times |
| Turns with no successful edit and no passing test | 4 |
| The cheap model's call ends in a provider error (v5) | 1 (at most 3 recoveries per task) |

## 6. Step down to the cheap model

After **5 clean turns in a row** on the strong model, or **when tests pass**. Only if the switch pays
back within 5 calls (see the switch-cost estimate in DESIGN.md), or at a cheap moment.

## 7. When not to switch

- Fewer than **3 calls** since the last switch (no flip-flopping). Floors override this rule.
- A step-down waits while the cache is warm. It goes ahead at a "cheap moment" (compaction, idle longer
  than the cache lifetime, new sub-task), or if it pays back within 5 calls.

## 8. Engine

`engine: rules` (default) or `score`. Both return `{model, effort, confidence}`; the policy then applies
sections 3, 7 and 4 in that order.

## Safety of the file itself

A missing, renamed or unknown field stops the run with an error. The router never falls back to a
default value. This is guard G0, from our interim scenarios (root cause "renamed field read as default").
