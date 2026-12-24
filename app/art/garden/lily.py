"""the lily pad under the page you are on: seen a little from above, one V out of its rim, veins that stay clear of the sign on it.
It is small enough to stand in garden.css itself: this puts it there."""
import math,re
CSS='../../src/styles/looks/garden.css'
def pad(top,rim,vein):
    X,Y,A,B=32,19.5,30,17.5; p=lambda a,k=1:f'{X+A*k*math.cos(math.radians(a)):.1f} {Y-B*k*math.sin(math.radians(a)):.1f}'
    d=f'M{p(54)}A{A} {B} 0 1 0 {p(20)}L45.500 11.500Z'
    v=''.join(f'M{p(a,.54)}L{p(a,.90)}' for a in(84,116,148,180,212,244,276,308,340))
    s=f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 41'><g stroke-width='2' stroke-linejoin='round'><path transform='translate(0 2.500)' fill='{rim}' stroke='{rim}' d='{d}'/><path fill='{top}' stroke='{top}' d='{d}'/></g><path fill='none' stroke='{vein}' stroke-width='1.200' stroke-linecap='round' d='{v}'/></svg>"
    return 'url("data:image/svg+xml,'+s.replace('00\'','\'').replace('.500','.5').replace('<','%3C').replace('>','%3E').replace('#','%23')+'")'
s=open(CSS).read()
for name,c in(('lily',('#b2d892','#6fa35f','#86b56c')),('lily-night',('#8ccf97','#4a9566','#63ad7a'))): s=re.sub(rf'--{name}: url\([^\n]*\);',lambda m:f'--{name}: {pad(*c)};',s)
open(CSS,'w').write(s)
