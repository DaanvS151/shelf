"""What stands by itself: the wallpaper, the frame, the mantelshelf and the window on the first page, plates and tags, the edge of the desk."""
import gzip
from pano import *
from figs8 import *
from bake import bake
def save(name,body,w,h,k=1,defs='',q=1,raw=False):
    t=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {n(w*k)} {n(h*k)}" width="{n(w)}" height="{n(h)}">'+(f'<defs>{defs}</defs>' if defs else '')+body+'</svg>'
    if not raw: t=bake(t,q)
    open(OUT+name,'w').write(t); print(name,len(t),len(gzip.compress(t.encode(),9)))
def paper(nm):
    """stripes, and in every other one a sprig: so quiet that words can stand on it"""
    a,b,l,m=('#1c2f27','#1f342b','#253b32','#253b31') if nm=='night' else ('#b7c3a2','#bdc9a9','#c5d0b3','#adbb97')
    s=P(a,rect(0,0,256,384))+P(b,rect(0,0,128,384))+P(l,rect(0,0,3,384)+rect(125,0,3,384)+rect(8,0,1.6,384)+rect(118,0,1.6,384))
    def sprig(x,y):
        d=line(f'M{x} {y+52}C{x+6} {y+20} {x-6} {y-10} {x} {y-40}',2.2,8,(.6,0))
        for i,u in enumerate((34,8,-16)):
            z=34-i*8
            for q in(-1,1): d+=f'M{x} {y+u}C{x+q*8} {y+u-20} {x+q*z*.8:.1f} {y+u-16} {x+q*z} {y+u-z*.95:.1f}C{x+q*z*.9:.1f} {y+u-4} {x+q*z*.45:.1f} {y+u+4} {x} {y+u}Z'
        return d+f'M{x} {y-62}C{x+13} {y-50} {x+10} {y-38} {x} {y-34} {x-10} {y-38} {x-13} {y-50} {x} {y-62}Z'
    s+=P(m,sprig(192,96)+sprig(192,288))+P(m,ell(64,0,5,5)+ell(64,192,5,5)+ell(64,384,5,5))
    save(f'paper-{nm}.svg',s,64,96,4,q=1)
def frame(c,nm):
    """a gilt frame round a mount; 9 parts, corner 30 of 100. On every corner a shell, all of it within the corner, so that nothing of it is drawn out along the sides"""
    g0,g1,g2,g3,ln=('#5a3910','#a8762c','#dcaa50','#ffe0a0','#3d2509') if c['lit'] else ('#7a531c','#b8862f','#e0b659','#fbe8b2','#5e3f14')
    ring=lambda a,b:topath(poly(rect(a,a,400-2*a,400-2*a)).difference(poly(rect(b,b,400-2*b,400-2*b))))
    s=P(ln,ring(0,68))+P(g1,ring(3,68))
    # light from above and the right
    s+=P(g2,'M3 3H397L370 30H30Z')+P(g3,'M3 3H397L391 9H9Z')+P(g0,'M3 397H397L370 370H30Z')+P(mix(g1,g0,.45),'M3 3V397L30 370V30Z')
    s+=P(g2,topath(poly(rect(30,30,340,340)).difference(poly(rect(40,40,320,320)))))+P(g3,rect(30,30,340,3))+P(g0,topath(poly(rect(40,40,320,320)).difference(poly(rect(58,58,284,284)))))+P(c['r1'],topath(poly(rect(44,44,312,312)).difference(poly(rect(54,54,292,292)))))
    s+=P(g2,topath(poly(rect(58,58,284,284)).difference(poly(rect(68,68,264,264)))))+P(g3,rect(58,338,284,3)+rect(338,58,3,284))
    def shell(r0,r1,o): # five round lobes from edge to edge of the corner
        q=lambda r,a:(o+r*math.cos(math.radians(a)),o+r*math.sin(math.radians(a))); d=f'M{o} {o}L{n(q(r0,0)[0])} {n(q(r0,0)[1])}'
        for i in range(5):
            e=q(r0,18*i+18); u=q(r1,18*i+3); v=q(r1,18*i+15); d+=f'C{n(u[0])} {n(u[1])} {n(v[0])} {n(v[1])} {n(e[0])} {n(e[1])}'
        return d+'Z'
    for q in range(4):
        m=[(1,1,0,0),(-1,1,400,0),(-1,-1,400,400),(1,-1,0,400)][q]; hi=g3 if q<2 else g2; md=g2 if q<2 else g1
        gr=''.join(wedge(3+30*math.cos(math.radians(a)),3+30*math.sin(math.radians(a)),3+94*math.cos(math.radians(a)),3+94*math.sin(math.radians(a)),2.8) for a in(18,36,54,72))
        s+=f'<g transform="translate({m[2]} {m[3]}) scale({m[0]} {m[1]})">'+P(ln,shell(100,121,0))+P(md,shell(96,116,3))+P(hi,shell(80,97,3))+P(md,shell(74,90,3))+P(g0,gr)+P(ln,'M0 0H34C34 20 20 34 0 34Z')+P(hi,'M3 3H29C29 18 18 29 3 29Z')+P(md,'M6 6H22C22 15 15 22 6 22Z')+'</g>'
    save(f'frame-{nm}.svg',s,100,100,4,q=1)
def plate(name,fill,edge,light,line_,screw=None,shade_=None):
    """a plate with the corners scooped out; 9 parts, corner 14 of 48"""
    def out(i,r): # i from the edge, r of the scoop, in tenths
        a,b=i,480-i; k=r*.45
        return f'M{a+r} {a}H{b-r}C{b-r} {a+k:.0f} {b-k:.0f} {a+r} {b} {a+r}V{b-r}C{b-k:.0f} {b-r} {b-r} {b-k:.0f} {b-r} {b}H{a+r}C{a+r} {b-k:.0f} {a+k:.0f} {b-r} {a} {b-r}V{a+r}C{a+k:.0f} {a+r} {a+r} {a+k:.0f} {a+r} {a}Z'
    s=P(edge,out(0,70))+P(fill,out(10,72))
    if light: s+=P(light,within(rect(0,10,480,9),out(10,72)))
    if shade_: s+=P(shade_,within(rect(0,458,480,12),out(10,72)))
    if line_: s+=P(line_,topath(poly(out(34,78)).difference(poly(out(43,80)))))
    save(name,s,48,48,10,q=1)
def plates():
    plate('plate-night.svg','#e2b45c','#7a5118','#ffe9b4','#a87630',shade_='#bd8a38')
    plate('plate-day.svg','#235843','#123427','#5d8f74','#c9a358',shade_='#184434')
    plate('tag-night.svg','#442e1e','#1a100a','#6d4c31','#7f5a35',shade_='#38251a')
    plate('tag-day.svg','#fffaf0','#c3a474','#ffffff','#d8bd8c',shade_='#f1e3c8')
    # and the same while you write on it
    plate('write-night.svg','#4a3221','#f0c266','#6d4c31','#e8b95f',shade_='#38251a')
    plate('write-day.svg','#fffdf7','#235843','#ffffff','#3f7a5c',shade_='#f1e3c8')
def shelf(c,nm):
    """the mantelshelf of the first page, 620 wide, its board at 58 of 84. The middle stays free for the two names"""
    L=c['lit']; s=''; Y=58*4; W=620*4; m=W/2
    s+=G(cat(c),m-138*4,Y+4,1.25)
    s+=G(books_flat(c,[('g2','g1','y3'),('r2','r0','y3'),('b2','b1','p3')],150,3),m+146*4,Y,1.1)+G(teapot(c),m+144*4,Y-59*1.1,1.15)+G(cup(c),m+111*4,Y,1.3)
    if L: s+=glow('a',m-236*4,Y-140,90)
    s+=G(candle(c,24),m-236*4,Y,1.05)+G(clock(c),m+252*4,Y,1.5)+G(pot(c),m-276*4,Y,1.1)
    s+=P(c['ink'],rect(0,Y+92,W,12),opacity=.4)
    s+=P(c['w3'],rect(0,Y,W,34))+P(c['w4'],rect(0,Y,W,6))+P(c['w1'],rect(0,Y+34,W,8))+P(c['w2'],rect(0,Y+42,W,34))+P(c['w1'],rect(0,Y+76,W,28))
    r=random.Random(4); s+=P(c['w4'],cuts(rect(0,Y+8,W,24),0,8,1.8,5,brk=170,lo=.4))+P(c['w3'],''.join(rect(x,Y+48,18,22) for x in range(6,W,36)))+P(c['w1'],''.join(rect(x+14,Y+48,4,22) for x in range(6,W,36)))
    d=f'<radialGradient id="a"><stop stop-color="#ffcf78" stop-opacity=".6"/><stop offset=".4" stop-color="#f0a94c" stop-opacity=".26"/><stop offset="1" stop-color="#c9772c" stop-opacity="0"/></radialGradient>' if L else ''
    save(f'shelf-{nm}.svg',s,620,84,4,d,1)
def sill(c,nm):
    """the window behind the books of the first page: 700 x 190"""
    W,H=2800,760; x0,x1=300,2500; s=''
    s+=P(c['w1'],rect(x0-60,0,x1-x0+120,H))+f'<clipPath id="v"><path d="{rect(0,-H,x1-x0,H)}"/></clipPath><g transform="translate({x0} {H})" clip-path="url(#v)">'+outside(c,x1-x0,H,x=.62,wide=1)+'</g>'
    fr,sh,hi=(c['w2'],c['w0'],c['w4']) if c['lit'] else (c['p4'],c['p2'],'#ffffff')
    b=''.join(rect(x,0,22,H) for x in(x0,x1-22))+''.join(rect(x0+(x1-x0)*i/5-9,0,18,H) for i in(1,2,3,4))+rect(x0,250,x1-x0,18)+rect(x0,H-20,x1-x0,20)
    s+=P(fr,b)+P(sh,''.join(rect(x0+(x1-x0)*i/5+6,0,4,H) for i in(1,2,3,4))+rect(x0,268,x1-x0,5))+P(hi,rect(x0,250,x1-x0,3)+rect(x0,H-20,x1-x0,3))
    for q,x in((1,x0+70),(-1,x1-70)): s+=G(curtain(c,950,q),x,H+190,1.0)
    save(f'sill-{nm}.svg',s,700,190,4,q=1)
def desk(c,nm):
    """the edge of a desk; 9 px of top, a carved lip, the front. 480 wide and it goes on"""
    W=480*4; s=P(c['w1'],rect(0,0,W,400)); r=random.Random(7)
    s+=P(c['w3'],rect(0,0,W,30))+P(c['w4'],rect(0,0,W,7))+P(c['w4'],''.join(wedge(x,r.uniform(12,27),x+r.uniform(100,260),r.uniform(12,27),2) for x in range(0,W-240,60)))
    s+=P(c['ink'],rect(0,30,W,8))+P(c['w2'],rect(0,38,W,362))+P(c['w1'],rect(0,38,W,10))
    g=''
    for i in range(70):
        y=r.uniform(56,392); x=r.uniform(0,W-420); g+=ribbon([(x+j*r.uniform(52,56),y+6*math.sin(x+j*.7)) for j in range(8)],r.uniform(1.6,2.8))
    s+=P(c['w1'],g,opacity=.75)
    save(f'desk-{nm}.svg',s,480,100,4,q=1)
def ledge(c,nm):
    """over the picture on the first page: the top of a bookcase, with a lamp, an owl and a mouse. 640 x 128, counted from the right; its board from 106 to 119.
    The name of the library stands above the left part, so there nothing comes higher than 74"""
    L=c['lit']; W=640*4; Y=106*4; s=''; X=lambda p:W-p*4  # p: pixels from the right
    lx,ly=X(62),Y-236
    if L: s+=glow('a',lx,ly+16,520)+P('#ffd98f',rays(lx,ly+10,150,372,140,400,9,3,12),opacity=.55)
    else:
        q=''; q2=''
        for i in range(2):
            for j in range(2):
                a0=X(196)+i*190; u0=26+j*150; u1=u0+132; sl=.62; k=lambda xx,yy:xx+(yy-26)*sl
                q+=f'M{n(k(a0,u0))} {u0}L{n(k(a0+172,u0))} {u0+34} {n(k(a0+172,u1))} {u1+34} {n(k(a0,u1))} {u1}Z'
        s+=P('#fff3c9',q,opacity=.6)+P('#fffbe8',cuts(q,58,24,3.2,3,t=(0,1),lo=.3,brk=80,inset=4),opacity=.7)
    # what stands on it, from the left
    s+=G(volumes(c,[(24,112,'g2','g1',0),(30,122,'r1','r0',2),(20,102,'y2','y1',1),(28,118,'b1','b0',0),(24,108,'r2','r1',1),(32,120,'g1','g0',2),(22,104,'b2','b1',1),(26,116,'r1','r0',0),(20,100,'y2','y1',2),(30,122,'b1','b0',1),(24,110,'g2','g1',2),(18,98,'r2','r1',0)],0,(24,112,'y2','y1',13)),X(424),Y)
    if L: s+=G(mouse(c),X(318),Y,.92)
    pile=[('r2','r0','y3'),('b2','b1','p3')]
    s+=G(books_flat(c,pile,168,6),X(263),Y,1.05)+G(specs(c),X(266),Y-35,.8)
    s+=G(quill(c),X(208),Y,.76)
    s+=G(books_flat(c,[('b2','b1','y3'),('g2','g1','p3')],150,4),X(118),Y,1.1)+G(brown_owl(c,L),X(118),Y-37,.98)
    s+=G(tablelamp(c),lx,Y,1.36)
    s+=G(volumes(c,[(28,126,'r1','r0',2),(24,114,'g2','g1',1),(30,130,'b1','b0',0),(26,118,'y2','y1',2)],0),X(19),Y)
    if L: s+=G(moth(c,.62,-24),X(108),62)+G(moth(c,.44,30),X(24),40)
    # the cornice: a lit edge, a fillet, a hollow, and its shadow over what hangs below
    s+=P(c['w3'],rect(0,Y,W,20))+P(c['w4'],rect(0,Y,W,5))+P(c['w4'],cuts(rect(0,Y+6,W,14),0,6,1.7,5,brk=170,lo=.35))+P(c['w0'],rect(0,Y+20,W,5))+P(c['w2'],rect(0,Y+25,W,14))+P(c['w1'],rect(0,Y+39,W,13))
    s+=P('#0a0604' if L else '#33200f',rect(0,Y+52,W,14),opacity=.55 if L else .3)+P('#0a0604' if L else '#33200f',rect(0,Y+66,W,22),opacity=.26 if L else .12)
    if L: s+=P('#ffce78',ell(lx,Y+3,300,3.4),opacity=.75)
    d='<radialGradient id="a"><stop stop-color="#ffcf78" stop-opacity=".6"/><stop offset=".35" stop-color="#f0a94c" stop-opacity=".3"/><stop offset=".7" stop-color="#c9772c" stop-opacity=".1"/><stop offset="1" stop-color="#c9772c" stop-opacity="0"/></radialGradient>' if L else ''
    save(f'ledge-{nm}.svg',s,640,128,4,d,1)
if __name__=='__main__':
    for nm,c in(('night',NIGHT),('day',DAY)): paper(nm);frame(c,nm);shelf(c,nm);sill(c,nm);desk(c,nm);ledge(c,nm)
    plates()
