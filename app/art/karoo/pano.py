"""Draws the horizon and the stars of the Karoo design, second version: fewer and more different hills, cut like the portraits."""
import math, random, sys
OUT='../../src/styles/looks/karoo/'
W,H=3600,240
wrap=lambda x,c:((x-c+W/2)%W)-W/2
def smooth(t): t=max(0,min(1,t)); return t*t*(3-2*t)
def table(x,c,w,h,cliff=.24,left=2.4,right=2.4,tilt=0.0):
    """a flat cap of hard stone, a low cliff, a long slope that eases out; no two sides alike"""
    d0=wrap(x,c); d=abs(d0)-w/2; k=left if d0<0 else right
    top=h*(1+tilt*max(-1,min(1,d0/(w/2))))
    if d<=0: return top-1.6*math.sin(x*.043)-1.1*math.sin(x*.11+c)
    e=top*(1-cliff); edge=h*.09
    if d<edge: return top-(top-e)*smooth(d/edge)
    t=(d-edge)/(h*k); return e*max(0,1-t)**1.7 if t<1 else 0
def peak(x,c,h,left=1.6,right=2.3,tip=7):
    d0=wrap(x,c); d=max(0,abs(d0)-tip); t=d/(h*(left if d0<0 else right))
    return h*max(0,1-t)**1.45 if t<1 else 0
def roll(x,seed,amp,ks=(3,5,8,13,21)):
    r=random.Random(seed); return amp*sum(math.sin(2*math.pi*k*x/W+r.uniform(0,6.28))/(1+.5*i) for i,k in enumerate(ks))/2.2
def simplify(p,eps):
    if len(p)<3: return p
    (x0,y0),(x1,y1)=p[0],p[-1]; L=math.hypot(x1-x0,y1-y0) or 1
    i,m=max(((i,abs((x1-x0)*(y0-y)-(x0-x)*(y1-y0))/L) for i,(x,y) in enumerate(p[1:-1],1)),key=lambda a:a[1])
    return simplify(p[:i+1],eps)[:-1]+simplify(p[i:],eps) if m>eps else [p[0],p[-1]]
n=lambda v:f'{v:.1f}'.rstrip('0').rstrip('.')
def path(f,eps=.5,step=2):
    p=simplify([(x,H-f(x)) for x in range(0,W+1,step)],eps)
    return 'M0 237L'+' '.join(f'{n(x)} {n(y)}' for x,y in p)+f' {W} 237Z'
# the hills by the horizon: (function, middle, half its width at the top, height)
far=[(lambda x:table(x,470,560,104,.26,2.6,1.9,-.05),470,280,104),      # the long edge of the plateau
     (lambda x:table(x,1130,74,138,.2,1.7,1.9),1130,37,138),             # Teebus
     (lambda x:peak(x,1420,112,1.7,2.0,5),1420,5,112),                   # and Koffiebus
     (lambda x:peak(x,2700,158,2.6,1.5,6),2700,6,158),                   # Compassberg
     (lambda x:table(x,2990,120,92,.3,1.9,3.4,-.12),2990,60,92)]
low=lambda x:50+roll(x,1,5)
f1=lambda x:max(low(x),*(m(x)+22*min(1,m(x)/40) for m,*_ in far))
mid=[lambda x:table(x,820,150,62,.3,2.2,3.0,.05),lambda x:peak(x,60,58,2.4,2.0,12),lambda x:peak(x,1830,44,3.2,2.4,30),lambda x:table(x,2420,90,64,.26,2.6,1.8),lambda x:peak(x,3300,60,2.0,2.8,18)]
f2=lambda x:max(42+roll(x,2,5),*(m(x)+10*min(1,m(x)/30) for m in mid))
f3=lambda x:34+roll(x,3,6,(4,7,11,17))
f4=lambda x:15+roll(x,4,4,(3,7,10,16))
def hatch(items,f,seed,lit):
    """short cuts down the slopes, as in the portraits: close together on the side away from the light"""
    r=random.Random(seed); out=['','']
    for m,c,half,h in items:
        x=c-half-h*1.35
        while x<c+half+h*1.35:
            top=f(x%W); d0=x-c; side=1 if d0>half*.25 else -1 if d0<-half*.25 else 0
            if top>h*.42:
                cliff=.3 if abs(d0)<half else .06
                y0=top-h*cliff*r.uniform(.75,1.15); ln=h*r.uniform(.12,.34)*(1.25 if side>0 else .75); y1=max(y0-ln,38)
                lean=side*(y0-y1)*(.5 if abs(d0)>half else .12)
                if y0-y1>5: out[0]+=f'M{n(x%W)} {n(H-y0)}l{n(lean)} {n(y0-y1)}'
            x+=r.uniform(7,11) if side>0 else r.uniform(13,22)
        # the hard cap: a broken line right under the edge
        if half>20:
            x=c-half+6
            while x<c+half-10:
                l=min(r.uniform(16,60),c+half-6-x); a=x%W; out[1]+=f'M{n(a)} {n(H-f(a)+7)}L{n(a+l)} {n(H-f((a+l)%W)+7)}'; x+=l+r.uniform(5,14)
    return out
def tufts(seed,f,lo,hi,count,c,o,big=1):
    """bushes on the plain, thicker nearer by"""
    r=random.Random(seed); d=''
    for _ in range(count):
        x=r.uniform(10,W-10); y=H-f(x)+r.uniform(lo,hi); s=r.uniform(2.4,5)*big
        d+=f'M{n(x-s)} {n(y)}q{n(s*.2)}-{n(s*.9)} {n(s*.9)}-{n(s*.7)} {n(s*.9)}-{n(s*.5)} {n(s*1.1)} {n(s*.7)}Z'
    return f'<path fill="{c}" opacity="{o}" d="{d}"/>'
def pump(x,y,s,c,wheel):
    g=f'<g transform="translate({x} {n(y)}) scale({s})" stroke="{c}" fill="none" stroke-linecap="round">'
    g+='<path stroke-width="1.7" d="M-11 0-2-62M11 0 2-62M-9-14H9M-7-30H7M-4.6-46H4.6M-9-14 7-30M9-14-7-30"/><path stroke-width="1.8" d="M0-66H27"/>'
    g+=f'<path fill="{c}" stroke="none" d="M22-66 35-75V-57Z"/>'
    b=''.join(f'M{-3+5.5*math.cos(a):.1f} {-66+5.5*math.sin(a):.1f}L{-3+17*math.cos(a):.1f} {-66+17*math.sin(a):.1f}' for a in [i*math.pi/6+.2 for i in range(12)])
    return g+f'<path stroke-width="4.6" stroke-linecap="butt" d="{b}"/><circle cx="-3" cy="-66" r="17.5" stroke-width="1.3"/></g>'
def dam(x,y,s,wall,rim):
    return f'<g transform="translate({x} {n(y)}) scale({s})"><path fill="{wall}" d="M-24 2V-12H24V2Z"/><path stroke="{rim}" stroke-width="2.4" d="M-25-12H25"/><path stroke="{rim}" stroke-width=".8" opacity=".6" d="M-16-11V2M-8-11V2M0-11V2M8-11V2M16-11V2"/></g>'
def aloe(x,y,s,c,bloom):
    g=f'<g transform="translate({x} {n(y)}) scale({s})"><path fill="{c}" d="M-3.6 1-2.8-26H2.8L3.6 1Z'
    for a,l in ((-84,21),(-60,26),(-36,28),(-12,29),(12,29),(36,28),(60,26),(84,21),(110,14),(-110,14)):
        t=math.radians(a); ux,uy=math.sin(t),-math.cos(t); px,py=-uy,ux
        tx,ty=l*ux+3*ux,-27+l*uy+abs(ux)*4; mx,my=l*.55*ux,-27+l*.55*uy-3
        g+=f'M{-2.8*px:.1f} {-27-2.8*py:.1f}Q{mx-2.4*px:.1f} {my-2.4*py:.1f} {tx:.1f} {ty:.1f} {mx+2.8*px:.1f} {my+2.8*py:.1f} {2.8*px:.1f} {-27+2.8*py:.1f}Z'
    g+='"/>'
    for dx,h in ((-10,-62),(0,-72),(10,-60)):
        g+=f'<path stroke="{c}" stroke-width="1.5" fill="none" d="M0-36Q{dx} -44 {dx} {h+4}"/><path fill="{bloom}" d="M{dx-3} {h+16}Q{dx-3.4} {h+4} {dx} {h-4} {dx+3.4} {h+4} {dx+3} {h+16}Z"/>'
    return g+'</g>'
def house(x,y,s,c):
    """a farmhouse with its stoep and two poplars beside it"""
    g=f'<g transform="translate({x} {n(y)}) scale({s})">'
    g+=f'<path fill="{c["tree"]}" d="M-46 2C-54-14-51-40-46-52-41-40-38-14-46 2ZM-34 2C-40-8-39-28-34-38-29-28-28-8-34 2ZM40 2C28 2 27-9 33-14 34-23 47-24 50-15 57-11 55 2 44 2Z"/>'
    g+=f'<path fill="{c["hw"]}" d="M-24 2V-15H24V2Z"/><path fill="{c["hr"]}" d="M-29-13-21-25H21L29-13Z"/><path fill="{c["hr"]}" d="M11-23V-31H16V-23Z"/><path stroke="{c["hr"]}" stroke-width="1.6" d="M-27-13V2M-9-13V2M9-13V2M27-13V2"/>'
    if c['lit']: g+=f'<circle cx="-17" cy="-6" r="15" fill="{c["win"]}" opacity=".18"/>'
    return g+f'<path fill="{c["win"]}" d="M-21-10.5H-13V-2.5H-21ZM13-10.5H21V-2.5H13Z"/><path fill="{c["door"]}" d="M-3.5-11H3.5V2H-3.5Z"/></g>'
def sheep(xs,c):
    d=f'<g fill="{c["sheep"]}">'
    for x,s,k in xs:
        y=H-f3(x)+3; d+=f'<path transform="translate({x} {n(y)}) scale({n(s*k)} {n(s)})" d="M-8-8C-9-13-4-14-1-13 3-15 8-13 8-9 8-5 6-4 5-4V1H3.5V-4H-4V1H-5.5V-4C-7-4-8-5-8-8Z"/><path transform="translate({x} {n(y)}) scale({n(s*k)} {n(s)})" fill="{c["face"]}" d="M7-13 12.5-9.5 11-7 7.5-8Z"/>'
    return d+'</g>'
def fence(a,b,c,step=46):
    r=random.Random(3); xs=list(range(a,b,step)); p=[(x+r.uniform(-3,3),H-f3(x)+3,r.uniform(-1.2,1.2)) for x in xs]; d=''; w=''
    for x,y,l in p: d+=f'M{n(x)} {n(y)}l{n(l)}-16'
    for h in (14,8.5): 
        w+=f'M{n(p[0][0])} {n(p[0][1]-h)}'
        for (x0,y0,_),(x1,y1,_) in zip(p,p[1:]): w+=f'Q{n((x0+x1)/2)} {n((y0+y1)/2-h+1.6)} {n(x1)} {n(y1-h)}'
    return f'<path stroke="{c}" stroke-width="2.2" stroke-linecap="round" d="{d}"/><path stroke="{c}" stroke-width=".8" opacity=".7" fill="none" d="{w}"/>'
def hills(name,c):
    g=lambda i,a,b:f'<linearGradient id="{i}" x2="0" y2="1"><stop stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient>'
    s=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}"><defs>{g("a",*c["1"])}{g("b",*c["2"])}{g("c",*c["3"])}</defs>'
    s+=f'<path fill="url(#a)" d="{path(f1)}"/>'
    cuts,caps=hatch(far,f1,7,1); s+=f'<g fill="none" stroke="{c["cut"]}" stroke-linecap="round"><path stroke-width="2.2" opacity="{c["cuto"]}" d="{cuts}"/><path stroke-width="2.8" opacity="{c["capo"]}" d="{caps}"/></g>'
    s+=f'<path fill="url(#b)" d="{path(f2)}"/>'+tufts(21,f2,3,16,120,c['bush2'],.5,.8)
    s+=house(330,H-f3(330)+2,1.0,c)+pump(520,H-f3(520)+3,1.3,c['wp'],c)+dam(578,H-f3(578)+2,1.15,c['dam'],c['rim'])
    s+=pump(2150,H-f3(2150)+3,1.35,c['wp'],c)+dam(2085,H-f3(2085)+2,1.15,c['dam'],c['rim'])
    s+=f'<path fill="url(#c)" d="{path(f3)}"/>'
    s+=fence(1560,2620,c['wp'])+sheep(((1905,1.1,1),(1938,.95,-1),(1990,1.15,1),(2250,1.05,-1),(2282,.9,1),(2330,1.1,-1),(690,.95,1),(722,1.05,-1)),c)
    s+=tufts(5,f3,1,14,230,c['bush3'],.75)
    s+=aloe(1255,H-f3(1255)+9,1.0,c['al'],c['bl'])+aloe(1296,H-f3(1296)+10,.66,c['al'],c['bl'])+aloe(3120,H-f3(3120)+10,.95,c['al'],c['bl'])+aloe(2560,H-f3(2560)+9,.72,c['al'],c['bl'])
    s+=f'<path fill="{c["4"]}" d="{path(f4)}"/></svg>'
    open(OUT+name,'w').write(s); print(name,len(s))
hills('horizon-night.svg',{'1':('#6c3150','#95464a'),'2':('#4c2745','#5a2c42'),'3':('#301c36','#2a1830'),'4':'#1d1424','cut':'#4a2140','cuto':.55,'capo':.6,'bush2':'#2f1a34','bush3':'#1d1024',
 'hw':'#51304a','hr':'#170d1b','door':'#24132a','win':'#ffc866','lit':1,'wp':'#1a0f1e','dam':'#3a1f3c','rim':'#9a626c','al':'#170d1b','bl':'#e8633a','tree':'#1a0f1e','sheep':'#b98f92','face':'#2a1830'})
hills('horizon-day.svg',{'1':('#c98d80','#ddb09a'),'2':('#b4623f','#c98058'),'3':('#a08c55','#b39c66'),'4':'#f7e7d5','cut':'#8f4f46','cuto':.42,'capo':.5,'bush2':'#8a4a30','bush3':'#68703f',
 'hw':'#fdf6ea','hr':'#8d3518','door':'#5f3a2a','win':'#4c5f66','lit':0,'wp':'#4b3a2e','dam':'#c9c2b4','rim':'#8f8a80','al':'#4a5a38','bl':'#c63a14','tree':'#5a6a40','sheep':'#fffaf0','face':'#4b3a2e'})
def ridge(name,c):
    """the edge under the strip of sky on the pages further in: far koppies, and the ground the page is made of: what goes by fades into it"""
    w,h=920,26; t=lambda x,m,wd,hh,l,r: hh*max(0,1-max(0,abs(x-m)-wd)/(hh*(l if x<m else r)))**1.6
    a=lambda x:9.5+1.1*math.sin(2*math.pi*x*2/w)+t(x,250,30,9,3,3.4)+t(x,318,3,7,3,2.6)+t(x,690,60,7.5,3.6,3)+t(x,60,4,6,4,4)+t(x,980,4,6,4,4)
    b=lambda x:6+1.3*math.sin(2*math.pi*x/w+1)+.8*math.sin(2*math.pi*x*3/w)
    line=lambda f,step:'M'+' '.join(f'{x} {n(h-f(x))}' for x in range(0,w+1,step))+f'V{h+14}H0Z'
    s=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h+14}" width="{w}" height="{h+14}"><linearGradient id="g" x2="0" y1="{h}" y2="{h+14}" gradientUnits="userSpaceOnUse"><stop stop-color="{c[2]}"/><stop offset="1" stop-color="{c[2]}" stop-opacity="0"/></linearGradient><path fill="{c[0]}" d="{line(a,4).replace(f'V{h+14}',f'V{h}')}"/>'
    s+=pump(846,h-b(846)+1,.21,c[1],c)+f'<path fill="url(#g)" d="{line(b,20)}"/></svg>'
    open(OUT+name,'w').write(s); print(name,len(s))
ridge('ridge-night.svg',('#5a2a4c','#1d1424','#1d1424'))
ridge('ridge-day.svg',('#c98d80','#4b3a2e','#f7e7d5'))
r=random.Random(11); s='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420" width="640" height="420"><g fill="#fdf3e4">'
def star(x,y,rad,o): return f'<circle cx="{n(x)}" cy="{n(y)}" r="{rad:.2f}" opacity="{o:.2f}"/>'
for _ in range(120):
    x,y=r.uniform(4,636),r.uniform(0,1)**1.35*400+4; m=r.random()**3.2
    s+=star(x,y,.4+m*.65,(.3+.55*m)*(1-.55*y/420))
s+='</g></svg>'; open(OUT+'stars.svg','w').write(s); print('stars',len(s))
# the Southern Cross with its two pointers, by itself: it goes where nothing is written
s='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 104 66" width="104" height="66"><g fill="#fff">'
for x,y,q in ((78,58,1.75),(60,33,1.55),(80,8,1.45),(94,27,1.2),(87,38,.8),(8,54,1.9),(29,46,1.6)): s+=star(x,y,q,.95)+star(x,y,q*2.3,.13)
for x,y,q,o in ((45,12,.7,.55),(18,22,.6,.45),(50,54,.55,.4),(99,50,.6,.45),(68,18,.5,.4)): s+=star(x,y,q,o)
s+='</g></svg>'; open(OUT+'cross.svg','w').write(s); print('cross',len(s))
