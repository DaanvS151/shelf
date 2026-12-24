"""the garden, 3600 long, 320 high; its left end joins its right end. border-back: what is behind; border: the plants themselves"""
import sys,re
from emit import *
W,H=3600,320
from figs import D
TAU=2*math.pi
# ----------------------------------------------------------------------------------------------- behind
B=Pic(W,H); r=random.Random(12)
def wave(x,seed,ks): q=random.Random(seed); return sum(math.sin(TAU*k*x/W+q.uniform(0,TAU))/(1+.4*i) for i,k in enumerate(ks))
def crowns(f,c,cut_c,base,amp,size,seed,ks,cuts=.5,ruff=.5):
    """trees and shrubs as one paper shape: tufts of leaves beside each other, cut on the side of the light"""
    q=random.Random(seed); xs=[0]
    while xs[-1]<W-size*.8: xs.append(xs[-1]+size*q.uniform(.6,1.4))
    k=W/xs[-1]; xs=[x*k for x in xs]; hs=[base+amp*wave(x,seed+1,ks)+q.uniform(-ruff,ruff)*size for x in xs]; hs[-1]=hs[0]
    d=f'M0 {n(hs[0])}'; e=''
    for i in range(len(xs)-1):
        x0,y0,x1,y1=xs[i],hs[i],xs[i+1],hs[i+1]; w=x1-x0; up=w*q.uniform(.42,.62)
        d+=f'C{nums((x0+w*.02,y0-up*.9,x0+w*.42,min(y0,y1)-up*1.05,x0+w*.62,min(y0,y1)-up*.72))}S{nums((x1+w*.02,y1-up*.5,x1,y1))}'
        if q.random()<cuts:
            for j in range(q.choice((2,3,3))): t=q.uniform(.1,.5); e+=cut(x0+w*t+j*5,min(y0,y1)+j*7+q.uniform(-4,2),x0+w*t+j*5+q.uniform(8,15),min(y0,y1)+j*7-q.uniform(5,10),2.2,-1.5)
    f.add(c,d+f'V284H0Z')
    if e: f.add(cut_c,e)
f=Fig(); crowns(f,'h1','hd',100,20,46,5,(2,5,9),.5); B.fig(f)
f=Fig(); crowns(f,'h2','he',150,16,38,8,(3,4,11),.5); B.fig(f)
# tall poplars and a cypress far away
f=Fig()
for x,h,w in((968,150,20),(1002,118,17),(2010,136,18),(2960,150,19),(2994,120,16),(3030,140,18)):
    leaf(f,x,196,0,h,w*2,0,'ovate',('h2','h3',''),0,1,6,rib=0)
B.fig(f)
def wall(x0,x1,top,seed,end0=1,end1=1):
    """old lime wash, a coping of flat stones, and where the plaster fell off the stones look out"""
    q=random.Random(seed); f=Fig(); f.add('m1',f'M{x0} 290V{top}H{x1}V290Z')
    f.add('m2p',f'M{x0+2} {top+2}H{x1-2}V{top+13}'+smooth_join((x1-2,top+13),[(x1-2-(x1-x0-4)*i/24,top+13+q.uniform(-1.5,3)) for i in range(25)])+'Z')
    x=x0-6
    while x<x1+2:
        w=min(q.uniform(34,58),x1+6-x)
        if w>8: h=q.uniform(-1,1.5); f.add('q1',f'M{n(x+1)} {n(top+3)}L{n(x+3)} {n(top-9+h)}Q{n(x+w/2)} {n(top-12+h)} {n(x+w-3)} {n(top-9+h)}L{n(x+w-1)} {n(top+3)}Z').add('q3p',cut(x+w*.4,top-1,x+w-4,top-1,2.4)).add('mc',cut(x+6,top-7+h,x+w*.6,top-8+h,1.8))
        x+=w
    for _ in range(int((x1-x0)/120)):
        cx=q.uniform(x0+30,x1-60); cy=q.uniform(top+30,top+78)
        for a in range(3):
            for b in range(2):
                if q.random()<.72: xx=cx+b*25+(11 if a%2 else 0); f.add('m2',f'M{n(xx)} {n(cy+a*11)}h{n(q.uniform(17,22))}l1 8h-{n(q.uniform(18,22))}Z')
    for _ in range(int((x1-x0)/30)):
        xx,yy=q.uniform(x0+8,x1-40),q.uniform(top+20,top+100); f.add('m2p',cut(xx,yy,xx+q.uniform(12,30),yy+q.uniform(-1,1.5),1.8))
    B.fig(f)
wall(-10,560,122,3); wall(2140,2706,118,7); wall(3204,3610,122,3)
B.put('pillar',560,250,.98); B.put('pillar',2140,250,1.0); B.put('pillar',2706,250,1.0); B.put('pillar',3204,250,.98)
crow=Fig(); crowns(crow,'h3','h4',208,9,34,21,(4,7,13),.35)
B.fig(crow)
# the gate, right in the wall
f,_=figs.ALL['gate'](0); B.raw(T(f.body(),236,252,.86)); B.n+=f.cmds()
B.put('lamp',372,170,.62)
# a dark undergrowth, so that what grows before it stands out
q=random.Random(5); f=Fig(); pts=[(x,232+7*wave(x,3,(5,9,14))) for x in range(0,W,50)]; pts.append((W,pts[0][1])); f.add('d3',smooth(pts)+f'L{W} 276H0Z')
for i in range(120):
    x=(i+.5)*W/120+q.uniform(-9,9)
    if 190<x<270 or 1310<x<1660: continue
    a=q.uniform(-34,34); y=238+7*wave(x,3,(5,9,14)); L=q.uniform(20,40)
    if 24<x<W-24: leaf(f,x,y+8,a,L,L*.34,a*.5,'lance',('d3','',''),0,1,3,rib=0)
B.fig(f)
# out of the gate runs a gravel path
f=Fig(); D(f,'gr','M197 236C194 250 188 262 180 274L292 274C278 262 266 250 262 236Z'); D(f,'gs',*[cut(x,y,x+w,y,1.8) for x,y,w in((206,244,18),(236,250,16),(200,258,22),(246,262,20))]); B.fig(f)
PLANTS_DONE=1
B.put('glasshouse',1512,232,.53)
# ------------------------------------------------------------------------------------ the plants themselves
F=Pic(W,H)
def _put(name,x,y,*a,_p=F.put,**k):
    _p(name,x,y,*a,**k)
    if x<70: _p(name,x+W,y,*a,**k)   # what leans over one end is there at the other
    if x>W-75: _p(name,x-W,y,*a,**k)
F.put=_put
def row(items):
    for it in sorted(items,key=lambda t:t[2]-(t[3] if len(t)>3 and t[3]<0 else 0)): F.put(*it[:1],*it[1:])
def agap(x,y,h,s,lean=0,leaves=1):
    f=Fig()
    if leaves:
        for a,L in((-58,78),(54,82),(-34,92),(32,88),(-12,84),(14,80)): blade(f,x+a*.1,y+4,a*.5,L*.95,8.500,a*.95,('g3','d2','') if abs(a)>50 else GG if a<0 else ('g2','g3','g1'),4)
    stem(f,x,y,x+lean,y-h,5,4,lean*.2,'g2','gc'); F.fig(f); F.put('agapanthus_head',x+lean,y-h+8,s,lean*.4)
from figs import GG,LG,SG
def poker(x,y,h,s,lean=0,leaves=1):
    f=Fig()
    if leaves:
        for a,L in((-64,92),(60,96),(-40,112),(38,104),(-14,100),(20,96)): blade(f,x+a*.1,y+4,a*.42,L,7,a*1.150,('s3','d2','') if abs(a)>50 else SG,4)
    stem(f,x,y,x+lean,y-h,5,4.500,lean*.2,'g2','gc'); F.fig(f); F.put('poker_head',x+lean,y-h+16,s,lean*.35)
def arumL(x,y,h,s,lean=0,flip=False):
    f=Fig(); stem(f,x,y,x+lean,y-h,6,6,lean*.3,'g2','gc'); F.fig(f); F.put('arum',x+lean,y-h+4,s,lean*.5,flip)
def arums(x,y,k=1.0):
    F.put('arumleaf',x-44*k,y-28*k,.50*k,-24); F.put('arumleaf',x+48*k,y-30*k,.5*k,30,True); F.put('arumleaf',x+6*k,y-52*k,.5*k,4)
def st_leaves(x,y,s,flip=False): F.put('strelitzia_leaves',x,y-150*s,s,0,flip)
def crane_(x,y,h,s,lean=0,flip=False):
    f=Fig(); stem(f,x,y,x+lean,y-h,7,6,lean*.2,'s2','sc'); F.fig(f); F.put('crane',x+lean,y-h,s,lean*.3,flip)
@figs.fig((0,0,10,10))
def crane_dummy(f): pass
def crane_sym(f): figs.crane(f)
figs.ALL['crane']=lambda n=0:(lambda f:(figs.crane(f),(f,None))[1])(Fig())
# --- first what is planted, then the mown path before it, then what stands and walks on the path
# 0-560 the gate in the wall, agapanthus on the left, a tortoise going home
agap(84,268,124,.42,-4); agap(30,274,88,.37,2)
# 560-1010 king proteas and the sunbird: this is what stands beside a book
F.put('protea',650,180,.60,-7); F.put('protea_bud',742,210,.44,4); F.put('protea',838,186,.58,8)
F.put('sunbird',846,106,.35)
F.put('lavender',962,276,.60)
# 1010-1330 lavender behind the bench
# 1330-1830 the glasshouse keeps its door free
F.put('hosta',1330,272,.40); F.put('hosta',1836,276,.56)
# 1830-2140 cranes
st_leaves(1964,284,.60); crane_(1922,278,154,.62,-14,True); crane_(2004,280,184,.64,8)
# 2140-2706 the lemon tree by the wall, with a chameleon
F.put('chameleon',2196,48,.40); F.put('fern',2268,276,.50)
# 2706-3200 arums and the bird bath
arums(2802,286,1.05); arumL(2780,280,116,.46,-10); arumL(2838,282,90,.41,14,True)
arums(3096,288,.9); arumL(3084,282,84,.39,-6); arumL(3122,284,112,.43,10,True)
# 3200-3600 pokers
poker(3290,276,130,.48,-8); poker(3340,278,102,.43,6); poker(3252,280,78,.38,-12)
f=Fig(); q=random.Random(31)
top=lambda x:263+3.5*wave(x,41,(3,8,13)); bot=lambda x:293+3.2*wave(x,43,(3,7,10))
P1=[(x,top(x)) for x in range(0,W+1,60)]; P1[-1]=(W,P1[0][1]); P2=[(x,bot(x)) for x in range(W,-1,-60)]; P2[0]=(W,P2[-1][1])
f.add('pb',smooth(P1)+f'L{W} {n(P2[0][1])}'+smooth_join(P2[0],P2)+'Z')
P3=[(x,y-7) for x,y in P2]; f.add('pa',smooth(P1)+f'L{W} {n(P3[0][1])}'+smooth_join(P3[0],P3)+'Z')
d='';e='';g=''
for i in range(150):
    x=(i+.5)*24+q.uniform(-9,9); y=top(x)+q.uniform(5,15); l=q.uniform(12,30); e+=cut(x,y,min(x+l,W-1),y+q.uniform(-.6,.6),1.7) if i%2 else ''; d+='' if i%2 else cut(x,y+4,min(x+l,W-1),y+4,1.9)
    if i%2: 
        for j in(-3,0,3): g+=cut(x+j,top(x)+2.5,x+j*2+q.uniform(-1,1),top(x)-q.uniform(5,9),2.2)
f.add('pc1',e).add('pb',d).add('pa',g); F.fig(f)
def steps(*p):
    f=Fig()
    for x,y,w in p: h=w*.30; f.add('gs',f'M{n(x-w)} {n(y+2)}C{nums((x-w,y-h,x+w,y-h,x+w,y+2,x+w,y+h+3,x-w,y+h+3,x-w,y+2))}Z').add('gr',f'M{n(x-w)} {n(y)}C{nums((x-w,y-h*1.3,x+w,y-h*1.3,x+w,y,x+w,y+h*1.2,x-w,y+h*1.2,x-w,y))}Z').add('gs',cut(x-w*.4,y+1,x+w*.5,y+.6,1.3))
    F.fig(f)
steps((234,284,21)); steps((1462,272,16),(1452,285,21))
# 0-560
F.put('tortoise',296,238,.31); F.put('stones',404,288,.52); F.put('hosta',18,298,.60); F.put('nasturt',478,280,.46)
# 560-1010
F.put('hearts',596,288,.60); F.put('rosette',742,290,.52); F.put('stones',778,292,.46); F.put('tuft',892,296,.62,0,True); F.put('daisies',940,294,.56)
# 1010-1330 the bench under the lights, with a book left on it
F.put('bench',1130,168,.80); F.put('lavender',1262,284,.56,3); F.put('stones',1296,293,.44)
# 1330-1830 a cat before the glasshouse, a watering can
F.put('pot',1408,282,.56); F.put('nasturt',1408,254,.36); F.put('can',1340,276,.42,0,True)
F.put('catwalk',1700,203,.41); F.put('hearts',1572,294,.50,0,True); 
# 1830-2140
F.put('nasturt',1880,284,.46,0,True); F.put('stones',1990,292,.52); F.put('tuft',2060,296,.58)
# 2140-2706 guineafowl and her chicks
F.put('hosta',2150,296,.54); F.put('lemontree',2404,254,.72); F.put('daisies',2352,296,.52); F.put('rosette',2434,294,.40)
F.put('guinea',2498,182,.40,0,True); F.put('chick',2594,252,.30,0,True); F.put('chick',2628,257,.27,0,True); F.put('chick',2663,252,.29,0,True)
# 2706-3200
F.put('hearts',2772,292,.54); F.put('birdbath',2968,274,.74); F.put('frog',2878,242,.32,0,False); F.put('stones',2866,294,.46); F.put('hosta',3052,296,.50); F.put('daisies',3150,294,.54,0,True)
# 3200-3600
F.put('nasturt',3216,284,.46); F.put('hedgehog',3424,238,.33); F.put('stones',3530,290,.50,0,True); F.put('tuft',3388,296,.52); F.put('snail',3512,271,.30)
# ------------------------------------------------------------------- lamps on a string, and what flies at night
def lights(x0,y0,x1,y1,sag,k):
    f=Fig(); m=((x0+x1)/2,(y0+y1)/2+sag*2); P=lambda t:((1-t)**2*x0+2*t*(1-t)*m[0]+t*t*x1,(1-t)**2*y0+2*t*(1-t)*m[1]+t*t*y1)
    f.add('wi',f'M{nums((x0,y0))}Q{nums((*m,x1,y1))}L{nums((x1,y1+1.4))}Q{nums((m[0],m[1]+1.4,x0,y0+1.4))}Z')
    g=''
    for i in range(k):
        x,y=P((i+.5)/k); f.add('wi',f'M{n(x-1.8)} {n(y)}h3.600v5h-3.600Z'); f.add('bu',f'M{n(x)} {n(y+4)}c4 2 5.500 5 5.500 7.500a5.500 5.500 0 0 1-11 0c0-2.500 1.500-5.500 5.500-7.500Z'); g+=f'<circle cx="{n(x)}" cy="{n(y+11)}" r="13"/>'
    B.raw(f'<g class="nt" fill="#ffc861" opacity=".16">{g}</g>'); B.fig(f)
def post(x,y0,y1): f=Fig(); f.add('t2p',f'M{x-3} {y1}L{x-2} {y0}H{x+2}L{x+3} {y1}Z'); f.add('t3',f'M{x-4} {y0}h8v4h-8ZM{x-6} {y1-7}h12v8h-12Z'); F.fig(f)
post(1002,62,270); post(1286,58,270)
lights(1002,64,1286,60,34,9); lights(1286,60,1417,131,5,3)
q=random.Random(77)
pts=[(q.uniform(20,W-20),q.uniform(120,225),q.uniform(1.4,2.2)) for _ in range(20)]
fl=''.join(f'<circle cx="{n(x)}" cy="{n(y)}" r="{n(rr)}"/>' for x,y,rr in pts)
B.raw(f'<g class="nt"><g fill="#f0ee92">{fl}</g><g fill="#f0ee92" opacity=".16">{re.sub(r"r=.[0-9.]+.","r=\"7\"",fl)}</g></g>')
F.raw('<g class="nt">'); F.put('moth',2866,92,.27,-20); F.raw('</g>')
if __name__=='__main__':
    B.save('border-back.svg'); F.save('border.svg')
