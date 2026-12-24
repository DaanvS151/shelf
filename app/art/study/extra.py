import sys; sys.path.insert(0,'.')
from pan import *
BG={0:'#111b29',1:'#f4f2ea'}
def save(name,box,g,defs=''):
    x,y,w,h=box; s=shrink(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x} {y} {w} {h}" width="{w}" height="{h}">{defs}{g}</svg>'); open(OUT+name,'w').write(s); print(name,len(s),'gz',len(gzip.compress(s.encode(),9)))
def wedge(cx,cy,R,a0,a1,w):
    """an engraved arc: thick in the middle, sharp at both ends"""
    p=lambda a,q:(cx+q*math.cos(a),cy+q*math.sin(a)); m=(a0+a1)/2; k=1/max(.2,math.cos((a1-a0)/2))
    (ax,ay),(bx,by)=p(a0,R),p(a1,R); (ox,oy),(ix,iy)=p(m,(R+w/2)*k+0),p(m,(R-w/2)*k)
    return f'M{n(ax)} {n(ay)}Q{n(ox)} {n(oy)} {n(bx)} {n(by)}Q{n(ix)} {n(iy)} {n(ax)} {n(ay)}Z'
def moon():
    """a full moon with a smooth edge: seas, a soft shade along one side, and its light round it in fine broken rings"""
    r=random.Random(12); d=''
    for k,R in enumerate((58,66,76)):
        a=r.uniform(0,1)
        while a<6.1+r.uniform(0,.2):
            l=r.uniform(.3,.8); d+=wedge(0,0,R,a,a+l,2.2-k*.3); a+=l+r.uniform(.14,.4)+k*.06
    g=f'<path fill="#9dbbd6" opacity=".26" d="{d}"/><circle r="51" fill="#9dbbd6" opacity=".16"/><circle r="46" fill="#f8e8bc"/>'
    # the shade: two crescents, one inside the other, both with an even edge
    c=lambda k,x,y:f'M{n(46*math.cos(-.95))} {n(46*math.sin(-.95))}A46 46 0 0 1 {n(46*math.cos(2.35))} {n(46*math.sin(2.35))}A{k} {k} 0 0 0 {n(46*math.cos(-.95))} {n(46*math.sin(-.95))}Z'
    g+=f'<path fill="#efd9a0" d="{c(56,0,0)}"/><path fill="#e3c687" d="{c(49.5,0,0)}"/>'
    # seas: round spots that run into each other, no edges
    e=lambda x,y,a,b,t=0:f'<ellipse cx="{x}" cy="{y}" rx="{a}" ry="{b}"'+(f' transform="rotate({t} {x} {y})"' if t else '')+'/>'
    g+='<g fill="#e6cd94">'+e(-17,-19,12,9,-24)+e(-23,-8,8,9.5)+e(-5,-27,7,4.5,-12)+e(5,-9,10,8,20)+e(14,-3,7,8)+e(-10,16,9,7,30)+e(-17,22,5,4)+'</g><g fill="#d9b978">'+e(15,-25,4.5,3.6)+e(10,20,6,4.8,-12)+e(27,8,3.4,4.4)+'</g><g fill="#fbf0cf">'+e(-15.5,-20.5,5.500,3.600,-24)+e(-31,12,3,4)+e(-1,33,4.500,2.600)+'</g>'
    save('moon.svg',(-112,-112,224,224),g)
def nightclouds():
    """long thin clouds with the light of the moon on top"""
    def one(x,y,s,f=1): return at(x,y,s,'<path fill="#34557d" d="M-92 6C-70 5-66-3-50-4C-44-13-26-15-18-7C-8-14 8-13 14-5C30-9 44-4 50 1C64 0 78 3 96 6C70 9 40 9 10 9S-60 9-92 6Z"/><path fill="#4d739d" d="M-70 2C-62 0-60-4-50-4C-44-13-26-15-18-7C-8-14 8-13 14-5C30-9 44-4 50 1C40-1 30-3 20-1C10-7-6-8-14-2C-24-8-38-7-44 0C-54 0-60 1-70 2Z"/>',f<0)
    save('clouds-night.svg',(0,0,640,150),one(500,52,1.25)+one(330,104,.8,-1)+one(110,34,.95,-1)+one(600,122,.6))
def stars():
    r=random.Random(23); g=''; d=''
    for _ in range(46):
        x,y=r.uniform(6,634),r.uniform(0,1)**1.3*300+6; m=r.random()**3
        if m>.42: s=2.200+m*2.600; d+=f'M{n(x)} {n(y-s)}Q{n(x)} {n(y)} {n(x+s)} {n(y)}Q{n(x)} {n(y)} {n(x)} {n(y+s)}Q{n(x)} {n(y)} {n(x-s)} {n(y)}Q{n(x)} {n(y)} {n(x)} {n(y-s)}Z'
        else: g+=f'<circle cx="{n(x)}" cy="{n(y)}" r="{n(.6+m)}"/>'
    save('stars.svg',(0,0,640,320),f'<g fill="#eef0dc" opacity=".8">{g}<path d="{d}"/></g>')
def few():
    """some stars for beside a title: nothing is written there"""
    d='';g=''
    for x,y,m in ((12,22,2.6),(34,52,1.7),(58,12,2),(86,38,3.4),(104,10,1.6),(128,58,2.2),(150,20,2.8),(176,44,1.8),(8,66,1.5)): d+=f'M{n(x)} {n(y-m*1.3)}Q{n(x)} {n(y)} {n(x+m*1.3)} {n(y)}Q{n(x)} {n(y)} {n(x)} {n(y+m*1.3)}Q{n(x)} {n(y)} {n(x-m*1.3)} {n(y)}Q{n(x)} {n(y)} {n(x)} {n(y-m*1.3)}Z'
    for x,y in ((24,8),(46,34),(70,60),(98,62),(118,28),(140,40),(164,64),(182,12)): g+=f'<circle cx="{x}" cy="{y}" r=".8"/>'
    save('few-night.svg',(0,0,190,72),f'<g fill="#f4efd8" opacity=".9">{g}<path d="{d}"/></g>')
def fewclouds():
    c=day; save('few-day.svg',(0,0,190,72),cloud(128,42,.56,c)+cloud(58,22,.34,c)+bird(14,16,.42,c)+bird(27,10,.32,c,1))
def cloud(x,y,s,c):
    b='#ffffff'; sh='#c3d5dd'
    g=f'<path fill="{b}" d="M-60 0C-72-1-72-14-60-15C-60-27-44-31-37-23C-32-40-6-43 2-27C10-35 27-31 28-19C38-24 50-17 48-8C58-9 62 0 52 0Z"/><path fill="{sh}" d="M-60 0C-66-.500-69-4-68.500-7.500C-55-4-40-8-30-5C-14-1 0-8 14-6C28-4 40-9 48-8C58-9 62 0 52 0Z"/>'
    d=''.join(f'M{a} {b}l{l} {h} {-l} {1.300-h}Z' for a,b,l,h in ((-52,-14,15,-1),(-28,-24,18,-1),(-26,-19,12,0),(6,-22,14,0),(8,-17,20,-1),(34,-13,10,0),(-46,-3.500,22,-1),(-4,-3,26,-1)))
    return at(x,y,s,g+f'<path fill="#9fbccb" d="{d}"/>')
def clouds():
    c=day; save('clouds.svg',(0,0,640,150),cloud(520,62,1.000,c)+cloud(395,30,.55,c)+cloud(110,128,.62,c)+bird(300,46,.62,c)+bird(326,36,.5,c,1)+bird(284,30,.42,c)+bird(604,104,.6,c,1)+bird(584,116,.5,c))
def ivy(c,pts,r):
    """leaves up a wall, three points each"""
    A='#3f7468' if not c.day else '#6f9a62'; B='#264b52' if not c.day else '#4a7350'; d=['','']
    for i,(x,y) in enumerate(pts):
        for _ in range(3):
            X,Y,s,t=x+r.uniform(-7,7),y+r.uniform(-6,6),r.uniform(3.6,5.6),r.uniform(-.7,.7); q=lambda a,b:f'{n(X+s*(a*math.cos(t)-b*math.sin(t)))} {n(Y+s*(a*math.sin(t)+b*math.cos(t)))}'
            d[r.random()<.55]+=f'M{q(0,1)}Q{q(-1,.7)} {q(-1,-.2)}L{q(-.35,-.15)} {q(0,-1.1)} {q(.35,-.15)} {q(1,-.2)}Q{q(1,.7)} {q(0,1)}Z'
    return line(P(pts,0),B,1.6)+fill(d[0],B)+fill(d[1],A)
def frame(c,k):
    """the round window high in a gable, where whoever helps you is at home. The opening is 100 wide round 0,0"""
    r=random.Random(7); W=c.walls[2]; S=c.shade[2]; T=c.trim; T2=c.trim if c.day else c.trimd; D=c.trimd; g=''
    # the chimney stands behind the ridge; the roof runs from the head of the gable to the right and down
    g+=smokes(65,-104,c,.5)+chimney(58,-72,17,22,c,r,2,7)
    g+=poly([(20,-77),(82,-77),(119,46),(119,84),(30,84)],c.slate[0])+courses((36,-77),(82,-77),(118,44),(70,44),14,c.rcut,1,.45,r,10,.42)+cuts([(72,-77),(82,-77),(119,46),(100,46)],103,9,1.8,c.ink,.4,.3,.9,r)+line('M30-77H82',c.edge,2.6)+line('M82-77L119 46V84',c.trimd,2.4)
    out='M-104 84V60C-104 44-88 40-80 28C-72 16-72-2-70-16C-68-40-56-54-38-60V-80H38V-60C56-54 68-40 70-16C72-2 72 16 80 28C88 40 104 44 104 60V84Z'
    g+=f'<path fill="{W}" d="{out}"/>'
    cl=f'<clipPath id="g"><path d="{out}"/></clipPath>'
    inner=bricks(-104,-60,208,144,S,.7,r,.012)
    inner+=cuts([(-104,-60),(-44,-60),(-44,84),(-104,84)],8,8,2,c.cut,.4 if not c.day else .55,.35,.8,r)+cuts([(48,-60),(104,-60),(104,84),(48,84)],-10,6,2.200,S,1,.4,.95,r,1)
    g+=f'<g clip-path="url(#g)">{inner}</g>'
    # stone along the edge, with a scroll at each foot
    e='M-104 60C-104 44-88 40-80 28C-72 16-72-2-70-16C-68-40-56-54-38-60'; e2='M104 60C104 44 88 40 80 28C72 16 72-2 70-16C68-40 56-54 38-60'
    g+=line(e2,T2,7)+line(e,T,7)+line('M-101 56C-99 47-86 42-77.500 28C-70 15-70-2-67.500-16C-65-37-54-50-38-57',c.ink,1,.35)
    for s in (-1,1): g+=f'<circle cx="{s*96}" cy="62" r="11" fill="{T if s<0 else T2}"/><circle cx="{s*96}" cy="62" r="6.500" fill="{D if c.day else c.stoned}"/><circle cx="{s*96}" cy="62" r="3" fill="{T if s<0 else T2}"/>'
    g+=rect(-112,72,34,6,T)+rect(78,72,34,6,T2)
    # the head: a cornice with a shell on it
    g+=rect(-44,-66,88,6.500,T)+rect(-44,-60.500,88,2,c.ink+'66')+rect(-38,-82,76,16,W)+rect(-46,-86,92,6.500,T)+f'<path fill="{T}" d="M-34-86C-32-99-16-104 0-104C16-104 32-99 34-86Z"/>'
    g+=line(''.join(f'M0-87L{n(27*math.sin(a))} {n(-87-13*math.cos(a))}' for a in (-1.150,-.8,-.4,0,.4,.8,1.150)),D,1.800,.9)
    g+=line('M-30-78H-16M-10-74H8M14-78H30M-28-71H-20M20-71H32',S,1.500,1,'butt')
    # stones round the opening, four of them keystones
    g+=f'<circle r="59" fill="{T}"/><path fill="{T2}" d="M41.700-41.700A59 59 0 0 1 -41.700 41.700Z"/>'
    g+=line(''.join(f'M{n(51*math.cos(a))} {n(51*math.sin(a))}L{n(59*math.cos(a))} {n(59*math.sin(a))}' for a in [i*math.pi/12+.13 for i in range(24)]),D if c.day else c.stoned,1.500,.9,'butt')
    for a in (0,90,180,270): g+=f'<g transform="rotate({a})"><path fill="{T if a in(0,270) else T2}" d="M-7-49L-9-66H9L7-49Z"/><path fill="none" stroke="{c.ink}" stroke-opacity=".35" d="M-7-51L-8.700-65H8.700L7-51"/></g>'
    g+=f'<circle r="54" fill="{c.lit if not c.day else "#f2bd4e"}"/><circle r="50.500" fill="{c.ink}"/>'
    g+=ivy(c,[(-92,82),(-88,68),(-80,54),(-84,42),(-73,34),(-70,20),(-62,12)],random.Random(4))
    # two small windows under it cannot be seen for the roofs; birds on the ledge can
    g+=at(-24,-109,.0001,'')+at(-60,-46.5,.62,pigeon(c))+at(60,-52,.56,pigeon(c),1)
    save(f'gable-{k}.svg',(-120,-150,240,234),g,f'<defs>{cl}</defs>')
def view(c,k):
    """an attic window that stands open; what is behind the opening is the town itself (put there by the stylesheet)"""
    T=c.trim if c.day else '#8ea6bb'; T2=c.trimd if c.day else '#5d7690'; I=c.ink; w=BG[c.day]; r=random.Random(3)
    op='M60 176V84A80 74 0 0 1 220 84V176Z'
    g=f'<path fill="{w}" fill-rule="evenodd" d="M0 0H280V206H0Z{op}"/>'
    # the casing
    g+=f'<path fill="none" stroke="{T2}" stroke-width="13" d="M60 178V84A80 74 0 0 1 220 84V178"/><path fill="none" stroke="{T}" stroke-width="9" d="M58.500 178V84A81.500 75.500 0 0 1 221.500 84V178"/><path fill="none" stroke="{I}" stroke-width="1" opacity=".4" d="M63.500 178V84A76.500 70.500 0 0 1 216.500 84V178"/>'
    # the light over it: bars like a fan
    g+=line('M66 84H214M140 84V14M140 84L92 26M140 84L188 26',T,3.400,1,'butt')+f'<path fill="{T}" d="M124 84A16 15 0 0 1 156 84Z"/>'
    # the two halves, open to us
    for s in (0,1):
        m=lambda x:280-x if s else x; L=T2 if s else T
        a=[(m(57),86),(m(14),74),(m(14),190),(m(57),176)]
        g+=poly(a,L)
        for i in range(3):
            y0=lambda t,x:(86+(176-86)*t)+((74+(190-74)*t)-(86+(176-86)*t))*(57-x)/43
            for u0,u1 in ((52,38),(34,19)):
                t0,t1=.05+i*.31,.05+i*.31+.27
                g+=poly([(m(u0),y0(t0,u0)),(m(u1),y0(t0,u1)),(m(u1),y0(t1,u1)),(m(u0),y0(t1,u0))],'#3d5f80' if not c.day else '#bcd3de')
                if (i+u0)%2==0: g+=poly([(m(u0-1),y0(t0+.16,u0)),(m(u0-7),y0(t0+.02,u0-7)),(m(u0-11),y0(t0+.02,u0-11)),(m(u0-1),y0(t0+.24,u0))],'#7d9dbb' if not c.day else '#f2f8f6')
        g+=line(f'M{m(14)} 74V190',I,1.200,.4)
    # the sill, a board that sticks out
    g+=rect(22,177,236,10,T)+rect(22,185,236,6,T2)+rect(34,191,212,3,I+'55')+line('M30 180.500h38M80 182h22M150 180.500h46M212 182h26',T2,1.200,.8,'butt')
    return g,w
def pot(x,y,s,c):
    g='<path fill="%s" d="M-3-14C-20-14-26-26-17-31C-22-42-7-48-2-40C4-50 19-44 16-33C26-28 21-14 5-14Z"/><path fill="%s" d="M2-14C16-14 25-27 16-33C16-24 10-18 2-14ZM-17-31C-10-32-8-28-10-24C-13-26-16-28-17-31ZM-2-40C2-36 1-31-2-29C-4-33-4-37-2-40Z"/>'%(c.leaf,c.leafd)
    g+=''.join(f'<circle cx="{x}" cy="{y}" r="{q}" fill="{c.flower}"/>' for x,y,q in ((-14,-36,4.500),(-10,-41,3.500),(4,-46,5),(9,-42,3.800),(14,-28,4),(-6,-29,3.500),(3,-32,3)))+line('M-15-37l2 1M3-47l3 1M13-29l2 1',c.edge,1.200,.7)
    g+=f'<path fill="{c.pot}" d="M-11 0L-14-13H14L11 0Z"/><path fill="{c.pot}" d="M-16-18H16V-12H-16Z"/><path fill="{c.ink}" opacity=".3" d="M4 0L5-12H14L11 0ZM5-18H16V-12H5Z"/>'
    return at(x,y,s,g)
def pile(x,y,c):
    """books lying on each other"""
    g=''; yy=y
    for w,h,col,o in ((44,8,'#b5493a',0),(38,7,'#3c6285',3),(41,9,'#d99a43',1)):
        g+=rect(x+o,yy-h,w,h,col)+rect(x+o+w-5,yy-h+1.500,5,h-3,'#f4ead2')+rect(x+o+5,yy-h,2.500,h,'#ffffff55')+rect(x+o+w-12,yy-h,2,h,'#ffffff55')+rect(x+o,yy-1.500,w-5,1.500,'#00000033'); yy-=h
    return g
def extras(c,k):
    frame(c,k)
    g,w=view(c,k); save(f'window-{k}.svg',(0,0,280,206),g+pot(84,178,.8,c)+pile(168,177,c)+at(188,153,.94,cat_sit(c,0),0)+at(188,153,.94,fill(limb([(9,-3,8),(17,-1.500,7),(23.500,4,6),(26,14,5.600),(23.500,22,5.200),(24.500,27.500,4.700),(28.500,29.500,4.300),(32.500,28.500,3.800)],5),c.cat)))
    # at night a wish may fall
    save(f'search-{k}.svg',(0,0,280,206),g+at(150,178,2.1,telescope(c))+pot(92,178,.66,c))
    save(f'cat-{k}.svg',(-32,-78,64,102),cat_sit(c,1,'#00000066'))
    # the bar: a ridge of round caps with the slates under it. Nothing shows between them: it is one closed edge
    A,B,L,E=('#1c3049','#15263b','#294462','#8fa9c0') if not c.day else ('#3b5b79','#33516d','#4a6b8a','#fffdf6')
    s=rect(0,0,88,90,A); d='';e=''
    for i,y in enumerate((30,48,66,84)):
        for q in range(-1,4): X=q*22+(11 if i%2 else 0); d+=f'M{X} {y-9}Q{X} {y} {X+11} {y}T{X+22} {y-9}'
    s+=line(d,B,1.6,1,'butt')
    s+=rect(0,0,88,13,B)+''.join(rect(x,3,20.500,9,L) for x in (.75,22.75,44.75,66.75))+rect(0,0,88,3,E)+rect(0,12.500,88,1.500,'#0b1420' if not c.day else '#223d56'); save(f'ridge-{k}.svg',(0,0,88,90),s)
    # the dormer in that ridge, for whoever answers: the same on both sides
    s=fill('M2 62C20 60 25 53 25 41A37 37 0 0 1 99 41C99 53 104 60 122 62Z',B)+f'<path fill="none" stroke="{E}" stroke-width="3" d="M3 31.500H19C24 31.500 26 33 27.500 30A36 36 0 0 1 96.500 30C98 33 100 31.500 105 31.500H121"/>'
    s=f'<circle cx="62" cy="40" r="36.500" fill="{B}"/><path fill="none" stroke="{E}" stroke-width="3" stroke-linejoin="round" d="M0 28.500H27.500A36.500 36.500 0 0 1 96.500 28.500H124"/>'
    save(f'dormer-{k}.svg',(0,0,124,62),s)
    # the light over a door, for the four ways: a fan of glass
    w='#1c2c40' if not c.day else '#ffffff'
    fan=f'<path fill="{"#0e1a2b" if not c.day else "#5f93b5"}" opacity=".24" d="M0 30V0H9L50 30ZM100 30V0H91L50 30Z"/><path fill="none" stroke="{w}" stroke-width="2.600" d="M50 30L22-6M50 30L78-6"/><path fill="{w}" d="M41 30A9 8 0 0 1 59 30Z"/>'
    open(OUT+f'fan-{k}.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 30" preserveAspectRatio="none">{fan}</svg>')
if __name__=='__main__':
    moon(); nightclouds(); stars(); few(); fewclouds(); clouds(); extras(night,'night'); extras(day,'day')
    import os; print(sum(len(gzip.compress(open(OUT+f,'rb').read(),9)) for f in os.listdir(OUT) if f.endswith('.svg')))
