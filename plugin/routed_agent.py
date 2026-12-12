"""Harbor agent = Harbor's built-in Pi adapter + our routing extension.

Harbor's adapter already writes a small max-turns extension and passes it with --extension.
We override only the text of that file: it now contains the max-turns cap AND the router
(router.ts with policy.json embedded). No Pi or Harbor source is copied.
"""
import json
import pathlib
import re

from harbor.agents.installed.pi import Pi

HERE = pathlib.Path(__file__).parent


def bundle(max_turns: int) -> str:
    pol = json.loads((HERE / "policy.json").read_text())
    src = (HERE / "router.ts").read_text()
    src = src.replace("/*__POLICY_JSON__*/ null", json.dumps(pol))
    src = re.sub(r"\nexport default routerExtension;\s*$", "\n", src)
    cap = Pi._build_max_turns_extension(max_turns).replace("export default function (pi: any)", "function maxTurnsExtension(pi: any)")
    return src + "\n" + cap + "\nexport default function (pi: any) { maxTurnsExtension(pi); routerExtension(pi); }\n"


# Same harness setting for A, B and Best (added 18:30 EAT 2026-12-12): let Pi wait out per-minute
# 429s (Gemini free tier: 15 requests/min/model, server says "retryDelay: 12s") instead of ending
# the run on the first 429. Max 8 provider retries, max 65 s server-requested wait.
PI_SETTINGS = {"retry": {"provider": {"maxRetries": 8, "maxRetryDelayMs": 65000}}}


class PiRetry(Pi):
    """Harbor's Pi adapter + Pi retry settings file. No routing (used for A and B)."""

    async def run(self, instruction, environment, context):  # type: ignore[override]
        settings = json.dumps(PI_SETTINGS)
        await self.exec_as_agent(
            environment,
            command='d="${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}"; mkdir -p "$d" && '
            f"printf '%s' '{settings}' > \"$d/settings.json\"",
        )
        return await super().run(instruction, environment, context)


class RoutedPi(PiRetry):
    @staticmethod
    def _build_max_turns_extension(max_turns: int) -> str:  # type: ignore[override]
        return bundle(max_turns)
