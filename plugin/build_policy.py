"""policy.yaml -> policy.json (strict: the router also re-validates and refuses unknown/missing fields)."""
import json, pathlib, sys
import yaml  # pyyaml
here = pathlib.Path(__file__).parent
pol = yaml.safe_load((here / "policy.yaml").read_text())
pol["updated"] = str(pol["updated"])
(here / "policy.json").write_text(json.dumps(pol, indent=2) + "\n")
print(f"policy v{pol['version']} -> policy.json")
