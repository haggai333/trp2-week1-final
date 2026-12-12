# MEMO: model routing for Copperline's coding agent

**To:** VP Engineering, Copperline · **From:** Haggai Alehegn · **Date:** 2026-12-12

## Recommendation

**Do not turn routing on for production yet. Run the agent pinned to the strong model.** In our test on 5 real
held-out tasks, the strong model alone (A) solved 2. The router (Best) solved 0 and saved about 1–3 % on the tokens
it did use. Each task was run once, so this is a pattern to act on, not proof.

**How to turn routing off:** set `ROUTER_OFF=1` in the agent's environment (or `routing_enabled: false` in
`plugin/policy.yaml`). Every call then uses the strong model, and each decision is still logged. No restart of other
services is needed.

## What we found

1. **The cheap model barely got used.** In all 7 router runs, the cheap model (Groq gpt-oss-20b, free tier)
   handled at most 4 calls. In 5 runs the router stepped up to the strong model as designed, 6 step-ups in total: 5 because Groq
   returned an error (4 × "request too large", 1 × malformed tool call) and 1 because the work stalled. After that the strong model did the work, so cost was close to running it alone.
2. **A stuck command blinds the router.** It decides once per model call. In 2 runs, both on tasks the strong model
   solved, the cheap model started a search over the whole disk that never finished, and the task timed out after 20
   minutes. A guard that times out commands and blocks those searches now exists and worked in a re-run. It did not
   win the tasks back (0 of 2).
3. **Hypothesis (2 cases): the cheap model's turns come out of the strong model's turn budget.** The agent stops at
   40 turns, counted across both models. On both re-runs the strong model ran out of turns at its 37th call without
   finishing. The strong model alone passed one of them at call 34.
4. **The "cheap" model is not cheap enough here.** Our rule asks for ≥ 3× cheaper. Groq is 1.8× cheaper on input,
   6.9× on output, and **2.8× more expensive on cached input**, which dominates long agent sessions. Moving to it on a
   warm cache can raise cost, and one step-down in our runs did exactly that. We chose this pair for free-tier quota.

## What would change the recommendation

A cheap model that is ≥ 3× cheaper on cached input and accepts our prompt size (Groq's free tier allows 8,000
tokens per minute; our prompts reach 38,000), a turn budget per model, and repeated runs (≥ 3 per task) that show
routing matching the strong model's pass rate.

Evidence: RESULTS.md (tables), CLAIMS.md (claims 2–7 with trace lines), FAILURES.md F4, F4b, F5.
