"""deal.py <drawn folder> <round> [title part,...]: one file for the readers, one for the fact check"""
import json,sys,os,shutil
W='/home/user/popup/w1';D=sys.argv[1];n=sys.argv[2];only=sys.argv[3].split(',') if len(sys.argv)>3 else None
L=json.load(open('/home/claude/shelf/library/live/data/library.json'));Wk={w['id']:w for w in L['works']};A={a['id']:a['name'] for a in L['authors']}
P=json.load(open(W+'/popups.json'));out=[];facts=[];os.makedirs(f'{W}/read{n}',exist_ok=True)
put=lambda p:{k:p[k] for k in('who','what','does','holds','feels','colour','skin','looks','far','at') if p.get(k)}
for k,(i,v) in enumerate(P.items()):
    w=Wk[i]
    if only and not any(t.lower() in w['title'].lower() for t in only): continue
    key=f'w{k+1:02d}';shutil.copy(f'{W}/{D}/{i}.jpg',f'{W}/read{n}/{key}.jpg')
    b={'key':key,'title':w['title'],'author':', '.join(A[a] for a in w['authors']),'year':w['year'],'about':w['about']}
    out.append({**b,'picture':f'{W}/read{n}/{key}.jpg','openings':[{'say':o['say'],'place':o['place'],'time':o.get('time'),'weather':o.get('weather'),'people':[put(p) for p in o['people']],'things':[put(t) for t in o['things']]} for o in v['openings']]})
    facts.append({**b,'kinds':w['kinds'],'say':[o['say'] for o in v['openings']]})
h=(len(out)+1)//2
for j,(a,b) in enumerate(((out[:h],facts[:h]),(out[h:],facts[h:]))):
    json.dump(a,open(f'{W}/read{n}/batch{j+1}.json','w'),ensure_ascii=False,indent=1);json.dump(b,open(f'{W}/read{n}/facts{j+1}.json','w'),ensure_ascii=False,indent=1)
print(len(out),h)
