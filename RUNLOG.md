# Run log (raw status, from run files; source of truth for RESULTS.md)

## Pilot (quota-limited) - model pool v3, kept untouched

Pool v3: A = google/gemini-3.8-flash, B = openrouter/nvidia/nemotron-3.5-super-vl:free.
Run dirs: `runs/A/<task>` and `runs/B/<task>` (no suffix). These are **pilot, quota-limited** runs and are
NOT used in the main table of RESULTS.md.

Stopped both runners cleanly at ~15:08 UTC (18:08 EAT) on 2026-12-12 after both free quotas ran out:
- Gemini `gemini-3.8-flash` free tier: 429, `quotaValue: "20"` requests/day/project, retryDelay 60868 s (`runs/A/nesquena__hermes-webui-330_interface/*/*/agent/pi.txt`).
- OpenRouter free tier: 429, `X-RateLimit-Limit: 50`/day/account, `limit_source: openrouter_free_tier_daily` (`runs/B/olofk__fusesoc-776_interface/*/*/agent/pi.txt`).

Requests = assistant `message_end` events in `agent/pi.txt` (ok = served, err = error response). Tokens from Harbor `result.json` `agent_result`.

| Config | Task | Status | Reward | Req ok | Req err (429) | Input tok | Cached tok | Output tok | Wall s |
|---|---|---|---|---|---|---|---|---|---|
| A | nesquena__hermes-webui-330_interface | finished, quota-limited (429 mid-task) | 0 | 15 | 4 (1) | 123948 | 86189 | 1224 | 609 |
| A | pyinfra-dev__pyinfra-1679_interface | finished, quota-limited (429 on 1st call) | 0 | 0 | 1 (1) | 0 | 0 | 0 | 56 |
| A | copier-org__copier-2646 | interrupted by stop, no verifier result | none | 0 | 0 | – | – | – | 34 |
| A | olofk__fusesoc-776_interface | not run | – | – | – | – | – | – | – |
| A | sigma67__ytmusicapi-909_interface | not run | – | – | – | – | – | – | – |
| B | sigma67__ytmusicapi-909_interface | finished (complete run) | 0 | 41 | 0 | 1072207 | 958256 | 24116 | 272 |
| B | olofk__fusesoc-776_interface | finished, quota-limited (429 near end) | **1** | 15 | 5 (4) | 155654 | 108400 | 2637 | 107 |
| B | copier-org__copier-2646 | finished, quota-limited (429 on 1st call) | 0 | 0 | 4 (4) | 0 | 0 | 0 | 73 |
| B | pyinfra-dev__pyinfra-1679_interface | finished, quota-limited (429 on 1st call) | 0 | 0 | 4 (4) | 0 | 0 | 0 | 50 |
| B | nesquena__hermes-webui-330_interface | not run (paused placeholder file) | – | – | – | – | – | – | – |

Rule: finished runs are never deleted or overwritten. A re-attempt of a quota-killed task goes to `runs/<cfg>/<task>.retry1`.

## Final - model pool v4 (from 2026-12-12 15:20 UTC)

Pool v4: strong = google/gemini-3.5-flash-lite, cheap = groq/openai/gpt-oss-20b (plugin/policy.yaml v4).
Run dirs: `runs/<cfg>/<task>.final`. Free-tier limits seen on the Groq key (response headers of a test call):
`x-ratelimit-limit-requests: 1000` (per day), `x-ratelimit-limit-tokens: 8000` (per minute).
Gemini 3.5-flash-lite free daily limit: not published; recorded here if hit.

## Attempt labels (pool v4)

- `.final`: quota-limited (429, no retry). Kept.
- `.final2`: re-attempt after an infrastructure fix (retry settings added 18:30 EAT). Kept.
- `.final3`: retry + throttle (≤ 200k input tokens and ≤ 12 requests per rolling 60 s on Gemini; agent retry from 15 s).
  **The main table.** Queue order: A then Best per task, then B in its own tmux window from 20:04 EAT (max 2 runs at once).
- `.fix1`: Best after policy v6 (tool guard), copier + olofk only, 20:28–20:46 EAT. Not blind (KNOWN_GAPS 18).

All `.final3` and `.fix1` runs finished before the cutoffs (A/Best 20:45 EAT, B 21:30 EAT): no task is "not run".
Per-task numbers: RESULTS.md (generated from `results/summary.json`).
- `.fix1` (3 remaining): Best after fix (v6) on nesquena, pyinfra, sigma67, 21:27–21:48 EAT, after PREDICTIONS.md was pushed (commit 1d2d475). 1 / 3 passed.
