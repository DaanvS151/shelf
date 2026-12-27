from work import HERE,REPO,WORK
import json,cv2,numpy as np,sys
l=json.load(open(WORK+'/before/library.json'))
U={u['label']:u for u in l['units']}
def face(u,s=2.0):
    im=cv2.imread(f"{REPO}/datasets/samples/{u.lower()}-overview.jpg");H=np.array(U[u]['photo']['fromFace'],float)
    W=U[u]['photo'];sc=im.shape[1]/W.get('width',im.shape[1])
    M=np.linalg.inv(np.diag([sc,sc,1])@H);S=np.diag([s,s,1])
    return cv2.warpPerspective(im,S@M,(int(U[u]['width']*s),int(U[u]['height']*s)))
def shelf(F,lab,s=2.0,boxes=True):
    u=U[lab[0]];sh=[c for c in u['compartments'] if c['label']==lab][0]
    its=sorted([i for i in l['items'] if i['shelf']==sh['id'] and i['kind']=='book'],key=lambda i:i['order'])
    p=np.array(sh['polygon']);x0,y0=p.min(0);x1,y1=p.max(0)
    B=[i['box'] for i in its];x0=min(x0,min(b[0] for b in B));x1=max(x1,max(b[2] for b in B))
    im=F.copy()
    for k,b in enumerate(B):
        if boxes:
            col=[(0,255,255),(0,255,0),(255,128,255)][k%3];cv2.rectangle(im,(int(b[0]*s),int(b[1]*s)),(int(b[2]*s),int(b[3]*s)),col,1);
            tall=b[3]-b[1]>b[2]-b[0]
            cv2.putText(im,str(k),(int(b[0]*s)+3,int((b[1]+ (12+ (k%4)*14 if tall else (b[3]-b[1])/2+4))*s)),0,.7,(255,255,255),3);cv2.putText(im,str(k),(int(b[0]*s)+3,int((b[1]+ (12+ (k%4)*14 if tall else (b[3]-b[1])/2+4))*s)),0,.7,(0,0,255),2)
    return im[int(max(0,y0-10)*s):int((y1+10)*s),int(max(0,x0-10)*s):int((x1+10)*s)]
if __name__=='__main__':
    print({k:v for k,v in U['B']['photo'].items() if k!='fromFace'})
    F={u:face(u) for u in 'AB'}
    for lab in sys.argv[1:]: cv2.imwrite(f'd_{lab}.jpg',shelf(F[lab[0]],lab))
