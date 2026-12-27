"""compare.py READINGS.py : what was read against what Shelf has on the same shelves. Changes nothing."""
import json,sys,re,unicodedata,runpy
from rapidfuzz import fuzz
lib=json.load(open('/home/user/live/library.json')); R=runpy.run_path(sys.argv[1])['R']
w={x['id']:x for x in lib['works']}; c={x['id']:x for x in lib['copies']}; a={x['id']:x['name'] for x in lib['authors']}
f=lambda s:re.sub(r'[^a-z0-9 ]','',unicodedata.normalize('NFKD',(s or '').lower()).encode('ascii','ignore').decode())
T=dict(seen=0,yes=0,part=0,no=0,had=0,new=0); miss=[]
for u in lib['units']:
  for s in u['compartments']:
    L=s['label']
    if L not in R: continue
    its=[i for i in lib['items'] if i['shelf']==s['id'] and i['kind']=='book']
    have=[]
    for i in its:
        if 'copy' in i:
            k=c[i['copy']]; W=w[k['work']]; have.append([W['title']+(' '+str(k['volume']) if k.get('volume') else '')+' '+' '.join(a[x] for x in W.get('authors',[])),False])
    n=dict(seen=len(R[L]),had=0,new=0,part=0,no=0); new=[]
    for t,au,p,sure,note in R[L]:
        n[sure]=n.get(sure,0)+1
        if not t or sure=='no': continue
        best=max(((fuzz.token_set_ratio(f(t+' '+(au or '')),f(h[0])),x) for x,h in enumerate(have) if not h[1]),default=(0,0))
        if best[0]>=78 and (not re.search(r'\d+$',t) or t.split()[-1] in have[best[1]][0].split()): have[best[1]][1]=True; n['had']+=1
        else: n['new']+=1; new.append(t+' / '+(au or ''))
    print(L,'app has',len(its),'spines',len(have),'named |',n)
    if '-v' in sys.argv: print('   new:',new)
    left=[h[0] for h in have if not h[1]]; miss+=[(L,x) for x in left]
    if left: print('   IN APP, NOT READ HERE:',left)
    for k in T: T[k]+=n.get(k,0)
print(T, 'app named not matched:',len(miss))
