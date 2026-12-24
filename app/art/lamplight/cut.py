"""Tools for drawing as a woodcut: shapes as paths, shade as wedges cut along a direction or between two edges."""
import math, random, re
from shapely.geometry import Polygon, LineString, MultiPolygon
from shapely.ops import unary_union
def n(v):
    s=f'{v:.1f}'.rstrip('0').rstrip('.'); return '0' if s in('-0','') else s
def flat(d,steps=10):
    """a path as lists of points; M L H V C S Q Z, both cases"""
    t=re.findall(r'[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?',d); i=0; out=[]; cur=[]; x=y=0; cmd=''; px=py=None
    def num():
        nonlocal i; v=float(t[i]); i+=1; return v
    while i<len(t):
        if t[i].isalpha(): cmd=t[i]; i+=1
        if cmd in 'Zz':
            if cur: x,y=cur[0]
            continue
        r=cmd.islower(); c=cmd.upper(); bx,by=(x,y) if r else (0,0)
        if c=='M':
            x,y=bx+num(),by+num(); cur=[(x,y)]; out.append(cur); cmd='l' if r else 'L'; px=None
        elif c=='L': x,y=bx+num(),by+num(); cur.append((x,y)); px=None
        elif c=='H': x=bx+num(); cur.append((x,y)); px=None
        elif c=='V': y=by+num(); cur.append((x,y)); px=None
        elif c in 'CS':
            if c=='C': x1,y1=bx+num(),by+num()
            else: x1,y1=(2*x-px,2*y-py) if px is not None else (x,y)
            x2,y2=bx+num(),by+num(); x3,y3=bx+num(),by+num()
            for k in range(1,steps+1):
                u=k/steps; v=1-u; cur.append((v**3*x+3*v*v*u*x1+3*v*u*u*x2+u**3*x3, v**3*y+3*v*v*u*y1+3*v*u*u*y2+u**3*y3))
            x,y=x3,y3; px,py=x2,y2
        elif c=='Q':
            x1,y1=bx+num(),by+num(); x3,y3=bx+num(),by+num()
            for k in range(1,steps+1):
                u=k/steps; v=1-u; cur.append((v*v*x+2*v*u*x1+u*u*x3, v*v*y+2*v*u*y1+u*u*y3))
            x,y=x3,y3; px=None
        else: raise ValueError(cmd)
    return out
def poly(d):
    ps=[Polygon(p).buffer(0) for p in flat(d) if len(p)>2]; return unary_union(ps)
def wedge(x0,y0,x1,y1,w,bend=0,a=.35):
    """one cut of the knife: pointed at both ends, thickest a third of the way"""
    dx,dy=x1-x0,y1-y0; L=math.hypot(dx,dy) or 1; ux,uy=dx/L,dy/L; nx,ny=-uy,ux
    mx,my=x0+dx*a+nx*bend,y0+dy*a+ny*bend
    if w<=2.7 and not bend: # so thin that nobody sees the curve
        mx,my=x0+dx*.42,y0+dy*.42; w*=.56
        return f'M{n(x0)} {n(y0)}L{n(mx+nx*w)} {n(my+ny*w)} {n(x1)} {n(y1)} {n(mx-nx*w)} {n(my-ny*w)}Z'
    return f'M{n(x0)} {n(y0)}Q{n(mx+nx*w)} {n(my+ny*w)} {n(x1)} {n(y1)} {n(mx-nx*w)} {n(my-ny*w)} {n(x0)} {n(y0)}'
def cuts(shape,angle,gap,w,seed=1,t=(.0,1.),lo=0.,jit=.25,brk=0,inset=2,where=None,bend=0):
    """parallel cuts at an angle inside a shape. t: which part of every chord; lo: chance a cut is left out;
    brk: longest length before it is broken; where(x,y)->0..1 makes them thinner or none"""
    r=random.Random(seed); P=poly(shape) if isinstance(shape,str) else shape
    P=P.buffer(-inset)
    if P.is_empty: return ''
    a=math.radians(angle); ux,uy=math.cos(a),math.sin(a); nx,ny=-uy,ux
    x0,y0,x1,y1=P.bounds; cs=[(x0,y0),(x1,y0),(x0,y1),(x1,y1)]; q=[x*nx+y*ny for x,y in cs]; s=[x*ux+y*uy for x,y in cs]
    k=min(q)+gap*r.random(); d=''
    while k<max(q):
        l=LineString([(nx*k+ux*(min(s)-5),ny*k+uy*(min(s)-5)),(nx*k+ux*(max(s)+5),ny*k+uy*(max(s)+5))]).intersection(P)
        for g in getattr(l,'geoms',[l]):
            if g.is_empty or g.length<3 or g.geom_type!='LineString': continue
            (ax,ay),(bx,by)=g.coords[0],g.coords[-1]
            if (bx-ax)*ux+(by-ay)*uy<0: ax,ay,bx,by=bx,by,ax,ay
            L=g.length; p=L*(t[0]+r.uniform(-jit,jit)*.25*(t[0]>0)); e=L*(t[1]+r.uniform(-jit,jit)*.5*(t[1]<1)); p,e=max(0,p),min(L,e)
            while p<e-2:
                z=min(e,p+brk*r.uniform(.6,1.2)) if brk else e
                X0,Y0,X1,Y1=ax+ux*p,ay+uy*p,ax+ux*z,ay+uy*z; ww=w*r.uniform(1-jit,1+jit)
                if where: ww*=where((X0+X1)/2,(Y0+Y1)/2)
                if ww>.25 and r.random()>=lo: d+=wedge(X0,Y0,X1,Y1,ww,bend)
                p=z+(gap*r.uniform(.5,1.2) if brk else 9e9)
        k+=gap*r.uniform(1-jit,1+jit)
    return d
def along(p,m):
    """m+1 points evenly along a polyline"""
    L=LineString(p); return [L.interpolate(i/m,normalized=True).coords[0] for i in range(m+1)]
def loft(a,b,k,w,seed=1,t=(0,1),m=6,jit=.2,skip=0,ends=(0.,1.),wf=None):
    """cuts that follow a form: k lines between edge a and edge b (paths), t = the stretch of each line"""
    r=random.Random(seed); A=along(flat(a)[0],24); B=along(flat(b)[0],24); d=''
    for i in range(k):
        if r.random()<skip: continue
        u=ends[0]+(ends[1]-ends[0])*(i+.5+r.uniform(-jit,jit)*.6)/k
        t0=max(0,t[0]+r.uniform(-jit,jit)*.3*(t[0]>0)); t1=min(1,t[1]+r.uniform(-jit,jit)*.5*(t[1]<1))
        if t1-t0<.06: continue
        pts=[]
        for j in range(m+1):
            v=(t0+(t1-t0)*j/m)*24; q=min(23,int(v)); f=v-q
            p=[A[q][c]*(1-f)+A[q+1][c]*f for c in(0,1)]; s=[B[q][c]*(1-f)+B[q+1][c]*f for c in(0,1)]
            pts.append((p[0]*(1-u)+s[0]*u,p[1]*(1-u)+s[1]*u))
        ww=w*r.uniform(1-jit,1+jit)*(wf(u) if wf else 1)
        if ww>.2: d+=ribbon(pts,ww)
    return d
def ribbon(pts,w,taper=(0,0)):
    """a line with a body, thin at its ends"""
    m=len(pts)-1; L=[];R=[]
    for i,(x,y) in enumerate(pts):
        x0,y0=pts[max(0,i-1)]; x1,y1=pts[min(m,i+1)]; dx,dy=x1-x0,y1-y0; l=math.hypot(dx,dy) or 1
        k=w*max(0,math.sin(math.pi*min(1,max(0,(i/m)))))**.7 if m else 0
        if i==0:k=w*taper[0]
        if i==m:k=w*taper[1]
        L.append((x-dy/l*k,y+dx/l*k)); R.append((x+dy/l*k,y-dx/l*k))
    q=L+R[::-1]; return 'M'+'L'.join(f'{n(x)} {n(y)}' for x,y in q)+'Z'
def line(d,w,steps=8,taper=(0,0)):
    """a drawn path as a knife line"""
    return ''.join(ribbon(p,w,taper) for p in flat(d,steps) if len(p)>1)
def rays(cx,cy,r0,r1,a0,a1,step,w,seed=1,rr=None):
    """the light of a lamp as cuts around it, in rings"""
    r=random.Random(seed); d=''; rad=r0
    while rad<r1:
        ln=(r1-r0)*r.uniform(.09,.13); k=(rad-r0)/(r1-r0); st=step*(r0+20)/rad*(1+k*.35); a=a0+st*r.random()
        while a<a1:
            q=rad+r.uniform(-.35,.35)*ln; l=ln*r.uniform(.55,1.15); t=math.radians(a); ca,sa=math.cos(t),math.sin(t)
            if r.random()>k*.45: d+=wedge(cx+ca*q,cy+sa*q,cx+ca*(q+l),cy+sa*(q+l),w*(1-.55*k)*r.uniform(.7,1.15))
            a+=st*r.uniform(.8,1.2)
        rad+=ln*1.12
    return d
def P(fill,d,**k):
    return f'<path fill="{fill}"'+''.join(f' {a.replace("_","-")}="{v}"' for a,v in k.items())+f' d="{d}"/>' if d else ''
def G(s,x=0,y=0,k=1,kx=None):
    return f'<g transform="translate({n(x)} {n(y)}) scale({(kx if kx is not None else k):g} {k:g})">{s}</g>' if (x or y or k!=1 or kx) else s
def rect(x,y,w,h): return f'M{n(x)} {n(y)}h{n(w)}v{n(h)}h{n(-w)}Z'
def ell(x,y,a,b=None):
    b=a if b is None else b; k=.5523
    return f'M{n(x-a)} {n(y)}C{n(x-a)} {n(y-b*k)} {n(x-a*k)} {n(y-b)} {n(x)} {n(y-b)}S{n(x+a)} {n(y-b*k)} {n(x+a)} {n(y)} {n(x+a*k)} {n(y+b)} {n(x)} {n(y+b)} {n(x-a)} {n(y+b*k)} {n(x-a)} {n(y)}Z'
def lathe(pts,x=0,y=0):
    """a turned form from its profile [(half width, height above the floor)...] with smooth curves"""
    R=[(x+w,y-h) for w,h in pts]; L=[(x-w,y-h) for w,h in pts][::-1]
    def sm(p):
        s=''
        for i in range(len(p)-1):
            p0=p[max(0,i-1)];p1=p[i];p2=p[i+1];p3=p[min(len(p)-1,i+2)]
            s+=f'C{n(p1[0]+(p2[0]-p0[0])/6)} {n(p1[1]+(p2[1]-p0[1])/6)} {n(p2[0]-(p3[0]-p1[0])/6)} {n(p2[1]-(p3[1]-p1[1])/6)} {n(p2[0])} {n(p2[1])}'
        return s
    return f'M{n(R[0][0])} {n(R[0][1])}'+sm(R)+f'L{n(L[0][0])} {n(L[0][1])}'+sm(L)+'Z'
NIGHT=dict(ink='#150c08',w0='#24140c',w1='#3a2012',w2='#5a3119',w3='#8a5025',w4='#cf8d45',wl='#ffd48a',
 r0='#3b0f10',r1='#631a18',r2='#8f2c20',r3='#c2562f',r4='#f2a35c',
 g0='#0f1f1a',g1='#1b3529',g2='#2d5440',g3='#5b7f4e',g4='#a9b46a',
 b0='#0e1b26',b1='#1a3342',b2='#2f5563',b3='#628a8a',b4='#aec0a0',
 y1='#7d5117',y2='#b9822d',y3='#e6b152',y4='#ffe2a0',
 p1='#8a6540',p2='#c39d69',p3='#ecd19b',p4='#fff0cb',
 lamp='#ffc862',hot='#fff1c4',dado='#13251f',dado2='#1a3128',dadoi='#0c1814',dadol='#3a5642',floor='#3b2314',cat='#c46a2b',lit=1,o1='#5c3b14',o2='#87591c',o3='#b8842f',o4='#e6b95f',s0='#0c1a26',s1='#15303f',s2='#284d5a',s3='#5b8586',s4='#f7efcf')
DAY=dict(ink='#33200f',w0='#4a2a15',w1='#6b3d1f',w2='#945a2d',w3='#bd8045',w4='#e2b67c',wl='#fbe3b4',
 r0='#5c1814',r1='#8b2a1e',r2='#b34430',r3='#d67450',r4='#f2b28a',
 g0='#223a2e',g1='#34584a',g2='#4d7a5f',g3='#84a274',g4='#c3cc98',
 b0='#1f3b4b',b1='#33596b',b2='#548090',b3='#8fb2b2',b4='#cddccb',
 y1='#8f6120',y2='#c08c34',y3='#e2b757',y4='#fbe6ac',
 p1='#b99a6b',p2='#dcc598',p3='#f5e6c4',p4='#fffaf0',
 lamp='#f3e3b8',hot='#fffaf0',dado='#8da07f',dado2='#a2b291',dadoi='#6a7f62',dadol='#c4cfae',floor='#c99c66',cat='#d9853c',lit=0,o1='#a5772a',o2='#c6963f',o3='#dfb35a',o4='#f7e0a2',s0='#5f8a5a',s1='#88ab6c',s2='#b4cb92',s3='#cfe2dc',s4='#fffdf2')
def loop(pts,k=.8):
    """a closed smooth outline through points"""
    m=len(pts); s=f'M{n(pts[0][0])} {n(pts[0][1])}'
    for i in range(m):
        p0,p1,p2,p3=pts[i-1],pts[i],pts[(i+1)%m],pts[(i+2)%m]
        s+=f'C{n(p1[0]+(p2[0]-p0[0])/6*k)} {n(p1[1]+(p2[1]-p0[1])/6*k)} {n(p2[0]-(p3[0]-p1[0])/6*k)} {n(p2[1]-(p3[1]-p1[1])/6*k)} {n(p2[0])} {n(p2[1])}'
    return s+'Z'
def topath(g):
    out=''
    for p in getattr(g,'geoms',[g]):
        if p.geom_type!='Polygon' or p.is_empty: continue
        for ring in [p.exterior,*p.interiors]:
            q=list(ring.simplify(.25).coords)[:-1]; out+='M'+'L'.join(f'{n(x)} {n(y)}' for x,y in q)+'Z'
    return out
def within(d,shape,inset=0):
    """what of d lies inside the shape"""
    return topath(poly(d).intersection(poly(shape).buffer(-inset)))
