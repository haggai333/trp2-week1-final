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

## Scoring (added after the runs, 22:28 EAT)

All 3 runs finished (21:27–21:48 EAT, `runs/fix1b.console.log`); none is "not run". Outcomes come from
`verifier/reward.txt`, `agent/router/receipt.json` (`step_ups`) and the last assistant message in `agent/pi.txt`.

| Task | Pass | ≥1 step-up | 413/429 ended run | Evidence |
|---|---|---|---|---|
| nesquena | 0 | 1 (`step_up.no_progress`) | 0 | 41 calls, 0 error calls; last call `aborted` (turn cap), not a 413/429 |
| pyinfra | **1** | 1 (`step_up.no_progress`) | **1** | 34 calls; call 34 (Gemini) ended in a 429 and the run stopped there, but the fix was already in place: reward 1 |
| sigma67 | 0 | 1 (`step_up.provider_error`) | **1** | 4 calls: call 3 Groq parse error → step-up, call 4 Gemini 429, run ended |

Brier score = (p − outcome)²:

| Task | P(pass) | P(step-up) | P(413/429 ends) |
|---|---|---|---|
| nesquena | (0.10 − 0)² = 0.0100 | (0.90 − 1)² = 0.0100 | (0.10 − 0)² = 0.0100 |
| pyinfra | (0.10 − 1)² = 0.8100 | (0.90 − 1)² = 0.0100 | (0.15 − 1)² = 0.7225 |
| sigma67 | (0.05 − 0)² = 0.0025 | (0.90 − 1)² = 0.0100 | (0.10 − 1)² = 0.8100 |
| **mean** | **0.2742** | **0.0100** | **0.5142** |

**Overall mean Brier (9 predictions): 2.3950 / 9 = 0.2661.** For reference, saying 0.5 for everything scores 0.25.

**Calibration, honestly (n = 3 tasks, 9 predictions; this says little):**
- Step-ups: well calibrated (3 / 3 as predicted at 0.90).
- Pass: I was confidently wrong once. I said 0.10 for pyinfra and it passed, the first Best pass on any task. v6 does
  not target the earlier pyinfra failure, so this may be run-to-run noise rather than the fix (n = 1, no repeats).
- 413/429 ending the run: badly calibrated. I said 0.10–0.15 because no `.final3`/`.fix1` run had been ended by one,
  but 2 / 3 ended on a Gemini **429** (not a Groq 413). The runs were back to back late in a day of calls, so the
  Gemini quota was likely closer to its limit than in earlier runs; I did not factor that in.
- Overall I was worse than a constant 0.5 guess (0.2661 vs 0.25), driven by the two 429 predictions and the pyinfra pass.
