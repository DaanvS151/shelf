"""Reads the outlines, pulls each edge onto the edge that the photo has there, and draws them."""
from work import HERE,REPO,WORK
import cv2,numpy as np,glob,sys
P={f[-9:-4]:f for f in glob.glob(WORK+'/photos/*/*.jpg')}
Z=2576/1900;_G={}
def outlines(files=WORK+'/outlines/*.txt'):
    out={}
    for f in sorted(glob.glob(files)):
        for ln in open(f):
            ln=ln.split('#')[0].strip()
            if not ln: continue
            if ln[0]=='@':
                a=ln.split();lab,ph=a[1:3];V=[float(x) for x in a[3][2:].split(',')] if len(a)>3 else (0,0,1/Z);continue
            w=ln.split();opt=[x for x in w[1:] if not x[0] in '-0123456789'];q=np.float32([[float(v) for v in x.split(',')] for x in w[1:] if x[0] in '-0123456789'])
            q=q/V[2]+np.float32(V[:2]) if len(q) else q
            if 'perp' in opt: # square again where the board hides the lowest corner
                ax=(q[3]-q[0])+(q[2]-q[1]);ax/=np.linalg.norm(ax);dl,dr=float(q[3]@ax),float(q[2]@ax)
                if dl>dr: d=q[0]-q[3];q[3]=q[3]+d*((dr-dl)/float(d@ax))
                else: d=q[1]-q[2];q[2]=q[2]+d*((dl-dr)/float(d@ax))
            for k,o in enumerate(opt):
                if o.startswith('heal='):
                    poly,off=o[5:].split(';');P_=np.float32([[float(v) for v in x.split(',')] for x in poly.split('/')])/V[2]+np.float32(V[:2]);opt[k]=('heal=',P_,off if off[0] in 'prm' else np.float32([float(v) for v in off.split(',')])/V[2])
            out[(lab,int(w[0]) if w[0].isdigit() else w[0])]=(ph,q,opt)
    return out
def grad(ph):
    if ph not in _G:
        g=cv2.GaussianBlur(cv2.cvtColor(cv2.imread(P[ph]),cv2.COLOR_BGR2LAB).astype(np.float32),(0,0),2.0)
        _G[ph]=(np.abs(cv2.Sobel(g,5,1,0)).max(2),np.abs(cv2.Sobel(g,5,0,1)).max(2))
    return _G[ph]
def snap(ph,q,reach=9):
    """Each side moves on its own, both ends a little, to where the picture changes most along it."""
    gx,gy=grad(ph);H,W=gx.shape;lines=[]
    for n in range(4):
        a,b=q[n],q[(n+1)%4];d=b-a;L=np.linalg.norm(d);d/=L;nrm=np.array([-d[1],d[0]]);t=np.linspace(.06,.94,60)[:,None]
        g=np.abs(nrm[0])*gx+np.abs(nrm[1])*gy;best=(-1,0,0)
        near=min(reach,0.12*min(np.linalg.norm(q[(n+2)%4]-b),np.linalg.norm(q[(n+3)%4]-a)))
        S=np.linspace(-near,near,13)
        for u in S:
            for v in S:
                p=a+(b-a)*t+nrm*(u*(1-t)+v*t);x=np.clip(p[:,0],0,W-1);y=np.clip(p[:,1],0,H-1)
                val=np.minimum(cv2.remap(g,x.astype(np.float32)[None],y.astype(np.float32)[None],1)[0],60).mean()*(1-.25*(u*u+v*v)/(2*near*near+1e-6))
                if val>best[0]: best=(val,u,v)
        edge=max(a[0],b[0])<3 or max(a[1],b[1])<3 or min(a[0],b[0])>W-4 or min(a[1],b[1])>H-4
        _,u,v=(0,0,0) if edge else best;lines.append((a+nrm*u,b+nrm*v))
    def cross(l,m):
        (a,b),(c,d)=l,m;A=np.array([b-a,c-d]).T;return a+(b-a)*np.linalg.solve(A,c-a)[0]
    return np.float32([cross(lines[(n-1)%4],lines[n]) for n in range(4)])
if __name__=='__main__':
    O=outlines();by={}
    for (lab,n),(ph,q,o) in O.items():
        if len(q)==0: continue
        if len(sys.argv)<2 or lab in sys.argv[1:]: by.setdefault(ph,[]).append((lab,n,q,snap(ph,q) if 'as-is' not in o else q))
    for ph,L in by.items():
        im=cv2.imread(P[ph])
        for lab,n,q,s in L:
            cv2.polylines(im,[s.round().astype(int)],True,(0,255,0),2);c=s.mean(0).astype(int);cv2.putText(im,str(n),tuple(int(v) for v in c),0,1.1,(0,0,0),6);cv2.putText(im,str(n),tuple(int(v) for v in c),0,1.1,(0,255,255),3)
        cv2.imwrite(f'state/o{ph}.jpg',cv2.resize(im,(1900,1069),interpolation=3),[1,88])
