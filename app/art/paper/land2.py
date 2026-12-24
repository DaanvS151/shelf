from land import *
from figs2 import *
DOWN=((0,3,.18),(-1,7,.1))
class Hang(Sheet):
    def svg(s,c,ident='',**k): return s.F.svg(c,ident=ident,edge=s.edge,sh=DOWN)
def scallop(q,closed=False,k=.62,fil=.17,mx=13,cut=None):
    """a cloud's edge: round heads side by side; where two meet, the scissors went round as well. Heads lie on the right hand of the way through q (below, from left to right)"""
    N=len(q); arcs=[]
    for i in range(N if closed else N-1):
        a,b=q[i],q[(i+1)%N]; d=math.dist(a,b); R=d*k; tx,ty=(b[0]-a[0])/d,(b[1]-a[1])/d; nx,ny=-ty,tx; h=math.sqrt(R*R-d*d/4)
        cx,cy=(a[0]+b[0])/2-nx*h,(a[1]+b[1])/2-ny*h; a0=math.atan2(a[1]-cy,a[0]-cx); a1=math.atan2(b[1]-cy,b[0]-cx)
        if a1>a0: a1-=2*math.pi
        e=min(mx,d*fil)/R; f=lambda t:(cx+R*math.cos(t),cy+R*math.sin(t)); g=lambda t:(math.sin(t),-math.cos(t))
        arcs.append((f(a0-e),g(a0-e),f(a1+e),g(a1+e),R,(cx,cy,a0,a1)))
    d=f'M{n(arcs[0][0][0])} {n(arcs[0][0][1])}'; c=''
    for i,(p,tp,s,ts,R,o) in enumerate(arcs):
        d+=f'A{n(R)} {n(R)} 0 0 0 {n(s[0])} {n(s[1])}'
        if i+1<len(arcs) or closed:
            p2,t2=arcs[(i+1)%len(arcs)][:2]; det=ts[0]*t2[1]-ts[1]*t2[0]
            if abs(det)>.05: u=((p2[0]-s[0])*t2[1]-(p2[1]-s[1])*t2[0])/det; m=(s[0]+ts[0]*u,s[1]+ts[1]*u)
            else: m=((s[0]+p2[0])/2,(s[1]+p2[1])/2)
            d+=f'Q{n(m[0])} {n(m[1])} {n(p2[0])} {n(p2[1])}'
        if cut:
            cx,cy,a0,a1=o; r=R*.8; u,v=a0+(a1-a0)*.2,a0+(a1-a0)*.62; c+=f'M{n(cx+r*math.cos(u))} {n(cy+r*math.sin(u))}A{n(r)} {n(r)} 0 0 0 {n(cx+r*math.cos(v))} {n(cy+r*math.sin(v))}'
    return (d,c)
def curtain(role,q,cut=None,edge=2.2,top=-20,**k):
    d,c=scallop(q,cut=cut,**k); F=Fig(); s=d[1:].split('A')[0].split(); e=q[-1]
    F.f(role,f'M{n(q[0][0]-30)} {top}V{s[1]}L{d[1:]}L{n(e[0]+30)} {n(e[1])}V{top}Z')
    if cut: F.l(cut,1.6,c,o=.5)
    return Hang(F,edge)
def steps(r,lo,hi,W):
    """uneven widths that add up to W: no two big ones side by side"""
    x=[0]; big=False
    while x[-1]<W-lo: big=not big if r.random()<.75 else big; x.append(x[-1]+(r.uniform((lo+hi)/2,hi) if big else r.uniform(lo,(lo+hi)/2)))
    return [v*W/x[-1] for v in x]
def slope(pts,role,seed,k=1,every=26,w=1.9,o=.75,lo=6,hi=30,l=10,x0=-1e9,x1=1e9):
    """cuts that lie on a hill in little groups, along its fall"""
    r=random.Random(seed); s=[]; sp=spline(pts,every)
    for x,y,dx,dy,t in sp[1:-1]:
        if r.random()<.35 or not x0<x<x1: continue
        yy=r.uniform(lo,hi); m=r.choice((2,3,4))
        for j in range(m): s.append((x+j*7,y+yy+dy*j*7+(j%2)*2.4,(-4.4 if dy<.05 else 4.4)*k,l*r.uniform(.8,1.15)))
    return lambda F:cuts(F,role,s,w,o)
