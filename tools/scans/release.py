"""release.py BUILD DATA LIVE.json : what to send to the live page, and what to take away there.
BUILD: the folder of `npx vite build --mode demo`. DATA: the folder that ship.py filled. LIVE.json: the files the page has now, [{"path","sha256"}].
Files that the page doesn't use are left out, as it may have 512 at most. Prints {"send":[{"as","path"}],"remove":[…]}."""
import json,os,hashlib,re,sys
build,data,live=sys.argv[1:4];had={x['path']:x.get('sha256') for x in json.load(open(live))}
every=lambda root,pre='':{pre+os.path.relpath(os.path.join(d,x),root):os.path.join(d,x) for d,_,n in os.walk(root) for x in n}
app=every(build);new={**app,**every(data,'data/')}
sha=lambda p:hashlib.sha256(open(p,'rb').read()).hexdigest()
spare=lambda p:p!='licences/rooms.txt' and p not in had and p.replace('.all.bin','.bin') not in had and (p.startswith(('icons/','licences/','rooms/')) or ('literata' in p and p.endswith('woff2')))
send=[{'as':p,'path':os.path.abspath(q)} for p,q in sorted(new.items()) if not spare(p) and had.get(p)!=sha(q)]
gone=[p for p in had if p not in new and (p.startswith(('assets/','rooms/things/')) or re.match(r'data/(small|full)-\d+\.bin$',p))]
names=(set(had)-set(gone))|{x['as'] for x in send}
print('files',len(names),'sent',len(send),'MB',round(sum(os.path.getsize(x['path']) for x in send)/1e6,1),'taken away',len(gone),file=sys.stderr)
assert len(names)<=512,'the page may have 512 files'
print(json.dumps({'send':send,'remove':gone}))
