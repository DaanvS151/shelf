import json,glob,sys
B='/home/claude/shelf/'
L=json.load(open(B+'library/base/data/library.json'));W={w['id']:w for w in L['works']};A={a['id']:a['name'] for a in L['authors']}
P=json.load(open(B+'library/base/data/popups.json'));R=json.load(open(B+'tools/popups/results.json'))
F={}
for f in glob.glob('facts/a*.json'):
    for a in json.load(open(f)): F[a['key']]=a['faults']
for x in json.load(open(B+'tools/popups/fact-check-20.json')):
    for i in P:
        if i in R and R[i]['title']==x['title']: F.setdefault(i[:8],[{'kind':'wrong',**q} if isinstance(q,dict) else q for q in x['wrong']]+[{'kind':'not_found','what':q} for q in x['not_found']])
ids=[i for i,x in R.items() if 'wave' not in x and not x['clean'] and i in W]
ids.sort(key=lambda i:(R[i]['pass'],i[:8] not in F,sum(R[i]['scores'].values())))
n=10;b=[ids[:11],ids[11:21]]+[ids[k:k+n] for k in range(21,len(ids),n)]
for k,x in enumerate(b):
    json.dump([{'id':i,'title':W[i]['title'],'author':', '.join(A.get(a,'') for a in W[i].get('authors',[])),'year':W[i].get('year'),'about':W[i].get('about'),'facts_checked':i[:8] in F,'fact_faults':F.get(i[:8],[]),'reader_scores':R[i]['scores'],'reader_and_script_faults':R[i]['faults'],'openings':P[i]['openings']} for i in x],open(f'fix/b{k+1:02d}.json','w'),ensure_ascii=False,indent=1)
print(len(ids),len(b),sum(i[:8] in F for i in ids),[sum(i[:8] in F for i in x) for x in b])
