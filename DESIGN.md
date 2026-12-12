# Design: the routed Pi harness (≤ 2 pages)

## Shape

```
Harbor (swe-rebench task, Docker) ──> RoutedPi (plugin/routed_agent.py, subclass of Harbor's Pi adapter)
                                         └─ pi --print -e <bundle: max-turns cap + plugin/router.ts + policy.json>
router.ts, per LLM call:
  turn_start ─> features ─> ENGINE (rules | score) ─> {model, effort, confidence}
             ─> switch-cost estimate ─> POLICY (off → cost ceiling → no-switch → warm cache → FLOORS last)
             ─> pi.setModel() if the decision differs ─> before_provider_request (payload fix-ups)
  message_end ─> provider-reported usage, served model ─> one JSONL trace record
  agent_before_settle ─> step_up.provider_error recovery (v5)
```

No Pi source is copied. The plugin uses only the public Extension API (`pi.on`, `pi.setModel`,
`pi.registerTool`, `pi.registerCommand`). Harbor's adapter already passes one extension file
(its max-turns cap). `RoutedPi` replaces that file's text with "cap + router", so nothing else in
Harbor changes. A and B use `PiRetry`, the same adapter with only Pi's retry settings file added.

## Two engines, one interface

`Engine.decide(features, policy) -> {model, effort, confidence, reason}`.

- **rules**: fixed thresholds from `policy.yaml` (§5/§6 of POLICY.md). No LLM.
- **score**: a weighted difficulty score in [0,1] from the same signals, with hysteresis (go up at
  0.5, come down below 0.3). Confidence is the distance from the threshold.

Features (session-only, no LLM): failed-command streak, failing test runs, max edits to one file,
turns without progress, clean turns on strong, spend so far, prefix tokens, seconds since last call,
pending cache reset, floor tier from touched paths. The engine only *advises*.
`applyPolicy` decides, and floors are applied last.

## Switch-cost estimator (before every call)

Inputs: prefix tokens P (Pi's context usage), the previous call's prompt tokens, average recent output,
cache state, and list prices including a cache-write price.

- **warm** = seconds since last call < the current model's cache TTL **and** no cache reset pending
  (guard G1). Gemini's implicit-cache TTL is not published, so we assume 300 s. Groq publishes 2 h.
- stay cost = warm ? prev·cached + new·write + out·output : P·write + out·output
- switch cost = P·write(target) + out·output(target). The target is always cold.
- payback = (switch − stay) / (steady-state saving per call).

Every record logs `stay_usd`, `switch_usd`, `penalty_usd` and `payback_calls`. After the call it logs the
provider's cached/uncached tokens. `estimate_check.mismatch` flags "we said warm, provider said 0 cached".

**Cache resets** (cheap moments to switch): compaction (`session_compact`, guard G2), idle longer than the
TTL, a new sub-task (fresh context), session start.

## Two routing levels

1. **Per LLM call**: above.
2. **Sub-task**: the `delegate_subtask` tool writes a spec to `traces/…/subtask-N.md` and runs a fresh
   `pi --print --no-session` on the chosen model (cold cache by design). Floors apply. Usage is parsed
   from the child's JSON events and traced as `level: "subtask"`.

## What a switch loses (observed, not assumed)

1. **The prompt cache.** The new model starts cold, so the whole prefix is billed at the uncached price
   once. This is the "unexpectedly expensive switch" of our interim. The estimator prices it.
2. **Context integrity: an observed Ownership finding.** Switching Nemotron/Groq → Gemini mid-session gave
   `HTTP 400 "Function call is missing a thought_signature in functionCall parts"`. Gemini 3.x
   requires a signature on every earlier tool call, and calls made by another provider have none. Evidence:
   `traces/switch-test-pool-v3-400/decisions.jsonl`, call 1 (the error) and
   `traces/switch-test/decisions.jsonl` (pool v4, after the fix: `foreign_tool_calls_patched: 1`, call succeeds). Fix:
   in `before_provider_request` we add Google's documented placeholder signature only where it is missing,
   and log `foreign_tool_calls_patched`. The cost: Gemini cannot use its own reasoning state for those calls.
3. **Provider quirks follow the model, not the task.** gpt-oss-20b on Groq sometimes emits the tool name
   `read<|channel|>commentary`. Groq rejects it with a 400, and Pi ends the run. Policy v5 steps up to the
   strong model and continues (`step_up.provider_error`). B has no such rule.

## Was the mid-run model change effective?

Test (`traces/switch-test/`): we ran Pi with `ROUTER_FORCE_SWITCH_AT_CALL=1` on a 3-step fix task. For each
call we compare `decided_model` (set in `turn_start`) with the `provider/model` on the assistant message
Pi returns (`served_model`). Result: call 0 groq/gpt-oss-20b, then call 1 google/gemini-3.5-flash-lite,
with `applied_on_this_call: true` from call 1 on. **The change takes effect at the next LLM call.**
`traces/provider-error-test/` shows the v5 recovery the same way.

## Receipt, /route, off switch

- `receipt.json` per task: model mix, list-price cost, tokens, cache hit rate, median latency, step-ups,
  and `estimate_if_pinned_to_A_usd` (same tokens priced at A's model, labelled "estimate").
- `/route` (interactive Pi): the last 10 decisions with rule, confidence, stay vs switch and cache state.
- `ROUTER_OFF=1`: every call pinned to the strong model; still traced.
