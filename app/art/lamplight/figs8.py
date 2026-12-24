from figs7 import *
def brown_owl(c,awake=1):
    """a tawny owl on its perch, 46 px high at four to one; it looks at the lamp on its right. Origin: between its feet"""
    m,dk,lt,fc=('#8f5d31','#4a2a15','#c98f52','#e0b67c') if c['lit'] else ('#a87543','#5f3a1e','#d3a06a','#f0d6ac')
    body='M-44-16C-62-52-62-100-48-128-50-162-26-186 4-186 36-186 56-162 52-128 62-98 60-50 44-16 30-2-30-2-44-16Z'
    s=P(dk,'M-22-6-28 34H24L22-6Z')                                   # tail, behind the perch
    s+=P(m,body)
    # breast, with streaks
    br='M-26-20C-36-60-32-96-18-112H32C46-94 48-56 34-20 22-8-14-8-26-20Z'
    s+=P(fc,br); st=''
    for j,(y,k,o) in enumerate(((-100,5,0),(-84,5,.5),(-68,5,0),(-52,5,.5),(-37,4,0),(-24,3,.5))):
        for i in range(k): x=5+(i-(k-1)/2+o-.25)*14.5; st+=f'M{n(x)} {y-9}C{n(x+5)} {y-3} {n(x+4)} {y+4} {n(x)} {y+9} {n(x-4)} {y+4} {n(x-5)} {y-3} {n(x)} {y-9}Z'
    s+=P(dk,st)
    # wings
    wl='M-46-124C-64-96-64-48-46-16-38-10-28-14-24-22-34-54-34-92-20-114-28-122-38-126-46-124Z'; wr='M50-124C62-96 62-48 46-14 40-10 32-16 30-24 42-56 42-92 32-114 38-122 44-126 50-124Z'
    s+=P(m,wl+wr)+P(dk,loft('M-42-116C-58-90-58-48-44-20','M-26-110C-36-86-36-52-28-24',4,3,2,t=(0,.94))+''.join(wedge(-54+i*2,-92+i*17,-34,-84+i*17,3) for i in range(5)))+P(lt,line('M52-118C62-92 60-50 46-18',2.4)+wedge(56,-90,40,-82,2.8)+wedge(57,-70,40,-63,2.8)+wedge(54,-50,38,-44,2.8))
    # head: two discs with a dark rim
    hd='M-48-128C-52-162-26-188 4-188 38-188 58-160 52-126 38-104-36-104-48-128Z'
    s+=P(m,hd)+P(dk,cuts('M-48-128C-52-162-26-188 4-188-20-176-32-152-34-116Z',62,7,2.6,3)+''.join(wedge(x,-184+abs(x-4)*.22,x+(x-4)*.12,-168+abs(x-4)*.2,3) for x in(-16,-4,8,20,32)))
    for x in(-20,28):
        s+=P(dk,ell(x,-140,26,27))+P(fc,ell(x,-140,22.5,24))
        s+=P(lt if c['lit'] else c['p1'],''.join(wedge(x+13*math.cos(t),-140+13*math.sin(t),x+22*math.cos(t),-140+23*math.sin(t),2.2) for t in [k*math.pi/7 for k in range(14)]))
    s+=P(c['p4'],'M4-128C-2-146-8-160-22-166-10-170 0-166 4-156 8-166 18-170 32-166 16-160 10-146 4-128Z')
    if awake:
        for x in(-20,28): s+=P('#f0a02c',ell(x,-139,13,13))+P(c['ink'],ell(x+3,-139,8,9)+line(f'M{x-16}-146C{x-10}-156 {x+10}-156 {x+16}-146',2,8))+P('#fff6dc',ell(x+6.5,-143,2.8,2.8))
    else:
        for x in(-20,28): s+=P(c['ink'],line(f'M{x-13}-140C{x-7}-131 {x+7}-131 {x+13}-140',2.4,8)+wedge(x-7,-135,x-9,-129,1.4)+wedge(x,-133,x,-126,1.4)+wedge(x+7,-135,x+9,-129,1.4))
    s+=P(c['y1'],'M-3-134H11L5-112Z')+P(c['y3'],'M2-133H9L5-117Z')
    for x in(-16,22): s+=P(c['y2'],''.join(f'M{x+i*8-3}-12C{x+i*8-5}-2 {x+i*8-4} 6 {x+i*8} 9 {x+i*8+4} 6 {x+i*8+5}-2 {x+i*8+3}-12Z' for i in(-1,0,1)))
    return s
def volume(c,x,w,h,col,ed,y=0,band=0,sd=1):
    """the back of an upright book: round, with bands and a label, lit from the right"""
    s=P(c[col],f'M{x} {y}V{y-h+3}Q{x+w/2} {y-h-3} {x+w} {y-h+3}V{y}Z')+P(c[ed],rect(x,y-h+3,w*.2,h-3)+cuts(rect(x+w*.2,y-h+6,w*.3,h-10),90,3.4,1.2,sd,inset=.3,brk=40,lo=.2))
    gl=c['y3']
    if band==0: s+=P(gl,rect(x+2,y-h+14,w-4,2.4)+rect(x+2,y-h+19,w-4,1.6)+rect(x+2,y-14,w-4,2.4)+rect(x+w*.3,y-h*.66,w*.42,h*.16))
    elif band==1: s+=P(c['p3'],rect(x+w*.16,y-h*.74,w*.68,h*.26))+P(c[ed],rect(x+w*.3,y-h*.68,w*.4,2)+rect(x+w*.36,y-h*.62,w*.28,2))+P(gl,rect(x+2,y-12,w-4,2.4))
    else: s+=P(gl,''.join(rect(x+1,y-h*q,w-2,2.2) for q in(.2,.4,.62,.84))+ell(x+w/2,y-h*.73,w*.16,w*.16))
    return s+P('#ffe0a0' if c['lit'] else '#fff6e0',rect(x+w-3,y-h+6,1.8,h-9),opacity=.45)
def volumes(c,items,x=0,lean=None):
    """[(width, height, colour, edge, band)...] side by side; lean: (width, height, colour, edge, angle) one that has sunk against them from the right"""
    s=''
    for i,(w,h,a,b,k) in enumerate(items): s+=volume(c,x,w,h,a,b,0,k,i+2); x+=w+1.5
    if lean:
        w,h,a,b,g=lean; t=math.radians(g); s+=f'<g transform="translate({n(x+h*math.sin(t)+1)} 0) rotate({-g})">'+volume(c,0,w,h,a,b,0,2,9)+'</g>'
    return s
def mouse(c):
    """sits up and smells the air; 15 px"""
    m,d,l=('#a08a76','#5c4a3c','#c9b39c') if c['lit'] else ('#a3907e','#6c5a4c','#cdbba8')
    s=P(c['r3'],line('M-16-6C-40 2-58-8-52-24-48-34-38-32-38-26',2,12,(1.2,.2)))
    s+=P(m,loop([(-18,0),(-24,-14),(-16,-32),(-2,-42),(10,-44),(16,-34),(14,-18),(16,-4),(10,0)],1))
    s+=P(m,loop([(-4,-42),(0,-56),(14,-62),(28,-56),(40,-48),(38,-44),(24,-40),(10,-36)],1))+P(d,cuts('M-18 0C-28-14-18-34-4-42L-2-20-6 0Z',78,5,1.8,2))+P(l,'M10-34C18-28 14-10 14-4 6-8 4-26 10-34Z')
    s+=P(m,ell(1,-64,11,12))+P(c['r4'],ell(2,-63,7,8))+P(d,line('M-9-66C-8-76 6-78 11-68',1.4))+P(c['ink'],ell(22,-53,2.8,3)+ell(40,-47,2.6,2.2)+line('M34-46L50-52',.6)+line('M34-44L51-43',.6))+P(l,ell(23,-54,.9,.9))
    return s+P(c['r4'],line('M12-28C20-28 24-32 26-36',2.2,6,(1,.4))+ell(-2,-1,9,2.6)+ell(12,-1,9,2.6))
def specs(c):
    """round reading glasses, lying open on a book"""
    ring=lambda x:topath(poly(ell(x,-19,20,19)).difference(poly(ell(x,-19,16,15))))
    s=P(c['b4'],ell(-24,-19,17,16)+ell(24,-19,17,16),opacity=.3)+P(c['y1'],line('M-43-24C-50-34-60-32-66-8',2,8,(1,.6))+line('M43-24C50-34 60-32 66-8',2,8,(1,.6)))
    return s+P(c['y3'],ring(-24)+ring(24)+line('M-6-22Q0-28 6-22',2,6,(1,1)))+P(c['p4'],wedge(-32,-14,-20,-30,2)+wedge(16,-14,28,-30,2))
def quill(c):
    """in a squat pot of ink"""
    s=P(c['p3'],'M4-40C10-84 24-126 62-160 66-134 58-112 46-96L50-94C40-76 26-60 12-52L6-34Z')+P(c['p1'],line('M5-34C14-80 30-120 58-152',1.5)+''.join(wedge(14+i*7,-62-i*14,28+i*7.4,-70-i*13,1.4) for i in range(5)))+P(c['p4'],wedge(20,-96,48,-140,2.6))
    s+=P(c['b0'],lathe([(24,0),(27,4),(26,20),(18,27),(11,30),(11,35),(14,37)]))+P(c['b2'],line('M20-6C22-14 20-20 14-25',2.6))+P(c['b4'],line('M21-9V-17',1.2)+line('M-12-37H12',1.4))
    return s
def moth(c,k=1,q=0):
    a='#f3dba4'; b='#b98a4e'
    return f'<g transform="rotate({q}) scale({k})">'+P(a,'M0-3C-6-16-22-20-27-14-26-4-16 2-3 2-10 4-16 9-14 14-8 16-2 10 0 4 2 10 8 16 14 14 16 9 10 4 3 2 16 2 26-4 27-14 22-20 6-16 0-3Z')+P(b,ell(-17,-9,2.6,2.6)+ell(17,-9,2.6,2.6)+wedge(-5,-3,-22,-15,1)+wedge(5,-3,22,-15,1))+P('#6b4520',line('M0-9V9',2.4,4)+line('M0-9C-2-14-5-17-8-18',.6)+line('M0-9C2-14 5-17 8-18',.6))+'</g>'
def bench(c):
    """by the door: a settle with parcels of books that came by post, and somebody's boots under it; 124 cm"""
    s=P(c['ink'],ell(4,-2,262,9),opacity=.4)
    boot=lambda x,m,d:P(c[m],f'M{x}-94H{x+34}V-40C{x+48}-34 {x+66}-32 {x+68}-16V-8H{x-2}Z')+P(c[d],rect(x-3,-9,72,9)+wedge(x+7,-86,x+6,-20,4)+f'M{x-2}-98H{x+36}V-86H{x-2}Z')
    s+=boot(-150,'w3','w0')+boot(-104,'w2','ink')
    for x in(-236,208): s+=P(c['w1'],f'M{x}-168H{x+28}V-60L{x+22} 0H{x+6}L{x}-60Z')+P(c['w4'],rect(x+24,-160,2.4,96))
    s+=P(c['w1'],rect(-212,-168,424,26))+P(c['w2'],rect(-250,-188,500,20))+P(c['w4'],rect(-250,-189,500,4))+P(c['w3'],cuts(rect(-246,-184,492,14),0,5,1.8,3,brk=140,lo=.3))
    def parcel(x,y,w,h,sd):
        g=P(c['p2'],rect(x,y-h,w,h))+P(c['p1'],rect(x,y-h,w*.12,h)+rect(x,y-5,w,5)+cuts(rect(x+w*.12,y-h,w*.4,h),90,9,1.8,sd,t=(.1,.8),lo=.3))+P(c['p3'],rect(x,y-h,w,4))
        return g+P(c['r2'],rect(x+w*.62,y-h,4,h)+rect(x,y-h*.5,w,3.4))+P(c['p4'],rect(x+w*.24,y-h*.86,w*.26,h*.28))
    s+=parcel(20,-188,170,54,1)+parcel(38,-242,130,44,2)+P(c['r2'],line('M118-288C100-312 84-306 92-294 98-286 110-288 118-288 126-312 146-310 142-296 136-286 126-287 118-288',2.6,8,(1,1)))
    # a letter that stands against them
    return s+f'<g transform="translate(-70 -188) rotate(-8)">'+P(c['p4'],rect(0,-52,80,52))+P(c['p1'],line('M2-50L40-22 78-50',1.6,3,(1,1)))+P(c['r2'],ell(40,-22,6,6))+'</g>'
if __name__=='__main__':
    preview(lambda c:bench(c),'f8b',640,380,.5,.93,1.5)
    preview(lambda c:G(brown_owl(c,c['lit']),-150)+G(volumes(c,[(26,132,'r1','r0',0),(20,116,'g2','g1',1),(30,140,'b1','b0',2)],0,(22,128,'y2','y1',14)),-60)+G(mouse(c),120)+G(specs(c),210)+G(quill(c),310)+G(moth(c),0,-170),'f8',640,260,.4,.8,1.5)
