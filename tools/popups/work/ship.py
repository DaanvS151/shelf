"""ship.py <wave 2 recipes> <older recipes> <made: folder of m*.json> <readers: json list, json list...> -- <id prefixes>
Puts pop-ups that passed into the library (base/data/popups.json), with their scores in results.json, and for
new books the description, kinds, year and language in both copies of library.json."""
import json,sys,glob,os
a=sys.argv[1:];k=a.index('--');w2,old,made,*reads=a[:k];ids=a[k+1:]
R=os.path.dirname(os.path.abspath(__file__))+'/../../../'
W=json.load(open(w2));O=json.load(open(old));M={};S={}
for f in glob.glob(made+'/m*.json'): M.update(json.load(open(f)))
for f in reads:
    for x in json.load(open(f)): S[x['key'][:8]]=x
def load(p): t=open(p).read();return t,json.loads(t)
def save(p,t,d):
    for kw in ({'separators':(',',':')},{},{'indent':1},{'indent':2},{'indent':'\t'}):
        for asc in(False,True):
            if json.dumps(json.loads(t),ensure_ascii=asc,**kw)==t.rstrip('\n'):
                open(p,'w').write(json.dumps(d,ensure_ascii=asc,**kw)+('\n' if t.endswith('\n') else ''));return
    raise SystemExit('unknown layout '+p)
P=R+'library/base/data/popups.json';tp,pops=load(P);Q=R+'tools/popups/results.json';tq,res=load(Q)
B=json.load(open(R+'library/base/data/library.json'));title={w['id']:w['title'] for w in B['works']}
full=[i for i in {**W,**O} if i[:8] in ids];assert len(full)==len(ids),set(ids)-{i[:8] for i in full}
for i in full:
    s=S[i[:8]];sc={q:s[q] for q in('P1','P2','P3','P4','P5','W1','W2','W3','W4','W5')}
    assert min(sc.values())>=4,(i,sc)
    was=pops.get(i,{});pops[i]={**{q:v for q,v in was.items() if q!='openings'},'openings':(W if i in W else O)[i]['openings']}
    res[i]={'title':title[i],'pass':True,'clean':True,'scores':sc,'faults':[[f['opening'],f['line'],f['what']] for f in s['faults']],**({'wave':2} if i in W else {'mended':True})}
save(P,tp,pops);save(Q,tq,res)
new=[i for i in full if i in W]
for f in('base','live'):
    p=f'{R}library/{f}/data/library.json';t,d=load(p)
    for w in d['works']:
        if w['id'] in new:
            m=M[w['id']];w.update(about=m['about'],aboutBy='written',kinds=m['kinds'],year=m['year'])
            for c in d['copies']:
                if w['id'] in(c.get('workId'),c.get('work')): c['language']=m['language']
    save(p,t,d)
print(len(full),'in, of them new',len(new),'; pop-ups now',len(pops),'; clean',sum(1 for r in res.values() if r.get('clean')))
