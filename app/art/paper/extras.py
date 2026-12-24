import sys
from kit import *; from land import *; from pal import D,N; from figs import *
from pano import OUT, build, Raw, birds, periscope
DOWN=((0,3,.18),(-1,7,.1))
class Hang(Sheet):
    def svg(s,c,ident='',**k): return s.F.svg(c,ident=ident,edge=s.edge,sh=DOWN)
def drops(role,W,ys,seed,lo=60,hi=110,cut=None):
    """clouds that hang from the top edge: round heads downwards, right end meets left end"""
    r=random.Random(seed); xs=[0]
    while xs[-1]<W-lo*1.4: xs.append(xs[-1]+r.uniform(lo,hi))
    k=W/xs[-1]; xs=[x*k for x in xs]; y=[ys+r.uniform(-6,6) for _ in xs]; y[-1]=y[0]
    d=f'M-60 -20V{n(y[-2])}'; pts=[(xs[-2]-W,y[-2])]+list(zip(xs,y))+[(W+xs[1],y[1])]; d=f'M{n(pts[0][0])} -20V{n(pts[0][1])}'; c=''
    for (a,b),(e,f) in zip(pts,pts[1:]):
        R=(e-a)*.66; d+=f'A{n(R)} {n(R)} 0 0 0 {n(e)} {n(f)}'
        if cut: m=(a+e)/2; c+=f'M{n(a+(e-a)*.2)} {n(b+(e-a)*.1)}A{n(R*.8)} {n(R*.8)} 0 0 0 {n(m+(e-a)*.08)} {n(max(b,f)+(e-a)*.17)}'
    F=Fig(); F.f(role,d+'V-20Z')
    if cut: F.l(cut,1.6,c,o=.55)
    return Hang(F,2.2)
def thread(x,y): return Raw(f'<path stroke="BEAM" stroke-width="1.1" opacity=".75" d="M{n(x)} 0V{n(y)}"/>')
def ceiling():
    W=1200; return [drops('c3',W,105,3,60,100,'c3c'),drops('c2',W,89,9,64,108,'c2c'),drops('wall',W,72,5,72,122)],W,150
def hang():
    L=[]
    for x,y,f,s,r in ((38,58,star(11),1,8),(104,26,star(7),1,-10),(168,70,crane('red'),.62,0),(250,34,star(8),1,12),(318,64,moon(24),1,0),(392,30,star(6),1,0),(448,76,star(11),1,-8),(520,40,crane('gold'),.5,0),(596,80,star(8),1,10),(650,28,star(9),1,-6),(716,62,crane('teal'),.58,0),(770,22,star(6),1,5)):
        L+=[thread(x-(26*s if s<.7 else 0)+(26*s if s<.7 else 0),y-(10 if s==1 else 16)),At(f,x+(10*s if s<.7 else 0),y,s if x!=520 else -s,s,r)]
    return L,800,130
def brow():
    """one great cloud with the name on it, top left; to the right of it the sky is open"""
    W=1600; L=[]
    def row(role,xs,ys,cut=None):
        d=f'M-40 -20V{ys[0]}'; q=[(-40,ys[0])]+list(zip(xs,ys)); c=''
        for (a,b),(e,f) in zip(q,q[1:]):
            D=math.dist((a,b),(e,f)); R=D*.6; d+=f'A{n(R)} {n(R)} 0 0 0 {n(e)} {n(f)}'
        F=Fig(); F.f(role,d+'V-20Z'); L.append(Hang(F,2.2))
    far=[410,520,610,720,810,910,1020,1110,1220,1320,1420,1530,1660]
    row('c3',[44,122,196,262,318,356]+far,[82,87,85,78,56,28]+[2,8,3,9,3,8,4,8,3,8,4,8,4])
    row('c2',[78,160,238,296,336]+far[1:],[74,78,70,48,16]+[-4,-9,-3,-8,-3,-9,-4,-8,-3,-8,-4,-8])
    row('wall',[52,134,212,268,306],[64,70,64,44,-8])
    return L,W,130
def fringe():
    """the hem of a strip of sky that stays at the top while the page goes by"""
    return [drops('c2',1200,12,7,46,70),drops('wall',1200,2,11,50,78)],1200,46
def surface():
    """the sea from the side: what floats, and the water under it"""
    W=1200; L=[At(ship(),104,66,.36),At(cloud(1,'cloudf'),226,36,.38),At(birds([(166,24,.8),(182,17,.6)]),0,0),At(ship(),700,66,-.3,.3),At(island(),980,66,.4)]
    for role,p,y,h,ph in (('u3',60,66,5,0),('u2',50,72,5,18),('u1',75,80,5,40)):
        d=f'M{-p*2+ph} 120V{y}'; x=-p*2+ph
        while x<W+p: d+=f'C{n(x+p*.28)} {y} {n(x+p*.38)} {y-h} {n(x+p*.62)} {y-h}C{n(x+p*.82)} {y-h} {n(x+p*.78)} {y} {n(x+p)} {y}'; x+=p
        F=Fig(); F.f(role,d+'V120Z'); L.append(Sheet(F,1.8))
    return L,W,96
def moonlet():
    return [thread(92,18),At(moon(19),92,36),thread(52,8),At(star(8),52,16,1,None,10),thread(22,28),At(star(6),22,34,1,None,-12)],124,64
def ring():
    """a theatre of clouds: four sheets, each with a round opening, one behind the other; the light is in the middle"""
    W,H=900,420; cx,cy=450,170; L=[]
    def hole(role,R,seed,k,ry=1.0):
        r=random.Random(seed); st=[r.uniform(.6,1.5) for i in range(k)]; sm=sum(st); a=[sum(st[:i])*2*math.pi/sm for i in range(k)]; q=[(cx+R*r.uniform(.965,1.035)*math.cos(t),cy+R*ry*r.uniform(.965,1.035)*math.sin(t)) for t in a]
        d=f'M-20 -20V{H+20}H{W+20}V-20ZM{n(q[0][0])} {n(q[0][1])}'
        for i in range(k): A,B=q[i],q[(i+1)%k]; ln=math.dist(A,B); d+=f'A{n(ln*.7)} {n(ln*.7)} 0 0 0 {n(B[0])} {n(B[1])}'
        F=Fig(); F.f(role,d+'Z'); return Hang(F,2.2)
    L+=[Raw('<rect width="900" height="420" fill="GLOW"/>'),hole('r4',122,2,17),hole('r3',148,5,18),hole('r2',178,8,18),hole('wall',212,4,18)]
    for x,y,s,r in ((318,120,9,8),(290,206,6,-8),(588,96,7,-10),(614,186,10,10),(352,52,6,0),(556,40,8,6)): L+=[thread(x,y-s),At(star(s),x,y,1,None,r)]
    return L,W,H
def openbook():
    F=Fig(); F.f('red',P([(2,196,'c'),(34,142,'c'),(150,140,'c'),(266,142,'c'),(298,196,'c'),(226,200),(150,206,'c'),(74,200)])); F.f('red2',P([(2,196,'c'),(74,193),(150,199,'c'),(226,193),(298,196,'c'),(226,200),(150,206,'c'),(74,200)]),sil=False)
    G=Fig()
    for i in (2,1,0): G.f('leaf2' if i%2 else 'leaf',P([(8+i,189+i*2.4,'c'),(38+i,138,'c'),(100,128),(150,142,'c'),(200,128),(262-i,138,'c'),(292-i,189+i*2.4,'c'),(222,176+i*2.4),(150,192+i*2.4,'c'),(78,176+i*2.4)]))
    G.f('leaf2',P([(150,142,'c'),(170,134),(178,150),(170,176),(150,192,'c')]),sil=False)
    G.l('cut',1.2,'M30 172Q80 158 126 172M36 162Q82 149 128 163M174 172Q222 158 268 172M170 163Q220 149 262 162',o=.5)
    return Stack(F,G)
def bookwaves(y,x0,x1,role,seed,c=None):
    F=Fig(); r=random.Random(seed); x=x0; d=f'M{x0} {y+16}V{y}'; cc=''
    k=round((x1-x0)/38); q=(x1-x0)/k
    for i in range(k): h=6; d+=f'C{n(x+q*.28)} {y} {n(x+q*.38)} {y-h} {n(x+q*.62)} {y-h}C{n(x+q*.82)} {y-h} {n(x+q*.78)} {y} {n(x+q)} {y}'; cc+=f'M{n(x+q*.3)} {y+5}Q{n(x+q*.5)} {y-2} {n(x+q*.7)} {y+2}'; x+=q
    F.f(role,d+f'V{y+16}Q{(x0+x1)/2} {y+24} {x0} {y+16}Z'); 
    if c: F.l(c,1.4,cc,o=.8)
    return Sheet(F,2)
def none():
    tail=Fig(); tail.f('whale',P([(-9,40,'c'),(-8,12),(-5,-8,'c'),(-18,-18),(-36,-22),(-50,-34,'c'),(-26,-38),(-8,-32),(0,-20,'c'),(8,-32),(26,-38),(50,-34,'c'),(36,-22),(18,-18),(5,-8,'c'),(8,12),(9,40,'c')]))
    tail.f('whale2',P([(1,40,'c'),(2,10),(0,-20,'c'),(8,-28),(26,-32),(50,-34,'c'),(36,-22),(18,-18),(5,-8,'c'),(8,12),(9,40,'c')]),sil=False); tail.l('whale3',1.5,'M-40-32Q-24-30-10-20M40-32Q26-29 12-20M-3 6v20',o=.8)
    return [openbook(),At(cloud(0,'cloudf'),92,70,.8),At(cloud(1,'cloudf'),232,48,.75),bookwaves(118,52,250,'s3',1,'s3c'),At(tail,142,92,1.18),bookwaves(131,38,264,'s4',2,'s4c'),At(periscope(),226,122,1.05),bookwaves(145,26,276,'s5',3,'s5c')],300,212
def wish():
    F=Fig(); F.f('hill',P([(92,164,'c'),(100,136),(118,122,'c'),(212,122,'c'),(230,140),(238,164,'c'),(166,172)])); F.f('hill2',P([(176,168,'c'),(180,144),(172,122,'c'),(212,122,'c'),(230,140),(238,164,'c')]),sil=False); F.l('hill3',1.5,'M112 136l-6 12M130 132l-5 12M150 134l-4 12M192 134l5 12M210 138l6 12',o=.8)
    G=Fig(); G.f('g1',P([(26,160,'c'),(60,144),(104,146),(150,156),(200,146),(244,144),(276,160,'c'),(214,166),(150,174),(84,166)]))
    return [openbook(),At(cloud(2,'cloudf'),196,66,.85),Sheet(F,2),At(castle(),166,121,.62),Sheet(G,2),At(tree(1,'gold',80,44),70,160,.62),At(tree(0,'green'),48,160,.6),At(tree(0,'green'),252,160,.66),At(tree(1,'red',80,44),232,163,.44),At(balloon(),74,104,.62)],300,212
def deep():
    """under the waves: a ship of iron, an arm that feels its way, a chest that nobody has found"""
    W,H=1200,330; L=[]; a=L.append
    def hump(role,pts,cut=None): a(sheet(role,pts,H,extra=cut))
    per=lambda pts:[(x-W,y) for x,y in pts[-3:]]+pts+[(x+W,y) for x,y in pts[:3]]
    hump('d1',per([(60,214),(170,196),(280,216),(400,240),(520,222),(640,206),(780,232),(900,214),(1010,196),(1130,224)]),lambda F:F.l('d1c',1.5,''.join(f'M{x} {y}q8-5 16 0' for x,y in ((140,212),(180,216),(620,222),(664,226),(980,212),(1020,218))),o=.7))
    for x,s in ((70,1.2),(100,.9),(560,1.0),(590,1.35),(1100,1.1)): a(At(weed('teal',90,1 if x%20 else -1),x,264,s*1.15))
    a(At(submarine(),330,150,.98))
    a(Raw('<defs><linearGradient id="bs" x1="0" x2="1" y1="0" y2="0"><stop stop-color="BEAM" stop-opacity=".5"/><stop offset="1" stop-color="BEAM" stop-opacity="0"/></linearGradient></defs><path fill="url(#bs)" d="M470 147L640 108V196Z"/>'))
    a(At(tentacle([(0,30),(14,-30),(-14,-70),(6,-112),(36,-118),(44,-96),(28,-90)],13),726,262)); a(At(tentacle([(0,30),(-10,-10),(14,-44),(4,-74),(-16,-74),(-14,-58)],9),768,262,1.0))
    hump('d2',per([(40,258),(160,246),(300,262),(440,268),(560,254),(700,246),(820,258),(960,246),(1080,240),(1160,250)]),lambda F:F.l('d2c',1.5,''.join(f'M{x} {y}q9-5 18 0' for x,y in ((130,264),(170,270),(420,284),(680,264),(720,268),(1000,262),(1050,258))),o=.7))
    for f,x,y,s in ((fish('gold'),590,120,.8),(fish('red'),630,146,.66),(fish('gold'),566,152,.6),(fish('pink'),980,120,.9),(fish('pink'),1020,146,.7),(fish('gold'),120,110,.7)): a(At(f,x,y,-s if x in(590,630,566) else s,s))
    a(At(coral('pink'),214,290,1.0)); a(At(coral('red'),1060,288,1.15)); a(At(weed('green',80,1),1100,294,1.2)); a(At(weed('green',60,-1),1128,292,1.15)); a(At(weed('green',76,-1),24,296,1.2))
    ch=Fig(); 
    ch.f('wood',rect(-16,-16,32,16)); ch.f('wood2',rect(-16,-16,32,5),sil=False); ch.f('wood',P([(-17,-16,'c'),(-19,-28),(-8,-35),(10,-33),(15,-24),(16,-16,'c')])); ch.f('wood3',P([(-14,-16,'c'),(-15,-25),(-6,-31),(8,-29),(12,-22),(12,-16,'c')]),sil=False); ch.f('lamp',circ(-8,-18,3.4)+circ(-2,-20,3.6)+circ(4,-18.5,3.6)+circ(-5,-22,2.8)+circ(2,-23,2.6),sil=False); ch.f('gold',rect(-4,-16,6,8)+rect(-16,-7,32,2.4),sil=False)
    a(At(ch,880,266,1.25,None,-7))
    hump('d3',per([(80,288),(220,278),(360,290),(500,284),(640,276),(800,290),(940,280),(1080,288)]))
    a(At(coral('pink'),500,306,.8)); a(At(weed('teal',60,1),470,310,1.1)); a(At(coral('red'),160,312,.75))
    hump('page',per([(100,312),(300,317),(500,311),(700,316),(900,311),(1100,316)]))
    a(Raw('<g fill="none" stroke="BEAM" stroke-width="1.6" opacity=".7">'+''.join(f'<circle cx="{x}" cy="{y}" r="{r}"/>' for x,y,r in ((206,126,3.4),(198,114,2.2),(980,92,3),(988,78,4.4),(1088,176,3.4),(1096,158,2.4),(720,120,3)))+'</g>'))
    return L,W,H
def floor():
    """only the ground of the sea, for where the words come down to it"""
    W,H=1200,96; L=[]; a=L.append
    per=lambda pts:[(x-W,y) for x,y in pts[-3:]]+pts+[(x+W,y) for x,y in pts[:3]]
    a(sheet('d1',per([(60,34),(170,24),(280,32),(400,42),(520,34),(640,26),(780,38),(900,28),(1010,24),(1130,34)]),H))
    for x,y,s,c,k in ((300,70,.55,'teal',1),(322,72,.42,'green',-1),(560,68,.5,'green',1),(1010,66,.55,'teal',-1)): a(At(weed(c,76,k),x,y,s))
    a(At(tentacle([(0,30),(14,-30),(-14,-70),(6,-112),(36,-118),(44,-96),(28,-90)],13),640,74,.4))
    a(sheet('d2',per([(40,58),(160,50),(300,60),(440,62),(560,54),(700,50),(820,58),(960,50),(1080,48),(1160,54)]),H))
    for c,x,y,s in (('pink',120,82,.6),('red',146,84,.44),('red',420,86,.6),('pink',860,82,.55)): a(At(coral(c),x,y,s))
    a(sheet('page',per([(100,84),(300,88),(500,83),(700,87),(900,83),(1100,87)]),H)); return L,W,H
def bar():
    """two rows of waves along the upper edge of the bar"""
    W=240; L=[]
    for role,p,y,h,ph in (('b1',48,8,5,0),('b2',60,15,6,22)):
        d=f'M{-p*2+ph} 60V{y}'; x=-p*2+ph
        while x<W+p: d+=f'C{n(x+p*.28)} {y} {n(x+p*.38)} {y-h} {n(x+p*.62)} {y-h}C{n(x+p*.82)} {y-h} {n(x+p*.78)} {y} {n(x+p)} {y}'; x+=p
        F=Fig(); F.f(role,d+'V60Z'); L.append(Sheet(F,1.8))
    return L,W,24
def shore():
    """the page itself, cut in waves: the foot of a picture"""
    W=240; L=[]
    for role,p,y,h,ph in (('b1',48,9,5,10),('page',60,16,6,30)):
        d=f'M{-p*2+ph} 60V{y}'; x=-p*2+ph
        while x<W+p: d+=f'C{n(x+p*.28)} {y} {n(x+p*.38)} {y-h} {n(x+p*.62)} {y-h}C{n(x+p*.82)} {y-h} {n(x+p*.78)} {y} {n(x+p)} {y}'; x+=p
        F=Fig(); F.f(role,d+'V60Z'); L.append(Sheet(F,1.8))
    return L,W,26
def seal():
    """a rosette: where you are"""
    F=Fig(); k=14; q=[(17*math.cos(i*2*math.pi/k),17*math.sin(i*2*math.pi/k)) for i in range(k)]
    d=f'M{n(q[0][0])} {n(q[0][1])}'+''.join(f'A4 4 0 0 1 {n(q[(i+1)%k][0])} {n(q[(i+1)%k][1])}' for i in range(k))+'Z'; F.f('seal',d); return [At(F,28,28)],56,56   # with room for the shadow
P2=dict(DAY=D,NIGHT=N)
D.update(wall='#94cddd',c3='#dff1ee',c3c='#b3d9e0',c2='#bbe1e9',c2c='#8fc6d5',r2='#bbe1e9',r3='#dff1ee',r4='#fdf1d4',leaf='#fffdf6',leaf2='#e9e0cd',d1='#8cc9d2',d1c='#5da8b5',d2='#5aafbb',d2c='#3b8d9c',d3='#3c93a5',b1='#4aa7b6',b2='#1f6580',seal='#ffd45c')
N.update(wall='#15323d',c3='#7d4563',c3c='#a55a6d',c2='#48395a',c2c='#74496a',r2='#48395a',r3='#8a4865',r4='#d9705f',leaf='#f3c7a2',leaf2='#c98d7c',d1='#2f5566',d1c='#4f7b88',d2='#21424f',d2c='#3f6573',d3='#193541',b1='#3a5f74',b2='#1d4755',seal='#ffc58c')
D['gold3']='#b06f16'; N['gold3']='#a85f4c'
D.update(u3='#d3ecea',u2='#a9dadd',u1='#7cc3cf'); N.update(u3='#8e4b69',u2='#48395a',u1='#1b4350')
GLOW=dict(D='#ffe39a',N='#ffd79a')
if __name__=='__main__':
    want=sys.argv[1:] or ['ceiling','hang','moonlet','ring','none','wish','deep','bar','seal','brow','fringe','surface','shore','floor']
    for w in want:
        for nm,c,g in (('day',D,GLOW['D']),('night',N,GLOW['N'])):
            L,W,H=globals()[w](); f=f'{OUT}{w}-{nm}.svg'; build(f,c,L,W,H); s=open(f).read().replace('GLOW',g); open(f,'w').write(s)
