from lib import *
FLOOR=[400]
def roofplane(tl,tr,br,bl,c,r,kind,rows=None,i=0):
    H=abs(bl[1]-tl[1]); rows=rows or max(3,int(H/7.5))
    g=poly([tl,tr,br,bl],(c.tile if kind=='t' else c.slate)[i%2 if kind=='t' else i%3])
    return g+(scales(tl,tr,br,bl,rows,c.tcut,1,.6,r) if kind=='t' else courses(tl,tr,br,bl,rows,c.rcut,.9,.5 if not c.day else .42,r))
def ridge(a,b,c,sag=3):
    return f'<path fill="none" stroke="{c.edge}" stroke-width="2" opacity="{.8 if not c.day else 1}" d="M{n(a[0])} {n(a[1])}Q{n((a[0]+b[0])/2)} {n((a[1]+b[1])/2+sag)} {n(b[0])} {n(b[1])}"/>'
def wallface(x,y,w,h,c,r,i,cutgap=9):
    """the front in the light: a few cuts in from the edge"""
    g=rect(x,y,w,h,c.walls[i]); 
    if i in (2,4): g+=bricks(x,y,w,h,c.shade[i],.7,r,.012)
    g+=cuts([(x,y),(x+w*.3,y),(x+w*.3,y+h),(x,y+h)],0,cutgap,1.6,c.cut,.35 if not c.day else .6,.3,.9,r)
    return g+cuts([(x+w*.72,y),(x+w,y),(x+w,y+h),(x+w*.72,y+h)],0,6,1.5,c.shade[i],.9,.3,1,r,1)
def gable(x,top,w,rh,depth,c,r,wall=0,kind='s',base=310,rows=((.5,),),win=(12,17),lit=None,shut=None,arch=0,attic=1,box=0,ri=0,side=1,half=0,chim=None,ground=None):
    """a house with its gable to us; its roof goes back to the right, in the shade"""
    e=top+rh; o=5; ap=(x+w/2,top); W=c.walls[wall]; S=c.shade[wall]; g=''
    if chim: g+=chim
    if depth:
        g+=poly([(x+w,e),(x+w+depth,e),(x+w+depth,base),(x+w,base)],S)+cuts([(x+w,e),(x+w+depth,e),(x+w+depth,e+46),(x+w,e+46)],62,6,1.6,c.ink,.45,.3,1,r)
        if side and e+14+win[1]*.92<=FLOOR[0]:
            k=max(1,int(depth/34))
            for j in range(k): g+=window(x+w+depth*(j+.5)/k-win[0]*.4,e+14,win[0]*.8,win[1]*.92,c,r,lit)
        g+=roofplane(ap,(ap[0]+depth,top),(x+w+depth+3,e+4),(x+w+o,e+4),c,r,kind,i=ri)+ridge(ap,(ap[0]+depth,top),c)
        g+=line(f'M{n(x+w+o)} {n(e+4)}H{n(x+w+depth+3)}',c.ink,1.6,.6,'butt')
    g+=poly([(x,base),(x,e),(x+w/2,top+3),(x+w,e),(x+w,base)],W)
    if wall in (2,4): g+=bricks(x+3,e-rh*.2,w-4,base-e+rh*.2,S,.75,r,.012)
    g+=cuts([(x,base),(x,e),(x+w*.28,e-rh*.5),(x+w*.28,base)],0,10,1.6,c.cut,.3 if not c.day else .6,.3,.9,r)+cuts([(x+w*.72,e-rh*.5),(x+w,e),(x+w,base),(x+w*.72,base)],0,6.5,1.6,S,.9,.3,1,r,1)
    if half: # timber framing
        T=c.ink if not c.day else c.woodd
        d=f'M{n(x+1.5)} {n(e)}H{n(x+w-1.5)}M{n(x+w/2)} {n(e)}V{n(top+rh*.45)}M{n(x+w*.27)} {n(e)}V{n(e-rh*.46)}M{n(x+w*.73)} {n(e)}V{n(e-rh*.46)}M{n(x+w*.27)} {n(e-rh*.46)}H{n(x+w*.73)}M{n(x+2)} {n(e)}V{n(base)}M{n(x+w-2)} {n(e)}V{n(base)}M{n(x+1)} {n(e+36)}H{n(x+w-1)}M{n(x+2)} {n(e+36)}l{n(w*.16)} -35M{n(x+w-2)} {n(e+36)}l{n(-w*.16)} -35'
        g+=line(d,T,2.6,1,'butt')
    # the barge boards, the lit one bright
    g+=line(f'M{n(x-o)} {n(e+5)}L{n(ap[0])} {n(top)}',c.edge,3)+line(f'M{n(ap[0])} {n(top)}L{n(x+w+o)} {n(e+5)}',c.trimd if not c.day else c.trim,3)
    g+=line(f'M{n(x+1)} {n(e+3.5)}L{n(ap[0])} {n(top+4.6)} {n(x+w-1)} {n(e+3.5)}',c.ink,1,.5)
    if attic==1: g+=window(x+w/2-win[0]*.42,e-rh*.42+(6 if half else 0),win[0]*.84,win[1]*.9,c,r,lit,arch=1,cross=(2,2))
    if attic==2: g+=f'<circle cx="{n(x+w/2)}" cy="{n(e-rh*.3)}" r="{n(w*.09+1.6)}" fill="{c.trim}"/><circle cx="{n(x+w/2)}" cy="{n(e-rh*.3)}" r="{n(w*.09)}" fill="{c.lit if not c.day else c.pane}"/>'+line(f'M{n(x+w/2)} {n(e-rh*.3-w*.09)}v{n(w*.18)}M{n(x+w/2-w*.09)} {n(e-rh*.3)}h{n(w*.18)}',c.ink if not c.day else c.trim,1.2)
    y=e+(12 if not half else 13)
    for row in rows:
        if y+win[1]>FLOOR[0]: break
        for t in row: g+=window(x+w*t-win[0]/2,y,win[0],win[1],c,r,lit,arch=arch,shut=shut,box=box and r.random()<.7)
        y+=win[1]+(17 if not half else 24)
    return g
def eaves(x,top,w,rh,c,r,wall=0,kind='s',base=310,dorm=(),win=(12,17),rows=1,cols=3,lit=None,ri=0,hip=10,shut=None,arch=0,chims=(),dk=0,dw=(17,17),box=0):
    """a house with its long roof to us"""
    e=top+rh; g=''.join(chims)
    g+=wallface(x+4,e,w-8,base-e,c,r,wall)
    tl,tr,br,bl=(x+hip,top),(x+w-hip,top),(x+w,e+3),(x,e+3)
    g+=roofplane(tl,tr,br,bl,c,r,kind,i=ri)+cuts([(x+w-hip-w*.16,top),tr,br,(x+w-w*.2,e)],105,6,1.7,c.ink,.45,.3,.9,r)
    g+=ridge(tl,tr,c)+line(f'M{n(x)} {n(e+3)}L{n(tl[0])} {n(top)}',c.edge,1.6,.7)+rect(x-1,e+2.4,w+2,2.8,c.trimd if not c.day else c.trim)+rect(x+4,e+5.2,w-8,3.4,c.ink+'66')
    for k,t in enumerate(dorm): g+=dormer(x+w*t-dw[0]/2,e-rh*.16,dw[0],dw[1],c,r,c.walls[wall],c.shade[wall],(c.tile if kind=='t' else c.slate)[(ri+1)%2],lit,dk,back=dw[1]*.8)
    y=e+15
    for _ in range(rows):
        if y+win[1]>FLOOR[0]: break
        for k in range(cols): g+=window(x+4+(w-8)*(k+.5)/cols-win[0]/2,y,win[0],win[1],c,r,lit,arch=arch,shut=shut,box=box and r.random()<.7)
        y+=win[1]+17
    return g
def neck(x,top,w,c,r,wall=2,base=310,lit=None,win=(12,18),shape='neck',rows=2):
    """the tall front of a merchant's house by the canal: a neck gable, a bell gable or steps"""
    W=c.walls[wall]; S=c.shade[wall]; m=x+w/2; t=top; T=c.trim if c.day else c.trim; g=''
    q=w*.21; sh=t+w*.62 # shoulders
    dep=26
    g+=poly([(m,t+w*.18),(m+dep,t+w*.18),(x+w+dep,sh+12),(x+w,sh+12)],c.slate[1])+poly([(x+w,sh+8),(x+w+dep,sh+12),(x+w+dep,base),(x+w,base)],S)+cuts([(x+w,sh+12),(x+w+dep,sh+12),(x+w+dep,sh+70),(x+w,sh+70)],62,5,1.6,c.ink,.45,.3,1,r)
    if shape=='step':
        k=4; pts=[(x,base)]; 
        for i in range(k): 
            yy=sh-(sh-t-6)*i/(k-1)*.98; pts+=[(x+w*.5*i/k*.86,yy),(x+w*.5*(i+1)/k*.86,yy)]
        full=pts+[(2*m-a,b) for a,b in pts[::-1]]; g+=poly(full,W)
        g+=''.join(rect(a-1.5,b-2.6,w*.5/k*.86+2.4,3,T)+rect(2*m-a-w*.5/k*.86-.9,b-2.6,w*.5/k*.86+2.4,3,T if c.day else c.trimd) for a,b in pts[1::2]); g+=rect(m-w*.08,t-1,w*.16,8,W)+rect(m-w*.08-1.5,t-3.2,w*.16+3,3,T)
    else:
        body=f'M{n(x)} {base}V{n(sh)}H{n(m-q)}V{n(t+7)}H{n(m+q)}V{n(sh)}H{n(x+w)}V{base}Z'
        if shape=='bell': body=f'M{n(x)} {base}V{n(sh)}C{n(x+w*.02)} {n(sh-w*.3)} {n(m-q*1.25)} {n(sh-w*.12)} {n(m-q)} {n(t+9)}H{n(m+q)}C{n(m+q*1.25)} {n(sh-w*.12)} {n(x+w*.98)} {n(sh-w*.3)} {n(x+w)} {n(sh)}V{base}Z'
        if shape=='neck':
            for s in (-1,1): # scrolls beside the neck
                g+=f'<path fill="{T if s<0 or c.day else c.trimd}" d="M{n(m+s*q)} {n(t+12)}C{n(m+s*(q+3))} {n(sh-w*.16)} {n(m+s*(q+w*.12))} {n(sh-w*.17)} {n(m+s*(q+w*.19))} {n(sh-w*.17)} {n(m+s*(w*.5+1))} {n(sh-w*.15)} {n(m+s*(w*.5+1))} {n(sh)} {n(m+s*w*.46)} {n(sh)}H{n(m+s*q)}Z"/><circle cx="{n(m+s*(q+w*.17))}" cy="{n(sh-w*.085)}" r="{n(w*.045)}" fill="{W}"/>'
        g+=f'<path fill="{W}" d="{body}"/>'
        if shape=='bell': g+=line(f'M{n(x+1)} {n(sh)}C{n(x+w*.02)} {n(sh-w*.3)} {n(m-q*1.25)} {n(sh-w*.12)} {n(m-q)} {n(t+9)}',T,2.6)+line(f'M{n(x+w-1)} {n(sh)}C{n(x+w*.98)} {n(sh-w*.3)} {n(m+q*1.25)} {n(sh-w*.12)} {n(m+q)} {n(t+9)}',T if c.day else c.trimd,2.6)
        g+=f'<path fill="{T}" d="M{n(m-q-3)} {n(t+8)}h{n(2*q+6)}v-3h{n(-2*q-6)}ZM{n(m-q-1)} {n(t+5)}Q{n(m)} {n(t-w*.16)} {n(m+q+1)} {n(t+5)}Z"/>'
        g+=rect(x-1.5,sh-1.4,w*.5-q+.5,2.8,T)+rect(m+q+1,sh-1.4,w*.5-q+.5,2.8,T if c.day else c.trimd)
    if wall in (2,4): g+=bricks(x+2,sh+4,w-3,base-sh-4,S,.75,r,.012)
    g+=cuts([(x,sh+3),(x+w*.26,sh+3),(x+w*.26,base),(x,base)],0,11,1.6,c.cut,.3 if not c.day else .55,.3,.9,r)+cuts([(x+w*.74,sh+3),(x+w,sh+3),(x+w,base),(x+w*.74,base)],0,6.5,1.6,S,.9,.3,1,r,1)
    # hoisting beam and hatch, as these houses have
    g+=window(m-win[0]*.45,t+18,win[0]*.9,win[1]*.95,c,r,lit,arch=1,cross=(2,2))+rect(m-1.4,t+10.6,2.8,3.4,c.ink)
    y=sh+9
    for _ in range(rows):
        if y+win[1]>FLOOR[0]: break
        for f in (.25,.75): g+=window(x+w*f-win[0]/2,y,win[0],win[1],c,r,lit)
        y+=win[1]+14
    return g
