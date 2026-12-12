#!/usr/bin/env bash
# Final step: rebuild results from run files, check for secrets, commit everything, print the hash.
# Usage: scripts/finish.sh [--dry-run]
set -euo pipefail
REPO=$(cd "$(dirname "$0")/.." && pwd); cd "$REPO"
DRY=${1:-}
python3 scripts/summarize.py . > /dev/null
echo "results/summary.{json,md} rebuilt ($(python3 -c 'import json;print(len(json.load(open("results/summary.json"))))') run attempts)"
# secret scan: key patterns + exact values from ~/.trp2.env (values never printed)
pat='AIza[0-9A-Za-z_-]{20,}|sk-or-v1-[0-9a-f]{20,}|gsk_[0-9A-Za-z]{20,}|AQ\.[A-Za-z0-9_-]{30,}'
hits=$( { grep -rIlE "$pat" . --exclude-dir=.git || true; } | wc -l)
if [ -f "$HOME/.trp2.env" ]; then
  while IFS='=' read -r k v; do [ -n "${v:-}" ] && hits=$((hits + $( { grep -rIlF --exclude-dir=.git -- "$v" . || true; } | wc -l))); done < "$HOME/.trp2.env"
fi
[ "$hits" -eq 0 ] || { echo "ABORT: $hits file(s) contain a key pattern or key value"; exit 1; }
echo "secret scan: clean"
find . -name __pycache__ -prune -exec rm -rf {} + 2>/dev/null || true
if [ "$DRY" = "--dry-run" ]; then git status --short | wc -l | sed 's/^/would commit changes in files: /'; exit 0; fi
git add -A
git commit -q -m "final: runs, traces, results, docs" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" || echo "nothing new to commit"
echo "HEAD $(git rev-parse HEAD)"
