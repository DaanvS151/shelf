from kit import *
UP=((-1.5,-2.5,.17),(-3,-6,.1))          # the shadow a standing sheet throws on the one behind it
def sheet(role,pts,H,shade=None,edge=2.2,extra=None):
    """a sheet that stands: a smooth upper edge from left to right; its foot is out of sight"""
    F=Fig(); d=P([(pts[0][0],H+20,'c'),(*pts[0][:2],'c')]+list(pts[1:-1])+[(*pts[-1][:2],'c'),(pts[-1][0],H+20,'c')]); F.f(role,d)
    if extra: extra(F)
    return Sheet(F,edge)
class Sheet:
    def __init__(s,F,edge): s.F,s.edge=F,edge
    def svg(s,c,ident='',**k): return s.F.svg(c,ident=ident,edge=s.edge,sh=UP)
def slits(xs,f,l=10,lean=.5,role='slit',w=1.5,o=.8):
    """short cuts down a slope, as in the portraits"""
    d=''.join(f'M{n(x)} {n(f(x)+dy)}l{n(-lean*l*k)} {n(l*k)}' for x,dy,k in xs); return role,w,d,o
def waves(role,x0,x1,y,H,p=54,a=7,ph=0,curl=None,seed=0,cuts=None):
    """a row of waves: every crest leans over a little to the right"""
    r=random.Random(seed); F=Fig(); x=x0-ph; top=f'M{n(x-110)} {H+20}C{n(x-60)} {H+4} {n(x-40)} {n(y)} {n(x)} {n(y)}'; crest=[]
    while x<x1+p:
        q=p*r.uniform(.88,1.12); h=a*r.uniform(.8,1.2)
        top+=f'C{n(x+q*.28)} {n(y+h*.1)} {n(x+q*.38)} {n(y-h)} {n(x+q*.62)} {n(y-h)}C{n(x+q*.82)} {n(y-h)} {n(x+q*.78)} {n(y+h*.05)} {n(x+q)} {n(y)}'; crest.append((x,q,h)); x+=q
    F.f(role,top+f'C{n(x+40)} {n(y)} {n(x+60)} {H+4} {n(x+110)} {H+20}Z')
    if curl:
        d='';
        for i,(cx,q,h) in enumerate(crest):
            if x0-p<cx<x1:
                d+=f'M{n(cx+q*.3)} {n(y+h*1.0)}C{n(cx+q*.42)} {n(y-h*.1)} {n(cx+q*.62)} {n(y-h*.25)} {n(cx+q*.68)} {n(y+h*.35)}'
                if i%2: d+=f'M{n(cx+q*.02)} {n(y+h*1.7)}q{n(q*.14)} {n(-h*.5)} {n(q*.28)} 0'
        F.l(curl,1.6,d,o=.8)
    return Sheet(F,2)
def peak(x,y,w,h,c,snow=True,ridge=(-.04,.06,-.02),H=300,cuts=True):
    """a folded mountain: a light side and a dark one, a cap, and cuts on the dark side"""
    F=Fig(); L,R=x-w*.52,x+w*.48; k=lambda s,t:(x+s*(w*.5)*t**1.12,y-h*(1-t))
    left=[k(-1,t) for t in (.2,.45,.72)]; right=[k(1,t) for t in (.18,.45,.74)]
    left=[(left[0][0]+w*.012,left[0][1]),(left[1][0]-w*.025,left[1][1]),left[2]]; right=[(right[0][0]+w*.02,right[0][1]),(right[1][0]-w*.02,right[1][1]),right[2]]
    out=[(L,y,'c')]+left[::-1]+[(x-w*.02,y-h),(x+w*.03,y-h*.985)]+right+[(R,y,'c')]
    F.f(c,P(out)); mid=[(x+ridge[0]*w,y-h*.72),(x+ridge[1]*w,y-h*.42),(x+ridge[2]*w,y,'c')]
    F.f(c+'d',P([(x,y-h*.99,'c'),(x+w*.03,y-h*.985)]+right+[(R,y,'c')]+[mid[2],mid[1],mid[0]]),sil=False)
    if snow:
        a,b=left[0],right[0]; t=.3; la,rb=k(-1,t),k(1,t)
        F.f('snow',P([(la[0],la[1],'c'),(a[0]-1,a[1]),(x-w*.02,y-h),(x+w*.03,y-h*.985),(b[0]+1,b[1]),(rb[0],rb[1],'c'),(x+w*.09,y-h*.74),(x+w*.05,y-h*.64),(x-w*.02,y-h*.76),(x-w*.07,y-h*.62)]),sil=False)
        F.f('snow2',P([(x,y-h*.99,'c'),(x+w*.03,y-h*.985),(b[0]+1,b[1]),(rb[0],rb[1],'c'),(x+w*.09,y-h*.74),(x+w*.05,y-h*.64),(x-.01*w,y-h*.745)]),sil=False)
    if cuts:
        d=''; r=random.Random(int(x))
        for i in range(int(w/13)):
            t=.42+.5*r.random(); q=k(1,t); xx=x+ridge[1]*w+(q[0]-x-ridge[1]*w)*(.15+.7*r.random()); l=h*.07*(1+r.random()); d+=f'M{n(xx)} {n(q[1])}l{n(l*.42)} {n(l)}'
        F.l(c+'c',1.5,d,o=.7)
        d=''
        for i in range(int(w/30)):
            t=.45+.45*r.random(); q=k(-1,t); xx=x-(x-q[0])*(.3+.6*r.random()); l=h*.06*(1+r.random()); d+=f'M{n(xx)} {n(q[1])}l{n(-l*.45)} {n(l)}'
        F.l(c+'c',1.5,d,o=.35)
    return Sheet(F,2.2)
