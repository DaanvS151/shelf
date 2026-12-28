"""sheet.py <drawn folder> <out prefix> <per sheet> <ids json>: pop-ups under each other"""
import sys,json,cv2,numpy as np
ids=list(json.load(open(sys.argv[4])));n=int(sys.argv[3])
for k in range(0,len(ids),n):
    r=[cv2.imread(f'{sys.argv[1]}/{i}.jpg') for i in ids[k:k+n]];w=max(x.shape[1] for x in r)
    cv2.imwrite(f'{sys.argv[2]}{k//n+1}.jpg',np.vstack([cv2.copyMakeBorder(x,0,8,0,w-x.shape[1],0) for x in r]))
    print(k//n+1,ids[k:k+n])
