"""collect.py FOLDER: puts what three makers (a-, b-, c-made.json, -mended.json), their readers (-read.json, read2.json) and the drawings (?-draw, ?-draw2) of one wave
together: final.json and final-scores.json for wave.py, left.json with what did not pass, sheet.jpg to look at."""
import json,os,sys,cv2,numpy as np
S=sys.argv[1].rstrip('/')+'/'
L='P1 P2 P3 P4 P5 W1 W2 W3 W4 W5'.split();fin={};sc={};m={};grp={}
for g in 'abc':
    d=json.load(open(S+g+'-made.json')); fin|=d; grp|={k:g for k in d}
    if os.path.exists(S+g+'-mended.json'): m|=json.load(open(S+g+'-mended.json'))
    for x in json.load(open(S+g+'-read.json')): sc[x['key']]=(x,1)
fin|=m
for k in [k for k,v in fin.items() if not v.get('openings')]: print('NOT FOUND',fin.pop(k)['title'])
for x in json.load(open(S+'read2.json')): sc[x['key']]=(x,2)
bad={};R=[]
for k,v in fin.items():
    x,r=sc[k];lo=min(x[q] for q in L);ok=(r==2)==(k in m)
    if lo<4 or not ok: bad[k]=x; print('NO',lo,v['title'],'' if ok else 'UNREAD',[(f['opening'],f['line'],f['what']) for f in x['faults']]);continue
    p=S+f"{grp[k]}-draw{'2' if k in m else ''}/{k}.jpg"
    i=cv2.imread(p); i=cv2.resize(i,(620,int(i.shape[0]*620/i.shape[1])))[:191]; cv2.putText(i,v['title'][:28],(6,16),0,.5,(255,255,255),1); R.append(i)
while len(R)%4: R.append(np.zeros_like(R[0]))
cv2.imwrite(S+'sheet.jpg',np.hstack([np.vstack(R[n::4]) for n in range(4)]),[1,80])
json.dump({k:{'title':v['title'],'openings':v['openings']} for k,v in fin.items() if k not in bad},open(S+'final.json','w'),ensure_ascii=False)
json.dump({k:x for k,(x,r) in sc.items()},open(S+'final-scores.json','w'),ensure_ascii=False);json.dump(bad,open(S+'left.json','w'),ensure_ascii=False)
print(len(fin)-len(bad),'pass')
