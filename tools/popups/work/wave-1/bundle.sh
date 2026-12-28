#!/bin/sh
# my own copy of the drawing tools, so that a run that is still going keeps its bundle
T=/home/user/popup/tp; R=/home/claude/shelf; mkdir -p $T; cp $R/tools/popups/*.mjs $R/tools/popups/run.sh $R/tools/popups/*.py $R/tools/popups/package.json $R/tools/popups/*.json $T/ 2>/dev/null; [ -e $T/node_modules ] || cp -r $R/tools/popups/node_modules $T/node_modules
cd $R/app && cp ../tools/popups/entry.ts src/zz-w.ts && node_modules/.bin/rolldown src/zz-w.ts --format esm --platform node --file $T/app.gen.mjs 2>&1 | grep -i error; rm -f src/zz-w.ts
