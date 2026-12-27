from work import HERE,REPO,WORK;import os;os.chdir(WORK+'/covers')
import json,os,cv2,numpy as np,sys
from choice import CH
import importlib,types
src=open(HERE+'/large.py').read().split('with ThreadPool')[0];ns={};exec(src,ns);get=ns['get']
S=json.load(open('shown.json'));cand={int(k):v for k,v in json.load(open('cand.json')).items()}
p=lambda d,k:d+'/'+k.replace(':','_')+'.jpg'
def key(im): a=cv2.resize(cv2.cvtColor(im,6),(12,16),interpolation=cv2.INTER_AREA).astype(float);return (a-a.mean())/(a.std()+3)
use={}
for n,(m,i,g) in CH.items():
    k=S[str(m)][i][0];im=cv2.imread(p('pictures',k));h=im.shape[0];best=(h,k)
    if h<560:
        for x in cand[m]:
            f=p('small',x[0])
            if x[0]==k or not os.path.exists(f) or os.path.getsize(f)<500: continue
            j=cv2.imread(f)
            if j is None or (key(j)*key(im)).mean()<.90: continue
            get(x[0]);b=cv2.imread(p('pictures',x[0]))
            if b is not None and b.shape[0]>best[0]*1.15: best=(b.shape[0],x[0])
        if best[1]!=k: print(n,h,'->',best)
        elif h<300: print(n,h,'stays')
    use[n]=best[1]
json.dump(use,open('use.json','w'))
T=[]
for n,k in use.items():
    im=cv2.imread(p('pictures',k));c=np.zeros((232,150,3),np.uint8);w=min(146,round(im.shape[1]*212/im.shape[0]));c[18:230,2:2+w]=cv2.resize(im,(w,212),interpolation=3);cv2.putText(c,f'{n}{CH[n][2]} {im.shape[0]}',(2,13),0,.42,(0,255,255),1);T.append(c)
while len(T)%12: T.append(T[0]*0)
R=[np.hstack(T[i:i+12]) for i in range(0,len(T),12)]
for a in range(0,len(R),7): cv2.imwrite(f'F{a//7}.jpg',np.vstack(R[a:a+7]),[1,88])
print(len(R))
