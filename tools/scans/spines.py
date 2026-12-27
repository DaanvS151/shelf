from work import HERE,REPO,WORK
import json,os,sys,pickle,cv2,numpy as np
import packs
l=json.load(open('state/lib.json'));P=pickle.load(open('state/pics.pkl','rb'));T=[]
for i in sorted([i for i in l['items'] if i['kind']=='book' and i['image'] in P],key=lambda i:(i['where']['label'],i['order'])):
    s=packs.dec(P[i['image']])
    if s.shape[0]>s.shape[1]: s=cv2.rotate(s,cv2.ROTATE_90_COUNTERCLOCKWISE)
    x=np.zeros((46,500,3),np.uint8);x[:44,58:498]=cv2.resize(s,(440,44),interpolation=cv2.INTER_AREA);cv2.putText(x,i['where']['label'],(1,18),0,.4,(0,255,255),1);cv2.putText(x,str(i['order']),(1,36),0,.4,(255,255,255),1);T.append(x)
while len(T)%4: T.append(T[0]*0)
N=152
for a in range(0,len(T),N):
    q=T[a:a+N];r=len(q)//4;cv2.imwrite(f'state/v{a//N}.jpg',np.hstack([np.vstack(q[j*r:(j+1)*r]) for j in range(4)]),[1,88])
print(len(T))
