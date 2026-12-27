from work import HERE,REPO,WORK;import os;os.chdir(WORK+'/covers')
import json,os,time,urllib.request,sys
from concurrent.futures import ThreadPoolExecutor
from choice import CH
S=json.load(open('shown.json'));K=[S[str(m)][i][0] for m,i,g in CH.values()]
if os.path.exists('choice2.json'): K+=list(json.load(open('choice2.json')).values())
def get(key):
    f='pictures/'+key.replace(':','_')+'.jpg'
    if os.path.exists(f) and os.path.getsize(f)>2000: return
    k,v=key.split(':');u=f'https://covers.openlibrary.org/b/id/{v}-L.jpg' if k=='ol' else f'https://books.google.com/books/content?id={v}&printsec=frontcover&img=1&zoom=1&fife=w800'
    for t in range(4):
        try: b=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Shelf/1.0 (private home library)'}),timeout=60).read();open(f,'wb').write(b);time.sleep(.2);return
        except Exception as e: err=e;time.sleep(3*(t+1))
    print('failed',key,err,flush=True)
with ThreadPoolExecutor(3) as ex: list(ex.map(get,dict.fromkeys(K)))
print('done',len(set(K)))
