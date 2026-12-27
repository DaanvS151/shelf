from work import HERE,REPO,WORK
import json,sys,cv2,numpy as np,pickle,os
import packs,covers
l=json.load(open('state/lib.json'));P=pickle.load(open('state/pics.pkl','rb'));p,s=covers.apply(l);C={c['id']:c for c in l['copies']};W={w['id']:w for w in l['works']}
T=[]
for i in l['items']:
    if i['kind']!='book' or i.get('copy') not in s: continue
    c=C[i['copy']]
    if any(x[0]==c['front'] for x in T): continue
    im=cv2.imdecode(np.frombuffer(p[c['front']],np.uint8),1);sp=packs.dec(P[i['image']])
    if sp.shape[1]>sp.shape[0]: sp=cv2.rotate(sp,0)
    H=200;f=lambda x,m:cv2.resize(x,(min(m,max(6,round(x.shape[1]*H/x.shape[0]))),H),interpolation=3)
    a=np.hstack([f(sp,44),f(im,140)]);t=np.zeros((230,186,3),np.uint8);t[28:228,:a.shape[1]]=a[:,:186]
    cv2.putText(t,W[c['work']]['title'][:24],(1,11),0,.38,(0,255,255),1);cv2.putText(t,f"{i['where']['label']} {i['order']} {s[i['copy']][0]}",(1,24),0,.36,(200,200,200),1);T.append((c['front'],t))
T=[t for _,t in T];print(len(T))
while len(T)%10: T.append(T[0]*0)
R=[np.hstack(T[k:k+10]) for k in range(0,len(T),10)]
for a in range(0,len(R),7): cv2.imwrite(fWORK+'/covers/P{a//7}.jpg',np.vstack(R[a:a+7]),[1,88])
