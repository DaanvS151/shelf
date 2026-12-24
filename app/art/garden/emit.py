"""one file that is day by itself and night when it is asked for as file.svg#n: the colours are variables, set on the outer group"""
import re,gzip
import palette,figs
from kit import *
from mini import mini
OUT='../../src/styles/looks/garden/'
def shrink(s,p=1,coarse=False): return re.sub(r' d="([^"]+)"',lambda m:f' d="{mini(m[1],p,coarse)}"',s)
class Pic:
    def __init__(s,w,h): s.w,s.h=w,h; s.defs={}; s.out=[]; s.n=0
    def sym(s,name):
        if name not in s.defs:
            fn=figs.ALL[name]; f,box=fn(0); s.defs[name]=(chr(97+len(s.defs)%26)+str(len(s.defs)),shrink(f.body(),1,name not in('sunbird','catsit','chick','snail','tortoise','lamp','seedling','guinea','chameleon','hedgehog','frog')),f.cmds())
        return s.defs[name]
    def put(s,name,x,y,sc=1,r=0,flip=False,cls=''):
        i,_,k=s.sym(name); s.n+=k; u=use(i,x,y,sc,r,flip); s.out.append(u.replace('<use',f'<use class="{cls}"') if cls else u); return s
    def fig(s,f): s.out.append(f.body()); s.n+=f.cmds(); return s
    def raw(s,x): s.out.append(x); return s
    def save(s,fn,wrap=False,pal=None,extra=''):
        body=''.join(s.out); defs=''.join(f'<g id="{i}">{b}</g>' for i,b,_ in s.defs.values())
        used=sorted(set(re.findall(r'class="(\w+)"',defs+body))); used=[c for c in used if c in palette.C]
        # classes with the same colours fall together
        look={}; name={}
        for c in used:
            k=(palette.C[c],palette.KEY.get(c)); look.setdefault(k,c); name[c]=look[k]
        ids={c:'_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'[j%53]+('' if j<53 else str(j//53)) for j,c in enumerate(look.values())}
        rn=lambda t:re.sub(r'class="(\w+)"',lambda m:f'class="{ids[name[m[1]]]}"' if m[1] in name else m[0],t)
        rules='';V=['','']
        for (col,key),c in look.items():
            a=ids[c]
            if col[0]==col[1]: rules+=f'.{a}{{fill:{col[0]}'
            else: rules+=f'.{a}{{fill:var(--{a})'; V[0]+=f'--{a}:{col[0]};'; V[1]+=f'--{a}:{col[1]};'
            if key: rules+=f';stroke:var(--{a}k)'; V[0]+=f'--{a}k:{key[0]};'; V[1]+=f'--{a}k:{key[1]};'
            rules+='}'
        st=f'<style>#n{{stroke-linejoin:round;stroke-width:1.1;--dy:inline;--nt:none;{V[0]}}}#n:target{{--dy:none;--nt:inline;{V[1]}}}.dy{{display:var(--dy)}}.nt{{display:var(--nt)}}{rules}{extra}</style>'
        svg=f'<svg xmlns="http://www.w3.org/2000/svg" width="{s.w}" height="{s.h}" viewBox="0 0 {s.w} {s.h}">{st}<defs>{rn(defs)}</defs><g id="n">{rn(body)}</g></svg>'
        svg=re.sub(r'(<defs>.*?</defs>)|( d="[^"]+")',lambda m:m[1] or shrink(m[2]),svg,flags=re.S); open(OUT+fn,'w').write(svg)
        print(fn,'drawn commands',s.n,'raw',len(svg),'gz',len(gzip.compress(svg.encode(),9))); return svg
