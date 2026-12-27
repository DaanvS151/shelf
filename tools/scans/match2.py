from work import HERE,REPO,WORK
import cv2,numpy as np,runpy,json,pickle,sys,collections
from concurrent.futures import ProcessPoolExecutor
from match import P
import draw
cv2.setNumThreads(1)
D=WORK+'/readings/';V={}
for f in('loft','black'):
    for lab,L in runpy.run_path(D+f+'.py')['R'].items():
        for r in L: V.setdefault(r[2],collections.Counter())[lab]+=1
SH={s['label']:s for u in draw.l['units'] for s in u['compartments']}
def eq(im):
    g=im.astype(np.float32);b=cv2.GaussianBlur(g,(0,0),25);d=g-b;v=np.sqrt(cv2.GaussianBlur(d*d,(0,0),25))+4
    return np.clip(128+d/v*48,0,255).astype(np.uint8)
def feats(im):
    k,d=cv2.SIFT_create(12000,contrastThreshold=.01,edgeThreshold=14).detectAndCompute(im,None);d=np.sqrt(d/(d.sum(1,keepdims=True)+1e-7));return np.float32([x.pt for x in k]),d
def one(a):
    k,lab=a;best=(0,None)
    F=draw.face(lab[0],2.0);p=np.array(SH[lab]['polygon']);x0,y0=np.maximum(p.min(0)-60,0);x1,y1=p.max(0)+60
    c=eq(cv2.cvtColor(F[int(y0*2):int(y1*2),int(x0*2):int(x1*2)],6));fo=feats(c);g=cv2.imread(P[k],0)
    for s in(.35,.5,.7,1):
        fp=feats(eq(cv2.resize(g,None,fx=s,fy=s,interpolation=3)))
        for ra in(.8,.9):
            m=cv2.BFMatcher().knnMatch(fp[1],fo[1],k=2);gd=np.array([(x.queryIdx,x.trainIdx) for x,y in m if x.distance<ra*y.distance])
            if len(gd)<8: continue
            h,ms=cv2.findHomography(fp[0][gd[:,0]]/s,fo[0][gd[:,1]]/2+[x0,y0],cv2.USAC_MAGSAC,5,maxIters=50000,confidence=.999)
            if h is None: continue
            q=cv2.perspectiveTransform(np.float32([[[0,0],[2576,0],[2576,1450],[0,1450]]]),h)[0].astype(np.float32);d=[np.linalg.norm(q[i]-q[(i+1)%4]) for i in range(4)]
            if not(cv2.isContourConvex(q) and cv2.contourArea(q,True)>0 and max(d)<1600 and min(d)>120 and .6<d[0]/d[2]<1.67 and .6<d[1]/d[3]<1.67 and 1.2<(d[0]+d[2])/(d[1]+d[3])<2.6 and abs(q[1][1]-q[0][1])<.35*d[0]): continue
            n=int(ms.sum())
            if n>best[0]: best=(n,h,q.round().tolist(),s,ra)
    return a,best
if __name__=='__main__':
    good=pickle.load(open('state/good.pkl','rb'))
    T=[(k,lab) for k in P if k not in good or good[k][1]<45 for lab,n in V.get(k,collections.Counter()).most_common(2)]
    print(len(T),[k for k in P if k not in good and k not in V])
    with ProcessPoolExecutor(4) as ex: R=list(ex.map(one,T))
    pickle.dump(R,open('state/r2.pkl','wb'))
    for a,b in R: print(a,b[0],b[2:] if b[0] else '','placed' if a[0] in good else '')
