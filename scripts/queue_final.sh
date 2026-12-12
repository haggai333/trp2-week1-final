#!/usr/bin/env bash
# One task at a time (A and Best share Gemini's free-tier per-minute quota). Never overwrites.
# Attempt labels (see RUNLOG.md):
#   .final  = first attempt on pool v4: quota-limited (429, no retry) or interrupted by stop
#   .final2 = re-attempt after retry settings (18:30 EAT): still quota-limited (input tokens/min)
#   .final3 = attempt with identical retry settings + rate throttle (18:45 EAT) for A, B and Best
# Hard cutoff: no new A/Best task after 20:45 EAT (17:45 UTC); B only until 21:30 EAT (no start after 18:10 UTC).
set -uo pipefail
REPO=$(cd "$(dirname "$0")/.." && pwd); cd "$REPO"
SUF=.final3
run() { KEEP_IMAGES=1 RUN_SUFFIX=$SUF scripts/run_config.sh "$1" "$2"; }
late() { [ "$(date -u +%H%M)" -ge "$1" ]; }
mapfile -t TASKS < HELDOUT.md
for T in "${TASKS[@]}"; do
  [ -z "$T" ] && continue
  for C in A Best; do
    if late 1745; then echo "CUTOFF: $C $T not run (quota/time)"; continue; fi
    run "$C" "$T"
  done
  IMG=$(grep -m1 "^FROM" ~/scratch/tasks/$T/environment/Dockerfile | awk '{print $2}')
  case "$IMG" in swerebench/*) docker image rm "$IMG" >/dev/null 2>&1 || true;; esac  # only the task image we pulled
done
for T in "${TASKS[@]}"; do
  [ -z "$T" ] && continue
  if late 1810; then echo "CUTOFF: B $T not run (time)"; continue; fi
  run B "$T"
  IMG=$(grep -m1 "^FROM" ~/scratch/tasks/$T/environment/Dockerfile | awk '{print $2}')
  case "$IMG" in swerebench/*) docker image rm "$IMG" >/dev/null 2>&1 || true;; esac
done
echo "QUEUE DONE $(date -u +%FT%TZ)"
