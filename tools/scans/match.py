from work import HERE,REPO,WORK
import cv2,numpy as np,glob,json,sys,pickle
from concurrent.futures import ProcessPoolExecutor
cv2.setNumThreads(1)
P={f[-9:-4]:f for f in sorted(glob.glob(WORK+'/photos/*/*.jpg'))}
unit=lambda k:'B' if int(k)<=24771 else 'A'
cl=cv2.createCLAHE(2.5,(8,8))
def feats(im,n=9000):
    k,d=cv2.SIFT_create(n,contrastThreshold=.015).detectAndCompute(cl.apply(im),None)
    d=np.sqrt(d/(d.sum(1,keepdims=True)+1e-7));return np.float32([x.pt for x in k]),d
def job(a):
    kind,k=a
    if kind=='o':
        import draw;return a,feats(cv2.cvtColor(draw.face(k,1.6),6),40000)
    im=cv2.imread(P[k],0);s={'p':.5,'l':.3}[kind];p,d=feats(cv2.resize(im,None,fx=s,fy=s,interpolation=3),7000);return a,(p/s,d)
def H(a,b,ratio=.8,tol=8):
    m=cv2.FlannBasedMatcher(dict(algorithm=1,trees=5),dict(checks=80)).knnMatch(a[1],b[1],k=2)
    g=[(x.queryIdx,x.trainIdx) for x,y in m if x.distance<ratio*y.distance]
    if len(g)<8:return None,0
    g=np.array(g);h,mask=cv2.findHomography(a[0][g[:,0]],b[0][g[:,1]],cv2.USAC_MAGSAC,tol,maxIters=20000,confidence=.999)
    return h,int(mask.sum()) if h is not None else 0
F=None
def init():
    global F;F=pickle.load(open(WORK+'/state/f.pkl','rb'))
def mt(t):
    a,b=t;return t,H(F[a],F[b],.85 if b[0]=='o' else .75)
if __name__=='__main__':
    with ProcessPoolExecutor(4) as ex: F=dict(ex.map(job,[('o','A'),('o','B')]+[(s,k) for k in P for s in 'pl']))
    pickle.dump(F,open('state/f.pkl','wb'))
    ks=list(P);T=[((s,k),('o',unit(k))) for k in ks for s in 'pl']+[(('l',a),('l',b)) for i,a in enumerate(ks) for b in ks[i+1:i+8] if unit(a)==unit(b)]
    with ProcessPoolExecutor(4,initializer=init) as ex: R=list(ex.map(mt,T,chunksize=6))
    pickle.dump(R,open('state/r.pkl','wb'))
    o={}
    for (a,b),(h,n) in R:
        if b[0]=='o': o.setdefault(a[1],[]).append(n)
    print(o);print([(a[1],b[1],n) for (a,b),(h,n) in R if b[0]!='o' and n>=25])
