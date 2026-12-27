"""From the outlines: a straight picture of every spine, its true size, and a tidy place on its shelf."""
from work import HERE,REPO,WORK
import json,cv2,numpy as np,pickle,hashlib,sys,os,copy as cp
import out,packs
from polish import polish
from cut import good
lib=json.load(open(os.environ.get('LIB',WORK+'/base/data/library.json')))
C={c['id']:c for c in lib['copies']};W={w['id']:w for w in lib['works']};SH={s['label']:s for u in lib['units'] for s in u['compartments']}
def title(i): return W[C[i['copy']]['work']]['title'] if i.get('copy') else '(no name)'
def pt(h,q): return cv2.perspectiveTransform(np.float32([q]),np.float64(h))[0]
def length(q): a,b,c,d=q;return (np.linalg.norm(b-a)+np.linalg.norm(c-d))/2,(np.linalg.norm(d-a)+np.linalg.norm(c-b))/2
_I={};OLDART={}
def photo(k):
    if k not in _I:
        if len(_I)>6: _I.clear()
        _I[k]=cv2.imread(out.P[k])
    return _I[k]
def crop(ph,q,longest=1150,heal=None):
    src=photo(ph)
    for P,off in heal or []: # what stands in front of the spine there
        m=np.zeros(src.shape[:2],np.float32);cv2.fillPoly(m,[P.round().astype(np.int32)],1.0)
        if isinstance(off,str) and off=='paint':
            x,y,w_,h_=cv2.boundingRect(P.round().astype(np.int32));x0,y0=max(0,x-40),max(0,y-40);z=np.s_[y0:y+h_+40,x0:x+w_+40];src=src.copy();src[z]=cv2.inpaint(src[z],(cv2.dilate(m[z],np.ones((5,5)))>0).astype(np.uint8),7,cv2.INPAINT_TELEA);continue
        if isinstance(off,str): # each row goes on to the left as it is at the edge
            src=src.copy()
            for y in range(max(0,int(P[:,1].min())),min(src.shape[0],int(P[:,1].max()))):
                c=np.nonzero(m[y]>0)[0]
                if len(c) and off.startswith('mirror'):
                    k_=int(float(off[6:])*2576/1900);d=np.arange(1,c[-1]-c[0]+2);d=np.abs((d+k_)%(2*k_)-k_);d=np.where(d==0,1,d);src[y,c[-1]+1-np.arange(1,c[-1]-c[0]+2)]=src[y,np.minimum(c[-1]+3+d,src.shape[1]-1)];continue
                if len(c): src[y,c[0]:c[-1]+1]=np.median(src[y,c[-1]+3:c[-1]+12],0)
            continue
        m=cv2.GaussianBlur(m,(0,0),2)[...,None];M=np.float32([[1,0,-off[0]],[0,1,-off[1]]]);sh=cv2.warpAffine(src,M,src.shape[1::-1],borderMode=cv2.BORDER_REPLICATE);src=(src*(1-m)+sh*m).astype(np.uint8)
    w,h=length(q);z=min(1.0,longest/max(w,h));wh=(max(4,round(w*z)),max(4,round(h*z)))
    m=cv2.getPerspectiveTransform(np.float32(q),np.float32([[0,0],[wh[0],0],[wh[0],wh[1]],[0,wh[1]]]))
    return cv2.warpPerspective(src,m,wh,flags=cv2.INTER_AREA if z<1 else cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
def padded(c,flat,side,share,one=False):
    """What the photo doesn't show of a spine goes on in the colour of its own edge. No letters are made up."""
    a=c if flat else c.transpose(1,0,2);a=a if side in 'LT' else a[:,::-1];h,w=a.shape[:2];n=int(w*share/(1-share));k=max(3,w//60)
    e=np.median(a[:,:k*2],1,keepdims=True).astype(np.float32)
    if one: e[:]=np.median(a[:,:int(w*.35)].reshape(-1,3),0)
    e=cv2.GaussianBlur(np.repeat(e,8,1),(0,0),max(1,h/14))[:,:1]
    g=np.repeat(e,n,1)+cv2.GaussianBlur(np.random.default_rng(1).normal(0,9,(h,n,1)).astype(np.float32),(0,0),1.2)[...,None];t=np.linspace(0,1,k)[None,:,None];a=a.copy()
    a[:,:k]=(e*(1-t)+a[:,:k]*t).astype(np.uint8);a=np.hstack([np.clip(g,0,255).astype(np.uint8),a]);a=a if side in 'LT' else a[:,::-1];return (a if flat else a.transpose(1,0,2)).copy()
def fill(low,spec,mm):
    """The photo cuts this spine off at the top; another photo of the same spine has that part."""
    ph,_,q=spec.split('/',2);q=out.snap(ph,np.float32([[float(v) for v in x.split(',')] for x in q.split('/')])*out.Z);up=crop(ph,q);far=(pt(good[ph][0],q)[:2].mean(0)-mm[:2].mean(0));guess=float(-far[1]/length(mm)[1]*low.shape[0])
    w=low.shape[1];up=cv2.resize(up,(w,round(up.shape[0]*w/up.shape[1])),interpolation=cv2.INTER_CUBIC);g=lambda x:cv2.GaussianBlur(cv2.cvtColor(x,6).astype(np.float32),(0,0),1.5)
    m=int(w*.06);best=(-9,)
    for z in np.linspace(.88,1.12,25): # the two aren't measured alike: stretch until the overlap matches
        u=cv2.resize(up,(w,round(up.shape[0]*z)),interpolation=3)
        for share in (.10,.16):
            t=low[int(.02*low.shape[0]):int((.02+share)*low.shape[0]),m:w-m]
            if t.shape[0]>=u.shape[0]-4: continue
            a=g(u);b=g(t);r=cv2.matchTemplate(a,b,cv2.TM_CCOEFF_NORMED)[:,0];y=np.arange(len(r))-int(.02*low.shape[0]);r=r-.25*np.clip(np.abs(y-guess)/low.shape[0]-.02,0,None)/.05;l=(0,int(r.argmax()));v=float(r.max())
            if v>best[0]: best=(v,l[1]-int(.02*low.shape[0]),u)
    v,y,u=best;y=max(y,0);k=min(40,u.shape[0]-y,low.shape[0]);a=u[:y+k].astype(np.float32);b=low.astype(np.float32);gain=(b[:k].mean((0,1))+1)/(a[y:y+k].mean((0,1))+1);a*=gain
    t=np.linspace(0,1,k)[:,None,None];o=np.vstack([a[:y],a[y:y+k]*(1-t)+b[:k]*t,b[k:]]);print('   filled %.2f'%v,y,round(guess),low.shape[0]);return np.clip(o,0,255).astype(np.uint8),(y+low.shape[0])/low.shape[0]
def webp(im,q=80): return cv2.imencode('.webp',im,[cv2.IMWRITE_WEBP_QUALITY,q])[1].tobytes()
def colour(im):
    h,w=im.shape[:2];m=im[int(h*.08):int(h*.92)+1,int(w*.08):int(w*.92)+1].reshape(-1,3).astype(np.float32);v=np.median(m,0)*.5+m.mean(0)*.5
    return '#%02x%02x%02x'%tuple(int(round(x)) for x in v[::-1])
def corners(b):
    """The four corners round the middle of the book, y downwards."""
    a=np.radians(b['lean']);c,s=np.cos(a),np.sin(a);w,h=b['w']/2,b['h']/2
    return np.array([[x*c-y*s,x*s+y*c] for x,y in((-w,-h),(w,-h),(w,h),(-w,h))])
def side(P,ys,right):
    """How far the shape reaches at each height, to the right or to the left."""
    out=np.full(len(ys),-1e9 if right else 1e9)
    for n in range(4):
        (x0,y0),(x1,y1)=P[n],P[(n+1)%4]
        if y0>y1: x0,y0,x1,y1=x1,y1,x0,y0
        k=(ys>=y0-1e-6)&(ys<=y1+1e-6);t=(ys-y0)/(y1-y0) if y1-y0>1e-6 else np.zeros(len(ys));v=x0+(x1-x0)*t
        if y1-y0<=1e-6: v=np.full(len(ys),max(x0,x1) if right else min(x0,x1))
        out=np.where(k,np.maximum(out,v) if right else np.minimum(out,v),out)
    return out
def place(shelf,L,scale=1.0):
    """L: dicts with flat, T, H, lean, cx, top, low (mm). Every book rests on what is under it, none runs into the next."""
    xs=[p[0] for p in shelf['polygon']];ys=[p[1] for p in shelf['polygon']];x0,x1,floor=min(xs)+1.5,max(xs)-1.5,max(ys);ceil=min(ys)
    if any(b.get('at') is not None for b in L): # a shelf that I laid out by hand
        for b in L:
            b['w'],b['h']=(b['H'],b['T']) if b['flat'] else (b['T'],b['H']);P=corners(b);b['bw'],b['bh']=np.ptp(P[:,0]),np.ptp(P[:,1]);b['cx']=b['at'] if b.get('at') is not None else b['cx'];b['on']=None;b['base']=floor-b.get('up',0);b['top_']=b['base']-b['bh']
        shelf['room_']=min(b['top_'] for b in L)-ceil;return 1.0
    M=[b['cx'] for b in L];mid=float(np.mean(M)) if L else 0;f=1.0
    T0=[(b['T'],b['H']) for b in L]
    over=lambda a,b:min(a['cx']+a['bw']/2,b['cx']+b['bw']/2)-max(a['cx']-a['bw']/2,b['cx']-b['bw']/2)
    for turn in range(70):
        for b,m,(t,h) in zip(L,M,T0):
            c=b.get('cap',1);b['T'],b['H']=t*f*c,h*f*c;b['cx']=mid+(m-mid)*f if f<1 else m
            b['w'],b['h']=(b['H'],b['T']) if b['flat'] else (b['T'],b['H']);P=corners(b);b['bw'],b['bh']=np.ptp(P[:,0]),np.ptp(P[:,1])
        done=[]
        for b in sorted(L,key=lambda b:-b['low']):
            under=[o for o in done if over(b,o)>.35*min(b['bw'],o['bw']) and o['cy']>b['cy'] and o['low']>b['low']-6]
            up=[o for o in under if (b['flat'] or b['low']<floor-45 or (o['flat'] and b['low']<floor-6 and over(b,o)>.6*b['bw'] and b['low']<o['mt']+.6*(o['low']-o['mt']))) and b['low']<o['mt']+(28 if o['flat'] else 18) and not (b['flat'] and not o['flat'] and b['low']>floor-90)]
            if 'over' in b['opt']: up=[o for o in done if over(b,o)>8]
            b['on']=min(up,key=lambda o:o['top_']) if up else None;b['base']=b['on']['top_'] if up else floor
            b['top_']=b['base']-b['bh'];b['my']=b['base']-b['bh']/2;done.append(b)
        tall=[b for b in done if b['top_']<ceil+2.5 and not b['flat'] and b.get('cap',1)>.72]
        if tall: # nothing goes through the shelf above
            for b in tall: b['cap']=b.get('cap',1)*min(.995,(b['base']-ceil-2.9)/b['bh'])
            continue
        if min(b['top_'] for b in done)<ceil+1.5 and f>.9: f*=.99;continue
        root=lambda b:b if b['on'] is None or not b['on']['flat'] else root(b['on'])
        piles={}
        for b in L:
            if b['flat']: piles.setdefault(id(root(b)),[]).append(b)
        for c in piles.values(): # a pile is tidied a little
            m=float(np.median([b['cx'] for b in c]))
            for b in c: b['cx']=m+float(np.clip((b['cx']-m)*.6,-9,9))
        want=np.array([b['cx'] for b in L]);x=want.copy();lo=np.array([x0+b['bw']/2 for b in L]);hi=np.array([x1-b['bw']/2 for b in L]);pairs=[]
        o=sorted(range(len(L)),key=lambda n:L[n]['cx'])
        for u,i in enumerate(o):
            for j in o[u+1:]:
                a,b=L[i],L[j];t,l=max(a['top_'],b['top_'])+.7,min(a['base'],b['base'])-.7
                if l-t<1: continue
                q=np.linspace(t,l,24);d=float((side(corners(a),q-a['my'],True)-side(corners(b),q-b['my'],False)).max())+.4
                if d>-1e8 and x[j]-x[i]<d+60: pairs.append((i,j,d))
        for i,b in enumerate(L):
            if b['flat'] and b['on'] is not None and b['on']['flat']:
                j=next(n for n,o_ in enumerate(L) if o_ is b['on']);d=want[i]-want[j];pairs+=[(j,i,d-1.5),(i,j,-d-1.5)]
        wt=np.array([1/(b['T']*b['H']) for b in L]);wt/=wt.mean();wt=np.clip(wt,.3,3)
        for k in range(1500):
            if k<900: x+=.03*(want-x)*(1-k/900)
            bad=0
            for i,j,d in pairs:
                g=d-(x[j]-x[i])
                if g>0: s=wt[i]+wt[j];x[i]-=g*wt[i]/s;x[j]+=g*wt[j]/s;bad=max(bad,g)
            bad=max(bad,(lo-x).max(),(x-hi).max());x=np.clip(x,lo,np.maximum(lo,hi))
            if k>=900 and bad<.15: break
        if bad<.5: break
        f*=.99
    for b,v in zip(L,x): b['moved']=v-b['cx'];b['cx']=float(v)
    if os.environ.get('DBG'):
        for b in L: print('    ',b['n'],'F' if b['flat'] else 'S','%.0fx%.0f'%(b['T'],b['H']),'x %.0f-%.0f'%(b['cx']-b['bw']/2,b['cx']+b['bw']/2),'moved %.0f'%b['moved'],'y %.0f-%.0f'%(b['mt'],b['low']),'lean %.1f'%b['lean'],'on',b['on'] and b['on']['n'],'| base %.0f'%b['base'])
        print('     shelf %.0f-%.0f floor %.0f ceiling %.0f'%(x0,x1,floor,ceil))
    hi=min([b['top_'] for b in L]);shelf['room_']=hi-ceil
    return f
def B2(O,lab,n): ph,q,opt=O[(lab,n)];return ph,(q if 'as-is' in opt else out.snap(ph,q)),opt
def run(labels=None,log=True):
    O=out.outlines();pics={};shelves={}
    for (lab,n),(ph,q,opt) in O.items():
        if labels and lab not in labels: continue
        shelves.setdefault(lab,{})[n]=(ph,q if 'as-is' in opt or len(q)==0 else out.snap(ph,q),opt)
    for lab,B in shelves.items():
        its={i['order']:i for i in lib['items'] if i['where']['label']==lab and i['kind']=='book'};L=[];pr={}
        for i in sorted([i for i in lib['items'] if i['where']['label']==lab and i['kind']=='prop' and i['label'] not in('Pen','Keys','Dark wooden box') and 'hess' not in i['label']],key=lambda i:i['box'][0]): k=len([1 for z in pr if z.startswith('*'+i['label'].replace(' ','_'))]);pr['*'+i['label'].replace(' ','_')+':'+str(k)]=i
        miss=set(its)-set(B)
        missb=set(miss);its.update(pr);miss|=set(pr)-set(B)
        if missb: print(lab,'without an outline',[(n,title(its[n])) for n in sorted(missb)])
        for n,(ph,q,opt) in B.items():
            i=its[n]
            if len(q)==0: # by hand: place and size, its own old picture
                g={o.split('=')[0]:float(o.split('=')[1]) for o in opt if '=' in o};L.append(dict(i=i,n=n,flat='lies' in opt,T=g['T'],H=g['H'],lean=g.get('lean',0.),cx=g['at'],cy=0.,low=0.,mt=0.,name=i['image'],col=i['colour'],ph='',opt=['art'],prop=i['kind']=='prop' or bool(i.get('front'))));continue
            if 'where' in opt: # only its place; it keeps its own picture
                mm=pt(good[ph][0],q);w,h=length(mm);L.append(dict(i=i,n=n,flat=False,T=w,H=h,lean=0.,cx=float(mm[:,0].mean()),cy=float(mm[:,1].mean()),low=float(mm[:,1].max()),mt=float(mm[:,1].min()),name=i['image'],col=i['colour'],ph='',opt=opt,prop=1));continue
            mm=pt(good[ph][0],q);w,h=length(mm);w0_,h0_=w,h;pl=next((o for o in opt if isinstance(o,str) and o.startswith('place=')),None)
            if pl: P3,*q3=pl[6:].split('/');mm=pt(good[P3][0],np.float32([[float(v) for v in x.split(',')] for x in q3])*out.Z);w,h=length(mm)
            flat=w>h if 'stands' not in opt and 'lies' not in opt else 'lies' in opt
            c=crop(ph,q,heal=[o[1:] for o in opt if o[0]=='heal=']);opt=[o for o in opt if o[0]!='heal=']
            for o in opt:
                if o.startswith('top='): # the first part of the same series' spine, from another volume
                    k,share=o[4:].split(',');k,m_=k.split(':');P2,q2,_=B2(O,k,int(m_));t=crop(P2,q2);share=float(share);r_=w>h
                    if r_: c=c.transpose(1,0,2)
                    if t.shape[1]>t.shape[0]: t=t.transpose(1,0,2)
                    n_=int(c.shape[0]*share);t=t[:int(t.shape[0]*share)];t=cv2.resize(t,(c.shape[1],n_),interpolation=cv2.INTER_CUBIC).astype(np.float32);b_=c[:n_].astype(np.float32);j_=max(4,n_//5);t*=float(np.clip((np.median(b_[-j_:])+4)/(np.median(t[-j_:])+4),.7,1.4));a_=np.clip((n_-np.arange(n_))/14.,0,1)[:,None,None];c=c.copy();c[:n_]=np.clip(t*a_+b_*(1-a_),0,255)
                    if r_: c=c.transpose(1,0,2).copy()
            if 'turn' in opt: c=cv2.rotate(c,cv2.ROTATE_90_COUNTERCLOCKWISE)
            for o in opt:
                if o.startswith('as='): # its own picture is spoilt by the flash; this is another copy of the same edition
                    k,m=o[3:].split(':');P2,q2,_=B2(O,k,int(m));c=crop(P2,q2)
            more=1.
            for o in opt:
                if o.startswith('fill='): c,more=fill(c,o[5:],mm)
            c=polish(c)
            for o in opt:
                if o.startswith('pad='): sd,sh=o[4:].split(',')[:2];c=padded(c,flat,sd,float(sh),o.endswith(',m'))
            v=webp(c);name='spines/'+hashlib.sha256(v).hexdigest()[:24]+'.webp';pics[name]=v
            if more>1: mm=mm.copy();mm[0]+=(mm[0]-mm[3])*(more-1);mm[1]+=(mm[1]-mm[2])*(more-1);w,h=length(mm)
            axis=((mm[1]-mm[0])+(mm[2]-mm[3])) if flat else ((mm[2]-mm[1])+(mm[3]-mm[0]))
            ang=np.degrees(np.arctan2(axis[1],axis[0])) if flat else np.degrees(np.arctan2(-axis[0],axis[1]))
            lean=float(ang) if abs(ang)>(8 if flat else 3.5) else 0.
            for o in opt:
                if o.startswith('lean='): lean=float(o[5:])
                if o.startswith('T='): w,h=(w,float(o[2:])) if flat else (float(o[2:]),h)
                if o.startswith('H='): w,h=(float(o[2:]),h) if flat else (w,float(o[2:]))
            cx=float(mm[:,0].mean())
            if 'turn' in opt: flat=True;w,h=h,w;lean=0.
            for o in opt:
                if o.startswith('pad=') and flat: cx+=(-1 if o[4]=='L' else 1)*(w-length(mm)[0])/2
            if 'turn' in opt: b=i['box'];mm=np.float32([[b[0],b[1]],[b[2],b[1]],[b[2],b[3]],[b[0],b[3]]]);cx=float(mm[:,0].mean())
            L.append(dict(i=i,n=n,flat=flat,T=min(w,h) if flat else w,H=max(w,h) if flat else h,lean=lean,cx=cx,cy=float(mm[:,1].mean()),low=float(mm[:,1].max()),mt=float(mm[:,1].min()),name=name,col=colour(c),ph=ph,opt=opt))
        for n in sorted(miss,key=str): # nothing better in tonight's photos: its old picture and place
            i=its[n];b=i['box'];fl=bool(i.get('flat'));T,H=i.get('size') or ((b[3]-b[1],b[2]-b[0]) if fl else (b[2]-b[0],b[3]-b[1]))
            L.append(dict(i=i,n=n,flat=fl,T=T,H=H,lean=float(i.get('lean') or 0),cx=(b[0]+b[2])/2,cy=(b[1]+b[3])/2,low=b[3],mt=b[1],name=i.get('image'),col=i.get('colour'),ph='',opt=['art'],prop=i['kind']=='prop'))
        for b in L:
            for o in B.get(b['n'],(0,0,[]))[2]:
                if o[:3] in('at=','up='): b[o[:2]]=float(o[3:])
        f=place(SH[lab],L)
        if log: print(lab,len(L),'books, squeezed %.3f'%f if f<1 else 'books','ROOM ABOVE %.0f'%SH[lab]['room_'] if SH[lab]['room_']<3 else '');SH[lab].pop('room_')
        for b in L:
            i=b['i'];cy=b['base']-b['bh']/2;i['box']=[round(float(v),1) for v in (b['cx']-b['bw']/2,cy-b['bh']/2,b['cx']+b['bw']/2,cy+b['bh']/2)]
            if b.get('prop'): continue
            i['size']=[round(float(b['T']),1),round(float(b['H']),1)]
            for k in('far','cut','lean','flat'): i.pop(k,None)
            if b['flat']: i['flat']=True
            if b['lean']: i['lean']=round(b['lean'],1)
            i['image']=b['name'];i['colour']=b['col']
            if i.get('copy') and b['ph']:
                C[i['copy']]['spine']=b['name']
                if 'art' not in b['opt'] and C[i['copy']].get('art'): OLDART[i['copy']]=C[i['copy']].pop('art')
            if log and len(sys.argv)>1: print('  ',b['n'],title(i)[:32],'T %.0f H %.0f'%(b['T'],b['H']),'flat' if b['flat'] else '','lean %.1f'%b['lean'] if b['lean'] else '',[round(v) for v in i['box']])
    return shelves,pics
if __name__=='__main__':
    S,p=run(sys.argv[1:]);pickle.dump(p,open('state/pics.pkl','wb'));json.dump(lib,open('state/lib.json','w'),default=float,ensure_ascii=False,separators=(',',':'))
    from cut import sheet
    s,f=packs.load();rows=[]
    for lab in S:
        for i in sorted([i for i in lib['items'] if i['where']['label']==lab and i['kind']=='book'],key=lambda i:i['order']):
            a=C.get(i.get('copy'),{}).get('art')
            if a and i['image'] in p and a['spine'] in f: rows.append((f"{lab} {i['order']} {title(i)}",packs.dec(f[a['spine']][0]),packs.dec(p[i['image']])))
    if rows: sheet(rows,'state/art.jpg')
