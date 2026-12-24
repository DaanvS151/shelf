"""Paper: scissors, glue and lamp. Everything is made of smooth closed curves; each figure has a cut edge and two soft shadows."""
import math, random, re
def n(v):
    s=f'{v:.1f}'.rstrip('0').rstrip('.'); return '0' if s in('-0','') else s
def P(pts,closed=True,t=.5):
    """a smooth curve through points; (x,y,'c') is a corner"""
    p=[(q[0],q[1]) for q in pts]; k=[len(q)>2 for q in pts]; N=len(p)
    d=f'M{n(p[0][0])} {n(p[0][1])}'
    for i in range(N if closed else N-1):
        a,b=p[i],p[(i+1)%N]
        pa=p[i-1] if (closed or i>0) else a; nb=p[(i+2)%N] if (closed or i+2<N) else b
        L=math.dist(a,b)
        def tan(q0,q1,q2):
            dx,dy=q2[0]-q0[0],q2[1]-q0[1]; m=math.hypot(dx,dy) or 1; return dx/m,dy/m
        if k[i]: c1=(a[0]+(b[0]-a[0])/3,a[1]+(b[1]-a[1])/3)
        else: tx,ty=tan(pa,a,b); c1=(a[0]+tx*L*.36,a[1]+ty*L*.36)
        if k[(i+1)%N]: c2=(b[0]-(b[0]-a[0])/3,b[1]-(b[1]-a[1])/3)
        else: tx,ty=tan(a,b,nb); c2=(b[0]-tx*L*.36,b[1]-ty*L*.36)
        d+=f'C{n(c1[0])} {n(c1[1])} {n(c2[0])} {n(c2[1])} {n(b[0])} {n(b[1])}'
    return d+('Z' if closed else '')
def poly(*pts): return 'M'+'L'.join(f'{n(x)} {n(y)}' for x,y in pts)+'Z'
def line(*pts): return 'M'+'L'.join(f'{n(x)} {n(y)}' for x,y in pts)
def rect(x,y,w,h): return f'M{n(x)} {n(y)}h{n(w)}v{n(h)}h{n(-w)}Z'
def circ(x,y,r,ry=None):
    ry=ry or r; return f'M{n(x-r)} {n(y)}a{n(r)} {n(ry)} 0 1 0 {n(2*r)} 0a{n(r)} {n(ry)} 0 1 0 {n(-2*r)} 0Z'
def arch(x,y,w,h): # a window or door: x middle, y foot
    r=w/2; return f'M{n(x-r)} {n(y)}v{n(-(h-r))}a{n(r)} {n(r)} 0 0 1 {n(w)} 0v{n(h-r)}Z'
class Fig:
    """parts are (role, path) or (role, path, width) for a line. sil: which closed parts make the outline (all, by default)"""
    def __init__(s): s.parts=[]; s.back=[]; s.extra=''
    def f(s,role,*d,o=1,sil=True): s.parts.append(('f',role,''.join(d),o,sil)); return s
    def l(s,role,w,*d,o=1,cap='round'): s.parts.append(('l',role,''.join(d),w,o,cap)); return s
    def svg(s,c,edge=2.6,sh=((-2,2.5,.2),(-4,6,.13)),ident='',glow=0):
        sil=''.join(p[2] for p in s.parts if p[0]=='f' and p[4])
        i=f's{ident}'
        g=f'<defs><path id="{i}" d="{sil}"/></defs>'
        for dx,dy,o in sh: g+=f'<use href="#{i}" transform="translate({n(dx)} {n(dy)})" fill="{c["shade"]}" opacity="{o*c.get("sh",1):.2f}"/>'
        if glow: g+=f'<use href="#{i}" fill="none" stroke="{c["halo"]}" stroke-width="{glow}" stroke-linejoin="round" opacity=".16"/>'
        if edge: g+=f'<use href="#{i}" fill="{c["edge"]}" stroke="{c["edge"]}" stroke-width="{edge}" stroke-linejoin="round"/>'
        for p in s.parts:
            col=c[p[1]]
            if p[0]=='f':
                if p[3]<1 or p[2]: g+=f'<path fill="{col}"'+(f' opacity="{p[3]}"' if p[3]<1 else '')+f' d="{p[2]}"/>'
            else: g+=f'<path fill="none" stroke="{col}" stroke-width="{n(p[3])}" stroke-linecap="{p[5]}" stroke-linejoin="round"'+(f' opacity="{p[4]}"' if p[4]<1 else '')+f' d="{p[2]}"/>'
        return g+s.extra
class Stack:
    """several sheets one behind the other: figures with an edge and a shadow each, or a piece of svg"""
    def __init__(s,*figs): s.figs=list(figs)
    def svg(s,c,ident='',**k): return ''.join(f.svg(c,ident=f'{ident}{chr(97+i)}',**k) for i,f in enumerate(s.figs))
class At:
    def __init__(s,fig,x,y,sx=1,sy=None,rot=0): s.a=(fig,x,y,sx,sx if sy is None else sy,rot)
    def svg(s,c,ident='',**k):
        f,x,y,sx,sy,r=s.a; m=abs(sx); e=k.pop('edge',2.6); sh=k.pop('sh',((-2,2.5,.2),(-4,6,.13)))
        t=f'translate({n(x)} {n(y)})'+(f' rotate({n(r)})' if r else '')+(f' scale({sx:g} {sy:g})' if (sx,sy)!=(1,1) else '')
        return f'<g transform="{t}">'+f.svg(c,ident=ident,edge=e/m if e else e,sh=tuple((a/sx,b/sy,o) for a,b,o in sh),**k)+'</g>'
def spline(pts,step=10):
    """points along a smooth curve, with the direction there"""
    out=[]; N=len(pts)
    for i in range(N-1):
        p0=pts[max(i-1,0)]; p1=pts[i]; p2=pts[i+1]; p3=pts[min(i+2,N-1)]; m=max(2,int(math.dist(p1,p2)/step))
        for j in range(m+(i==N-2)):
            t=j/m; f=lambda a,b,c,d: .5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3)
            g=lambda a,b,c,d: .5*((c-a)+2*(2*a-5*b+4*c-d)*t+3*(3*b-a-3*c+d)*t*t)
            x,y=f(p0[0],p1[0],p2[0],p3[0]),f(p0[1],p1[1],p2[1],p3[1]); dx,dy=g(p0[0],p1[0],p2[0],p3[0]),g(p0[1],p1[1],p2[1],p3[1]); q=math.hypot(dx,dy) or 1
            out.append((x,y,dx/q,dy/q))
    L=[0]
    for a,b in zip(out,out[1:]): L.append(L[-1]+math.dist(a[:2],b[:2]))
    return [(x,y,dx,dy,l/L[-1]) for (x,y,dx,dy),l in zip(out,L)]
def band(sp,w,a=-1,b=1):
    """a strip along a curve; w(t) is half its width; a and b say which part of the width"""
    l=[(x-dy*w(t)*a,y+dx*w(t)*a) for x,y,dx,dy,t in sp]; r=[(x-dy*w(t)*b,y+dx*w(t)*b) for x,y,dx,dy,t in sp]
    c=lambda p:[(*p[0],'c')]+p[1:-1]+[(*p[-1],'c')]
    return P(c(l)+c(r[::-1]))
