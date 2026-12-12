#!/usr/bin/env bash
# 1) wait until Best/sigma67 .final3 has loaded the pre-fix router (its live router trace exists),
# 2) deploy policy v6 (tool guard) into plugin/ and commit (time + hash -> runs/fix1_deploy.txt),
# 3) when Best/sigma67 finishes, stop queue3 before its B phase (B runs in its own window),
# 4) run "Best, after fix" on copier + olofk into .fix1; hard stop 21:15 EAT (18:15 UTC).
set -uo pipefail
cd ~/trp2-week1-final
T=sigma67__ytmusicapi-909_interface
until ls runs/Best/$T.final3/*/*/agent/router/decisions.jsonl >/dev/null 2>&1; do sleep 5; done
echo "[$(date -u +%FT%TZ)] Best/$T loaded pre-fix router; deploying v6"
cp ~/scratch/fixrepo/plugin/router.ts ~/scratch/fixrepo/plugin/policy.yaml ~/scratch/fixrepo/plugin/policy.json plugin/
cp ~/scratch/fixrepo/plugin/test/offline.test.ts plugin/test/
env -u GEMINI_API_KEY -u GROQ_API_KEY ~/scratch/pi/node_modules/.bin/jiti plugin/test/offline.test.ts > /tmp/offline_v6.txt 2>&1; tail -1 /tmp/offline_v6.txt
git add plugin/router.ts plugin/policy.yaml plugin/policy.json plugin/test/offline.test.ts traces/offline-tests
git commit -q -m "policy v6: tool guard (bash timeout 60 s default / 300 s cap; block grep/find/ls on .. or /) after Best hung on copier + olofk; offline test" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
echo "deployed_utc=$(date -u +%FT%TZ) commit=$(git rev-parse --short HEAD) $(tail -1 /tmp/offline_v6.txt)" | tee runs/fix1_deploy.txt
until [ -e runs/Best/$T.final3.meta.json ]; do sleep 2; done
tmux send-keys -t final:queue3 C-c; sleep 3; tmux send-keys -t final:queue3 C-c
echo "[$(date -u +%FT%TZ)] Best/$T done; queue3 stopped before its B phase"
secs=$(( $(date -u -d "18:15" +%s) - $(date -u +%s) ))
[ "$secs" -gt 60 ] || { echo "CUTOFF: no time for .fix1"; exit 0; }
timeout --signal=INT "$secs" bash -c '
for X in copier-org__copier-2646 olofk__fusesoc-776_interface; do
  KEEP_IMAGES=1 RUN_SUFFIX=.fix1 scripts/run_config.sh Best "$X"
done; echo FIX1-DONE'
echo "[$(date -u +%FT%TZ)] fix1 window finished (timeout or done)"
