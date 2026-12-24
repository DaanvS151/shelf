import sys,re
from emit import *
import figs
from figs import GG,LG,SG,DD,D,heart,moonflower
import pano
palette.C['mo']=('#fff3c9','#f1f0d8'); palette.C['ms']=('#fbe3a4','#cfdcc4'); palette.C['ry']=('#fbedbf','#3f7f80'); palette.C['rz']=('#f7ecca','#2a5f66')
def rays(f,cx,cy,R,k,L,c,seed,w=3,j=.35):
    q=random.Random(seed); d=''
    for i in range(k):
        a=2*math.pi*(i+q.uniform(-.2,.2))/k; l=L*q.uniform(1-j,1); r0=R+q.uniform(0,L*.12)
        d+=cut(cx+r0*math.cos(a),cy+r0*math.sin(a),cx+(r0+l)*math.cos(a),cy+(r0+l)*math.sin(a),w)
    f.add(c,d)
def disc(f,c,x,y,r): f.add(c,f'M{n(x-r)} {n(y)}a{n(r)} {n(r)} 0 1 0 {n(2*r)} 0a{n(r)} {n(r)} 0 1 0 {n(-2*r)} 0Z')
def moon():
    P=Pic(80,80); f=Fig(); disc(f,'mo',40,40,33); D(f,'ms','M40 7A33 33 0 0 1 40 73A42 42 0 0 0 40 7Z',cut(24,26,36,22,3,-2),cut(18,44,34,48,4,3),cut(30,60,44,57,3,2)); P.fig(f); P.save('moon.svg')
# ------------------------------------------------------------------------------------ the bar is the pond
palette.C['wa']=('#1d5a5e','#0b3a40'); palette.C['wb']=('#164a50','#07292d'); palette.C['wc']=('#3f8a88','#23656c'); palette.C['wd']=('#a9d8cd','#6fb3ad'); palette.C['bk']=('#1f4f3c','#081f25')
palette.C['le']=('#4d9560','#2a7a68'); palette.C['lf']=('#2f7350','#1a5551')
def pad(f,x,y,w,ang=.5,h=.36):
    pts=[]; a0=ang+.16; 
    for i in range(13): a=a0+(2*math.pi-.32)*i/12; pts.append((x+w*math.cos(a),y+w*h*math.sin(a)))
    f.add('wb',smooth([(px+1,py+3.4) for px,py in pts])+f'L{n(x+1)} {n(y+3.400)}Z').add('le',smooth(pts)+f'L{n(x)} {n(y)}Z'); f.add('gc',''.join(cut(x,y,x+w*.8*math.cos(ang+k),y+w*h*.8*math.sin(ang+k),1.1) for k in(.8,1.6,2.4,3.2,4.0,4.8,5.5)))
def waterlily(f,x,y,s):
    for a,L in((-78,17),(78,17),(-52,19),(52,19),(-26,20),(26,20),(0,20)): leaf(f,x+a*.05*s,y,a,L*s,8*s,-a*.12,'lance',('w1','w2',''),0,1,4,rib=0)
    for a,L in((-60,12),(60,12),(-34,13),(34,13),(0,12)): leaf(f,x+a*.04*s,y+2*s,a,L*s,7*s,-a*.2,'lance',('pw','p1',''),0,1,4,rib=0)
palette.C['st']=('#e9dfc9','#6d877e'); palette.C['su']=('#b9aa8b','#3a564d'); palette.C['sv']=('#d8cbb0','#587268'); palette.C['sl']=('#fbf6e8','#a9c3b7')
for c in('st','sv'): palette.KEY[c]=('#4b4636','#0a1d15')
def bar():
    """the rim of the pond: moss, a row of round stones, water"""
    W=824; P=Pic(W,110); q=random.Random(8); f=Fig()
    D(f,'bk','M0 20'+smooth_join((0,20),[(x,20+1.6*math.sin(2*math.pi*x/W*5)) for x in range(0,W+1,W//16)][:-1]+[(W,20)])+'V110H0Z')
    P.fig(f)
    f=Fig(); D(f,'wa','M0 31H824V110H0Z'); D(f,'wb','M0 30H824V38'+smooth_join((W,38),[(W-x,38+1.5*math.sin(2*math.pi*x/W*9)) for x in range(0,W+1,W//24)][:-1]+[(0,38)])+'Z')
    d=e=''
    for x,y,l in((96,46,22),(104,103,40),(186,42,16),(238,104,30),(300,44,26),(318,102,36),(470,45,20),(520,104,40),(556,43,22),(640,104,30),(722,45,24),(746,102,40),(14,104,34),(26,43,14),(664,42,16)): d+=cut(x,y,x+l,y,1.8); e+=cut(x+5,y-3,x+l*.7,y-3,1.4)
    f.add('wc',d).add('wd',e); P.fig(f)
    # small things that grow between the stones, low and close
    for k,x,y,s in(('rosette',62,24,.34),('rosette',668,24,.32),('daisies',246,22,.32),('daisies',760,22,.30)): P.put(k,x,y,s)
    f=Fig(); x=-14
    xs=[]
    while x<W-14: w=q.choice((22,28,34,42,50,58))*q.uniform(.92,1.08); xs.append((x,w)); x+=w*.93
    k=(W)/(x+14); xs=[((x+14)*k-14,w*k) for x,w in xs]
    for wrap in(0,W):
        for i,(x,w) in enumerate(xs):
            x0=x+wrap
            if x0>W or x0+w<0: continue
            r=random.Random(i); h=11+w*.17+r.uniform(-1.5,1.5); y=35+r.uniform(-1,1); c='st' if i%3 else 'sv'; m=x0+w/2
            f.add(c,f'M{n(x0+1)} {n(y-h*.35)}C{nums((x0+1,y-h*.95,x0+w*.25,y-h,m,y-h*1.02,x0+w*.8,y-h,x0+w-1,y-h*.85,x0+w-1,y-h*.35,x0+w-1,y+1,x0+w*.8,y+2,m,y+2,x0+w*.2,y+2,x0+1,y+1,x0+1,y-h*.35))}Z')
            f.add('su',f'M{n(x0+w-1)} {n(y-h*.35)}C{nums((x0+w-1,y+1,x0+w*.8,y+2,m,y+2,x0+w*.2,y+2,x0+1,y+1,x0+1,y-h*.35,x0+w*.2,y-h*.1,x0+w*.75,y-h*.05,x0+w-1,y-h*.35))}Z')
            f.add('sl',cut(x0+w*.2,y-h*.74,x0+w*.55,y-h*.86,2,-1))
    P.fig(f)
    P.put('frog',518,-1,.20); 
    f=Fig(); pad(f,533,45,11,2.4); pad(f,120,46,10,.6); P.fig(f); P.save('pond.svg')
# --------------------------------------------------------------------- the house wall round the lit window
def creeper():
    """one corner of the window, no more"""
    W,H=412,284; P=Pic(W,H); f=Fig(); P.raw('<g transform="translate(0 24)">')
    stem(f,416,232,398,132,6,5,-8,'t1','tc'); stem(f,399,138,352,98,5,3.600,8,'t1'); stem(f,356,100,246,110,3.600,2,-10,'t1'); stem(f,392,112,402,-30,4,2.600,7,'t1'); stem(f,396,60,340,30,3,1.800,-8,'t1')
    L=[(404,214,64,.72),(401,190,-118,.70),(400,166,58,.80),(392,146,-134,.86),(396,122,64,.92),(378,116,-166,.92),(372,98,-24,.96),(352,108,168,.86),(338,94,-18,.80),(318,107,-172,.76),(302,98,14,.64),(284,109,170,.60),(266,104,-22,.48),(248,110,-96,.44),
       (398,88,-48,.90),(402,62,44,.86),(394,46,-70,.80),(400,18,10,.86),(384,2,-20,.84),(410,-4,30,.8),(376,48,150,.74),(358,38,-36,.66),(342,31,-104,.54)]
    for i,(x,y,a,s) in enumerate(L): heart(f,x,y,a,s*.92,(('g2','g3','gc'),LG,('g3','d2','g2'),GG,('g2','g3','g1'))[i%5])
    for x,y,s,sq in((366,112,.74,.94),(394,176,.52,.95),(392,30,.56,.9)): moonflower(f,x,y,s,x*.1,sq)
    leaf(f,318,100,-52,24,9,14,'ovate',('w1','w2',''),0,1,4,rib=0)
    P.fig(f); P.raw('</g>'); P.save('creeper.svg')
# --------------------------------------------- the sprig that lies along the foot of a strip, and grows beside a list
def sprig():
    P=Pic(168,30); f=Fig(); 
    stem(f,168,3,8,3,3.200,1.600,0,'g3')
    for i,(x,a,s) in enumerate(((158,152,.40),(144,-168,.42),(127,160,.44),(111,-160,.42),(94,164,.40),(77,-162,.38),(61,162,.34),(45,-158,.29),(30,158,.24),(13,-108,.22))): heart(f,x,2.5,a,s,(GG,LG,('g2','g3','g1'),LG)[i%4])
    P.fig(f); P.save('sprig.svg')
def vine():
    """grows up beside a list; joins itself above and below"""
    P=Pic(22,72); f=Fig(); D(f,'g3','M10-2V0C7 14 7 22 10 36 13 50 13 58 10 72V74H12V72C15 58 15 50 12 36 9 22 9 14 12 0V-2Z')
    for x,y,a,s,c in((9,26,-64,.25,GG),(12,60,60,.23,LG)): heart(f,x,y,a,s,c)
    P.fig(f); P.save('vine.svg'); q=OUT+'vine.svg'; t=open(q).read().replace('<svg ','<svg preserveAspectRatio="none" ',1); open(q,'w').write(t)
# -------------------------------------------------------------- a moon gate in the old wall: the librarian looks out of it
def mounds(f,c,cc,y,pts):
    """round shrubs beside each other that end properly on both sides"""
    d=''; e=''
    for i,(x0,x1,h) in enumerate(pts):
        w=x1-x0; first,last=i==0,i==len(pts)-1
        d+=f'M{n(x0+w*.14)} {n(y)}C{nums((x0-w*.04,y-h*.18,x0-w*.06,y-h*.42,x0+w*.05,y-h*.62,x0+w*.13,y-h*.98,x0+w*.4,y-h*1.08,x0+w*.58,y-h,x0+w*.86,y-h*.92,x0+w*1.02,y-h*.66,x0+w*.97,y-h*.46,x0+w*1.05,y-h*.26,x0+w*.98,y-h*.1,x0+w*.88,y))}Z'
        for j in range(3): e+=cut(x0+w*.24+j*6,y-h*.62+j*8,x0+w*.24+j*6+12,y-h*.72+j*8,2.2,-1.5)
    f.add(c,d); f.add(cc,e)
def nook():
    W,H=640,300; cx,cy=320,150; P=Pic(W,H*2); f=Fig(); q=random.Random(5)
    mounds(f,'h2','he',256,((18,92,150),(84,170,186),(160,250,206),(392,478,204),(470,560,190),(552,622,150)))
    mounds(f,'h3','h4',256,((8,70,96),(560,634,98)))
    # the wall, and its coping that gives way to the ring
    f.add('m1','M60 262V96H580V262Z').add('m2p','M60 96H580V106'+smooth_join((580,106),[(580-520*i/20,106+q.uniform(-1.5,3)) for i in range(21)])+'Z')
    x=58
    while x<582:
        w=min(q.uniform(36,56),584-x)
        if w>10 : h=q.uniform(-1,1.5); f.add('q1',f'M{n(x+1)} 98L{n(x+3)} {n(86+h)}Q{n(x+w/2)} {n(83+h)} {n(x+w-3)} {n(86+h)}L{n(x+w-1)} 98Z').add('q3p',cut(x+w*.4,94,x+w-4,94,2.4)).add('mc',cut(x+6,88+h,x+w*.6,87+h,1.8))
        x+=w
    for a,b in((88,132),(140,118),(96,196),(500,136),(476,196),(530,184),(150,214)):
        for r_ in range(3):
            for c in range(2):
                if q.random()<.7: f.add('m2',f'M{n(a+c*25+(11 if r_%2 else 0))} {n(b+r_*11)}h{n(q.uniform(17,22))}l1 8h-20Z')
    # the ring of stones; behind the face it is light
    disc(f,'m3',cx,cy,124); P.fig(f); f=Fig()
    for i in range(22):
        a0,a1=2*math.pi*i/22+.018,2*math.pi*(i+1)/22-.018; p=lambda a,R:(cx+R*math.cos(a),cy+R*math.sin(a)); R1=121+(2.5 if i%2 else 0)
        f.add('q1' if i%4 else 'q2',f'M{nums(p(a0,91))}L{nums(p(a0,R1))}A{n(R1)} {n(R1)} 0 0 1 {nums(p(a1,R1))}L{nums(p(a1,91))}A91 91 0 0 0 {nums(p(a0,91))}Z')
        m=(a0+a1)/2; up=math.sin(m)<.1; f.add('mc' if up else 'q3p',cut(*p(a0+.05,R1-4),*p(a1-.05,R1-4),2.2)); f.add('q3p',cut(*p(m-.05,98),*p(m+.03,108),1.8))
    disc(f,'l2',cx,cy,91); disc(f,'l1',cx,cy,87); P.fig(f)
    P.put('pillar',60,262,1.0); P.put('pillar',580,262,1.0); P.put('chameleon',524,34,.35,0,True)
    f=Fig(); f.add('d3','M30 262C60 232 130 226 190 238 240 250 400 250 450 238 520 226 590 234 612 262Z'); P.fig(f)
    # what stands before it
    o=H; f=Fig()
    P.put('protea',178,o+190,.54,-7); P.put('protea_bud',232,o+232,.36,8); P.put('fern',104,o+264,.46)
    pano.F,keep=P,pano.F
    try: pano.arums(478,o+266,.9); pano.arumL(458,o+262,104,.43,-6); pano.arumL(500,o+264,70,.38,14,True); pano.agap(566,o+262,96,.36,6)
    finally: pano.F=keep
    P.put('sunbird',187,o+128,.30)
    f=Fig(); T0=[(24,o+268),(70,o+258),(140,o+254),(230,o+259),(320,o+261),(410,o+259),(500,o+254),(570,o+258),(616,o+268)]; B0=[(616,o+268),(604,o+282),(520,o+286),(420,o+290),(320,o+291),(220,o+290),(120,o+286),(36,o+282),(24,o+268)]
    f.add('pb',smooth(T0)+smooth_join(T0[-1],B0)+'Z'); f.add('pa',smooth(T0)+smooth_join(T0[-1],[(x,y-(6 if 24<x<616 else 0)) for x,y in B0])+'Z')
    f.add('pc1',''.join(cut(x,o+y,x+l,o+y,1.8) for x,y,l in((90,268,26),(150,274,30),(250,267,24),(300,276,34),(380,268,26),(440,277,30),(540,268,26))))
    f.add('pa',''.join(cut(x+j,o+262,x+j*2,o+252,2.2) for x in(112,204,262,392,432,536) for j in(-3,0,3))); P.fig(f)
    P.put('hosta',134,o+288,.56); P.put('stones',224,o+284,.44); P.put('nasturt',442,o+274,.44); P.put('tortoise',340,o+246,.22,0,True); P.put('hearts',56,o+282,.5); P.put('hosta',590,o+284,.5)
    P.save('nook.svg')
# ------------------------------------------------------------------------------- two pictures for empty pages
def lawn(P,o,x0,x1,y,h=20):
    f=Fig(); w=x1-x0; T0=[(x0,o+y+6),(x0+w*.15,o+y-1),(x0+w*.5,o+y-4),(x0+w*.85,o+y-1),(x1,o+y+6)]; k=lambda e:[(x1,o+y+6),(x1-w*.08,o+y+h*.7-e),(x1-w*.3,o+y+h-e),(x0+w*.3,o+y+h-e),(x0+w*.08,o+y+h*.7-e),(x0,o+y+6)]
    f.add('pb',smooth(T0)+smooth_join(T0[-1],k(0))+'Z').add('pa',smooth(T0)+smooth_join(T0[-1],k(5))+'Z')
    f.add('pc1',''.join(cut(x0+w*t,o+y+d,x0+w*t+l,o+y+d,1.7) for t,d,l in((.1,6,20),(.3,9,24),(.45,3,18),(.62,8,26),(.8,5,20)))); P.fig(f)
def empty():
    W,H=320,232; P=Pic(W,H*2+20); f=Fig(); q=random.Random(5)
    # nothing found: but the gate stands open
    mounds(f,'h2','he',206,((20,76,96),(68,128,130),(196,262,128),(252,304,92))); leaf(f,268,200,0,150,40,0,'ovate',('h2','h3',''),0,1,6,rib=0); P.fig(f); f=Fig()
    f.add('m1',"M44 206V112H276V206Z"); f.add('m2p','M44 112H276V120C240 126 200 118 160 124 110 128 80 118 44 122Z')
    x=40
    while x<280:
        w=min(q.uniform(30,44),282-x)
        if w>10: f.add('q1',f'M{n(x+1)} 114L{n(x+3)} 104Q{n(x+w/2)} 101 {n(x+w-3)} 104L{n(x+w-1)} 114Z').add('q3p',cut(x+w*.4,110.6,x+w-4,110.6,2.2))
        x+=w
    f.add('m2p',''.join(cut(x,y,x+18,y,1.8) for x,y in((66,140),(72,164),(238,136),(240,160)))); P.fig(f)
    P.put('pillar',44,206,.84); P.put('pillar',276,206,.84)
    g,_=figs.ALL['gate'](0); P.raw(T(g.body(),160,196,.80)); P.n+=g.cmds(); P.put('lamp',238,148,.46)
    pano.F,keep=P,pano.F
    try: pano.agap(270,206,84,.32,2); pano.agap(242,208,50,.26,-4)
    finally: pano.F=keep
    P.put('fern',72,206,.36)
    lawn(P,0,8,314,204); f=Fig(); D(f,'gr','M124 201L200 201C206 208 214 214 226 219 190 224 130 224 96 219 112 214 120 208 124 201Z'); D(f,'gs',cut(140,206,162,206,1.8),cut(168,211,190,211,1.8),cut(126,215,152,215,1.8)); P.fig(f)
    P.put('tortoise',84,176,.27); P.put('nasturt',32,206,.38); P.put('tuft',222,216,.44)
    # nothing wished for yet: something will grow
    o=H+20; f=Fig(); mounds(f,'h2','he',o+206,((26,92,84),(82,158,116),(150,226,104),(218,292,78))); mounds(f,'h3','h4',o+206,((14,64,50),(256,306,48))); P.fig(f)
    pano.F,keep=P,pano.F
    try: P.put('lavender',62,o+204,.60); 
    finally: pano.F=keep
    lawn(P,o,8,314,202); P.put('seedling',146,o+184,1.12); P.put('can',240,o+204,.74,0,True); P.put('sunbird',212,o+124-13,.36,0,False)
    P.put('daisies',88,o+216,.42); P.put('stones',192,o+218,.40); P.put('hosta',290,o+212,.40); P.save('empty.svg')
# ------------------------------------------------------------------ behind the shelf: the inside of the glasshouse
palette.C['g_']=('#dbe9dc','#1a4a37'); palette.C['gb']=('#ffffff','#5d8f7c'); palette.C['gd']=('#9cc0a0','#123626'); palette.C['ge']=('#bcd8bb','#1c4d38'); palette.C['gf']=('#84ad8c','#2c6a4e')
def pane():
    W,H=412,270; P=Pic(W,H); f=Fig(); q=random.Random(3)
    disc(f,'mo',296,74,24); f.add('ms','M296 50A24 24 0 0 1 296 98A31 31 0 0 0 296 50Z')
    # leaves against the glass, outside
    for x,k,L,c in((34,7,170,'ge'),(204,6,130,'ge'),(372,7,180,'ge'),(110,6,110,'gd'),(290,6,104,'gd')):
        for i in range(k):
            a=-62+124*i/(k-1); leaf(f,x+a*.14,H,a*.7,L*(1-abs(a)/210),26 if L>140 else 20,a*.6,'lance',(c,'','gf' if c=='gd' else ''),0,1,5,rib=1.6)
    for x in(0,103,206,309): f.add('gb',f'M{x} 0H{x+3}V{H}H{x}Z')
    f.add('gb',f'M0 104H{W}v3H0Z'); f.add('gb',''.join(f'M{x+3} 38Q{x+53} -8 {x+103} 38l0-3Q{x+53} -14 {x+3} 35Z' for x in(0,103,206,309)))
    f.add('gb',''.join(cut(x+18,y,x+44,y-34,3) for x,y in((0,86),(206,72),(103,180),(309,168)))); P.fig(f); P.save('pane.svg')
def bough():
    P=Pic(280,236); P.put('lemonbough',250,46,.98); f=Fig(); stem(f,262,60,248,176,3.4,1.8,8,'t1')
    for i,(x,y,a,s) in enumerate(((258,120,-128,44),(256,132,120,46),(252,150,-150,48),(250,160,150,44),(249,166,-100,36))): leaf(f,x,y,a,s,s*.44,(-1)**i*14,'ovate',(('g3','d2','g2'),GG,LG)[i%3],3,1 if i%2 else -1,6,vw=1.6,rib=1.6)
    figs.lemon(f,247,196,1.0,6); P.fig(f); P.save('bough.svg')
for k in sys.argv[1:] or ('moon','bar','creeper','sprig','vine','nook','empty','pane','bough'): globals()[k]()
