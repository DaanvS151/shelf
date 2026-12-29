#!/usr/bin/env bash
# build.sh: the preview as it is in the folders now, to look at with the scripts beside this one. Goes to $DIST (by default ~/.cache/shelf-look).
set -euo pipefail
R=$(cd "$(dirname "$0")/../.." && pwd); DIST=${DIST:-$HOME/.cache/shelf-look}
cd "$R/app"; VITE_ADDRESS=${VITE_ADDRESS:-https://example.org/} npx vite build --mode demo --outDir "$DIST" --emptyOutDir --logLevel error
ln -sfn "$R/library/live/data" "$DIST/data"; echo "$DIST"
