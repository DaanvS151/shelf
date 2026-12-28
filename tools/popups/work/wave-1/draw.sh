#!/bin/sh
# draw.sh <name> [title part,...]: the fourteen as they are now (or only these), drawn into /home/user/popup/w1/<name>
W=/home/user/popup/w1; R=/home/claude/shelf; T=/home/user/popup/tp; cd $W && python3 make.py || exit 1
$R/backend/.venv/bin/python $T/ask.py $R/library/live/data/library.json $W/popups.json $R/library/live/data $W/ask.json
[ -n "$2" ] && python3 - "$2" <<'P'
import json,sys
W='/home/user/popup/w1/ask.json';a=json.load(open(W));L={w['id']:w['title'].lower() for w in json.load(open('/home/claude/shelf/library/live/data/library.json'))['works']}
json.dump({k:v for k,v in a.items() if any(t.lower() in L[k] for t in sys.argv[1].split(','))},open(W,'w'))
P
mkdir -p $W/$1; cd $T; ./run.sh $W/ask.json $W/$1 2>&1 | grep -v KHR | tail -3; ls $W/$1/*.jpg | wc -l
