"""makes a path relative and short; the error does not add up"""
import re
AR={'M':2,'L':2,'H':1,'V':1,'C':6,'S':4,'Q':4,'T':2,'A':7,'Z':0}
def fmt(v,p):
    s=f'{v:.{p}f}'
    if '.' in s: s=s.rstrip('0').rstrip('.')
    if s in('-0',''): s='0'
    if s.startswith('0.'): s=s[1:]
    if s.startswith('-0.'): s='-'+s[2:]
    return s
def mini(d,p=1,coarse=False):
    tok=re.findall(r'[a-zA-Z]|-?(?:\d*\.\d+|\d+)',d); i=0; x=y=sx=sy=0.; ax=ay=0.; out=[]; cmd=None; last=None
    G={'C':1,'Q':.5,'M':.5,'L':.5} if coarse else {'C':.5,'Q':.2,'M':.2,'L':.2}; big=max((abs(float(v)) for v in tok if not v.isalpha()),default=0)>14
    R=lambda v:round(v,p)
    while i<len(tok):
        if tok[i].isalpha(): cmd=tok[i]; i+=1; first=True
        else: first=False
        u=cmd.upper(); rel=cmd.islower(); k=AR[u]
        if u=='Z': out.append(('z',[])); x,y=sx,sy; ax,ay=asx,asy; last='z'; continue
        
        try: a=[float(v) for v in tok[i:i+k]]; i+=k
        except ValueError: raise SystemExit(f'bad path: {d[:300]} at {tok[max(0,i-6):i+k]}')
        if u=='A':
            ex,ey=(x+a[5],y+a[6]) if rel else (a[5],a[6]); out.append(('a',[a[0],a[1],a[2],a[3],a[4],R(ex-ax),R(ey-ay)])); x,y=ex,ey; ax+=R(ex-ax); ay+=R(ey-ay); continue
        if u=='H': a=[a[0]+(x if rel else 0),y]; u='L'
        elif u=='V': a=[x,a[0]+(y if rel else 0)]; u='L'
        elif rel: a=[v+(x if j%2==0 else y) for j,v in enumerate(a)]
        if u=='M' and not first: u='L'
        g=G.get(u,.1) if big else (.2 if coarse else .1); q=[R(round((v-(ax if j%2==0 else ay))/g)*g) for j,v in enumerate(a)]
        if u=='M':
            sx,sy=a[0],a[1]
        x,y=a[-2],a[-1]; ax+=q[-2]; ay+=q[-1]
        if u=='M': asx,asy=ax,ay; cmd='l' if rel else 'L'
        if u=='L' and q[0]==0 and q[1]==0: continue
        if u=='L' and q[1]==0: out.append(('h',[q[0]]))
        elif u=='L' and q[0]==0: out.append(('v',[q[1]]))
        else: out.append((u.lower(),q))
    s='';prev=None
    for c,a in out:
        nums=''
        for v in a:
            t=fmt(v,p)
            if nums and t[0]!='-' and not(t[0]=='.' and '.' in nums.split('-')[-1].split(' ')[-1]): nums+=' '
            nums+=t
        if c==prev and c not in 'mz': s+=(nums if nums[0]=='-' else ' '+nums)
        else: s+=c+nums
        prev=c
    return s
if __name__=='__main__': print(mini('M-3-6C-2 2-3 10-8 20L-5 18-3 22C2 12 2 4 1-6Z'))
