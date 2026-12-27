from work import HERE,REPO,WORK
import cv2,numpy as np,pickle,json,sys,struct,glob
cv2.setNumThreads(1)
from match import P
lib=json.load(open(WORK+'/base/data/library.json'));C={c['id']:c for c in lib['copies']};W={w['id']:w for w in lib['works']}
U={u['label']:u for u in lib['units']};IM={}
OV={u:cv2.imread(f'{REPO}/datasets/samples/{u.lower()}-overview.jpg') for u in 'AB'}
good=pickle.load(open('state/good.pkl','rb'))
for (k,lab),b in pickle.load(open('state/r2.pkl','rb')):
    if b[0]>=30 or (k=='24773' and b[0]>=17): good[k]=(b[1],b[0]+(0 if k not in good else 0),'r2')
import os
if os.path.exists('state/man.pkl'): good.update(pickle.load(open('state/man.pkl','rb')))
def photo(k):
    if k not in IM: IM[k]=cv2.imread(P[k])
    return IM[k]
def pt(h,q): return cv2.perspectiveTransform(np.float32([q]),h)[0]
def warp(im,q,wh): return cv2.warpPerspective(im,cv2.getPerspectiveTransform(np.float32(q),np.float32([[0,0],[wh[0],0],[wh[0],wh[1]],[0,wh[1]]])),wh,flags=cv2.INTER_AREA,borderMode=cv2.BORDER_REPLICATE)
def grow(q,mx,my):
    """The quad with a margin, as parts of its own width and height."""
    h=cv2.getPerspectiveTransform(np.float32([[0,0],[1,0],[1,1],[0,1]]),np.float32(q));return pt(h,[[-mx,-my],[1+mx,-my],[1+mx,1+my],[-mx,1+my]])
def size(q): a,b,c,d=np.float32(q);return (np.linalg.norm(b-a)+np.linalg.norm(c-d))/2,(np.linalg.norm(d-a)+np.linalg.norm(c-b))/2
def eq(g):
    g=g.astype(np.float32);b=cv2.GaussianBlur(g,(0,0),6);d=g-b;return d/(np.sqrt(cv2.GaussianBlur(d*d,(0,0),12))+3)
def fit(i):
    """Best photo for a spine: where its quad falls there, and then moved and stretched until it looks most like the old crop."""
    u=i['where']['label'][0];q=np.float32(i['photo']['quad']);mm=pt(np.linalg.inv(np.array(U[u]['photo']['fromFace'],float)),q)
    w,h=size(q);z=min(3.0,220/max(w,h));wh=(max(8,int(w*z)),max(8,int(h*z)));old=warp(OV[u],q,wh);t=eq(cv2.cvtColor(old,6))
    best=None
    for k,(H,n,how) in good.items():
        if ('B' if int(k)<=24771 else 'A')!=u: continue
        p=pt(np.linalg.inv(H),mm)
        if p.min()<-25 or p[:,0].max()>2600 or p[:,1].max()>1475: continue
        im=photo(k);pw,ph=size(p);r=pw/w
        pad=(max(.25,14/wh[0]),max(.12,14/wh[1]));mw,mh=int(pad[0]*wh[0]),int(pad[1]*wh[1])
        big=warp(im,grow(p,mw/wh[0],mh/wh[1]),(wh[0]+2*mw,wh[1]+2*mh));cur=eq(cv2.cvtColor(big,6));top=(-1,)
        for sx in(.86,.93,1,1.07,1.15):
            for sy in(.95,1,1.05):
                tw,th=int(wh[0]*sx),int(wh[1]*sy)
                if tw>cur.shape[1] or th>cur.shape[0]: continue
                m=cv2.matchTemplate(cur,cv2.resize(t,(tw,th),interpolation=3),cv2.TM_CCOEFF_NORMED);_,v,_,l=cv2.minMaxLoc(m);v-=.03*(abs(sx-1)+abs(sy-1))/.1
                if v>top[0]: top=(v,l[0]-mw,l[1]-mh,tw,th)
        v,x,y,tw,th=top;hq=cv2.getPerspectiveTransform(np.float32([[0,0],[wh[0],0],[wh[0],wh[1]],[0,wh[1]]]),p);pq=pt(hq,[[x,y],[x+tw,y],[x+tw,y+th],[x,y+th]])
        s=v+.05*min(r,6)
        if best is None or s>best[0]: best=(s,v,k,pq.tolist(),r)
    return i['id'],best
def title(i): return W[C[i['copy']]['work']]['title'] if i.get('copy') else '(no name)'
def flat(im): return cv2.rotate(im,cv2.ROTATE_90_COUNTERCLOCKWISE) if im.shape[0]>im.shape[1] else im
def sheet(rows,name,cols=3,W0=620):
    out=[]
    for t,a,b in rows:
        A,B=flat(a),flat(b);hh=lambda x:min(74,max(14,int(x.shape[0]*300/x.shape[1])));c=np.zeros((92,W0,3),np.uint8)
        ha,hb=hh(A),hh(B);c[16:16+ha,2:302]=cv2.resize(A,(300,ha));c[16:16+hb,308:608]=cv2.resize(B,(300,hb));cv2.putText(c,t[:70],(3,12),0,.42,(0,255,255),1);out.append(c)
    while len(out)%cols: out.append(np.zeros((92,W0,3),np.uint8))
    cv2.imwrite(name,np.vstack([np.hstack(out[r:r+cols]) for r in range(0,len(out),cols)]),[1,88])
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    I=[i for i in lib['items'] if i['kind']=='book' and i.get('photo')]
    with ProcessPoolExecutor(4) as ex: R=dict(ex.map(fit,I,chunksize=8))
    pickle.dump(R,open('state/fit.pkl','wb'));import collections
    v=[b[1] for b in R.values() if b];print(len(I),len(v),np.percentile(v,[5,10,25,50,75]) );T=collections.defaultdict(lambda:[0,0])
    for i in I: T[i['where']['label']][0]+=1;T[i['where']['label']][1]+=bool(R[i['id']])
    print({k:tuple(v) for k,v in sorted(T.items()) if v[0]!=v[1]})
