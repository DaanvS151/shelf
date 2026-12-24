from houses import *
def at(x,y,s,g,flip=0): return f'<g transform="translate({n(x)} {n(y)}) scale({n(-s if flip else s)} {n(s)})">{g}</g>'
def cat_walk(c):
    """on its way along a ridge, tail up; 100 long, feet at 0"""
    g=f'<path fill="{c.cat}" d="M-36-24C-50-30-57-45-53-61C-51.500-67-44.500-66-45.500-59.500C-47.500-48-42-39.500-31-36.500C-18-41-2-35 13-38C19-39.500 23-43 26-47.500L26.500-59 33-52.500Q36.500-53.300 39.500-52L46-57.500 46.300-47C49-44.500 51.500-41.500 51-39.500C50-36.500 44-34.500 39-34.500C35-30 33-25 32.500-19C33-13 35.500-8 37.500-3.500C39-.500 37.500.200 35 .200H31.500C30.300.200 29.500-.600 29-1.800C27-7 24.500-12 22-16.500C20.500-11 18.500-6 17.500-2.200C17.200-.600 16.500.200 15 .200H10.500C8.500.200 8.700-1.700 10-3.200C11.500-8 11.500-13 11-18.500C2-15.500-7-15.500-14.500-17.500C-15-12-16.500-7-18-2.300C-18.500-.700-19.300.200-20.800.200H-25C-27.200.200-27-1.800-25.600-3.200C-24.200-6.500-24.600-9.500-26-12.500C-29.500-9.500-33-6-35.300-2.200C-36-.900-37 .200-38.500.200H-42.500C-44.700.200-44.500-2-43-3.300C-39-7.500-36.500-12-36-17Z"/>'
    # the moon along its back, and hair
    return g+line('M-30-34.500C-18-38.500-2-33.300 12-36M28-54.500V-49M-52-59C-54-47-49-34-38-27.500',c.catc,1.6)+line('M-26-29l-3 7M-19-31l-2.500 7M-10-30l-1.500 6M0-29l-1 5M9-31l0 6M19-34l1 7M26-37l1.500 7',c.catc,1.1,.8)+f'<circle cx="43" cy="-44.500" r="1.500" fill="{c.lit if not c.day else "#f2bd4e"}"/>'
def cat_sit(c):
    """from behind, on a sill, its tail hanging over the edge; sits at 0"""
    g=f'<path fill="{c.cat}" d="M-9.500-43C-14.500-47.500-15.500-56-12-61.500L-13.500-73.500-4.800-66.800Q0-68 4.800-66.800L13.500-73.500 12-61.500C15.500-56 14.500-47.500 9.500-43C17.500-35 22.500-22 22.500-11C22.500-6 21.500-3 19.500-.500C24 1 27 5 26.500 11C26 18 21 23 21.500 29C21.800 32 24 33.500 26.500 32.500C29.500 31.500 31.500 34.500 29 36.500C24 40 16.500 37 16 30C15.500 22 20.500 17 20.500 11C20.500 6 16 4.500 10 4.200L4 1H-16C-21-1.500-22.500-6-22.500-11C-22.500-22-17.500-35-9.500-43Z"/>'
    return g+line('M-11.500-60.500C-14-55-13-49-9-45C-16-37-20.500-25-20.300-12M-12-70L-11-63',c.catc,1.7)+line('M-14-31l3 5M-17-23l3.500 5M-18.500-14l3.500 5M-7-39l1.500 5M0-40v6M7-39l-1.500 5M13-30l-3 5M16-21l-3.500 5M0-29v7M-7-28l1 6M7-28l-1 6',c.catc,1.1,.7)
def pigeon(c,k=0):
    """standing, facing right; 30 long"""
    b='#7d95ad' if not c.day else '#8b9fb3'; d='#3d5672' if not c.day else '#56708a'
    return f'<path fill="{b}" d="M-17-5.500L-9-12.500C-5-17.500 0-19 3.500-21C4.500-25.500 8.500-27.500 11.500-26C13.500-25 14.200-23.300 14-21.500L17-19.800 13.600-19C13.500-13 10-6.500 3-5C-2-4-8-5-10-6.500L-17.500-3.500Z"/><path fill="{d}" d="M-17-5.500L-9-12.500C-5-15.500 0-16 3-14.500C4-10.500-1-7-10-6.500L-17.500-3.500ZM3.500-21C6-19 10-18.500 13.800-19.300C13.700-17.600 13.400-16 12.800-14.500C9.500-13.500 5-14.800 3-18Z"/>'+line('M1-5V0H4M5-5.300V0H8',c.pot,1.5)+f'<circle cx="11" cy="-22.700" r="1" fill="{c.flower}"/>'+line('M-9-9.500L-1-11.500M-6-8L0-9.500',c.glint,1,.8)
def bird(x,y,s,c,up=0):
    a=[ 'M-14-3C-9-9-4-7 0-1C5-8 10-10 15-6C10-6 5-3 1.500 3C0 4-1.500 3.500-2 2.500C-5-2-9-4-14-3Z','M-13 3C-10-3-5-5-.500-1.500C2-7 6-13 12-13C9-9 6-3 3.500 2C2 4 0 4 0 4C-4 0-8 1-13 3Z'][up]
    return at(x,y,s,f'<path fill="{c.ink if c.day else c.trimd}" d="{a}"/>')
def telescope(c):
    """on three legs, looking up to the right; 0 is the floor"""
    m=c.wood; g=line('M0-46L-17 0M0-46L16 0M0-46L3-1',c.woodd,3.6)+line('M0-46L-17 0M0-46L2.200-1',c.pot if not c.day else c.wood,1.4)+line('M-8.500-22H8',c.woodd,1.6)
    t=f'<g transform="translate(0 -50) rotate(-38)"><path fill="{c.wood}" d="M-26-5H10V5H-26Z"/><path fill="{c.metal if not c.day else "#d9a441"}" d="M10-6.500H34V6.500H10ZM34-8H39V8H34ZM-29-6H-25V6H-29ZM-38-3H-29V3H-38ZM-41-4H-38V4H-41Z"/><path fill="{c.ink}" opacity=".35" d="M-38 1H-29V3H-38ZM-29 2H-25V6H-29ZM-25 1.500H10V5H-25ZM10 2H34V6.500H10ZM34 3H39V8H34Z"/><path fill="#fff" opacity=".5" d="M-24-3.600H8V-2.400H-24ZM12-5H32V-3.400H12Z"/></g>'
    return g+t+f'<circle cx="0" cy="-47" r="4" fill="{c.metal if not c.day else "#d9a441"}"/>'
def washing(x0,y0,x1,y1,c,items,sag=9):
    """a line with the wash on it; the wind comes from the left"""
    q=lambda t:((1-t)**2*x0+2*t*(1-t)*(x0+x1)/2+t*t*x1,(1-t)**2*y0+2*t*(1-t)*((y0+y1)/2+sag)+t*t*y1); g=line(f'M{n(x0)} {n(y0)}Q{n((x0+x1)/2)} {n((y0+y1)/2+sag)} {n(x1)} {n(y1)}',c.trimd if not c.day else c.ink,1)
    W={'shirt':(26,'M-8 0C-5 2.500 5 2.500 8 0L16 5 12.500 14 8.500 12C8.500 19 10.500 25 11 31C5 33-4 30-8 32C-8 25-9 19-9 12L-14.500 13-16 4.500Z','M4 4V28M-5 14C-4 20-5 25-5 28M9 6L7 12'),
       'trousers':(20,'M-8 0H8C9 8 11 22 13 34L6 35C5 26 2 16 .500 10C0 18 0 27-1 35L-8 34.500C-9 22-9 10-8 0Z','M-8 3H8M4 6C5 12 7 24 9 32M-5 6C-5 16-5 26-4 32'),
       'sheet':(34,'M-17 0H17C18 9 16 18 19 28C11 31 4 26-4 28.500C-9 30-13 28-16 29C-15 19-18 9-17 0Z','M-9 3C-8 12-10 19-8 26M2 3C3 11 1 18 3 25M11 3C12 11 10 18 13 26'),
       'sock':(8,'M-3 0H3V9C5 11 9 12 9 15 9 18 3 18 0 15.500-2 14-3 12-3 9Z','M-3 3H3'),
       'dress':(24,'M-6 0L-2 3H2L6 0 9 6 6 10C7 16 13 25 15 33C7 36-6 33-13 35C-10 25-6 16-6 10L-9 6Z','M-6 10H6M-3 13C-4 20-7 26-8 32M3 13C4 20 7 26 8 32'),
       'towel':(18,'M-8 0H8C9 8 7 15 10 23C4 25-3 22-7 24C-6 16-9 8-8 0Z','M-7.500 17C-3 16 4 18 8.500 17M-7.500 19.500C-3 18.500 4 20.500 9 19.500')}
    L=abs(x1-x0); u=6
    for k,(name,col) in enumerate(items):
        w,d,e=W[name]; t=(u+w/2)/L; X,Y=q(t); g+=f'<g transform="translate({n(X)} {n(Y)}) rotate({[-3,2,-1,3][k%4]})"><path fill="{c.cloth[col]}" d="{d}"/>'+line(e,c.ink,1.1,.35)+line(f'M{n(-w*.28)}-1.500v4M{n(w*.28)}-1.500v4',c.pot,1.7)+'</g>'; u+=w+5
    return g
def weathercock(c):
    m=c.metal
    return line('M0 0V-30M-15-9H15M-13-9l3-3M15-9l-4-3.200M15-9l-4 3.200',m,1.7)+f'<path fill="{m}" d="M-13-33C-18-37-19-45-15-50C-14-45-11-43-9-42C-10-46-9-49-8-51C-6-45-3-41 1-40C4-41 5-44 5-47C3-49 4-51 6-51C6-54 8-54 9-52C10-54 12-53 12-51C14-51 14-49 13-48C14-47 16-46 17-45.500L13-44.500C13-42 14-41 13-40C13-34 8-29 2-28.500C-4-28-10-30-13-33Z"/>'
def clocktower(x,base,c,r,w=62,h=150,up=1.55,cock=None):
    """square tower: bells, clock, a steep roof with four little ones round it and a cock on top. h is up to the roof"""
    W=c.walls[0]; S=c.shade[0]; dep=22; t=base-h; m=x+w/2; g=''
    R=c.slate[0] if not c.day else c.slate[2]
    # the roof first: spire in two planes and the side
    def spire(px,pw,py,ph,pd,big):
        s=poly([(px+pw/2+pd*.4,py-ph),(px+pw+1.500,py),(px+pw+pd+1.5,py-2)],'#0f2038' if not c.day else '#41617f')+poly([(px-1.5,py),(px+pw/2+pd*.4,py-ph),(px+pw+1.500,py)],R)
        if big:
            s+=courses((px+pw/2+pd*.4,py-ph),(px+pw/2+pd*.4+.1,py-ph),(px+pw,py),(px,py),int(ph/7),c.rcut,.9,.5,r,8,.35)
        return s+line(f'M{n(px-1.5)} {n(py)}L{n(px+pw/2+pd*.4)} {n(py-ph)}',c.edge,2 if big else 1.4,.9)
    g+=at(m+dep*.4-1,t-w*up-3,.64,cock or weathercock(c))+spire(x+w+dep-13,12,t-8,30,6,0)+spire(x+dep*.5-2,11,t-8,28,5,0)
    g+=spire(x+3,w-6,t-5,w*up-5,dep-2,1)
    # a little window in the spire
    g+=at(m+1,t-22,1,poly([(-7,2),(0,-13),(8,2)],c.trim if c.day else c.trimd)+f'<path fill="{c.lit if not c.day else c.pane}" d="M-3.200 1V-3A3.200 3.200 0 0 1 3.200-3V1Z"/>')
    g+=poly([(x+w,base),(x+w,t),(x+w+dep,t-3),(x+w+dep,base)],S)+cuts([(x+w,t+8),(x+w+dep,t+5),(x+w+dep,base),(x+w,base)],65,7,1.8,c.ink,.45,.3,1,r)
    g+=rect(x,t,w,h,W)+cuts([(x,t),(x+w*.3,t),(x+w*.3,base),(x,base)],0,8,1.7,c.cut,.4 if not c.day else .7,.25,.9,r)+cuts([(x+w*.72,t),(x+w,t),(x+w,base),(x+w*.72,base)],0,5.5,1.7,S,.95,.3,1,r,1)
    # quoins
    for k in range(int(h/11)): g+=rect(x-.8,t+6+k*11,7 if k%2 else 4.500,5.500,c.stone if c.day else c.trimd)
    # string courses
    def band(y,o=2,hh=3.4): return rect(x-o,y,w+2*o,hh,c.trim if c.day else c.trim)+poly([(x+w+o,y),(x+w+dep+o,y-3),(x+w+dep+o,y-3+hh),(x+w+o,y+hh)],c.trimd)
    # the bells: two arches with louvres
    y=t+12
    for k in (0,1):
        a=x+w*(.13+.41*k); b=w*.33; H=30
        g+=f'<path fill="{c.trim if c.day else c.trimd}" d="M{n(a-2)} {n(y+H)}V{n(y+b/2)}A{n(b/2+2)} {n(b/2+2)} 0 0 1 {n(a+b+2)} {n(y+b/2)}V{n(y+H)}Z"/><path fill="{c.ink}" d="M{n(a)} {n(y+H)}V{n(y+b/2)}A{n(b/2)} {n(b/2)} 0 0 1 {n(a+b)} {n(y+b/2)}V{n(y+H)}Z"/>'
        g+=f'<path fill="{c.lit2 if not c.day else "#d9a441"}" d="M{n(a+b/2-6)} {n(y+22)}C{n(a+b/2-3)} {n(y+20)} {n(a+b/2-4.5)} {n(y+10)} {n(a+b/2)} {n(y+9.500)}C{n(a+b/2+4.5)} {n(y+10)} {n(a+b/2+3)} {n(y+20)} {n(a+b/2+6)} {n(y+22)}ZM{n(a+b/2-1.600)} {n(y+22)}h3.200v2.400h-3.200Z"/>'
        g+=line(''.join(f'M{n(a)} {n(y+j)}h{n(b)}' for j in (27,)),c.trimd,1.5)
    g+=poly([(x+w+dep*.25,t+42),(x+w+dep*.25,t+18),(x+w+dep*.5,t+11),(x+w+dep*.75,t+17),(x+w+dep*.75,t+41)],c.ink)
    g+=band(t+47)+rect(x-3,t-5,w+6,6,c.trim)+poly([(x+w+3,t-5),(x+w+dep+3,t-8),(x+w+dep+3,t-2),(x+w+3,t+1)],c.trimd)
    # the clock
    cy=t+47+w*.5+4; R2=w*.39
    g+=f'<circle cx="{n(m)}" cy="{n(cy)}" r="{n(R2+3.500)}" fill="{c.ink}"/><circle cx="{n(m)}" cy="{n(cy)}" r="{n(R2+1.500)}" fill="{c.lit2 if not c.day else "#d9a441"}"/><circle cx="{n(m)}" cy="{n(cy)}" r="{n(R2)}" fill="{c.lit if not c.day else c.trim}"/>'
    g+=line(''.join(f'M{n(m+math.sin(a)*R2*.76)} {n(cy-math.cos(a)*R2*.76)}L{n(m+math.sin(a)*R2*.92)} {n(cy-math.cos(a)*R2*.92)}' for a in [i*math.pi/6 for i in range(12)]),c.ink,2,1,'butt')
    g+=line(f'M{n(m-2)} {n(cy+3)}L{n(m+R2*.36)} {n(cy-R2*.38)}',c.ink,3)+line(f'M{n(m+1)} {n(cy+4)}L{n(m-R2*.3)} {n(cy-R2*.66)}',c.ink,2.200)+f'<circle cx="{n(m)}" cy="{n(cy)}" r="2.600" fill="{c.ink}"/>'
    g+=band(cy+R2+8)
    yy=cy+R2+18
    if yy<base-24: g+=window(m-6,yy,12,22,c,r,1,arch=1,cross=(2,3))
    return g
def dome(x,base,c,r,R=62,h=60):
    """a round church: drum with windows, ribs, a lantern with a ball. x is the middle"""
    t=base-h; g=''; T=c.trim
    ry=R*1.06; top=t-ry
    # lantern
    g+=rect(x-1,top-52,2,14,c.metal)+f'<circle cx="{x}" cy="{n(top-40)}" r="3.600" fill="{c.lit2 if not c.day else "#d9a441"}"/>'+f'<path fill="{c.copper}" d="M{n(x-11)} {n(top-25)}Q{n(x-9)} {n(top-37)} {n(x)} {n(top-38)}Q{n(x+9)} {n(top-37)} {n(x+11)} {n(top-25)}Z"/><path fill="{c.copperd}" d="M{x} {n(top-38)}Q{n(x+9)} {n(top-37)} {n(x+11)} {n(top-25)}H{n(x+3)}Q{n(x+4)} {n(top-34)} {x} {n(top-38)}Z"/>'
    g+=rect(x-9,top-25,18,24,c.walls[0])+rect(x+3,top-25,6,24,c.shade[0])+rect(x-13,top-26,26,3,T)+rect(x-13,top-2,26,5,T)
    for k in (-5.500,0,5.500): g+=f'<path fill="{c.lit if not c.day else c.pane}" d="M{n(x+k-1.700)} {n(top-3)}v-13a1.700 1.700 0 0 1 3.400 0v13Z"/>'
    # the dome: light side, shade side, ribs that follow its roundness
    g+=f'<path fill="{c.copper}" d="M{n(x-R)} {t}C{n(x-R)} {n(t-ry*.68)} {n(x-R*.5)} {n(top+2)} {x} {top}C{n(x+R*.5)} {n(top+2)} {n(x+R)} {n(t-ry*.68)} {n(x+R)} {t}Z"/>'
    g+=f'<path fill="{c.copperd}" d="M{n(x+R*.1)} {top}C{n(x+R*.5)} {n(top+2)} {n(x+R)} {n(t-ry*.68)} {n(x+R)} {t}H{n(x+R*.38)}C{n(x+R*.46)} {n(t-ry*.5)} {n(x+R*.32)} {n(t-ry*.86)} {n(x+R*.1)} {top}Z"/>'
    ribs=''
    for u in (-.8,-.5,-.17,.17,.5,.8): ribs+=f'M{n(x+R*u)} {t}C{n(x+R*u)} {n(t-ry*.62)} {n(x+R*u*.55)} {n(top+3)} {n(x+R*u*.12)} {n(top+1)}'
    g+=line(ribs,c.copperc,1.8,.75)
    hat=''
    for u in (-.92,-.66,-.36): 
        for k in range(9):
            q=(k+.5)/9; half=math.sqrt(max(0,1-(q*.96)**2)); yy=t-ry*q; X=x+R*u*half
            hat+=f'M{n(X)} {n(yy)}l{n(r.uniform(5,11)*half)} {n(r.uniform(-1,0))}'
    g+=line(hat,c.copperc,1.3,.7)
    hat=''
    for u in (.3,.55,.8):
        for k in range(12):
            q=(k+.5)/12; half=math.sqrt(max(0,1-(q*.96)**2)); yy=t-ry*q; X=x+R*u*half
            hat+=f'M{n(X)} {n(yy)}l{n(r.uniform(6,14)*half)} {n(r.uniform(0,1.5))}'
    g+=line(hat,c.ink,1.5,.4)
    for u in (-.33,.02,.36): # round windows low in the dome
        g+=f'<ellipse cx="{n(x+R*u)}" cy="{n(t-R*.2)}" rx="{n(4.500-abs(u)*2)}" ry="5" fill="{T}"/><ellipse cx="{n(x+R*u)}" cy="{n(t-R*.2)}" rx="{n(3-abs(u)*1.500)}" ry="3.500" fill="{c.lit if not c.day else c.pane}"/>'
    # the drum
    g+=rect(x-R+3,t,2*R-6,base-t,c.walls[0])+rect(x+R*.42,t,R*.58-3,base-t,c.shade[0])+rect(x-R-4,t-2,2*R+8,5,T)+rect(x-R-1,t+5,2*R+2,2.400,c.trimd)
    g+=cuts([(x-R+3,t+8),(x-R*.5,t+8),(x-R*.5,base),(x-R+3,base)],0,7,1.700,c.cut,.45,.3,.9,r)+cuts([(x+R*.2,t+8),(x+R-3,t+8),(x+R-3,base),(x+R*.2,base)],0,6,1.700,c.ink,.35,.3,.9,r,1)
    for k in range(7):
        a=(k-3)/3.500; X=x+math.sin(a*1.35)*R*.98; ww=8.500*math.cos(a*1.25)+1.500
        g+=window(X-ww/2,t+11,ww,18,c,r,1 if k%3!=1 else 0,arch=1,cross=(2,3) if ww>6 else (1,3),frame=1.500)
        if k<6: Y=x+math.sin((k-2.500)/3.500*1.35)*R*.98; g+=rect(Y-1.600,t+7,3.200,base-t-7,T if k<3 else c.trimd)
    return g
def reader(x,y,c,r,w=74,h=70):
    """a big dormer with somebody reading by a lamp. y is the sill"""
    roof=c.slate[1]; W=c.walls[0]; S=c.shade[0]; m=x+w/2; b=30; g=''
    g+=poly([(x+w,y+6),(x+w,y-h+6),(x+w+b,y-h+6)],c.ink,' opacity=".4"')+poly([(m,y-h-34),(m+b,y-h-34),(x+w+b+6,y-h+10),(x+w+6,y-h+10)],roof)+courses((m,y-h-34),(m+b,y-h-34),(x+w+b+6,y-h+10),(x+w+6,y-h+10),6,c.rcut,.9,.5,r)
    g+=poly([(x,y+6),(x,y-h+6),(m,y-h-31),(x+w,y-h+6),(x+w,y+6)],W)+cuts([(x,y+6),(x,y-h+6),(x+w*.2,y-h-9),(x+w*.2,y+6)],0,6,1.600,c.cut,.5,.3,1,r)+cuts([(x+w*.82,y-h-6),(x+w,y-h+6),(x+w,y+6),(x+w*.82,y+6)],0,5,1.600,S,1,.3,1,r,1)
    g+=line(f'M{n(x-6)} {n(y-h+11)}L{n(m)} {n(y-h-34)}',c.edge,4)+line(f'M{n(m)} {n(y-h-34)}L{n(x+w+6)} {n(y-h+11)}',c.trim if c.day else c.trimd,4)+line(f'M{n(x+2)} {n(y-h+8)}L{n(m)} {n(y-h-27.500)} {n(x+w-2)} {n(y-h+8)}',c.ink,1.200,.5)
    # the glass: an arch, lit in any light
    a,q=x+11,w-22; ty=y-h+14
    A=lambda e:f'M{n(a-e)} {n(y)}V{n(ty+q*.32)}Q{n(a-e)} {n(ty-e)} {n(a+q/2)} {n(ty-e)}T{n(a+q+e)} {n(ty+q*.32)}V{n(y)}Z'
    L='#ffd071' if not c.day else '#e9c680'; L2='#ffb650' if not c.day else '#d9ac5e'
    g+=f'<path fill="{c.trim}" d="{A(3.200)}"/><path fill="{L}" d="{A(0)}"/>'
    # books on a shelf behind
    g+=f'<path fill="{L2}" d="M{n(a)} {n(y-34)}h{n(q)}v2.500h{n(-q)}Z"/>'
    k=a+q*.56
    for bw,bh,cc in ((3,11,2),(2.500,9,1),(3.500,12,5),(2.500,10,2),(3,8,3),(2.500,11,1)): 
        if k+bw<a+q: g+=rect(k,y-34-bh,bw,bh,['','#c2603f','#3c6285','#d98a3c','','#8f3f45'][cc]); k+=bw+.4
    # the lamp on the left
    g+=line(f'M{n(a+8)} {n(y)}V{n(y-19)}M{n(a+4)} {n(y-1)}h8',c.ink,1.800)+f'<path fill="#fff3cf" d="M{n(a+3)} {n(y-18)}L{n(a+5.500)} {n(y-27)}h5L{n(a+13)} {n(y-18)}Z"/>'
    # who reads: head bent, hair in a knot, the book open in both hands
    I=c.ink; X=a+q*.62
    g+=f'<g transform="translate({n(X)} {n(y)})"><path fill="{I}" d="M-12 0C-13-12-9-20 1-23C10-22 16-14 17 0Z"/><path fill="{c.skin}" d="M-3-24C-7.500-25-9.500-29-9-33C-11-33.500-10.500-35-9-36.500C-8-41-3-43 1.500-41C6-39 6.500-32 4.500-27L5-20-2-20Z"/><path fill="{"#4a2a2c" if c.day else "#33222f"}" d="M-9-36.500C-9-43-2-46 4-43C6-46.500 12-46 12-41.500C12-38 9.500-36.500 8-37C8.500-32 7-27 4.500-26C3.500-29 1.500-31-.500-33C-2-35.500-5-36-9-36.500Z"/>'
    g+=f'<path fill="{c.flower}" d="M-12 0C-13-12-9-20 1-23C10-22 16-14 17 0H6C6-6 3-11-1-12C-5-10-8-6-9 0Z" opacity=".9"/><path fill="#fff8e6" d="M-22-12C-18-15.500-14-14.500-12-12.500C-10-15-6-16-2-14L-1-3C-5-5-9-4-11-2C-13-4-17-4.500-21-2Z"/><path fill="{c.clothbook if "clothbook" in c else "#3c6285"}" d="M-23-12L-22-1C-17-3.500-13-3-11-.500C-9-3-5-4 0-2L-1-13.500 0-14 1-1C-4-2.500-8-2-11 1C-14-2-18-2-23 .500L-24-12Z"/>'+line('M-12-12.500L-11-2M-19-11.500l5 .800M-18.700-9l5 .800M-9-11.500l5-1M-9-9l5-1',I,.8,.7)+f'<path fill="{c.skin}" d="M-1-10C2-10.500 4-8 2-6C0-5-2-6-1-10Z"/></g>'
    g+=line(f'M{n(a+q/2)} {n(ty)}V{n(ty+14)}M{n(a+1)} {n(ty+14)}h{n(q-2)}',c.trim if c.day else c.trimd,1.800,1,'butt')
    g+=rect(a-7,y,q+14,4,c.trim)+flowers(a-3,y+7,q*.4,c,r)
    return g
def loft(x,y,c,r):
    """a pigeon loft on posts, with its birds. y is the roof it stands on; 90 wide"""
    g=line(f'M{n(x+10)} {n(y+4)}V{n(y-22)}M{n(x+68)} {n(y+4)}V{n(y-22)}M{n(x+84)} {n(y-2)}V{n(y-24)}M{n(x+10)} {n(y-2)}L{n(x+66)} {n(y-22)}M{n(x+68)} {n(y-2)}L{n(x+12)} {n(y-22)}',c.woodd,3.200,1,'butt')
    w=78; W=c.wood; t=y-66
    g+=poly([(x+w,t),(x+w+16,t-3),(x+w+16,y-25),(x+w,y-22)],c.woodd)+rect(x,t,w,44,W)+line(''.join(f'M{n(x+k)} {t}V{n(y-22)}' for k in range(8,78,9)),c.ink,1,.4,'butt')
    g+=line(''.join(f'M{n(x+k+r.uniform(1,6))} {n(t+r.uniform(3,14))}v{n(r.uniform(6,20))}' for k in range(1,75,7)),c.cut,1,.4)
    g+=poly([(x-7,t+3),(x+8,t-22),(x+w+4,t-22),(x+w+22,t-1),(x+w+7,t+3)],c.tile[0])+scales((x+8,t-22),(x+w+4,t-22),(x+w+7,t+3),(x-7,t+3),3,c.tcut,1.1,.7,r)+line(f'M{n(x-7)} {n(t+3)}L{n(x+8)} {n(t-22)}H{n(x+w+4)}',c.edge,2)+line(f'M{n(x-7)} {n(t+3.500)}H{n(x+w+7)}',c.trim if c.day else c.trimd,2.200)
    for k in range(4): g+=f'<path fill="{c.trim}" d="M{n(x+7+k*18)} {n(t+23)}v-8a5.500 5.500 0 0 1 11 0v8Z"/><path fill="{c.ink}" d="M{n(x+8.500+k*18)} {n(t+23)}v-7.500a4 4 0 0 1 8 0v7.500Z"/>'
    g+=rect(x-3,t+23,w+6,3,c.trim)+rect(x+5,t+26,68,1.500,c.ink+'77')
    for k in range(3): g+=f'<path fill="{c.ink}" d="M{n(x+16+k*18)} {n(t+40)}v-4a3.600 3.600 0 0 1 7.200 0v4Z"/>'
    g+=at(x+31,t+23,.62,pigeon(c))+at(x+66,t+23,.62,pigeon(c),1)+at(x+48,t-22,.66,pigeon(c))+at(x+24,t-22,.62,pigeon(c),1)
    return g
def tank(x,y,c,r):
    """a wooden water tank on iron legs; 60 wide"""
    g=line(f'M{n(x+4)} {n(y+4)}L{n(x+9)} {n(y-34)}M{n(x+52)} {n(y+4)}L{n(x+47)} {n(y-34)}M{n(x+20)} {n(y+1)}L{n(x+21)} {n(y-34)}M{n(x+38)} {n(y+1)}L{n(x+36)} {n(y-34)}M{n(x+6)} {n(y-6)}L{n(x+47)} {n(y-30)}M{n(x+50)} {n(y-6)}L{n(x+9)} {n(y-30)}M{n(x+6)} {n(y-17)}H{n(x+50)}',c.trimd if not c.day else c.ink,2,1,'butt')
    t=y-84
    g+=rect(x+2,y-37,52,4,c.woodd)+f'<path fill="{c.wood}" d="M{n(x+3)} {t}L{n(x+5)} {n(y-37)}H{n(x+51)}L{n(x+53)} {t}Z"/><path fill="{c.woodd}" d="M{n(x+37)} {t}L{n(x+36)} {n(y-37)}H{n(x+51)}L{n(x+53)} {t}Z"/>'
    g+=line(''.join(f'M{n(x+k)} {n(t+2)}V{n(y-38)}' for k in (10,17,24,31,38,44,49)),c.ink,1,.45,'butt')+line(''.join(f'M{n(x+k)} {n(t+r.uniform(3,10))}v{n(r.uniform(9,26))}' for k in (7,13.500,20,27)),c.cut,1.200,.55)
    g+=line(f'M{n(x+3)} {n(t+9)}Q{n(x+28)} {n(t+13)} {n(x+53)} {n(t+9)}M{n(x+4)} {n(t+23)}Q{n(x+28)} {n(t+27)} {n(x+52)} {n(t+23)}M{n(x+5)} {n(t+37)}Q{n(x+28)} {n(t+41)} {n(x+51)} {n(t+37)}',c.ink,1.800,.8,'butt')
    g+=f'<path fill="{c.slate[0]}" d="M{n(x-2)} {n(t+2)}L{n(x+28)} {n(t-20)}L{n(x+58)} {n(t+2)}Q{n(x+28)} {n(t+8)} {n(x-2)} {n(t+2)}Z"/><path fill="{c.ink}" opacity=".35" d="M{n(x+28)} {n(t-20)}L{n(x+58)} {n(t+2)}Q{n(x+46)} {n(t+5)} {n(x+38)} {n(t+5)}Z"/>'+line(f'M{n(x-2)} {n(t+2)}L{n(x+28)} {n(t-20)}',c.edge,2)+line(f'M{n(x+12)} {n(t-1)}L{n(x+27)} {n(t-16)}M{n(x+24)} {n(t+1)}L{n(x+28)} {n(t-14)}',c.rcut,1,.8)
    return g
