# poses.sh LIBRARY.json OUT.json : where the app itself puts every book in 3D
set -e
cd "$(dirname "$0")"; T=../../app/src/twin/scans-poses.test.ts
cp poses.test.ts.txt $T; trap "rm -f '$PWD/$T'" EXIT
cd ../../app; LIB="$1" OUT="$2" npx vitest run src/twin/scans-poses.test.ts 2>&1 | grep -E "Tests|Error"
