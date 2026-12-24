from figs import *
def bridge(x,y,c,r,w=230,rise=26):
    """three arches over the water, y is the water; the road rises to the middle"""
    top=lambda t:y-34-rise*(1-(2*t-1)**2); W=c.stone; S=c.stoned
    road=[(x+w*i/16,top(i/16)) for i in range(17)]
    g=f'<path fill="{W}" d="{P([(x,y+2)]+road+[(x+w,y+2)])}"/>'
    # blocks
    d=''
    for i in range(3,40):
        t=r.uniform(.03,.94); yy=top(t)+r.uniform(10,30); d+=f'M{n(x+w*t)} {n(yy)}h{n(r.uniform(6,14))}'+('v5' if r.random()<.5 else '')
    g+=line(d,S,1.5,1,'butt')
    for m,a,h in ((.2,25,33),(.5,33,46),(.8,25,33)):
        X=x+w*m
        g+=f'<path fill="{c.stonec if c.day else c.trimd}" d="M{n(X-a-5)} {n(y+2)}A{n(a+5)} {n(h+5)} 0 0 1 {n(X+a+5)} {n(y+2)}Z"/><path fill="{c.ink if not c.day else "#4b6a80"}" d="M{n(X-a)} {n(y+2)}A{n(a)} {n(h)} 0 0 1 {n(X+a)} {n(y+2)}Z"/>'
        g+=line(''.join(f'M{n(X-math.cos(q)*a)} {n(y+2-math.sin(q)*h)}L{n(X-math.cos(q)*(a+5))} {n(y+2-math.sin(q)*(h+5))}' for q in [math.pi*k/9 for k in range(1,9)]),S,1.200,1,'butt')
        g+=f'<path fill="{c.water}" d="M{n(X-a)} {n(y+2)}A{n(a)} {n(h)} 0 0 1 {n(X-a*.86)} {n(y-h*.48)}Q{n(X-a*.3)} {n(y-h*.3)} {n(X+a*.3)} {n(y+2)}Z" opacity=".0"/>'
    # cutwaters
    for m in (.35,.65):
        X=x+w*m; g+=poly([(X-7,y+4),(X-7,y-20),(X,y-30),(X+7,y-20),(X+7,y+4)],W)+poly([(X,y-30),(X+7,y-20),(X+7,y+4),(X,y+4)],S)
    # parapet
    up=[(a,b-9) for a,b in road]; g+=f'<path fill="{W}" d="{P(up+road[::-1])}"/>'+line(P(up,0),c.edge,3.200)+line(P(road,0),S,1.800,1,'butt')
    # a lantern on the top of it, one at each foot
    for t,s in ((.5,1.1),(.98,1)): g+=at(x+w*t,top(t)-10,s,lantern(c))
    return g
def lantern(c):
    g=line('M0 0V-22',c.ink,2.400)
    if not c.day: g+=f'<circle cy="-28" r="18" fill="{c.lit}" opacity=".1"/><circle cy="-28" r="11" fill="{c.lit}" opacity=".14"/>'
    return g+f'<path fill="{c.lit if not c.day else "#f7e3ae"}" d="M-3.500-23L-5-33H5L3.500-23Z"/><path fill="{c.ink}" d="M-6.500-33L0-38.500 6.500-33ZM-4.500-22H4.500V-24H-4.500ZM-.700-24V-33H.700V-24Z"/>'
def barge(c,r):
    """a long house boat, 170 long, 0 is the water line in the middle; its bow is on the right"""
    H='#2a3348' if not c.day else '#33485e'
    g=smokes(-28,-36,c,.55)+rect(-31,-36,6,12,c.ink)+rect(-33,-37.500,10,2.600,c.ink)
    g+=f'<path fill="{c.walls[0]}" d="M-50-27H30L33-10H-53Z"/><path fill="{c.wood}" d="M-55-30H34L37-26.500H-58Z"/>'
    for k in range(5): g+=window(-45+k*15.500,-23,8.500,8.500,c,r,k!=2,frame=1.200,cross=(2,1))
    g+=f'<path fill="{H}" d="M-86-15C-78-13-70-11.500-58-11.500H46C62-12 74-16 88-23C86-10 78 0 68 4H-68C-79 2-85-6-86-15Z"/>'
    g+=f'<path fill="{c.flower if c.day else "#a24a4a"}" d="M-86-15C-78-13-70-11.500-58-11.500H46C62-12 74-16 88-23L87-18.500C74-12 62-8 46-7.500H-58C-70-7.500-78-9-85.500-11Z"/>'+line('M-74-2H-20M-6-2H40M50-3l14-2M-70 1h30M10 1h34',c.cut,1.300,.45)
    g+=line('M-80-13L-92-24M-92-24L-78-27',c.woodd,3)  # tiller
    g+=flowers(42,-13,14,c,r)+flowers(-72,-12.500,10,c,r)
    # a bicycle on the roof
    g+=f'<g fill="none" stroke="{c.ink}" stroke-width="1.500"><circle cx="4" cy="-36" r="6"/><circle cx="22" cy="-36" r="6"/><path d="M4-36L9-44H19L13-36ZM22-36L18.500-46H22M9-44L8-46.500H5.500H11"/></g>'
    return g
def ripples(x0,x1,y0,y1,c,r,k,o=.6):
    d=''
    for _ in range(k):
        y=y0+(y1-y0)*r.random()**1.2; w=r.uniform(8,34)*(.5+(y-y0)/(y1-y0)); x=r.uniform(x0,x1-w); d+=f'M{n(x)} {n(y)}q{n(w/4)}-1.500 {n(w/2)} 0t{n(w/2)} 0'
    return line(d,c.waterc,1.500,o)
def glow(x,y0,y1,w,c,r):
    """a lit window lying in the water, in pieces"""
    d=''; y=y0
    while y<y1: a=w*r.uniform(.5,1.2); d+=f'M{n(x-a/2+r.uniform(-2,2))} {n(y)}h{n(a)}'; y+=r.uniform(3.500,5.500)
    return line(d,c.lit2,2.200,.75) if not c.day else ''
def bookshop(x,y,c,r,w=128):
    """the shop on the quay: a big lit window full of books, an awning, a sign with a book on it. y is the street"""
    g=''; h=76; W=c.wood if c.day else '#3f3a56'; G='#2f6b62' if c.day else '#24504f'; L=c.lit if not c.day else '#f4dba0'
    g+=rect(x,y-h,w,h,G)+rect(x-3,y-h-4,w+6,5,c.trim)+rect(x,y-h+1,w,3,c.ink+'55')
    g+=rect(x+6,y-h+7,w-12,9,'#1c4742' if c.day else '#17383c')+line(f'M{n(x+34)} {n(y-h+11.500)}h{n(w-68)}M{n(x+26)} {n(y-h+11.500)}h3M{n(x+w-29)} {n(y-h+11.500)}h3',c.lit2 if not c.day else '#e6b85a',2)
    # window left, door right
    a,b=x+8,w*.6; t=y-h+27; q=y-13
    g+=rect(a-2.500,t-2,b+5,q-t+4,c.trim if c.day else c.trimd)+rect(a,t,b,q-t,L)
    cols=['#c2503a','#3c6285','#d98a3c','#5b7f5e','#8f3f55','#f3ead4','#2c4663']
    for row in (0,1):
        k=a+2; yy=q-1-row*17
        g+=rect(a,yy,b,1.500,c.woodd)
        while k<a+b-4:
            bw=r.uniform(2.600,5); bh=r.uniform(9,14)
            if r.random()<.1: k+=6; continue
            g+=rect(k,yy-bh,bw,bh,r.choice(cols)); k+=bw+.5
    g+=line(f'M{n(a+b/3)} {n(t)}V{n(q)}M{n(a+b*2/3)} {n(t)}V{n(q)}',c.trim if c.day else c.trimd,1.800,1,'butt')
    d=x+w*.6+17; dw=w*.4-23
    g+=rect(d-2.500,t-6,dw+5,y-t+6,c.trim if c.day else c.trimd)+rect(d,t-4,dw,y-t+4,'#a8452f' if c.day else '#7a3a3e')+rect(d+4,t+1,dw-8,24,L)+line(f'M{n(d+dw/2)} {n(t+1)}v24M{n(d+4)} {n(t+13)}h{n(dw-8)}',c.trim if c.day else c.ink,1.300,1,'butt')+f'<circle cx="{n(d+5)}" cy="{n(y-16)}" r="1.800" fill="{c.lit2}"/>'
    # awning with a scalloped edge
    A0,A1,B0,B1=x+4,x+w*.6+13,x-4,x+w*.6+19; ay=y-h+17; by=ay+17; m=9
    for i in range(m):
        col=c.cloth[0] if i%2 else ('#c2503a' if c.day else '#a24a4a'); p=lambda s,u,v:u+(v-u)*s/m
        x0,x1=p(i,B0,B1),p(i+1,B0,B1); g+=f'<path fill="{col}" d="M{n(p(i,A0,A1))} {n(ay)}L{n(p(i+1,A0,A1))} {n(ay)} {n(x1)} {n(by)}Q{n(x1)} {n(by+7)} {n((x0+x1)/2)} {n(by+7)}T{n(x0)} {n(by)}Z"/>'
    g+=line(f'M{n(B0)} {n(by)}H{n(B1)}',c.ink,1,.35)
    # a sign that hangs out, with an open book cut in it
    sx=x+w+4; g+=line(f'M{n(x+w-2)} {n(y-h+4)}h30M{n(x+w)} {n(y-h+14)}Q{n(x+w+14)} {n(y-h+14)} {n(x+w+18)} {n(y-h+4)}',c.ink,2)+line(f'M{n(sx+5)} {n(y-h+4)}v6M{n(sx+20)} {n(y-h+4)}v6',c.ink,1.300)
    g+=f'<path fill="{c.lit2 if not c.day else "#e6b85a"}" d="M{n(sx)} {n(y-h+10)}h25v14q-3 8-12.500 9q-9.500-1-12.500-9Z"/><path fill="{c.ink}" d="M{n(sx+3.500)} {n(y-h+14)}q5-1.500 9 1.500q4-3 9-1.500v9.500q-5-1.500-9 1.500q-4-3-9-1.500Z"/>'+line(f'M{n(sx+12.500)} {n(y-h+16)}v8.500',c.lit2 if not c.day else '#e6b85a',1.200)
    # a box of books outside and a step
    g+=rect(x+10,y-9,30,9,c.wood)+''.join(rect(x+12+k*4.300,y-14-(k*7%3),3.600,6+(k*7%3),cols[k%7]) for k in range(6))+rect(d-5,y-3,dw+10,3,c.stone)
    return g
