"""Rooftops: the tools of the wood cutter. Everything is a flat plane with cuts in it: wedges, courses of slate, muntins."""
import math, random
GRID=[.1]
def n(v):
    """a number, short; what is further off is drawn on a coarser grid"""
    v=round(round(v/GRID[0])*GRID[0],1); t=f'{v:.1f}'.rstrip('0').rstrip('.')
    return {'-0':'0'}.get(t,t.replace('-0.','-.') if t.startswith('-0.') else t[1:] if t.startswith('0.') else t)
def P(pts,close=True):
    d='M'+' '.join(f'{n(x)} {n(y)}' for x,y in pts)
    return d+('Z' if close else '')
def poly(pts,fill,extra=''): return f'<path fill="{fill}" d="{P(pts)}"{extra}/>'
def rect(x,y,w,h,fill): return f'<path fill="{fill}" d="M{n(x)} {n(y)}h{n(w)}v{n(h)}h{n(-w)}Z"/>'
def line(d,c,w,o=1,cap='round'): return f'<path fill="none" stroke="{c}" stroke-width="{n(w)}"'+(f' opacity="{n(o)}"' if o<1 else '')+(f' stroke-linecap="{cap}"' if cap!='butt' else '')+f' d="{d}"/>' if d else ''
def clip(p,q,pts):
    """the piece of the line p-q inside a convex polygon"""
    s=sum((pts[i][0]*pts[(i+1)%len(pts)][1]-pts[(i+1)%len(pts)][0]*pts[i][1]) for i in range(len(pts)))
    if s<0: pts=pts[::-1]
    t0,t1=0,1; dx,dy=q[0]-p[0],q[1]-p[1]
    for i,(ax,ay) in enumerate(pts):
        bx,by=pts[(i+1)%len(pts)]; ex,ey=bx-ax,by-ay
        a=ex*(p[1]-ay)-ey*(p[0]-ax); b=ex*dy-ey*dx
        if abs(b)<1e-9:
            if a<0: return None
            continue
        t=-a/b
        if b>0: t0=max(t0,t)
        else: t1=min(t1,t)
    return None if t0>=t1 else ((p[0]+dx*t0,p[1]+dy*t0),(p[0]+dx*t1,p[1]+dy*t1))
def cuts(pts,ang,gap,wide,c,o=1,lo=.35,hi=1.0,r=None,side=0):
    """gouge marks over a plane: slim wedges, thick where the tool went in. side 0 starts at one edge, 1 at the other"""
    r=r or random.Random(len(pts)); cx=sum(x for x,_ in pts)/len(pts); cy=sum(y for _,y in pts)/len(pts)
    R=max(math.hypot(x-cx,y-cy) for x,y in pts)+2; a=math.radians(ang); ux,uy=math.cos(a),math.sin(a); vx,vy=-uy,ux; d=''; s=-R
    while s<R:
        k=clip((cx+vx*s-ux*R,cy+vy*s-uy*R),(cx+vx*s+ux*R,cy+vy*s+uy*R),pts)
        if k:
            (ax,ay),(bx,by)=k if not side else k[::-1]; f=r.uniform(lo,hi); bx=ax+(bx-ax)*f; by=ay+(by-ay)*f
            if math.hypot(bx-ax,by-ay)>3: d+=f'M{n(ax-vx*wide/2)} {n(ay-vy*wide/2)} {n(bx)} {n(by)} {n(ax+vx*wide/2)} {n(ay+vy*wide/2)}Z'
        s+=gap*r.uniform(.75,1.25)
    return f'<path fill="{c}"'+(f' opacity="{n(o)}"' if o<1 else '')+f' d="{d}"/>' if d else ''
lerp=lambda a,b,t:(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t)
def courses(tl,tr,br,bl,rows,c,w,o,r,tick=9,keep=.5):
    """slates: rows with gaps in them, and here and there the edge between two"""
    d=''; L=math.hypot(br[0]-bl[0],br[1]-bl[1]) or 1
    for i in range(1,rows):
        t=i/rows; a,b=lerp(tl,bl,t),lerp(tr,br,t); s=r.uniform(0,.08)
        while s<.97:
            e=min(.99,s+r.uniform(.12,.45)); p,q=lerp(a,b,s),lerp(a,b,e); d+=f'M{n(p[0])} {n(p[1])} {n(q[0])} {n(q[1])}'; s=e+r.uniform(.03,.09)
    m=max(2,int(L/tick))
    for i in range(rows):
        for j in range(m):
            if r.random()<keep:
                s=(j+.5*(i%2)+.25)/m; p=lerp(lerp(tl,tr,s),lerp(bl,br,s),i/rows); q=lerp(lerp(tl,tr,s),lerp(bl,br,s),(i+r.uniform(.6,.95))/rows); d+=f'M{n(p[0])} {n(p[1])} {n(q[0])} {n(q[1])}'
    return line(d,c,w,o,'butt')
def scales(tl,tr,br,bl,rows,c,w,o,r,tick=8,keep=.75):
    """round tiles"""
    d=''; L=math.hypot(br[0]-bl[0],br[1]-bl[1]) or 1; m=max(2,int(L/tick))
    for i in range(1,rows+1):
        for j in range(m):
            if r.random()<keep:
                s0=(j+.5*(i%2))/m; s1=s0+1/m
                if s1>1.01: continue
                t=i/rows; p=lerp(lerp(tl,tr,s0),lerp(bl,br,s0),t); q=lerp(lerp(tl,tr,s1),lerp(bl,br,s1),t); h=math.hypot(bl[0]-tl[0],bl[1]-tl[1])/rows*.55
                d+=f'M{n(p[0])} {n(p[1]-h)}Q{n((p[0]+q[0])/2)} {n((p[1]+q[1])/2+h*.35)} {n(q[0])} {n(q[1]-h)}'
    return line(d,c,w,o,'butt')
def bricks(x,y,w,h,c,o,r,dens=.02):
    d=''
    for _ in range(int(w*h*dens)):
        a=r.uniform(x+2,x+w-7); b=y+4*int(r.uniform(1,h/4-.5)); d+=f'M{n(a)} {n(b)}h{n(r.choice((3.5,5,8)))}'
    return line(d,c,1.1,o,'butt')
class Pal(dict):
    __getattr__=dict.__getitem__
night=Pal(day=0,
  walls=['#38567a','#46607f','#4b4a68','#2f4c70','#5a4c60','#3d5a72'], shade=['#22395a','#2c4362','#302f4b','#1d3454','#3a3045','#263f56'],
  slate=['#1b2f4d','#203758','#24304f'], tile=['#57384a','#4d3447'], rcut='#7f9dbd', tcut='#b0808a',
  edge='#c9d6dc', ink='#0d1a2d', cut='#9db6cc', trim='#a9bfd0', trimd='#6f8ba6', lit='#ffd071', lit2='#ffb04a', pane='#13243c', glint='#5d7c9c',
  chim=['#6a4350','#4e4a63'], chims=['#3f2838','#2f2d45'], pot='#a86a55', smoke='#8ea6be', leaf='#3d6a5c', leafd='#1f3f40', flower='#ff8a5c', cloth=['#f0e6cf','#d98a5a','#8fb4cc','#e8c06a','#f0e6cf','#b45a55'],
  far='#3c5b80', fard='#2f4b6e', farr='#2a4364', mid=['#304d70','#38557a','#3a4466','#2b476a'], midd=['#213a5a','#27405f','#29314f','#1d3453'], midr=['#182b48','#1c314f','#33283f'], front='#101e33', frontc='#48658a',
  stone='#6f8296', stoned='#435872', stonec='#c2ccce', water='#1b3350', waterc='#5f82a4', cat='#0b1524', catc='#6c88a5', metal='#c2ccce', copper='#4f8a86', copperd='#2f5f66', copperc='#a9d2c4', wood='#7a5340', woodd='#4b3436', skin='#e9b58d')
day=Pal(day=1,
  walls=['#f3e6cb','#e9cf9f','#c4735a','#dfe4dc','#e6b894','#b9ccd3'], shade=['#cdbf a5'.replace(' ',''),'#c0a474','#93503f','#b3bfbe','#bd8e6d','#8ea7b3'],
  slate=['#5d7f9e','#6b8baa','#52728f'], tile=['#c66d4b','#b65e42'], rcut='#2f4d6b', tcut='#7c3527',
  edge='#ffffff', ink='#22394f', cut='#fffdf5', trim='#fffdf6', trimd='#8397a6', lit='#4a6780', lit2='#5c7a92', pane='#3b566e', glint='#b9d0de',
  chim=['#b8654c','#a9563f'], chims=['#83402f','#78392b'], pot='#d98a5f', smoke='#ffffff', leaf='#6f9a68', leafd='#456d4c', flower='#d8482f', cloth=['#fffdf6','#d9623f','#4f83a8','#f2bd4e','#fffdf6','#b13f3a'],
  far='#a9c1d2', fard='#93aec3', farr='#84a2ba', mid=['#d8dcd6','#c9d4da','#dcc9b6','#d3dbdc'], midd=['#adb9bf','#9fb1bf','#b39c8b','#a9b8c0'], midr=['#7f9cb5','#8aa5bc','#c4907c'], front='#3c5a77', frontc='#8fadc6',
  stone='#d9d3c3', stoned='#a9a698', stonec='#fffdf5', water='#8fb3c4', waterc='#f2f8f6', cat='#1f3043', catc='#8aa0b4', metal='#22394f', copper='#6fa99c', copperd='#4a8279', copperc='#d3ece0', wood='#8f5a3c', woodd='#63402f', skin='#e2a679')
def window(x,y,w,h,c,r,lit=None,arch=0,shut=None,box=0,frame=1.6,cross=(2,3)):
    """a window: casing, glass, bars, a sill; by night somebody may be at home"""
    lit=r.random()<.56 if lit is None else lit; f=frame; s=''
    def shape(e):
        X,Y,W,H=x-e,y-e,w+2*e,h+2*e
        return f'M{n(X)} {n(Y+H)}V{n(Y+W/2)}A{n(W/2)} {n(W/2)} 0 0 1 {n(X+W)} {n(Y+W/2)}V{n(Y+H)}Z' if arch==1 else f'M{n(X)} {n(Y+H)}V{n(Y+2.5)}Q{n(X+W/2)} {n(Y-2.5)} {n(X+W)} {n(Y+2.5)}V{n(Y+H)}Z' if arch==2 else f'M{n(X)} {n(Y)}h{n(W)}v{n(H)}h{n(-W)}Z'
    if shut: s+=rect(x-f-w*.5,y,w*.5-.5,h,shut)+rect(x+w+f+.5,y,w*.5-.5,h,shut)+line(''.join(f'M{n(a)} {n(y+h*k)}h{n(w*.5-2.4)}' for a in (x-f-w*.5+1,x+w+f+1.4) for k in (.2,.35,.5,.65,.8)),c.ink,.6,.55,'butt')
    s+=f'<path fill="{c.trim if not (lit and not c.day) else c.ink}" d="{shape(f)}"/><path fill="{(c.lit if r.random()<.75 else c.lit2) if lit else c.pane}" d="{shape(0)}"/>'
    if not lit: s+=f'<path fill="{c.glint}" opacity=".75" d="M{n(x+w*.12)} {n(y+h*.55)}L{n(x+w*.6)} {n(y+h*.2)}h{n(w*.25)}L{n(x+w*.12)} {n(y+h*.75)}Z"/>'
    elif r.random()<.45: s+=f'<path fill="{c.lit2 if not c.day else c.glint}" d="M{n(x)} {n(y+(w*.4 if arch==1 else 0))}h{n(w*.34)}Q{n(x+w*.28)} {n(y+h*.6)} {n(x)} {n(y+h*.8)}ZM{n(x+w)} {n(y+(w*.4 if arch==1 else 0))}h{n(-w*.34)}Q{n(x+w*.72)} {n(y+h*.6)} {n(x+w)} {n(y+h*.8)}Z"/>'
    a,b=cross; d=''.join(f'M{n(x+w*i/a)} {n(y+(w*.02 if arch==1 else 0))}V{n(y+h)}' for i in range(1,a))+''.join(f'M{n(x)} {n(y+h*i/b)}h{n(w)}' for i in range(1,b))
    s+=line(d,c.ink if lit and not c.day else c.trim,1.1 if w<20 else 1.6,1,'butt')
    s+=rect(x-f-1.4,y+h+f-.4,w+2*f+2.8,2,c.stonec if c.day else c.trimd)
    if box: s+=flowers(x-1.5,y+h+f+1.2,w+3,c,r)
    return s
def flowers(x,y,w,c,r):
    s=''; d=''; e=''
    k=x+1
    while k<x+w-1: q=r.uniform(2,3.6); d+=f'M{n(k-q)} {n(y)}Q{n(k-q*.8)} {n(y-q*2)} {n(k)} {n(y-q*1.8)} {n(k+q)} {n(y-q*1.6)} {n(k+q)} {n(y)}Z'; e+=f'M{n(k+r.uniform(-2,2))} {n(y-q*r.uniform(1,2))}h.1'; k+=3.4
    return f'<path fill="{c.leaf}" d="{d}"/>'+line(e,c.flower,2.3)+rect(x,y-.6,w,3.6,c.wood)
def pots(x,y,k,c,r,s=1):
    g=''
    for i in range(k):
        a=x+i*6.4*s; h=r.uniform(7,10)*s; g+=f'<path fill="{c.pot}" d="M{n(a)} {n(y)}l{n(.7*s)} {n(-h)}h{n(3.2*s)}l{n(.7*s)} {n(h)}Z"/>'+rect(a+.1*s,y-h-1*s,4.4*s,1.8*s,c.pot)+f'<path fill="{c.ink}" opacity=".35" d="M{n(a+2.9*s)} {n(y)}l{n(.1*s)} {n(-h)}h{n(1*s)}l{n(.6*s)} {n(h)}Z"/>'
    return g
def chimney(x,y,w,h,c,r,k=2,depth=5,lean=0,i=0,smoke=0):
    """y is where it comes out of the roof (it goes on below it)"""
    l=lean; g=smokes(x+l+4,y-h-10,c,smoke) if smoke else ''
    g+=pots(x+l+1.5,y-h-2,k,c,r)
    g+=poly([(x,y+4),(x+l,y-h),(x+w+l,y-h),(x+w,y+4)],c.chim[i])+poly([(x+w,y+4),(x+w+l,y-h),(x+w+l+depth,y-h),(x+w+depth,y+4)],c.chims[i])
    g+=rect(x+l-1.8,y-h-3,w+3.6,4.2,c.chim[i])+rect(x+l+w+1.8,y-h-3,depth-.4,4.2,c.chims[i])+line(f'M{n(x+l-1.8)} {n(y-h-2.6)}h{n(w+3.6)}',c.edge,1,.75,'butt')
    g+=bricks(x+1,y-h+2,w-1,h-2,c.ink,.45,r,.045)
    return g
def smokes(x,y,c,s=1):
    """drawn as a ribbon that curls and thins"""
    return f'<path fill="{c.smoke}" opacity="{.42 if not c.day else .8}" transform="translate({n(x)} {n(y)}) scale({n(s)})" d="M-1.5 0C-5-9 4-14 1-23-3-33-12-34-9-45-7-53 3-54 2-63 1-69-4-72-10-72-3-75 7-71 8-62 9-52-1-51-2-44-3-36 7-33 8-22 9-12 0-9 2 0Z"/><path fill="{c.smoke}" opacity="{.25 if not c.day else .5}" transform="translate({n(x)} {n(y)}) scale({n(s)})" d="M10-66C16-72 14-80 7-84 17-84 22-74 16-66 15-62 11-61 10-66Z"/>'
def dormer(x,y,w,h,c,r,wall,shade,roof,lit=None,kind=0,back=16):
    """a dormer standing in a slope: y is its sill"""
    f=3; g=poly([(x+w,y),(x+w,y-h),(x+w+back,y-h)],'#0d1a2d' if not c.day else '#22394f',' opacity=".45"')
    if kind==0:
        a=w*.52; g+=poly([(x+w/2,y-h-a),(x+w/2+back,y-h-a),(x+w+back+f,y-h+2),(x+w+f,y-h+2)],roof)
        g+=poly([(x,y),(x,y-h),(x+w/2,y-h-a+2),(x+w,y-h),(x+w,y)],wall)
        g+=line(f'M{n(x-f)} {n(y-h+2)}L{n(x+w/2)} {n(y-h-a)} {n(x+w+f)} {n(y-h+2)}',c.trim if c.day else c.trimd,2.2)
    elif kind==1:
        g+=f'<path fill="{roof}" d="M{n(x-f)} {n(y-h+1)}Q{n(x+w/2)} {n(y-h-w*.62)} {n(x+w+f)} {n(y-h+1)}h{n(back*.7)}Q{n(x+w/2+back*.7)} {n(y-h-w*.62)} {n(x+w*.62)} {n(y-h-w*.29)}Z"/><path fill="{wall}" d="M{n(x)} {n(y)}V{n(y-h)}Q{n(x+w/2)} {n(y-h-w*.46)} {n(x+w)} {n(y-h)}V{n(y)}Z"/>'
        g+=f'<path fill="none" stroke="{c.trim if c.day else c.trimd}" stroke-width="2.2" stroke-linecap="round" d="M{n(x-f)} {n(y-h+1)}Q{n(x+w/2)} {n(y-h-w*.62)} {n(x+w+f)} {n(y-h+1)}"/>'
    else:
        g+=poly([(x-f,y-h+1),(x+3,y-h-6),(x+w+back,y-h-6),(x+w+f,y-h+1)],roof)+rect(x,y-h,w,h,wall)+line(f'M{n(x-f)} {n(y-h+1)}H{n(x+w+f)}',c.trim if c.day else c.trimd,2)
    ww=w*.6; hh=h*.72; g+=window(x+(w-ww)/2,y-hh-2.5,ww,hh,c,r,lit,arch=1 if kind==1 else 0,frame=1.3,cross=(2,2))
    return g
