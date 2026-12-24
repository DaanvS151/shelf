from figs4 import *
def tallclock(c):
    """a grandfather clock, 212 cm"""
    s=P(c['ink'],ell(4,-2,112,9),opacity=.4)
    # base
    s+=P(c['w1'],rect(-92,-22,184,22))+P(c['w2'],rect(-84,-190,168,168))+P(c['w3'],rect(-92,-26,184,6)+rect(-90,-200,180,12))+P(c['w4'],rect(-90,-202,180,3.5))
    s+=P(c['w1'],rect(-62,-166,124,120))+P(c['w3'],rect(-62,-47,124,3)+rect(59,-166,3,120))+P(c['w2'],cuts(rect(-56,-160,112,110),0,9,2.2,2,brk=70))
    # waist
    s+=P(c['w2'],rect(-66,-560,132,360))+P(c['w1'],rect(-66,-560,16,360)+cuts(rect(50,-556,14,350),90,5,1.4,3,brk=70,inset=0))+P(c['w4'],line('M63-552V-210',1.7))
    door='M-42-222V-508C-42-536-20-546 0-546S42-536 42-508V-222Z'
    s+=P(c['ink'],door)+P(c['w3'],topath(poly(door).buffer(4).difference(poly(door))))
    s+=P(c['w0'],cuts(door,90,11,2.2,4,brk=110))
    # weights and pendulum
    s+=P(c['y1'],rect(-24,-540,1.6,110)+rect(23,-540,1.6,160)+rect(-1.5,-540,3,232))+P(c['y2'],rect(-31,-430,16,62)+rect(16,-380,16,62))+P(c['y4'],rect(-20,-426,2.4,54)+rect(27,-376,2.4,54))+P(c['y2'],ell(-4,-292,25,25))+P(c['y3'],ell(-4,-292,19,19))+P(c['y4'],line('M4-310C14-304 17-294 13-282',2.2))
    s+=P(c['hot'],wedge(-34,-500,-14,-420,2.2)+wedge(-24,-505,-8,-440,1.5),opacity=.5)
    # hood
    s+=P(c['w1'],'M-76-560H76L96-584H-96Z')+P(c['w3'],rect(-98,-592,196,9))+P(c['w4'],rect(-98,-593,196,3))
    s+=P(c['w2'],rect(-88,-780,176,188))+P(c['w3'],''.join(rect(x,-776,12,180) for x in(-86,74)))+P(c['w4'],''.join(rect(x+8,-770,2.4,168) for x in(-86,74)))+P(c['w1'],''.join(rect(x,-776,14,6)+rect(x,-600,14,6) for x in(-87,73)))
    s+=P(c['w1'],'M-98-780H98L90-794H-90Z')+P(c['w3'],rect(-100,-802,200,9))+P(c['w4'],rect(-100,-803,200,3))
    # swan neck
    for k in(-1,1): s+=G(P(c['w2'],'M98-802C94-834 66-832 46-846 32-856 22-864 12-862 2-858 4-842 16-842 8-836 0-820 0-802Z')+P(c['w4'] if k>0 else c['w3'],line('M96-806C92-834 64-836 46-849 34-858 24-868 12-864',3)),0,0,1,k)
    s+=P(c['y2'],rect(-3,-862,6,18)+ell(0,-868,10,10))+P(c['y4'],ell(3,-871,3.4,3.4))
    # face with an arch: the moon in it
    f='M-66-608V-722C-66-764-40-774 0-774S66-764 66-722V-608Z'
    s+=P(c['ink'],topath(poly(f).buffer(4)))+P(c['y2'],f)+P(c['y1'],cuts(f,45,9,1.7,5,brk=20,lo=.3))+P(c['b1'],'M-42-728C-42-758-24-768 0-768S42-758 42-728Z')+P(c['p4'],ell(4,-746,12,12)+ell(-22,-742,1.8,1.8)+ell(-14,-757,1.6,1.6)+ell(26,-740,1.8,1.8))
    s+=P(c['p3'],ell(0,-668,53,53))+P(c['p1'],cuts(poly(ell(0,-668,53)).difference(poly(ell(9,-674,51))),60,5,1.4,2,inset=.6))
    s+=P(c['ink'],''.join(wedge(48*math.cos(a),-668+48*math.sin(a),36*math.cos(a),-668+36*math.sin(a),2.6 if i%3 else 4) for i,a in enumerate([i*math.pi/6 for i in range(12)])))+P(c['ink'],line('M0-667L-25-690',4,8,(.8,0)))+P(c['ink'],line('M0-667L13-712',3,8,(.8,0)))+P(c['ink'],ell(0,-668,5,5))
    return s
SPINES=[('r1','r0','r3'),('r2','r1','r4'),('g1','g0','g3'),('g2','g1','g4'),('b1','b0','b3'),('b2','b1','b4'),('w2','w0','w4'),('w3','w1','wl'),('y2','y1','y4'),('p2','p1','p4'),('r1','r0','y3'),('b1','b0','y3'),('g1','g0','y3')]
def row(c,x0,x1,y,h,seed,lean=1,gap=0,dim=0):
    """a row of books on a board at y, at most h high; gap: some room left at the end"""
    r=random.Random(seed); s=''; x=x0+2; last=-1; by={}
    def add(k,d): by[k]=by.get(k,'')+d
    while x<x1-gap:
        w=r.choice([9,10,11,12,13,14,15,17,19]); 
        if x+w>x1-gap: break
        i=r.randrange(len(SPINES)); 
        if i==last: i=(i+3)%len(SPINES)
        last=i; m,d,l=SPINES[i]; q=h*r.uniform(.66,.96)
        add(m,rect(x,y-q,w-.8,q)); add(d,rect(x,y-q,w*.28,q)); add(l,wedge(x+w*.72,y-q+3,x+w*.72,y-4,w*.07+.4))
        k=r.random()
        if k<.45: add(l,rect(x+1,y-q*.84,w-3,2)+rect(x+1,y-q*.76,w-3,1.6)+(rect(x+1,y-q*.2,w-3,1.8) if k<.3 else ''))
        elif k<.7: add(l,rect(x+w*.22,y-q*.8,w*.56,q*.26))
        x+=w
    if lean and gap>30:
        q=h*.8; m,d,l=SPINES[(seed*5)%len(SPINES)]; a=math.radians(17); w=14
        dx=q*math.sin(a); X=x+dx+1; pt=lambda u,v:(X-u*math.sin(a)+v*math.cos(a),y-u*math.cos(a)-v*math.sin(a)) # u up along the spine, v across
        q4=lambda u0,u1,v0,v1:'M'+'L'.join(f'{n(p[0])} {n(p[1])}' for p in(pt(u0,v0),pt(u1,v0),pt(u1,v1),pt(u0,v1)))+'Z'
        # leaning left against the row, its foot to the right
        add(m,q4(0,q,0,w)); add(d,q4(0,q,0,4)); add(l,q4(q*.74,q*.77,1,w-1)+q4(q*.82,q*.84,1,w-1))
    return ''.join(P(c[k],v) for k,v in by.items()),x
def owl(c):
    """a small brass owl"""
    return P(c['y2'],'M-15 0C-24-16-22-34-15-46L-8-40H8L15-46C22-34 24-16 15 0Z')+P(c['y1'],''.join(wedge(x,-20+abs(x)*.2,x,-6,1.8) for x in(-9,-3,3,9))+line('M-15-6C-20-18-18-30-13-38',2))+P(c['p4'],ell(-6.5,-33,5,5)+ell(6.5,-33,5,5))+P(c['ink'],ell(-6.5,-33,2.3,2.6)+ell(6.5,-33,2.3,2.6)+'M-2-29H2L0-24Z')
def vase(c):
    v=lathe([(12,0),(14,4),(24,22),(22,38),(11,50),(10,56),(14,60)])
    return P(c['b2'],v)+P(c['b1'],loft('M-12-3C-24-20-24-34-11-50','M0-3V-50',4,2,3,t=(.05,.95)))+P(c['p3'],line('M-22-30Q0-22 22-30',2,10,(1,1))+line('M-23-22Q0-14 23-22',1.6,10,(1,1)))+P(c['b4'],line('M14-42C20-34 20-24 16-14',2))
def bookcase(c,w=760,h=1010,shelves=6,bays=2,seed=3,things=True):
    """high shelves with a cornice; the lowest part are cupboards"""
    a=w/2; s=P(c['w0'],rect(-a,-h+30,w,h-30)); low=170; bw=(w-24*(bays+1))/bays
    sh=(h-low-74)/shelves
    r=random.Random(seed)
    for b in range(bays):
        x=-a+24+b*(bw+24)
        s+=P('#0b0604' if c['lit'] else '#3a2413',rect(x,-h+60,bw,h-low-60))
        for j in range(shelves):
            y=-low-14-j*sh; g=0; k=(b*7+j*3+seed)%5
            if things and k==1: g=88
            if things and k==3: g=60
            bk,X=row(c,x+2,x+bw-2,y,sh-16,seed*31+b*11+j,1,g); s+=bk
            if g==88: s+=G(owl(c) if (b+j)%2 else vase(c),x+bw-24,y,.95)
            # the shadow of the board above, the board
            s+=P('#0b0604',rect(x,y-sh+14,bw,9),opacity=.55)+P(c['w2'],rect(x-2,y,bw+4,14))+P(c['w4'],rect(x-2,y,bw+4,2.6))
        s+=P(c['w2'],rect(x,-low,bw,low-30))
        for q in(0,1):
            X=x+8+q*(bw/2); W=bw/2-16; s+=P(c['w1'],rect(X,-low+16,W,low-62))+P(c['w3'],rect(X,-48,W,3)+rect(X+W-3,-low+16,3,low-62))+P(c['w2'],cuts(rect(X+5,-low+22,W-10,low-74),90,9,2,q+b*3,brk=60))
            s+=P(c['y3'],ell(x+bw/2+(-10 if q==0 else 10),-low+68,4.4,4.4))
    for b in range(bays+1):
        x=-a+b*(bw+24); s+=P(c['w2'],rect(x,-h+40,24,h-40))+P(c['w1'],rect(x+4,-h+56,3,h-90)+rect(x+11,-h+56,3,h-90))+P(c['w4'],rect(x+20,-h+56,2.2,h-90))
    s+=P(c['w1'],rect(-a-8,-32,w+16,32))+P(c['w3'],rect(-a-8,-34,w+16,5))
    s+=P(c['w2'],f'M{-a}-{h-46}H{a}L{a+22}-{h-14}H{-a-22}Z')+P(c['w3'],rect(-a-26,-h+2,w+52,13))+P(c['w4'],rect(-a-26,-h,w+52,4))+P(c['w1'],''.join(rect(-a+i*20,-h+34,10,10) for i in range(int(w/20))))
    return s
def ladder(c,h=960,lean=0):
    """a library ladder on a rail: seen from the front it is upright and narrows a little; six rungs with treads"""
    s=''; b0,b1=62,50
    X=lambda u:b0+(b1-b0)*u
    s+=P(c['ink'],f'M{-b0+16}-6L{-b1+16}-{h}h12L{-b0+30}-6Z',opacity=.45)
    k=9
    for i in range(k):
        u=(i+.75)/k; y=-u*h; x=X(u); s+=P(c['w3'],rect(-x,y,2*x,9))+P(c['w4'],rect(-x,y-1.5,2*x,3.6))+P(c['w0'],rect(-x+6,y+9,2*x-12,5))
    for q in(-1,1): s+=P(c['w3'] if q>0 else c['w2'],f'M{q*b0-7} -14L{q*b1-6}-{h+14}h12L{q*b0+7}-14Z')+P(c['w4'],line(f'M{q*b0+4} -20L{q*b1+3}-{h+6}',1.8))
    s+=P(c['ink'],ell(-b0,-9,11,11)+ell(b0,-9,11,11))+P(c['y2'],ell(-b0,-9,5,5)+ell(b0,-9,5,5))
    s+=P(c['y2'],''.join(rect(q*b1-8,-h-26,16,26) for q in(-1,1)))+P(c['y4'],''.join(rect(q*b1+2,-h-24,2.4,22) for q in(-1,1)))
    return s
def lowcase(c,w=420,seed=9):
    a=w/2; s=P(c['w0'],rect(-a,-330,w,330))
    for j in range(2):
        y=-34-j*146; bk,_=row(c,-a+20,a-20,y,124,seed+j,1,0 if j else 70); s+=bk+P('#0b0604',rect(-a+18,y-132,w-36,9),opacity=.5)+P(c['w2'],rect(-a+16,y,w-32,14))+P(c['w4'],rect(-a+16,y,w-32,2.6))
    s+=P(c['w2'],rect(-a,-330,18,330)+rect(a-18,-330,18,330)+rect(-a,-34+12,w,22))+P(c['w4'],rect(-a+13,-320,2.4,300)+rect(a-5,-320,2.4,300))+P(c['w3'],rect(-a-12,-342,w+24,15))+P(c['w4'],rect(-a-12,-343,w+24,4))+P(c['w1'],rect(-a,-327,w,5))
    return s
if __name__=='__main__':
    preview(lambda c:G(tallclock(c),-560)+G(bookcase(c),60)+P(c['y2'],rect(-330,-900,780,9))+G(ladder(c,870),300,14)+G(lowcase(c),680),'f5',1500,1100,.48,.96,.6)
    preview(lambda c:G(tallclock(c),0,560),'f5b',300,400,.5,.92,2.2)
