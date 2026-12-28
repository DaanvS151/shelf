import json
B='/home/claude/shelf/'
L=json.load(open(B+'library/base/data/library.json'));W={w['id']:w for w in L['works']};A={a['id']:a['name'] for a in L['authors']}
P=json.load(open(B+'library/base/data/popups.json'));R=json.load(open(B+'tools/popups/results.json'))
done={x['title'] for x in json.load(open(B+'tools/popups/fact-check-20.json'))}
o=[]
for i,x in R.items():
    if x.get('wave') or x['title'] in done or i not in W: continue
    o.append((x['clean'],x['pass'],i))
o.sort(key=lambda t:(t[0],t[1]));out=[]
for c,p,i in o:
    w=W[i]
    out.append({'key':i[:8],'title':w['title'],'author':', '.join(A.get(a,'') for a in w.get('authors',[])),'year':w.get('year'),'about':w.get('about'),'say':[q['say'] for q in P[i]['openings']],'scene':[f"{q['place']}, {q.get('time','')}: "+'; '.join(f"{h.get('who') or h['what']} ({h['what']}) {h.get('does','')}" for h in q.get('people',[])) for q in P[i]['openings']]})
n=10;b=[out[k:k+n] for k in range(0,len(out),n)]
for k,x in enumerate(b): json.dump(x,open(f'facts/b{k+1:02d}.json','w'),ensure_ascii=False,indent=1)
print(len(out),len(b),len({x['key'] for x in out}),sum(not c for c,_,_ in o))
for w in L['works']:
    if 'Potter' in w['title'] or 'Dark Tower' in w['title'] or 'Artemis' in w['title']: print(w['id'][:8],w['title'],w.get('year'),w['id'] in P)
