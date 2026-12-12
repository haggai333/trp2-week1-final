| Config | Attempt | Passed / run (of 5) | Cost per passed task $ (uncached / cached / output) | Total cost $ | Cache hit rate | Median latency / call (ms) | Median wall-clock / task s (excl. throttle wait) | Switches | Calls per model | Step-ups |
|---|---|---|---|---|---|---|---|---|---|---|
| A: Pi pinned strong | .final3 | 2 / 5 | 0.3890 (0.2095 / 0.0781 / 0.1014) | 0.7780 | 78.8% | 4206 | 535 (314) | 0 | gemini-3.5-flash-lite: 163 | — |
| B: Pi pinned cheap | .final3 | 0 / 5 | no passes | 0.0056 | 11.1% | 462 | 129 (129) | 0 | openai/gpt-oss-20b: 16 | — |
| Best: Pi + router | .final3 | 0 / 5 | no passes | 0.3221 | 85.2% | 1390 | 389 (186) | 5 | openai/gpt-oss-20b: 16; gemini-3.5-flash-lite: 102 | {"step_up.provider_error": 4} |
| Best: Pi + router **after fix (v6), 2 tasks only** | .fix1 | 0 / 2 | no passes | 0.2000 | 88.9% | 8198 | 529 (168) | 2 | openai/gpt-oss-20b: 8; gemini-3.5-flash-lite: 74 | {"step_up.no_progress": 1, "step_up.provider_error": 1} |
| Best: Pi + router **after fix (v6), 3 remaining tasks (predicted first)** | .fix1 | 1 / 3 | 0.2778 (0.0839 / 0.0820 / 0.1119) | 0.2778 | 90.4% | 2368 | 420 (124) | 3 | openai/gpt-oss-20b: 11; gemini-3.5-flash-lite: 68 | {"step_up.no_progress": 2, "step_up.provider_error": 1} |
