#!/usr/bin/env bash
# One task at a time (A and Best share Gemini's 15 RPM). Never overwrites: existing run dirs are skipped.
# .final  = first attempt on pool v4 (quota-limited 429 without retry, or interrupted by stop)
# .final2 = re-attempt after infrastructure fix (Pi retry settings added 18:30 EAT)
set -uo pipefail
REPO=$(cd "$(dirname "$0")/.." && pwd); cd "$REPO"
run() { # cfg task suffix
  KEEP_IMAGES=1 RUN_SUFFIX=$3 scripts/run_config.sh "$1" "$2"
}
mapfile -t TASKS < HELDOUT.md
for T in "${TASKS[@]}"; do
  [ -z "$T" ] && continue
  if [ -e "runs/A/$T.final" ]; then run A "$T" .final2; else run A "$T" .final; fi
  if [ -e "runs/Best/$T.final" ]; then run Best "$T" .final2; else run Best "$T" .final; fi
  IMG=$(grep -m1 "^FROM" ~/scratch/tasks/$T/environment/Dockerfile | awk '{print $2}')
  case "$IMG" in swerebench/*) docker image rm "$IMG" >/dev/null 2>&1 || true;; esac  # only the task image we pulled
  echo "$T" >> runs/.done_AB
done
# B with remaining time, until 21:30 EAT (18:30 UTC); do not start a task after 18:10 UTC.
for T in "${TASKS[@]}"; do
  [ -z "$T" ] && continue
  if [ "$(date -u +%H%M)" -ge 1810 ]; then echo "B: out of time before $T (not run)"; break; fi
  run B "$T" .final
done
echo "QUEUE DONE $(date -u +%FT%TZ)"
