"""Every photo onto the front of its bookcase (mm): straight where that works, else through a neighbour that overlaps it."""
from work import HERE,REPO,WORK
import pickle,numpy as np,cv2,json
R=pickle.load(open('state/r.pkl','rb'));H={};N={}
S=np.diag([1.6,1.6,1])
for (a,b),(h,n) in R:
    if b[0]=='o' and h is not None and n>N.get(a[1],0): N[a[1]]=n;H[a[1]]=np.linalg.inv(S)@h
U={u['label']:u for u in json.load(open(WORK+'/before/library.json'))['units']}
def foot(h,u):
    q=cv2.perspectiveTransform(np.float32([[[0,0],[2576,0],[2576,1450],[0,1450]]]),h)[0]
    d=[np.linalg.norm(q[i]-q[(i+1)%4]) for i in range(4)];ok=cv2.isContourConvex(q.astype(np.float32)) and cv2.contourArea(q.astype(np.float32),True)>0 and max(d)<2600 and min(d)>150 and .6<d[0]/d[2]<1.67 and .6<d[1]/d[3]<1.67 and 1.2<(d[0]+d[2])/(d[1]+d[3])<2.6
    return q,ok
un=lambda k:'B' if int(k)<=24771 else 'A'
good={k:(H[k],N[k],'') for k in H if N[k]>=12 and foot(H[k],un(k))[1]}
E={}
for (a,b),(h,n) in R:
    if b[0]!='o' and n>=16: E.setdefault(a[1],[]).append((b[1],h,n));E.setdefault(b[1],[]).append((a[1],np.linalg.inv(h),n))
while True:
    c=[(n,k,o,h) for k in E if k not in good for o,h,n in E[k] if o in good and foot(good[o][0]@h,un(k))[1]]
    if not c:break
    n,k,o,h=max(c,key=lambda x:x[0]);good[k]=(good[o][0]@h,n,'via '+o)
if __name__=='__main__':
    lib=json.load(open(WORK+'/base/data/library.json'));C={c['id']:c for c in lib['copies']}
    I=[i for i in lib['items'] if i['kind']=='book' and i.get('photo')]
    SH={s['id']:s['label'] for u in lib['units'] for s in u['compartments']}
    for k in sorted(set(N)|set(good)):
        if k in good:
            q,_=foot(good[k][0],un(k));print(k,good[k][1],good[k][2],q.round().astype(int).tolist())
        else: print(k,'--',N.get(k))
    pickle.dump(good,open('state/good.pkl','wb'))
