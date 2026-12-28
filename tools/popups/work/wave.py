"""wave.py <number> <final.json: work id -> title, openings> <scores.json: work id -> what the last reader wrote>
Puts a wave that passed into the library (base/data/popups.json), with its scores in results.json, and ticks it in docs/POPUP_WAVES.md."""
import json,sys,os,datetime,re
n,F,S=int(sys.argv[1]),json.load(open(sys.argv[2])),json.load(open(sys.argv[3]));R=os.path.dirname(os.path.abspath(__file__))+'/../../../'
L='P1 P2 P3 P4 P5 W1 W2 W3 W4 W5'.split()
def save(p,t,d):
    for kw in ({'separators':(',',':')},{},{'indent':1},{'indent':2},{'indent':'\t'}):
        for asc in(False,True):
            if json.dumps(json.loads(t),ensure_ascii=asc,**kw)==t.rstrip('\n'):
                open(p,'w').write(json.dumps(d,ensure_ascii=asc,**kw)+('\n' if t.endswith('\n') else ''));return
    raise SystemExit('unknown layout '+p)
P=R+'library/base/data/popups.json';tp=open(P).read();pops=json.loads(tp);Q=R+'tools/popups/results.json';tq=open(Q).read();res=json.loads(tq);D=R+'docs/POPUP_WAVES.md';doc=open(D).read()
title={w['id']:w['title'] for w in json.load(open(R+'library/base/data/library.json'))['works']}
for i,f in F.items():
    sc={q:S[i][q] for q in L};assert min(sc.values())>=4 and len(f['openings'])==3,(title[i],sc)
    pops[i]={'openings':f['openings']}
    res[i]={'title':title[i],'pass':True,'clean':True,'scores':sc,'faults':[[x['opening'],x['line'],x['what']] for x in S[i]['faults']],'wave':n}
    a=f'- [ ] {title[i]}\n';assert a in doc,a;doc=doc.replace(a,a.replace('[ ]','[x]'),1)
save(P,tp,pops);save(Q,tq,res);open(D,'w').write(doc)
print(len(F),'in; pop-ups now',len(pops),'; still to do in this wave',[l[6:] for l in re.search(rf'## Wave {n}:.*?(?=\n## |\Z)',doc,re.S)[0].split('\n') if l.startswith('- [ ]')])
