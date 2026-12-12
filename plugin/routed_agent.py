"""Harbor agents for this repo, built on Harbor's own Pi adapter (no Pi or Harbor source is copied).

Harbor's adapter already writes one small extension (its max-turns cap) and passes it to Pi with
--extension. We override only the TEXT of that file:

  PiRetry  (configs A and B): max-turns cap + throttle.ts               + Pi retry settings file
  RoutedPi (config Best):     max-turns cap + throttle.ts + router.ts   + Pi retry settings file

The retry settings and the throttle are identical for A, B and Best. Only Best has the router.
"""
import json
import pathlib
import re

from harbor.agents.installed.pi import Pi

HERE = pathlib.Path(__file__).parent
IMPORTS = ('import * as fs from "node:fs";\nimport * as path from "node:path";\n'
           'import { spawn } from "node:child_process";\nimport { createHash } from "node:crypto";\n')


def _strip(src: str, default_name: str) -> str:
    src = re.sub(r'^import .*?;\n', "", src, flags=re.M)
    return re.sub(rf"\nexport default {default_name};\s*$", "\n", src)


def bundle(max_turns: int, with_router: bool) -> str:
    parts = [IMPORTS, _strip((HERE / "throttle.ts").read_text(), "throttleExtension")]
    calls = ["maxTurnsExtension(pi);", "throttleExtension(pi);"]
    if with_router:
        pol = json.loads((HERE / "policy.json").read_text())
        router = (HERE / "router.ts").read_text().replace("/*__POLICY_JSON__*/ null", json.dumps(pol))
        parts.append(_strip(router, "routerExtension"))
        calls.append("routerExtension(pi);")
    cap = Pi._build_max_turns_extension(max_turns).replace(
        "export default function (pi: any)", "function maxTurnsExtension(pi: any)")
    parts.append(cap)
    parts.append("export default function (pi: any) { " + " ".join(calls) + " }\n")
    return "\n".join(parts)


# Identical for A, B and Best.
# 18:30 EAT: provider retries (429/408/409/5xx/network; never 400), max 8, max 65 s server-requested wait.
# 18:40 EAT: agent-level retry delay from 15 s (Gemini puts its retry delay in the body, not a header).
PI_SETTINGS = {"retry": {"enabled": True, "maxRetries": 4, "baseDelayMs": 15000, "maxAgentDelayMs": 65000,
                         "provider": {"maxRetries": 8, "maxRetryDelayMs": 65000}}}


class PiRetry(Pi):
    """A and B: Harbor's Pi adapter + retry settings + rate throttle. No routing."""

    WITH_ROUTER = False

    async def run(self, instruction, environment, context):  # type: ignore[override]
        settings = json.dumps(PI_SETTINGS)
        await self.exec_as_agent(
            environment,
            command='d="${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}"; mkdir -p "$d" && '
            f"printf '%s' '{settings}' > \"$d/settings.json\"",
        )
        return await super().run(instruction, environment, context)

    def _build_max_turns_extension(self, max_turns: int) -> str:  # type: ignore[override]
        # Harbor uploads this text as its cap extension; we make it cap + throttle (+ router).
        return bundle(max_turns, self.WITH_ROUTER)


class RoutedPi(PiRetry):
    """Best: the same + the routing plugin."""

    WITH_ROUTER = True
