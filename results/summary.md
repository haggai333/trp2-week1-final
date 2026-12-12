| cfg | task | attempt | reward | calls (err/429) | in uncached | cached | out | cache hit | cost $ (uncached/cached/out) | median ms/call | wall s (excl. throttle) | switches | per-model calls | router step-ups |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A | nesquena__hermes-webui-330_interface | pilot | 0 | 19 (4/1) | 37759 | 86189 | 1224 | 0.6954 | 0.0394 (0.0283/0.0065/0.0046) | 33645 | 609 (None) | 0 | gemini-3.8-flash:19 |  |
| A | nesquena__hermes-webui-330_interface | .final | 0 | 18 (2/1) | 53038 | 170792 | 2250 | 0.763 | 0.0267 (0.0159/0.0051/0.0056) | 782.5 | 74 (None) | 0 | gemini-3.5-flash-lite:18 |  |
| A | nesquena__hermes-webui-330_interface | .final2 | 0 | 20 (2/1) | 71856 | 268606 | 2869 | 0.7889 | 0.0368 (0.0216/0.0081/0.0072) | 954.0 | 147 (None) | 0 | gemini-3.5-flash-lite:20 |  |
| A | nesquena__hermes-webui-330_interface | .final3 | None | 0 (0/0) | 0 | 0 | 0 | None | 0.0000 (0.0000/0.0000/0.0000) | None | None (None) | 0 |  |  |
| A | pyinfra-dev__pyinfra-1679_interface | pilot | 0 | 1 (1/1) | 0 | 0 | 0 | None | 0.0000 (0.0000/0.0000/0.0000) | None | 56 (None) | 0 | gemini-3.8-flash:1 |  |
| A | pyinfra-dev__pyinfra-1679_interface | .final | 0 | 17 (1/1) | 55659 | 154942 | 4575 | 0.7357 | 0.0328 (0.0167/0.0046/0.0114) | 956.0 | 71 (None) | 0 | gemini-3.5-flash-lite:17 |  |
| A | copier-org__copier-2646 | pilot | None | 0 (0/0) | 0 | 0 | 0 | None | 0.0000 (0.0000/0.0000/0.0000) | None | 34 (None) | 0 |  |  |
| A | copier-org__copier-2646 | .final | None | 13 (0/0) | 46311 | 136627 | 2687 | 0.7468 | 0.0247 (0.0139/0.0041/0.0067) | 927 | 94 (None) | 0 | gemini-3.5-flash-lite:13 |  |
| B | pyinfra-dev__pyinfra-1679_interface | pilot | 0 | 4 (4/4) | 0 | 0 | 0 | None | 0.0000 (0.0000/0.0000/0.0000) | None | 50 (None) | 0 | nvidia/nemotron-3.5-super-vl:free:4 |  |
| B | copier-org__copier-2646 | pilot | 0 | 4 (4/4) | 0 | 0 | 0 | None | 0.0000 (0.0000/0.0000/0.0000) | None | 73 (None) | 0 | nvidia/nemotron-3.5-super-vl:free:4 |  |
| B | olofk__fusesoc-776_interface | pilot | 1 | 20 (5/4) | 47254 | 108400 | 2637 | 0.6964 | 0.0105 (0.0071/0.0022/0.0012) | 1955 | 107 (None) | 0 | nvidia/nemotron-3.5-super-vl:free:20 |  |
| B | olofk__fusesoc-776_interface | .final | 0 | 2 (1/0) | 1556 | 0 | 44 | 0.0 | 0.0003 (0.0003/0.0000/0.0000) | 568 | 42 (None) | 0 | openai/gpt-oss-20b:2 |  |
| B | sigma67__ytmusicapi-909_interface | pilot | 0 | 41 (0/0) | 113951 | 958256 | 24116 | 0.8937 | 0.0476 (0.0171/0.0192/0.0113) | 3773.0 | 272 (None) | 0 | nvidia/nemotron-3.5-super-vl:free:41 |  |
| Best | nesquena__hermes-webui-330_interface | .final | None | 0 (0/0) | 0 | 0 | 0 | None | 0.0000 (0.0000/0.0000/0.0000) | None | 30 (None) | 0 |  | "" |
| Best | nesquena__hermes-webui-330_interface | .final2 | None | 0 (0/0) | 0 | 0 | 0 | None | 0.0000 (0.0000/0.0000/0.0000) | None | 28 (None) | 0 |  | "" |
