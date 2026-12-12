#!/usr/bin/env bash
# One-command install for the routed Pi harness (Ubuntu, Docker already installed and usable by this user).
set -euo pipefail
command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | sh
export PATH="$HOME/.local/bin:$PATH"
uv tool install harbor==0.28.0          # Harbor CLI; Pi itself is installed by Harbor inside each task container
REPO=$(cd "$(dirname "$0")/.." && pwd)
"$(uv tool dir)/harbor/bin/python" "$REPO/plugin/build_policy.py"   # policy.yaml -> policy.json (validated)
[ -f "$HOME/.trp2.env" ] || { umask 077; printf 'GEMINI_API_KEY=\nGROQ_API_KEY=\n' > "$HOME/.trp2.env"; echo "Fill in $HOME/.trp2.env (kept outside the repo)"; }
echo "ok: harbor $(harbor --version 2>/dev/null | tail -1)"
