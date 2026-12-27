from work import HERE,REPO,WORK;import os;os.chdir(WORK+'/covers')
import json,re,time,urllib.parse,urllib.request,os,sys,hashlib
l=json.load(open(WORK+'/base/data/library.json'));C={c['id']:c for c in l['copies']};W={w['id']:w for w in l['works']};A={a['id']:a['name'] for a in l['authors']}
UA={'User-Agent':'Shelf/1.0 (a private home library app)'}
def get(u,tries=4):
    f='meta/'+hashlib.md5(u.encode()).hexdigest()+'.json'
    if os.path.exists(f): return json.load(open(f))
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=40) as r: d=json.loads(r.read())
            json.dump(d,open(f,'w'));time.sleep(.35);return d
        except Exception as e:
            if getattr(e,'code',0)==404: return {}
            err=e;time.sleep(3*(k+1))
    print('failed',u,err,flush=True);return {}
q=urllib.parse.quote
want=[]
for i in l['items']:
    c=C.get(i.get('copy'))
    if i['kind']=='book' and c and not c.get('front'): want.append((i['where']['label'],i['order'],c['id']))
out=json.load(open('eds.json')) if os.path.exists('eds.json') else {}
from concurrent.futures import ThreadPoolExecutor
def one(t3):
    lab,o,cid=t3;c=C[cid];w=W[c['work']];au=[A[a] for a in w.get('authors',[])];t=re.split(r' / |; |: ',w['title'])[0];last=au[0].split()[-1] if au else ''
    d=get('https://openlibrary.org/search.json?'+urllib.parse.urlencode({'title':t,**({'author':last} if last else {}),'fields':'key,title,author_name,cover_i,edition_count','limit':6}))
    E=[]
    for x in d.get('docs',[])[:2]:
        off=0
        while off<1000:
            e=get(f"https://openlibrary.org{x['key']}/editions.json?limit=500&offset={off}");L=e.get('entries',[])
            for y in L:
                cv=[v for v in y.get('covers',[]) or [] if isinstance(v,int) and v>0]
                E.append(dict(work=x['key'],title=y.get('title',''),pub=y.get('publishers',[]),date=y.get('publish_date',''),isbn=y.get('isbn_13',[])+y.get('isbn_10',[]),lang=[z['key'][-3:] for z in y.get('languages',[])],covers=cv,key=y['key'],fmt=y.get('physical_format',''),ser=y.get('series',[])))
            off+=500
            if len(L)<500: break
    return cid,dict(lab=lab,order=o,title=w['title'],authors=au,eds=E,docs=[x['key'] for x in d.get('docs',[])])
T=time.time()
with ThreadPoolExecutor(3) as ex:
    for n,(cid,v) in enumerate(ex.map(one,want)):
        out[cid]=v
        if n%25==0: print(n,len(want),round(time.time()-T),v['lab'],v['order'],v['title'][:30],len(v['eds']),sum(bool(x['covers']) for x in v['eds']),flush=True);json.dump(out,open('eds.json','w'))
json.dump(out,open('eds.json','w'));print('done',flush=True)
