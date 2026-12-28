#!/bin/sh
# try.sh <recipes.json> <folder>: draws these pop-ups into the folder and says what the script finds.
# recipes.json is {"work id": {"openings": [...]}}; also a few at a time. Run `npm run bundle` first after a change to the app.
R="$(cd "$(dirname "$0")/../.." && pwd)"; Y="$R/backend/.venv/bin/python"; J="$(realpath "$1")"; mkdir -p "$2"; O="$(realpath "$2")"
cd "$R/tools/popups" || exit 1
"$Y" - "$J" "$O" <<'P'
import json,os,sys
for i in json.load(open(sys.argv[1])): # what was drawn before of these goes, or it would be looked at again
    for e in ('.jpg','.night.jpg','.json'):
        if os.path.exists(f'{sys.argv[2]}/{i}{e}'): os.remove(f'{sys.argv[2]}/{i}{e}')
P
"$Y" - "$J" <<'P' || exit 1
import json,sys
w=json.load(open('../../backend/src/shelf/ai/popup_words.json'));bad=0
for i,v in json.load(open(sys.argv[1])).items():
    for n,o in enumerate(v['openings']):
        say=lambda *q:print(i[:8],n+1,*q)
        if o['place'] not in w['places']: say('no such place:',o['place']);bad=1
        if not 90<=len(o['say'])<=200: say('length of say:',len(o['say']))
        for t in o.get('things',[]):
            if t['what'] not in w['things']: say('no such thing:',t['what']);bad=1
        for p in o.get('people',[]):
            for k,l in (('what','people'),('does','does'),('holds','holds')):
                if p.get(k) and p[k] not in w[l] and not (k=='holds' and p[k] in w['things']): say('no such',k+':',p[k]);bad=1
            for q in p.get('looks',[]):
                if q not in w['looks']: say('no such look:',q);bad=1
if bad: print('(what is not in backend/src/shelf/ai/popup_words.json is left out of the drawing)')
P
"$Y" ask.py ../../library/live/data/library.json "$J" ../../library/live/data "$O/ask.json" >/dev/null && ./run.sh "$O/ask.json" "$O" >/dev/null 2>&1
node check.mjs "$O/ask.json" "$O" ../../library/live/data/library.json "$O/check.json" >/dev/null
"$Y" - "$O" <<'P'
import json,sys
for i,c in json.load(open(sys.argv[1]+'/check.json')).items():
    print('PASS' if c['pass'] else 'FAIL',i,c['title'],*[f"\n     {q[1]} opening {q[2]+1}: {q[3]}" for q in c['found']])
P
