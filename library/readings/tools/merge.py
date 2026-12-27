"""merge.py IN.json OUT.json : puts what was read (readings/*.py) into a copy of the library. Never write its result over the live one without Daan's yes.
Which reading belongs to which spine of the app: in order, or as PLAN says. Boxes are in mm on the front of the bookcase."""
import json,sys,re,unicodedata,runpy,uuid,copy as cp
import cv2,numpy as np
D='/mnt/project-files/shelf-scans/readings/'
L=runpy.run_path(D+'loft.py')['R'];B=runpy.run_path(D+'black.py')['R'];R={**L,**B}
lib=json.load(open(sys.argv[1]))
NS=uuid.UUID('5e1f0000-0000-4000-8000-000000000027')
uid=lambda *a:str(uuid.uuid5(NS,'|'.join(map(str,a))))
f=lambda s:re.sub(r'[^a-z0-9 ]','',unicodedata.normalize('NFKD',(s or '').lower().replace('&','and')).encode('ascii','ignore').decode()).strip()
r=lambda a,b:list(range(a,b+1))
def stack(box,weights):
    x0,y0,x1,y1=box;t=sum(weights);out=[];y=y0
    for w in weights: h=(y1-y0)*w/t;out.append([x0,round(y),x1,round(y+h)]);y+=h
    return out
def row(box,weights):
    x0,y0,x1,y1=box;t=sum(weights);out=[];x=x0
    for w in weights: h=(x1-x0)*w/t;out.append([round(x),y0,round(x+h),y1]);x+=h
    return out
# per shelf: for every reading in order an app spine (int) or a box of its own; `props`: spines that are ornaments; every spine not named goes
P={}
P['A-1-1a']=[0,2,3,4]
P['A-1-1b']=r(0,9)
P['A-1-2']=r(0,6)+r(8,28)+[[781,425,806,655]]
P['A-1-3a']=[[37,706,159,963],[160,765,207,965]]+stack([208,758,390,974],[50,50,56,58,30,22,40,30,40,37,28,32,28,18,24,33,38,29,23,30,25,35,40,27])
P['A-1-4']=[0,1,2]+stack([154,1091,366,1276],[50,38,33,46,63,67,72,45,53,32,42,53,55])+r(23,39)+[[781,1060,806,1277]]
P['A-1-5b']=[0]+r(5,9)
P['A-1-6']=[0,1,2]+stack([84,1656,254,1840],[70,130,95])+r(3,19)+[[790,1625,812,1825]]
P['A-1-7']=stack([170,1935,330,2160],[90,92,92,100,105])+[[330,1930,385,2160]]+r(0,11)
P['A-2-1a']=r(0,6)
P['A-2-1b']=r(0,4)+stack([1414,256,1576,332],[1]*6)
P['A-2-3']=r(0,9)+[12,10,11]+r(13,18)+[None,None]+[23,26,28,30]+[19,20,21,22,24,25,27,29,32,33,35,36,37,38,39,40,41,42,43]+[44,45,46,47,48,31,34,49,50,51,52,53]+[[1212,1110,1232,1280]]+r(54,61)
P['A-2-5a']=[[825,1314,868,1539],2,3,4,5,6,8,7,9,10,11,12,13]
P['A-2-6']=r(0,8)+[17,18]+r(9,16)
P['A-2-7']=[3,4,11]+stack([1035,1930,1225,1967],[1,1])+[0,1,2,5,6,7,8,10,19,20,21,22,23,24,25]+r(13,18)
P['B-1-6']=r(3,9)+r(12,28)+[0,1,2]+[10,11] # the three on top stood on the right in the later photo
P['A-3-7']=r(0,11)+r(16,20)+[12]+row([1944,2000,1965,2160],[1,1,1])+[14,15,21]
P['B-1-2']=r(0,5)+r(7,23)+[[657,640,783,648]]+r(24,27)
P['B-1-4']=r(0,6)+r(15,21)+[7,8,9,10,11,12,14]
P['B-1-8']=[0,1,2,3,[245,2600,279,2747],4,5,6,7,[329,2731,515,2757],[329,2757,515,2783]]+r(8,12)
P['B-1-9']=stack([80,2975,270,3140],[1]*5)+row([560,2985,686,3140],[1,1,1])+[0,2,3,4]
P['B-2-3']=r(0,14)+[17,18]
P['B-2-4']=[0,1,2,[1133,1950,1150,2146],3]+r(4,20)
P['B-2-6']=r(0,17)+row([1765,2605,1852,2803],[1,1])
P['B-2-7']=[0,1,2,[1086,2944,1112,3160]]+r(3,12)
ORNAMENT={'A-1-1b':[10,11,12,13],'A-1-5b':[1,2,3,4]}
WRONG={('A-2-6','The Rivals of Sherlock Holmes'),('B-1-3','The Survival Handbook')} # the app has another book there
works={x['id']:x for x in lib['works']};copies={x['id']:x for x in lib['copies']};authors={x['id']:x for x in lib['authors']}
byname={f(a['name']):a for a in lib['authors']}
def author(n):
    k=f(n)
    if k in byname:return byname[k]['id']
    a={'id':uid('author',k),'name':n};lib['authors'].append(a);byname[k]=a;return a['id']
def people(s): return [x.strip() for x in re.split(r',| and ',s) if x.strip() and '?' not in x] if s else []
strip=lambda t:re.sub(r'^(the|a|an|die) ','',f(t))
index={}
for w in lib['works']: index.setdefault(strip(w['title']),[]).append(w)
ROMAN=r'(?: Vol\. | )((?:X{0,2}(?:IX|IV|V?I{1,3}|V|X))|\d{1,2})$'
def book(title,by):
    """The work it is, with which volume. One that the library has already is used again."""
    vol=None;t=title
    m=re.search(r',? Deel (\w+)$',t) or (re.search(ROMAN,t) if not re.search(r'Richard III|Wenresepte|Omnibus|King Henry',t) else None)
    if m: vol=m[1];t=t[:m.start()].rstrip(', ')
    names=people(by);last={f(n).split()[-1] for n in names}
    for w in index.get(strip(t),[]):
        have={f(authors[a]['name']).split()[-1] for a in w.get('authors',[]) if a in authors}
        if not last or not have or last&have: return w,vol,False
    w={'id':uid('work',strip(t),*sorted(last)),'title':t}
    if names: w['authors']=[author(n) for n in names]
    lib['works'].append(w);index.setdefault(strip(t),[]).append(w);authors.update({a['id']:a for a in lib['authors']})
    return w,vol,True
items={i['id']:i for i in lib['items']};gone=set();stats=dict(same=0,named=0,suggested=0,unnamed=0,new_items=0,new_works=0,removed=0,corrected=0);cuts=[]
for u in lib['units']:
    G=np.linalg.inv(np.array(u['photo']['fromFace'],float))
    for sh in u['compartments']:
        lab=sh['label'];its=sorted([i for i in lib['items'] if i['shelf']==sh['id'] and i['kind']=='book'],key=lambda i:i['order'])
        plan=P.get(lab,r(0,len(its)-1));rs=R[lab]
        assert len(plan)==len(rs),(lab,len(plan),len(rs))
        used={p for p in plan if isinstance(p,int)}
        for k,i in enumerate(its):
            if k in used: continue
            assert 'copy' not in i,(lab,k)
            gone.add(i['id']);stats['removed']+=1
        if lab in ORNAMENT:
            b=[its[k]['box'] for k in ORNAMENT[lab]];first=items[its[ORNAMENT[lab][0]]['id']]
            box=[min(x[0] for x in b),min(x[1] for x in b),max(x[2] for x in b),max(x[3] for x in b)]
            n={k:v for k,v in first.items() if k in('shelf','order','colour','where')}
            n.update(id=uid('prop',lab),kind='prop',**({'label':'Box of books','is':'Box that looks like four old books'} if lab=='A-1-5b' else {'label':'Decorative pile','is':'Decorative pile with printed spines'}),box=box,front=True);lib['items'].append(n);cuts.append((n,u['label']))
        if lab=='A-1-3a': gone|={i['id'] for i in lib['items'] if i['shelf']==sh['id'] and i['kind']=='prop' and 'tin' in i.get('label','')}
        last=-1
        for n,(p,(title,by,photo,sure,note)) in enumerate(zip(plan,rs)):
            if p is None: continue
            if isinstance(p,int): i=its[p]
            else:
                i=dict(id=uid('item',lab,n),kind='book',shelf=sh['id'],box=p,size=[min(p[2]-p[0],p[3]-p[1]),max(p[2]-p[0],p[3]-p[1])],colour='#6b5a4a',far=True)
                near=its[min(used or [0],key=lambda q:abs(q-n))] if its else print('EMPTY',lab)
                i['where']={**near['where'],'spot':''};lib['items'].append(i);cuts.append((i,u['label']));stats['new_items']+=1
                if p[2]-p[0]>p[3]-p[1]: i['flat']=True
            last=i['order']=i['order'] if isinstance(p,int) else last+.01
            if 'copy' in i and (lab,title) not in WRONG: stats['same']+=1;continue
            if not title or sure=='no': i.pop('question',None);stats['unnamed']+=1;continue
            if 'copy' in i: stats['corrected']+=1
            if sure=='ask':
                i['question']={'candidate':{'title':title,'authors':people(by)},'confidence':.6,'why':'Glare hides the last word. I think it says “Laughter”.'};stats['suggested']+=1;continue
            w,vol,fresh=book(title,by);stats['new_works']+=fresh
            c={'id':uid('copy',i['id']),'work':w['id'],'status':'on_shelf','text':title+(' | '+by if by else ''),'sure':.95 if sure=='yes' else .7,'added':'2026-12-27T17:40:00+00:00'}
            if vol: c['volume']=vol
            if note: c['notes']=note[0].upper()+note[1:]
            pic=i.pop('cut',None) or i.get('image')
            if pic: c['spine']=pic
            lib['copies'].append(c);i['copy']=c['id']
            for k in('question','label','text','by'): i.pop(k,None)
            stats['named']+=1
lib['items']=[i for i in lib['items'] if i['id'] not in gone]
for s_ in {i['shelf'] for i in lib['items']}:
    for n,i in enumerate(sorted([i for i in lib['items'] if i['shelf']==s_ and i['kind']=='book'],key=lambda i:i['order'])): i['order']=n
used={i.get('copy') for i in lib['items']}
lib['copies']=[c for c in lib['copies'] if c['id'] in used or c['status']!='on_shelf']
before={c['work'] for c in copies.values()}
have={x for c in lib['copies'] for x in [c['work'],*c.get('contents',[])]}
lib['works']=[w for w in lib['works'] if w['id'] in have or w['id'] not in before or any(v.get('work')==w['id'] for s in lib['series'] for v in s['volumes'])]
for s in lib['series']:
    for v in s['volumes']:
        if not v.get('work'):
            w=next((w for w in index.get(strip(v['title']),[]) if w['id'] in have and (not v.get('authors') or {f(x).split()[-1] for x in v['authors']}&{f(authors[a]['name']).split()[-1] for a in w.get('authors',[]) if a in authors})),None)
            if w: v['work']=w['id'];stats['series']=stats.get('series',0)+1
lib['generated']=__import__('datetime').datetime.now(__import__('datetime').timezone.utc).isoformat();lib['revision']+=1
json.dump(lib,open(sys.argv[2],'w'),ensure_ascii=False,separators=(',',':'))
json.dump([(i['id'],i['box'],u,i.get('copy')) for i,u in cuts],open(sys.argv[2]+'.cuts','w'))
b=[i for i in lib['items'] if i['kind']=='book'];print(stats,'books',len(b),'named',sum('copy' in i for i in b),'unnamed',sum('copy' not in i for i in b),'works',len(lib['works']),'copies',len(lib['copies']))
