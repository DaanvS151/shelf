from work import HERE,REPO,WORK;import os;os.chdir(WORK+'/covers')
import json,cv2,numpy as np,os
J=json.load(open('cand2.json'));D=json.load(open('eds.json'));rows=[];T=[]
for n,(w,L) in enumerate(J['cand'].items()):
    v=D[J['copies'][w][0]];r=np.zeros((150,945,3),np.uint8);cv2.putText(r,f"{n} {v['title'][:30]}",(2,12),0,.42,(0,255,255),1);cv2.putText(r,f"{len(J['copies'][w])}x {v['lab']} {(v['authors'] or [''])[0][:20]}",(600,12),0,.38,(200,200,200),1);any_=0
    for j,x in enumerate(L):
        im=cv2.imread('small/'+x[0].replace(':','_')+'.jpg')
        if im is None or im.shape[0]<60: continue
        W=min(90,round(im.shape[1]*118/im.shape[0]));r[16:134,2+j*94:2+j*94+W]=cv2.resize(im,(W,118),interpolation=3);cv2.putText(r,f"{j} {x[1][:9]} {str(x[2])[-4:]}",(2+j*94,146),0,.28,(200,200,200),1);any_=1
    if any_: rows.append(r)
K=20
for a in range(0,len(rows),K):
    b=rows[a:a+K]+[rows[0]*0]*(K-len(rows[a:a+K]));cv2.imwrite(f'B{a//K}.jpg',np.vstack([np.hstack([b[i],np.full((150,8,3),60,np.uint8),b[i+10]]) for i in range(10)]),[1,88])
print(len(rows),(len(rows)+K-1)//K)
