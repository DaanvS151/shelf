"""everything beside the strip: clouds that hang, the theatre round the face, the books that open, the deep, the bar"""
import sys
from land2 import *
from pal2 import D,N
import pano2
from pano import OUT, build, Raw, birds
import extras as X
DAY=dict(wall='#8fcfdd',ca='#b4dfe7',cac='#83c4d2',cb='#d3eeef',r1='#aedde6',r1c='#83c4d2',r2='#cdebee',r3='#e9f5f1',lit='#fff4cf',
 leaf='#fffdf6',leaf2='#e9e0cd',d1='#8cc9d2',d1c='#5da8b5',d2='#5aafbb',d2c='#3b8d9c',d3='#3c93a5',b1='#4aa7b6',b2='#1f6580',b2c='#3c87a0',seal='#ffd45c',u3='#d3ecea',u2='#a9dadd',u1='#7cc3cf',gold3='#b06f16')
NIGHT=dict(wall='#123644',ca='#22586b',cac='#3b7a8d',cb='#2f6f84',r1='#2f6f84',r1c='#5b9aa9',r2='#5f9fad',r3='#a9cbc4',lit='#ffe6b4',
 leaf='#fff0d2',leaf2='#d3bd97',d1='#2c6476',d1c='#4c8797',d2='#1f4f61',d2c='#3c7284',d3='#163c4c',b1='#3b7d8f',b2='#1a4d60',b2c='#2f6c80',seal='#ffe6b4',u3='#7fb0b3',u2='#4c8b9a',u1='#1d5164',gold3='#96602a')
D.update(DAY); N.update(NIGHT)
D['ca2']='#8fcfdd'; N['ca2']='#3b7a8d'
MODE='day'
def ring_(r,xs,ys): return xs,ys
def row(role,W,y,lo,hi,seed,amp,cut=None,edge=2.2,**k):
    r=random.Random(seed); xs=steps(r,lo,hi,W); ys=[y+r.uniform(-amp,amp) for _ in xs]; ys[-1]=ys[0]
    q=[(xs[-3]-W,ys[-3]),(xs[-2]-W,ys[-2])]+list(zip(xs,ys))+[(W+xs[1],ys[1]),(W+xs[2],ys[2])]; return curtain(role,q,cut,edge,**k)
def thread(x,y,y0=0): return Raw(f'<path stroke="BEAM" stroke-width="1.2" opacity=".8" d="M{n(x)} {n(y0)}V{n(y)}"/>')
def kite(c='red'):
    F=Fig(); F.f(c,poly((0,-15),(10,-3),(0,15),(-10,-3))); F.f(c+'2',poly((0,-15),(10,-3),(0,-3))+poly((-10,-3),(0,-3),(0,15)),sil=False); F.l('wood2',1.3,'M0 15Q7 21 1 27T4 38'); F.f('gold',poly((-1,22),(4,19),(5,25)) +poly((1,31),(6,30),(5,36))); return F
def sun(r):
    F=Fig(); k=12; F.f('gold',''.join(P([(math.cos(a-.17)*r*1.16,math.sin(a-.17)*r*1.16,'c'),(math.cos(a)*r*1.62,math.sin(a)*r*1.62,'c'),(math.cos(a+.17)*r*1.16,math.sin(a+.17)*r*1.16,'c')]) for a in [i*2*math.pi/k for i in range(k)])); F.f('lamp',circ(0,0,r)); F.f('gold',f'M{n(r*.3)} {n(-r*.95)}A{r} {r} 0 0 1 {n(r*.3)} {n(r*.95)}A{n(r*1.15)} {n(r*1.15)} 0 0 0 {n(r*.3)} {n(-r*.95)}Z',sil=False); return F
def ceiling():
    W=1200; return [row('ca',W,84,58,150,9,6,'cac',mx=15),row('wall',W,66,66,168,6,6,mx=17)],W,150
def fringe(): return [row('ca',1200,14,46,96,7,3,mx=11),row('wall',1200,4,50,104,12,3,mx=12)],1200,46
def brow():
    """one great cloud with the name on it, top left; to the right of it the sky is open"""
    W=1600; far=[(420,0),(530,6),(610,1),(730,8),(830,2),(960,8),(1060,2),(1190,8),(1280,2),(1400,8),(1520,2),(1660,6)]
    a=[(-70,70),(22,74),(112,78),(214,70),(300,54),(350,14)]+far; b=[(-60,58),(44,62),(152,64),(240,56),(306,26),(326,-14)]
    return [curtain('ca',a,'cac',mx=15),curtain('wall',b,mx=17)],W,130
def hang():
    L=[]; night=MODE=='night'
    A=lambda x,y,f,s,r,up: L.extend((thread(x,y-up),At(f,x,y,s,abs(s),r)))
    A(40,54,star(11) if night else cloud(1,'cloudf'),1 if night else .42,8 if night else 0,10)
    A(104,26,star(7) if night else kite('gold'),1 if night else .5,-10 if night else 14,6); A(172,64,crane('red'),.64,0,20); A(262,30,star(8) if night else cloud(1,'cloudf'),1 if night else .3,12 if night else 0,8)
    A(326,60,moon(24) if night else sun(15),1,0,22); A(396,30,star(6) if night else kite('red'),1 if night else .6,0 if night else -14,6)
    A(452,72,star(11) if night else cloud(0,'cloudf'),1 if night else .4,-8 if night else 0,10); A(520,38,crane('gold'),-.5,0,16)
    A(600,66,star(8) if night else kite('blue'),1 if night else .7,10,8); A(652,26,star(9) if night else cloud(1,'cloudf'),1 if night else .3,-6 if night else 0,8); A(716,58,crane('teal'),.58,0,18); A(772,20,star(6) if night else cloud(1,'cloudf'),1 if night else .22,5 if night else 0,6)
    return L,800,130
def moonlet():
    if MODE=='night': return [thread(92,18),At(moon(19),92,36),thread(52,8),At(star(8),52,16,1,None,10),thread(22,28),At(star(6),22,34,1,None,-12)],124,64
    return [thread(96,14),At(sun(12.5),96,31),thread(44,20),At(cloud(1,'cloudf'),44,40,.5)],124,64
RC=(450,170)
def ring():
    """the theatre: sheets with a round opening, one behind the other, and the lamp in the middle"""
    W,H=900,420; cx,cy=RC; L=[]
    class Lit(Raw):
        def svg(s,c,ident='',**k): return f'<rect width="{W}" height="{H}" fill="{c["lit"]}"/>'
    def hole(role,R,seed,k,cut=None,ry=1.0,sx=1.0):
        r=random.Random(seed); st=[r.uniform(.7,1.4) for i in range(k)]; sm=sum(st); a=[-sum(st[:i])*2*math.pi/sm for i in range(k)]      # the other way round: heads point inwards
        q=[(cx+R*sx*r.uniform(.965,1.035)*math.cos(t),cy+R*ry*r.uniform(.965,1.035)*math.sin(t)) for t in a]
        d,c=scallop(q,True,k=.66,fil=.18,mx=14,cut=cut); F=Fig(); F.f(role,f'M-20 -20H{W+20}V{H+20}H-20Z{d}Z')
        if cut: F.l(cut,1.6,c,o=.5)
        return Hang(F,2.2)
    L+=[Lit(''),Raw(f'<defs><linearGradient id="bl" gradientUnits="userSpaceOnUse" x1="292" x2="640"><stop stop-color="#fffbe8" stop-opacity=".95"/><stop offset="1" stop-color="#fffbe8" stop-opacity="0"/></linearGradient></defs>'),hole('r3',116,2,15,sx=1.12),hole('r2',142,5,15,'r1c',sx=1.12),hole('r1',172,8,16,'r1c',sx=1.1),hole('wall',206,4,15,sx=1.04)]
    if MODE=='night': F=[(330,58,star(9),8),(572,70,star(8),-10),(604,34,star(6),6),(296,22,star(6),-8)]
    else: F=[(330,64,cloud(1,'cloudf'),0),(572,60,cloud(0,'cloudf'),0)]
    for x,y,f,r in F: L+=[thread(x,y-8),At(f,x,y,.46 if MODE=='day' else 1,None,r)]
    return L,W,H
def cove():
    """before the theatre: a lighthouse on its rock on the left, an island on the right, and the sea all along"""
    W,H=1000,230; L=[]; a=L.append; c=500
    def sea(role,y,p,h,ph,curl,seed):
        q=round(W/p); d=waves(role,0,W,y,H,W/q,h,0,curl,seed); a(d)
    def rows(role,p,y,h,ph,curl=None):
        k=round(W/p); p=W/k; x=-p*2+ph; d=f'M{n(x)} {H+20}V{y}'; cc=''; i=0
        while x<W+p:
            d+=f'C{n(x+p*.28)} {n(y+h*.1)} {n(x+p*.38)} {n(y-h)} {n(x+p*.62)} {n(y-h)}C{n(x+p*.82)} {n(y-h)} {n(x+p*.78)} {n(y+h*.05)} {n(x+p)} {n(y)}'
            if curl: cc+=f'M{n(x+p*.3)} {n(y+h)}C{n(x+p*.42)} {n(y-h*.1)} {n(x+p*.62)} {n(y-h*.25)} {n(x+p*.68)} {n(y+h*.35)}'
            x+=p
        F=Fig(); F.f(role,d+f'V{H+20}Z'); 
        if curl: F.l(curl,1.6,cc,o=.8)
        a(Sheet(F,2))
    rows('s3',56,166,7,0,'s3c')
    a(At(island(),c+180,162,.7)); a(At(boat('gold'),150,172,.7,None,5)); a(At(whale(),868,176,.62))
    rows('s4',60,184,7.5,24,'s4c')
    a(At(lighthouse(),c-184,152,.72))
    F=Fig(); F.f('rock',P([(238,250,'c'),(250,212),(268,184),(284,158),(306,148),(340,152),(372,150),(386,166),(408,188),(424,250,'c')])); F.f('rock2',P([(344,250,'c'),(338,212),(354,182),(346,152,'c'),(372,150),(386,166),(408,188),(424,250,'c')]),sil=False)
    cuts(F,'rock3',[(x,y,-5,11) for x,y in ((276,186),(284,182),(262,206),(270,204),(296,164),(304,162),(312,162),(318,180),(326,178),(302,196),(310,196))]+[(x,y,5,11) for x,y in ((362,162),(370,162),(368,184),(376,188),(384,192),(392,188),(352,192),(360,196))],2,.8); a(Sheet(F,2.2))
    a(At(boat(),c+96,196,.6,None,-6))
    rows('s5',64,206,8,0,'s5c'); rows('page',62,222,5,20); return L,W,H
def openbook(): return X.openbook()
def bookwaves(y,x0,x1,role,seed,c=None):
    """a row of waves that stands up out of the book; its ends are cut round"""
    F=Fig(); x=x0; k=round((x1-x0)/36); q=(x1-x0)/k; d=f'M{x0+9} {y+19}C{x0-2} {y+18} {x0-6} {y+2} {x0+6} {y-3}'; cc=''; x=x0+6; q=(x1-x0-12)/k; Y=y-3
    for i in range(k): h=6; d+=f'C{n(x+q*.28)} {Y+1} {n(x+q*.38)} {Y-h} {n(x+q*.62)} {Y-h}C{n(x+q*.82)} {Y-h} {n(x+q*.78)} {Y} {n(x+q)} {Y}'; cc+=f'M{n(x+q*.3)} {Y+6}Q{n(x+q*.5)} {Y-1} {n(x+q*.7)} {Y+3}'; x+=q
    F.f(role,d+f'C{x1+6} {y+2} {x1+2} {y+18} {x1-9} {y+19}Q{(x0+x1)/2} {y+26} {x0+9} {y+19}Z')
    if c: F.l(c,1.4,cc,o=.8)
    return Sheet(F,2)
def none():
    tail=Fig(); tail.f('whale',P([(-9,40,'c'),(-8,12),(-5,-8,'c'),(-18,-18),(-36,-22),(-50,-34,'c'),(-26,-38),(-8,-32),(0,-20,'c'),(8,-32),(26,-38),(50,-34,'c'),(36,-22),(18,-18),(5,-8,'c'),(8,12),(9,40,'c')]))
    tail.f('whale2',P([(1,40,'c'),(2,10),(0,-20,'c'),(8,-28),(26,-32),(50,-34,'c'),(36,-22),(18,-18),(5,-8,'c'),(8,12),(9,40,'c')]),sil=False)
    cuts(tail,'whale3',[(-42,-33,9,7),(-34,-34,9,8),(-26,-34,9,9),(-18,-31,8,9),(42,-33,-9,7),(34,-34,-9,8),(26,-34,-8,9),(4,-4,0,10),(4,8,0,10),(4,20,0,10)],1.9,.8)
    return [openbook(),At(cloud(2,'ca'),166,132,2.0),At(cloud(0,'cloudf'),70,62,.7),At(cloud(1,'cloudf'),238,40,.75),At(birds([(196,30,1),(214,22,.8)],'whale3'),0,0),bookwaves(118,50,252,'s3',1,'s3c'),At(tail,132,92,1.22),bookwaves(131,36,266,'s4',2,'s4c'),At(bottle(),220,134,.84,None,22),bookwaves(145,24,278,'s5',3,'s5c')],300,212
def wish():
    F=Fig(); F.f('hill',P([(92,164,'c'),(100,136),(118,122,'c'),(212,122,'c'),(230,140),(238,164,'c'),(166,172)])); F.f('hill2',P([(176,168,'c'),(180,144),(172,122,'c'),(212,122,'c'),(230,140),(238,164,'c')]),sil=False)
    cuts(F,'hill3',[(x,y,-4,9) for x,y in ((112,134),(118,132),(130,130),(136,130),(150,132))]+[(x,y,4,9) for x,y in ((192,130),(198,132),(212,136),(218,140))],1.8,.8)
    G=Fig(); g=[(26,160,'c'),(60,144),(104,146),(150,156),(200,146),(244,144),(276,160,'c'),(214,166),(150,174),(84,166)]; G.f('g1',P(g)); cuts(G,'g2',[(x,y,-3,7) for x,y in ((96,152),(102,153),(108,154),(196,154),(202,153),(208,152),(140,160),(146,161))],1.7,.9)
    return [openbook(),At(cloud(2,'cloudf'),200,62,.8),Sheet(F,2),At(castle(),166,121,.62),Sheet(G,2),At(tree(1,'gold',80,44),70,160,.62),At(tree(0,'green'),48,160,.6),At(tree(0,'green'),252,160,.66),At(tree(1,'red',80,44),232,163,.44),At(balloon(),74,104,.62)],300,212
def surface():
    """the sea from the side: a paper boat, and the water under it"""
    W=1200; L=[At(cloud(1,'cloudf'),206,40,.44),At(birds([(166,26,.8),(182,19,.6)]),0,0),At(boat(),92,66,.86,None,-4),At(boat('gold'),700,66,.6),At(cloud(2,'cloudf'),560,34,.4),At(birds([(860,24,.8)]),0,0)]
    for role,p,y,h,ph in (('u3',60,66,5,0),('u2',50,72,5,18),('u1',75,80,5,40)):
        d=f'M{-p*2+ph} 120V{y}'; x=-p*2+ph
        while x<W+p: d+=f'C{n(x+p*.28)} {y} {n(x+p*.38)} {y-h} {n(x+p*.62)} {y-h}C{n(x+p*.82)} {y-h} {n(x+p*.78)} {y} {n(x+p)} {y}'; x+=p
        F=Fig(); F.f(role,d+'V120Z'); L.append(Sheet(F,1.8))
    return L,W,96
def crest(W,l,end):
    L=[]
    for role,p,y,h,ph,c in l:
        d=f'M{-p*2+ph} 60V{y}'; x=-p*2+ph; cc=''
        while x<W+p: d+=f'C{n(x+p*.28)} {y} {n(x+p*.38)} {y-h} {n(x+p*.62)} {y-h}C{n(x+p*.82)} {y-h} {n(x+p*.78)} {y} {n(x+p)} {y}'; cc+=f'M{n(x+p*.34)} {y+3}Q{n(x+p*.5)} {y-3} {n(x+p*.68)} {y+2}'; x+=p
        F=Fig(); F.f(role,d+'V60Z')
        if c: F.l(c,1.5,cc,o=.9)
        L.append(Sheet(F,1.8))
    return L,W,end
def bar(): return crest(240,(('b1',48,16,5,0,None),('b2',60,24,6.5,22,'b2c')),34) # room above for the shadow
def shore(): return crest(240,(('b1',48,17,5,10,None),('page',60,24,6,30,None)),34)
def deep():
    L,W,H=X.deep(); return L,W,H
def floor():
    """only the ground of the sea with a small ship far off, for where the words come down to it"""
    L,W,H=X.floor(); L=[Raw(f'<g transform="translate(0 34)">')]+L+[Raw('</g>')]
    L.insert(1,At(submarine(),86,16,.42)); return L,W,H+34
def seal(): return X.seal()
X.submarine=submarine
if __name__=='__main__':
    want=sys.argv[1:] or ['ceiling','hang','moonlet','ring','cove','none','wish','deep','bar','seal','brow','fringe','surface','shore']
    for w in want:
        for nm,c in (('day',D),('night',N)):
            MODE=nm; L,W,H=globals()[w](); build(f'{OUT}{w}-{nm}.svg',c,L,W,H)
