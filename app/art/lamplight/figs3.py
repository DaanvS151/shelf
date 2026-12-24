from figs2 import *
def flame(x,y,w,h,lean=0):
    return (f'M{n(x-w*.5)} {n(y)}C{n(x-w*.75)} {n(y-h*.3)} {n(x-w*.2)} {n(y-h*.42)} {n(x-w*.28+lean*.4)} {n(y-h*.72)}C{n(x-w*.02+lean*.4)} {n(y-h*.6)} {n(x+lean*.5)} {n(y-h*.8)} {n(x+lean)} {n(y-h)}'
            f'C{n(x+w*.3+lean)} {n(y-h*.72)} {n(x+w*.2)} {n(y-h*.56)} {n(x+w*.42)} {n(y-h*.5)}C{n(x+w*.36)} {n(y-h*.36)} {n(x+w*.72)} {n(y-h*.24)} {n(x+w*.5)} {n(y)}Z')
def fire(c):
    """logs in an iron basket; origin the middle of the hearth"""
    s=P('#0a0504',rect(-160,-300,320,300))
    # bricks at the back, lit from below
    r=random.Random(4); b=''
    for j in range(9):
        y=-296+j*32; x=-160-(j%2)*30
        while x<160:
            a=max(x,-160)+2.5; e=min(x+60,160)-2.5
            if e-a>8 and r.random()>.12: b+=rect(a,y+2.5,e-a,27)
            x+=60
    s+=P('#2a130c' if c['lit'] else '#33201a',b)+P('#4d2212' if c['lit'] else '#432a20',cuts(rect(-140,-210,280,200),0,8,1.7,3,brk=44,inset=0,where=lambda x,y:max(0,1-math.hypot(x,(y+70)*.9)/170)))
    lo,md,hi,co=('#d9501e','#ff9a34','#ffe08a','#fff6d8') if c['lit'] else ('#c75a2a','#ee9a48','#fbd890','#fff4d8')
    k=1 if c['lit'] else .62
    s+=P(lo,flame(-62,-66,78,150*k,-8)+flame(64,-66,74,136*k,8)+flame(0,-62,110,212*k,8)+flame(-104,-60,44,72*k,-4)+flame(104,-60,42,64*k,3))
    s+=P(md,flame(-56,-64,46,104*k,-4)+flame(58,-64,44,92*k,8)+flame(4,-62,72,156*k,6))+P(hi,flame(4,-60,44,104*k,4)+flame(-54,-62,24,60*k,0)+flame(56,-62,22,50*k,3))+P(co,flame(4,-60,20,56*k,2))
    # logs
    def log(x,y,w,h,rot,sd):
        g=P('#1c0d07',f'M{-w/2} {-h/2}H{w/2}V{h/2}H{-w/2}Z')+P('#4a210f',cuts(rect(-w/2,-h/2,w,h),0,5,1.8,sd,brk=36))+P('#ff8a2e' if c['lit'] else '#d9743a',cuts(rect(-w/2,-h/2,w,h*.55),0,7,1.6,sd+1,brk=30,lo=.3))
        g+=P('#7a451f',ell(w/2,0,h*.3,h/2))+P('#c98a48',ell(w/2,0,h*.18,h*.32))+P('#7a451f',ell(w/2,0,h*.07,h*.13))
        return f'<g transform="translate({x} {y}) rotate({rot})">{g}</g>'
    s+=log(-20,-48,200,30,3,1)+log(24,-66,150,26,-9,2)+log(8,-34,230,28,-2,3)
    # the basket
    i=c['ink']; s+=P(i,''.join(rect(x-3.5,-54,7,40) for x in range(-120,121,24))+rect(-132,-58,264,8)+rect(-132,-20,264,8)+rect(-128,-14,10,14)+rect(118,-14,10,14)+rect(-138,-96,11,96)+rect(127,-96,11,96)+ell(-132.5,-100,10,10)+ell(132.5,-100,10,10))
    s+=P(c['y2'],ell(-130,-103,4,3.6)+ell(130,-103,4,3.6)+line('M-128-57H128',1.4)+line('M-129-90V-62',1.5)+line('M129-90V-62',1.5))
    return s
def mantel(c):
    """a carved wooden chimneypiece 2.4 m wide, 1.12 m high, its shelf at -448. The fire lights it from inside"""
    s=P(c['w0'],rect(-404,-440,808,440))
    s+=P(c['w1'],rect(-400,-420,808-8,420))
    # slips of green tile round the fire
    s+=P(c['g1'],rect(-218,-346,436,346)); t=''; tl=''
    for j in range(8):
        for i in (-1,1): t+=rect(i*189-26,-42-j*43.2+2,52,39.5)
    for i in range(8): t+=rect(-160+i*40+1.6,-343,36.8,41)
    s+=P(c['g2'],t)
    for j in range(8):
        for i in(-1,1):
            x=i*189; y=-22-j*43.2; tl+=wedge(x-14,y+8,x,y-12,3)+wedge(x+14,y+8,x,y-12,3)+wedge(x,y+12,x,y-14,2.4)
    for i in range(8): x=-140+i*40; tl+=wedge(x-11,-314,x,-334,2.6)+wedge(x+11,-314,x,-334,2.6)+wedge(x,-310,x,-336,2.2)
    s+=P(c['g3'],tl)
    s+=fire(c)
    lit='#ff9a3c' if c['lit'] else c['w4']
    s+=P(lit,rect(-164,-304,328,4)+rect(-164,-304,4,304)+rect(160,-304,4,304))
    # pilasters
    for k in(-1,1):
        g=P(c['w2'],rect(222,-408,170,408))+P(c['w0'],rect(218,-346,6,346))+P(lit,rect(222,-344,3.2,344))
        g+=P(c['w1'],rect(246,-318,122,250)) # sunk panel
        g+=P(c['w0'],rect(246,-318,122,5)+rect(246,-318,5,250))+P(c['w3'],rect(246,-71,122,4)+rect(364,-318,4,250))
        # a carved stem with leaves
        st=line('M307-76C300-140 314-200 307-292',3); lf=''
        for i,y in enumerate(range(-96,-280,-34)):
            for q in(-1,1): lf+=f'M307 {y}C{307+q*10} {y-26} {307+q*34} {y-24} {307+q*44} {y-44}C{307+q*42} {y-16} {307+q*24} {y-2} 307 {y}Z'
        s1=P(c['w3'],lf+f'M307-296C288-280 290-304 307-314 324-304 326-280 307-296Z'+st)+P(c['w4'] if k>0 else c['w4'],''.join(line(f'M{309} {y-4}C{318} {y-22} {334} {y-22} {346} {y-38}',1.8)+line(f'M{305} {y-4}C{296} {y-22} {280} {y-22} {268} {y-38}',1.1) for y in range(-96,-280,-34)))
        g+=s1
        # block at the foot and at the head
        g+=P(c['w2'],rect(212,-52,190,52))+P(c['w3'],rect(212,-54,190,7))+P(c['w1'],cuts(rect(222,-42,170,36),0,7,2,7,brk=60))
        g+=P(c['w2'],rect(212,-408,190,66))+P(c['w1'],rect(232,-396,150,42))
        ros=''.join(f'M307-375Q{307+17*math.cos(a-.5):.0f} {-375+14*math.sin(a-.5):.0f} {307+20*math.cos(a):.0f} {-375+17*math.sin(a):.0f} {307+17*math.cos(a+.5):.0f} {-375+14*math.sin(a+.5):.0f} 307-375Z' for a in [i*math.pi/4 for i in range(8)])
        g+=P(c['w3'],ros)+P(c['w4'],ell(307,-375,5,5))+P(c['w3'],rect(212,-345,190,4))
        s+=G(g,0,0,1,k)
    # frieze with a swag of fruit
    s+=P(c['w2'],rect(-212,-408,424,60))+P(c['w3'],rect(-218,-351,436,5))
    sw=lambda x0,x1,dip:f'M{x0}-396Q{(x0+x1)/2} {-396+dip} {x1}-396'
    s+=P(c['w1'],cuts(rect(-206,-400,412,46),0,8,1.8,3,brk=70,lo=.2))
    for x0,x1 in((-196,-66),(66,196)):
        s+=P(c['w3'],line(sw(x0,x1,62),7,16))+P(c['w4'],line(sw(x0+4,x1-4,54),2.2,16))
        for i in range(5):
            u=(i+.5)/5; x=x0+(x1-x0)*u; y=-396+2*u*(1-u)*62; s+=P(c['w4'] if i%2 else c['w3'],ell(x,y+3,7,6.5))+P(c['w1'],line(f'M{n(x-6)} {n(y+5)}Q{n(x)} {n(y+12)} {n(x+6)} {n(y+5)}',1.3))
    # in the middle an owl-less shell
    shell=''.join(wedge(0,-354,46*math.cos(a),-354+44*math.sin(a),4.6,a=.7) for a in [math.radians(-168+i*15.6) for i in range(11)])
    s+=P(c['w1'],'M-54-352C-54-384-30-404 0-404S54-384 54-352Z')+P(c['w3'],shell)+P(c['w4'],''.join(wedge(0,-354,40*math.cos(a),-354+38*math.sin(a),1.8,a=.7) for a in [math.radians(-167+i*15.6) for i in range(11)])+ell(0,-355,9,6))
    # the shelf, in three steps
    s+=P(c['w1'],'M-416-408H416L430-424H-430Z')+P(c['w3'],'M-430-424H430L444-436H-444Z')+P(c['w2'],rect(-450,-448,900,13))+P(c['w4'],rect(-450,-449,900,4))+P(c['ink'],rect(-416,-408,832,4))
    s+=P(c['w2'],''.join(rect(x,-421,9,11) for x in range(-404,400,18)))
    return s
def candle(c,h=70):
    """in a brass stick"""
    s=P(c['y2'],lathe([(26,0),(27,5),(14,10),(6,18),(5,40),(10,46),(6,54),(6,66),(15,72),(15,76),(9,78),(9,88)]))+P(c['y4'],line('M4-14V-38',1.8)+line('M8-6H22',1.4)+line('M4-56V-64',1.5)+line('M4-80V-87',1.5))+P(c['y1'],line('M-4-14V-40',1.6)+line('M-10-5H-24',1.6))
    s+=P(c['p3'],rect(-7,-88-h,14,h)+ell(0,-88-h,7,3))+P(c['p1'],line(f'M-5 {-90}V{-86-h*.7}',1.7))+P(c['p4'],line(f'M4-92V{-86-h*.9}',1.5))+P(c['ink'],rect(-1,-96-h,2,9))
    if c['lit']: s+=P(c['lamp'],flame(0,-90-h,17,44,1))+P(c['hot'],flame(0,-91-h,8,24,1))
    return s
def clock(c):
    """a mantel clock with a round head"""
    s=P(c['w2'],'M-52-12V-66C-52-100-30-120 0-120S52-100 52-66V-12Z')+P(c['w1'],cuts('M-52-12V-66C-52-100-30-120-6-120-20-90-20-40-20-12Z',86,8,2.4,2))+P(c['w4'],line('M4-117C30-116 48-98 49-66V-16',2.4,10))+P(c['w2'],rect(-62,-13,124,13))+P(c['w4'],rect(-62,-14,124,3.4))
    s+=P(c['y2'],ell(0,-68,35,35))+P(c['p3'],ell(0,-68,30,30))+P(c['ink'],''.join(wedge(25*math.cos(a),-68+25*math.sin(a),19*math.cos(a),-68+19*math.sin(a),1.9) for a in [i*math.pi/6 for i in range(12)])+line('M0-67L-15-81',3,8,(.8,0))+line('M0-67L5-91',2.4,8,(.8,0))+ell(0,-68,3,3))+P(c['y4'],line('M10-101C24-97 33-84 34-70',1.8))+P(c['y3'],ell(0,-126,7,7))
    return s
def cat(c):
    """asleep, rolled up, its head on its own tail; 50 cm"""
    m,dk,lt,cr=c['cat'],('#8a3f16' if c['lit'] else '#a85d22'),('#f0a452' if c['lit'] else '#f2b56c'),c['p4']
    body=loop([(-100,-22),(-104,-46),(-88,-74),(-54,-92),(-10,-94),(34,-84),(66,-64),(84,-40),(86,-14),(60,-2),(0,0),(-70,-2)],1)
    s=P(c['ink'],ell(0,-1,112,8),opacity=.5)+P(m,body)
    for d in ('M-78-79C-70-66-70-54-78-44','M-52-92C-42-76-42-62-52-50','M-22-94C-10-78-10-62-20-46','M8-90C20-74 18-58 10-42'): s+=P(dk,within(line(d,6,10,(.9,0)),body))
    s+=P(dk,line('M-100-44C-92-42-90-34-94-24',4)+cuts('M-96-20C-104-50-84-78-44-88 0-94 20-80 20-60 10-30-20-20-60-16Z',64,9,1.3,5,brk=12,lo=.45))
    s+=P(lt,line('M-60-88C-20-98 34-88 64-62',3.4)+cuts('M-40-86C0-92 34-84 60-62L40-56C10-74-20-74-40-70Z',20,6,1.1,3,brk=14,lo=.3))
    # haunch
    s+=P(dk,line('M-24-16C-12-44-34-66-60-60',2.4,12))
    # the head: round and wide, the same on both sides of x=58, and a little shade behind it
    hd=loop([(27,-30),(31,-47),(43,-59),(58,-62),(73,-59),(85,-47),(89,-30),(82,-14),(69,-7),(47,-7),(34,-14)],1)
    ear=lambda q:P(m,q('M30-40C25-52 25-66 28-76 29-79 32-79 34-78 42-73 49-67 54-60Z'))+P(dk,q('M33-50C30-58 30-65 31.500-71 37-68 42-64 46-60Z'))
    s+=P(dk,within(ell(55,-35,36,31)+'M22-40C18-56 20-70 24-80L56-62Z',body))+ear(lambda d:d)+G(ear(lambda d:d),116,0,1,-1)+P(m,hd)
    s+=P(dk,wedge(58,-61,58,-45,3.2)+wedge(49,-60,51,-47,2.6)+wedge(67,-60,65,-47,2.6)+''.join(wedge(58+q*30,y,58+q*20,y+e,2.2) for q in(-1,1) for y,e in((-31,1),(-23,-1))))
    s+=P(cr,ell(50.500,-17,9.500,7.500)+ell(65.500,-17,9.500,7.500)+ell(58,-22,6,6))+P(c['ink'],line('M39-34C42-28 48-28 51-34',2,10)+line('M65-34C68-28 74-28 77-34',2,10))
    s+=P(c['r2'],'M53.500-25.500C56-27 60-27 62.500-25.500 62-22.500 59.500-20.500 58-20 56.500-20.500 54-22.500 53.500-25.500Z')+P(c['ink'],line('M58-20.500C57.500-15 53-13.500 49.500-16',1.1,8)+line('M58-20.500C58.500-15 63-13.500 66.500-16',1.1,8))
    # tail round the front, white at the tip
    s+=P(m,'M-94-34C-112-20-104 2-72 4-30 8 10 6 34 2 48-2 48-16 34-16 6-12-28-10-60-14-76-16-84-24-82-34Z')+P(dk,''.join(wedge(x,-13,x-4,5,3.4) for x in(-70,-52,-34,-16,0)))+P(lt,line('M-84-22C-60-8-20-10 12-14',1.8))+P(cr,'M18-14C28-16 44-18 46-8 46 0 34 3 22 3.6 26-2 24-8 18-14Z')
    return s
def logs(c):
    """a wicker basket with firewood"""
    s=''; r=random.Random(2)
    for x,y,a in((-50,-104,20),(0,-108,22),(48,-104,20),(-26,-136,21),(24,-138,21),(-2,-164,18)):
        s+=P(c['w1'],ell(x,y,a+3,a+3))+P(c['p2'],ell(x,y,a-1,a-1))+P(c['p1'],line(f'M{x-a*.6} {y}C{x-a*.6} {y-a*.8} {x+a*.6} {y-a*.8} {x+a*.55} {y+2}',1.5)+line(f'M{x-a*.3} {y+4}C{x-a*.2} {y-a*.3} {x+a*.3} {y-a*.3} {x+a*.25} {y+5}',1.3)+wedge(x,y,x+a*.7,y+a*.5,1.4))
    s+=P(c['w3'],'M-88-98H88C86-60 78-20 70 0H-70C-78-20-86-60-88-98Z'); w=''; q=''
    for j in range(7):
        y=-88+j*13.5; h=88-j*2.8
        for i in range(12):
            x=-h+(i+(j%2)*.5)*h/5.6
            if x+13<h: (w:=w+f'M{n(x)} {n(y)}q{n(h/14)}-7 {n(h/6.4)} 0q{n(-h/14)} 9 {n(-h/6.4)} 0Z')
    s+=P(c['w1'],w)+P(c['w4'],line('M-90-98C-40-92 40-92 90-98',4.4,10,(.7,.7)))+P(c['w1'],cuts('M-88-94H-40C-44-60-44-20-44 0H-70C-78-20-86-60-88-94Z',86,8,2.2,3))
    s+=P(c['w3'],line('M-88-96C-104-126-84-140-70-122',4)+line('M88-96C104-126 84-140 70-122',4))
    return s
def rug(c,w=640):
    """seen low from the front: a long flat shape with a border and fringes"""
    a=w/2; s=P(c['r1'],f'M{-a+34}-14H{a-34}L{a} 40H{-a}Z')+P(c['b1'],f'M{-a+42}-9H{a-42}L{a-22} 33H{-a+22}Z')+P(c['r2'],f'M{-a+54}-5H{a-54}L{a-40} 27H{-a+40}Z')
    k=int(w/46)
    s+=P(c['p2'],''.join(f'M{n(x)} 1L{n(x*1.03+13)} 10 {n(x*1.05)} 20 {n(x*1.03-13)} 10Z' for x in [(-a+80)+(w-160)*i/k for i in range(k+1)]))+P(c['b1'],''.join(ell(x*1.03,10.5,5,4) for x in [(-a+80)+(w-160)*i/k for i in range(k+1)]))
    s+=P(c['p2'],''.join(wedge(-a+34-u*34,-14+u*54,-a+18-u*36,-13+u*55,2.2)+wedge(a-34+u*34,-14+u*54,a-18+u*36,-13+u*55,2.2) for u in [i/9 for i in range(10)]))
    s+=P(c['r3'],cuts(f'M0-5H{a-54}L{a-40} 27H0Z',0,7,1.4,4,brk=50,lo=.3))
    return s
if __name__=='__main__':
    preview(lambda c:mantel(c)+G(candle(c),-380,-448,.95)+G(candle(c,46),-312,-448,.95)+G(clock(c),340,-448,1)+G(rug(c),0,16)+G(cat(c),-60,34,.95)+G(logs(c),520,4,1),'f3',1160,680,.45,.92,.7)
    preview(lambda c:G(cat(c),-10,-20,1.6)+G(rug(c,400),-10,-6),'f3b',420,240,.5,.86,1.9)
