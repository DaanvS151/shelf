from work import HERE,REPO,WORK
import sys,json,cv2,numpy as np,pickle,subprocess
import packs,render as R
libp,name=sys.argv[1:3];labs=sys.argv[3:]
import os
if not os.environ.get('KEEP'): subprocess.run(['bash',HERE+'/poses.sh',WORK+'/'+libp,WORK+'/state/poses.json'],check=True,stdout=subprocess.DEVNULL)
s,f=packs.load();p=pickle.load(open('state/pics.pkl','rb')) if 'state/lib' in libp else {};x=packs.unpack('base/data/small-19.bin')
pic=lambda n:packs.dec(p[n]) if n in p else packs.dec((f.get(n) or x.get(n) or s.get(n))[0])
lib=json.load(open(libp));SH={c['label']:c for u in lib['units'] for c in u['compartments']};PO=json.load(open('state/poses.json'));T=[]
for lab in labs:
    U=PO[lab[0]];S=[b for b in U['solids'] if b['shelf']==lab and b['pose']]
    fl=min(b['pose']['y'] for b in S);w0=[q for q in U['spaces'] if q['left']-.02<=np.median([b['pose']['x'] for b in S])<=q['right']+.02 and q['floor']-.05<np.median([b['pose']['y'] for b in S])<q['tallest']+.05][0]
    W,H=1500,840 if w0['right']-w0['left']<.5 else 700;w=w0['right']-w0['left'];cx,cy=(w0['left']+w0['right'])/2,(w0['floor']+w0['tallest'])/2;z=max(w*1.25,.6);k=min(.95*W/w,.9*H/(w0['tallest']-w0['floor']))*(z+.02)
    im=R.render(U,pic,R.Cam(cx,cy+.02,z,cx,cy,k,W,H));cv2.putText(im,lab,(8,30),0,1,(0,255,255),2);T.append(im)
h=max(t.shape[0] for t in T);T=[np.vstack([t,np.zeros((h-t.shape[0],1500,3),np.uint8)]) for t in T]
z=.633;T=[cv2.resize(t,None,fx=z,fy=z,interpolation=3) for t in T]
if len(T)%2: T.append(T[0]*0)
cv2.imwrite(f'state/{name}.jpg',np.vstack([np.hstack(T[i:i+2]) for i in range(0,len(T),2)]),[1,90])
