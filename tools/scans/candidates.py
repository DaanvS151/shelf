"""Downloads candidate covers, the owner's publisher first, and puts them beside the spine."""
from work import HERE,REPO,WORK;import os;os.chdir(WORK+'/covers')
import json,re,os,time,urllib.request,sys
from concurrent.futures import ThreadPoolExecutor
from hints import H
need=json.load(open('need.json'));D=json.load(open('eds.json'));G=json.load(open('goog.json'))
os.makedirs('small',exist_ok=True)
def get(key):
    f='small/'+key.replace(':','_')+'.jpg'
    if os.path.exists(f): return
    k,v=key.split(':');u=f'https://covers.openlibrary.org/b/id/{v}-M.jpg' if k=='ol' else f'https://books.google.com/books/content?id={v}&printsec=frontcover&img=1&zoom=1'
    for t in range(3):
        try:
            b=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Shelf/1.0 (private home library)'}),timeout=40).read();open(f,'wb').write(b);time.sleep(.25);return
        except Exception as e:
            if getattr(e,'code',0) in(404,403): break
            time.sleep(3*(t+1))
    open(f,'wb').close()
cand={}
for n,c in enumerate(need):
    p=re.compile(H.get(n,'.'),re.I);hit=[];rest=[];seen=set()
    for e in D[c]['eds']:
        for v in e['covers'][:2]:
            if v in seen: continue
            seen.add(v);(hit if any(p.search(x) for x in e['pub']) and H.get(n,'.')!='.' else rest).append((f'ol:{v}',(e['pub'] or ['?'])[0],e['date'],(e['isbn'] or [''])[0],(e['lang'] or [''])[0]))
    for e in G.get(c,[]):
        if e['thumb']: (hit if any(p.search(x) for x in e['pub']) and H.get(n,'.')!='.' else rest).append((f"g:{e['id']}",(e['pub'] or ['?'])[0],(e['date'] or [''])[0],([x[5:] for x in e['isbn'] if x.startswith('ISBN')] or [''])[-1],(e['lang'] or [''])[0]))
    cand[n]=[(*h,1) for h in hit[:26]]+[(*r,0) for r in rest[:max(4,10-len(hit)) if hit else 14]]
K=sorted({x[0] for v in cand.values() for x in v});print(len(K),sum(1 for v in cand.values() if any(x[5] for x in v)),'with their publisher',sum(not v for v in cand.values()),'nothing',flush=True)
json.dump(cand,open('cand.json','w'))
T=time.time()
with ThreadPoolExecutor(4) as ex:
    for i,_ in enumerate(ex.map(get,K)):
        if i%200==0: print(i,round(time.time()-T),flush=True)
print('done',flush=True)
