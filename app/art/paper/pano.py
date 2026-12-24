OUT='../../src/styles/looks/paper/'
import sys, gzip
from kit import *; from land import *; from pal import D,N; from figs import *
W,H=4000,300
def viaduct(x0,x1,y,foot,c):
    """round arches; the snow lies on it"""
    F=Fig(); k=round((x1-x0)/52); p=(x1-x0)/k; d=f'M{n(x0)} {n(y)}H{n(x1)}V{foot}'
    for i in range(k-1,-1,-1):
        a=x0+i*p; d+=f'H{n(a+p-6)}V{n(y+14+p/2-6)}A{n(p/2-6)} {n(p/2-6)} 0 0 0 {n(a+6)} {n(y+14+p/2-6)}V{foot}'
    F.f('brick',d+f'H{n(x0)}Z')
    d=''.join(rect(x0+i*p-6,y+14,3.6,foot-y-14) for i in range(k+1)); F.f('brick2',d,sil=False)
    F.l('brick2',1.4,''.join(f'M{n(x0+i*p+p/2+math.cos(t)*(p/2-3))} {n(y+8+p/2+math.sin(t)*(p/2-3))}L{n(x0+i*p+p/2+math.cos(t)*(p/2+1.5))} {n(y+8+p/2+math.sin(t)*(p/2+1.5))}' for i in range(k) for t in (-2.5,-2.05,-1.57,-1.1,-.65)),o=.8)
    F.f('snow',P([(x0-3,y+4,'c'),(x0-3,y-4,'c'),(x1+3,y-4,'c'),(x1+3,y+4,'c')]+[(x1-(j+.5)*(x1-x0)/14,y+(6.5 if j%2 else 3.4)) for j in range(14)]))
    return F
def smoke(x,y,c='puff'):
    F=Fig()
    for dx,dy,r in ((0,0,7),(-16,-9,10),(-40,-17,13),(-70,-21,11),(-94,-19,7)): F.f(c,circ(x+dx,y+dy,r,r*.86))
    F.l(c+'2',1.5,f'M{x-22} {y-10}a7 7 0 0 1 9 -6M{x-48} {y-18}a9 9 0 0 1 11 -8M{x-76} {y-22}a8 8 0 0 1 9 -6'); return F
def birds(l,c='ink'):
    F=Fig(); F.l(c,2,''.join(f'M{x-7*s} {n(y-3*s)}q{n(4*s)} {n(-3*s)} {n(7*s)} {n(3*s)}q{n(3*s)} {n(-6*s)} {n(7*s)} {n(-3*s)}' for x,y,s in l)); return F
def beam(x,y):
    g=lambda i,x1,x2:f'<linearGradient id="{i}" gradientUnits="userSpaceOnUse" x1="{x1}" x2="{x2}"><stop stop-color="BEAM" stop-opacity=".62"/><stop offset="1" stop-color="BEAM" stop-opacity="0"/></linearGradient>'
    return f'<defs>{g("bl",x,x-215)}{g("br",x,x+230)}</defs><path fill="url(#br)" d="M{x} {y-2}L{x+230} {y-38}V{y+22}Z"/><path fill="url(#bl)" d="M{x} {y-2}L{x-215} {y-36}V{y+18}Z"/>'
class Raw:
    def __init__(s,t): s.t=t
    def svg(s,c,ident='',**k): return s.t.replace('BEAM',c['beam'])
def path_of_cards(pts):
    """cards laid one after the other over the hill; those far off are small"""
    out=[]; ks='hsdc'
    for i,(x,y,s,r) in enumerate(pts):
        F=Fig(); w,h=30*s,15*s; q=poly((x-w*.36,y-h/2),(x+w*.44,y-h/2),(x+w*.5,y+h/2),(x-w*.5,y+h/2)); F.f('card',q)
        f,c=SUIT[ks[i%4]]; F.f(c,f(0,0,6.5*s),sil=False); out.append((F,x,y,r)); 
    return out
def cardfig(k,s,x,y,rot=0,sy=.5):
    F=Fig(); w,h=36*s,22*s; F.f('card',f'M{n(-w*.4)} {n(-h/2)}H{n(w*.4)}L{n(w*.5)} {n(h/2)}H{n(-w*.5)}Z'); f,c=SUIT[k]
    F.extra=''; F.f(c,f(0,0,7*s),sil=False); return At(F,x,y,1,1,rot)
def periscope():
    F=Fig(); F.f('gold',poly((-3,14),(-3,-20),(14,-20),(14,-12),(3,-12),(3,14))); F.f('win',circ(14,-16,4.6)); F.l('gold2',1.4,'M-3-6H3'); return F
def grin():
    F=Fig(); F.f('ink',P([(-13,4,'c'),(0,9),(13,4,'c'),(8,13),(0,16),(-8,13)])); F.f('cream',P([(-11,5.6,'c'),(0,10),(11,5.6,'c'),(7,11.6),(0,14),(-7,11.6)]),sil=False); F.l('ink',.9,'M-7 7.5-6 12M-2.5 9-2.4 14M2.5 9 2.4 14M7 7.5 6 12')
    F.f('lamp',P([(-10,-3),(-6,-7),(-2,-3),(-6,-1)])+P([(2,-3),(6,-7),(10,-3),(6,-1)])); F.l('ink',1.6,'M-6-5.5V-1.8M6-5.5V-1.8'); return F
def scenes():
    L=[]; a=L.append; A=lambda f,x,y,s=1,sy=None,r=0: a(At(f,x,y,s,sy,r))
    # ---- far things of every scene first
    # the sea, far off, runs on from the wood on the left end of the strip
    A(cloud(2,'cloudf'),150,176,1.15); A(cloud(0,'cloudf'),560,150,.9); A(cloud(1,'cloudf'),-20,128,.8); A(cloud(1,'cloudf'),W-20,128,.8)
    A(cloud(0,'cloudf'),790,176,1.1); A(cloud(1,'cloudf'),1120,140,.95)
    a(peak(1238,262,250,150,'m1')); a(peak(1690,262,330,205,'m1')); a(peak(1905,262,220,140,'m1'))
    A(cloud(2,'cloudf'),1420,206,1.2); A(cloud(0,'cloudf'),1830,196,1.0)
    a(peak(1500,280,300,150,'m2',cuts=True)); a(peak(1310,285,240,110,'m2')); a(peak(1800,285,260,118,'m2'))
    A(cloud(1,'cloudf'),2030,120,.9); A(cloud(2,'cloudf'),2300,170,1.1); A(cloud(0,'cloudf'),2700,130,.9); A(cloud(2,'cloudf'),3120,160,1.1); A(cloud(1,'cloudf'),3420,120,.9); A(cloud(0,'cloudf'),3760,150,1.0)
    a(sheet('h1',[(1930,300),(1990,232),(2080,206),(2200,216),(2320,232),(2460,214),(2600,196),(2740,214),(2860,236),(2990,214),(3110,204),(3260,226),(3400,212),(3560,196),(3700,214),(3830,240),(3930,300)],H,
        extra=lambda F:F.l('h1c',1.5,''.join(f'M{x} {y}l-5 9' for x,y in ((2050,224),(2066,222),(2082,224),(2098,223),(2560,212),(2576,210),(2592,212),(2608,211),(2624,213),(3080,220),(3096,219),(3112,222),(3128,222),(3530,212),(3546,210),(3562,213),(3578,213))),o=.6)))
    # ---- the sea: six rows, a ship between the third and the fourth, a whale between the fourth and the fifth
    for ox in (0,W):
        a(waves('s1',ox-150,ox+1190,206,H,62,5,0,None,1)) if ox==0 else a(waves('s1',ox-150,ox+20,206,H,62,5,0,None,1))
    a(waves('s2',-150,1170,220,H,58,6,20,None,2)); a(waves('s2',W-150,W+20,220,H,58,6,20,None,2))
    a(At(island(),965,226,.74))
    A(periscope(),1076,236,1)
    a(waves('s3',-140,1150,234,H,56,7,5,'s3c',3)); a(waves('s3',W-140,W+20,234,H,56,7,5,'s3c',3))
    A(ship(),478,240,1)
    a(waves('s4',-120,1130,250,H,60,7.5,30,'s4c',4)); a(waves('s4',W-120,W+20,250,H,60,7.5,30,'s4c',4))
    A(whale(),150,244,.8)
    # the lighthouse stands on a rock of its own
    a(Raw(beam(762,83)))
    A(lighthouse(),762,212,1)
    F=Fig(); F.f('rock',P([(690,300,'c'),(700,262),(722,240),(738,216),(764,208),(800,212),(842,210),(858,228),(884,246),(900,300,'c')])); F.f('rock2',P([(806,300,'c'),(800,262),(820,236),(812,212,'c'),(842,210),(858,228),(884,246),(900,300,'c')]),sil=False)
    F.l('rock3',1.6,'M722 252l14-14M712 268l16-6M744 228l-4 16M768 222l-3 14M786 236l-6 16M828 232l6 12M850 240l4 14M836 256l8 12M752 252l-8 12',o=.8); a(Sheet(F,2.2))
    a(waves('s5',-120,1130,268,H,64,8,0,'s5c',5)); a(waves('s5',W-120,W+20,268,H,64,8,0,'s5c',5))
    # ---- snow: a train over a viaduct, a balloon over the peaks
    A(balloon(),1398,150,.86)
    a(sheet('w1',[(1086,310),(1140,246),(1206,212),(1286,206),(1330,216),(1380,262),(1560,268),(1760,262),(1812,216),(1864,205),(1940,222),(2000,262),(2050,310)],H))
    for x,y,s in ((1158,244,.62),(1196,226,.86),(1236,216,.6),(1874,214,.8),(1912,222,1.0),(1950,238,.66)): A(fir('green',80,44),x,y,s)
    a(At(viaduct(1304,1844,206,300,None),0,0)); A(train(),1690,201,.86); a(At(smoke(1746,136),0,0))
    a(sheet('w2',[(1140,310),(1210,284),(1300,272),(1400,284),(1500,290),(1620,284),(1720,276),(1830,272),(1930,282),(2010,310)],H))
    for x,y,s in ((1258,284,.95),(1292,286,.7),(1392,290,.55),(1884,288,.6)): A(fir('green',80,44),x,y,s)
    # ---- a castle on its rock, and who lives next door
    F=Fig(); F.f('hill',P([(1940,310,'c'),(1966,262),(2000,240),(2030,220,'c'),(2226,220,'c'),(2250,244),(2290,262),(2330,310,'c')])); F.f('hill2',P([(2150,310,'c'),(2166,262),(2140,240),(2160,220,'c'),(2226,220,'c'),(2250,244),(2290,262),(2330,310,'c')]),sil=False)
    F.l('hill3',1.6,'M2010 250l-8 14M2040 236l-8 16M2070 240l-6 14M2100 234l-6 16M2130 246l-6 14M2030 264l-8 12M2184 238l6 14M2212 236l8 14M2236 254l8 12M2196 262l6 12',o=.8); a(Sheet(F,2.2))
    A(castle(),2128,218,.98); 
    a(sheet('g1',[(1960,310),(2040,268),(2150,258),(2260,268),(2380,262),(2500,252),(2620,262),(2700,310)],H)); 
    A(dragon(),2440,250,.98)
    A(tree(1,'gold',80,44),2300,272,.62); A(tree(0,'green'),2272,274,.62); A(tree(0,'green'),2018,276,.6); A(tree(1,'green',80,44),1996,280,.6)
    a(sheet('g2',[(1920,310),(2000,284),(2120,276),(2260,284),(2400,280),(2540,272),(2660,280),(2760,310)],H))
    # ---- late again: a rabbit on a road of cards
    a(sheet('p1',[(2560,310),(2640,254),(2740,224),(2850,216),(2960,232),(3060,262),(3120,310)],H,extra=lambda F:F.l('p1c',1.6,''.join(f'M{x} {y}q5-7 10 0' for x,y in ((2660,262),(2690,252),(2712,240),(2930,244),(2960,250),(2990,262),(2674,280),(3000,280))),o=.7)))
    ks='hscd'
    for i,(s,x,y,r) in enumerate(((.3,2838,213,4),(.36,2852,217,10),(.43,2866,222.5,14),(.52,2876,230,6),(.62,2874,239.5,-8),(.74,2858,250,-14),(.88,2832,262,-12),(1.02,2796,275,-8))): a(cardfig(ks[i%4],s,x,y,r))
    A(card('h',1),2920,234,.72,None,-7); A(card('s',3),2950,242,.9,None,7); A(card('d',5),2990,254,1.08,None,-5)
    A(mushroom('red'),2652,268,1.15); A(mushroom('gold'),2622,276,.7)
    A(rabbit(),2742,254,.98)
    a(sheet('p2',[(2560,310),(2640,286),(2740,276),(2860,284),(2980,274),(3080,282),(3160,310)],H)); A(mushroom('gold'),3032,284,.62); A(mushroom('red'),3056,286,.42)
    # ---- the plain with the mills; two riders
    a(sheet('y1',[(3000,310),(3090,250),(3190,232),(3320,236),(3440,226),(3560,244),(3650,310)],H,extra=lambda F:F.l('y1c',1.5,'M3110 258h26M3150 246h34M3210 252h22M3270 250h40M3480 242h30M3440 256h22',o=.7)))
    A(windmill(.1),3148,240,.52); A(windmill(.7),3212,238,.42)
    A(windmill(.32),3500,240,1.0)
    A(squire(),3278,270,.92); A(knight(),3372,268,.95)
    a(sheet('y2',[(3020,310),(3100,280),(3220,270),(3340,276),(3460,268),(3580,280),(3680,310)],H))
    # ---- a wood, with somebody at home
    a(sheet('g3',[(3540,310),(3620,250),(3720,230),(3830,236),(3920,262),(3985,310)],H))
    for k,c,h,w,x,y,s in ((0,'green',90,30,3628,254,1.1),(1,'gold',80,44,3664,244,1.05),(0,'green',90,30,3700,238,1.5),(0,'teal',90,30,3856,246,1.25),(1,'red',80,44,3896,256,1.0)): A(tree(k,c,h,w),x,y,s)
    a(At(grin(),3711,182,.62,None,14)); a(At(birds([(620,96,1),(650,84,.8),(676,100,.7)]),0,0))
    a(At(birds([(3592,134,.8),(3612,124,.65)]),0,0)); A(fish('red'),322,246,.62,None,-38)
    A(cottage(),3780,240,.95)
    a(sheet('g4',[(3560,310),(3640,280),(3740,266),(3840,272),(3930,286),(3990,310)],H)); A(tree(0,'green'),3728,276,.7); A(mushroom('red'),3850,280,.5); A(mushroom('red'),3868,283,.34); A(tree(1,'gold',80,44),3608,292,.7)
    # ---- the front sheet is the page itself
    top=[]; r=random.Random(8); xs=[i*W/26 for i in range(27)]; ys=[289+r.uniform(-4,4) for _ in xs]; ys[-1]=ys[0]
    pts=[(x-W/26,y) for x,y in zip(xs[:1],ys[-2:-1])]+list(zip(xs,ys))+[(W+W/26,ys[1])]
    a(sheet('page',pts,H,edge=2.4))
    return L
def build(name,c,L,w,h,x0=0):
    s=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0} 0 {w} {h}" width="{w}" height="{h}">'+''.join(f.svg(c,ident=f'{i:x}') for i,f in enumerate(L))+'</svg>'
    s=s.replace(' opacity="1"',''); open(name,'w').write(s); print(name,len(s),'gz',len(gzip.compress(s.encode())),'cmds',len(re.findall(r'[a-zA-Z]',''.join(re.findall(r' d="([^"]*)"',s)))))
if __name__=='__main__':
    L=scenes(); build(OUT+'world-day.svg',D,L,W,H); build(OUT+'world-night.svg',N,L,W,H)
