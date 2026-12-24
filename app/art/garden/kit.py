"""Tools for cutting plants: spines, profiles, leaves with a lit half, a shaded half and gouged veins."""
import math, random
def n(v):
    s=f'{v:.1f}'
    if s.endswith('.0'): s=s[:-2]
    if s in('-0',''): s='0'
    return s.replace('0.','.',1) if s.startswith('0.') else s.replace('-0.','-.',1) if s.startswith('-0.') else s
def nums(vs):
    out=''
    for v in vs:
        s=n(v)
        if out and s[0]!='-' : out+=' '
        out+=s
    return out
def smooth(p,closed=False,k=1/6,start=True):
    """a soft line through the points (catmull-rom), relative and short"""
    m=len(p); P=lambda i:p[i%m] if closed else p[max(0,min(m-1,i))]
    d=''; cx,cy=round(p[0][0],1),round(p[0][1],1)
    if start: d=f'M{nums((cx,cy))}'
    vs=[]
    for i in range(m if closed else m-1):
        a,b,c,e=P(i-1),P(i),P(i+1),P(i+2)
        q=[b[0]+(c[0]-a[0])*k,b[1]+(c[1]-a[1])*k,c[0]-(e[0]-b[0])*k,c[1]-(e[1]-b[1])*k,c[0],c[1]]
        rel=[q[0]-cx,q[1]-cy,q[2]-cx,q[3]-cy,q[4]-cx,q[5]-cy]; vs+=rel
        cx=round(cx+round(rel[4],1),1); cy=round(cy+round(rel[5],1),1)
    return d+'c'+nums(vs)
def poly(p,closed=True): return 'M'+'L'.join(nums(q) for q in p)+('Z' if closed else '')
def spine(x,y,a,L,bend=0,N=6,curl=1.0):
    """walks up from (x,y): a = direction in degrees, 0 is up and right is positive; bend = how far it turns on the way"""
    pts=[];S=24;px,py=x,y;st=[]
    for i in range(S+1):
        t=i/S; ang=math.radians(a+bend*t**curl); st.append((px,py,ang)); px+=math.sin(ang)*L/S; py-=math.cos(ang)*L/S
    return [st[round(i*S/N)] for i in range(N+1)]
PROF={
 'lance':lambda t:math.sin(math.pi*min(1,t**.85))**.9,
 'ovate':lambda t:(math.sin(math.pi*t**.62)),
 'blade':lambda t:(1-t)**.62*(.75+.5*t) if t<1 else 0,
 'bract':lambda t:(.62+.6*t)*(1-t**3.2) if t<1 else 0,
 'paddle':lambda t:.09 if t<.34 else .09+.91*max(0,math.sin(math.pi*((t-.34)/.66)**.8)),
 'spoon':lambda t:.13 if t<.3 else .13+.87*max(0,math.sin(math.pi*((t-.3)/.7)**1.05))**.75,
}
class Fig:
    def __init__(s): s.items=[]
    def add(s,cls,d,extra=''):
        if s.items and s.items[-1][0]==cls and s.items[-1][2]==extra: s.items[-1][1]+=d
        else: s.items.append([cls,d,extra])
        return s
    def raw(s,x): s.items.append(['',x,None]); return s
    def put(s,f): 
        for c,d,e in f.items:
            if e is None: s.raw(d)
            else: s.items.append([c,d,e])
        return s
    def body(s): return ''.join(d if e is None else f'<path class="{c}"{" "+e if e else ""} d="{d}"/>' for c,d,e in s.items)
    def cmds(s): return sum(sum(ch.isalpha() for ch in d) for _,d,_ in s.items)
def cut(x0,y0,x1,y1,w,b=0):
    """one push of the gouge: starts broad, ends in a point; b bows it"""
    dx,dy=x1-x0,y1-y0; L=math.hypot(dx,dy) or 1; nx,ny=-dy/L,dx/L
    mx,my=x0+dx*.45+nx*b,y0+dy*.45+ny*b; h=w/2
    return f'M{nums((x0-nx*h*.6,y0-ny*h*.6))}Q{nums((mx-nx*h*1.4,my-ny*h*1.4,x1,y1))} {nums((mx+nx*h*1.4,my+ny*h*1.4,x0+nx*h*.6,y0+ny*h*.6))}Z'
def leaf(f,x,y,a,L,w,bend=0,prof='lance',c=('g2','g3','gc'),veins=5,shade=1,N=6,vw=1.6,rib=1.4,wave=0,seed=0,curl=1,vlen=.72,vang=.5,t0=.12,t1=.86):
    """c = fill, shaded half, cuts. shade=1: the right half is in the shade"""
    sp=spine(x,y,a,L,bend,N,curl); pr=PROF[prof]; r=random.Random(seed or int(x*7+y*3+L))
    W=[w/2*pr(i/N)*(1+(r.uniform(-wave,wave) if 0<i<N else 0)) for i in range(N+1)]
    side=lambda s:[(px+s*W[i]*math.cos(an),py+s*W[i]*math.sin(an)) for i,(px,py,an) in enumerate(sp)]
    l,rr=side(-1),side(1); mid=[(p[0],p[1]) for p in sp]
    f.add(c[0],smooth(l)+smooth_join(l[-1],rr[::-1])+'Z')
    hs=rr if shade>0 else l
    if c[1]: f.add(c[1],smooth(mid)+smooth_join(mid[-1],hs[::-1])+'Z')
    if c[2]:
        d=''
        if rib: 
            q=[(mid[i][0],mid[i][1]) for i in range(N+1)]
            off=[(px+rib*(1-i/N)*math.cos(an),py+rib*(1-i/N)*math.sin(an)) for i,(px,py,an) in enumerate(sp)]
            d+=smooth(q)+smooth_join(q[-1],off[::-1])+'Z'
        fine=spine(x,y,a,L,bend,24,curl)
        for k in range(veins):
            t=t0+(t1-t0)*(k+.5)/veins
            for s in (-1,1):
                tt=t+(.02 if s>0 else 0); i=min(23,int(tt*24)); px,py,an=fine[i]
                ww=w/2*pr(tt)*vlen*r.uniform(.8,1.1)
                if ww<2.2: continue
                go=an+s*(math.pi/2-vang); tx,ty=px+ww/math.cos(vang)*math.sin(go),py-ww/math.cos(vang)*math.cos(go)
                b0=.12; d+=cut(px+(tx-px)*b0,py+(ty-py)*b0,tx,ty,vw*(1 if s==-shade else .8),-s*ww*.1)
        f.add(c[2],d)
    return f
def smooth_join(cur,p):
    """goes on from cur through the points p (the first of which is cur, or near it)"""
    d=''
    if math.hypot(cur[0]-p[0][0],cur[1]-p[0][1])>.15: d=f'L{nums(p[0])}'
    return d+smooth(p,start=False)
def blade(f,x,y,a,L,w,bend,c,N=5,curl=1.5,cuts=1,shade=1):
    """a strap leaf that arches over"""
    return leaf(f,x,y,a,L,w,bend,'blade',c,0,shade,N,rib=w*.16 if cuts else 0,curl=curl)
def stem(f,x0,y0,x1,y1,w0,w1,b,c,lit=None):
    dx,dy=x1-x0,y1-y0; L=math.hypot(dx,dy); nx,ny=-dy/L,dx/L; mx,my=(x0+x1)/2+nx*b,(y0+y1)/2+ny*b
    P=lambda h0,h1,o:f'M{nums((x0+nx*(h0+o),y0+ny*(h0+o)))}Q{nums((mx+nx*((h0+h1)/2+o),my+ny*((h0+h1)/2+o),x1+nx*h1,y1+ny*h1))}L{nums((x1-nx*h1,y1-ny*h1))}Q{nums((mx-nx*((h0+h1)/2-o),my-ny*((h0+h1)/2-o),x0-nx*(h0-o),y0-ny*(h0-o)))}Z'
    f.add(c,P(w0/2,w1/2,0))
    if lit:
        s=1 if nx<0 else -1
        f.add(lit,f'M{nums((x0+nx*s*w0*.45,y0+ny*s*w0*.45))}Q{nums((mx+nx*s*(w0+w1)*.22,my+ny*s*(w0+w1)*.22,x1+nx*s*w1*.45,y1+ny*s*w1*.45))}L{nums((x1+nx*s*w1*.15,y1+ny*s*w1*.15))}Q{nums((mx+nx*s*(w0+w1)*.08,my+ny*s*(w0+w1)*.08,x0+nx*s*w0*.12,y0+ny*s*w0*.12))}Z')
    return f
def T(d_or_body,x,y,s=1,r=0,flip=False):
    t=f'translate({n(x)} {n(y)})'
    if r: t+=f'rotate({n(r)})'
    if s!=1 or flip: t+=f'scale({-s if flip else s:.3g} {s:.3g})'
    return f'<g transform="{t}">{d_or_body}</g>'
def use(i,x,y,s=1,r=0,flip=False):
    t=f'translate({n(x)} {n(y)})'
    if r: t+=f'rotate({n(r)})'
    if s!=1 or flip: t+=f'scale({-s if flip else s:.3g} {s:.3g})'
    return f'<use href="#{i}" transform="{t}"/>'
# ---------------------------------------------------------------- for the beasts: one soft silhouette, few shapes inside
def limb(p,N=9,t0=0):
    """a leg or a tail: points with a width, round at both ends"""
    P=lambda i:p[max(0,min(len(p)-1,i))]; S=[]
    for i in range(len(p)-1):
        a,b,c,e=P(i-1),P(i),P(i+1),P(i+2)
        for j in range(6):
            t=j/6; S.append([.5*((2*b[k])+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-e[k])*t*t+(3*b[k]-a[k]-3*c[k]+e[k])*t**3) for k in range(3)])
    S.append(list(p[-1])); S=S[int(t0*len(S)):]; L=[];R=[]; m=len(S)-1; pick=sorted({round(i*m/N) for i in range(N+1)})
    for i in pick:
        a,b=S[max(0,i-1)],S[min(m,i+1)]; l=math.hypot(b[0]-a[0],b[1]-a[1]) or 1; nx,ny=-(b[1]-a[1])/l,(b[0]-a[0])/l; x,y,w=S[i]; L.append((x+nx*w/2,y+ny*w/2)); R.append((x-nx*w/2,y-ny*w/2))
    r0,r1=S[0][2]/2,S[-1][2]/2; R=R[::-1]
    return smooth(L)+f'A{n(r1)} {n(r1)} 0 0 0 {nums(R[0])}'+smooth_join(R[0],R)+f'A{n(r0)} {n(r0)} 0 0 0 {nums(L[0])}Z'
def blob(*p): return smooth(p,True)+'Z'
def ear(x0,y0,x1,y1,tx,ty,b=2.5):
    """a triangle with soft sides and a soft tip"""
    ax,ay=tx+(x0-tx)*.13,ty+(y0-ty)*.13; bx,by=tx+(x1-tx)*.13,ty+(y1-ty)*.13
    return f'M{nums((x0,y0))}Q{nums(((x0+tx)/2-b,(y0+ty)/2,ax,ay))}Q{nums((tx,ty,bx,by))}Q{nums(((x1+tx)/2+b,(y1+ty)/2,x1,y1))}Z'
def rot(d_pts,a,cx,cy):
    c,s=math.cos(math.radians(a)),math.sin(math.radians(a)); return [(cx+(x-cx)*c-(y-cy)*s,cy+(x-cx)*s+(y-cy)*c,*r) for x,y,*r in d_pts]
def arc(x0,y0,x1,y1,sag,w=1.8):
    mx,my=(x0+x1)/2,(y0+y1)/2+sag; return f'M{nums((x0,y0))}Q{nums((mx,my*2-(y0+y1)/2,x1,y1))}Q{nums((mx,my*2-(y0+y1)/2+w*1.6,x0,y0))}Z'
def dot(x,y,r): return f'M{n(x-r)} {n(y)}a{n(r)} {n(r)} 0 1 0 {n(2*r)} 0a{n(r)} {n(r)} 0 1 0 {n(-2*r)} 0Z'
def spike(x,y,a,L,w):
    c,s=math.cos(a),math.sin(a); return f'M{nums((x-s*w/2,y+c*w/2))}Q{nums((x+c*L*.5-s*w*.32,y+s*L*.5+c*w*.32,x+c*L,y+s*L))}Q{nums((x+c*L*.5+s*w*.32,y+s*L*.5-c*w*.32,x+s*w/2,y-c*w/2))}Z'
def sil(f,c,*d):
    """one silhouette out of several pieces: the line runs only round the outside (c with a line, c+'p' the same colour without)"""
    for k in(c,c+'p'):
        for x in d: f.items.append([k,x,''])
def inside(f,i,d,fn):
    """what fn draws stays inside d"""
    g=Fig(); fn(g); f.raw(f'<clipPath id="{i}"><path d="{d}"/></clipPath><g clip-path="url(#{i})">{g.body()}</g>')
