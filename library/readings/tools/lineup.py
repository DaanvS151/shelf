"""lineup.py : puts what was read next to the app's own spines, shelf by shelf, with the named ones as anchors. Changes nothing."""
import json,re,sys,unicodedata,runpy
from rapidfuzz import fuzz
D='/mnt/project-files/shelf-scans/readings/'
R={**runpy.run_path(D+'loft.py')['R'],**runpy.run_path(D+'black.py')['R']}
lib=json.load(open(sys.argv[1] if len(sys.argv)>1 else '/home/user/live/library.json'))
w={x['id']:x for x in lib['works']}; c={x['id']:x for x in lib['copies']}; a={x['id']:x['name'] for x in lib['authors']}
f=lambda s:re.sub(r'[^a-z0-9 ]','',unicodedata.normalize('NFKD',(s or '').lower().replace('&','and')).encode('ascii','ignore').decode())
def name(i):
    if 'copy' not in i: return None
    k=c[i['copy']];W=w[k['work']];return W['title']+(' '+str(k['volume']) if k.get('volume') else '')
def lineup(label,its,rs):
    n,m=len(its),len(rs)
    def s(i,r):
        t=name(i)
        if t is None: return 1 if r[0] else 1.2
        v=max(fuzz.token_set_ratio(f(t),f(r[0])),0) if r[0] else 0
        return 12 if v>=80 else -30
    B=[[0]*(m+1) for _ in range(n+1)];P={}
    for x in range(n+1):
        for y in range(m+1):
            if x==y==0: continue
            o=[]
            if x and y:o.append((B[x-1][y-1]+s(its[x-1],rs[y-1]),'m'))
            if x:o.append((B[x-1][y]-(6 if name(its[x-1]) else .4),'i'))
            if y:o.append((B[x][y-1]-.4,'r'))
            B[x][y],P[x,y]=max(o)
    x,y=n,m;out=[]
    while x or y:
        p=P[x,y]
        if p=='m':x-=1;y-=1;out.append((its[x],rs[y]))
        elif p=='i':x-=1;out.append((its[x],None))
        else:y-=1;out.append((None,rs[y]))
    return out[::-1]
if __name__=='__main__':
    T=[0,0,0,0]
    for u in lib['units']:
        for sh in u['compartments']:
            its=sorted([i for i in lib['items'] if i['shelf']==sh['id'] and i['kind']=='book'],key=lambda i:i['order'])
            L=lineup(sh['label'],its,R[sh['label']])
            anchors=sum(1 for i,r in L if i and r and name(i)); named=sum(1 for i in its if name(i))
            only_i=sum(1 for i,r in L if not r);only_r=sum(1 for i,r in L if not i)
            print(sh['label'],'app',len(its),'read',len(R[sh['label']]),'anchors %d/%d'%(anchors,named),'spare app',only_i,'extra read',only_r)
            if '-v' in sys.argv and sh['label'] in sys.argv:
                for i,r in L: print('   ',(name(i) or '-') if i else 'xx',i and i['box'],'|',r and r[0])
