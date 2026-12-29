#!/usr/bin/env bash
# release.sh LISTING: builds the preview and says which files to send. LISTING: the answer of list_files for the page, saved to a file.
# VITE_ADDRESS must be the address of the page. The build goes to $OUT (by default ~/.cache/shelf-release). Commit first: the build carries the number of the commit.
set -euo pipefail
R=$(cd "$(dirname "$0")/../.." && pwd); OUT=${OUT:-$HOME/.cache/shelf-release}; : "${VITE_ADDRESS:?the address of the page on claude.ai}"
mkdir -p "$OUT"; cd "$R/app"
VITE_BUILD=$(git -C "$R" rev-parse --short HEAD) npx vite build --mode demo --outDir "$OUT/build" --emptyOutDir --logLevel error
python3 - "$1" "$OUT/live.json" <<'P'
import json,sys
t=open(sys.argv[1]).read();i=t.index('{"version_note') if '{"version_note' in t else t.index('{')
d,_=json.JSONDecoder().raw_decode(t[i:]);json.dump(d['files'],open(sys.argv[2],'w'))
P
python3 "$R/tools/scans/release.py" "$OUT/build" "$R/library/live/data" "$OUT/live.json" > "$OUT/send.json"
echo "$OUT/send.json: \"send\" (as, path) and \"remove\", for publish_files"
