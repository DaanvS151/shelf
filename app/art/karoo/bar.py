"""Draws the bar at the bottom of the Karoo design: red earth cut through, koppie stones and vygies along its edge, a meerkat on watch.
The middle of the drawing is the round button; B is the upper side of the bar. Also the low sun that marks the page you are on."""
import math, random
OUT='../../src/styles/looks/karoo/'
W,H,B,M=920,104,36,460
n=lambda v:f'{v:.1f}'.rstrip('0').rstrip('.').replace('-0.','-.') if abs(v)>=.05 else '0'
def smooth(p,close=True,t=.5):
    """a round line through the points"""
    k=len(p); g=(lambda i:p[i%k]) if close else (lambda i:p[max(0,min(k-1,i))]); q=t/2.7
    d=f'M{n(p[0][0])} {n(p[0][1])}'
    for i in range(k if close else k-1):
        a,b,c,e=g(i-1),g(i),g(i+1),g(i+2)
        d+=f'C{n(b[0]+(c[0]-a[0])*q)} {n(b[1]+(c[1]-a[1])*q)} {n(c[0]-(e[0]-b[0])*q)} {n(c[1]-(e[1]-b[1])*q)} {n(c[0])} {n(c[1])}'
    return d+('Z' if close else '')
def P(d,fill='none',**k): return f'<path fill="{fill}"'+''.join(f' {a.replace("_","-")}="{v}"' for a,v in k.items())+f' d="{d}"/>'
def cut(d,c,w,**k): return P(d,stroke=c,stroke_width=w,stroke_linecap='round',**k)
def G(x,y,s,body): return f'<g transform="translate({n(x)} {n(y)})'+(f' scale({s:.3g})' if s!=1 else '')+f'">{body}</g>'

# ---- the figures, standing on 0 0
def stone(x,y,w,h,seed,c):
    """a boulder worn round, on a flat foot: lit from the left, cut on the side away from the light like the hills"""
    r=random.Random(seed); a=w/2; j=lambda v:r.uniform(-v,v)
    p=[(-a,0),(-a*(.98+j(.03)),-h*(.45+j(.08))),(-a*(.62+j(.08)),-h*(.9+j(.05))),(j(.15)*a,-h),(a*(.6+j(.1)),-h*(.88+j(.08))),(a*.98,-h*(.42+j(.1))),(a,0),(0,1.2)]
    l=[(-a*.93,-h*.36),(-a*.64,-h*.86),(p[3][0],-h*.985),(p[4][0]*.8,p[4][1]*.99),(a*.2,-h*.74),(-a*.34,-h*.62),(-a*.7,-h*.3)]
    k=max(2,round(w/8)); d=''
    for i in range(k):
        q=i/(k-1); d+=f'M{n(a*(.32+.5*q))} {n(-h*(.62-.2*q))}l{n(w*.03)} {n(h*.32)}'
    return G(x,y,1,P(smooth(p,t=.44),c['stone'])+P(smooth(l,t=.44),c['lit'])+(cut(d,c['shade'],1.1) if w>13 else ''))
def meerkat(x,y,s,c):
    """on its hind legs, looking to the left"""
    fur,pale,dark=c['fur'],c['pale'],c['dark']
    g=P(smooth([(10,-6),(20,-3),(30,-4),(38,-9),(41,-8),(39,-3),(30,2),(14,2)]),fur)+P(smooth([(33,-6.4),(38,-9.4),(41.4,-8),(39,-3),(34.5,-.6)]),dark)
    g+=P(smooth([(-6,-70),(8,-72),(14,-58),(18,-38),(20.5,-18),(17,-3),(9,1),(-9,1),(-12,-14),(-12.5,-32),(-10,-50)]),fur)
    g+=P(smooth([(-7,-68),(-1,-60),(2,-40),(-1,-16),(-6,-4),(-11.4,-10),(-12.6,-30),(-10.4,-50)]),pale)
    g+=cut('M12.6-56 6-54M15-46.5 8-44M16.8-37 9.6-34.5',dark,2.6,opacity=.7)
    g+=P(smooth([(2,-24),(12,-26),(18,-14),(15,-2),(-2,1),(-13,1.4),(-14,-2),(-3,-5)]),fur)+cut('M1-21C-3-15-3-9 2-6',dark,1.7,opacity=.75)
    g+=P(smooth([(-22.5,-80),(-15,-86.5),(-9,-95),(1,-99),(10,-95),(14,-85),(12,-74),(4,-67),(-6,-69),(-14,-74),(-21,-76.4)]),fur)
    g+=P(smooth([(-22.4,-79.6),(-15,-82),(-8,-79),(-3,-71.6),(-6,-69),(-14,-74),(-21,-76.4)]),pale)
    g+=P(smooth([(-11.6,-88),(-6,-92.4),(.6,-88.6),(1,-82.6),(-5,-80.6),(-10.4,-83.6)]),dark)+'<circle cx="-6.2" cy="-87.4" r="1.7" fill="#fff6e6"/>'
    g+=P(smooth([(8,-90),(13.4,-91),(15.4,-84.6),(11.4,-80),(7.6,-83)]),dark)+P(smooth([(-23.6,-81),(-19.8,-83),(-18.8,-79.6),(-22.4,-77.8)]),dark)
    g+=P(smooth([(3,-62),(7,-54),(1,-46),(-9,-40.5),(-14.6,-38),(-15.6,-41.6),(-8,-47),(-4,-56)]),fur)+cut('M4.6-51C1-46-6-42.6-13-39.4',dark,1.5,opacity=.8)
    return G(x,y,s,g)
def aloe(x,y,s,c):
    """thick leaves in a low rosette, each with a lit side, and two spikes in flower"""
    g=''; lv=[]
    for a,l,w in ((-78,25,4.6),(78,25,4.6),(-54,29,5),(54,29,5),(-28,31,5.2),(28,31,5.2),(0,30,5.4)):
        t=math.radians(a); ux,uy=math.sin(t),-math.cos(t); px,py=-uy,ux; b=(ux*2,uy*1.2); tip=(ux*l,uy*l*.94-abs(ux)*5); m=(ux*l*.55,uy*l*.5)
        o=f'M{n(b[0]-px*w)} {n(b[1]-py*w)}Q{n(m[0]-px*w*1.1)} {n(m[1]-py*w*1.1)} {n(tip[0])} {n(tip[1])} '
        lv.append((o+f'{n(m[0]+px*w*1.1)} {n(m[1]+py*w*1.1)} {n(b[0]+px*w)} {n(b[1]+py*w)}Z',o+f'{n(m[0]-px*w*.1)} {n(m[1]-py*w*.1)} {n(b[0])} {n(b[1])}Z'))
    for dx,h in ((-7,48),(6,56)):
        g+=P(f'M0-18Q{n(dx*.6)} -30 {dx} -{h-8}',stroke=c['leaf'],stroke_width=2.4)+P(f'M{dx-4} -{h-22}Q{dx-5.4} -{h-10} {dx} -{h} {dx+5.4} -{h-10} {dx+4} -{h-22} {dx} -{h-19} {dx-4} -{h-22}Z',c['bloom'])
    g+=P('M-9 0C-8-9 8-9 9 0Z',c['low'])
    for i,(a,b) in enumerate(lv): g+=P(a,c['low'] if i<4 else c['leaf'])+P(b,c['tip'],opacity=.9 if i>3 else .55)
    return G(x,y,s,g)
def vygie(x,y,s,c):
    """a cushion of fat leaves with three flowers open"""
    g=P('M-22 1C-25-6-19-11-14-10-12-15-4-16 0-13 5-17 13-14 14-9 21-10 25-4 22 1Z',c['low'])
    g+=cut(''.join(f'M{px} {py}q-1.6-2.6 0-4.6' for px,py in ((-16,-2),(-9,-4),(-3,-2),(4,-5),(10,-2),(17,-2))),c['tip'],1.9)
    for px,py,q in ((-11,-11,1),(1,-15,1.12),(13,-10,.95)):
        g+=G(px,py,q,cut(''.join(f'M0 0L{n(5.2*math.cos(a))} {n(4.2*math.sin(a))}' for a in [i*math.tau/9 for i in range(9)]),c['vygie'],2.5)+f'<circle r="1.9" fill="{c["heart"]}"/>')
    return G(x,y,s,g)

# ---- the earth: one soft edge, and the layers under it follow it more and more faintly
EDGE=[(-460,6),(-405,9),(-345,5),(-290,3),(-235,6),(-175,9),(-125,5),(-85,3),(-45,6),(0,7),(45,6),(85,3),(130,6),(180,8),(235,4),(290,3),(345,7),(400,9),(460,6)]
def at(x):
    for (a,u),(b,v) in zip(EDGE,EDGE[1:]):
        if a<=x<=b: t=(x-a)/(b-a); t=t*t*(3-2*t); return B-(u+(v-u)*t)
def layer(depth,keep,seed):
    r=random.Random(seed); o=[r.uniform(-1.6,1.6) for _ in EDGE]; o[-1]=o[0]
    return [(M+x,B+depth-y*keep+v) for (x,y),v in zip(EDGE,o)]
body=lambda p:smooth(p,False)+f'L{W} {H}L0 {H}Z'
def pebbles(c):
    """a few in the bands between the edge, the icons and the words: never under a letter"""
    a=b=''
    for i,(x,y,w) in enumerate(((-201,17,3),(-131,11,2.4),(-119,29,3.4),(-108,36,2.2),(120,34,3),(108,38,2.2),(136,31,2.4),(200,14,2.6),(203,39,3.2),(-204,42,2.6),
        (-250,22,3),(-282,38,2.6),(-321,14,3.2),(-390,31,3),(-430,18,2.4),(236,24,3),(268,36,2.4),(301,14,2.8),(378,30,3.2),(436,20,2.6))):
        r=random.Random(i); h=w*r.uniform(.55,.72); j=w*r.uniform(-.25,.25)
        p=smooth([(M+x-w,B+y),(M+x-w*.4+j,B+y-h),(M+x+w*.6+j,B+y-h*.8),(M+x+w,B+y+h*.2),(M+x+w*.2,B+y+h*.9),(M+x-w*.7,B+y+h*.7)])
        if i%3: a+=p
        else: b+=p
    return P(a,c['pebble'])+P(b,c['deep'])
def bar(name,c):
    g=lambda x,d=0:(M+x,at(x)+1.4+d) # on the ground, its foot just below the edge
    s=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">'
    s+=meerkat(*g(125),.25,c)
    s+=stone(*g(-172),32,15,7,c)+stone(*g(-193),20,9,2,c)+vygie(*g(-112),.56,c)+stone(*g(196),26,12,9,c)
    # further along: seen on a wider screen and sideways
    s+=aloe(*g(-262),.5,c)+vygie(*g(-318),.55,c)+stone(*g(-398),32,14,5,c)+stone(*g(-377),17,8,3,c)
    s+=aloe(*g(234),.5,c)+vygie(*g(300),.55,c)+stone(*g(384),30,13,11,c)+stone(*g(407),20,9,12,c)
    # the koppie the round button lies in
    s+=stone(M-41,B-1,32,21,16,c)+stone(M+42,B-1,30,19,21,c)+stone(*g(-60),24,12,1,c)+stone(*g(61),22,10,8,c)
    e=[(M+x,B-y) for x,y in EDGE]
    s+=P(body(e),c['top'])+P(body(layer(8,.9,3)),c['earth'])+P(body(layer(27,.7,4)),c['deep'])+P(body(layer(42,.5,5)),c['earth'])
    s+=cut(smooth(e,False),c['edge'],2.6)
    s+=stone(M-49,B+4,17,9,1,c)+stone(M+50,B+4,15,8,8,c)+stone(M-154,at(-154)+4,13,6.5,5,c)+stone(M+110,at(110)+3.6,14,7,8,c)+pebbles(c)
    open(OUT+name,'w').write(s+'</svg>'); print(name,len(s))
bar('bar-night.svg',dict(earth='#6b2a18',top='#7d3420',deep='#5e2415',edge='#c26238',pebble='#8a4028',stone='#85505a',lit='#c08377',shade='#5a3345',
  fur='#d99c6b',pale='#f6d5ab',dark='#4a2320',leaf='#6f8450',low='#4b5f43',tip='#a3b374',bloom='#ff7a45',vygie='#ee7f9c',heart='#ffd27a'))
bar('bar-day.svg',dict(earth='#87371c',top='#9c4826',deep='#772e16',edge='#dd8852',pebble='#a65433',stone='#b98769',lit='#e6bf9a',shade='#8a5a45',
  fur='#c98a56',pale='#f7dcb4',dark='#4a2320',leaf='#5f7a45',low='#46613a',tip='#9db26c',bloom='#d9481c',vygie='#d6467a',heart='#ffd27a'))
# the sun, just above the ground: the same round light that is behind a librarian's face
s='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 46" width="64" height="46"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="#ffd890"/><stop offset="1" stop-color="#f5a03e"/></linearGradient><clipPath id="c"><path d="M0 0H64V37.6Q32 33.6 0 37.6Z"/></clipPath></defs>'
s+='<g clip-path="url(#c)"><circle cx="32" cy="23" r="23" fill="#ffb260" opacity=".16"/><circle cx="32" cy="23" r="20" fill="url(#s)"/></g>'
s+=P('M4 38.6Q32 32.4 60 38.6 32 36.4 4 38.6Z','#e8915a')+'</svg>'
open(OUT+'sun.svg','w').write(s); print('sun.svg',len(s))
