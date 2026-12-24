from kit import *
def ship():
    F=Fig()
    # flags first, then masts, sails from behind to the front, hull last
    F.l('wood2',3,'M-44-30V-122M-2-30V-168M40-30V-146')
    F.l('wood2',2.4,'M66-34 112-56')
    for x,y,s in ((-44,-121,.8),(-2,-167,1.1),(40,-145,.95)):
        F.f('red',P([(x,y,'c'),(x+10*s,y-3*s),(x+20*s,y+1*s),(x+31*s,y-1*s,'c'),(x+20*s,y+6*s),(x+10*s,y+4*s),(x,y+7*s,'c')]))
    # jibs
    F.f('sail',P([(42,-134,'c'),(76,-88),(104,-55,'c'),(82,-52),(66,-54,'c'),(58,-90)]))
    F.f('sail2',P([(42,-108,'c'),(62,-74),(84,-43,'c'),(66,-42),(54,-44,'c'),(50,-76)]))
    def sail(x,y0,y1,w0,w1,b):
        m=(y0+y1)/2; q=lambda a,b_: (a+b_)/2
        F.f('sail',f'M{n(x-w0)} {n(y0)}Q{n(q(x-w0,x-w1)+b*.75)} {n(m)} {n(x-w1)} {n(y1)}Q{n(x+b*.3)} {n(y1-8)} {n(x+w1)} {n(y1)}Q{n(q(x+w0,x+w1)+b)} {n(m)} {n(x+w0)} {n(y0)}Z')
        F.f('sail2',f'M{n(x-w0)} {n(y0)}Q{n(q(x-w0,x-w1)+b*.75)} {n(m)} {n(x-w1)} {n(y1)}Q{n(x-w1*.75)} {n(y1-2.6)} {n(x-w1*.5)} {n(y1-4.2)}Q{n(x-w1*.62+b*.8)} {n(m)} {n(x-w0*.55)} {n(y0)}Z',sil=False)
        F.l('cut',1,f'M{n(x+w0*.08)} {n(y0+3)}Q{n(x+b*.78)} {n(m)} {n(x+w1*.06)} {n(y1-7)}M{n(x+w0*.55)} {n(y0+3)}Q{n(x+w0*.55+b*.92)} {n(m)} {n(x+w1*.55)} {n(y1-5.5)}',o=.55)
        F.l('wood2',2.6,f'M{n(x-w0-3)} {n(y0)}H{n(x+w0+3)}')
    sail(-44,-112,-88,9,12,7); sail(-44,-85,-56,13,16,9)
    sail(40,-136,-113,10,14,8); sail(40,-110,-80,15,19,11); sail(40,-77,-45,20,22,12)
    sail(-2,-158,-132,12,16,9); sail(-2,-129,-94,18,23,13); sail(-2,-91,-47,24,27,15)
    # spanker
    F.f('sail',P([(-47,-72,'c'),(-66,-80),(-80,-80,'c'),(-84,-58),(-82,-40,'c'),(-64,-40),(-47,-42,'c')]))
    F.l('wood2',2.2,'M-46-71-82-81M-46-41-85-39')
    # rigging
    F.l('wood2',.9,'M-2-166 40-112M40-144 106-54M-44-120-2-96M40-138 70-36M-2-160-32-30M-2-160 22-26M-44-116-64-36M-44-116-30-30',o=.7)
    hull=P([(-82,-44,'c'),(-56,-40,'c'),(-54,-29,'c'),(-28,-24),(4,-22),(36,-26,'c'),(38,-34,'c'),(56,-35),(76,-40,'c'),(70,-22),(62,-4),(52,12,'c'),(-58,12,'c'),(-70,-2),(-78,-22)])
    F.f('wood',hull)
    F.f('wood2',P([(-73,-8,'c'),(-40,-3),(0,-1),(36,-3),(65,-10,'c'),(60,2),(52,12,'c'),(-58,12,'c'),(-67,2)]),sil=False)
    F.f('gold',P([(-79,-26,'c'),(-40,-16),(0,-14),(38,-17),(71,-26,'c'),(69,-19,'c'),(38,-10),(0,-7),(-40,-9),(-77,-18,'c')]),sil=False)
    g=''
    for i in range(9):
        x=-62+i*14.2; y=-20+((x)/75)**2*-7+5.3; g+=rect(x-2.6,y,5.2,4.6)
    F.f('wood3',g,sil=False)
    F.f('win',rect(-74,-36,4.6,5.4)+rect(-66.5,-35,4.6,5.4),sil=False)
    F.f('gold',P([(76,-40,'c'),(83,-41),(86,-36),(80,-31),(73,-30,'c')]))
    F.l('gold2',1.6,'M-82-44-56-40M38-34Q58-35 76-40')
    # lantern at the stern
    F.l('wood3',1.4,'M-81-44V-52'); F.f('lamp',circ(-81,-54.5,3.4))
    return F
def whale():
    F=Fig()
    # one piece from the head to the tail: the back goes down to the water and comes up again
    F.f('whale',P([(-96,26,'c'),(-101,4),(-101,-18),(-94,-36),(-78,-45),(-54,-47),(-26,-44),(2,-37),(20,-31),(30,-34),(38,-26),(54,-14),(70,-10),(83,-16),(90,-30),(93,-48,'c'),(101,-48,'c'),(103,-26),(98,2),(86,26,'c')]))
    F.f('whale2',P([(-99,8,'c'),(-80,14),(-56,12),(-40,4),(-28,8),(-6,6),(24,2),(50,6),(74,4),(90,-12),(97,-34),(99,-48,'c'),(101,-48,'c'),(103,-26),(98,2),(86,26,'c'),(-96,26,'c')]),sil=False)
    F.f('whale2',P([(97,-38,'c'),(82,-40),(64,-46),(50,-60,'c'),(72,-62),(88,-57),(97,-47,'c'),(106,-59),(122,-64),(144,-61,'c'),(132,-48),(115,-41)]))
    F.f('whale',P([(97,-42,'c'),(80,-46),(62,-53),(50,-60,'c'),(72,-62),(88,-57),(97,-47,'c'),(106,-59),(122,-64),(144,-61,'c'),(126,-54),(110,-46)]),sil=False)
    # the narrow jaw
    F.l('whale3',2.2,'M-99 6Q-78 15-56 11Q-46 9-40 2')
    F.f('ink',circ(-37,-8,2.7),sil=False); F.l('whale3',1.6,'M-44-13Q-36-18-29-11')
    F.f('whale3',P([(-22,8,'c'),(-10,4),(4,8),(16,20),(12,26,'c'),(-6,22)]),sil=False)
    F.l('whale3',1.7,'M-92-24Q-84-32-72-35M-88-14Q-82-20-74-22M8-26Q22-20 32-12M-4-20Q10-16 20-8M42-8 52 2',o=.9)
    # breath, forward and to the left as with a sperm whale
    F.l('whale',4,'M-92-44Q-98-62-112-68M-90-45Q-92-68-104-82M-86-46Q-84-68-90-86')
    F.f('whale',circ(-116,-69,3.4)+circ(-108,-86,3.8)+circ(-92,-91,3.2)+circ(-122,-60,2.3)+circ(-99,-94,2))
    return F
def lighthouse():
    F=Fig()
    # keeper's house beside it
    F.f('cream',poly((18,2),(18,-24),(66,-24),(66,2))); F.f('cream2',poly((50,2),(50,-24),(66,-24),(66,2)),sil=False)
    F.f('red',poly((13,-23),(22,-44),(60,-44),(71,-23))); F.f('red2',poly((50,-23),(46,-44),(60,-44),(71,-23)),sil=False)
    F.f('red3',rect(52,-54,7,13)); F.l('cut',1.1,'M18-37H64M15.5-30H67.5',o=.5)
    F.f('win',arch(27,-7,7,10)+arch(58,-7,7,10),sil=False); F.f('blue2',arch(41,2,9,17),sil=False)
    # tower: tapers, bands are curved because it is round
    w=lambda y: 13.5+ (y+118)*.085   # half width
    L=lambda a,b,l=-1,r=1: f'M{n(l*w(a))} {n(a)}Q0 {n(a+5)} {n(r*w(a))} {n(a)}L{n(r*w(b))} {n(b)}Q0 {n(b+5)} {n(l*w(b))} {n(b)}Z'
    F.f('cream',L(-118,4))
    for a in (-100,-60,-20): F.f('red',L(a,a+20),sil=False)
    # its dark side
    F.f('shade',f'M{n(w(-118)*.3)}-114Q{n(w(-118)*.7)}-115 {n(w(-118))}-118L{n(w(4))} 4Q{n(w(4)*.6)} 8 {n(w(4)*.3)} 8.5Z',o=.2,sil=False)
    F.f('win',arch(-3,-82,6,10)+arch(-3,-42,6,10),sil=False); F.f('blue2',arch(-2,6,11,19),sil=False)
    # gallery, lamp room, dome
    F.f('ink',P([(-19,-119,'c'),(0,-115),(19,-119,'c'),(16,-112,'c'),(0,-108),(-16,-112,'c')]))
    F.f('lamp',rect(-9,-141,18,22)); F.l('ink',1.5,'M-9-141V-119M-3-141V-118M3-141V-118M9-141V-119M-9-130H9')
    F.l('ink',1.3,'M-19-119V-128M-12.6-117.6V-127M12.6-117.6V-127M19-119V-128M-19-128Q0-123.5 19-128')
    F.f('red',P([(-13,-140,'c'),(-10,-150),(0,-156),(10,-150),(13,-140,'c'),(0,-137.5)])); F.f('red2',P([(4,-138,'c'),(6,-148),(2,-155.5,'c'),(10,-150),(13,-140,'c')]),sil=False)
    F.l('ink',1.8,'M0-156V-164'); F.f('gold',circ(0,-166,2.6))
    return F
def palm(F,x,y,h,lean,s=1,k=0):
    """a trunk that bends, with rings, and seven leaves that hang"""
    tx,ty=x+lean,y-h; mx=x+lean*.25
    F.f('wood',f'M{n(x-5*s)} {n(y)}Q{n(mx-3*s)} {n(y-h*.55)} {n(tx-2.2*s)} {n(ty)}L{n(tx+2.2*s)} {n(ty)}Q{n(mx+5*s)} {n(y-h*.5)} {n(x+5*s)} {n(y)}Z')
    q=''
    for i in range(1,8):
        t=i/8; bx=(1-t)**2*x+2*t*(1-t)*(mx+1*s)+t*t*tx; by=(1-t)**2*y+2*t*(1-t)*(y-h*.53)+t*t*ty; w=(5-2.6*t)*s
        q+=f'M{n(bx-w)} {n(by+1)}q{n(w)} {n(2.4*s)} {n(2*w)} 0'
    F.l('wood2',1.2,q)
    def leaf(a,l,droop,role,role2):
        ex,ey=tx+math.cos(a)*l,ty+math.sin(a)*l+droop; cx,cy=tx+math.cos(a)*l*.55,ty+math.sin(a)*l*.75-l*.2
        dx,dy=ex-tx,ey-ty; m=math.hypot(dx,dy); nx,ny=-dy/m,dx/m; w=l*.2
        if ny<0: nx,ny=-nx,-ny
        F.f(role,f'M{n(tx)} {n(ty)}Q{n(cx)} {n(cy)} {n(ex)} {n(ey)}Q{n(cx+nx*w*2)} {n(cy+ny*w*2)} {n(tx)} {n(ty)}Z')
        # the lower half is cut into fingers: thin slits
        c=''
        for j in range(1,6):
            t=.18+j*.13; bx=(1-t)**2*tx+2*t*(1-t)*cx+t*t*ex; by=(1-t)**2*ty+2*t*(1-t)*cy+t*t*ey; ln=w*1.5*math.sin(math.pi*min(1,t*1.05))*.62
            c+=f'M{n(bx+nx*1.5)} {n(by+ny*1.5)}l{n(nx*ln+dx/m*ln*.5)} {n(ny*ln+dy/m*ln*.5)}'
        F.l(role2,1.3,c)
    l=34*s
    for a,ln,dr,r,r2 in ((-2.9,1.08,10,'green2','green3'),(-.25,1.05,10,'green2','green3'),(-1.9,.8,2,'green2','green3'),(-1.15,.86,3,'green2','green3'),(-2.45,1.05,7,'green','green3'),(-.7,1.06,8,'green','green3'),(2.6,.72,8,'green','green3'),(.45,.74,9,'green','green3')):
        leaf(a+k,l*ln,dr*s,r,r2)
    F.f('wood2',circ(tx-4*s,ty+3*s,3.1*s)+circ(tx+4.4*s,ty+4*s,3.1*s)+circ(tx+.6*s,ty+7.5*s,3.1*s)+circ(tx,ty+2*s,3*s))
def island():
    F=Fig()
    F.f('sand',P([(-92,16,'c'),(-74,4),(-46,-8),(-14,-15),(16,-14),(48,-5),(76,6),(94,16,'c')]))
    F.f('sand2',P([(-92,16,'c'),(-50,9),(-10,5),(30,9),(60,6),(76,6),(94,16,'c')]),sil=False)
    palm(F,-32,-8,84,-20,1.05); palm(F,-20,-10,58,22,.86,.1)
    F.f('sand',P([(-60,4,'c'),(-46,-6),(-30,-10),(-10,-9),(4,-4,'c'),(-20,0)]),sil=False)
    # chest
    F.f('wood',rect(16,-24,30,16)); F.f('wood2',rect(16,-24,30,5),sil=False)
    F.f('wood',P([(15,-24,'c'),(13,-36),(24,-43),(42,-41),(46,-32),(46,-24,'c')])); F.f('wood3',P([(18,-24,'c'),(17,-33),(26,-39),(40,-37),(43,-30),(43,-24,'c')]),sil=False)
    F.f('lamp',circ(24,-26,3.4)+circ(30,-28,3.6)+circ(36,-26.5,3.6)+circ(27,-30,2.8)+circ(34,-31,2.6),sil=False)
    F.f('gold',rect(28,-24,6,8)+rect(16,-15,30,2.4),sil=False)
    # the cross, cut out of red paper
    F.f('red',P([(58,-6,'c'),(63,-7,'c'),(67,-3.4,'c'),(71,-7,'c'),(76,-6,'c'),(70.5,-1,'c'),(77,4,'c'),(72,5,'c'),(67,1.4,'c'),(62,5,'c'),(57,4,'c'),(63.5,-1,'c')]))
    return F
def balloon():
    F=Fig()
    R=46; top=-150; 
    # an envelope of eight strips: strips are lens shapes round the middle
    def edge(k): # k from -1 to 1: x at the widest
        return f'C{n(R*1.12*k)} {top} {n(R*1.3*k)} -78 {n(9*k)} -48', f'C{n(R*1.3*k)} -78 {n(R*1.12*k)} {top} 0 {top}'
    ks=[-1,-.72,-.34,.06,.46,.8,1]; cols=['red2','gold','red','cream','red','gold2','red2']
    cols=['red','cream','gold','red','cream2','gold2']
    a,b=edge(1)
    F.f('red',f'M0 {top}{edge(-1)[0]}Q0 -44 9 -48{edge(1)[1]}Z')
    for i in range(6):
        F.f(cols[i],f'M0 {top}{edge(ks[i])[0]}Q{n(4.5*(ks[i]+ks[i+1]))} -45 {n(9*ks[i+1])} -48{edge(ks[i+1])[1]}Z',sil=False)
    F.f('shade',f'M0 {top}{edge(.46)[0]}L9 -48{edge(1)[1]}Z',o=.16,sil=False)
    # a garland round its middle
    y=-104; g='';
    xs=[-43.5,-26,-9,9,26,43.5]
    for i in range(5): g+=f'M{n(xs[i])} {n(y+abs(xs[i])*-.06)}Q{n((xs[i]+xs[i+1])/2)} {n(y+15)} {n(xs[i+1])} {n(y+abs(xs[i+1])*-.06)}Z'
    F.f('blue2',g,sil=False); F.f('gold',''.join(circ(x,y+1-abs(x)*.05,2) for x in xs[1:-1]),sil=False)
    F.l('wood2',1.3,'M-9-48-10-24M9-48 10-24M-3-46-4-24M3-46 4-24')
    F.f('lamp',P([(-3.5,-40),(0,-49),(3.5,-40),(0,-36)]),sil=False)
    F.f('wood',P([(-12,-25,'c'),(12,-25,'c'),(9.5,-7,'c'),(0,-5),(-9.5,-7,'c')])); F.f('wood2',rect(-13,-27,26,4.4)); F.l('wood2',1,'M-11-18H11M-10.4-12H10.4M-5-22-4-7M5-22 4-7')
    # someone with a hat and a spyglass
    F.f('ink',P([(-7,-27,'c'),(-7,-34),(-3,-36),(1,-33),(1,-27,'c')])); F.f('skin',circ(-2.6,-38,3)); F.f('ink',rect(-6.4,-42,8,1.6)+rect(-5,-46.5,5,5)); F.l('gold',1.8,'M1-37.5 9-39.5')
    F.f('red2',P([(9.5,-14,'c'),(14,-15),(14,-7),(10,-6)])); 
    return F
def train():
    """an old engine with a tender and three coaches, going to the right; the rails are at y=0"""
    F=Fig()
    def wheel(x,r,sp=0): 
        F.f('ink',circ(x,-r,r)); F.f('red',circ(x,-r,r*.72),sil=False)
        if sp: F.l('ink',1.3,''.join(f'M{n(x+math.cos(a)*r*.75)} {n(-r+math.sin(a)*r*.75)}L{n(x-math.cos(a)*r*.75)} {n(-r-math.sin(a)*r*.75)}' for a in (0,.785,1.57,2.356)))
        F.f('gold',circ(x,-r,r*.24),sil=False)
    # coaches
    for i,(x,c,c2) in enumerate(((-250,'teal','teal2'),(-178,'gold','gold2'),(-106,'teal','teal2'))):
        F.f('ink',rect(x-4,-13,72,4))
        for w in (x+10,x+52): wheel(w,6.5)
        F.f(c,rect(x,-42,64,31)); F.f(c2,rect(x,-19,64,8),sil=False)
        F.f('cream',P([(x-4,-41,'c'),(x+2,-47),(x+32,-49),(x+62,-47),(x+68,-41,'c')])); F.f('win',''.join(f'M{n(x+5+j*14.2)}-36h10v12h-10Z' for j in range(4)),sil=False)
        F.l('cream',1.3,f'M{x+1}-21.5H{x+63}',o=.8)
    # somebody looks out
    F.f('ink',circ(-163,-29,3)+P([(-168,-24,'c'),(-163,-27),(-158,-24,'c')]),sil=False)
    # tender
    F.f('ink',rect(-42,-13,34,4)); wheel(-32,6.5); wheel(-16,6.5)
    F.f('red',poly((-40,-11),(-42,-32),(-9,-32),(-9,-11))); F.f('ink',P([(-41,-32,'c'),(-34,-39),(-25,-37),(-16,-40),(-9,-32,'c')])); F.f('red2',rect(-40,-19,31,8),sil=False)
    # engine
    F.f('ink',rect(-8,-14,78,5))
    F.f('red',poly((-6,-13),(-6,-50),(16,-50),(16,-13))); F.f('win',rect(-1,-44,12,14),sil=False); F.f('ink',P([(-11,-50,'c'),(-6,-55),(6,-57),(16,-55),(21,-50,'c')]))
    F.f('ink',P([(3,-30,'c'),(3,-37),(6,-39),(9,-36),(9,-30,'c')])+circ(6,-40.5,2.6),sil=False) # the driver
    F.f('red',rect(16,-40,44,24)); F.f('red2',rect(16,-24,44,8),sil=False); F.l('gold',2,'M27-40V-16M44-40V-16')
    F.f('ink',P([(60,-42,'c'),(66,-41),(68,-28),(66,-15),(60,-14,'c')]))
    F.f('gold',P([(29,-40,'c'),(29,-46),(34,-50),(39,-46),(39,-40,'c')])+P([(20,-40,'c'),(20,-43),(23,-45),(26,-43),(26,-40,'c')])) 
    F.f('ink',poly((50,-40),(51,-54),(46,-63),(64,-63),(59,-54),(60,-40))); F.f('gold',rect(45,-65,20,3.2))
    F.f('lamp',circ(68,-37,4.4)); 
    wheel(2,11,1); wheel(27,11,1); wheel(47,6.5); wheel(61,6.5)
    F.l('gold2',2.6,'M2-7 27-7 44-8')
    F.f('ink',poly((66,-13),(82,-1),(82,1),(66,1))); F.l('red',1.4,'M69-9V0M74-5V0')
    return F
def castle():
    A,B,C=Fig(),Fig(),Fig()
    def tower(F,x,w,y0,y1,rh,c='stone',win=(),fl=0,batt=0,r='red',ov=5):
        h=w/2
        if fl: F.l('ink',1.6,f'M{x} {y1-rh}V{y1-rh-16}'); F.f('gold',P([(x,y1-rh-16,'c'),(x+9*fl,y1-rh-17),(x+18*fl,y1-rh-13,'c'),(x+9*fl,y1-rh-9),(x,y1-rh-7,'c')]))
        F.f(c,poly((x-h,y0),(x-h,y1),(x+h,y1),(x+h,y0))); F.f(c+'2',poly((x+h*.35,y0),(x+h*.35,y1),(x+h,y1),(x+h,y0)),sil=False)
        if batt:
            k=3; bw=(w+6)/5; F.f(c,''.join(rect(x-h-3+i*bw,y1-13,bw,8) for i in range(0,5,2))+rect(x-h-3,y1-6,w+6,8)); F.f(c+'2',rect(x+h*.35,y1-6,h*.65+3,8),sil=False)
        if rh:
            F.f(r,P([(x-h-ov,y1+2,'c'),(x-h*.45,y1-rh*.45),(x,y1-rh,'c'),(x+h*.45,y1-rh*.45),(x+h+ov,y1+2,'c'),(x,y1+5)]))
            F.f(r+'2',P([(x+h*.2,y1+4,'c'),(x+h*.12,y1-rh*.5),(x,y1-rh,'c'),(x+h*.45,y1-rh*.45),(x+h+ov,y1+2,'c')]),sil=False)
            F.l(r+'3',1.1,f'M{n(x-h*.72)} {n(y1-rh*.22)}l{n(h*.4)} 1.6M{n(x-h*.36)} {n(y1-rh*.42)}l{n(h*.3)} 1.4M{n(x-h*.2)} {n(y1-rh*.12)}l{n(h*.36)} .6M{n(x-h*.18)} {n(y1-rh*.66)}l{n(h*.16)} 1',o=.55)
        F.f('win',''.join(arch(x-h*.25+dx,yy,5.4,10) for dx,yy in win),sil=False)
    tower(A,-40,17,0,-94,38,win=((1,-74),),fl=1); tower(A,34,20,0,-112,42,win=((1,-92),(1,-74)),fl=1)
    tower(A,-6,34,0,-110,50,win=((-2,-88),(7,-88)),fl=1)
    A.l('stone3',1.1,'M-18-82h5M-20-76h6M26-104h5M-46-86h4',o=.8)
    B.f('stone',poly((-50,0),(-50,-50),(54,-50),(54,0))); B.f('red',poly((-55,-48),(-44,-72),(46,-72),(59,-48))); B.f('red2',poly((20,-48),(16,-72),(46,-72),(59,-48)),sil=False)
    B.l('red3',1.1,'M-51-56H55M-48-64H50',o=.6)
    B.f('win',''.join(arch(x,-34,5,10) for x in (-42,-31,-3,9,37,47)),sil=False)
    B.l('stone3',1.1,'M-26-42h6M-14-34h6M20-40h6',o=.8)
    tower(B,68,23,0,-60,36,win=((1,-40),),fl=1); tower(B,-66,25,0,-54,40,win=((1,-34),),fl=1)
    # the wall with the gate in front
    k=[-88+i*13 for i in range(14)]
    wall='M-88 6V-27'+''.join(f'h7.4v7h5.6v-7' for i in range(13))+'h7.4V6Z'
    C.f('stone',wall); C.f('stone2',poly((-88,6),(-88,-2),(88,-2),(88,6)),sil=False)
    tower(C,-14,17,6,-34,0,batt=1,win=((1.5,-16),)); tower(C,22,17,6,-34,0,batt=1,win=((1.5,-16),))
    C.f('stone',rect(-8,-28,25,34)); C.f('stone3',arch(4.4,6,21,29),sil=False); C.f('lamp',arch(4.4,6,16,24),sil=False); C.l('wood3',1.4,'M0-14V6M4.4-17V6M8.8-14V6M-3-9H12M-3-2H12')
    C.l('stone3',1.1,'M-78-12h7M-58-9h7M-42-13h7M-68-6h7M44-12h7M58-7h7M74-12h7',o=.8)
    return Stack(A,B,C)
def dragon():
    A,H,B=Fig(),Fig(),Fig()
    # wings, behind the hill
    for dx,dy,k,r in ((14,6,.92,'green3'),(0,0,1,'green2')):
        q=lambda x,y,*c:(44+dx+x*k,-52+dy+y*k,*c)
        A.f(r,P([q(0,0,'c'),q(4,-40),q(22,-84),q(40,-104,'c'),q(58,-84),q(92,-66,'c'),q(74,-58),q(72,-40,'c'),q(56,-42),q(48,-20,'c'),q(36,-26),q(24,6,'c')]))
        A.l('green',2.4,'M'+'M'.join(f'{n(q(40,-104)[0])} {n(q(40,-104)[1])}Q{n(q(a,b)[0])} {n(q(a,b)[1])} {n(q(c,d)[0])} {n(q(c,d)[1])}' for a,b,c,d in ((56,-78,70,-42),(44,-66,47,-22),(18,-60,4,-2))))
    # the hill
    hill=P([(-118,24,'c'),(-92,2),(-64,-36),(-40,-72),(-6,-92),(28,-74),(54,-38),(86,0),(116,24,'c')])
    H.f('hill',hill); H.f('hill2',P([(20,-79,'c'),(40,-58),(54,-38),(86,0),(116,24,'c'),(40,24,'c'),(46,-8),(30,-44)]),sil=False)
    H.l('hill3',1.5,'M-30-60l-7 11M-14-72l-6 10M-60-14l-7 11M-20-18l-6 10M10-6l-4 10M66-10l7 10M50-30l7 10M36-56l6 9M-84 8l-6 8M80 4l7 9',o=.8)
    H.f('hill3',P([(-12,20,'c'),(-14,4),(-2,-6),(12,2),(12,20,'c')]),sil=False)
    # three times round: tail, body, neck
    def coil(pts,w,r0,r1,B=B):
        w0=w; cap=lambda q: math.sqrt(max(0,1-(1-min(1,q))**2))
        w=lambda t: w0(t)*(cap(t/r0) if r0 else 1)*(cap((1-t)/r1) if r1 else 1)
        sp=spline(pts,3.5); g=''
        for x,y,dx,dy,t in sp[4:-3:5]:
            h=w(t); nx,ny=dy,-dx
            if h>3: g+=f'M{n(x+nx*(h-1)-dx*h*.42)} {n(y+ny*(h-1)-dy*h*.42)}L{n(x+nx*(h+h*.62)-dx*h*.25)} {n(y+ny*(h+h*.62)-dy*h*.25)}L{n(x+nx*(h-1)+dx*h*.42)} {n(y+ny*(h-1)+dy*h*.42)}Z'
        B.f('red',g); B.f('green',band(sp,w)); B.f('gold',band(sp,w,.35,1),sil=False)
        B.l('gold2',1.2,''.join(f'M{n(x-dy*w(t)*.38)} {n(y+dx*w(t)*.38)}L{n(x-dy*w(t)*.96)} {n(y+dx*w(t)*.96)}' for x,y,dx,dy,t in sp[4:-3:3]))
        sc=''
        for i,(x,y,dx,dy,t) in enumerate(sp[5:-4:4]):
            h=w(t); 
            for o in ((-.6,) if i%2 else (-.12,)):
                cx,cy=x-dy*h*o,y+dx*h*o; r=h*.22; sc+=f'M{n(cx+dy*r-dx*r)} {n(cy-dx*r-dy*r)}Q{n(cx+dx*r*1.2)} {n(cy+dy*r*1.2)} {n(cx-dy*r-dx*r)} {n(cy+dx*r-dy*r)}'
        B.l('green3',1.3,sc,o=.75)
    coil([(-74,16),(-40,15),(0,12),(44,4),(74,-12)],lambda t:1.5+8.5*t,0,.07)
    B.f('red',P([(-72,16,'c'),(-82,6,'c'),(-98,17,'c'),(-82,26,'c')]))
    coil([(-79,-16),(-46,-12),(-10,-16),(24,-30),(51,-50)],lambda t:12.5-1.5*abs(t-.5),.09,.09)
    coil([(-30,-46),(-58,-66),(-64,-92),(-44,-110),(-25,-122),(-18,-138)],lambda t:10-3.4*t,0,0,A)
    # a claw that holds on
    B.f('green2',P([(-14,-14,'c'),(-20,0),(-14,8),(-20,14,'c'),(-13,13),(-10,17,'c'),(-6,12),(0,14,'c'),(-3,6),(2,-4),(4,-16,'c')]))
    # head, to the right
    A.f('red',P([(-26,-146,'c'),(-40,-150),(-50,-160,'c'),(-36,-160),(-22,-154,'c')])+P([(-20,-150,'c'),(-30,-162),(-34,-176,'c'),(-20,-168),(-12,-156,'c')]))
    A.f('green',P([(-28,-134,'c'),(-29,-148),(-18,-157),(-4,-157),(6,-150),(20,-147),(32,-147),(38,-141),(35,-134,'c'),(20,-133),(8,-130),(2,-122),(-10,-120),(-22,-124)]))
    A.f('green2',P([(2,-128,'c'),(14,-130),(32,-131,'c'),(26,-124),(12,-121),(0,-121,'c')]))
    A.f('cream',poly((14,-133),(17,-128),(20,-133))+poly((23,-133),(26,-128),(29,-133)),sil=False)
    A.f('lamp',P([(-7,-146,'c'),(0,-151),(6,-145,'c'),(0,-143)]),sil=False); A.f('ink',circ(1,-146.4,1.7),sil=False); A.f('ink',circ(32,-143,1.4),sil=False)
    A.l('green3',1.6,'M-10-151Q-2-156 7-149')
    return Stack(A,H,B)
def windmill(turn=.32):
    A,B=Fig(),Fig()
    A.f('cream',P([(-26,6,'c'),(-20,-84,'c'),(20,-84,'c'),(26,6,'c'),(0,9)])); A.f('cream2',P([(8,8,'c'),(7,-84,'c'),(20,-84,'c'),(26,6,'c')]),sil=False)
    A.f('blue',P([(-25,-82,'c'),(-12,-104),(0,-120,'c'),(12,-104),(25,-82,'c'),(0,-77)])); A.f('blue2',P([(7,-78,'c'),(6,-102),(0,-120,'c'),(12,-104),(25,-82,'c')]),sil=False)
    A.l('blue3',1.1,'M-19-88q9 3 18 3M-13-98q6 2 11 2M-7-107q3 1.4 6 1.4',o=.6)
    A.f('win',arch(-8,-58,7,10)+arch(-12,-26,7,10),sil=False); A.f('wood2',arch(3,8,13,23),sil=False); A.f('wood3',arch(3,8,9.4,19.5),sil=False)
    A.l('cut',1.1,'M-17-70h7M-19-44h6M-21-12h7M-6-40h6M-2-68h6M14-50h5M16-22h5',o=.7)
    g=''; fr=''; cl=''; cx,cy=0,-92
    for i in range(4):
        a=turn+i*math.pi/2; ux,uy=math.cos(a),math.sin(a); vx,vy=-uy,ux
        q=lambda r,s:(cx+ux*r+vx*s,cy+uy*r+vy*s)
        fr+=line(q(0,0),q(66,0)); cl+=poly(q(16,1.5),q(65,1.5),q(65,16),q(16,16)); fr+=line(q(16,16),q(65,16),q(65,0))+line(q(16,0),q(16,16))
        g+=''.join(line(q(r,0),q(r,16)) for r in (25.8,35.6,45.4,55.2))+line(q(16,8),q(65,8))
    B.f('sail',cl); B.l('wood2',1.1,g,o=.85); B.l('wood2',2.6,fr); B.f('wood3',circ(cx,cy,5)); B.f('gold',circ(cx,cy,2.2),sil=False)
    return Stack(A,B)
def limb(F,role,pts,w,hoof=None):
    sp=spline(pts,4); F.f(role,band(sp,w))
    if hoof: x,y,dx,dy,_=sp[-1]; F.f(hoof,poly((x-3,y-3),(x+2.6,y-3),(x+5,y+3),(x-4,y+3)))
def knight():
    A,B=Fig(),Fig()
    lw=lambda a,b: (lambda t: a+(b-a)*min(1,t*1.7)+(.9 if .42<t<.56 else 0))
    # far legs
    limb(A,'horse2',[(24,-48),(37,-35),(34,-20),(36,-12)],lw(6,2.1),'ink'); limb(A,'horse2',[(-26,-50),(-18,-34),(-24,-18),(-18,-3)],lw(8,2.2),'ink')
    # tail, body
    A.f('ink',P([(-42,-60,'c'),(-54,-54),(-56,-36),(-62,-20,'c'),(-50,-28),(-45,-46),(-40,-54,'c')]))
    A.f('horse',P([(-44,-54),(-38,-64),(-24,-62),(-8,-56),(8,-60),(18,-68),(30,-84),(42,-95),(44,-103,'c'),(49,-94),(57,-84),(68,-71),(69,-64),(62,-61),(53,-67),(46,-75),(40,-64),(36,-50),(26,-41),(6,-37),(-12,-40),(-26,-46),(-36,-42)]))
    A.f('horse2',P([(36,-50,'c'),(26,-41),(6,-37),(-12,-40),(-26,-46,'c'),(-10,-46),(8,-44),(24,-47)]),sil=False)
    A.f('ink',P([(41,-97,'c'),(28,-88),(16,-72),(10,-62,'c'),(17,-64),(24,-74),(34,-85),(46,-92,'c')])) # mane
    A.f('ink',circ(53,-83,1.6)+circ(65,-66,1),sil=False)
    A.l('horse3',1.4,'M-12-51q-3 6 0 9M-5-50q-3 6 0 9M2-50q-3 7 0 10M9-51q-3 6 0 9M-32-58q5 5 3 12M57-71q3-1 5 1',o=.9)
    A.l('red',1.6,'M60-78 56-68M58-73 44-70 26-71M49-91 55-68') # bridle and rein
    limb(A,'horse',[(20,-50),(22,-30),(19,-14),(21,-3)],lw(6.5,2.3),'ink'); limb(A,'horse',[(-34,-54),(-28,-36),(-38,-20),(-34,-3)],lw(9,2.4),'ink')
    # saddle cloth
    A.f('red',P([(-16,-60,'c'),(-4,-57),(12,-62,'c'),(13,-46,'c'),(-2,-42),(-16,-46,'c')])); A.l('gold',1.6,'M-16-48Q-2-44 13-48')
    # the rider, all bones and armour
    B.l('wood2',2.6,'M15-28 36-172'); B.f('stone',poly((33.6,-170),(39,-184),(39.4,-169))); B.f('red',P([(35.6,-166,'c'),(26,-168),(16,-162),(2,-166,'c'),(14,-155),(26,-158),(34,-154,'c')]))
    B.f('gold',P([(10,-96,'c'),(19,-99),(28,-94,'c'),(28,-80),(20,-70,'c'),(11,-79)])) # shield on the far arm
    B.f('steel2',P([(-6,-60,'c'),(-5,-78),(-8,-94),(0,-101),(9,-99),(13,-88),(9,-74),(8,-60,'c')]))
    B.f('steel',P([(-4,-68,'c'),(-3,-80),(-7,-94),(0,-101),(8,-98),(9,-86),(5,-74),(5,-66,'c')]),sil=False)
    B.f('red',P([(-8,-62,'c'),(-6,-71),(4,-73),(12,-66),(12,-58,'c'),(2,-56)]))
    limb(B,'steel2',[(2,-62),(16,-54),(17,-42),(14,-30)],lambda t:5-2.2*t); B.f('steel',circ(17,-52,4)); B.f('ink',P([(9,-31,'c'),(18,-31,'c'),(27,-25),(9,-25,'c')])) 
    limb(B,'steel',[(-1,-95),(-3,-80),(8,-78),(22,-82)],lambda t:4.2-1.4*t); B.f('steel',circ(-1,-95,5.4)); B.f('skin',circ(23,-83,3.4))
    # head: long nose, beard, a barber's basin
    B.f('skin',P([(1,-104,'c'),(0,-114),(3,-121,'c'),(14,-121,'c'),(15,-116),(20,-111),(14,-108),(12,-102,'c')])); B.f('white',P([(5,-107,'c'),(10,-110),(17,-109,'c'),(15,-101),(19,-92,'c'),(10,-96),(6,-102)]))
    B.f('ink',circ(11.6,-115.4,1.1),sil=False); B.f('gold',P([(-5,-119,'c'),(0,-122),(2,-129),(9,-131),(15,-128),(17,-122),(23,-119,'c'),(9,-117)])); B.f('gold2',P([(9,-117,'c'),(12,-122),(9,-131),(15,-128),(17,-122),(23,-119,'c')]),sil=False)
    return Stack(A,B)
def squire():
    A,B=Fig(),Fig(); w=lambda a,b:(lambda t:a+(b-a)*min(1,t*1.6))
    limb(A,'donkey2',[(16,-28),(22,-18),(18,-9),(20,-2.5)],w(4,1.8),'ink'); limb(A,'donkey2',[(-18,-28),(-12,-18),(-16,-9),(-12,-2.5)],w(5,1.8),'ink')
    A.l('donkey2',2,'M-28-34Q-36-30-35-18'); A.f('ink',P([(-37,-20,'c'),(-33,-20,'c'),(-32,-11),(-37,-8,'c')]))
    A.f('donkey',P([(-29,-32),(-24,-39),(-8,-38),(10,-39),(20,-46),(28,-55),(30,-72,'c'),(36,-58),(41,-52),(49,-43),(47,-37),(40,-38),(33,-42),(28,-32),(18,-24),(0,-21),(-20,-24)])); A.f('donkey',P([(27,-55,'c'),(20,-64),(20,-74,'c'),(29,-66),(32,-56,'c')]))
    A.f('ink',circ(38,-50,1.3),sil=False); A.f('cream',P([(44,-46,'c'),(49,-43),(47,-37),(42,-38,'c')]),sil=False)
    limb(A,'donkey',[(12,-30),(13,-18),(11,-9),(13,-2.5)],w(4.4,2),'ink'); limb(A,'donkey',[(-23,-30),(-19,-19),(-25,-10),(-21,-2.5)],w(6,2),'ink')
    B.f('gold2',P([(-14,-38,'c'),(-17,-54),(-9,-67),(3,-68),(13,-58),(14,-42),(10,-36,'c')])); B.f('wood',P([(-15,-44,'c'),(0,-41),(14,-45,'c'),(12,-36),(14,-24),(6,-20),(-2,-26),(-10,-34)])); B.f('ink',P([(4,-22,'c'),(14,-24,'c'),(19,-18),(5,-16,'c')]))
    B.f('skin',P([(-6,-68,'c'),(-7,-78),(0,-83),(8,-80),(12,-74),(8,-67,'c')])); B.f('ink',circ(6.5,-76,1),sil=False); B.l('wood3',1.8,'M4-70Q8-68 11-71')
    B.f('red',P([(-10,-79,'c'),(-8,-88),(2,-91),(10,-86),(15,-80,'c'),(2,-79)])); limb(B,'gold',[(-4,-60),(2,-50),(16,-50)],lambda t:4-1.2*t); B.f('skin',circ(17.4,-50,2.6)); B.l('red',1.3,'M18-50 40-44')
    return Stack(A,B)
def heart(x,y,s): return P([(x,y+s,'c'),(x-s*.95,y-s*.05),(x-s*.75,y-s*.85),(x-s*.2,y-s*.8),(x,y-s*.35,'c'),(x+s*.2,y-s*.8),(x+s*.75,y-s*.85),(x+s*.95,y-s*.05)])
def spade(x,y,s): return P([(x,y-s,'c'),(x+s*.95,y+s*.1),(x+s*.6,y+s*.65),(x+s*.12,y+s*.4,'c'),(x+s*.35,y+s,'c'),(x-s*.35,y+s,'c'),(x-s*.12,y+s*.4,'c'),(x-s*.6,y+s*.65),(x-s*.95,y+s*.1)])
def dia(x,y,s): return poly((x,y-s),(x+s*.72,y),(x,y+s),(x-s*.72,y))
def club(x,y,s): return circ(x,y-s*.45,s*.45)+circ(x-s*.5,y+s*.2,s*.45)+circ(x+s*.5,y+s*.2,s*.45)+poly((x-s*.12,y),(x+s*.12,y),(x+s*.35,y+s),(x-s*.35,y+s))
SUIT=dict(h=(heart,'red'),d=(dia,'red'),s=(spade,'ink'),c=(club,'ink'))
def card(k,m=1,w=30,h=42):
    """a playing card that stands on its foot; m pips"""
    F=Fig(); r=3.4; F.f('card',f'M{n(-w/2+r)} {-h}H{n(w/2-r)}q{r} 0 {r} {r}V{-r}q0 {r} {-r} {r}H{n(-w/2+r)}q{-r} 0 {-r} {-r}V{n(-h+r)}q0 {-r} {r} {-r}Z')
    f,c=SUIT[k]; pos={1:[(0,0,8)],2:[(0,-10,5.4),(0,10,5.4)],3:[(0,-12,4.6),(0,0,4.6),(0,12,4.6)],4:[(-6,-10,4.6),(6,-10,4.6),(-6,10,4.6),(6,10,4.6)],5:[(-7,-11,4.2),(7,-11,4.2),(-7,11,4.2),(7,11,4.2),(0,0,4.2)]}[m]
    F.f(c,''.join(f(x,y-h/2,s) for x,y,s in pos),sil=False)
    F.f(c,f(-w/2+5,-h+6,2.4)+f(w/2-5,-6,2.4),sil=False)
    return F
def rabbit():
    F=Fig()
    # far ear, far leg kicked back, far arm swinging back
    F.f('whale2',P([(6,-98,'c'),(-1,-112),(-14,-132),(-26,-140,'c'),(-26,-124),(-14,-106),(-2,-94,'c')]))
    F.f('whale2',band(spline([(-8,-36),(-22,-26),(-36,-22)],4),lambda t:8-4.4*t)); F.f('whale2',P([(-33,-26,'c'),(-46,-32),(-50,-44),(-46,-50),(-41,-44),(-38,-34),(-30,-18,'c')])+circ(-35,-21,4.4))
    F.f('red2',band(spline([(-2,-68),(-16,-62),(-26,-70)],4),lambda t:5.4-1*t)); F.f('whale2',circ(-28,-72,4.4))
    F.f('whale',circ(-30,-45,8)) # tail
    # near leg, a long foot
    F.f('whale',P([(-14,-44,'c'),(6,-48,'c'),(18,-38),(24,-26),(20,-12,'c'),(28,-11),(42,-9),(45,-3),(38,0),(18,0),(8,-3),(10,-14),(8,-22),(-6,-26)]))
    F.l('whale3',1.4,'M34-7.5v4M38-7v4M-2-30Q8-30 12-22',o=.8)
    # the coat with its tails
    F.f('red',P([(-6,-78,'c'),(4,-82),(16,-76,'c'),(23,-62),(24,-46),(16,-36),(6,-36),(-8,-40),(-22,-32),(-40,-34,'c'),(-30,-44),(-20,-56),(-12,-70)]))
    F.f('gold',P([(8,-79,'c'),(16,-76,'c'),(23,-62),(24,-46),(16,-36,'c'),(13,-50),(14,-64)]),sil=False); F.f('red3',circ(18.4,-60,1.3)+circ(18.8,-53,1.3)+circ(17.8,-46,1.3),sil=False)
    F.l('red3',1.3,'M-18-50Q-26-42-36-36M-8-42Q-14-52-10-62',o=.8)
    F.f('cream',P([(-4,-79,'c'),(6,-84),(18,-77,'c'),(15,-71),(6,-74),(-2,-72)])); F.f('blue',P([(10,-76,'c'),(4,-80,'c'),(3,-71,'c'),(10,-75,'c'),(17,-70,'c'),(17,-79,'c')]))
    # head
    F.f('whale',P([(-6,-90),(-3,-101),(7,-107),(18,-104),(25,-97),(33,-93),(36,-88),(32,-82),(22,-79),(8,-77),(-3,-81)]))
    F.f('whale',P([(-3,-100,'c'),(-14,-108),(-32,-114),(-48,-112,'c'),(-40,-102),(-24,-94),(-6,-92,'c')])); F.f('pink',P([(-10,-101,'c'),(-22,-107),(-38,-109,'c'),(-30,-103),(-18,-98)]),sil=False)
    F.f('ink',circ(16,-95,2.5),sil=False); F.f('whale',circ(16.9,-96,.8),sil=False); F.f('pink2',circ(35,-90,2.2),sil=False)
    F.l('whale3',1.2,'M33-86Q29-83 25-85M28-88 40-84M28-86.5 38-80M11-101Q15-104 20-102',o=.9)
    # near arm, holding the watch before him
    F.f('red',band(spline([(2,-70),(12,-56),(28,-60)],4),lambda t:6-1.2*t)); F.l('red3',1.3,'M8-66Q12-58 20-54',o=.8); F.f('cream',band([(27,-60,.97,-.2,0),(31,-61,.97,-.2,1)],lambda t:5.4)); F.f('whale',circ(35,-62,4.6))
    F.l('gold2',1.4,'M35-64Q40-70 45-66M34-58Q28-46 19-51')
    F.f('gold',circ(50,-62,9.4)+rect(48,-74,4,4)); F.f('cream',circ(50,-62,7),sil=False); F.l('ink',1.5,'M50-62V-67M50-62 53.6-60'); F.l('ink',.9,'M50-68v1M50-57v1M44-62h1M55-62h1')
    return F
def mushroom(c='red'):
    F=Fig(); F.f('cream',P([(-7,2,'c'),(-5,-10),(-6,-24,'c'),(6,-24,'c'),(6,-10),(9,2,'c')])); F.f('cream2',P([(2,2,'c'),(3,-10),(2,-24,'c'),(6,-24,'c'),(6,-10),(9,2,'c')]),sil=False)
    F.f(c,P([(-24,-20,'c'),(-20,-36),(-4,-46),(12,-42),(23,-30),(25,-20,'c'),(0,-15)])); F.f(c+'2',P([(8,-16,'c'),(12,-28),(6,-45,'c'),(16,-40),(23,-30),(25,-20,'c')]),sil=False)
    F.f('cream',circ(-11,-31,4.4,3.8)+circ(3,-38,3.4,3)+circ(1,-24,3.6,3)+circ(15,-29,3,3.4)+circ(-18,-22.6,2.4,2),sil=False); return F
def tree(k=0,c='green',h=90,w=30):
    """a leaf that is a tree: a rib, veins cut out"""
    F=Fig(); F.f('wood',P([(-3.4,4,'c'),(-2,-h*.5),(-1,-h*.86,'c'),(1,-h*.86,'c'),(2,-h*.5),(3.4,4,'c')]))
    if k==0: out=[(0,-h,'c'),(w*.32,-h*.8),(w*.5,-h*.52),(w*.36,-h*.26),(0,-h*.18),(-w*.36,-h*.26),(-w*.5,-h*.52),(-w*.32,-h*.8)]
    else: out=[(0,-h),(w*.42,-h*.9),(w*.56,-h*.62),(w*.4,-h*.34),(0,-h*.24),(-w*.4,-h*.34),(-w*.56,-h*.62),(-w*.42,-h*.9)]
    F.f(c,P(out)); r=out[:out.index(next(q for q in out if q[0]==0 and q!=out[0]))+1]
    F.f(c+'2',P([(0,-h,'c')]+r[1:-1]+[(0,r[-1][1],'c')]),sil=False)
    F.l('wood',2,f'M0 {n(-h*.16)}V{n(-h*.88)}'); d=''
    for i in range(4):
        y=-h*(.34+.12*i); l=w*(.34-.05*i); d+=f'M0 {n(y)}l{n(l)} {n(-l*.75)}M0 {n(y)}l{n(-l)} {n(-l*.75)}'
    F.l('wood',1.3,d,o=.75); return F
def fir(c='green',h=80,w=44):
    F=Fig(); F.f('wood2',rect(-3,-8,6,12)); 
    for i in range(4):
        y=-6-i*h*.2; ww=w*(1-.2*i)/2; t=y-h*.36
        F.f(c,P([(-ww,y,'c'),(-ww*.42,y-h*.17),(0,t,'c'),(ww*.42,y-h*.17),(ww,y,'c'),(ww*.5,y+3),(0,y+1),(-ww*.5,y+3)])); F.f(c+'2',P([(2,y+1,'c'),(ww*.12,y-h*.17),(0,t,'c'),(ww*.42,y-h*.17),(ww,y,'c'),(ww*.5,y+3)]),sil=False)
        F.f('snow',P([(-ww*.42,y-h*.17,'c'),(0,t,'c'),(ww*.42,y-h*.17,'c'),(ww*.2,y-h*.13),(0,y-h*.17),(-ww*.2,y-h*.12)]),sil=False)
    return F
def cottage():
    A=Fig()
    A.f('red2',rect(20,-84,10,24)); A.f('red3',rect(18,-87,14,4.6))
    A.f('cream',poly((-34,2),(-34,-34),(-12,-62),(34,-34),(34,2))); A.f('cream2',poly((10,2),(10,-44),(34,-44),(34,2)),sil=False)
    A.f('wood',P([(-43,-28,'c'),(-26,-50),(-12,-72,'c'),(26,-72,'c'),(36,-52),(46,-30,'c'),(30,-33),(14,-31,'c'),(2,-46),(-12,-61,'c'),(-24,-44),(-37,-25,'c')])); A.f('wood2',P([(-12,-72,'c'),(26,-72,'c'),(36,-52),(46,-30,'c'),(30,-33),(14,-31,'c'),(2,-52)]),sil=False)
    A.l('wood3',1.2,'M4-62H32M9-54H36M13-45H39M17-37H42',o=.7)
    A.f('win',circ(-12,-42,4.6)+rect(18,-24,11,11),sil=False); A.l('cream',1.4,'M23.5-24V-13M18-18.5H29M-12-46.6V-37.4M-16.6-42H-7.4'); A.f('green',rect(14.6,-24.5,3,12)+rect(29.4,-24.5,3,12),sil=False)
    A.f('blue2',arch(-12,2,14,25),sil=False); A.f('gold',circ(-8,-9,1.3),sil=False); A.f('red',heart(-12,-15.5,3),sil=False)
    A.l('smoke',3.4,'M25-91Q18-100 26-107T24-122',o=.75)
    return A
def cards3():
    return Stack(At(card('h',1),0,0,1.4),At(card('s',3),60,0,1.4),At(card('d',4),120,0,1.4),At(card('c',2),180,0,1.4))
def trees(): return Stack(At(tree(0),0,0,1.3),At(tree(1,'gold',80,44),62,0,1.3),At(fir(),130,0,1.3),At(mushroom(),195,0,1.2))
def submarine():
    """after the old engravings: a long iron fish with a saw on its back and a large round window"""
    A,B=Fig(),Fig()
    # screw and rudders
    A.f('gold2',P([(-112,-3,'c'),(-120,-12),(-122,-26),(-114,-27),(-109,-14)])+P([(-112,3,'c'),(-120,12),(-122,26),(-114,27),(-109,14)])); A.f('gold',circ(-112,0,4.4))
    A.f('blue2',P([(-104,-4,'c'),(-100,-24),(-90,-32,'c'),(-80,-20),(-70,-10,'c')])+P([(-104,4,'c'),(-100,24),(-90,32,'c'),(-80,20),(-70,10,'c')]))
    hull=[(-108,0,'c'),(-84,-15),(-46,-27),(0,-31),(44,-28),(80,-16),(112,0,'c'),(80,16),(44,28),(0,31),(-46,27),(-84,15)]
    B.f('sub2',P([(-34,-26,'c'),(-30,-44),(-20,-48),(12,-48),(20,-44),(26,-26,'c')])); B.f('win',circ(-15,-37,4.6)+circ(6,-37,4.6)); B.f('gold',rect(-34,-50.5,58,4.4)); B.l('gold2',2.6,'M-8-50V-66H2'); B.f('win',circ(3,-66,2.6))
    B.f('gold2',poly(*[q for i in range(7) for q in ((26+i*7,-29+i*1.3),(28+i*7,-37+i*1.6))],(75,-20))) # the saw
    B.f('sub',P(hull)); B.f('sub2',P([(-108,0,'c'),(-80,5),(-40,10),(0,12),(44,10),(80,5),(112,0,'c'),(80,16),(44,28),(0,31),(-46,27),(-84,15)]),sil=False)
    B.f('gold',P([(112,0,'c'),(96,-9,'c'),(98,0),(96,9,'c')])+poly((108,-2.4),(140,0),(108,2.4)))
    B.l('sub3',1.5,'M-60-23Q-66 0-60 23M-22-30Q-26 0-22 30M52-26Q59 0 52 26M80-16Q85 0 80 16')
    B.f('sub3',''.join(circ(x,y,1.1) for x0,k in ((-60,23),(-22,30),(52,26)) for x,y in [(x0-4+ -3*math.cos(t*1.4),k*t) for t in (-.8,-.5,-.2,.2,.5,.8)]),sil=False)
    # the great window
    B.f('gold',circ(16,-3,18.5),sil=False); B.f('win',circ(16,-3,14.5),sil=False); B.l('gold2',1.6,'M16-17.5V11.5M1.5-3H30.5')
    B.f('ink',P([(9,8,'c'),(8,0),(12,-3),(14,-3),(18,0),(19,9,'c')])+circ(13,-6.5,3.6),sil=False) # the captain
    for x in (-44,-82): B.f('gold',circ(x,-4,8 if x>-50 else 5.6),sil=False); B.f('win',circ(x,-4,5.8 if x>-50 else 3.8),sil=False)
    B.f('gold',circ(66,-4,6),sil=False); B.f('lamp',circ(66,-4,4.2),sil=False)
    B.f('sub',P([(-14,14,'c'),(10,12),(18,16),(4,26),(-20,34,'c'),(-22,26)]))
    return Stack(A,B)
def fish(c='gold'):
    F=Fig(); F.f(c+'2',P([(-12,0,'c'),(-26,-11,'c'),(-22,0),(-26,11,'c')])+P([(-6,-7,'c'),(2,-15),(10,-8,'c')])); F.f(c,P([(-15,0,'c'),(-4,-9),(9,-8),(20,0,'c'),(9,8),(-4,9)])); F.l(c+'2',1.6,'M7-7Q3 0 7 7M-3-4q2 4 0 8'); F.f('ink',circ(12,-2,1.6),sil=False); return F
def weed(c='green',h=70,s=1):
    F=Fig(); F.f(c,band(spline([(0,4),(5*s,-h*.25),(-5*s,-h*.5),(5*s,-h*.75),(0,-h)],6),lambda t:5*(1-t)+.8))
    for i,t in enumerate((.2,.38,.55,.72)):
        x=[4,-4,-3,4][i]*s; y=-h*t; d=1 if i%2 else -1; l=h*.24*(1.1-t); F.f(c if i%2 else c+'2',P([(x,y,'c'),(x+d*l*.7,y-l*.35),(x+d*l*1.1,y-l*1.1,'c'),(x+d*l*.3,y-l*.8)]))
    return F
def coral(c='pink'):
    F=Fig(); w=lambda a,b:(lambda t:a+(b-a)*t)
    for pts,a,b in (([(0,4),(0,-20),(4,-44)],5,3),([(0,-14),(-12,-24),(-15,-42)],4,2.8),([(1,-22),(14,-30),(18,-48)],3.6,2.6),([(-13,-28),(-24,-32),(-28,-44)],3,2.4),([(3,-34),(-3,-46),(-4,-58)],3,2.4)):
        F.f(c,band(spline(pts,5),w(a,b))+circ(*pts[-1],b))
    F.l(c+'2',1.3,'M1-6V-16M3-30 4-38M-12-28-14-36M14-34 16-42',o=.9); return F
def tentacle(pts,w):
    F=Fig(); sp=spline(pts,5); f=lambda t:w*(1-t)**.8+1.4
    F.f('pink2',band(sp,f)); F.f('pink',band(sp,f,.25,1),sil=False)
    F.f('cream',''.join(circ(x-dy*f(t)*.68,y+dx*f(t)*.68,max(1,f(t)*.24)) for x,y,dx,dy,t in sp[1:-3:3]),sil=False); return F
def crane(c='red'):
    """folded out of one sheet: every fold a flat plane"""
    F=Fig()
    F.f(c+'2',poly((-2,-2),(-46,-16),(-14,8))) # tail
    F.f(c+'2',poly((-12,4),(-4,-44),(12,4)))   # far wing
    F.f(c,poly((-2,8),(34,-22),(12,8)));  F.f(c+'2',poly((34,-22),(47,-14),(29,-15.5))) # neck and beak
    F.f(c,poly((-20,6),(4,-6),(24,6),(2,16)))
    F.f(c,poly((-14,6),(-26,-44),(12,6))); F.f(c+'3',poly((-14,6),(-26,-44),(-9,-12)),sil=False)
    F.f(c+'2',poly((-20,6),(2,16),(2,7)),sil=False); return F
def star(r=12,c='gold',folded=True):
    F=Fig(); p=[(math.sin(i*math.pi/5)*(r if i%2==0 else r*.45),-math.cos(i*math.pi/5)*(r if i%2==0 else r*.45)) for i in range(10)]
    F.f(c,poly(*p))
    if folded: F.f(c+'2',''.join(poly((0,0),p[i],p[(i+1)%10]) for i in range(0,10,2)),sil=False)
    return F
def moon(r=26):
    F=Fig(); F.f('moon',f'M{n(r*.35)} {n(-r*.94)}A{r} {r} 0 1 0 {n(r*.94)} {n(r*.35)}A{n(r*.8)} {n(r*.8)} 0 0 1 {n(r*.35)} {n(-r*.94)}Z'); F.l('moon2',1.3,f'M{n(-r*.6)} {n(-r*.2)}q-4 8 0 16M{n(-r*.3)} {n(r*.5)}q6 6 13 6M{n(-r*.35)} {n(-r*.5)}q-4 3-6 7',o=.9); return F
def cloud(k=0,c='cloud'):
    """flat below, three or four round heads: cut out of white card"""
    F=Fig(); H=[[(-46,14),(-24,24),(6,30),(32,18)],[(-34,16),(-8,26),(22,18)],[(-60,12),(-38,22),(-8,34),(24,24),(48,13)]][k]
    d=f'M{H[0][0]-H[0][1]} 0'; prev=None
    def arcs(H,f=1,dy=0):
        d=f'M{n(H[0][0]-H[0][1]*f)} {n(-dy)}'
        for i,(x,r) in enumerate(H):
            if i+1<len(H):
                x2,r2=H[i+1]; D=x2-x; a=(D*D+r*r-r2*r2)/(2*D); h=math.sqrt(max(0,r*r-a*a)); ex,ey=x+a,-h*f
            else: ex,ey=x+r*f,-dy
            d+=f'A{n(r)} {n(r)} 0 0 1 {n(ex)} {n(ey)}'
        return d
    F.f(c,arcs(H)+'Z'); w=H[-1][0]+H[-1][1]; l=H[0][0]-H[0][1]
    F.l(c+'2',1.8,f'M{n(l+14)} -5H{n(l+34)}M{n(l+42)} -5H{n(w-24)}M{n(H[1][0]-H[1][1]*.6)} {n(-H[1][1]*.55)}A{n(H[1][1]*.8)} {n(H[1][1]*.8)} 0 0 1 {n(H[1][0]+2)} {n(-H[1][1]*.8)}'); return F
def bits(): return Stack(At(fish(),0,-20,1.2),At(fish('red'),0,30),At(weed(),50,40),At(weed('teal',90,-1),80,40),At(coral(),130,40),At(crane(),210,0),At(star(),280,-20),At(moon(),330,0),At(tentacle([(0,40),(20,0),(5,-40),(30,-60),(45,-40),(30,-32)],10),380,20))
def clouds3(): return Stack(At(cloud(0),0,0),At(cloud(1),110,0),At(cloud(2),220,0))
