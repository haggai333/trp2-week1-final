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

### F4. copier and olofk: Best 0 vs A 1, twice. The cheap model's search command hung until the agent timeout (routing-caused)
Files: `runs/Best/copier-org__copier-2646.final3/…/agent/pi.txt`, `…/agent/router/decisions.jsonl`, `…/result.json`;
`runs/A/copier-org__copier-2646.final3/…/agent/pi.txt`.

**Shown by the traces:**
- Best started on Groq gpt-oss-20b (policy: start cheap). Its 2 calls (router trace lines 1–2, rule `stay.no_signal`) were:
  1. `ls -R . | head` (finished)
  2. `grep -R "tmp/copier._vcs.clone" -n .. | head`: a recursive grep of the directory *above* the
     repo, with no timeout. `pi.txt` has a `tool_execution_start` for it but **no `tool_execution_end`**.
- `result.json`: `AgentTimeoutError: Agent execution timed out after 1200.0 seconds`. Meta wall-clock 1240 s.
  Only 2 LLM calls were made, both cheap: 3,022 input tokens, $0.00055 at list price.
- No router rule could react. The router acts per LLM call, and the hung tool call meant **no further call was made**.
  No provider error happened, so `step_up.provider_error` did not fire. No command finished, so failed-command
  and no-progress signals never accumulated.
- A, on Gemini from call 1: `git status`, then `git grep -i "clone"` (scoped to the repo, `timeout: 30`) → read
  `copier/_vcs.py` → edits → 4 pytest iterations → passed at call 34 (reward 1).

**Hypotheses (not shown by the files):**
- `..` resolves to a very large tree (for example the container root), so the grep runs far beyond 20 min. We did not
  record the container's working directory.
- The cheap model's habits (no `timeout` argument, searching outside the repo) are typical of gpt-oss-20b.
  n = 1, so this is not established.

**Same failure on olofk** (`runs/Best/olofk__fusesoc-776_interface.final3/…`): 3 Groq calls: `ls -R`, then
`sed -n '1,200p' fusesoc/fusesoc.py`, then `grep -R "parse_errors" -n ..` (started, never ended). The run ends with
`AgentTimeoutError` after 1200 s, wall 1239 s, $0.0018 at list price. A passed this task with 41 Gemini calls.

**What this shows:** the router decides **per LLM call**. A tool call that never returns means no next LLM call,
so the router is **blind**: no signal, no step-up, no switch. **2 of Best's 4 losses so far** came from this. With
n = 2 it is a **pattern, not proof**.

**Matches:** none of the three interim scenarios. New class: *a cheap-model action failure the router cannot see*.
**Fix (policy v6, built after these two runs):** the tool guard in `router.ts` (`tool_call` hook). It sets a 60 s default
timeout on every bash call (cap 300 s) and blocks `grep/rg/find/ls/du/tree` on `..` or `/`, explaining why to the agent.
Offline test: `traces/offline-tests/tool-guard/`. Deploy time and commit: `runs/fix1_deploy.txt`. Re-run as
"Best, after fix" on copier and olofk only (`.fix1`). The original Best runs are unchanged. The fix was built after seeing
these held-out failures, so `.fix1` is not a blind result (KNOWN_GAPS.md).

### F4b. copier and olofk, Best after fix (`.fix1`, policy v6): no hang, still 0. The turn cap ran out
- **Shown** (`runs/Best/copier-org__copier-2646.fix1/…`): the tool guard set a 60 s timeout on 4 bash calls
  (`agent/router/decisions.jsonl`, `level: "tool_guard"`). No search left the repo. After 4 Groq calls,
  `step_up.no_progress` moved the run to Gemini. Gemini made 37 calls (reads and in-repo greps, **no edit**), then
  the run was aborted: `pi.txt` has 41 `turn_end` events, and the last assistant message is `stopReason: "aborted"`. Reward 0, wall 286 s, $0.055.
- **Fact (cap scope):** the 40-turn cap counts **all turns, all models**. Harbor's max-turns extension (`_build_max_turns_extension`
  in `harbor/agents/installed/pi.py`, 0.28.0; reused unchanged in our bundle) increments one counter on every
  `turn_end`, with no model check, and calls `ctx.abort()` at 40. The trace agrees: 4 Groq + 37 Gemini = 41 turns, the last one aborted.
- **olofk `.fix1` is the same shape:** the guard blocked `grep -R "parse_errors" -n .. | head` (the command that hung
  in `.final3`) and set a 60 s timeout on `ls -R`. Groq hit a 413 at call 3 (`step_up.provider_error`, decisions.jsonl
  line 7). Gemini made 37 calls and hit the cap (41 `turn_end`, last `aborted`). Reward 0, wall 772 s, $0.1446.
  A passed olofk using 41 Gemini turns.
- **HYPOTHESIS (n = 2):** the cheap model's turns are taken from the strong model's budget. A passed copier at call 34
  with all 40 turns on Gemini. Best's Gemini phase had at most 36 turns left and hit the cap at its 37th call
  without editing. Possible fix (not built): count the cap per model, or give the step-up target a fresh budget.

### F5. pyinfra: a real-run step-down went straight into Groq's 413 (policy-caused)
- Trace `runs/Best/pyinfra-dev__pyinfra-1679_interface.final3/…/agent/router/decisions.jsonl`:
  - line 2 (call 1): Groq "Tool call validation failed" (bash parameters).
  - line 3: `step_up.provider_error` → Gemini.
  - line 16 (call 14): `engine:step_down.clean_turns(9)` → Groq, which answered
    `413 Request too large for model openai/gpt-oss-20b`.
  - line 17: `step_up.provider_error` → back to Gemini.
- **Shown** (line 16): prefix **38,381 tokens**, cache `warm`, stay $0.006766 vs switch $0.007276, estimated saving
  $0.002354 per later call, payback 0.22 calls. So the estimator *approved* the step-down. Groq's free tier
  accepts 8,000 tokens per minute (`x-ratelimit-limit-tokens: 8000`, RUNLOG.md), less than this single request.
  Nothing checked *capacity*. Result: one wasted call and one extra cold-cache switch back.
- **Matches:** *The unexpectedly expensive switch*, closest in spirit: a switch that the estimator judged
  acceptable but that cost more than staying. Here the cause was capacity, not cache state.
- **Fix (not built):** a step-down guard. Do not move to a model whose per-request token limit is below the current prefix.

### F6. Estimate mismatches (G1 check, logged, not hidden)
20 `estimate_check.mismatch` records in 7 Best runs (estimator said warm, provider reported 0 cached tokens):
- 10 on served Groq calls (1,563–4,996 input tokens). Groq reported no cached tokens on these short early prompts.
  The estimator assumes its 2 h TTL means warm. **Lesson:** a published TTL is not a cache hit; use observed hits.
- 8 on error or aborted calls with no usage (413s, the final aborted call). Not real misses; the check should skip them.
- 2 genuine Gemini misses: pyinfra calls 28–29 (lines 31–32), 33,351 input tokens, 0 cached.
**Matches:** *The unexpectedly expensive switch* (G1 is the guard from it). The guard did its job: it logged the
disagreement. It did not change a decision.

### F7. Compaction (G2) and floors (G3): not exercised on held-out runs
No `session_compact` event and no floor path (`payments/`, `auth/`, `billing/`, `security/`) in any Best run.
These guards are shown only by offline tests (`traces/offline-tests/`). No claim about them rests on held-out data.

### F8. Other `.final3` failures (no routing cause shown)
- A nesquena, A pyinfra, A sigma67: 0. A sigma67 ended with AgentTimeoutError at 1200 s; 883 s of its wall time was
  throttle wait (`throttle.jsonl`), so the throttle cost A this run's time budget. Pinned runs, no router involved.
- B: 0 / 5. B pyinfra and B copier hung on `grep -R … ..` exactly like Best (F4). B nesquena and B olofk ended with
  Groq "attempted to call tool 'search'" (a tool that does not exist); B sigma67 ended after 3 turns with "parameters
  for tool edit did not match schema". All F2's class (malformed tool call, 400, never retried). B has no step-up by design.
- Best nesquena, pyinfra, sigma67: stepped up early, then Gemini failed the task like A did on the same tasks.
