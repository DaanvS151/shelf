"""deal.py <recipes.json> <drawn folder> <out folder> <batches>: what the readers get"""
import json,sys,os,shutil
src,D,out,n=sys.argv[1:];n=int(n);B='/home/claude/shelf/'
L=json.load(open(B+'library/base/data/library.json'));W={w['id']:w for w in L['works']};A={a['id']:a['name'] for a in L['authors']}
import glob
ab={}
for f in glob.glob('/home/user/popup/w2/make/m*.json'):
    for i,v in json.load(open(f)).items(): ab[i]=v
P=json.load(open(src));os.makedirs(out,exist_ok=True)
put=lambda p:{k:p[k] for k in('who','what','does','holds','feels','colour','skin','looks','far','at') if p.get(k)}
r=[]
for i,v in P.items():
    w=W[i];k=i[:8];shutil.copy(f'{D}/{i}.jpg',f'{out}/{k}.jpg')
    r.append({'key':k,'title':w['title'],'author':', '.join(A.get(a,'') for a in w.get('authors',[])),'year':w.get('year') or ab.get(i,{}).get('year'),'about':w.get('about') or ab.get(i,{}).get('about'),'picture':os.path.abspath(f'{out}/{k}.jpg'),'openings':[{'say':o['say'],'place':o['place'],'time':o.get('time'),'weather':o.get('weather'),'people':[put(p) for p in o.get('people',[])],'things':[put(t) for t in o.get('things',[])]} for o in v['openings']]})
m=-(-len(r)//n)
for k in range(n): json.dump(r[k*m:(k+1)*m],open(f'{out}/batch{k+1}.json','w'),ensure_ascii=False,indent=1);print(k+1,len(r[k*m:(k+1)*m]))
