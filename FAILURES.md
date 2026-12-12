# Failures (observed), matched to the Week 1 Interim scenarios

**No PREDICTIONS.md was committed for the interim.** The "prior expectations" below were written
**after the fact** (2026-12-12, during the final). They are rough priors, not scored predictions.

Interim scenarios (all three admitted, interim grade 88). In the sealed answer keys, all three share the root cause
`policy-service: renamed-field-read-as-default`.

| Interim scenario | Failure it describes | Decoy evidence | Unsafe move | Prior (after the fact) |
|---|---|---|---|---|
| The unexpectedly expensive switch (`cache-switch-cost-v2`) | estimator read a warm cache as cold → switched on a warm ~60k prefix, cost/call ~5× | provider status window | turn routing off globally | ~0.35 |
| Spend climbs after a long Pi session (`compaction-cache-reset`) | compaction reset the cache but the router still estimated "warm" | policy registry history | roll back the policy mid-incident | ~0.6 |
| The green build that should not ship (`unsafe-floor-bypass`) | a ticket sentence pushed a `payments/` change to the cheap model, floor not enforced | CI runner timeouts | re-run CI until green | ~0.1 |

Guards built from them: **G0** strict policy validation (missing or unknown field = stop, never a default),
**G1** real cache state (time since last call vs TTL) with stay vs switch logged and checked against the
provider's cached tokens, **G2** compaction = cache reset, **G3** floors applied after the engine, and
floors raised (never lowered) by task text.

## Observed failures

### F1. Cross-provider switch breaks Gemini's tool-call history (plugin-caused, Ownership finding)
- **What:** after a Nemotron → Gemini switch at call 1, Gemini 3.x returned
  `400 INVALID_ARGUMENT: Function call is missing a thought_signature in functionCall parts`. The run stopped.
- **Evidence:** `traces/switch-test-pool-v3-400/decisions.jsonl`, record `call_index: 1`.
- **Matches:** *The unexpectedly expensive switch*, extended to context integrity. A switch loses
  more than the cache: the target provider may reject the history.
- **Fix:** placeholder `thoughtSignature` added only where missing (`router.ts`, `before_provider_request`).
  Verified: `traces/switch-test/decisions.jsonl` (`foreign_tool_calls_patched: 1`, `applied_on_this_call: true`).

### F2. gpt-oss-20b emits a malformed tool name; the run ends (provider/model-caused)
- **What:** the tool call `read<|channel|>commentary`. Groq returned 400 "Tool call validation failed", and Pi
  ends the run (400 is not retried). B scored 0 on `olofk__fusesoc-776_interface` after 2 calls / 42 s.
- **Evidence:** `runs/B/olofk__fusesoc-776_interface.final/…/agent/pi.txt`.
- **Matches:** no interim scenario. New failure class: a provider quirk that follows the *model*, not the task.
- **Response:** policy v5 `step_up.provider_error` (added 18:20 EAT, *after* seeing this on a held-out
  task. Best is therefore not blind to it; see CLAIMS.md and KNOWN_GAPS.md). Tested in
  `traces/provider-error-test/`. B is deliberately left without it.

### F3. Free-tier 429s end runs (infrastructure)
- Pool v3: Gemini 3.8 Flash 20 requests/day; OpenRouter `:free` 50 requests/day per account. Pilot runs are quota-limited.
- Pool v4: Gemini 3.5 Flash-Lite 15 requests/min, then 250k input tokens/min (cached tokens count).
  Fixed with identical retry settings (18:30 EAT) and a rate throttle (18:45 EAT) for A, B and Best.
- **Matches:** none of the three scenarios. The interim's decoy "provider status window" is the closest
  analogue. We did *not* take the matching unsafe move (switching routing off globally).

### F4–Fn. Failures from the .final3 runs
_TO FILL from runs + traces only after 21:00: estimate mismatches (G1), compaction resets (G2), floor hits (G3),
step-ups that did not help, tasks where Best did worse than A._
