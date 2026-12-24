import math,random,re
from kit import *
ALL={}
def fig(box):
    def w(fn):
        def g(night=0):
            f=Fig(); (fn(f,night) if fn.__code__.co_argcount>1 else fn(f)); return f,box
        g.f=fn; ALL[fn.__name__]=g; return fn
    return w
PK=('p2','p3','pc'); PL=('p1','p2','pc'); SG=('s2','s3','sc'); GG=('g2','g3','gc'); DD=('d1','d3','dc'); LG=('g1','g2','gc')
# ------------------------------------------------------------------ king protea
def bract(f,x,y,a,L,w,bend,c,shade=1): leaf(f,x,y,a,L,w,bend,'bract',c,0,shade,5,rib=0); 
def bcuts(x,y,a,L,w,bend,k,r):
    d=''
    for j in range(k):
        o=(j-(k-1)/2)/(k or 1)*w*.62; sp=spine(x,y,a,L,bend,24); i0=int(24*r.uniform(.22,.4)); i1=int(24*r.uniform(.72,.9))
        a0,a1=sp[i0],sp[i1]; d+=cut(a1[0]+o*math.cos(a1[2])*.8,a1[1]+o*math.sin(a1[2])*.8,a0[0]+o*math.cos(a0[2]),a0[1]+o*math.sin(a0[2]),1.5)
    return d
def protea_head(f,open_=1.0,seed=3):
    r=random.Random(seed)
    # behind the dome
    for a in (-66,66,-46,46,-27,27,-9,9):
        a2=a*open_; bract(f,a2*.18,-22,a2,96,25,a2*.18,PK,1); f.add('p1',bcuts(a2*.18,-22,a2,96,25,a2*.18,2,r))
    # the dome of flowers: a soft cone, cut from below to its point
    top=(2,-118); L=[(-47,-34),(-49,-56),(-42,-80),(-26,-101),(-8,-115),top]; R=[top,(14,-112),(30,-97),(43,-76),(48,-54),(47,-34)]
    f.add('pw',smooth(L)+smooth_join(top,R)+'Q0 -14 -47 -34Z')
    f.add('pv',smooth([top,(14,-112),(30,-97),(43,-76),(48,-54),(47,-34)])+'L16 -26'+smooth_join((16,-26),[(16,-26),(24,-54),(19,-84),(4,-108),top])+'Z')
    d='';e=''
    for i,x in enumerate(range(-42,43,7)):
        hx=x*.25; hy=-104+abs(x)*.22; y=-34-(1-(x/50)**2)*2
        s=cut(x,y-r.uniform(0,10),x*.62+hx*.2,y+(hy-y)*r.uniform(.62,.85),2.3,-x*.09)
        if x<10: d+=s
        else: e+=s
        if i%2: 
            s=cut(hx*1.2,hy+2,x*.75,y+(hy-y)*.45,1.6,x*.05)
            if x<10: d+=s
    f.add('pv',d); f.add('pw',e)
    f.add('p3',''.join(cut(top[0]+dx*.5,top[1]+7+abs(dx)*.5,top[0]+dx*.2,top[1]-5+abs(dx)*.4,3) for dx in(-12,-6,0,6,12)))
    # the sides, wide open
    for a,L,b in ((-92,92,22),(92,92,-4),(-74,100,14),(74,100,-2),(-55,96,8),(55,96,0)):
        a2=a*open_; x=a*.26; bract(f,x,-10,a2,L,27,b*open_,PL if a<0 else PK,1); f.add('pc' if a<0 else 'p1',bcuts(x,-10,a2,L,27,b*open_,3,r))
    # in front
    for a,L in ((-38,78),(38,78),(-20,66),(20,66),(0,60)):
        a2=a*open_; bract(f,a*.42,0,a2,L,29,a2*.35,PL if a<=0 else PK,1); f.add('pc' if a<=0 else 'p1',bcuts(a*.42,0,a2,L,29,a2*.35,3,r))
    # the scales the cup is made of
    for a,L,y in ((-58,44,8),(58,44,8),(-34,40,10),(34,40,10),(-11,37,12),(11,37,12)):
        bract(f,a*.3,y,a,L,24,-a*.35,PK,1); f.add('p1',bcuts(a*.3,y,a,L,24,-a*.35,2,r))
    for a in (-44,44,-16,16): bract(f,a*.28,20,a,26,19,-a*.5,('p3','','') ,1)
def pleaf(f,x,y,a,L=92,w=40,bend=10,c=SG,seed=1): leaf(f,x,y,a,L,w,bend,'spoon',c,4,1,7,vw=2,rib=2.4,seed=seed,vang=.62,t0=.36,t1=.86)
@fig((-170,-190,340,340))
def protea(f):
    stem(f,-8,150,0,14,11,9,8,'c3','c1')
    for x,y,a,b,L in ((-6,128,-112,-26,110),(-4,120,108,26,112),(-4,92,-84,-18,112),(-2,86,82,18,114),(-2,58,-62,-14,108),(0,52,60,14,108)): pleaf(f,x,y,a,L,46,b,SG if a<0 else ('s2','s3','s1'))
    protea_head(f)
    for x,y,a,b,L in ((-4,110,-150,20,70),(-3,104,146,-20,72)): pleaf(f,x,y,a,L,38,b)
@fig((-120,-190,240,300))
def protea_bud(f):
    stem(f,4,110,0,14,10,8,-6,'c3','c1')
    for x,y,a,b,L in ((3,92,-70,-16,96),(3,84,64,12,96),(1,54,-46,-10,88),(1,48,44,10,88)): pleaf(f,x,y,a,L,40,b)
    r=random.Random(5)
    for a in (-30,30,-15,15,0): bract(f,a*.5,-10,a,112,28,-a*.85,PK,1); f.add('p1',bcuts(a*.5,-10,a,112,28,-a*.85,2,r))
    for a,L in ((-44,92),(44,92),(-24,88),(24,88),(0,82)): bract(f,a*.42,4,a,L,30,-a*.7,PL if a<=0 else PK,1); f.add('pc' if a<=0 else 'p1',bcuts(a*.42,4,a,L,30,-a*.7,3,r))
    for a,L,y in ((-50,44,12),(50,44,12),(-26,44,14),(26,44,14),(0,42,16)): bract(f,a*.36,y,a,L,25,-a*.8,PK,1); f.add('p1',bcuts(a*.36,y,a,L,25,-a*.8,2,r))
# ------------------------------------------------------------------- strelitzia
def crane(f):
    """the flower itself: beak to the right, its neck at 0,0"""
    # sepals, from the back to the front
    for a,L,b in ((58,96,-8),(-14,104,-10),(40,112,-10)): leaf(f,16,-15,a,L,25,b,'lance',('o1','o2','oc'),0,1,6,rib=2)
    for a,L,b in ((8,128,2),(24,124,-6)): leaf(f,14,-15,a,L,27,b,'lance',('o1','o2','oc'),0,1,6,rib=2.4)
    # the blue tongue, an arrow
    f.add('b1','M12-17C30-34 48-48 66-58L62-70 104-78 78-44 74-54C58-40 38-24 20-11Z').add('b2','M20-11C38-24 58-40 74-54L78-44 104-78 70-57C52-44 34-28 16-14Z')
    # the beak
    f.add('s2','M-14 6C-14-10-2-20 14-18 46-16 86-8 126 2 90 8 58 14 34 18 12 24-10 26-14 6Z')
    f.add('s3','M-14 6C16 4 70 4 126 2 90 8 58 14 34 18 12 24-10 26-14 6Z')
    f.add('p2','M0-15C10-20 24-18 40-15 70-11 100-5 126 2 96-1 60-6 34-9 18-11 6-11 0-15Z')
    f.add('sc',cut(4,-4,60,-1,2.4,1)+cut(18,-8,84,1,1.8)+cut(0,2,30,3,2))
def pad(f,x,y,a,L,w,bend=8,c=SG,seed=2): leaf(f,x,y,a,L,w,bend,'paddle',c,8,1,8,vw=2.1,rib=3.2,seed=seed,vang=.35,t0=.4,t1=.95,vlen=.82)
@fig((-150,-250,340,400))
def strelitzia(f):
    pad(f,-20,150,-14,330,84,-12,('s3','d3','s1'))
    stem(f,0,150,0,4,9,11,-10,'s2','sc')
    f2=Fig(); crane(f2); f.raw(T(f2.body(),0,0,1,-8))
@fig((-150,-250,340,400))
def strelitzia_leaves(f):
    pad(f,-4,150,-30,300,80,-16,SG,3); pad(f,14,150,26,290,78,18,('s2','s3','sc'),4); pad(f,4,150,-2,370,86,6,SG,5)
# -------------------------------------------------------------------- agapanthus
def trumpet(f,x,y,a,s,c=('a1','a2','ac'),lobes=3):
    """one flower from the side: a tube that opens in pointed lobes"""
    t=math.radians(a); u=lambda px,py:(x+s*(px*math.cos(t)-py*math.sin(t)),y+s*(px*math.sin(t)+py*math.cos(t)))
    q=lambda *p:nums([v for z in range(0,len(p),2) for v in u(p[z],p[z+1])])
    f.add(c[1],f'M{q(-2,2)}Q{q(-3.5,-14,-9,-26)}L{q(9,-26)}Q{q(3.5,-14,2,2)}Z')
    for px,rot in ((-6,-34),(6,34),(0,0)):
        r=math.radians(rot); v=lambda ax,ay:(px*.8+ax*math.cos(r)-ay*math.sin(r),-19+ax*math.sin(r)+ay*math.cos(r))
        p=[v(-3,3),v(-6.4,-9),v(0,-24),v(6.4,-9),v(3,3)]
        f.add(c[0],f'M{q(*p[0])}Q{q(*p[1],*p[2])} {q(*p[3],*p[4])}Z')
    f.add(c[2],f'M{q(-.9,-14)}L{q(0,-38,.9,-14)}Z')
@fig((-110,-120,220,220))
def agapanthus_head(f):
    r=random.Random(8); C1=('a1','a2','ac'); C2=('a2','a3','a1')
    back=[(a,62) for a in range(-150,180,30)]
    mid=[(a,44) for a in range(-135,170,38)]; near=[(a,24) for a in range(-150,180,55)]
    d=''
    for a,R in back+mid+near:
        t=math.radians(a); d+=f'M-1 2L{nums((R*math.sin(t)*.95,-26-R*math.cos(t)*.8))}L1 2Z'
    f.add('d1',d)
    for lst,c,s in ((back,C2,.95),(mid,C1,1.0),(near,C1,1.02)):
        for a,R in lst:
            t=math.radians(a+r.uniform(-5,5)); cc=c if not(c is C1 and math.sin(t)>.72) else C2
            trumpet(f,R*math.sin(t)*.86,-26-R*math.cos(t)*.78,math.degrees(t)*.95,s*r.uniform(.92,1.08),cc)
    # two that look at you
    for x,y,s in ((-8,-28,1),(20,-46,.8),(-26,-54,.75)):
        for k in range(6):
            t=k*math.pi/3+.3; ux,uy=math.cos(t),math.sin(t); f.add('a1',f'M{nums((x,y))}Q{nums((x+s*(11*ux-8*uy),y+s*(11*uy+8*ux),x+s*22*ux,y+s*22*uy))} {nums((x+s*(11*ux+8*uy),y+s*(11*uy-8*ux),x,y))}Z')
        f.add('ac',''.join(cut(x,y,x+s*15*math.cos(k*math.pi/3+.3),y+s*15*math.sin(k*math.pi/3+.3),1.8*s) for k in range(6))+f'M{n(x-2)} {n(y)}a2 2 0 1 0 4 0a2 2 0 1 0-4 0Z')
# ------------------------------------------------------------------- red-hot poker
@fig((-90,-190,180,190))
def poker_head(f):
    r=random.Random(2)
    stem(f,0,0,0,-40,8,8,0,'d1','gc')
    D(f,'y2','M-18-34C-24-60-22-74-21-84L21-84C22-74 24-60 18-34Z'); D(f,'o2','M-21-76C-22-96-20-108-18-112L18-112C20-108 22-96 21-76Z'); D(f,'r2','M-20-98C-20-130-14-160 0-176 14-160 20-130 20-98Z')
    rows=14
    for i in range(rows):
        t=i/(rows-1); y=-38-t*118; W=22*(1-.5*(1-t)**3)*(1-t**3.2)**.7+3.5; k=6 if i<9 else 5 if i<12 else 3
        c=('y1','y2','yc') if t<.27 else ('o1','o2','oc') if t<.5 else ('r1','r2','o1')
        L=30-13*t
        for j in sorted(range(k),key=lambda j:-abs(j-(k-1)/2)):
            u=(j-(k-1)/2)/((k-1)/2); x=W*u+(3 if i%2 else -3)*(1-abs(u)); a=180-u*(34+26*t**4)
            leaf(f,x*.8,y-10,a,L*r.uniform(.92,1.08),10.5-3*t,u*16,'spoon' if t<.27 else 'lance',c,0,1 if u>-.3 else -1,3,rib=1.3 if u<.3 and i%2==0 else 0)
    for a in(-24,24,0): leaf(f,a*.12,-150,a,22-abs(a)*.2,9,-a*.6,'lance',('r1','r2',''),0,1,3,rib=0)
# -------------------------------------------------------------------------- arum
@fig((-110,-170,220,220))
def arum(f):
    """the white arum: a funnel turned outwards, one side lower, its tip curled back"""
    stem(f,-3,60,0,-2,11,13,0,'g2','gc')
    # the back of the lip, seen inside
    f.add('w1','M-46-88C-58-112-34-134-6-138 10-140 24-150 40-162 40-144 48-132 54-118 64-94 48-78 26-70 2-62-34-66-46-88Z')
    f.add('w2','M-36-92C-30-112-6-120 12-114 30-108 38-94 24-82 6-68-30-72-36-92Z')
    f.add('w3','M-22-90C-16-104 0-108 10-102 22-94 20-84 10-78-4-72-24-76-22-90Z')
    # the yellow spadix
    f.add('y1','M-4-74C-8-96-6-118 0-126 5-130 10-124 10-116 11-100 9-84 6-72Z').add('y2','M2-72C6-90 8-108 6-127 10-124 11-118 10-112 11-98 9-84 6-72Z')
    f.add('yc',''.join(f'M{x} {y}h2.2v2.2h-2.2Z' for x,y in((-3,-84),(-3,-94),(0,-89),(-2,-103),(1,-98),(0,-110),(-1,-118),(2,-104))))
    # the front, wrapped round
    f.add('w1','M-46-88C-40-74-22-66-2-68 22-68 44-76 55-104 60-80 44-58 28-42 16-30 9-14 6 0L-6 0C-8-22-22-44-34-58-44-70-49-80-46-88Z')
    f.add('w2','M55-104C60-80 44-58 28-42 16-30 9-14 6 0L0 0C2-24 12-44 26-58 40-70 50-84 55-104Z')
    f.add('w3',cut(-30,-62,-8,-22,2.2,-3)+cut(-14,-62,-3,-20,2,-2)+cut(34,-60,8,-16,2.6,3)+cut(22,-62,5,-24,1.8,2)+cut(-34,-118,-14,-128,2)+cut(20,-134,36,-150,2)+cut(44,-120,40,-98,2,2)+cut(6,-60,2,-34,1.4))
    f.add('g1','M-6 0C-7-10-9-16-12-22-4-14 6-14 10-18 8-12 7-6 6 0Z')
def arrow(f,x,y,a,L,w,c=GG,seed=1,bend=8):
    """arum leaf: two lobes at the back, a long point, veins that run out to the edge"""
    sp=spine(0,0,0,L,0,24); r=random.Random(seed)
    l=[(0,0),(-w*.18,L*.1),(-w*.40,L*.20),(-w*.5,L*.06),(-w*.5,-L*.14),(-w*.37,-L*.42),(-w*.17,-L*.72),(0,-L)]
    rr=[(-px,py) for px,py in l]
    wob=lambda p,s:[(px*(1+.05*math.sin(i*2.1+s)),py) for i,(px,py) in enumerate(p)]
    l=wob(l,seed); rr=wob(rr,seed+2)
    t=math.radians(a); B=lambda p:[(x+(px+bend*(py/L)**2)*math.cos(t)-py*math.sin(t),y+(px+bend*(py/L)**2)*math.sin(t)+py*math.cos(t)) for px,py in p]
    f.add(c[0],smooth(B(l))+smooth_join(B([l[-1]])[0],B(rr[::-1]))+'Z')
    f.add(c[1],smooth(B([(0,0),(0,-L*.33),(0,-L*.66),(0,-L)]))+smooth_join(B([(0,-L)])[0],B(rr[::-1]))+'Z')
    d=''
    for s in(-1,1):
        for y0,tx,ty in((0,-.36,.13),(-.03,-.42,-.02),(-.14,-.40,-.2),(-.28,-.33,-.38),(-.42,-.25,-.55),(-.57,-.17,-.7)):
            p,q=B([(0,y0*L)])[0],B([(s*-tx*w*.95,ty*L)])[0]; d+=cut(p[0]+(q[0]-p[0])*.08,p[1]+(q[1]-p[1])*.08,q[0],q[1],2,-s*w*.045)
    p=B([(-.9,2),(0,-L*.92),(1.4,2)]); f.add(c[2],d+poly(p))
@fig((-130,-210,260,260))
def arumleaf(f):
    stem(f,-10,60,0,2,8,7,6,'g2','gc'); arrow(f,0,0,14,170,130,GG,3)
# ----------------------------------------------------------------------- lavender
def lav(f,x,y,a,L,s,r,c=('v1','v2','pc')):
    """one stalk: buds in whorls close together, a loose one lower down"""
    sp=spine(x,y,a,L,a*.4,24); f.add('s2l',poly([(p[0]-1*math.cos(p[2]),p[1]) for p in sp[::6]]+[(p[0]+1*math.cos(p[2]),p[1]) for p in sp[::-6]]))
    for k,t in enumerate((.56,.69,.79,.88)):
        px,py,an=sp[int(24*t)]; w=(8.4-.9*k)*s
        for sd in(1,-1): leaf(f,px-sd*math.cos(an),py,math.degrees(an)+sd*46,w*1.7,w*1.15,-sd*24,'lance',(c[0] if sd<0 else c[1],'',''),0,1,3,rib=0)
        leaf(f,px,py+1,math.degrees(an),w*1.45,w*.9,0,'lance',(c[0],c[1],''),0,1,3,rib=0)
    px,py,an=sp[24]; leaf(f,px,py+7*s,math.degrees(an),13*s,6*s,0,'lance',(c[0],c[1],''),0,1,3,rib=0)
@fig((-100,-180,200,200))
def lavender(f):
    r=random.Random(11)
    for i in range(17):
        a=-64+i*8+r.uniform(-3,3); blade(f,a*.4,4,a,r.uniform(56,80),7,a*.3,(('s3','','') if i%2 else ('s2','s3','')),3,cuts=0)
    st=[(-52,112),(-41,132),(-31,146),(-20,152),(-10,164),(2,170),(13,160),(24,152),(35,140),(47,126),(-15,116),(9,122)]
    for a,L in st: lav(f,a*.45,0,a*.72+r.uniform(-2,2),L*r.uniform(.94,1.04),1.05,r)
    for i in range(12):
        a=-62+i*11.2+r.uniform(-4,4); blade(f,a*.42,6,a,r.uniform(36,56),7,a*.4,(('s1','s2','') if i%3 else ('s2','s3','')),3,cuts=0)
# --------------------------------------------------------------------------- fern
@fig((-170,-190,340,220))
def fern(f):
    def frond(x,y,a,L,bend,c,k=13):
        sp=spine(x,y,a,L,bend,48,1.6)
        for s in(-1,1):
            for i in range(k):
                t=.16+.8*(i/(k-1))**.92; px,py,an=sp[int(48*t)]; ln=L*.27*(math.sin(math.pi*(t*.80+.16))**.9)*(1-.35*t)
                leaf(f,px,py,math.degrees(an)+s*(72-34*t),ln,L*.062*(1-.45*t),-s*22,'blade',(c[0] if s<0 else c[1],'',''),0,1,3,rib=0)
        px,py,an=sp[46]; leaf(f,px,py,math.degrees(an),L*.09,3,bend*.1,'blade',(c[0],'',''),0,1,3,rib=0)
        f.add(c[2],poly([(p[0]-1.5*(1-i/50)*math.cos(p[2]),p[1]-1.5*(1-i/50)*math.sin(p[2])) for i,p in list(enumerate(sp))[::8]]+[(p[0]+1.5*(1-i/50)*math.cos(p[2]),p[1]+1.5*(1-i/50)*math.sin(p[2])) for i,p in list(enumerate(sp))[::-8]]))
    for a,L,b,c in ((-22,186,-46,('d1','d2','g2')),(24,190,50,('d1','d2','g2')),(-48,170,-58,('g2','g3','gc')),(50,168,58,('g2','g3','gc')),(2,196,26,('g2','g3','gc')),(-30,130,-66,('g1','g2','gc')),(32,136,66,('g1','g2','gc'))): frond(0,20,a,L,b,c)
# ------------------------------------------------------------ the climbing moonflower
def heart(f,x,y,a,s,c=GG,seed=1):
    t=math.radians(a); u=lambda p:(x+s*(p[0]*math.cos(t)-p[1]*math.sin(t)),y+s*(p[0]*math.sin(t)+p[1]*math.cos(t)))
    U=lambda ps:[u(p) for p in ps]
    l=[(0,0),(-9,6),(-20,4),(-25,-8),(-21,-24),(-10,-38),(1,-52)]; rr=[(1,-52),(12,-37),(22,-22),(25,-7),(19,5),(9,7),(0,0)]
    f.add(c[0],smooth(U(l))+smooth_join(u(l[-1]),U(rr))+'Z').add(c[1],f'M{nums(u((0,0)))}L{nums(u((1,-52)))}'+smooth_join(u(l[-1]),U(rr))+'Z')
    d=poly(U([(-.8,0),(1,-47),(1,0)]))
    for s_ in(-1,1):
        for y0,tx,ty in((-2,17,-2),(-8,19,-15),(-18,14,-29)): p,q=u((0,y0)),u((s_*tx,ty)); d+=cut(*p,*q,1.5*s,-s_*1.5*s)
    f.add(c[2],d)
def moonflower(f,x,y,s,rot=0,sq=1):
    """a round white trumpet with a star in it"""
    pts=[]
    for k in range(10):
        a=k*math.pi/5+rot; R=s*(30 if k%2==0 else 27.4); pts.append((x+R*math.cos(a),y+sq*R*math.sin(a)))
    f.add('w1',smooth(pts,True,.2)+'Z')
    f.add('w2',''.join(cut(x+s*3*math.cos(a),y+sq*s*3*math.sin(a),x+s*27*math.cos(a),y+sq*s*27*math.sin(a),s*5.4) for a in[k*2*math.pi/5+rot for k in range(5)]))
    f.add('w3',''.join(cut(x+s*26*math.cos(a),y+sq*s*26*math.sin(a),x+s*17*math.cos(a),y+sq*s*17*math.sin(a),s*1.5) for a in[k*2*math.pi/10+rot+.16 for k in range(10)]))
    f.add('y1',f'M{n(x-3.4*s)} {n(y)}a{n(3.4*s)} {n(3.4*s*sq)} 0 1 0 {n(6.8*s)} 0a{n(3.4*s)} {n(3.4*s*sq)} 0 1 0 {n(-6.8*s)} 0Z')
@fig((-120,-120,240,240))
def moonvine(f):
    stem(f,-110,-60,100,40,3,2.4,30,'d1','gc')
    for x,y,a,s in((-80,-48,-60,1.2),(-40,-20,10,1.3),(-20,10,150,1.4),(40,-10,20,1.5),(70,40,120,1.2),(10,70,170,1.1)): heart(f,x,y,a,s,GG if x<30 else ('g2','g3','g1'))
    moonflower(f,0,-10,1.3,.3); moonflower(f,64,14,1,.8,.8)
# -------------------------------------------------------------------------- lemons
def lemon(f,x,y,s,a=0):
    t=math.radians(a); u=lambda *p:nums([v for z in range(0,len(p),2) for v in (x+s*(p[z]*math.cos(t)-p[z+1]*math.sin(t)),y+s*(p[z]*math.sin(t)+p[z+1]*math.cos(t)))])
    f.add('y1',f'M{u(-3,-22)}C{u(-20,-18,-22,8,-12,18)}C{u(-6,24,-3,24,0,30)}C{u(4,25,8,23,13,17)}C{u(22,6,20,-18,4,-22)}Z')
    f.add('y2',f'M{u(4,-22)}C{u(20,-18,22,6,13,17)}C{u(8,23,4,25,0,30)}C{u(0,26,-4,24,-6,22)}C{u(12,16,16,-6,4,-22)}Z')
    f.add('yc',f'M{u(-13,-6)}C{u(-13,-14,-9,-18,-6,-18)}C{u(-10,-12,-11,-4,-10,4)}C{u(-12,2,-13,-2,-13,-6)}Z')
@fig((-150,-290,300,330))
def lemontree(f):
    pot_(f,0,30,1.25)
    stem(f,0,-22,-4,-130,13,8,-5,'t1','tc'); stem(f,-2,-100,-44,-160,7,4,4,'t1'); stem(f,-2,-108,42,-164,7,4,-4,'t2')
    r=random.Random(4); cx,cy=0,-190
    f.add('d2',smooth([(cx+(92+9*math.sin(5*a+1))*math.cos(a),cy+(74+7*math.sin(4*a))*math.sin(a)) for a in[i*math.pi/9 for i in range(18)]],True)+'Z')
    L=[]
    for ring,k,sz in((1.0,22,44),(.72,17,44),(.42,10,42),(.12,4,40)):
        for i in range(k):
            a=i*2*math.pi/k+ring*3+r.uniform(-.12,.12); x=cx+88*ring*math.cos(a); y=cy+70*ring*math.sin(a); L.append((x,y,math.degrees(math.atan2(x-cx,-(y-cy)*1.1-20))+r.uniform(-30,30),sz*r.uniform(.85,1.1)))
    for i,(x,y,a,s) in enumerate(L):
        lit=(-(x-cx)*.7-(y-cy))/90+r.uniform(-.35,.35); c=LG if lit>.45 else GG if lit>-.35 else ('d1','d3','g1')
        leaf(f,x-math.sin(math.radians(a))*s*.4,y+math.cos(math.radians(a))*s*.4,a,s,s*.46,r.uniform(-16,16),'ovate',c,2 if lit>-.35 else 0,1,4,vw=1.5,rib=1.5)
        if i in(9,15,24,29,36,42,46,48): lemon(f,x+4,y+16,.86,r.uniform(-14,14))
# --------------------------------------------------------------------------- pots
def pot_(f,x,y,s,band=1):
    q=lambda *p:nums([v for z in range(0,len(p),2) for v in (x+s*p[z],y+s*p[z+1])])
    f.add('c3',f'M{q(-29,-44)}L{q(29,-44)}L{q(26,-36)}L{q(-26,-36)}Z')
    f.add('c1',f'M{q(-27,-34)}L{q(-19,0)}Q{q(0,5,19,0)}L{q(27,-34)}Z').add('c2',f'M{q(6,-34)}Q{q(8,-14,5,2.4)}Q{q(13,2,19,0)}L{q(27,-34)}Z')
    f.add('c1',f'M{q(-32,-46)}Q{q(0,-40,32,-46)}L{q(30,-32)}Q{q(0,-26,-30,-32)}Z').add('c2',f'M{q(8,-43)}Q{q(22,-44,32,-46)}L{q(30,-32)}Q{q(20,-30,8,-29.4)}Z')
    f.add('c3',''.join(cut(x+s*a,y+s*(-27+abs(a)*-.05),x+s*a*.82,y+s*-6,1.6*s) for a in(12,16,20,23)))
    f.add('cc',cut(x-s*24,y-s*27,x-s*18,y-s*5,2.4*s)+cut(x-s*19,y-s*26,x-s*15,y-s*12,1.6*s)+cut(x-s*28,y-s*41,x-s*4,y-s*37.5,1.8*s))
@fig((-60,-70,120,90))
def pot(f): pot_(f,0,0,1.2)
# ======================================================================= beasts
D=lambda f,c,*d:[f.add(c,x) for x in d]
@fig((-10,30,280,150))
def tortoise(f):
    # far legs
    D(f,'f3','M58 138C52 150 50 158 48 168L70 168C74 158 78 150 82 142Z','M170 140C176 152 180 160 182 168L204 168C202 156 198 146 192 136Z')
    # tail
    D(f,'f1','M32 134C22 136 16 142 10 150 20 150 30 148 38 144Z')
    # neck and head, stretched out to look
    D(f,'f1','M192 128C206 122 212 108 216 94 220 82 232 76 244 78 256 80 264 90 264 98 262 106 252 108 242 108 236 116 232 134 220 146 208 154 196 150 190 144Z')
    D(f,'f2','M192 134C212 134 224 118 232 104 238 104 246 106 252 104 258 102 262 100 264 98 262 106 252 108 242 108 236 116 232 134 220 146 208 154 196 150 190 144Z')
    D(f,'fc',cut(198,130,212,112,2),cut(203,136,218,118,2),cut(226,86,236,82,2.4))
    D(f,'k','M241 87a4.2 4.2 0 1 0 8.400 0a4.200 4.200 0 1 0-8.400 0Z','M264 98C256 101 250 101 243 99 250 104 258 104 264 98Z'); D(f,'fc','M245 85.500a1.400 1.400 0 1 0 2.800 0a1.400 1.400 0 1 0-2.800 0Z')
    # near legs, like an elephant's
    D(f,'f1','M40 132C32 146 34 158 32 170L60 170C62 158 72 150 80 142Z','M150 142C158 152 160 160 160 171L190 171C190 156 194 146 190 132Z')
    D(f,'f2','M62 140C56 150 50 160 50 170L60 170C62 158 72 150 80 142Z','M176 140C182 150 180 160 180 171L190 171C190 156 194 146 190 132Z')
    D(f,'fc',*[f'M{x} 170C{x} 164 {x+6} 164 {x+6} 170Z' for x in(33,41,49,161,170,179)])
    D(f,'f3',*[cut(x,y,x+7,y+2,2) for x,y in((40,146),(48,152),(38,157),(164,150),(172,156),(166,162))])
    # shell: rim and dome
    D(f,'f2','M22 128C20 138 32 146 56 148 100 152 150 152 184 148 204 145 208 136 200 126Z')
    D(f,'f1','M24 130C22 90 58 48 110 46 162 44 200 84 203 128 206 136 190 138 180 136 130 142 80 142 46 136 34 136 24 136 24 130Z')
    D(f,'f2','M112 46C162 46 200 84 203 128 206 136 190 138 180 136 160 139 140 140 122 140 150 116 150 72 112 46Z')
    # the plates: dark rings with a pale heart, and rays
    plates=[[(84,54),(112,48),(138,54),(132,80),(94,80)],[(44,82),(78,56),(90,82),(76,108),(38,108)],[(96,84),(131,84),(144,110),(114,122),(82,110)],[(142,56),(172,76),(188,106),(150,108),(136,81)],[(34,112),(74,112),(84,134),(50,132),(30,128)],[(80,113),(114,126),(144,114),(146,136),(90,137)],[(150,112),(190,110),(198,130),(174,133),(152,135)]]
    for p in plates:
        cx=sum(q[0] for q in p)/5; cy=sum(q[1] for q in p)/5
        for k,c in((.94,'f3'),(.66,'f1' if cx<125 else 'f2'),(.36,'fc')):
            f.add(c+('p' if c=='f1' else ''),smooth([(cx+(x-cx)*k,cy+(y-cy)*k) for x,y in p],True,.09)+'Z')
        f.add('fc',''.join(cut(cx+(x-cx)*.80,cy+(y-cy)*.80,cx+(x-cx)*.5,cy+(y-cy)*.5,2) for x,y in p))
    D(f,'fc',*[cut(x,y,x+12,y+1,2.4) for x,y in((30,133),(48,139),(68,142))])
    D(f,'f3',*[f'M{x} {y}l3 9' for x,y in()])
@fig((-20,-10,260,220))
def sunbird(f):
    """a double-collared sunbird: slim, a round head, a long bent bill"""
    f.add('n2',limb([(116,112,24),(152,148,18),(186,184,15),(203,202,13)],6)); f.add('n1x',limb([(120,110,18),(155,145,10),(188,180,8),(205,199,7)],6))
    f.add('n3',limb([(104,142,6),(104,158,4.5),(100,172,4.5)],4)+limb([(120,144,6),(121,160,4.5),(118,173,4.5)],4)+limb([(86,171,3.5),(104,174,5),(132,177,3.5)],4))
    body=blob((46,34),(52,20),(66,12),(82,16),(92,30),(100,50),(118,76),(138,106),(146,132),(134,146),(110,146),(82,132),(62,108),(53,80),(53,58))
    f.add('n3','M56 25.500C34 22 6 33-10 62C6 47 28 38.500 56 38.500Z')
    f.add('nc2',body)
    def dress(g):
        g.add('nc3',blob((70,122),(100,134),(130,134),(150,124),(150,152),(100,156),(70,140)))
        g.add('r1x',smooth([(40,64),(66,78),(92,74),(112,64),(116,84),(100,98),(74,102),(44,92)],True)+'Z')
        g.add('b2p',smooth([(40,54),(64,66),(90,64),(108,54),(110,66),(92,75),(64,79),(40,67)],True)+'Z')
        g.add('e1p',smooth([(30,30),(60,0),(100,10),(120,60),(160,110),(156,140),(136,124),(118,96),(100,70),(80,66),(62,68),(40,58)],True)+'Z')
        g.add('e2',smooth([(40,52),(60,60),(80,56),(98,58),(118,84),(140,112),(152,140),(136,124),(118,96),(100,70),(80,66),(62,68),(40,60)],True)+'Z')
        g.add('ec',''.join(cut(x,y,x+dx,y+dy,2.6,1) for x,y,dx,dy in((60,20,14,-3),(74,28,12,7),(66,36,14,5),(86,44,9,13),(102,62,9,14))))
        g.add('r2',''.join(cut(x,y,x+3,y+10,2.4) for x,y in((62,86),(74,87),(86,84))))
    inside(f,'sbd',body,dress)
    f.add('n1',smooth([(92,68),(108,74),(130,98),(150,128),(172,162),(148,150),(122,132),(102,108),(90,86)],True)+'Z')
    f.add('n2',smooth([(172,162),(148,150),(122,132),(102,108),(94,90),(112,110),(136,132),(172,162)])+'Z'); f.add('nc',cut(106,84,136,116,2.2,-2)+cut(110,98,146,134,2.2,-2))
    f.add('n3',dot(66,30,5.2)); f.add('nc',dot(64.5,28.500,1.8))
@fig((-10,-15,280,250))
def guinea(f):
    """helmeted guineafowl: a round back, a small blue head, the bony cap"""
    def toes(x,y): return limb([(x-13,y,4),(x,y-2.500,5),(x+9,y,4)],4)
    f.add('n1p',limb([(112,180,10),(112,204,6),(110,221,5.5)],4)+toes(108,223)+limb([(138,180,10),(140,204,6),(138,221,5.5)],4)+toes(136,223))
    body=blob((46,112),(56,84),(84,66),(124,62),(166,78),(202,110),(238,154),(232,162),(206,162),(178,178),(140,190),(98,188),(64,168),(48,140))
    neck=limb([(82,100,58),(62,70,27),(54,44,18),(52,32,17)],8)
    sil(f,'n1',neck,body)
    def coat(g):
        g.add('n2',smooth([(50,146),(80,166),(124,172),(170,160),(206,136),(250,150),(240,170),(206,162),(178,180),(140,194),(98,192),(56,170)],True)+'Z')
        g.add('n2',limb([(88,104,3),(126,96,7),(168,107,7),(200,130,3)],8))
        d=''
        for j in range(9):
            for i in range(14):
                x=56+i*14+(7 if j%2 else 0)+j*1.500; y=80+j*12.500+(x-110)*.22-abs(x-110)*.04
                if (x<96 and y<108) or y<66+max(0,x-120)*.72+max(0,100-x)*.4 or x>222-max(0,y-150) or y>187-abs(x-126)*.16-max(0,x-170)*.42 or (y>176 and x<80): continue
                d+=dot(x,y,2.7 if x<190 else 2.1)
        g.add('nc',d)
    inside(f,'gfb',body,coat)
    f.add('nc',''.join(cut(47+i*1.100,54+i*6.500,61+i*2.500,51+i*6.500,2) for i in range(4)))
    f.add('f1','M43 20C45 8 49-1 57-5C61 2 62 11 63 20Z')
    f.add('b1',blob((36,28),(42,17),(54,14),(65,21),(67,34),(60,45),(47,46),(38,39)))
    f.add('r1x','M38 24C42 13 58 10 66 21C58 17 46 18 38 24Z'); f.add('r1',blob((41,42),(46,44),(46,53),(41,58),(37,52)))
    f.add('fc','M37 27C28 27 20 32 16 40C25 39 32 40 39 38Z'); f.add('k',dot(49,29,3.600)); f.add('nc',dot(47.900,27.800,1.2))
@fig((-10,-5,110,100))
def chick(f):
    """a guineafowl chick, a striped ball on two legs"""
    f.add('o2',limb([(48,70,4),(48,86,3.6)],2)+limb([(41,89,3),(48,87.500,3.6),(53,89,3)],3)+limb([(62,70,4),(63,86,3.6)],2)+limb([(56,89,3),(63,87.500,3.6),(68,89,3)],3))
    body=blob((28,54),(38,42),(56,40),(74,41),(88,37),(90,50),(80,66),(62,76),(42,74),(30,66)); head=blob((16,28),(20,16),(32,10),(45,14),(51,26),(48,39),(36,46),(23,41))
    sil(f,'u1',body,head)
    def down(g): g.add('u3',smooth([(20,56),(36,60),(54,62),(74,56),(90,60),(70,80),(40,80),(22,70)],True)+'Z')
    inside(f,'chb',body,down)
    f.add('u2p',cut(33,14,50,34,5,-4)+cut(48,46,84,45,4.500,3)+cut(50,55,74,55,3.600,3)); f.add('u3',cut(18,34,40,42,5,3))
    f.add('o1','M18 23L7 28.500 18.500 32Z'); f.add('k',dot(28,26,3)); f.add('nc',dot(27,25,1))
@fig((-10,-10,310,220))
def chameleon(f):
    """on a wall, going nowhere in a hurry"""
    def leg(c,p,dx=1):
        a=[limb(p,6)]; x,y,_=p[-1]; a+=[limb([(x,y-1,8.5),(x-10,y+2,8)],2),limb([(x,y-1,8.5),(x+10,y+2,8)],2)]
        for k in('g2',c+'p'): [f.items.append([k,d,'']) for d in a]
    leg('g3',[(122,104,20),(140,122,12),(132,136,10),(136,147,9)]); leg('g3',[(180,106,22),(166,124,12),(178,137,10),(172,147,9)])
    tail=limb([(206,84,40),(236,106,24),(256,132,16),(262,160,12.5),(250,181,10.5),(230,182,9),(219,168,8),(227,153,7),(240,156,6),(238,167,5)],16)
    body=blob((82,82),(98,58),(126,43),(162,38),(198,48),(224,70),(238,98),(222,116),(180,124),(136,122),(98,112))
    head=blob((14,86),(26,72),(46,54),(66,36),(86,25),(98,30),(100,52),(98,80),(86,100),(62,107),(36,104),(18,97))
    crest=''.join(dot(x,y,5) for x,y in((112,50),(123,45),(135,42),(148,40),(161,39),(174,41),(187,45),(199,50),(210,58),(220,68)))
    for c in('g1','g1p'): [f.items.append([c,d,'']) for d in(*['M'+q+'Z' for q in crest[1:-1].split('ZM')],tail,body,head)]
    f.add('g2p',smooth([(100,108),(136,114),(180,114),(222,106),(238,100),(222,116),(180,124),(136,122),(98,112)],True)+'Z'); 
    f.add('g2p',smooth([(18,91),(40,95),(66,92),(90,80),(86,100),(62,107),(36,104),(20,98)])+'Z')
    f.add('yc',smooth([(104,84),(124,72),(152,67),(184,70),(212,82),(222,92),(196,88),(160,86),(126,90)],True,.15)+'Z')
    f.add('g2p',''.join(cut(x,52+abs(x-160)*.14,x-5,64+abs(x-160)*.1,2.6) for x in range(122,206,14))+''.join(cut(x,97,x-4,109,2.4) for x in range(122,214,15)))
    f.add('g3p',cut(18,90,72,83,3,5)); f.add('g2p',cut(90,34,72,50,3,-3)+cut(94,48,84,64,3,-2))
    f.add('g2',dot(58,64,13.5)); f.add('yc',dot(57,63.500,8)); f.add('k',dot(55,63.500,4.4)); f.add('nc',dot(53.600,62,1.4))
    leg('g1',[(110,98,24),(96,118,14),(106,136,11.500),(102,150,10)]); f.items[-1:]=f.items[-1:]; leg('g1',[(212,94,28),(196,118,15),(210,137,12),(206,150,10)])
    f.add('g1p',blob((102,92),(116,88),(124,98),(116,110),(104,108))+blob((200,88),(216,84),(228,94),(220,110),(204,110)))
@fig((-10,25,240,155))
def hedgehog(f):
    """a round back, a pointed nose, a good temper"""
    f.add('u1',limb([(66,146,18),(64,166,13),(72,170,10)],4)+limb([(140,144,17),(142,166,12),(150,170,10)],4))
    f.add('u3',blob((128,96),(152,92),(176,104),(196,121),(212,131),(206,140),(186,148),(160,157),(130,154))); 
    f.add('u1p',smooth([(136,148),(164,146),(190,140),(208,135),(204,141),(186,148),(160,157),(130,156)],True,.15)+'Z')
    back=[(20,140),(20,110),(34,80),(62,57),(96,49),(128,56),(150,76),(156,98),(148,124),(134,148),(104,161),(60,162),(30,155)]
    tips=[]
    B=[]
    for i in range(23):
        a=math.radians(158+i*(196/22)); B.append((90+72*math.cos(a)+(0 if math.cos(a)<0 else -8*math.cos(a)),112+62*math.sin(a),i))
    for x,y,i in B:
        a=math.atan2(y-112,x-90)-.5; tips.append(spike(x,y,a,13 if i%2 else 10.5,12))
    d=blob(*[(90+(x-90)*1.06,112+(y-112)*1.06) for x,y,i in B[::2]],(150,122),(134,148),(104,161),(60,162),(30,155))
    for k in('u2','u2p'): [f.items.append([k,q,'']) for q in(*tips,d)]
    e=''; g=''
    for R,m,o in((.84,12,0),(.64,10,.5),(.42,7,0),(.2,4,.5)):
        for i in range(m):
            t=(i+o)/(m-1+o*2); a=math.radians(172+t*192); x=94+70*R*math.cos(a)+4; y=112+60*R*math.sin(a)+(8 if R<.5 else 4); dr=math.atan2(math.sin(a)*.8-.25,math.cos(a)-.85)
            e+=cut(x,y,x+15*math.cos(dr),y+15*math.sin(dr),4)
    for x,y in((44,140),(66,146),(88,149),(110,145),(54,126),(78,132),(102,132),(124,130)): e+=cut(x,y,x-14,y-4,3.600)
    f.add('u3',e)
    f.add('u1',blob((134,104),(132,92),(142,85),(152,91),(150,103),(142,108))); f.add('p1p',blob((138,101),(137,93),(143,89.500),(148,94),(146,101)))
    f.add('k',dot(209,130,6)+dot(177,120,4)); f.add('nc',dot(175.700,118.600,1.4)+dot(207,128,1.5)); f.add('u2p',cut(200,141,182,139,2,-3))
@fig((-10,0,230,185))
def frog(f):
    """seated, looking up"""
    sil(f,'g3',limb([(58,150,30),(40,164,16),(30,168,12)],4))
    body=blob((28,136),(34,100),(62,72),(98,52),(112,34),(132,30),(152,34),(176,46),(192,60),(190,72),(176,82),(162,96),(156,122),(146,148),(126,163),(84,167),(44,164))
    f.add('g1',body); 
    def front(g): g.add('fc',smooth([(196,66),(172,76),(146,88),(134,108),(132,134),(118,170),(170,170),(210,90)],True,.12)+'Z'); g.add('g2p',smooth([(20,150),(60,158),(100,157),(116,154),(112,175),(20,175)])+'Z')
    inside(f,'frb',body,front)
    f.add('g3p',cut(191,64,134,76,3.600,5)); f.add('g2',dot(124,46,16)); f.add('y1',dot(125,45,10.800)); f.add('k',smooth([(117.5,45),(120,42),(125,41),(130,42),(132.5,45),(130,48),(125,49),(120,48)],True)+'Z'); f.add('nc',dot(129,42,2.200))
    arm=limb([(130,112,24),(122,136,15),(122,154,11),(124,164,10)],6)
    sil(f,'g2',limb([(124,164,9),(110,171,7)],2),limb([(124,164,9),(126,173,7)],2),limb([(124,164,9),(140,170,7)],2),arm)
    sil(f,'g2',blob((30,148),(32,124),(50,108),(74,108),(92,122),(92,140),(76,154),(54,162),(36,160)),limb([(46,162,15),(76,168,11),(104,169,9)],4))
    f.add('gc',cut(40,128,70,116,3,-4)+cut(39,140,58,130,2.500,-2)+cut(58,84,92,64,3.500,-3)+cut(46,100,72,82,3,-3)+cut(150,42,172,52,3,-2))
    f.add('g3p',dot(76,92,4)+dot(92,78,3)+dot(58,100,3)+dot(96,98,3.500)+dot(106,82,2.500))
# ================================================================ things that stand in the garden
class Cam:
    """a small camera, so that benches and glasshouses stand right: metres in, picture units out"""
    def __init__(s,turn,eye,dist,zoom,tx=0,ty=0): s.c,s.s=math.cos(math.radians(turn)),math.sin(math.radians(turn)); s.eye,s.dist,s.zoom,s.tx,s.ty=eye,dist,zoom,tx,ty
    def __call__(s,x,y,z):
        X=x*s.c+z*s.s; Z=-x*s.s+z*s.c+s.dist; k=s.zoom/Z; return (s.tx+X*k,s.ty-(y-s.eye)*k)
def box(f,cam,x0,y0,z0,x1,y1,z1,c,side=1):
    """top, front (z0) and one side of a beam"""
    q=lambda *p:poly([cam(*v) for v in p])
    if y1<cam.eye: f.add(c[0],q((x0,y1,z0),(x1,y1,z0),(x1,y1,z1),(x0,y1,z1)))
    xs=x1 if side>0 else x0
    f.add(c[2],q((xs,y0,z0),(xs,y1,z0),(xs,y1,z1),(xs,y0,z1)))
    f.add(c[1],q((x0,y0,z0),(x1,y0,z0),(x1,y1,z0),(x0,y1,z0)))
def openbook(f,x,y,s=1):
    q=lambda d:f'<g transform="translate({n(x)} {n(y)})scale({s})">{d}</g>'
    b=Fig()
    D(b,'r2','M-46 6C-30-2-10 0 0 6 10 0 30-2 46 6L44 11C28 5 10 6 0 12-10 6-28 5-44 11Z')
    D(b,'w1','M-43 4C-38-8-32-14-26-16-14-18-4-14 0-8 4-14 14-18 26-16 32-14 38-8 43 4 28-3 10-2 0 5-10-2-28-3-43 4Z')
    D(b,'w2','M0-8C4-14 14-18 26-16 32-14 38-8 43 4 28-3 10-2 0 5Z'); D(b,'w3',cut(-26,-11,-6,-7,1.6,-2),cut(-30,-6,-7,-2,1.6,-2),cut(7,-7,26,-11,1.6,-2),cut(7,-2,30,-6,1.6,-2)); D(b,'p2','M-3-6C-2 2-3 10-8 20L-5 18-3 22C2 12 2 4 1-6Z')
    f.raw(q(b.body()))
@fig((-190,-150,380,210))
def bench(f):
    cam=Cam(24,1.25,4.4,760,0,-80); W=('t1','t1','t3'); B=('t2','t2','t3')
    w=.78
    # back legs, then the back with its slats
    for x in(-w,w-.07): box(f,cam,x,0,.46,x+.07,.98,.53,B,1)
    for y in(.86,.60): box(f,cam,-w,y,.45,w,y+.10,.49,W,1)
    for i in range(9): 
        x=-w+.12+i*.166; box(f,cam,x,.70,.465,x+.075,.86,.485,B,1)
    # seat: four planks, far to near
    for z in(.36,.24,.12,.0): box(f,cam,-w,.42,z,w,.455,z+.105,W,1)
    box(f,cam,-w,.34,.01,w,.42,.03,B,1)
    # arms and front legs
    for x in(-w,w-.07):
        box(f,cam,x,0,.0,x+.07,.66,.07,B,1); box(f,cam,x-.015,.66,-.03,x+.085,.70,.5,W,1)
    q=[]
    for i in range(7):
        a=cam(-w+.05+i*.22,.90,.45); b=cam(-w+.2+i*.22,.90,.45); q.append(cut(*a,*b,1.8))
    f.add('tc',''.join(q)+''.join(cut(*cam(-w+.1+i*.4,.456,.05+.12*(i%4)),*cam(-w+.42+i*.4,.456,.05+.12*(i%4)),1.8) for i in range(4)))
    x,y=cam(.34,.47,.18); openbook(f,x,y,1.05)
@fig((-190,-300,470,340))
def glasshouse(f,night=0):
    """seen from the corner: brick foot, iron and glass, everything inside stays inside, the door comes down to a step"""
    cam=Cam(38,1.15,8.8,1090,-50,-108); q=lambda *p:poly([cam(*v) for v in p]); W=1.4; H=1.95; R=3.1; Z=4.3; b0=.5
    front=[(-W,b0,0),(W,b0,0),(W,H,0),(0,R,0),(-W,H,0)]; side=[(W,b0,0),(W,H,0),(W,H,Z),(W,b0,Z)]
    # the gravel it stands on, and the way to the door
    f.add('gr',q((-1.75,0,-.32),(1.55,0,-.32),(1.62,0,Z+.1),(-1.75,0,Z)))
    f.add('gs',''.join(cut(*cam(x,0,z),*cam(x+w,0,z),2.2) for x,z,w in((-1.5,-.22,.5),(-.9,-.12,.3),(.9,-.2,.4),(.7,-.1,.5))))
    f.add('l2',q(*front)+q((0,R,0),(W,H,0),(W,H,Z),(0,R,Z))).add('l3',q(*side))
    f.add('l1',q((-W,1.15,0),(W,1.15,0),(W,H,0),(0,R,0),(-W,H,0)))
    # what grows inside
    def inside(pts,g): f.raw(f'<clipPath id="k{len(pts)}"><path d="{q(*pts)}"/></clipPath><g clip-path="url(#k{len(pts)})">{g.body()}</g>')
    g=Fig()
    def fan(x,z,y0,h,k,spread,c,w=.13):
        px,py=cam(x,y0,z); s_=cam(0,0,z)[1]-cam(0,1,z)[1]
        for i in range(k): a=-spread+2*spread*i/(k-1); leaf(g,px,py,a*.5,h*s_*(1-abs(a)/300),w*s_,a*.8,'lance',(c,'',''),0,1,4,rib=0)
    fan(-.98,0,.35,1.25,6,34,'l2k',.22); fan(-1.02,0,.35,.8,5,42,'lk',.14)
    fan(.98,0,.35,.75,6,46,'lk',.14)
    stem(g,*cam(.95,.4,0),*cam(.86,1.5,0),4,3,3,'l2k'); fan(.86,0,1.45,.62,7,96,'l2k',.16)
    # a basket hangs from the ridge
    x,y=cam(0,2.42,0); g.add('lk',f'M{n(x-15)} {n(y)}h30c-1 10-7 15-15 15s-14-5-15-15Z'+cut(x-14,y,x,y-34,1.8)+cut(x+14,y,x,y-34,1.8))
    for a in(-70,-42,42,70,-100,100): leaf(g,x+a*.13,y+2,a,17,7,a*.7,'lance',('lk','',''),0,1,3,rib=0)
    inside(front,g); g=Fig()
    fan(W,.62,.3,1.2,6,50,'l2k',.2); fan(W,1.75,.3,.85,6,62,'lk',.15); fan(W,2.7,.3,1.25,6,40,'l2k',.2); fan(W,3.7,.3,.9,5,50,'lk',.16)
    inside(side,g)
    def bar(p0,p1,w,c): a,b=cam(*p0),cam(*p1); L=math.hypot(b[0]-a[0],b[1]-a[1]); nx,ny=-(b[1]-a[1])/L*w/2,(b[0]-a[0])/L*w/2; f.add(c,poly([(a[0]+nx,a[1]+ny),(b[0]+nx,b[1]+ny),(b[0]-nx,b[1]-ny),(a[0]-nx,a[1]-ny)]))
    roof=lambda x:H+(R-H)*(1-abs(x)/W)
    for i in range(1,8):
        z=Z*i/8; bar((W,b0,z),(W,H,z),2.4,'i2p'); bar((W,H,z),(0,R,z),2.2,'i2p')
    bar((W,1.42,0),(W,1.42,Z),2,'i2p'); bar((W*.5,(H+R)/2,0),(W*.5,(H+R)/2,Z),1.8,'i2p')
    for x in(-.95,-.5,.5,.95): bar((x,b0,0),(x,roof(x),0),2.6,'i1p')
    bar((-W,1.42,0),(W,1.42,0),2.4,'i1p')
    # the brick foot, all the way down
    f.add('c2p',q((W,0,0),(W,b0,0),(W,b0,Z),(W,0,Z))); f.add('c1',q((-W,0,0),(W,0,0),(W,b0,0),(-W,b0,0)))
    d='';e=''
    for row in range(4):
        y=b0*(row+.5)/4
        for i in range(8):
            x=-W+.05+i*.35+(.17 if row%2 else 0)
            if x+.3<W and not(-.62<x+.14<.60): d+=q((x,y-.05,0),(x+.3,y-.05,0),(x+.3,y+.045,0),(x,y+.045,0))
        for i in range(12):
            z=.05+i*.37+(.18 if row%2 else 0)
            if z+.3<Z and (i*7+row*3)%5<3: e+=q((W,y-.05,z),(W,y-.05,z+.31),(W,y+.045,z+.31),(W,y+.045,z))
    f.add('c2p',d).add('c3',e); f.add('q2p',q((-W-.04,b0,-.03),(W+.04,b0,-.03),(W+.04,b0+.07,-.03),(-W-.04,b0+.07,-.03))); f.add('q3p',q((W+.04,b0,-.03),(W+.04,b0,Z),(W+.04,b0+.07,Z),(W+.04,b0+.07,-.03)))
    # door: its frame, four panes, a wooden panel below, and a stone step
    f.add('i2',q((-.52,.02,-.02),(.52,.02,-.02),(.52,2.04,-.02),(-.52,2.04,-.02)))
    pn=lambda x0,y0,x1,y1:q((x0,y0,-.02),(x1,y0,-.02),(x1,y1,-.02),(x0,y1,-.02))
    f.add('l1',pn(-.38,.86,-.04,1.36)+pn(.04,.86,.38,1.36)+pn(-.38,1.44,-.04,1.9)+pn(.04,1.44,.38,1.9))
    f.add('i1',pn(-.38,.16,.38,.74)); f.add('i2p',pn(-.30,.24,.30,.66)); f.add('ic',pn(-.46,.06,-.43,1.98)+pn(.40,.98,.46,1.1))
    box(f,cam,-.66,0,-.36,.66,.10,0,('q1','q2p','q3p'),1)
    for p0,p1,w,c in(((W,H,-.05),(W,H,Z+.05),5,'i2p'),((0,R,Z),(W,H,Z),3.4,'i2p'),((W,b0,Z),(W,H,Z),3.4,'i2p'),((-W,b0,0),(-W,H,0),5,'i1p'),((W,b0,0),(W,H,0),5.5,'i1p'),((-W-.07,H-.055,0),(0,R+.02,0),6.5,'i1p'),((W+.07,H-.055,0),(0,R+.02,0),6.5,'i1p'),((0,R,0),(0,R,Z),5,'i1p')): bar(p0,p1,w,c)
    f.add('i1p',''.join(q((0,R,.46+i*.42),(0,R+.13,.33+i*.42),(0,R,.2+i*.42)) for i in range(9)))
    x,y=cam(0,R,0); f.add('i1p',f'M{n(x-3)} {n(y)}L{n(x-1)} {n(y-14)}a5 5 0 1 1 2 0L{n(x)} {n(y-34)}L{n(x+3)} {n(y)}Z')
    if not night: pass
@fig((-90,-110,200,140))
def can(f):
    """a watering can of zinc"""
    D(f,'i1','M-42-54C-84-70-92-2-44-2L-44-9C-78-10-74-58-42-45Z')
    D(f,'i2','M30-26C48-32 58-52 70-80L78-76C70-46 58-16 32-8Z'); D(f,'ic',cut(40,-29,70,-74,2.4,5))
    D(f,'i1','M62-86L92-72 88-64 60-78Z'); D(f,'i3','M64-86C74-92 90-84 92-72Z')
    D(f,'i1','M-42-58L-46 2C-30 10 18 10 34 2L30-58Z'); D(f,'i2p','M4-55L6 7.500C18 7 28 5 34 2L30-58Z')
    D(f,'i2','M-42-58C-30-50 18-50 30-58 18-66-30-66-42-58Z'); D(f,'i3','M-36-58C-24-53 12-53 24-58 12-63-24-63-36-58Z')
    D(f,'i2','M-34-62C-30-104 18-104 24-62L17-61C12-94-22-94-27-61Z')
    D(f,'ic',cut(-36,-48,-39,-4,3.600),cut(-28,-46,-30,-10,2.400),cut(-24,-84,-2,-92,2.400,-4)); D(f,'i3',cut(12,-44,14,2,2),cut(18,-45,21,0,2),cut(24,-47,28,-2,2),'M-44-34C-30-28 18-28 32-34L32-31C18-25-30-25-44-31Z')
@fig((-110,-170,220,190))
def birdbath(f):
    D(f,'q2','M-40 10C-40 0-30-4-22-8L22-8C30-4 40 0 40 10 20 16-20 16-40 10Z')
    D(f,'q1','M-18-8C-12-30-8-50-16-84L16-84C8-50 12-30 18-8 8-3-8-3-18-8Z'); D(f,'q3p','M4-84L16-84C8-50 12-30 18-8 12-5 8-4 4-4 6-30 0-56 4-84Z')
    D(f,'q1','M-78-122C-70-98-40-84 0-82 40-84 70-98 78-122Z'); D(f,'q2p','M78-122C70-98 40-84 0-82 24-90 44-104 48-122Z')
    D(f,'q1','M-84-124C-84-136-46-143 0-143 46-143 84-136 84-124 84-112 46-107 0-107-46-107-84-112-84-124Z'); D(f,'q3p','M-72-125C-72-133-40-138 0-138 40-138 72-133 72-125 72-117 40-113 0-113-40-113-72-117-72-125Z')
    D(f,'z1','M-68-122C-60-129-32-132 0-132 32-132 60-129 68-122 58-116 34-113 0-113-34-113-58-116-68-122Z'); D(f,'zc',cut(-50,-122,-18,-124,2.400),cut(-30,-118,16,-118,2),cut(14,-126,46,-123,2.200))
    D(f,'q3p',*[cut(x,-98,x-5,-88,2.200) for x in(30,40,50)],cut(-6,-70,-3,-20,2.400),cut(5,-76,3,-18,2.400)); D(f,'mc',cut(-62,-108,-36,-94,3),cut(-13,-78,-9,-34,2.600))
    D(f,'q3p','M-40 10C-20 16 20 16 40 10L40 13C20 20-20 20-40 13Z')
@fig((-150,-260,300,300))
def gate(f,night=0):
    """an arch in the old wall, its door ajar, more garden beyond"""
    q=lambda *p:poly(p)
    # what is seen through it
    D(f,'l2','M-62 20V-140C-62-184-34-206 0-206 34-206 62-184 62-140V20Z')
    D(f,'l1','M-62-60V-140C-62-184-34-206 0-206 34-206 62-184 62-140V-60C30-72-20-50-62-60Z')
    D(f,'l3','M-62-40C-50-78-38-70-30-88-18-74-10-90 2-78 16-96 28-74 36-84 46-74 54-64 62-70V20H-62Z')
    D(f,'l1','M-34 20C-20-4-2-16-4-30-6-40-14-44-12-52L-2-52C6-44 8-36 12-28 18-12 34 0 44 20Z')
    g=Fig()
    for cx,s,k in((-50,1,6),(50,-1,5)):
        for i in range(k): a=(-14 if s>0 else -50)+i*64/(k-1); leaf(g,cx+a*.12,20,a*.62,98-abs(a)*.75,13,a*.8,'lance',('lk','',''),0,1,4,rib=0)
    for x,y in((-24,2),(26,-4),(-20,-26)):
        for a in(-60,-25,10,45): leaf(g,x,y+16,a,26,7,a*.4,'lance',('lk','',''),0,1,3,rib=0)
    f.put(g)
    # stone arch
    f.add('m3','M-62 20V-140C-62-184-34-206 0-206 34-206 62-184 62-140V20H74V-140C74-196 40-220 0-220-40-220-74-196-74-140V20Z')
    d='';e=''
    for i in range(11):
        a0,a1=math.pi+i*math.pi/11+.02,math.pi+(i+1)*math.pi/11-.02
        p=lambda a,R1,R2:(R1*math.cos(a),-140+R2*math.sin(a))
        s=q(p(a0,64,68),p(a0,90,96),p(a1,90,96),p(a1,64,68)); 
        f.add('m1',s)
    for sx in(-1,1):
        for i,(y0,y1) in enumerate(((-138,-106),(-104,-66),(-64,-32),(-30,18))): w=94 if i%2 else 88; f.add('m1',q((sx*64,y0),(sx*w,y0),(sx*w,y1),(sx*64,y1)))
    D(f,'m2p',*[cut(66,y,66,y+22,7) for y in(-132,-98,-58,-24)]); D(f,'m3',*[cut(x,y,x+dx,y+dy,2.200) for x,y,dx,dy in((-84,-126,14,2),(-86,-92,16,-2),(-82,-50,12,2),(-88,-12,18,2),(72,-120,12,2),(74,-84,14,-1),(72,-48,10,1),(74,-6,14,2),(-60,-196,8,-6),(-14,-226,12,0),(34,-216,10,6),(66,-176,5,9))]); D(f,'mc',*[cut(x,y,x+dx,y+dy,2.200) for x,y,dx,dy in((-87,-134,14,0),(-91,-101,18,0),(-87,-61,14,0),(-91,-27,16,0),(-80,-178,6,-9),(-42,-222,10,-4))])
    # the door, swung in: planks, narrower because it is turned away
    D(f,'t1','M62 20V-140C62-168 52-186 40-196L36-190C28-180 24-168 24-150V6Z'); D(f,'t2p','M36-190C28-180 24-168 24-150V6L33 9V-184Z')
    D(f,'t3',cut(42,-186,42,12,2),cut(51,-178,51,16,2),cut(33,-180,33,8,1.800)); D(f,'i3',q((24,-120),(62,-128),(62,-118),(24,-112)),q((24,-30),(62,-28),(62,-18),(24,-22))); D(f,'yc','M28-70a3.500 3.500 0 1 0 7 0a3.500 3.500 0 1 0-7 0Z')
@fig((-40,-70,80,120))
def lamp(f):
    D(f,'i2','M-3-62H3V-44H-3Z','M-14-30C-14-42-6-48 0-48 6-48 14-42 14-30Z'); D(f,'l1','M-12-30H12L9 8H-9Z'); D(f,'l2','M2-30H12L9 8H2Z'); D(f,'i3','M-15-31H15V-27H-15Z','M-11 6H11V11H-11Z',cut(-11,-28,-8,8,2.600),cut(11,-28,8,8,2.600),'M-1-28H1V7H-1Z'); D(f,'f0','M0-20C5-12 5-4 0 2-5-4-5-12 0-20Z')

# ============================================================================ low growth and small creatures
@fig((-70,-70,140,90))
def tuft(f):
    for i,(a,L) in enumerate(((-72,58),(66,60),(-50,64),(48,66),(-28,66),(24,68),(-6,60),(-60,40),(56,42),(-16,46),(34,44))): blade(f,a*.12,6,a*.5,L,8.500,a*.95,('g3','d2','') if i<4 else GG if i<7 else ('g1','g2','gc') if a<0 else GG,4)
@fig((-80,-60,160,100))
def hearts(f):
    D(f,'d3','M-24-14L22-14 26 14 0 22-24 14Z')
    for x,y,a,s,c in ((-46,-10,-64,.9,('g3','d2','g2')),(44,-12,60,.95,('g3','d2','g2')),(-20,-18,-22,.95,GG),(22,-20,24,.95,('g2','g3','g1')),(-34,10,-112,1.0,GG),(38,10,116,1.0,('g2','g3','g1')),(2,4,176,1.05,LG),(-14,8,-150,.9,GG),(20,8,146,.9,GG)): heart(f,x*.55,y*.6,a,s,c)
@fig((-80,-60,160,90))
def daisies(f):
    """felicia: small blue daisies with a yellow eye"""
    for i in range(13):
        a=-84+i*14; leaf(f,a*.3,10,a*.95,34+10*math.sin(i*2),8,a*.3,'lance',GG if i%2 else ('g3','d2',''),0,1,3,rib=1)
    for x,y,s in((-42,-14,1),(-12,-30,1.1),(24,-24,1),(50,-6,.9),(4,-4,1.05),(-26,8,.85),(32,6,.9)):
        stem(f,x*.4,14,x,y,2,1.6,x*.08,'g3')
    for x,y,s in((-42,-14,1),(24,-24,1),(-12,-30,1.1),(50,-6,.9),(4,-4,1.05),(-26,8,.85),(32,6,.9)):
        for k in range(9): 
            t=k*360/9; leaf(f,x,y,t,14*s,5.600*s,0,'lance',('a1' if 90<t<330 or 1 else 'a2','',''),0,1,3,rib=0)
        f.add('y1',f'M{n(x-3.6*s)} {n(y)}a{n(3.6*s)} {n(3.6*s)} 0 1 0 {n(7.2*s)} 0a{n(3.6*s)} {n(3.6*s)} 0 1 0 {n(-7.2*s)} 0Z')
@fig((-60,-60,120,90))
def rosette(f):
    """a houseleek"""
    for ring,k,L,c in((0,11,40,('s2','s3','sc')),(1,9,30,('s1','s2','sc')),(2,6,19,('s1','s2','sc'))):
        for i in range(k):
            a=i*360/k+ring*18; t=math.radians(a); leaf(f,3*math.sin(t),-14-2*math.cos(t),a,L*(1-.34*abs(math.cos(t))),L*.5,0,'spoon',c,0,1,4,rib=1.2)
@fig((-60,-40,120,60))
def stones(f):
    for d,e in(('M-52 10C-56-10-40-24-20-22 0-22 8-8 4 10Z','M-22-22C-2-22 8-8 4 10H-20C-6 0-6-14-22-22Z'),('M0 12C-2-6 12-16 28-14 44-14 54-2 50 12Z','M30-14C46-13 54-2 50 12H26C40 4 40-8 30-14Z')): D(f,'q1',d); D(f,'q3p',e)
    D(f,'mc',cut(-44,-8,-28,-17,3,-2),cut(8,-2,22,-9,2.600,-2)); D(f,'q3p',cut(-40,4,-20,2,2),cut(8,6,22,5,2))
@fig((-60,-45,120,60))
def snail(f):
    D(f,'fc','M-50 10C-40 4-20 6 0 4 20 2 26-6 30-16 34-24 44-24 46-16 48-4 40 8 28 11Z'); D(f,'fc',cut(36,-18,34,-36,3),cut(42,-18,48,-34,3),'M31-37a3 3 0 1 0 6 0a3 3 0 1 0-6 0Z','M45-35a3 3 0 1 0 6 0a3 3 0 1 0-6 0Z')
    D(f,'c1','M-34 6C-44-14-28-38-4-38 18-38 28-18 20-2 16 6 8 8-4 8Z'); D(f,'c3','M-4 6C14 6 20-8 16-20 10-32-10-34-20-22-28-10-20 2-8 0 2-2 4-12-2-16-8-18-14-12-10-8-6-6-4-12-8-12-4-18 4-12 2-6-4 6-24 4-24-12-22-28 2-34 12-20 20-6 10 8-4 6Z')
    D(f,'cc',cut(-30,-14,-18,-32,3,-3))
@fig((-60,-60,120,110))
def moth(f):
    for s in(-1,1):
        m=lambda t:re.sub(r'(-?[\d.]+) (-?[\d.]+)',lambda k:f'{n(s*float(k[1]))} {k[2]}',t)
        D(f,'w2',m('M4 4C 18 8 34 20 30 34 22 44 8 34 2 20Z')); D(f,'w1',m('M3 -4C 14 -26 36 -38 52 -36 54 -18 40 4 22 12 12 12 6 8 3 4Z'))
        D(f,'w3',m('M26 -14C 30 -20 38 -20 38 -14 36 -8 28 -8 26 -14Z')); D(f,'w3',cut(s*6,-6,s*46,-32,2,s*3),cut(s*8,2,s*40,-4,2),cut(s*6,12,s*24,32,2))
        D(f,'fc',cut(s*1.500,-14,s*14,-34,2,s*4))
    D(f,'fc','M-4-14C-6-4-5 18 0 28 5 18 6-4 4-14 2-18-2-18-4-14Z'); D(f,'f2',cut(-4,-2,4,-2,2),cut(-4,6,4,6,2),cut(-3,14,3,14,2))

@fig((-90,-120,180,150))
def seedling(f):
    """something has come up; the label beside it is still empty"""
    pot_(f,0,20,1.25)
    stem(f,-2,-36,2,-84,4,3.400,5,'g2','gc'); leaf(f,2,-82,-62,46,25,-18,'ovate',LG,3,1,6,vw=1.6); leaf(f,2,-82,58,48,26,18,'ovate',('g2','g3','gc'),3,1,6,vw=1.6); leaf(f,2,-82,-4,22,10,6,'ovate',('g1','g2',''),0,1,4)
    f.raw(T(tagbody(),27,-40,.8,9))
@fig((-260,-60,300,240))
def lemonbough(f):
    """a bough of the lemon tree that hangs in from the right"""
    stem(f,34,-34,-120,34,9,4,16,'t1','tc'); stem(f,-40,14,-70,86,5,3,8,'t1'); stem(f,-118,33,-214,44,4,2.200,-14,'t1'); stem(f,-20,-6,-110,-26,4,2,8,'t1')
    L=[(-20,2,-150,62),(-48,18,-100,58),(-66,34,-40,54),(-84,32,170,60),(-112,34,-66,60),(-134,40,-160,60),(-160,40,-54,56),(-178,42,-120,58),(-206,43,-92,60),(-200,44,-140,46),(-64,60,-130,56),(-68,74,150,50),(-70,86,-170,56),(-54,46,120,50),(-60,-18,-120,50),(-96,-24,-80,56),(-108,-26,-120,50),(0,-10,170,60),(-30,8,150,56),(14,-26,-170,60)]
    for i,(x,y,a,s) in enumerate(L):
        c=(('g3','d2','g2'),GG,LG,GG,('g2','g3','g1'))[i%5]; leaf(f,x,y,a,s,s*.44,(-1)**i*16,'ovate',c,3,1 if i%2 else -1,6,vw=1.6,rib=1.6)
        if i==9:
            for lx,ly,q,t in((-92,70,1.05,-8),(-40,56,.95,10),(-158,78,.95,4)): stem(f,lx+2,ly-46,lx,ly-20,3,2,3,'d1'); lemon(f,lx,ly,q,t)
    for x,y,s in((-122,54,1),(-14,30,.9)):
        for k in range(5): leaf(f,x,y,k*72+20,17*s,9*s,0,'ovate',('w1','w2',''),0,1,4,rib=0)
        f.add('y1',f'M{x-3} {y}a3 3 0 1 0 6 0a3 3 0 1 0-6 0Z')

D=lambda f,c,*d:[f.add(c,x) for x in d]
# ====================================================================== round two
@fig((-70,-160,170,175))
def catsit(f):
    """from behind, looking at the light: head, nape, back and tail are one line"""
    H=lambda *p:rot(p,-6,0,-100); h=lambda *p:H(p)[0]
    R=[*H((9,-135.5),(20.5,-131),(29,-121),(30.5,-111),(27,-102)),(24.5,-93),(26,-84),(32.5,-73),(40,-56),(45.500,-34),(47,-16),(40,-3)]
    L=[(-40,-3),(-47,-16),(-45.500,-34),(-40,-56),(-32.5,-73),(-26,-84),(-25,-93),*H((-27,-102),(-30.5,-111),(-29,-121),(-20.5,-131),(-9,-135.5))]
    tail=[(2,-13,17),(19,-7,18),(40,-1,17),(60,-4,16.5),(73,-17,15.5),(73,-33,13)]
    sil(f,'k1',blob(*R,(18,2.5),(-18,2.5),*L),limb(tail,11),ear(*h(-29.5,-119),*h(-9,-134),*h(-24.5,-149),1.5),ear(*h(9,-134),*h(29.5,-119),*h(24.5,-149),1.5))
    # the light of the glasshouse on one side, shade on the other; both run from the cheek to the haunch in one go
    I=lambda P,k:[(x+k*math.sin(math.pi*min(1,i/(len(P)-1))**.8),y) for i,(x,y) in enumerate(P)]
    l=[(-46.500,-14),*L[2:10]]; r=[*R[2:11],(43,-6)]
    f.add('k5',smooth(l)+smooth_join(l[-1],I(l,7)[::-1])+'Z'); f.add('k2p',smooth(r)+smooth_join(r[-1],I(r,-7)[::-1])+'Z')
    f.add('k1p',limb(tail,11)); f.add('k4p',limb(tail,4,.82))
    f.add('k2p',cut(-15,-2,-36,-32,3,9)+cut(22,-18.5,35,-36,2.6,-4)+smooth([(45,-9.8),(36,-11.2),(24,-14.6),(12,-19),(0,-22)])+smooth_join((0,-22),[(0,-22),(12,-17),(24,-12),(36,-8.6),(45,-9.8)])+'Z')
    f.add('k3',cut(33,-10,38,5,4.4,2)+cut(53,-11,60,3,4.4,2))
    for y,w,q in((-80,12,5),(-64,17,6),(-48,20,6)): f.add('k3',f'M{-w} {y+q}Q0 {y-q} {w} {y+q}Q0 {y+1.5} {-w} {y+q}Z')
    f.add('k3',cut(*h(0,-133),*h(0,-106),4.4)+cut(*h(-9,-131),*h(-7,-112),3.8,-1)+cut(*h(9,-131),*h(7,-112),3.8,1))
@fig((-60,-60,120,130))
def nasturt(f):
    """nasturtiums: round leaves on their stalks, and two or three flowers"""
    L=[(-40,-6,17),(-20,-26,16),(8,-34,17),(36,-18,18),(46,6,14),(-48,16,14),(18,-6,18),(-10,4,19),(28,18,15),(-28,22,15),(4,24,16)]
    for x,y,s in L: stem(f,x*.2,34,x,y,2.2,1.8,x*.1,'g3')
    for i,(x,y,s) in enumerate(L):
        pts=[(x+s*(1+.03*math.sin(k*3+i))*math.cos(k*math.pi/5),y+s*.86*math.sin(k*math.pi/5)) for k in range(10)]
        f.add('na' if i%3!=1 else 'nb',smooth(pts,True)+'Z')
        if i%3!=1: f.add('nb',f'M{nums((x,y-1))}L{nums(pts[1])}'+smooth_join(pts[1],pts[1:5])+'Z')
        cx,cy=x-s*.1,y-s*.08; f.add('gc',''.join(cut(cx,cy,cx+s*.8*math.cos(a),cy+s*.68*math.sin(a),1.5) for a in[k*2*math.pi/7+i*.3 for k in range(7)]))
    for x,y,s in((-32,-34,1),(24,-46,1.05),(52,-14,.85),(-4,-14,.8)):
        for k in range(5):
            a=k*72+20; leaf(f,x,y,a,14*s,12*s,0,'spoon',('no','nr' if k in(1,2) else 'no',''),0,1,4,rib=0)
        f.add('nr',''.join(cut(x,y,x+9*s*math.sin(math.radians(k*72+20)),y-9*s*math.cos(math.radians(k*72+20)),1.8) for k in range(5))); f.add('yc',f'M{n(x-2)} {n(y)}a2 2 0 1 0 4 0a2 2 0 1 0-4 0Z')
def ribbed(f,x,y,a,L,w,bend,c,k=(-.62,-.32,.32,.62),lw=1.7):
    leaf(f,x,y,a,L,w,bend,'ovate',(c[0],c[1],''),0,1,6,rib=0)
    sp=spine(x,y,a,L,bend,24); pr=PROF['ovate']; d=''
    for o in k:
        P=[(px+o*w/2*pr(i/24)*math.cos(an),py+o*w/2*pr(i/24)*math.sin(an),an) for i,(px,py,an) in enumerate(sp) if 2<=i<=20][::3]
        l=[(px,py) for px,py,an in P]; m=len(P)-1; r=[(px+lw*math.sin(math.pi*min(1,(i+.6)/(m+.6)))*math.cos(an),py+lw*math.sin(math.pi*min(1,(i+.6)/(m+.6)))*math.sin(an)) for i,(px,py,an) in enumerate(P)]
        d+=smooth(l)+smooth_join(l[-1],r[::-1])+'Z'
    P=sp[::6]; l=[(p[0],p[1]) for p in P]; r=[(p[0]+2*(1-i/4)*math.cos(p[2]),p[1]+2*(1-i/4)*math.sin(p[2])) for i,p in enumerate(P)]
    f.add(c[2],d+smooth(l)+smooth_join(l[-1],r[::-1])+'Z')
@fig((-90,-80,180,120))
def hosta(f):
    """broad ribbed leaves, low"""
    for a,L,w,c in ((-70,84,38,('s2','s3','s1')),(70,86,38,('s2','s3','s1')),(-34,92,42,('s2','s3','sc')),(36,92,42,('s2','s3','s1')),(0,88,44,('s1','s2','sc')),(-56,62,34,('s1','s2','sc')),(54,62,34,('s2','s3','sc')),(-18,58,34,('s1','s2','sc')),(20,56,32,('s1','s2','sc'))):
        ribbed(f,a*.12,18,a*.55,L*.92,w,a*.95,c)
@fig((-60,-170,120,190))
def pillar(f):
    """the post at the end of a wall: dressed stones, a cap and a ball"""
    D(f,'m1','M-24 6V-104H24V6Z'); D(f,'m2p','M6 6V-104H24V6Z')
    f.add('m3',''.join(cut(x,y,x+w,y,2) for x,y,w in((-23,-78,46),(-23,-50,46),(-23,-22,46)))+cut(-2,-104,-2,-78,2)+cut(8,-78,8,-50,2)+cut(-8,-50,-8,-22,2)+cut(6,-22,6,4,2))
    D(f,'mc',cut(-21,-100,-6,-100,2)+cut(-21,-74,2,-74,2)+cut(-21,-46,-12,-46,2)+cut(-21,-18,0,-18,2)+cut(-22,-98,-22,-84,2))
    D(f,'q1','M-32-104L-30-116C-10-121 10-121 30-116L32-104Z'); D(f,'q3p','M8-104L10-119C20-118 28-117 30-116L32-104Z','M-24-104H24V-100H-24Z'); D(f,'mc',cut(-28,-112,4,-115,2))
    D(f,'q1','M-10-118C-8-124-8-126-6-128L6-128C8-126 8-124 10-118Z','M-16-143a16 16 0 1 0 32 0a16 16 0 1 0-32 0Z'); D(f,'q3p','M6-158A16 16 0 0 1 3-127.300C12-134 13-148 6-158Z'); D(f,'mc',cut(-10,-146,-3,-155,2.6,-2))
@fig((-40,-90,80,110))
def tag(f):
    """a plant label"""
    D(f,'t2','M-2.500 14L-2-20H2L2.500 14Z'); D(f,'q1','M-20-50C-20-53-18-54-15-54H15C18-54 20-53 20-50V-26C20-23 18-22 15-22H-15C-18-22-20-23-20-26Z'); D(f,'q3p',cut(-13,-43,10,-43,2.6)+cut(-13,-35,4,-35,2.6)+'M15-54C18-54 20-53 20-50V-26C20-23 18-22 15-22H-15L-15-24H14C16-24 17-25 17-27V-52Z')

def tagbody(): return ALL['tag'](0)[0].body()
D=lambda f,c,*d:[f.add(c,x) for x in d]
