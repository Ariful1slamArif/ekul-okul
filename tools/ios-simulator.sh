#!/bin/bash
# Starts a simulator and prints its id. Usage: tools/ios-simulator.sh <iPhone|iPad> ; takes the newest iOS on this Mac.
set -euo pipefail
PICK=$(xcrun simctl list devices available -j | python3 -c '
import json, re, sys
d = json.load(sys.stdin)["devices"]
runs = sorted((k for k in d if "iOS" in k and any(x["name"].startswith(sys.argv[1]) for x in d[k])), key=lambda k: [int(n) for n in re.findall(r"\d+", k)])
x = next(x for x in d[runs[-1]] if x["name"].startswith(sys.argv[1]))
print(x["udid"], x["name"], runs[-1].split(".")[-1])' "$1")
echo "$(date +%T) starting $PICK" >&2
xcrun simctl bootstatus "${PICK%% *}" -b >&2
echo "$(date +%T) ready" >&2
echo "${PICK%% *}"
