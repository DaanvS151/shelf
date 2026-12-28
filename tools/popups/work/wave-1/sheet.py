# sheet.py <drawn folder> <out.jpg> <titles part,...>: whole pop-ups under each other
import sys,json,cv2,numpy as np
L={w['title']:w['id'] for w in json.load(open('/home/claude/shelf/library/live/data/library.json'))['works']}
rows=[]
for t in sys.argv[3].split(','):
  id=[v for k,v in L.items() if t.lower() in k.lower() and __import__('os').path.exists(f'{sys.argv[1]}/{v}.jpg')][0]
  im=cv2.imread(f'{sys.argv[1]}/{id}.jpg'); rows.append(im)
w=max(r.shape[1] for r in rows)
cv2.imwrite(sys.argv[2],np.vstack([cv2.copyMakeBorder(r,0,8,0,w-r.shape[1],0) for r in rows]))
print(rows[0].shape)
