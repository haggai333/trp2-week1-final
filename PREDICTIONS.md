# Predictions — "Best after fix" (policy v6, tool guard) on the 3 remaining held-out tasks

**Written and committed BEFORE these runs started.** The commit time of this file on GitHub
(https://github.com/haggai333/trp2-week1-final) is the proof. No prediction is made for any run that already happened.

Run setup to be predicted: `scripts/run_config.sh Best <task>` with `RUN_SUFFIX=.fix1`, policy v6 (plugin commit
`62dbbd8`, same as copier/olofk `.fix1`), same Pi retry + throttle settings as `.final3`, max 40 turns, one attempt per
task, hard stop 22:35 EAT. Any task not started by then is recorded as "not run (quota/time)" and not scored.

Definitions (all read from run files after the run):
- **pass** = Harbor reward 1 (`result.json`).
- **step-up** = at least one router step-up that changed the model (`agent/router/receipt.json` / `decisions.jsonl`).
- **413/429 ends the run** = the agent stops because of a provider 413 or 429 error (not recovered by retry or step-up),
  i.e. the last model call is a 413/429 error and the trial ends without the agent finishing or timing out.

| Task | P(pass) | P(≥1 step-up) | P(413/429 ends run) | Reason (from earlier runs) |
|---|---|---|---|---|
| nesquena__hermes-webui-330_interface | 0.10 | 0.90 | 0.10 | A, B and Best `.final3` all failed; Best `.final3` stepped up on a Groq 413 after 4 calls and the retry kept the run alive. |
| pyinfra-dev__pyinfra-1679_interface | 0.10 | 0.90 | 0.15 | A, B and Best `.final3` all failed; Best stepped up twice on 413s (one after a step-down, F5), so more Groq exposure. |
| sigma67__ytmusicapi-909_interface | 0.05 | 0.90 | 0.10 | A (timed out) and Best `.final3` failed; Best hit the shared 40-turn cap (4 Groq + 37 Gemini), F4b. |

Why: every Best run so far (5 / 5 with a receipt) stepped up, mostly on a Groq 413 (8k tokens/min free tier). With
retry + throttle, no `.final3`/`.fix1` run was ended by a 413/429 (those errors were recovered), so that risk is low
but not zero. v6 only fixes hangs, which these 3 tasks never had, so I expect no change in pass rate (0 / 3 before).

Scoring (to be added after the runs): Brier score = (p − outcome)², outcome 1 or 0, per prediction and mean overall.
