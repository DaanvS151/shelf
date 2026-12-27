"""Bound sets without a printed cover of their own: covers of other editions to choose from, one list for each title."""
from work import HERE,REPO,WORK;import os;os.chdir(WORK+'/covers')
import json,re,os,time,sys
from bound import bound
from concurrent.futures import ThreadPoolExecutor
src=open(HERE+'/candidates.py').read();ns={};exec(src[:src.index("cand={}")].replace("need=json.load(open('need.json'));",'').replace("G=json.load(open('goog.json'))",''),ns);get=ns['get']
D=json.load(open('eds.json'));l=json.load(open(WORK+'/state/lib.json'));C={c['id']:c for c in l['copies']};W={w['id']:w for w in l['works']}
B={}
for c,v in D.items():
    if bound(v['lab'],v['order']) and not W[C[c]['work']].get('cover'): B.setdefault(C[c]['work'],[]).append(c)
cand={}
for w,cs in B.items():
    v=D[cs[0]];t=re.sub(r'\W+',' ',re.split(r' / |; |: ',v['title'])[0].lower()).strip();L=[]
    for e in v['eds']:
        if not e['covers'] or (e['lang'] and e['lang'][0] not in('eng','afr')): continue
        et=re.sub(r'\W+',' ',e['title'].lower()).strip();y=re.findall(r'(1[89]\d\d|20[012]\d)',e['date'] or '');y=int(y[-1]) if y else 0
        L.append((et!=t and not et.startswith(t),any(re.search('independent|create ?space|amazon|lulu|echo|kessinger|dodo|wildside|1st world|hard ?press|blurb|book jungle|classic books|tark|bibliobazaar|forgotten|nabu|sagwan|wentworth|palala|andesite|legare|franklin classics|trieste|general books|read books',p,re.I) for p in e['pub']),abs((y or 2030)-1975),(f"ol:{e['covers'][0]}",(e['pub'] or ['?'])[0],e['date'],(e['isbn'] or [''])[0],'eng',0)))
    L.sort(key=lambda x:x[:3]);seen=[];[seen.append(x[3]) for x in L if x[3][0] not in {s[0] for s in seen}];cand[w]=seen[:10]
json.dump({'cand':cand,'copies':B},open('cand2.json','w'));K=sorted({x[0] for v in cand.values() for x in v});print(len(B),'titles',len(K),flush=True)
with ThreadPoolExecutor(3) as ex:
    for i,_ in enumerate(ex.map(get,K)):
        if i%200==0: print(i,flush=True)
print('done',flush=True)
