from work import HERE,REPO,WORK
import json,struct,glob,re,cv2,numpy as np
B=WORK+'/before/data/'
def unpack(p):
    b=open(p,'rb').read();n=struct.unpack('<I',b[:4])[0];j=json.loads(b[4:4+n]);o=4+n;return {k:(b[o+s:o+s+z],t) for k,(s,z,t) in j.items()}
def pack(p,d):
    idx={};body=b''
    for k,(v,t) in d.items(): idx[k]=[len(body),len(v),t];body+=v
    j=json.dumps(idx,separators=(',',':')).encode();j+=b' '*((-len(j))%4);open(p,'wb').write(struct.pack('<I',len(j))+j+body);return 4+len(j)+len(body)
num=lambda p:int(re.search(r'-(\d+)\.bin',p)[1])
def load():
    small={};full={}
    for p in sorted(glob.glob(B+'small-*.bin'),key=num): small.update(unpack(p))
    for p in sorted(glob.glob(B+'full-*.bin'),key=num): full.update(unpack(p))
    return small,full
def dec(b): return cv2.imdecode(np.frombuffer(b,np.uint8),1)
if __name__=='__main__':
    import collections
    s,f=load();print(len(s),len(f));c=collections.Counter()
    for d,n in((s,'small'),(f,'full')):
        for k,(v,t) in d.items(): c[(n,k.split('/')[0])]+=len(v)
    print({k:round(v/1e6,2) for k,v in c.items()});print([ (k,dec(f[k][0]).shape) for k in list(f) if k.startswith('art')][:6])
    print(collections.Counter(k.split('/')[0] for k in f),collections.Counter(k.split('/')[0] for k in s))
