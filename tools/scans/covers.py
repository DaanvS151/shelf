"""Puts the chosen front covers with the copies: name of the picture -> its bytes."""
from work import HERE,REPO,WORK
import json,cv2,numpy as np,hashlib,os,collections
R=WORK+'/covers/'
import sys;
def apply(lib,report=None):
    from choice import CH;from choice2 import CH2,SETS
    need=json.load(open(R+'need.json'));use={int(k):v for k,v in json.load(open(R+'use.json')).items()};J=json.load(open(R+'cand2.json'));C2=list(J['cand'].items())
    C={c['id']:c for c in lib['copies']};pics={};src={}
    def pic(k,cut=0):
        im=cv2.imread(R+'pictures/'+k.replace(':','_')+'.jpg');h,w=im.shape[:2]
        if cut: im=im[:,int(w*cut):]
        g=cv2.cvtColor(im,6).astype(int);h,w=g.shape # a rim of plain white round the scan goes
        t=[g[:,:max(1,w//60)].min()>246,g[:,-max(1,w//60):].min()>246,g[:max(1,h//60)].min()>246,g[-max(1,h//60):].min()>246]
        if all(t):
            y,x=np.where(g<240)
            if len(x) and (np.ptp(x)>.7*w and np.ptp(y)>.7*h) and cut!=-1:
                e=im[y.min():y.max()+1,x.min():x.max()+1];r=np.concatenate([e[0],e[-1],e[:,0],e[:,-1]])
                if (r.min(1)<235).mean()>.6: im=e
        h,w=im.shape[:2];s=min(1,560/w,900/h);im=cv2.resize(im,(round(w*s),round(h*s)),interpolation=cv2.INTER_AREA) if s<1 else im
        b=cv2.imencode('.webp',im,[cv2.IMWRITE_WEBP_QUALITY,82])[1].tobytes();n='art/'+hashlib.sha256(b).hexdigest()[:24]+'.webp';pics[n]=b;return n
    memo={}
    def put(cid,k,how,cut=0):
        if (k,cut) not in memo: memo[(k,cut)]=pic(k,cut)
        c=C[cid];c['front']=memo[(k,cut)];c['match']={'e':'exact','o':'other printing'}[how];src[cid]=(how,k)
    for n,k in use.items(): put(need[n],k,CH[n][2],.11 if n==222 else 0)
    for n,j in CH2.items():
        w,cs=C2[n][0],J['copies'][C2[n][0]]
        for c in cs: put(c,C2[n][1][j][0],'o')
    for lab,a,b,n,j in SETS:
        for i in lib['items']:
            if i['kind']=='book' and i.get('copy') and i['where']['label']==lab and a<=i['order']<=b: put(i['copy'],C2[n][1][j][0],'e')
    return pics,src
if __name__=='__main__':
    ks=set();exec(open(R+'choice2.py').read());J=json.load(open(R+'cand2.json'));C2=list(J['cand'].values())
    for n,j in list(CH2.items())+[(s[3],s[4]) for s in SETS]: ks.add(C2[n][j][0])
    json.dump({str(i):k for i,k in enumerate(sorted(ks))},open(R+'choice2.json','w'));print(len(ks))
