# old above new for some openings:  ab.py <new folder> <out.jpg> title:n ...
import sys,json,cv2,numpy as np
D='/home/claude/shelf/tools/popups/'
L={w['title']:w['id'] for w in json.load(open('/home/claude/shelf/library/live/data/library.json'))['works']}
a=[];b=[]
for t in sys.argv[3:]:
  t,n=t.rsplit(':',1);n=int(n)-1
  for f,o in((D+'out-was/all/',a),(sys.argv[1]+'/',b)):
    im=cv2.imread(f+L[t]+'.jpg');im=im[60:440,n*528:n*528+520].copy();cv2.putText(im,t[:40],(6,16),0,.5,(255,255,255),1,16);o.append(im)
k=5;rows=[]
for i in range(0,len(a),k):
  for o in(a,b):
    r=o[i:i+k];r+= [np.zeros_like(a[0])]*(k-len(r));rows.append(np.hstack(r))
cv2.imwrite(sys.argv[2],np.vstack(rows))
