from work import HERE,REPO,WORK
import json,cv2,numpy as np,pickle,sys,os
import packs
R=WORK+'/covers/';need=json.load(open(R+'need.json'));cand={int(k):v for k,v in json.load(open(R+'cand.json')).items()};D=json.load(open(R+'eds.json'))
I={i['copy']:i for i in json.load(open('state/lib.json'))['items'] if i.get('copy')};P=pickle.load(open('state/pics.pkl','rb'))
SH=[np.frombuffer(bytes.fromhex(x),np.uint8).reshape(9,6).astype(int) for x in ("9a9c9c9c9c9a9c9e9e9e9e9b9ba2a6a6a29c9ca2abaca19a9c9f9f9fa09c9c9f9f9f9f9c9da0a0a0a09c9b9ea2a2a09b969797979898","fffffffffffffffffffffffffff6f2f1f6fffffdfaf5fcfffffff0f1fffffdf7f4f3f4fcfbf7f4f5f6fdffffffffffffffffffffffff"[:108])]
def hist(im):
    im=im if im.ndim==3 else cv2.cvtColor(im,8)
    l=cv2.cvtColor(im,cv2.COLOR_BGR2LAB);h=cv2.calcHist([l],[0,1,2],None,[4,9,9],[0,256,64,192,64,192]).ravel();h=cv2.GaussianBlur(h.reshape(4,81),(3,1),0).ravel();return h/h.sum()
out={};rows=[]
for n,c in enumerate(need):
    s=packs.dec(P[I[c]['image']]);s=cv2.rotate(s,cv2.ROTATE_90_COUNTERCLOCKWISE) if s.shape[0]>s.shape[1] else s;hs=hist(cv2.resize(s,(300,40)));L=[];seen=[]
    for x in cand[n]:
        f=R+'small/'+x[0].replace(':','_')+'.jpg'
        im=cv2.imread(f) if os.path.exists(f) and os.path.getsize(f)>500 else None
        if im is None or im.shape[0]<60 or im.shape[1]<40: continue
        g=cv2.resize(cv2.cvtColor(im,6),(6,9),interpolation=cv2.INTER_AREA).astype(int)
        if x[0][0]=='g' and any(np.abs(g-t).max()<14 for t in SH if t.shape==g.shape): continue
        k=cv2.resize(cv2.cvtColor(im,6),(12,16),interpolation=cv2.INTER_AREA).astype(float);k=(k-k.mean())/(k.std()+3)
        dup=next((o for o in seen if (o[0]*k).mean()>.93),None)
        if dup: 
            if im.shape[0]>dup[1][1].shape[0]*1.2: dup[1][1]=im
            continue
        w=im.shape[1];v=.6*np.minimum(hs,hist(im[:,:max(8,w//4)])).sum()+.4*np.minimum(hs,hist(im)).sum()+(.35 if x[5] else 0);e=[x,im,v];seen.append((k,e));L.append(e)
    L.sort(key=lambda e:-e[2]);L=L[:8];out[n]=[e[0] for e in L]
    if not L: continue
    r=np.zeros((176,945,3),np.uint8);w=225;h=min(70,max(14,round(s.shape[0]*w/s.shape[1])));r[20:20+h,2:2+w]=cv2.resize(s,(w,h),interpolation=3);big=cv2.resize(s[:, :s.shape[1]//1],(w,h));cv2.putText(r,f"{n} {D[c]['title'][:22]}",(2,14),0,.42,(0,255,255),1)
    for j,(x,im,v) in enumerate(L):
        H=150;W=min(88,round(im.shape[1]*H/im.shape[0]));a=232+j*89;r[0:H,a:a+W]=cv2.resize(im,(W,H),interpolation=3);cv2.putText(r,f"{j}{'*' if x[5] else ''} {x[1][:9]}",(a,162),0,.32,(0,255,0) if x[5] else (200,200,200),1);cv2.putText(r,str(x[2])[-12:],(a,173),0,.3,(180,180,180),1)
    rows.append(r)
json.dump(out,open(R+'shown.json','w'));K=18
for a in range(0,len(rows),K):
    b=rows[a:a+K]+[np.zeros((176,945,3),np.uint8)]*(K-len(rows[a:a+K]));cv2.imwrite(R+f'S{a//K}.jpg',np.vstack([np.hstack([b[i],np.full((176,8,3),60,np.uint8),b[i+9]]) for i in range(9)]),[1,88])
print(len(rows),(len(rows)+K-1)//K,'without a candidate',[n for n in out if not out[n]])
