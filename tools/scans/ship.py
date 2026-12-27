"""Everything the live app needs: the library, one sheet of spines for each bookcase, and the packs with all pictures."""
from work import HERE,REPO,WORK
import sys,json,cv2,numpy as np,pickle,hashlib,os,datetime
import packs;from shelf.services.atlas import pack as rows
OUT=WORK+'/ship/data/';os.makedirs(OUT,exist_ok=True)
for f in os.listdir(OUT): os.unlink(OUT+f)
lib=json.load(open('state/lib.json'));ex=json.load(open('base/data/extra.json'));S,F=packs.load();N=packs.unpack('base/data/small-19.bin');P=pickle.load(open('state/pics.pkl','rb'))
from spots import spots
print('order and spot changed for',spots(lib))
C={c['id']:c for c in lib['copies']};enc=lambda im,q:cv2.imencode('.webp',im,[cv2.IMWRITE_WEBP_QUALITY,q])[1].tobytes()
def full(n): return P[n] if n in P else (F.get(n) or N.get(n) or S.get(n) or (None,))[0]
def less(b,most,q=70):
    im=packs.dec(b);h,w=im.shape[:2];s=min(1,most[0]/w,most[1]/h);v=enc(cv2.resize(im,(max(1,round(w*s)),max(1,round(h*s))),interpolation=3) if s<1 else im,q);return v if len(v)<.75*len(b) else b
shown=lambda i:(C.get(i.get('copy'),{}).get('art') or {}).get('spine') or i.get('image')
# which pictures anything still mentions
import covers
FR,SRC=covers.apply(lib);P.update(FR);json.dump(SRC,open('state/fronts.json','w'));print('fronts',len(SRC),len(FR))
refs=set()
def walk(o):
    if isinstance(o,dict): [walk(v) for v in o.values()]
    elif isinstance(o,list): [walk(v) for v in o]
    elif isinstance(o,str) and '/' in o and o.rsplit('.',1)[-1] in('webp','jpg','png'): refs.add(o)
walk(lib);walk({k:v for k,v in ex.items() if k not in('apart','sheets')})
sheets={}
for u in lib['units']:
    sh={c['id'] for c in u['compartments']};I=[i for i in lib['items'] if i['shelf'] in sh and shown(i) and i.get('box') and full(shown(i))]
    pic=[packs.dec(full(shown(i))) for i in I];dens=[2.6 if shown(i) in P or (C.get(i.get('copy'),{}).get('art')) else 1.5 for i in I]
    k=1.0
    while True:
        sz=[]
        for i,p,d in zip(I,pic,dens):
            L=max(i.get('size') or [i['box'][2]-i['box'][0],i['box'][3]-i['box'][1]]);s=min(1,d*L/max(p.shape[:2]))*k;sz.append((max(2,round(p.shape[1]*s)),max(2,round(p.shape[0]*s))))
        at,h=rows(sz,2048,2)
        if h<=4096: break
        k*=.96
    h=max(64,-(-h//64)*64);im=np.full((h,2048,3),90,np.uint8);A={}
    for i,p,(w,g),(x,y) in zip(I,pic,sz,at): im[y-2:y+g+2,x-2:x+w+2]=cv2.copyMakeBorder(cv2.resize(p,(w,g),interpolation=cv2.INTER_AREA),2,2,2,2,cv2.BORDER_REPLICATE);A[i['id']]=[x,y,w,g]
    b=enc(im,84);n='atlases/'+hashlib.sha256(b).hexdigest()[:24]+'.webp';sheets[u['id']]={'image':n,'width':2048,'height':h,'at':A};F[n]=(b,'image/webp');print(u['name'],len(I),'on the sheet',im.shape,len(b)//1000,'kB','density x%.2f'%k)
ex['sheets']=sheets;lost=[r for r in refs if not full(r)]
print('mentioned',len(refs),'not there',len(lost),lost[:5])
MOST={'spines':(400,400),'sharp':(400,400),'art':(210,330),'covers':(230,400),'captures':(480,480)}
first=[shown(i) for i in lib['items'] if shown(i)];front=[c['front'] for c in lib['copies'] if c.get('front')]
order=list(dict.fromkeys([r for r in first+front+sorted(refs) if r in refs and full(r)]));small=[];big=[]
for n in order:
    w=full(n);old=S.get(n) if n not in P else None;v=old[0] if old else less(w,MOST.get(n.split('/')[0],(400,400)),62 if n in FR else 66);small.append((n,v))
    if len(v)<len(w): big.append((n,w))
def split(L,z):
    o=[[]];s=0
    for n,b in L:
        if s and s+len(b)>z: o.append([]);s=0
        o[-1].append((n,b));s+=len(b)
    return o
a=split(small,420000);b=split(big,1900000);b+=[[(s['image'],F[s['image']][0])] for s in sheets.values()]
for k,L in(('small',a),('full',b)):
    for n,p in enumerate(L): packs.pack(OUT+f'{k}-{n}.bin',{x:(v,'image/webp' if v[:4]==b'RIFF' else 'image/jpeg') for x,v in p})
ex['lists']=len(a);ex['apart']={x:n for n,p in enumerate(b) for x,_ in p}
lib['generated']=datetime.datetime.now(datetime.timezone.utc).isoformat();lib['revision']+=1
c=ex['prompts']['colours']
from shelf.domain.colour import colour_name
for i in lib['items']:
    if i.get('colour') and i['colour'] not in c: c[i['colour']]=colour_name(i['colour'])
for u in lib['units']:
    sh={x['id'] for x in u['compartments']};m=[i['id'] for i in lib['items'] if i['shelf'] in sh and shown(i) and i.get('box') and i['id'] not in sheets[u['id']]['at']];assert not m,m
j=lambda n,v:json.dump(v,open(OUT+n,'w'),ensure_ascii=False,separators=(',',':'),default=float)
j('library.json',lib);j('extra.json',ex)
print('small',len(a),sum(len(v) for _,v in small)/1e6,'full',len(b),sum(len(v) for _,v in big)/1e6,'colours missing',len({i.get('colour') for i in lib['items']}-set(c)-{None}))
