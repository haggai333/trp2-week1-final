#!/usr/bin/env bash
# Usage: scripts/run_config.sh <A|B|Best> [task_id ...]
# Runs Harbor sequentially (one task at a time) and removes only the task image it pulled.
set -uo pipefail
CFG=$1; shift
REPO=$(cd "$(dirname "$0")/.." && pwd)
export PATH=$HOME/.local/bin:$PATH
set -a; . "$HOME/.trp2.env"; set +a          # keys live outside the repo
PI_VERSION=1.10.0
MAX_TURNS=${MAX_TURNS:-40}                   # quota cap per task
case $CFG in
  A)    MODEL=google/gemini-3.5-flash-lite; AGENT=routed_agent:PiRetry; EXTRA=() ;;
  B)    MODEL=groq/openai/gpt-oss-20b; AGENT=routed_agent:PiRetry; EXTRA=() ;;
  Best) MODEL=google/gemini-3.5-flash-lite; AGENT=routed_agent:RoutedPi; EXTRA=(ROUTER) ;;
esac
TASKS=("$@"); [ ${#TASKS[@]} -eq 0 ] && mapfile -t TASKS < "$REPO/HELDOUT.md"
mkdir -p "$REPO/runs/$CFG"
for T in "${TASKS[@]}"; do
  [ -z "$T" ] && continue
  OUT="$REPO/runs/$CFG/$T${RUN_SUFFIX:-}"
  if [ -e "$OUT" ]; then echo "skip $T (exists, never overwrite)"; continue; fi
  IMG=$(grep -m1 "^FROM" ~/scratch/tasks/$T/environment/Dockerfile 2>/dev/null | awk "{print \$2}")
  HAD=0; [ -n "$IMG" ] && docker image inspect "$IMG" >/dev/null 2>&1 && HAD=1
  RX=(); if [ "${EXTRA[*]}" = ROUTER ]; then RX=(--ae ROUTER_TRACE_DIR=/logs/agent/router --ae ROUTER_TASK_ID=$T --ae ROUTER_ENGINE=${ROUTER_ENGINE:-rules}); [ "${ROUTER_OFF:-0}" = 1 ] && RX+=(--ae ROUTER_OFF=1); fi
  echo "[$(date -u +%FT%TZ)] START $CFG $T"
  start=$(date +%s)
  PYTHONPATH="$REPO/plugin:${PYTHONPATH:-}" harbor run -y -t "swe-rebench/$T" -a "$AGENT" -m "$MODEL" \
    --ak version=$PI_VERSION --ak max_turns=$MAX_TURNS "${RX[@]}" \
    --ae GEMINI_API_KEY="$GEMINI_API_KEY" --ae GROQ_API_KEY="$GROQ_API_KEY" \
    --override-memory-mb 3072 --agent-timeout-multiplier 0.4 -o "$OUT" --job-name "$CFG-$T${RUN_SUFFIX:-}" 2>&1 | grep -vE "SyntaxWarning|no-package" | tee "$OUT.log"
  echo "{\"config\":\"$CFG\",\"task\":\"$T\",\"model\":\"$MODEL\",\"pi_version\":\"$PI_VERSION\",\"max_turns\":$MAX_TURNS,\"wall_clock_s\":$(( $(date +%s)-start ))}" > "$OUT.meta.json"
  # remove only task images we pulled ourselves
  if [ "${KEEP_IMAGES:-0}" != 1 ]; then  # queue_final.sh removes images itself after A+Best
    if [ $HAD -eq 0 ] && [ -n "$IMG" ]; then docker image rm "$IMG" >/dev/null 2>&1; fi
    docker images --format "{{.Repository}}:{{.Tag}}" | grep -E "^hb__|swe-rebench|$T" | xargs -r docker image rm >/dev/null 2>&1
  fi
  echo "[$(date -u +%FT%TZ)] END $CFG $T"
done
