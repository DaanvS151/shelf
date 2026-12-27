"""Places a photo on the front of its bookcase from the outlines in it: each spine that the old overview also had gives four corners."""
from work import HERE,REPO,WORK
import sys,json,numpy as np,cv2,pickle,os
import out
lib=json.load(open('base/data/library.json'));U={u['label']:u for u in lib['units']}
def pt(h,q): return cv2.perspectiveTransform(np.float32([q]),np.float64(h))[0]
O=out.outlines();M=pickle.load(open('state/man.pkl','rb')) if os.path.exists('state/man.pkl') else {}
I={(i['where']['label'],i['order']):i for i in lib['items'] if i['kind']=='book'}
def old(i):
    if i.get('photo') and i['photo'].get('quad'): return pt(np.linalg.inv(np.array(U[i['where']['label'][0]]['photo']['fromFace'],float)),i['photo']['quad'])
def fit(ph):
    A=[];B=[];w=[]
    for (lab,n),(p,q,o) in O.items():
        if p!=ph or any(x[:4] in('pad=','fill','cut=','turn','as=B') for x in o): continue
        i=I.get((lab,n));m=old(i) if i else None
        if m is None: continue
        A+=list(out.snap(ph,q) if 'as-is' not in o else q);B+=list(m);w+=[(lab,n)]*4
    if len(A)<8: return None
    H,k=cv2.findHomography(np.float32(A),np.float32(B),cv2.RANSAC,9.0,maxIters=8000,confidence=.999);e=np.linalg.norm(pt(H,A)-np.float32(B),axis=1);k=k.ravel()>0
    return H,int(k.sum()),len(A),float(np.median(e)),float(np.median(e[k]))
if __name__=='__main__':
    for ph in sys.argv[1:]:
        r=fit(ph);print(ph,None if r is None else (r[1:],))
        if r: M[ph]=(r[0],r[1],'outlines')
    pickle.dump(M,open('state/man.pkl','wb'))
