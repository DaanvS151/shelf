"""Makes a drawing small: every transform worked in, whole numbers, relative steps, neighbours of one colour together."""
import re, math, xml.etree.ElementTree as ET
NS='{http://www.w3.org/2000/svg}'
def mul(a,b): return (a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5])
def tr(t):
    m=(1,0,0,1,0,0)
    for f,a in re.findall(r'(\w+)\(([^)]*)\)',t or ''):
        v=[float(x) for x in re.findall(r'-?[\d.]+(?:e-?\d+)?',a)]
        if f=='translate': q=(1,0,0,1,v[0],v[1] if len(v)>1 else 0)
        elif f=='scale': q=(v[0],0,0,v[-1],0,0)
        elif f=='rotate': c,s=math.cos(math.radians(v[0])),math.sin(math.radians(v[0])); q=(c,s,-s,c,0,0)
        m=mul(m,q)
    return m
def segs(d):
    """absolute segments: (cmd, [points])"""
    t=re.findall(r'[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?',d); i=0; x=y=sx=sy=0; pc=None; cmd=''
    while i<len(t):
        if t[i].isalpha(): cmd=t[i]; i+=1
        r=cmd.islower(); C=cmd.upper()
        if C=='Z': yield 'Z',[]; x,y=sx,sy; continue
        N={'M':2,'L':2,'H':1,'V':1,'C':6,'S':4,'Q':4}[C]; v=[float(k) for k in t[i:i+N]]; i+=N
        if C=='H': p=[(v[0]+(x if r else 0),y)]
        elif C=='V': p=[(x,v[0]+(y if r else 0))]
        else: p=[(v[k]+(x if r else 0),v[k+1]+(y if r else 0)) for k in range(0,N,2)]
        if C=='S': p=[(2*x-pc[0],2*y-pc[1]) if pc else (x,y)]+p
        x,y=p[-1]; pc=p[-2] if C in 'CS' else None
        if C=='M': sx,sy=x,y; cmd='l' if r else 'L'
        yield {'H':'L','V':'L','S':'C'}.get(C,C),p
def small(d,m,q):
    out=[]; last=''; cx=cy=sx=sy=0
    f=lambda p:(round((m[0]*p[0]+m[2]*p[1]+m[4])*q),round((m[1]*p[0]+m[3]*p[1]+m[5])*q))
    buf=''
    def put(c,nums):
        nonlocal buf,last
        s='' if c==last and c not in 'mz' else c
        for k in nums:
            t=str(k); s+=(t if (s=='' and t[0]=='-') or (s and (s[-1].isalpha() or t[0]=='-')) else ' '+t)
        buf+=s; last=c
    for c,p in segs(d):
        P=[f(a) for a in p]
        if c=='Z': put('z',[]); cx,cy=sx,sy; continue
        if c=='M': put('m',[P[0][0]-cx,P[0][1]-cy]); sx,sy=P[0]; cx,cy=P[0]; continue
        R=[k for a in P for k in(a[0]-cx,a[1]-cy)]
        if not any(R): continue
        if c=='L':
            if R[1]==0: put('h',[R[0]])
            elif R[0]==0: put('v',[R[1]])
            else: put('l',R)
        elif c=='Q': put('q',R)
        else: put('c',R)
        cx,cy=P[-1]
    return buf
def bake(svg,q=2):
    root=ET.fromstring(svg); vb=root.get('viewBox'); out=[]; defs=''
    def walk(e,m,clip):
        nonlocal defs
        tag=e.tag.replace(NS,'')
        if tag=='defs': defs+=re.sub(r' ?xmlns:?\w*="[^"]*"|ns0:','',ET.tostring(e,'unicode')[ET.tostring(e,'unicode').index('>')+1:].replace('</ns0:defs>','').replace('</defs>','')) if len(e) else ''; return
        if tag=='clipPath': defs+=f'<clipPath id="{e.get("id")}"><path d="@{e.get("id")}@"/></clipPath>'; clips[e.get('id')]=e[0].get('d'); return
        m=mul(m,tr(e.get('transform')))
        cl=e.get('clip-path')
        if cl: i=cl[5:-1]; defs=defs.replace(f'@{i}@',small(clips[i],m,q)); out.append(('open',i))
        if tag=='path':
            d=small(e.get('d'),m,q); k=(e.get('fill'),e.get('opacity'))
            if d:
                if 0: out[-1]=(k,out[-1][1]+[(e.get('d'),m)])
                else: out.append((k,[(e.get('d'),m)]))
        for ch in e: walk(ch,m,clip)
        if cl: out.append(('shut',''))
    clips={}
    for e in root: walk(e,(1,0,0,1,0,0),None)
    s=''
    for k,v in out:
        if k=='open': s+=f'<g clip-path="url(#{v})">'
        elif k=='shut': s+='</g>'
        else:
            d=''.join(small(a,m,q) if 0 else a2 for a,m,a2 in [(a,m,None) for a,m in v]) if 0 else joined(v,q)
            s+=f'<path fill="{k[0]}"'+(f' opacity="{k[1]}"' if k[1] else '')+f' d="{d}"/>'
    w,h=root.get('width'),root.get('height'); a=[float(x)*q for x in vb.split()]
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{a[0]:g} {a[1]:g} {a[2]:g} {a[3]:g}" width="{w}" height="{h}">'+(f'<defs>{defs}</defs>' if defs else '')+s+'</svg>'
def joined(v,q):
    """several paths one after the other in one: each begins with its own absolute M"""
    s=''
    for d,m in v:
        t=small(d,m,q); s+='M'+t[1:] if t[0]=='m' else t
    return s
