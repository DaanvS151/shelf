"""puts the descriptions, kinds, years and languages of the 14 into the library: base and live"""
import json
exec(open('/home/user/popup/w1/about.py').read())
for f in ('base','live'):
    p=f'/home/claude/shelf/library/{f}/data/library.json'; t=open(p).read(); d=json.loads(t)
    same=json.dumps(d,ensure_ascii=False,separators=(',',':')); nl=t.endswith('\n'); compact=same==t.rstrip('\n')
    n=0
    for w in d['works']:
        a=A.get(w['id'][:8])
        if not a: continue
        w.update(about=a[3],aboutBy='written',kinds=a[1],year=a[0]); n+=1
        for c in d['copies']:
            if w['id'] in (c.get('workId'),c.get('work')): c['language']=a[2]
    print(f,n,'compact' if compact else 'other format')
    if compact: open(p,'w').write(json.dumps(d,ensure_ascii=False,separators=(',',':'))+('\n' if nl else ''))
