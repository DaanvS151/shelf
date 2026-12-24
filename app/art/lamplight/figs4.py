from figs3 import *
def outside(c,w,h,x=.5,wide=0):
    """what the window shows; origin its lower left corner. By night the moon and an owl, by day the garden"""
    mx=x; r=random.Random(8); L=c['lit']
    if L:
        s=P('#17384a',rect(0,-h,w,h))+P('#1f4a5c',ell(w*mx,-h*.8,96,96))+P('#2b6070',ell(w*mx,-h*.8,66,66))
        cx,cy=w*mx,-h*.8
        s+=P('#4f8a92',rays(cx,cy,100,132,0,360,15,2.6,5))+P('#0f2734',cuts(rect(0,-h,w,h*.9),0,15 if not wide else 28,2.4 if not wide else 3,6,brk=90 if not wide else 170,lo=.25,where=lambda x,y:min(1.2,max(0,(math.hypot(x-cx,y-cy)-90)/90))))
        s+=P('#f7ecc4',ell(cx,cy,46,46))+P('#d9c48e',ell(cx-14,cy-10,8,7)+ell(cx+12,cy+12,11,9)+ell(cx+14,cy-18,5,5)+ell(cx-8,cy+20,5,4))+P('#d9c48e',cuts(poly(ell(cx,cy,46)).difference(poly(ell(cx+14,cy-10,44))),60,5,1.4,3,inset=.5))
        for x,y,q in((() if not wide else ((700,-h+90,3),(560,-h+190,2.2),(930,-h+60,2.4),(1040,-h+210,2),(1700,-h+110,3),(1830,-h+60,2),(1760,-h+230,2.2),(330,-h+110,2.6)))+((60,-h+60,3),(110,-h+150,2.2),(40,-h+230,2),(150,-h+40,2),(w-40,-h+230,2.4),(200,-h+190,1.8))): s+=P('#f7ecc4',f'M{x} {n(y-q*3)}L{x+q*.6} {n(y-q*.6)} {n(x+q*3)} {n(y)} {x+q*.6} {n(y+q*.6)} {x} {n(y+q*3)} {n(x-q*.6)} {n(y+q*.6)} {n(x-q*3)} {n(y)} {n(x-q*.6)} {n(y-q*.6)}Z')
        hill,hc,tree,ed='#10303c','#1d4a57','#0a1a22','#3f7a84'
    else:
        s=P('#bfdcdc',rect(0,-h,w,h))+P('#d7eae3',ell(w*.62,-h*.6,190 if not wide else 620,150 if not wide else 300))
        s+=P('#eef6ec',cuts(rect(0,-h,w,h*.8),0,17,3.2,6,brk=110,lo=.4))
        for x,y,k in(((90,-h+110,1),(w-90,-h+170,.8)) if not wide else ((560,-h+150,1.5),(1300,-h+110,1.7),(1760,-h+220,1.2))): s+=P('#fffdf2',G('',0,0)+f'M{n(x-60*k)} {y}C{n(x-64*k)} {n(y-24*k)} {n(x-30*k)} {n(y-34*k)} {n(x-20*k)} {n(y-24*k)} {n(x-6*k)} {n(y-48*k)} {n(x+34*k)} {n(y-38*k)} {n(x+30*k)} {n(y-16*k)} {n(x+60*k)} {n(y-20*k)} {n(x+66*k)} {y} {n(x+50*k)} {y}Z')
        hill,hc,tree,ed='#8fb07a','#6d9560','#5a4028','#b9cf96'
    # far hills, a garden wall and two cypresses
    if wide: # the same hills and trees, further along
        s+=P(hill,f'M0-190C200-300 420-240 640-210 900-180 1100-330 1400-300 1700-270 1900-210 {w}-250V0H0Z')+P(hc,cuts(f'M0-180C200-290 420-230 640-200 900-170 1100-320 1400-290 1700-260 1900-200 {w}-240V-60H0Z',62,15,3,2,t=(0,.5)))
    else: s+=P(hill,f'M0-150C60-190 120-176 170-150 230-120 300-190 {w}-176V0H0Z')+P(hc,cuts(f'M0-140C60-180 120-166 170-140 230-110 300-180 {w}-166V-60H0Z',62,13,2.6,2,t=(0,.5)))
    g1,g2,g3=('#0c232c','#17414c','#2f6b72') if L else ('#4f7a48','#6f9a57','#a9c67a')
    for x,q in(((66,1),(118,.8)) if not wide else ((520,1.5),(600,1.2),(1010,1.35),(1930,1.6),(2040,1.25))): s+=P(g1,f'M{x} {n(-60-230*q)}C{x+34*q} {n(-60-150*q)} {n(x+34*q)}-70 {n(x+20*q)}-40H{n(x-20*q)}C{n(x-34*q)}-70 {n(x-30*q)} {n(-60-150*q)} {x} {n(-60-230*q)}Z')+P(g3,loft(f'M{x} {n(-60-215*q)}C{n(x+4)} {n(-60-150*q)} {x+4}-70 {x+4}-44',f'M{x} {n(-60-215*q)}C{n(x+30*q)} {n(-60-150*q)} {n(x+30*q)}-70 {n(x+18*q)}-44',4,2.6,int(x),t=(.12,.9)))
    s+=P(g2,rect(0,-52,w,52))+P(g1,cuts(rect(0,-52,w,52),75,9 if not wide else 15,2.6,4,t=(.1,.8)))+P(g3,''.join(ell(x,-52+r.uniform(-4,4),16,9) for x in range(0,w+20,24)))
    if not L: s+=P('#c8432a',''.join(ell(r.uniform(10,w-10),r.uniform(-46,-8),4.6,4.2) for _ in range(16 if not wide else 60)))+P('#fffdf2',''.join(ell(r.uniform(10,w-10),r.uniform(-46,-8),3.6,3.4) for _ in range(12 if not wide else 50)))
    # a branch from the right with a bird on it
    br=line(f'M{w+10}-{h*0.255:.0f}C{w-60}-{h*0.295:.0f} {w-150}-{h*0.265:.0f} {w-250}-{h*0.345:.0f}',6.5,14,(1.4,0))+line(f'M{w-90}-{h*0.280:.0f}C{w-130}-{h*0.335:.0f} {w-150}-{h*0.395:.0f} {w-190}-{h*0.435:.0f}',3.6)+line(f'M{w-40}-{h*0.270:.0f}C{w-60}-{h*0.225:.0f} {w-100}-{h*0.205:.0f} {w-140}-{h*0.205:.0f}',3.2)+line(f'M{w-170}-{h*0.285:.0f}C{w-190}-{h*0.255:.0f} {w-215}-{h*0.245:.0f} {w-240}-{h*0.255:.0f}',2.4)
    s+=P(tree,br); lv=''; 
    for x,y in((-250,.45),(-226,.442),(-200,.43),(-190,.54),(-172,.52),(-155,.49),(-140,.31),(-112,.312),(-84,.325),(-240,.36),(-216,.352),(-60,.40),(-24,.385)):
        a=r.uniform(-2.4,-.4); X,Y=w+x,-h*(y-.105)
        for q in(-.6,.5): lv+=f'M{n(X)} {n(Y)}Q{n(X+16*math.cos(a+q)-6)} {n(Y+16*math.sin(a+q)-3)} {n(X+30*math.cos(a+q))} {n(Y+30*math.sin(a+q))} {n(X+16*math.cos(a+q)+7)} {n(Y+14*math.sin(a+q)+5)} {n(X)} {n(Y)}'
    s+=P(tree if L else '#6f9a57',lv)
    x,y=w-84,-h*.292
    if L: # an owl
        s+=P('#2a2014',f'M{n(x-20)} {n(y-4)}C{n(x-30)} {n(y-36)} {n(x-26)} {n(y-62)} {n(x-20)} {n(y-76)}L{n(x-8)} {n(y-68)}H{n(x+8)}L{n(x+20)} {n(y-76)}C{n(x+26)} {n(y-62)} {n(x+30)} {n(y-36)} {n(x+20)} {n(y-4)}L{n(x+6)} {n(y+16)}H{n(x-6)}Z')+P('#a77f4c',ell(x-9,y-54,9.5,9.5)+ell(x+9,y-54,9.5,9.5)+''.join(wedge(x+i*7,y-36+abs(i)*2,x+i*6,y-22+abs(i)*2,2.6)+wedge(x+i*7+3,y-20+abs(i)*2,x+i*6+2,y-8,2.4) for i in(-2,-1,0,1,2)))+P('#ffd25e',ell(x-9,y-54,6,6)+ell(x+9,y-54,6,6))+P('#150c08',ell(x-9,y-54,3,3.4)+ell(x+9,y-54,3,3.4)+f'M{n(x-3)} {n(y-50)}h6l-3 9Z')
    else: # a weaver bird
        s+=P('#d9a52a',f'M{n(x-22)} {n(y-14)}C{n(x-20)} {n(y-36)} {n(x-2)} {n(y-44)} {n(x+10)} {n(y-40)}L{n(x+24)} {n(y-34)} {n(x+13)} {n(y-29)}C{n(x+14)} {n(y-14)} {n(x+4)} {n(y-2)} {n(x-10)} {n(y-3)}L{n(x-42)} {n(y+12)}Z')+P('#5a4028',f'M{n(x-20)} {n(y-20)}C{n(x-10)} {n(y-24)} {n(x)} {n(y-22)} {n(x+2)} {n(y-14)}L{n(x-40)} {n(y+10)}Z'+ell(x+8,y-34,2.4,2.4)+f'M{n(x+12)} {n(y-38)}L{n(x+26)} {n(y-34)} {n(x+13)} {n(y-30)}Z')
    return s
def curtain(c,h,side):
    """hanging from rings, held back by a cord"""
    # drawn for the left; h = its length
    k=.46*h; o=f'M-150 {-h}H22C24 {-h+k*.4:.0f} 0 {-h+k*.86:.0f} -88 {-h+k+16:.0f}C-60 {-h+k*1.4:.0f} -46 {-h*.2:.0f} -48-4C-70 4-90-4-106 2-124 6-140-2-152 0C-156 {-h*.4:.0f} -156 {-h*.7:.0f} -150 {-h}Z'
    s=P(c['o2'],o)
    up='M-146 {0}C-150 {1} -148 {2} -140 {3}'.format(-h,-h+k*.4,-h+k*.8,-h+k); ur=f'M20 {-h}C22 {-h+k*.4:.0f} 0 {-h+k*.8:.0f} -92 {-h+k}'
    lo=f'M-140 {-h+k+26:.0f}C-152 {-h*.4:.0f} -152 {-h*.2:.0f} -150-2'; lr=f'M-92 {-h+k+26:.0f}C-64 {-h*.4:.0f} -50 {-h*.2:.0f} -50-6'
    s+=P(c['o1'],loft(up,ur,8,7,3,jit=.12)+loft(lo,lr,6,6,4,jit=.12))+P(c['o3'],loft(up,ur,8,3.4,9,t=(0,.94),ends=(.09,1),jit=.12)+loft(lo,lr,5,3.2,7,t=(.05,1),ends=(.1,1)))
    s+=P(c['o4'],loft(up,ur,5,2,12,t=(.02,.8),ends=(.5,1))+loft(lo,lr,2,2,13,t=(.1,.9),ends=(.6,1)))
    y=-h+k+8; s+=P(c['r2'],f'M-150 {y-10:.0f}C-130 {y+4:.0f} -104 {y+6:.0f} -82 {y-2:.0f}L-84 {y+14:.0f}C-106 {y+22:.0f} -132 {y+20:.0f} -150 {y+8:.0f}Z')+P(c['r4'],line(f'M-148 {y-6:.0f}C-130 {y+8:.0f} -104 {y+10:.0f} -84 {y+2:.0f}',1.8))
    s+=P(c['r2'],line(f'M-146 {y+8:.0f}C-140 {y+30:.0f} -142 {y+40:.0f} -140 {y+52:.0f}',2.4,8,(1,1))+f'M-147 {y+50:.0f}H-133L-129 {y+88:.0f}H-151Z')+P(c['r0'],''.join(wedge(x,y+58,x-1,y+88,1.3) for x in(-146,-141,-136)))
    return G(s,0,0,1,side)
def pot(c):
    """a geranium"""
    r=random.Random(3); s=''; g=''; g2=''
    for x,y,a in((-34,-74,17),(-14,-92,19),(12,-86,18),(34,-70,17),(-26,-58,15),(4,-64,17),(26,-54,14),(-6,-112,14)):
        g+=loop([(x+a*math.cos(t)*(1 if i%2 else .82),y+a*.86*math.sin(t)*(1 if i%2 else .82)) for i,t in enumerate([j*math.pi/6 for j in range(12)])],1)
        g2+=''.join(wedge(x-2,y+4,x+a*.8*math.cos(t),y+a*.7*math.sin(t),1.5) for t in(-2.6,-1.9,-1.2,-.5,.1))
    s+=P(c['g2'],line('M0-40C-4-70-10-90-6-110',2.4)+line('M2-40C14-90 20-110 22-128',2)+line('M-4-40C-20-90-28-110-32-122',2)+line('M6-40C30-70 40-90 46-104',1.8))+P(c['g3'],g)+P(c['g1'],g2)
    for x,y in((22,-134),(-34,-128),(48,-110),(-4,-142)):
        s+=P(c['r2'],''.join(ell(x+dx,y+dy,7,6.4) for dx,dy in((-9,3),(0,-6),(9,2),(1,6))))+P(c['r3'],''.join(ell(x+dx,y+dy,4.4,4) for dx,dy in((-7,0),(2,-7),(8,0))))+P(c['r4'],ell(x+3,y-5,2,1.8))
    s+=P(c['r2'],'M-26-34H26L20 0H-20Z')+P(c['r3'],rect(-30,-46,60,13))+P(c['r4'],line('M6-42H28',2)+line('M17-30L14-4',2.2))+P(c['r1'],cuts('M-26-34H0L-2 0H-20Z',84,6,1.7,2)+rect(-26,-34,52,3.4))
    return s
def books_flat(c,cols,w=92,sd=1):
    """a pile of books lying"""
    r=random.Random(sd); s=''; y=0
    for m,d,l in cols:
        h=r.uniform(15,22); q=w*r.uniform(.84,1.06); x=-q/2+r.uniform(-7,7)
        s+=P(c[m],rect(x,y-h,q,h))+P(c['p2'],rect(x+q-7,y-h+3,7,h-6))+P(c[l],line(f'M{n(x+5)} {n(y-h+2)}H{n(x+q-10)}',1.2)+rect(x+12,y-h+2,2.6,h-4)+rect(x+q-26,y-h+2,2.6,h-4))+P(c[d],rect(x,y-3,q,3))
        y-=h
    return s
def window(c,view=1):
    """a sash window with a deep sill and a seat under it; 110 cm wide, from 84 to 226 cm"""
    W0,H0,Y=440,560,-340
    s=''
    s+=P(c['w1'],rect(-W0/2-44,Y-H0-44,W0+88,H0+60))+P(c['w2'],rect(-W0/2-40,Y-H0-40,W0+80,H0+50))+P(c['w3'],rect(-W0/2-44,Y-H0-58,W0+88,16))+P(c['w4'],rect(-W0/2-50,Y-H0-62,W0+100,5))
    s+=P(c['w1'],rect(-W0/2-30,Y-H0-40,4,H0+40)+rect(W0/2+26,Y-H0-40,4,H0+40))+P(c['w3'],cuts(rect(-W0/2-40,Y-H0-40,9,H0),90,5,1.4,2,brk=80,inset=0)+cuts(rect(W0/2+31,Y-H0-40,9,H0),90,5,1.4,2,brk=80,inset=0))
    if view: s+=f'<clipPath id="v"><path d="{rect(0,-H0,W0,H0)}"/></clipPath><g transform="translate({-W0//2} {Y})" clip-path="url(#v)">'+outside(c,W0,H0)+'</g>'
    # deep reveal, bars; the upper sash before the lower
    fr,hi=(c['w2'],c['w4']) if c['lit'] else (c['p4'],'#ffffff')
    sh=c['w0'] if c['lit'] else c['p2']
    b=''.join(rect(x,Y-H0,w,H0) for x,w in((-W0/2,16),(W0/2-16,16)))+rect(-W0/2,Y-H0,W0,16)+rect(-W0/2,Y-20,W0,20)+rect(-W0/2,Y-H0/2-11,W0,22)+rect(-W0/6-5,Y-H0,10,H0)+rect(W0/6-5,Y-H0,10,H0)+rect(-W0/2,Y-H0*.75-5,W0,10)+rect(-W0/2,Y-H0*.25-5,W0,10)
    s+=P(fr,b)+P(sh,rect(-W0/2+16,Y-H0/2+8,W0-32,5)+''.join(rect(x,Y-H0+16,2.6,H0-36) for x in(-W0/2+13.4,-W0/6+3,W0/6+3)))+P(hi,rect(-W0/2+16,Y-H0/2-11,W0-32,2.6)+rect(-W0/2+16,Y-20,W0-32,2.4))
    # sill
    s+=P(c['w3'],rect(-W0/2-60,Y-2,W0+120,14))+P(c['w4'],rect(-W0/2-60,Y-4,W0+120,5))+P(c['w1'],rect(-W0/2-52,Y+12,W0+104,12))
    s+=G(pot(c),-140,Y-2,1.1)+G(books_flat(c,[('g2','g1','y3'),('r2','r0','y3'),('b2','b1','p3')],100,3),120,Y-2)
    # curtains and pole
    s+=P(c['y1'],rect(-430,-986,860,13))+P(c['y3'],rect(-430,-986,860,4))+P(c['y2'],ell(-440,-980,17,17)+ell(440,-980,17,17))+P(c['y4'],ell(-436,-985,6,5)+ell(444,-985,6,5))
    s+=G(curtain(c,950,1),-240,-14)+G(curtain(c,950,-1),240,-14)
    s+=P(c['y2'],''.join(ell(q*(240+x),-972,8,10) for q in(-1,1) for x in(-16,16,48,80,112,142)))
    return s
def seat(c):
    """a chest to sit on under the window"""
    s=P(c['w1'],rect(-180,-150,360,150))+P(c['w2'],rect(-180,-150,360,12)+rect(-180,-14,360,14)+rect(-180,-150,16,150)+rect(164,-150,16,150)+rect(-8,-150,16,150))+P(c['w3'],rect(-180,-14,360,3)+rect(-164,-138,3,124)+rect(8,-138,3,124))
    s+=P(c['w2'],cuts(rect(-158,-132,146,112),0,11,2,3,brk=80)+cuts(rect(14,-132,146,112),0,11,2,4,brk=80))
    s+=P(c['g2'],'M-184-152C-188-178-180-186-168-188-60-194 60-194 168-188 180-186 188-178 184-152Z')+P(c['g3'],line('M-170-186C-60-192 60-192 172-184',2.6)+cuts('M0-186C60-190 120-190 168-186L180-160H60Z',10,7,1.5,4,brk=30))+P(c['g1'],cuts('M-184-152C-188-178-180-186-168-188H-20L0-152Z',86,9,2,3,t=(.3,1)))
    q='M-60-60C-20-68 20-68 60-60 66-20 66 20 60 60 20 66-20 66-60 60-66 20-66-20-60-60Z'
    s+=f'<g transform="translate(118 -238) rotate(16) scale(.86)">'+P(c['r2'],q)+P(c['r1'],cuts('M-60-60C-40-64-20-66 0-66L-20 64C-40 64-50 62-60 60-66 20-66-20-60-60Z',70,10,2.6,3))+P(c['p2'],''.join(ell(x,y,5,5)+''.join(wedge(x,y,x+13*math.cos(a),y+13*math.sin(a),2.6,a=.6) for a in [i*math.pi/3 for i in range(6)]) for x,y in((-30,-28),(30,-30),(0,2),(-30,32),(30,30))))+P(c['r4'],line('M20-63C40-63 52-61 59-58 65-20 65 20 60 54',2.4))+'</g>'
    return s
if __name__=='__main__':
    preview(lambda c:window(c),'f4',520,700,.5,1.33,1.5)
    preview(lambda c:G(cat(c),-10,-20,1.6),'f3b',420,240,.5,.86,1.9)
