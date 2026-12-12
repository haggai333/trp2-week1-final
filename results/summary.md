| cfg | task | attempt | reward | calls (err/429) | in uncached | cached | out | cache hit | cost $ (uncached/cached/out) | median ms/call | wall s (excl. throttle) | switches | per-model calls | router step-ups |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A | nesquena__hermes-webui-330_interface | pilot | 0 | 19 (4/1) | 37759 | 86189 | 1224 | 0.6954 | 0.0394 (0.0283/0.0065/0.0046) | 33645 | 609 (None) | 0 | gemini-3.8-flash:19 |  |
| A | nesquena__hermes-webui-330_interface | .final | 0 | 18 (2/1) | 53038 | 170792 | 2250 | 0.763 | 0.0267 (0.0159/0.0051/0.0056) | 782.5 | 74 (None) | 0 | gemini-3.5-flash-lite:18 |  |
| A | nesquena__hermes-webui-330_interface | .final2 | 0 | 20 (2/1) | 71856 | 268606 | 2869 | 0.7889 | 0.0368 (0.0216/0.0081/0.0072) | 954.0 | 147 (None) | 0 | gemini-3.5-flash-lite:20 |  |
| A | nesquena__hermes-webui-330_interface | .final3 | 0 | 27 (8/0) | 469393 | 401303 | 14282 | 0.4609 | 0.1886 (0.1408/0.0120/0.0357) | 1267 | 448 (332.1) | 0 | gemini-3.5-flash-lite:27 |  |
| A | pyinfra-dev__pyinfra-1679_interface | pilot | 0 | 1 (1/1) | 0 | 0 | 0 | None | 0.0000 (0.0000/0.0000/0.0000) | None | 56 (None) | 0 | gemini-3.8-flash:1 |  |
| A | pyinfra-dev__pyinfra-1679_interface | .final | 0 | 17 (1/1) | 55659 | 154942 | 4575 | 0.7357 | 0.0328 (0.0167/0.0046/0.0114) | 956.0 | 71 (None) | 0 | gemini-3.5-flash-lite:17 |  |
| A | pyinfra-dev__pyinfra-1679_interface | .final3 | 0 | 25 (6/0) | 162231 | 140953 | 13407 | 0.4649 | 0.0864 (0.0487/0.0042/0.0335) | 860 | 326 (313.8) | 0 | gemini-3.5-flash-lite:25 |  |
| A | copier-org__copier-2646 | pilot | None | 0 (0/0) | 0 | 0 | 0 | None | 0.0000 (0.0000/0.0000/0.0000) | None | 34 (None) | 0 |  |  |
| A | copier-org__copier-2646 | .final | None | 13 (0/0) | 46311 | 136627 | 2687 | 0.7468 | 0.0247 (0.0139/0.0041/0.0067) | 927 | 94 (None) | 0 | gemini-3.5-flash-lite:13 |  |
| A | copier-org__copier-2646 | .final3 | 1 | 34 (0/0) | 130651 | 1240642 | 16982 | 0.9047 | 0.1189 (0.0392/0.0372/0.0425) | 5778.5 | 535 (206.5) | 0 | gemini-3.5-flash-lite:34 |  |
| A | olofk__fusesoc-776_interface | .final3 | 1 | 41 (0/0) | 142943 | 1332215 | 18711 | 0.9031 | 0.1296 (0.0429/0.0400/0.0468) | 5647.5 | 559 (165.1) | 0 | gemini-3.5-flash-lite:41 |  |
| A | sigma67__ytmusicapi-909_interface | .final3 | 0 | 36 (3/0) | 491634 | 2088994 | 17729 | 0.8095 | 0.2545 (0.1475/0.0627/0.0443) | 4206 | 1238 (355.3) | 0 | gemini-3.5-flash-lite:36 |  |
| B | nesquena__hermes-webui-330_interface | .final3 | 0 | 5 (1/0) | 13439 | 0 | 141 | 0.0 | 0.0023 (0.0023/0.0000/0.0001) | 9483.0 | 129 (129.0) | 0 | openai/gpt-oss-20b:5 |  |
| B | pyinfra-dev__pyinfra-1679_interface | pilot | 0 | 4 (4/4) | 0 | 0 | 0 | None | 0.0000 (0.0000/0.0000/0.0000) | None | 50 (None) | 0 | nvidia/nemotron-3.5-super-vl:free:4 |  |
| B | pyinfra-dev__pyinfra-1679_interface | .final3 | 0 | 1 (0/0) | 1430 | 512 | 461 | 0.2636 | 0.0005 (0.0002/0.0000/0.0002) | 1213 | 1238 (1238.0) | 0 | openai/gpt-oss-20b:1 |  |
| B | copier-org__copier-2646 | pilot | 0 | 4 (4/4) | 0 | 0 | 0 | None | 0.0000 (0.0000/0.0000/0.0000) | None | 73 (None) | 0 | nvidia/nemotron-3.5-super-vl:free:4 |  |
| B | copier-org__copier-2646 | .final3 | 0 | 4 (0/0) | 7748 | 512 | 201 | 0.062 | 0.0014 (0.0013/0.0000/0.0001) | 462.5 | 1240 (1240.0) | 0 | openai/gpt-oss-20b:4 |  |
| B | olofk__fusesoc-776_interface | pilot | 1 | 20 (5/4) | 47254 | 108400 | 2637 | 0.6964 | 0.0105 (0.0071/0.0022/0.0012) | 1955 | 107 (None) | 0 | nvidia/nemotron-3.5-super-vl:free:20 |  |
| B | olofk__fusesoc-776_interface | .final | 0 | 2 (1/0) | 1556 | 0 | 44 | 0.0 | 0.0003 (0.0003/0.0000/0.0000) | 568 | 42 (None) | 0 | openai/gpt-oss-20b:2 |  |
| B | olofk__fusesoc-776_interface | .final3 | 0 | 3 (1/0) | 1877 | 2048 | 98 | 0.5218 | 0.0005 (0.0003/0.0002/0.0000) | 344.0 | 41 (41.0) | 0 | openai/gpt-oss-20b:3 |  |
| B | sigma67__ytmusicapi-909_interface | pilot | 0 | 41 (0/0) | 113951 | 958256 | 24116 | 0.8937 | 0.0476 (0.0171/0.0192/0.0113) | 3773.0 | 272 (None) | 0 | nvidia/nemotron-3.5-super-vl:free:41 |  |
| B | sigma67__ytmusicapi-909_interface | .final3 | 0 | 3 (1/0) | 4329 | 512 | 106 | 0.1058 | 0.0008 (0.0007/0.0000/0.0000) | 396.5 | 52 (52.0) | 0 | openai/gpt-oss-20b:3 |  |
| Best | nesquena__hermes-webui-330_interface | .final | None | 0 (0/0) | 0 | 0 | 0 | None | 0.0000 (0.0000/0.0000/0.0000) | None | 30 (None) | 0 |  | "" |
| Best | nesquena__hermes-webui-330_interface | .final2 | None | 0 (0/0) | 0 | 0 | 0 | None | 0.0000 (0.0000/0.0000/0.0000) | None | 28 (None) | 0 |  | "" |
| Best | nesquena__hermes-webui-330_interface | .final3 | 0 | 41 (1/0) | 144800 | 910301 | 7477 | 0.8628 | 0.0877 (0.0421/0.0273/0.0182) | 1390 | 380 (116.4) | 1 | openai/gpt-oss-20b:4; gemini-3.5-flash-lite:37 | {"step_up.provider_error": 1} |
| Best | nesquena__hermes-webui-330_interface | .fix1 | 0 | 41 (0/0) | 159391 | 1811704 | 15801 | 0.9191 | 0.1402 (0.0467/0.0544/0.0392) | 4272.0 | 728 (124.1) | 1 | openai/gpt-oss-20b:4; gemini-3.5-flash-lite:37 | {"step_up.no_progress": 1} |
| Best | pyinfra-dev__pyinfra-1679_interface | .final3 | 0 | 31 (4/0) | 157660 | 773771 | 19983 | 0.8307 | 0.1198 (0.0470/0.0232/0.0495) | 6843 | 368 (186.3) | 3 | openai/gpt-oss-20b:3; gemini-3.5-flash-lite:28 | {"step_up.provider_error": 2} |
| Best | pyinfra-dev__pyinfra-1679_interface | .fix1 | 1 | 34 (1/1) | 125257 | 916608 | 29580 | 0.8798 | 0.1368 (0.0365/0.0276/0.0727) | 2368 | 420 (180.5) | 1 | openai/gpt-oss-20b:4; gemini-3.5-flash-lite:30 | {"step_up.no_progress": 1} |
| Best | copier-org__copier-2646 | .final3 | 0 | 2 (0/0) | 3022 | 0 | 103 | 0.0 | 0.0006 (0.0005/0.0000/0.0000) | 445.0 | 1240 (1240.0) | 0 | openai/gpt-oss-20b:2 | {} |
| Best | copier-org__copier-2646 | .fix1 | 0 | 41 (0/0) | 128100 | 519315 | 1291 | 0.8021 | 0.0554 (0.0371/0.0156/0.0027) | 761.0 | 286 (130.5) | 1 | openai/gpt-oss-20b:4; gemini-3.5-flash-lite:37 | {"step_up.no_progress": 1} |
| Best | olofk__fusesoc-776_interface | .final3 | 0 | 3 (0/0) | 10268 | 0 | 133 | 0.0 | 0.0018 (0.0017/0.0000/0.0000) | 504 | 1239 (1239.0) | 0 | openai/gpt-oss-20b:3 | {} |
| Best | olofk__fusesoc-776_interface | .fix1 | 0 | 41 (1/0) | 157412 | 1760663 | 18375 | 0.9179 | 0.1446 (0.0460/0.0529/0.0457) | 15634 | 772 (204.6) | 1 | openai/gpt-oss-20b:4; gemini-3.5-flash-lite:37 | {"step_up.provider_error": 1} |
| Best | sigma67__ytmusicapi-909_interface | .final3 | 0 | 41 (1/0) | 138646 | 924930 | 17651 | 0.8696 | 0.1123 (0.0407/0.0278/0.0439) | 1655 | 389 (142.0) | 1 | openai/gpt-oss-20b:4; gemini-3.5-flash-lite:37 | {"step_up.provider_error": 1} |
| Best | sigma67__ytmusicapi-909_interface | .fix1 | 0 | 4 (2/1) | 4470 | 0 | 121 | 0.0 | 0.0008 (0.0008/0.0000/0.0000) | 442.5 | 98 (98.0) | 1 | openai/gpt-oss-20b:3; gemini-3.5-flash-lite:1 | {"step_up.provider_error": 1} |
