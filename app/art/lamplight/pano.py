"""One long wall of a reading room, 3600 x 340: seen straight on, 1 cm is 1 px, drawn four times as large."""
import sys,os,re
from figs8 import *
OUT='../../src/styles/looks/lamplight/'
W,H=14400,1360; F=1200  # the floor begins here
def mix(a,b,k):
    f=lambda h:[int(h[i:i+2],16) for i in(1,3,5)]
    if len(a)!=7: return a
    return '#'+''.join(f'{round(x*(1-k)+y*k):02x}' for x,y in zip(f(a),f(b)))
def dim(c,k):
    """out of the light"""
    if not c['lit']: return c
    q={a:(mix(v,'#0f1a16',k) if isinstance(v,str) and v[0]=='#' else v) for a,v in c.items()}; 
    for a in('lamp','hot'): q[a]=c[a]
    return q
def at(x,s,y=22): return G(s,x*4,F+y)
def glow(i,x,y,r): return P(f'url(#{i})',ell(x,y,r,r))
def pano(c):
    L=c['lit']; bg='#20150e' if L else '#f8f0e0'
    grad=lambda i,st:f'<radialGradient id="{i}">'+''.join(f'<stop offset="{o}" stop-color="{k}" stop-opacity="{a}"/>' for o,k,a in st)+'</radialGradient>'
    s=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W//4}" height="{H//4}"><defs>'
    if L: s+=grad('a',((0,'#ffcf78',.62),(.3,'#f0a94c',.36),(.65,'#c9772c',.13),(1,'#c9772c',0)))+grad('b',((0,'#ff9a3c',.5),(.4,'#e06a22',.26),(1,'#c9571c',0)))
    s+='</defs>'
    # dado: a rail, panels, the skirting
    d1,d2,di,dl=c['dado'],c['dado2'],c['dadoi'],c['dadol']
    s+=P(d1,rect(0,832,W,368))+P(d2,rect(0,816,W,26))+P(dl,rect(0,816,W,4))+P(di,rect(0,842,W,7))
    p=''.join(rect(x+22,884,256,220) for x in range(0,W,300)); s+=P(d2,p)+P(di,''.join(rect(x+22,884,256,5)+rect(x+22,884,5,220) for x in range(0,W,300)))+P(dl,''.join(rect(x+22,1101,256,3)+rect(x+275,884,3,220) for x in range(0,W,300)))
    r=random.Random(1); s+=P(d1,''.join(cuts(rect(x+34,896,232,196),90,27,2.3,x//300%3,lo=.3,t=(.0,.9),jit=.5) for x in range(0,W,300)),opacity=.6)
    s+=P(d2,rect(0,1132,W,68))+P(dl,rect(0,1132,W,4))+P(di,rect(0,1140,W,4))
    # floor: boards nearer and nearer, until they are the page
    fl=['#50301a','#422715','#352012','#2a1a10'] if L else ['#c4955f','#d3ac78','#e5c99e','#f1dfc0']; y=F
    for i,h in enumerate((26,34,42,58)):
        s+=P(fl[i],rect(0,y,W,h+1)); k=''; g=''
        x=r.uniform(0,300)
        while x<W-60: k+=rect(x,y,3,h); x+=r.uniform(300,900)-i*60
        q=''.join(wedge(x,y+r.uniform(5,h-4),x+r.uniform(50,190),y+r.uniform(5,h-4)*0+h*r.uniform(.2,.85),1.8) if 0 else '' for x in())
        for _ in range(80): x=r.uniform(0,W-200); yy=y+r.uniform(5,h-4); g+=wedge(x,yy,x+r.uniform(50,180),yy,1.8)
        nx=fl[i+1] if i<3 else bg
        s+=P(c['ink'],k,opacity=.4 if L else .22)+P(mix(fl[i],'#c98a4a' if L else '#a87640',.3),g)
        # the next board begins with a cut edge
        y+=h; s+=P(mix(fl[i],'#000000',.35 if L else .12),rect(0,y-2.4,W,2.6))
    e=''
    for _ in range(150): x=r.uniform(0,W-300); e+=wedge(x,F+160+r.uniform(-20,2),x+r.uniform(90,320),F+160+r.uniform(-3,3),r.uniform(3,7))
    s+=P(bg,e)
    s+=P(c['ink'],rect(0,F-2,W,8),opacity=.45 if L else .25)
    # ------ the light, before what stands in it
    def lamp(x,h,r1,sd,w=3.4,q=.8): # x px, height cm
        X,Y=x*4,F+22-h*4; return glow('a',X,Y,r1)+P('#ffd98f',rays(X,Y,r1*.34,r1*q,0,360,8.5,w,sd),opacity=.5)
    if L:
        s+=lamp(1236-5.5,97,380,1,3,.72)+lamp(1640,139,600,2)+lamp(2798,106,215,8,2.4)+lamp(3338,150,330,6,2.8)
        s+=glow('b',1800*4,F-130,1000)+glow('a',1692*4,F-560,230)+glow('a',330*4-90,F-520,640)
    else:
        # low sun through windows we do not see
        def sun(x,w=300,y0=230,y1=1010,sl=.62):
            q=''
            for i in range(2):
                for j in range(3):
                    a0=x+i*(w/2+12); u0=y0+j*(y1-y0)/3+10; u1=y0+(j+1)*(y1-y0)/3-10; X=lambda xx,yy:xx+(yy-y0)*sl
                    q+=f'M{n(X(a0,u0))} {n(u0+0)}L{n(X(a0+w/2,u0))} {n(u0+36)} {n(X(a0+w/2,u1))} {n(u1+36)} {n(X(a0,u1))} {n(u1)}Z'
            return P('#fff3c9',q,opacity=.55)+P('#fffbe8',cuts(q,58,26,3.2,int(x),t=(0,1),lo=.3,brk=90,inset=4),opacity=.7)
        for x,q in((560,440),(1960,230),(4190,230),(6860,230),(7880,230),(9880,230),(12430,330)): s+=sun(x,y0=q)
    # ------ 0-560 the way out
    e1=dim(c,.12); e2=dim(c,.3); e3=dim(c,.42)
    s+=G(mousehole(c),310,F)+at(184,bench(dim(c,.08)),20)
    s+=at(330,G(doorlight(c),0,-6)+door(c),0)+at(446,coats(e1),0)+at(505,umbrellas(e1),26)
    # ------ 560-1130 the high shelves
    s+=G(bookcase(e2,1120,1010,6,3,3),768*4,F+8)
    s+=P(c['y2'],rect(768*4-560,F-906,1120,9))+P(c['y4'],rect(768*4-560,F-906,1120,2.4))+at(858,ladder(dim(c,.12),878),30)
    s+=at(986,lowcase(e1,420),10)+G(vase(c),946*4,F-333,1.5)+G(books_flat(c,[('r2','r0','y3'),('g2','g1','p3'),('w3','w1','wl'),('b2','b1','y3')],104,5),998*4,F-333)+G(owl(c),998*4+4,F-333-74,1)+G(picture(c,96,118,'head'),1030*4-14,F-333-60,1)
    s+=at(1095,globe(c),30)
    # ------ 1130-1540 the reading corner
    s+=at(1236,lampside(c),18)+at(1390,chair(c),26)+at(1441,slippers(c),44)
    s+=G(picture(e1,170,130,'hill'),1508*4,F-560)+G(picture(e1,90,110,'leaf'),1549*4,F-580)
    s+=at(1501,G(fern(dim(c,.1),285),0,0,.78),22)
    # ------ 1540-2080 the fire
    s+=at(1640,floorlamp(c),24)+at(1800,mantel(c),8)
    if L: s+=P('url(#b)',ell(7200,F-120,430,430),opacity=.45)
    Y=F+8-448; s+=G(candle(c,56),1691*4,Y,.86)+G(clock(c),1908*4,Y,.68)
    s+=P('#ff9a3c' if L else c['w3'],f'M{7200-160} {F+8}H{7200+160}L{7200+230} {F+44}H{7200-230}Z',opacity=.5 if L else .3)
    s+=at(1800,rug(c,620),50)+at(1786,cat(c),70)+at(1952,logs(c),30)
    # ------ 2080-2540 the window
    s+=G(picture(e2,120,150,'moth'),2110*4,F-570)+G(picture(e2,96,110,'leaf'),2110*4,F-730+20)
    s+=G(window(c),2320*4,F-6)+at(2320,seat(c),16)
    # ------ 2540-3080 clock and chess, a dog
    s+=at(2540,tallclock(dim(c,.2)),14)
    s+=at(2798,chess(c),24)+G(candle(c,26),2798*4,F+24-304,.92)
    s+=at(2980,dog(c),30)
    # ------ 3080-3600 music
    s+=at(3288,piano(dim(c,.06)),14)
    P0=F+14-497; s+=G(metronome(c),3232*4,P0)+G(tablelamp(c),3338*4,P0,.82)+G(books_flat(c,[('b2','b1','y3'),('r2','r0','p3')],110,8),3284*4,P0)
    s+=G(picture(e1,150,120,'ship'),3216*4,F-760)+G(picture(e1,120,100,'moth'),3270*4,F-752)
    s+=at(3480,fern(dim(c,.25),250),22)
    return s+'</svg>'
if __name__=='__main__':
    import gzip; from bake import bake
    for nm,c in(('night',NIGHT),('day',DAY)):
        t=bake(pano(c),1); open(OUT+f'room-{nm}.svg','w').write(t); print(nm,len(t),len(gzip.compress(t.encode(),9)),len(re.findall('[A-Za-z]',''.join(re.findall(r' d="([^"]*)"',t)))))
