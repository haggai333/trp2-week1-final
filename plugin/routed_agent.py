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


class RoutedPi(Pi):
    @staticmethod
    def _build_max_turns_extension(max_turns: int) -> str:  # type: ignore[override]
        return bundle(max_turns)
