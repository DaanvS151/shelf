from work import HERE,REPO,WORK;import os;os.chdir(WORK+'/covers')
import json,re,time,urllib.parse,urllib.request,os,hashlib,xml.etree.ElementTree as ET
from bound import bound
D=json.load(open('eds.json'));N={'a':'http://www.w3.org/2005/Atom','dc':'http://purl.org/dc/terms','g':'http://schemas.google.com/books/2008'};out={}
def get(u):
    f='meta/g'+hashlib.md5(u.encode()).hexdigest()+'.xml'
    if os.path.exists(f): return open(f,'rb').read()
    for k in range(4):
        try:
            r=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Shelf/1.0'}),timeout=30).read();open(f,'wb').write(r);time.sleep(.6);return r
        except Exception as e: err=e;time.sleep(4*(k+1))
    print('failed',u,err,flush=True)
T=[(c,v) for c,v in D.items() if not bound(v['lab'],v['order'])];print(len(T))
for n,(c,v) in enumerate(T):
    t=re.split(r' / |; |: ',v['title'])[0];last=v['authors'][0].split()[-1] if v['authors'] else '';E=[]
    q=' '.join('intitle:'+w for w in re.findall(r"[\w'’]+",t)[:6])+(f' inauthor:{last}' if last else '')
    b=get('https://books.google.com/books/feeds/volumes?'+urllib.parse.urlencode({'q':q,'max-results':20}))
    if b:
        try: R=ET.fromstring(b)
        except Exception: R=None
        for e in (R.findall('a:entry',N) if R is not None else []):
            x=lambda k:[z.text or '' for z in e.findall('dc:'+k,N)];thumb=[l.get('href') for l in e.findall('a:link',N) if l.get('rel','').endswith('thumbnail')]
            E.append(dict(id=e.find('a:id',N).text.rsplit('/',1)[1],title=': '.join(x('title')),by=x('creator'),pub=x('publisher'),date=x('date'),isbn=x('identifier'),lang=x('language'),thumb=bool(thumb)))
    out[c]=E
    if n%40==0: print(n,v['title'],len(E),sum(e['thumb'] for e in E),flush=True);json.dump(out,open('goog.json','w'))
json.dump(out,open('goog.json','w'));print('done',flush=True)
