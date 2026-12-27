import json,collections,sys
sys.path.insert(0,'/home/user/covers');import covers
l=json.load(open('/home/user/scan/sp/lib.json'));p,src=covers.apply(l);W={w['id']:w for w in l['works']};C={c['id']:c for c in l['copies']}
R=[('A-1-2',[14],'glare over the title'),('A-1-3a',[0],'older picture used, the tin reflects'),('A-1-3a',[1],'flash over the title'),('A-1-5a',[13],'worn, no title to read'),('A-1-6',[12],'flash, shows your other copy'),
('A-1-7',[0,1,2,3,4],'left ends dark or cut off'),('A-2-3',[54],'older picture used, no title to read'),('A-2-5a',[0],'top cut off'),('A-2-6',[2],'shows your other copy'),
('A-3-1a',[3],'older picture used'),('A-3-1b',[0,1,2,5],'tops cut off or too bright'),('A-3-1b',[3,7],'older picture used'),('A-3-6',[0],'left part hidden'),
('B-1-1',[0,1,2,3],'photo too coarse'),('B-1-2',[15,16,22,23],'photo too coarse'),('B-1-2',[27],'lower half hidden'),('B-1-3',[19,30],'cut off'),('B-1-3',[22],'title faint'),('B-1-5',[10,11,12],'right ends dark'),
('B-1-6',[11],'shows its twin'),('B-1-6',[12],'tassel hangs over the title'),('B-1-6',[25],'hidden, shows its other volume'),('B-2-1',[0],'behind the photo frame, partly rebuilt'),('B-2-1',[4],'partly hidden'),('B-2-2',[1,8],'half hidden'),('B-2-5',[0,21],'tops cut off')]
B={(i['where']['label'],i['order']):i for i in l['items'] if i['kind']=='book'}
nm=lambda i:(W[C[i['copy']]['work']]['title']+(' '+str(C[i['copy']]['volume']) if C[i['copy']].get('volume') and W[C[i['copy']]['work']]['title'] in ('Versamelde Werke','Short Stories') else '') if i.get('copy') else 'book without a title')
o=['# Shelf: spines to photograph again, and where each front cover comes from','','Books are counted from the left (a pile from the top).','','## Spines that need one more photo','']
n=0;last=None
for lab,os_,why in R:
    i0=B[(lab,os_[0])]['where'];h=f"### {i0['room']}, {i0['unit'].lower()}: {i0['shelf']}"
    if h!=last: o+=['',h,''];last=h
    for k in os_: o.append(f"- {nm(B[(lab,k)])} (number {k+1}): {why}");n+=1
G=collections.OrderedDict((k,collections.OrderedDict()) for k in ('own','other','plain'))
tot=collections.Counter()
for i in B.values():
    if not i.get('copy'): tot['no title']+=1;continue
    c=C[i['copy']];w=W[c['work']]
    k='own' if (c.get('front') and c.get('match') in('exact','same art')) else 'other' if c.get('front') or w.get('cover') else 'plain'
    tot[k]+=1;t=w['title']+(' ('+', '.join(a for a in w.get('authorNames',[]))+')' if w.get('authorNames') else '');G[k][t]=G[k].get(t,0)+1
for k,h in (('own','Official cover of your own edition, or with the same art'),('other','Cover of another edition, as yours was not found'),('plain','Plain cover in the colour of the spine, as no cover was found')):
    o+=['',f'## {h}: {tot[k]} books','']+[f"- {t}"+(f' ({m} books)' if m>1 else '') for t,m in sorted(G[k].items())]
D='/mnt/project-files/shelf-scans/Shelf covers and photos to retake.md'
open(D,'w').write('\n'.join(o)+'\n');print(n,tot,collections.Counter((lab[:3]) for lab,o_,_ in R for _ in o_))
