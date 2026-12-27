from work import HERE,REPO,WORK
import cv2,sys,glob,numpy as np
P={f[-9:-4]:f for f in glob.glob(WORK+'/photos/*/*.jpg')}
# view.py PHOTO x0 y0 x1 y1 : that part, with a ruler in photo pixels
k=sys.argv[1];x0,y0,x1,y1=map(int,sys.argv[2:6]) if len(sys.argv)>5 else (0,0,2576,1450)
im=cv2.imread(P[k])[y0:y1,x0:x1];s=min(1900/im.shape[1],1500/im.shape[0]);im=cv2.resize(im,None,fx=s,fy=s,interpolation=3 if s<1 else 2)
g=float(sys.argv[6]) if len(sys.argv)>6 else 1
if g!=1: im=np.clip(255*(im/255.)**g,0,255).astype(np.uint8)
for v in range((x0//100+1)*100,x1,100):
    x=int((v-x0)*s);cv2.line(im,(x,0),(x,im.shape[0]),(255,255,0),1);cv2.putText(im,str(v),(x+2,12),0,.42,(0,255,255),1)
for v in range((y0//100+1)*100,y1,100):
    y=int((v-y0)*s);cv2.line(im,(0,y),(im.shape[1],y),(255,255,0),1);cv2.putText(im,str(v),(2,y-2),0,.42,(0,255,255),1)
cv2.imwrite(f'{WORK}/state/v.jpg' if len(sys.argv)<8 else sys.argv[7],im,[1,88])
