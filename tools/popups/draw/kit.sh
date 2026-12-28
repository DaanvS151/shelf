#!/bin/sh
# kit.sh "word,word" <sheet.jpg>: cuts these things of popup-kit.txt out of their svg, puts them into the app's kit.json, and
# makes a sheet to look at. PYTHON is one with shapely and svgelements.
R="$(cd "$(dirname "$0")/../../.." && pwd)"; NEW="$(mktemp)"; export R NEW SHEET="$(realpath -m "$2")"; cd "$R/app" || exit 1
"${PYTHON:-/home/user/pv/bin/python}" scripts/popup-kit.py "$NEW" "$1" || exit 1
"$R/backend/.venv/bin/python" - <<'P'
import os;R=os.environ['R']
import json,cv2,numpy as np,re,collections
from pathlib import Path
k=json.load(open(R+'/app/src/popup/kit.json'));new=json.load(open(os.environ['NEW']));k.update(new)
Path(R+'/app/src/popup/kit.json').write_text(json.dumps(k,separators=(',',':'),ensure_ascii=False)+'\n')
c=collections.Counter()
for r in open(R+'/app/scripts/popup-kit.txt'):
    if r.strip() and r[0]!='#':
        f=(r+'|||').split('|');c.update({f[0].strip(),*[w.strip() for w in f[2].split(',') if w.strip()]})
print('twice:',[w for w,n in c.items() if n>1])
tiles=[]
for name,t in new.items():
    im=np.full((330,460,3),(168,190,196),np.uint8);s=min(290/1000,430/t['wide'])*4
    big=cv2.resize(im,None,fx=4,fy=4)
    for col,shapes in t['art']:
        col=col.replace('*','');bgr=tuple(int(col[i:i+2],16) for i in(5,3,1))
        for sh in shapes:
            rings=[]
            for q in sh:
                a=b=0;p=[]
                for i in range(0,len(q),2): a+=q[i];b+=q[i+1];p.append((int(230*4+a*s),int(310*4-b*s)))
                rings.append(np.array(p,np.int32))
            cv2.fillPoly(big,rings,bgr)
    im=cv2.resize(big,(460,330),interpolation=cv2.INTER_AREA);cv2.putText(im,name,(8,18),0,.5,(30,30,30),1,16);tiles.append(im)
while len(tiles)%5: tiles.append(np.zeros_like(tiles[0]))
cv2.imwrite(os.environ['SHEET'],np.vstack([np.hstack(tiles[i:i+5]) for i in range(0,len(tiles),5)]))
P
