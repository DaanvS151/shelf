import sys,re,gzip; sys.path.insert(0,'.')
from canal import *
from houses import FLOOR
from figs2 import *
W,H=3600,300; OUT='../../src/styles/looks/study/'
hx=lambda s:[int(s[i:i+2],16) for i in (1,3,5)]
def mix(a,b,t): 
    if a[0]!='#' or len(a)!=7: return a
    p,q=hx(a),hx(b); return '#'+''.join(f'{round(u+(v-u)*t):02x}' for u,v in zip(p,q))
def haze(c,to,t,keep=.3):
    o=Pal(c)
    for k,v in c.items():
        if k in('lit','lit2') and not c.day: o[k]=mix(v,to,t*keep); continue
        o[k]=[mix(u,to,t) for u in v] if isinstance(v,list) else mix(v,to,t) if isinstance(v,str) else v
    return o
class Row(list):
    """things from left to right on a ring: what sticks out over the end is drawn at the beginning as well"""
    def put(self,x0,x1,g):
        self.append(g)
        if x1>W: self.append(f'<g transform="translate(-{W} 0)">{g}</g>')
        if x0<0: self.append(f'<g transform="translate({W} 0)">{g}</g>')
def far(c,r):
    """the town further off: planes only, and lights"""
    F=Row(); fr,sh,ro,wi,ed='','','','',''; x=0
    cap=lambda x: 92 if x<560 or x>3600 else 150 if x<900 else 122 if x<1130 else 60 if x<1470 else 100 if x<2010 else 86 if x<2960 else 62
    lit=c.lit if not c.day else c.trim
    while x<W-20:
        w=r.uniform(26,52); 
        if x+w>W: w=W-x
        h=cap(x)*r.uniform(.62,1); t=H-h; k=r.random(); d=min(r.uniform(8,24),W-x-w)
        if k<.5: # gable to us
            rh=w*r.uniform(.5,.8); fr+=P([(x,H),(x,t+rh),(x+w/2,t),(x+w,t+rh),(x+w,H)]); ro+=P([(x+w/2,t),(x+w/2+d,t),(x+w+d,t+rh),(x+w,t+rh)]); sh+=P([(x+w,t+rh),(x+w+d,t+rh),(x+w+d,H),(x+w,H)]); ed+=P([(x-2,t+rh+2),(x+w/2,t),(x+w+2,t+rh+2)],0); e=t+rh; x+=w+d*.6
        elif k<2:
            rh=r.uniform(20,34); w*=1.3; w=min(w,W-x); fr+=P([(x,H),(x,t+rh),(x+w,t+rh),(x+w,H)]); ro+=P([(x-1,t+rh),(x+6,t),(x+w-6,t),(x+w+1,t+rh)]); ed+=P([(x+6,t),(x+w-6,t)],0); e=t+rh; q=x+w*r.uniform(.2,.7); sh+=P([(q,t+4),(q,t-9),(q+6,t-9),(q+6,t+4)]); x+=w
        else:
            w=20; a=min(cap(x)*1.25,170); t=H-a; fr+=P([(x,H),(x,t+44),(x+w,t+44),(x+w,H)]); ro+=P([(x-2,t+45),(x+w/2,t),(x+w+2,t+45)]); sh+=P([(x+w*.62,t+46),(x+w,t+46),(x+w,H),(x+w*.62,H)]); e=t+50; x+=w+1
        y=e+7
        while y<H-90:
            for j in range(int(w/12)):
                if r.random()<(.36 if not c.day else .55): wi+=f'M{n(x-w+2+j*12-(0 if k>=.5 else d*.6))} {n(y)}h4v6h-4Z'
            y+=15
    return f'<path fill="{c.far}" d="{fr}"/><path fill="{c.fard}" d="{sh}"/><path fill="{c.farr}" d="{ro}"/>'+line(ed,c.trim,1.300,.4 if not c.day else .8)+f'<path fill="{lit}" opacity=".85" d="{wi}"/>'
def mist(y,h,col,o): return f'<path fill="url(#m)" opacity="{o}" d="M0 {y}H{W}V{y+h}H0Z"/>'
def mid(c0,to,r):
    c=haze(c0,to,.42); HILL[0]=haze(c0,to,.16); m=Row(); FLOOR[0]=258
    def G(x,top,w,rh,dep,**k): m.put(x-6,x+w+dep+4,gable(x,H-top,w,rh,dep,c,r,win=(8,11),rows=((.28,.72),(.28,.72)),base=262,**k))
    def E(x,top,w,rh,**k): m.put(x,x+w,eaves(x,H-top,w,rh,c,r,base=262,win=(8,11),dw=(13,13),**k))
    ch=lambda x,top,**k: chimney(x,H-top,10,16,c,r,2,4,**k)
    G(-20,92,54,40,34,wall=1,kind='s'); E(66,88,100,34,wall=0,kind='t',cols=4,ri=1,chims=[ch(90,86)]); G(160,98,48,38,30,wall=5,kind='s'); E(232,84,110,30,wall=4,kind='s',cols=5); E(346,78,84,28,wall=3,kind='s',cols=4)
    G(436,100,50,36,30,wall=2,kind='s',chim=ch(480,94)); E(512,126,104,40,wall=0,kind='s',ri=2,dorm=(.5,),cols=4)
    m.put(690,770,neck(706,H-186,46,c,r,wall=2,win=(8,12))); m.put(745,800,neck(757,H-166,42,c,r,wall=0,win=(8,12),shape='step'))
    E(800,152,112,44,wall=5,kind='t',cols=4,dorm=(.28,.7),chims=[ch(825,150)]); G(900,170,60,50,36,wall=1,kind='s'); G(990,138,54,44,30,wall=4,kind='s',ri=1); E(1062,126,110,40,wall=3,kind='s',ri=2,cols=5,chims=[ch(1090,124)])
    # along the canal
    for x,top,w,wl,shp in ((1596,108,42,0,'bell'),(1642,122,44,3,'neck'),(1690,102,42,1,'bell'),(1736,118,44,5,'step'),(1784,104,42,2,'neck'),(1830,126,46,4,'bell'),(1880,100,40,0,'step'),(1924,120,44,2,'bell')): m.put(x,x+w+26,neck(x,H-top-6,w,c,r,wall=wl,shape=shp,base=262,win=(8,12),rows=2))
    G(1972,112,48,40,26,wall=3,kind='s'); E(2118,72,120,30,wall=0,kind='t',cols=5,ri=1); E(2240,84,110,34,wall=5,kind='s',cols=4)
    G(2440,112,52,42,30,wall=1,kind='s',ri=1); E(2520,88,120,32,wall=5,kind='t',cols=5,chims=[ch(2552,86)]); G(2640,104,54,42,30,wall=0,kind='s'); E(2722,112,110,38,wall=1,kind='s',cols=4,dorm=(.5,),chims=[ch(2800,110)]); G(2836,96,50,40,30,wall=3,kind='t')
    E(2930,86,110,34,wall=2,kind='s',cols=4,ri=1); E(3560,82,100,32,wall=5,kind='s',cols=4)
    m.put(2980,3700,hill(c,r))
    return ''.join(m)
def rise(x):
    """how high the hill is there"""
    a=(x-3450)/(200 if x<3450 else 118); return 132*math.exp(-abs(a)**2.6)
HILL=[None]
def hill(c,r):
    """the old church on its hill, houses climbing up to it, and a lit stair"""
    N=not c.day; A='#28456a' if N else '#a9bfa2'; B='#1f3859' if N else '#8fa990'; TR='#1f4450' if N else '#7fa183'; TD='#17333f' if N else '#668a70'; g=''
    pts=[(x,H-rise(x)) for x in range(3080,3650,14)]
    def tr(x,y,s):
        return fill(f'M{n(x)} {n(y+2)}C{n(x-9*s)} {n(y-2*s)} {n(x-10*s)} {n(y-13*s)} {n(x-5*s)} {n(y-17*s)}C{n(x-4*s)} {n(y-23*s)} {n(x+5*s)} {n(y-23*s)} {n(x+6*s)} {n(y-17*s)}C{n(x+11*s)} {n(y-12*s)} {n(x+9*s)} {n(y-2*s)} {n(x)} {n(y+2)}Z',TR)+fill(f'M{n(x+1*s)} {n(y+2)}C{n(x+9*s)} {n(y-2*s)} {n(x+11*s)} {n(y-12*s)} {n(x+6*s)} {n(y-17*s)}C{n(x+6*s)} {n(y-10*s)} {n(x+5*s)} {n(y-5*s)} {n(x+1*s)} {n(y+2)}Z',TD)
    def pop(x,y,h): return fill(f'M{n(x)} {n(y+2)}C{n(x-h*.17)} {n(y-h*.2)} {n(x-h*.13)} {n(y-h*.7)} {n(x)} {n(y-h)}C{n(x+h*.13)} {n(y-h*.7)} {n(x+h*.17)} {n(y-h*.2)} {n(x)} {n(y+2)}Z',TR)+fill(f'M{n(x)} {n(y+2)}C{n(x+h*.05)} {n(y-h*.3)} {n(x+h*.03)} {n(y-h*.7)} {n(x)} {n(y-h)}C{n(x+h*.13)} {n(y-h*.7)} {n(x+h*.17)} {n(y-h*.2)} {n(x)} {n(y+2)}Z',TD)
    g+=pop(3352,H-rise(3352)+4,46)+pop(3336,H-rise(3336)+4,38)+pop(3500,H-rise(3500)+3,40)+tr(3518,H-rise(3518)+4,1)
    g+=at(3456,H-128,.73,church(HILL[0],r))
    g+=poly([(3080,H)]+pts+[(3650,H)],A)
    # terraces: walls of stone with a cut under each
    d='';e=''
    for f,a,b in ((.86,3330,3500),(.62,3286,3530),(.38,3240,3550)):
        q=[(x,H-min(rise(x)-2,132*f+3*math.sin(x/19))) for x in range(a,b,18)]; d+=P(q,0)
        for x,y in q[::2]: e+=f'M{n(x+4)} {n(y+4)}h{n(r.uniform(5,12))}M{n(x)} {n(y+9)}h{n(r.uniform(4,9))}'
    g+=line(d,c.trimd,2.2,.8)+line(e,B,1.4)
    k=[]
    hg=lambda x,y,w,h,wl,kd,**q: k.append((y,gable(x,y-h,w,w*.72,w*.55,c,r,wall=wl,kind=kd,base=y,win=(6,8),rows=((.3,.7),),side=0,**q)))
    he=lambda x,y,w,h,wl,kd,**q: k.append((y,eaves(x,y-h,w,h*.52,c,r,wall=wl,kind=kd,base=y,win=(6,8),cols=max(2,int(w/16)),hip=5,**q)))
    he(3296,H-88,44,32,1,'t'); hg(3476,H-92,26,36,0,'s'); he(3508,H-84,34,28,4,'t')
    hg(3262,H-60,28,40,3,'s'); he(3312,H-58,52,34,0,'s',ri=1); hg(3380,H-62,30,42,2,'t'); he(3434,H-60,54,34,5,'s'); hg(3504,H-56,30,42,1,'s')
    he(3216,H-30,56,34,4,'s',ri=2); hg(3290,H-30,32,44,0,'t'); he(3344,H-30,56,34,3,'t',ri=1); hg(3416,H-32,32,46,1,'s'); he(3470,H-30,60,36,2,'s'); hg(3540,H-26,32,44,5,'s')
    ts=[(3282,H-88,.8),(3352,H-86,.9),(3466,H-90,.8),(3300,H-58,.9),(3372,H-58,1),(3426,H-58,.8),(3496,H-58,.9),(3206,H-34,1),(3336,H-30,1),(3408,H-32,.9),(3462,H-30,1),(3534,H-28,1)]
    k+=[(y+1,tr(x,y,s)) for x,y,s in ts]
    # the stair up to the church door: treads and lamps
    st=[(3452,H-128),(3446,H-112),(3414,H-94),(3420,H-80),(3404,H-60),(3410,H-46),(3400,H-28)]
    g+=line(P(st,0),c.stone if c.day else c.trimd,4,.95,'butt')+line(''.join(f'M{n(x)} {n(y)}l5 1' for x,y in st),B,1)
    g+=''.join(z for _,z in sorted(k,key=lambda t:t[0]))
    for x,y in ((3450,H-116),(3412,H-92),(3402,H-56)): g+=(f'<circle cx="{x}" cy="{y-9}" r="7" fill="{c0lit(c)}" opacity=".2"/>' if N else '')+line(f'M{x} {y}v-8',c.ink,1.3)+f'<circle cx="{x}" cy="{y-9}" r="2" fill="{c.lit if N else "#f7e3ae"}"/>'
    return g
def c0lit(c): return c.lit
def near(c,r):
    m=Row(); B=300; FLOOR[0]=264
    def G(x,top,w,rh,dep,**k): m.put(x-6,x+w+dep+4,gable(x,H-top,w,rh,dep,c,r,base=B,**k))
    def E(x,top,w,rh,**k): m.put(x,x+w,eaves(x,H-top,w,rh,c,r,base=B,**k))
    ch=lambda x,top,w=13,h=22,k=2,**q: chimney(x,H-top,w,h,c,r,k,5,**q)
    two=((.28,.72),)
    # 1 low roofs, a cat on one of them, and the clock high over them
    G(-46,84,66,50,44,wall=0,kind='t',rows=two,chim=ch(34,78)); E(60,72,150,40,wall=5,kind='s',cols=4,dorm=(.28,.72),ri=1)
    G(212,92,68,54,38,wall=2,kind='s',rows=two)
    m.put(0,0,at(392,H-81.500,.72,cat_walk(c))); E(298,82,200,52,wall=1,kind='t',cols=5,dorm=(.2,.8),chims=[ch(456,80,14,24,3)])
    G(508,104,64,52,42,wall=3,kind='s',half=1,rows=two)
    m.put(0,0,clocktower(622,B,c,r,62,172,1.32,weathercock(c,c.ink)))
    G(730,126,74,58,48,wall=4,kind='s',rows=two,attic=2,chim=ch(806,116,13,24,2,smoke=.7))
    # 2 the reader's roof, and a tree at the end of the street
    E(850,104,172,58,wall=0,kind='s',cols=5,dorm=(.2,.5,.8),ri=2,chims=[ch(884,102,15,26,3),ch(974,102,14,20,2,i=1)]); G(1024,134,74,58,50,wall=2,kind='s',rows=two,box=1)
    m.put(0,0,chimney(1190,H-154,17,24,c,r,3,6,smoke=.62)+chimney(1432,H-154,14,20,c,r,2,5,i=1))
    tl,tr,br,bl=(1164,H-156),(1456,H-156),(1492,H-4),(1126,H-4); m.put(0,0,roofplane(tl,tr,br,bl,c,r,'s',17,2)+cuts([(1410,H-156),tr,br,(1424,H-4)],103,8,1.8,c.ink,.45,.3,.9,r)+ridge(tl,tr,c)+line(f'M{bl[0]} {bl[1]}L{tl[0]} {tl[1]}',c.edge,1.8,.7))
    m.put(0,0,reader(1240,H-36,c,r)); m.put(0,0,dormer(1420,H-60,24,26,c,r,c.walls[0],c.shade[0],c.slate[1],1,0,20)+at(1405,H-155,.66,pigeon(c),1))
    # 3 the canal
    m.put(0,0,rect(1580,H-50,460,50,c.water)+rect(1580,H-54,460,5,c.stoned)+ripples(1584,2000,H-46,H-2,c,r,34))
    m.put(0,0,''.join(glow(x,H-44,H-r.uniform(12,26),w,c,r) for x,w in ((1812,9),(1828,6))))
    m.put(0,0,at(1578,H-40,1,bridge(0,0,c,r,214,22))); m.put(0,0,at(1894,H-18,.98,barge(c,r))+''.join(glow(1894+k*15,H-12,H-1,8,c,r) for k in(-2.5,-1.5,.5,1.5)))
    m.put(0,0,poly([(1484,B),(1484,H-56),(1590,H-56),(1598,B)],c.stone)+cuts([(1484,H-52),(1594,H-52),(1597,B),(1484,B)],0,8,1.8,c.stoned,1,.2,.7,r,1)+bricks(1488,H-50,96,48,c.stoned,1,r,.012)+line(f'M1484 {H-56}H1590',c.edge,2.4)+at(1522,H-56,.8,bench(c))+at(1550,H-56,.94,tree(c,r)))
    m.put(0,0,neck(2020,H-206,104,c,r,wall=2,rows=1,win=(15,20))+warehouse(2372,H-168,72,c,r,B)+rect(1992,H-22,500,24,c.stone)+cuts([(1992,H-18),(2492,H-18),(2492,H),(1992,H)],0,5,1.500,c.stoned,1,.02,.1,r)+bricks(1996,H-18,480,18,c.stoned,1,r,.012)+bookshop(2014,H-22,c,r,116)+line(f'M1992 {H-22}H2492',c.edge,2)+at(2002,H-22,1.05,lantern(c)))
    m.put(0,0,at(2196,H-22,.94,crane(c,r))+at(2352,H-22,1,barrels(c)))
    # 4 the terrace with the telescope, and the dome
    G(2468,94,62,48,38,wall=1,kind='s',rows=two)
    m.put(0,0,at(2640,H-61,1,telescope(c))); m.put(0,0,flat(2560,H-62,150,c,r)); 
    E(2712,82,136,46,wall=4,kind='s',cols=4,dorm=(.25,.75),ri=1,chims=[ch(2806,80,14,22,3,smoke=.5)])
    m.put(0,0,dome(2900,B,c,r,52,56))
    # 5 washing on a line, pigeons; behind them the hill
    G(2962,98,64,50,40,wall=3,kind='s',half=1,rows=two); m.put(0,0,flat(3056,H-60,186,c,r,1))
    m.put(0,0,line(f'M3070 {H-60}V{H-114}M3232 {H-60}V{H-116}',c.woodd,3)+washing(3070,H-112,3232,H-114,c,[('shirt',0),('sheet',2),('trousers',1),('dress',3),('sock',5),('towel',4)],12))
    m.put(0,0,rect(3252,H-44,112,46,c.walls[4])+cuts([(3334,H-42),(3364,H-42),(3364,H),(3334,H)],0,6,1.500,c.shade[4],1,.3,1,r,1)+rect(3248,H-48,120,6,c.trim)+at(3262,H-48,.86,loft(0,0,c,r)))
    E(3376,70,176,42,wall=0,kind='s',cols=5,dorm=(.24,.7),ri=2,chims=[ch(3500,68,14,18,2)])
    return ''.join(m)
def barrels(c):
    W=c.wood if c.day else '#6b4a44'; g=''
    for x in (-11,5): g+=fill(f'M{x-6} 0C{x-9}-6 {x-9}-12 {x-6}-18H{x+6}C{x+9}-12 {x+9}-6 {x+6} 0Z',W)+fill(f'M{x+2} 0C{x+4}-6 {x+4}-12 {x+2}-18H{x+6}C{x+9}-12 {x+9}-6 {x+6} 0Z',c.woodd)+line(f'M{x-7.500}-13.500h15M{x-7.500}-4.500h15',c.ink,1.5,1,'butt')
    return g
def flat(x,y,w,c,r,garden=0):
    """a flat roof with a balustrade: a place to stand"""
    g=rect(x,y,w,H-y,c.walls[0 if not garden else 3])+cuts([(x+w*.8,y),(x+w,y),(x+w,H),(x+w*.8,H)],0,6,1.500,c.shade[0 if not garden else 3],1,.3,1,r,1)+rect(x-4,y,w+8,6,c.trim)+rect(x,y+6,w,2.500,c.ink+'55')
    k=int(w/32); g+=''.join(window(x+w*(j+.5)/k-5.5,y+12,11,16,c,r,arch=1) for j in range(k))
    back=line(''.join(f'M{n(x+j)} {n(y)}v-13' for j in range(4,int(w),7)),c.metal if not c.day else c.ink,1.200)+line(f'M{n(x)} {n(y-13)}H{n(x+w)}',c.metal if not c.day else c.ink,2)
    if garden:
        t=lambda X,s:f'<path fill="{c.pot}" d="M{n(X-6*s)} {n(y)}l{n(-1.500*s)} {n(-9*s)}h{n(15*s)}l{n(-1.500*s)} {n(9*s)}Z"/><path fill="{c.leaf}" d="M{n(X)} {n(y-9*s)}C{n(X-14*s)} {n(y-10*s)} {n(X-13*s)} {n(y-24*s)} {n(X-6*s)} {n(y-26*s)} {n(X-5*s)} {n(y-34*s)} {n(X+7*s)} {n(y-34*s)} {n(X+7*s)} {n(y-26*s)} {n(X+15*s)} {n(y-23*s)} {n(X+13*s)} {n(y-10*s)} {n(X)} {n(y-9*s)}Z"/><path fill="{c.leafd}" d="M{n(X+2*s)} {n(y-9*s)}C{n(X+13*s)} {n(y-10*s)} {n(X+15*s)} {n(y-22*s)} {n(X+7*s)} {n(y-26*s)} {n(X+9*s)} {n(y-18*s)} {n(X+7*s)} {n(y-13*s)} {n(X+2*s)} {n(y-9*s)}Z"/>'+line(f'M{n(X-7*s)} {n(y-16*s)}l{n(4*s)}-3M{n(X-3*s)} {n(y-25*s)}l{n(4*s)}-3M{n(X-1*s)} {n(y-14*s)}l{n(4*s)}-3',c.copperc,1.200,.7)
        back+=t(x+14,1)+t(x+w-30,.8)+t(x+w-15,1.150)+flowers(x+w*.38,y-3,40,c,r)
    return g+back
def front(c,r):
    """the roofs right under the window, dark against the rest: one behind the other, as roofs lie; none along the water"""
    m=Row(); F=c.front; F2=mix2(F,c.slate[0],.5); a,b=2452,W+1486; k=[]; x=a; i=0
    while x<b-60:
        w=r.uniform(120,210); 
        if x+w>b-40: w=b-x
        back=i%2==0; k.append((back,x-(16 if back else 8),w+(32 if back else 16),r.uniform(25,30) if back else r.uniform(15,19),r.uniform(12,20))); x+=w; i+=1
    k[0]=(k[0][0],a,k[0][2]-16,k[0][3],8); q=k[-1]; k[-1]=(q[0],q[1],b-q[1],q[3],q[4])
    for back in (True,False):
        for j,(bk,x,w,h,q) in enumerate(k):
            if bk!=back: continue
            C=F2 if back else F; g=''; 
            cx=x+w*(.3+.4*r.random()); hh=15 if back else 13; u=(cx+6)%W
            if j%3!=1 and not any(p<u<q for p,q in ((1215,1380),(2840,2965),(2560,2700),(620,690),(3250,3370),(330,470))):
                g+=poly([(cx,H-h+2),(cx,H-h-hh),(cx+14,H-h-hh),(cx+14,H-h+2)],C)+rect(cx-1.6,H-h-hh-2.6,17.2,3.6,C)+line(f'M{n(cx-1.6)} {n(H-h-hh-2.4)}h17.2',c.frontc,1.3)+f'<path fill="{c.pot if back else C}" d="M{n(cx+1.8)} {n(H-h-hh-2.6)}l.8-7h3.2l.8 7ZM{n(cx+7.6)} {n(H-h-hh-2.6)}l.8-7h3.2l.8 7Z"/>'
            tl,tr,br,bl=(x+q,H-h),(x+w-q,H-h),(x+w,H+1),(x,H+1)
            g+=poly([tl,tr,br,bl],C)+courses(tl,tr,br,bl,max(2,int(h/8)),c.frontc,1,.4,r,12,.3)+line(f'M{n(bl[0])} {n(bl[1])}L{n(tl[0])} {n(tl[1])}H{n(tr[0])}',c.frontc,2)
            if back and j%4==0: g+=poly([(x+w*.62,H-h+7),(x+w*.62+13,H-h+7),(x+w*.62+15,H-h+18),(x+w*.62-1,H-h+18)],c.frontc)+poly([(x+w*.62+1.2,H-h+8.6),(x+w*.62+11.8,H-h+8.6),(x+w*.62+13.2,H-h+16.4),(x+w*.62+.6,H-h+16.4)],c.lit if not c.day else c.glint)
            if x>=W: m.append(f'<g transform="translate(-{W} 0)">{g}</g>')
            else: m.put(x-5,x+w+9,g)
    return ''.join(m)
def shrink(s):
    return re.sub(r' opacity="(0?\.\d+)"',lambda k:f' opacity="{k[1].lstrip("0")}"',s)
def panorama(name,c,hz,hz2):
    s=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}"><defs><linearGradient id="m" x2="0" y2="1"><stop stop-color="{hz}" stop-opacity="0"/><stop offset="1" stop-color="{hz}"/></linearGradient></defs>'
    GRID[0]=.5; s+=far(c,random.Random(5))+mist(170,H-170,hz,.95 if not c.day else 1)+mid(c,hz2,random.Random(9))+mist(200,H-200,hz,.7 if not c.day else .75); GRID[0]=.1; s+=near(c,random.Random(3))+front(c,random.Random(8))+'</svg>'
    s=shrink(s); open(OUT+name,'w').write(s); print(name,len(s),'gz',len(gzip.compress(s.encode(),9)),'cmds',len(re.findall(r'[MLHVCQTAZhvlqtza]',''.join(re.findall(r' d="([^"]*)"',s)))))
if __name__=='__main__':
    import os; os.makedirs(OUT,exist_ok=True)
    panorama('roofs-night.svg',night,'#6d8fb0','#4a6d92'); panorama('roofs-day.svg',day,'#f3ead6','#dfe6e4')
