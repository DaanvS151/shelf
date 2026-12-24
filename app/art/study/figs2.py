"""Second hand: the figures drawn anew. Everything stands on y=0 unless said otherwise."""
from canal import *
def spline(ps,k=5):
    """points on a smooth line through ps; every p has a width as well"""
    out=[]; q=[ps[0]]+list(ps)+[ps[-1]]
    for i in range(1,len(q)-2):
        a,b,c_,d=q[i-1],q[i],q[i+1],q[i+2]
        for j in range(k):
            t=j/k; out.append(tuple(.5*(2*b[m]+(c_[m]-a[m])*t+(2*a[m]-5*b[m]+4*c_[m]-d[m])*t*t+(3*b[m]-a[m]-3*c_[m]+d[m])*t**3) for m in range(3)))
    return out+[tuple(ps[-1])]
def limb(ps,k=5,close=True):
    """a stroke that swells and thins: legs, tails, boughs, smoke"""
    s=spline(ps,k); L=[];R=[]
    for i,(x,y,w) in enumerate(s):
        a=s[max(0,i-1)]; b=s[min(len(s)-1,i+1)]; dx,dy=b[0]-a[0],b[1]-a[1]; h=math.hypot(dx,dy) or 1
        L.append((x-dy/h*w/2,y+dx/h*w/2)); R.append((x+dy/h*w/2,y-dx/h*w/2))
    def run(p): 
        d=''
        for i in range(1,len(p)-1): d+=f'Q{n(p[i][0])} {n(p[i][1])} {n((p[i][0]+p[i+1][0])/2)} {n((p[i][1]+p[i+1][1])/2)}'
        return d+f'L{n(p[-1][0])} {n(p[-1][1])}'
    R=R[::-1]; w0,w1=s[0][2]/2,s[-1][2]/2
    return f'M{n(L[0][0])} {n(L[0][1])}'+run(L)+(f'A{n(w1)} {n(w1)} 0 0 0 {n(R[0][0])} {n(R[0][1])}' if w1>.4 else f'L{n(R[0][0])} {n(R[0][1])}')+run(R)+(f'A{n(w0)} {n(w0)} 0 0 0 {n(L[0][0])} {n(L[0][1])}' if w0>.4 else '')+'Z'
def fill(d,c,o=1): return f'<path fill="{c}"'+(f' opacity="{n(o)}"' if o<1 else '')+f' d="{d}"/>'
def cat_walk(c):
    """along a ridge, tail up, looking at you; about 92 long"""
    B=c.cat; far=mix2(B,'#4a6684' if not c.day else '#6d8296',.28); e=c.lit if not c.day else '#f2bd4e'
    g=''
    for p,x,q in (([(16,-26,9),(12,-15,6),(9.500,-7,4.400),(8,-2,4)],8,far),([(-24,-25,13),(-30,-15,8),(-39,-9,4.800),(-41.500,-2,4)],-41.500,far),([(-25.500,-25,17),(-21,-16,11),(-26.500,-8,5.200),(-26,-2,4.200)],-26,B),([(20,-27,12),(24.500,-15,6.600),(28.500,-7,4.600),(30,-2,4.200)],30,B)):
        g+=fill(limb(p,4),q)+fill(f'M{n(x-2)} .2C{n(x-2.600)}-2.500 {n(x-.5)}-4 {n(x+2)}-3.800C{n(x+4.600)}-3.600 {n(x+6)}-1.800 {n(x+5.700)} .2Z',q)
    # one line from the shoulder over the back into the tail
    g+=fill(limb([(24,-40,14),(17,-33,18),(6,-28.500,17.500),(-8,-27.500,17),(-18,-27.500,17.500),(-26,-27,17.500)],5),B)
    g+=fill(limb([(-17,-29.500,11),(-32,-32.300,9.300),(-41,-39,6.400),(-45,-48,5.400),(-43.500,-57,5),(-44.500,-65,4.600),(-50.500,-69,4)],5),B)
    # the head, turned to whoever is looking
    g+=fill('M20.500-49.500C20.500-52.500 21-54.500 21.700-56C21-60 21-64 21.700-67.500C22-68.800 23.300-69 24.300-68.300C27-66.300 29.300-63.800 31-61.200C33-61.700 35.500-61.700 37.500-61.200C39.200-63.800 41.500-66.300 44.200-68.300C45.200-69 46.500-68.800 46.800-67.500C47.500-64 47.500-60 46.800-56C47.500-54.500 48-52.500 48-49.500C48-43.500 42-39 34.250-39C26.500-39 20.500-43.500 20.500-49.500Z',B)
    g+=''.join(f'<path fill="{e}" d="M{n(x-2.900)}-51C{n(x-1.700)}-53.600 {n(x+1.700)}-53.600 {n(x+2.900)}-51C{n(x+1.700)}-49 {n(x-1.700)}-49 {n(x-2.900)}-51Z"/>' for x in (28.900,39.600))+line('M28.900-52.300V-49.900M39.600-52.300V-49.900',B,1.3)
    g+=fill('M32.600-46.300H35.900L34.250-44.600Z',mix2(B,'#f0a08a',.6))
    # moonlight along the back and the tail, inside the edge
    g+=line('M-28-35.700C-19-36-10-34.700 0-36C7-37 12-39.500 17-43.500M-43.500-41C-46.500-46.500-45.500-53-45-59',c.catc,1.5,.9)+line('M23.300-58L23.500-65',c.catc,1.2,.8)
    return g
def mix2(a,b,t):
    p=[int(a[i:i+2],16) for i in (1,3,5)]; q=[int(b[i:i+2],16) for i in (1,3,5)]; return '#'+''.join(f'{round(u+(v-u)*t):02x}' for u,v in zip(p,q))
def cat_sit(c,tail=1,shadow=''):
    """from behind on a sill, looking out; its tail hangs over the edge. Sits at 0, the tail goes down to 22"""
    g=f'<ellipse cx="3" cy="0" rx="31" ry="3" fill="{shadow}"/>' if shadow else ''
    # a pear with a wide head on it; the neck hardly shows
    d='M-12.500-44.500C-16.500-47.500-18.300-52-17.800-57C-17.600-59.300-17-61.300-16.200-63C-17-67-16.800-71.500-15.700-75.300C-15.300-76.600-13.900-76.900-12.800-76.100C-9.500-73.700-6.900-71.200-5-68.800C-1.700-69.500 1.700-69.500 5-68.800C6.900-71.200 9.500-73.700 12.800-76.100C13.900-76.900 15.300-76.600 15.700-75.300C16.800-71.500 17-67 16.200-63C17-61.300 17.600-59.300 17.800-57C18.300-52 16.500-47.500 12.500-44.500C17-39.500 20.300-31.500 22.700-23C24.600-16.500 25.600-10.500 24.500-6C23.500-1.500 20.500 1 16 1H-16C-20.500 1-23.500-1.500-24.500-6C-25.600-10.500-24.600-16.500-22.700-23C-20.300-31.500-17-39.500-12.500-44.500Z'
    g+=fill(d,c.cat)
    if tail: g+=fill(limb([(8,-3.500,8),(17,-2.200,7),(23.500,2,6),(25,8.500,5.600),(22.300,14.500,5.200),(22.500,19.300,4.700),(26,21.300,4.300),(30,20.500,3.800)],5),c.cat)
    # the light lies along one side, just inside the edge; the haunches show
    g+=line('M-14.700-72.500C-15.300-69-15.200-66-14.600-63.300C-16.700-58-16.200-51.500-11.500-46.500M-12-42.500C-16-37.500-18.800-30-20.900-22.500C-22.500-16.500-23.500-12-22.900-8',c.catc,1.7)+line('M-13.500-2.500C-15.500-9.500-12-15.500-6.500-17M13.500-2.500C15.500-9.500 12-15.500 6.500-17',c.catc,1.3,.4)
    return g
def weathercock(c,m=None):
    m=m or c.metal
    # rod, arrow, and the bird itself: beak, comb, breast, tail of three feathers
    return line('M0 0V-31M-19-10H17',m,2)+fill('M-19-10L-26-15H-20.500L-16-10-20.500-5H-26ZM24-10L15-14.500V-5.500Z',m)+f'<circle cx="0" cy="-17" r="2.600" fill="{m}"/>'+fill('M20-50L13.800-48.200C13-41 9-32-1-30.500C-9-30-14-34-15.500-39C-20-36.500-25-38.500-26.500-43C-24.500-41.500-22-41.300-20.500-42.500C-25-44.500-27-49-26-54C-24-50-21-48.300-18-48.700C-20.500-52.500-20-57.500-17-60C-16.500-54-13.500-49.500-8.500-47.500C-3-45.500 2-47 4-52C4.500-55 5.500-57 7-58.500C5-60.500 5.500-63 7.500-63C7.300-65.500 10-66 10.800-64C12.500-65.500 14.500-64 13.800-62C15.500-61.500 15.500-59.500 14.200-58.500C15.800-57 16.200-55 15.800-53.300ZM12-49.500C14-48 14.500-45.500 13-43.500C11-44.500 10.500-47.500 12-49.500Z',m)
def person(c):
    """reading in a wing chair by the lamp, in profile, facing left. Seen from the sill up, about 80 high"""
    N=not c.day; hair='#3a2430' if N else '#4a2a2c'; J='#c8543a' if N else '#c4503a'; J2='#9c3b30' if N else '#9c3a2b'; sk='#f0bd92' if N else '#e8b189'; sk2='#c98a66' if N else '#c98c66'
    ch='#2f6b66' if N else '#3f7f78'; ch2='#1f4a4c' if N else '#2c5f5c'; I='#1a2438'
    # the chair: its back with a wing, buttons, an arm
    g=fill('M12 2V-60C12-74 18-81 30-82C45-83 54-76 54-62V2Z',ch)+fill('M40-81.500C49-80 54-73 54-62V2H41C45-20 46-60 40-81.500Z',ch2)+line('M22-72C30-76 40-74 44-66M20-52l3 2M34-60l3 1M36-42l3 1',ch2,1.4)
    # body: jumper, the shade at the back
    g+=fill('M-11 2C-12-10-11-26-7-34C-4-41 2-45 10-46H18C27-44 33-36 34-22C35-12 35-4 34 2Z',J)+fill('M18-46C27-44 33-36 34-22C35-12 35-4 34 2H20C25-14 25-34 18-46Z',J2)
    g+=fill('M1-45C5-49 15-49.500 19-46L18-42C13-44.500 6-44 2-41Z','#f3e3c2')
    # neck and head
    g+=fill('M4-54H16L17.500-44C13-41 7-41 3-43.500Z',sk2)
    g+=fill('M-6.500-71C-8-68.500-8.300-66-7.600-63.500L-12.600-57.200C-13.200-56-12.300-55.200-10.600-55.200L-10.900-52.800-9.800-51.700-10.300-50C-9.500-47-7-45.700-4-46C1-46.500 6-48.500 8.500-51.500L15-55 14-70-1-76Z',sk)
    g+=fill('M-4-46C1-46.500 6-48.500 8.500-51.500L9.500-55C6-51-1-48.800-7.200-48.800C-6.300-47-5.300-46.100-4-46Z',sk2)
    # hair, drawn back into a knot with a pencil through it
    g+=line('M14-83L30-69',I if not N else '#f2bd4e',2)
    g+=fill('M-8-68.500C-9-75-4-81 4-81.500C9-81.800 13-80 15.500-77C18-80.500 25-80 26.500-74.500C28-68.500 22-64.500 17.500-66.500C18-61 16-56 12-53.500C10.500-56 9.500-58 9.700-61C8-63.500 5.500-64.500 5-68C1-66-4-66.500-8-68.500Z',hair)+line('M-3-73.500C1-76.500 7-77 11-74M17-75.500C20-77 23-75.500 23-72.500M11-68c2 3 1.500 7 .3 10',mix2(hair,'#d9a06a',.45),1.1)
    g+=fill('M4.500-63.500C7-65.500 9.500-63.500 8.800-60.500C8.200-58 5.800-57 4.900-58.800Z',sk)+line('M6-62c1 .3 1.300 1.500.5 2.600',sk2,.9)
    # spectacles, the eye that reads, mouth
    g+=f'<circle cx="-5" cy="-61.500" r="3.900" fill="#fff" fill-opacity=".45" stroke="{I}" stroke-width="1.300"/>'+line('M-1.200-62L5.500-61.500M-7-60.500q2 1.300 3.800.200',I,1.2)+line('M-7.500-67.300C-6-68.300-4-68.200-2.500-67.200',hair,1.3)+line('M-10.500-52.200L-7.500-52',sk2,1.1)+fill('M-3.500-56.500a2.300 1.600 0 1 1 4.600 0a2.300 1.600 0 1 1-4.600 0Z','#e08a66',.6)
    # the far hand under the book, the book: pages towards us, cover behind
    g+=fill('M-37-38L-13-31-14-7.500-38-14Z','#24507a' if N else '#2f6390')+fill('M-35-39.500C-29-39.500-22-36.500-16-32.500L-16-10C-22-13.500-30-16-35.500-16Z','#fff6de')+fill('M-16-32.500C-13-37.500-9-40-4.500-40.500L-5.500-18C-10-17.500-13.500-14.500-16-10Z','#ead9b4')
    g+=line('M-32-34.500C-28-34-23-32-19-29.500M-32-30C-28-29.500-23-27.500-19-25M-32-25.500C-28-25-23-23-19-20.500M-32-21C-28-20.500-24-19-21-17.500M-13-31C-11-33.500-9-35-7-35.500M-13-26C-11-28.500-9-30-7-30.500',I,.9,.55,'butt')
    # the near arm: elbow on the chair, hand on the page's edge
    g+=fill(limb([(20,-35,15),(21,-20,14.500),(13,-9.500,12.500),(1,-13,9.500),(-3,-15.500,8.500)],5),J2)+line('M14-37C12-28 12-20 15-15',J2,0.1)+fill(limb([(-2,-15.700,8.600),(-4.500,-17,8.600)],2),'#f3e3c2')
    g+=fill('M-4-20.500C-8-22.500-11.500-23.500-14-22.800C-15.500-22.300-15.300-20.600-13.500-20.300L-10.500-19.800C-13-19.300-16-18.500-17.200-17.300C-18-16-17-15-15.500-15.200C-16-14-15-12.900-13.500-13.200C-10-11-6.500-11.500-4-13Z',sk)+line('M-15.500-15.200L-10.500-16.500M-13.500-13.200L-9.500-14.300',sk2,.8)
    # the arm of the chair
    g+=fill('M14 2V-5C14-10 22-11.500 28-11H50C55-11 57-8 57-4V2Z',ch)+line('M16-4.500C17-8 24-9 29-8.500H50',mix2(ch,'#ffffff',.3),1.3)
    return g
def reader(x,y,c,r,w=120,h=88):
    """a wide dormer with somebody reading in it. y is the sill"""
    roof=c.slate[1]; W=c.walls[0]; S=c.shade[0]; m=x+w/2; b=40; a0=40; g=''; T2=c.trim if c.day else c.trimd
    g+=poly([(x+w,y+6),(x+w,y-h+6),(x+w+b,y-h+6)],c.ink,' opacity=".4"')+poly([(m,y-h-a0),(m+b,y-h-a0),(x+w+b+6,y-h+10),(x+w+6,y-h+10)],roof)+courses((m,y-h-a0),(m+b,y-h-a0),(x+w+b+6,y-h+10),(x+w+6,y-h+10),6,c.rcut,.9,.45,r,10,.35)+line(f'M{n(m)} {n(y-h-a0)}h{b}',c.edge,2)
    g+=poly([(x,y+6),(x,y-h+6),(m,y-h-a0+3),(x+w,y-h+6),(x+w,y+6)],W)+cuts([(x,y+6),(x,y-h+6),(x+w*.12,y-h-3),(x+w*.12,y+6)],0,7,1.6,c.cut,.5,.4,1,r)+cuts([(x+w*.88,y-h-3),(x+w,y-h+6),(x+w,y+6),(x+w*.88,y+6)],0,5,1.6,S,1,.4,1,r,1)
    g+=line(f'M{n(x-6)} {n(y-h+11)}L{n(m)} {n(y-h-a0)}',c.edge,4)+line(f'M{n(m)} {n(y-h-a0)}L{n(x+w+6)} {n(y-h+11)}',T2,4)+line(f'M{n(x+2)} {n(y-h+8)}L{n(m)} {n(y-h-a0+6.5)} {n(x+w-2)} {n(y-h+8)}',c.ink,1.2,.45)
    a,q=x+13,w-26; ty=y-h+8
    A=lambda e:f'M{n(a-e)} {n(y)}V{n(ty+q*.3)}A{n(q/2+e)} {n(q*.3+e)} 0 0 1 {n(a+q+e)} {n(ty+q*.3)}V{n(y)}Z'
    L='#ffd071' if not c.day else '#f0cf8d'; L2='#f0a946' if not c.day else '#d6a65a'
    g+=fill(A(3.6),c.trim)+f'<clipPath id="rd"><path d="{A(0)}"/></clipPath><g clip-path="url(#rd)">'+fill(A(0),L)
    # the light of the lamp, and the shelf behind the chair
    g+=f'<circle cx="{n(a+15)}" cy="{n(y-44)}" r="27" fill="#ffe9ae" opacity=".75"/>'+rect(a+q*.42,y-54,q*.58,2.6,'#8a5535')
    k=a+q*.44
    for bw,bh,cc in ((5,17,'#3c6285'),(4,14,'#c2603f'),(5.5,19,'#5b7f5e'),(4,15,'#8f3f45'),(6,17,'#3c6285'),(4,13,'#e9d9b4'),(5,18,'#c2603f'),(5,15,'#54406a'),(4,17,'#5b7f5e'),(5,14,'#8f3f45')):
        if k+bw<a+q: g+=rect(k,y-54-bh,bw,bh,cc); k+=bw+.7
    # the lamp
    g+=fill(f'M{n(a+5)} {n(y)}q0-4 4-4.500h12q4 .5 4 4.500Z','#7a4a30')+line(f'M{n(a+15)} {n(y-4)}V{n(y-34)}','#7a4a30',2.6)+fill(f'M{n(a+4)} {n(y-34)}L{n(a+9.5)} {n(y-52)}h11L{n(a+26)} {n(y-34)}Z','#fff6da')+fill(f'M{n(a+17)} {n(y-34)}L{n(a+16.5)} {n(y-52)}h4L{n(a+26)} {n(y-34)}Z',L2)
    g+=at(a+q*.6,y+1,.86,person(c))+'</g>'
    g+=line(f'M{n(a+q/2)} {n(ty)}V{n(ty+13)}',T2,2,1,'butt')
    g+=rect(a-9,y,q+18,5,c.trim)+rect(a-9,y+5,q+18,2,c.ink+'55')
    return g
def crane(c,r):
    """the old harbour crane: a timber tower on a stone foot, a treadwheel in it, and a long beam that lifts a crate of books. 0..70, the beam reaches to 128, 196 high"""
    N=not c.day; W=c.wood if c.day else '#6b4a44'; D=c.woodd; Lw=mix2(W,'#ffd9a0' if c.day else '#9db6cc',.35); g=''
    # what is drawn behind: the stay and the beam
    g+=line('M20-150L118-186',c.ink,1.3)+line('M66-92L104-160',D,5,1,'butt')
    g+=poly([(26,-98),(32,-90),(125,-184),(121,-191)],W)+poly([(29.5,-93.5),(32,-90),(125,-184),(123.3,-187)],D)+line('M29-97L120-188',Lw,1.4)
    # the pulley, the rope, the hook, the crate
    g+=f'<circle cx="121" cy="-184" r="6" fill="{c.ink}"/><circle cx="121" cy="-184" r="2.200" fill="{Lw}"/>'+line('M127-184V-96M121-190L40-108',c.ink if c.day else c.trimd,1.5)
    g+=line('M127-96L112-78M127-96L142-78',c.ink if c.day else c.trimd,1.3)+f'<circle cx="127" cy="-97" r="2.600" fill="{c.ink if c.day else c.trimd}"/>'
    for k,(w,h,col) in enumerate(((5,12,'#b5493a'),(4,9,'#e9d9b4'),(6,13,'#3c6285'),(4,10,'#d99a43'),(5,12,'#5b7f5e'),(4,8,'#b5493a'))): g+=rect(112.5+k*5,-76-h+4,w-.4,h,col)
    g+=rect(110,-74,34,18,W)+rect(135,-74,9,18,D)+line('M110-68H144M110-62H144',D,1.2,1,'butt')+line('M110.500-73.500H143',Lw,1.3)
    # the stone foot
    g+=poly([(-4,0),(0,-26),(70,-26),(74,0)],c.stone)+poly([(48,0),(48,-26),(70,-26),(74,0)],c.stoned)+line('M2-17h12M20-17h16M40-17h7M-1-8h10M15-8h18M38-8h9M14-26v9M34-17v9M8-8v7M28-8v7',c.stoned,1.3,1,'butt')+line('M-2-26.500H72',c.stonec,2)
    # the tower: planks, posts, braces
    g+=poly([(4,-27),(7,-96),(63,-96),(66,-27)],W)+poly([(46,-27),(46,-96),(63,-96),(66,-27)],D)
    g+=line(''.join(f'M{x} -95V-28' for x in (13,40)),D,1,.8,'butt')
    # the wheel is seen through the open side
    g+=fill('M13-30V-60C13-72 20-78 28-78S43-72 43-60V-30Z',c.ink if N else '#3a2a25')
    g+=f'<g fill="none" stroke="{Lw}"><circle cx="28" cy="-52" r="17.500" stroke-width="3"/><circle cx="28" cy="-52" r="13" stroke-width="1"/><path stroke-width="1.800" d="M28-69V-35M11-52H45M16-64L40-40M40-64L16-40"/></g><circle cx="28" cy="-52" r="3" fill="{Lw}"/>'
    g+=line('M6-30L8-94M62-94L65-30M7-94H63',Lw if N else D,2.6,1,'butt')+line('M48-30L62-60M48-62L62-92',c.ink,1.8,.5,'butt')
    if N: g+=rect(50.5,-88,8,11,c.lit)+line('M54.500-88V-77M50.500-82.500h8',c.ink,1,1,'butt')
    # the roof, a steep hat
    g+=poly([(-3,-92),(24,-150),(46,-150),(73,-92)],c.slate[0])+poly([(46,-150),(73,-92),(44,-92),(35,-150)],c.ink,' opacity=".32"')+courses((24,-150),(46,-150),(73,-92),(-3,-92),7,c.rcut,.9,.5,r,9,.4)+line('M-3-91L24-150H46',c.edge,2.2)+line('M35-150V-160',c.metal,1.6)+f'<circle cx="35" cy="-161" r="2.600" fill="{c.lit2}"/>'
    return g
def tree(c,r,s=1):
    """a big linden on the quay with a bench under it; 0 is the ground, 150 high, 120 wide"""
    N=not c.day; A='#2c5058' if N else '#7fa06c'; B='#1d3a48' if N else '#5b7f58'; L='#5d8a86' if N else '#b4c98d'; T='#3a2f3c' if N else '#6b4a38'
    g=fill('M-13 1C-7-1-5-6-4.500-16H5C5.500-6 8-1 14 1Z',T)+fill(limb([(0,-6,9.5),(0,-14,9.5),(2,-32,8),(-4,-52,6),(-14,-70,3)],4)+limb([(1,-26,7),(12,-46,5.5),(24,-62,3)],4)+limb([(1,-36,6),(4,-60,4.500),(4,-84,3)],4),T)
    lob=[(-34,-70,21),(-30,-98,22),(-8,-120,24),(18,-122,20),(38,-100,21),(42,-74,20),(12,-84,34),(-10,-82,30),(20,-62,17),(-16,-60,16)]
    crown=''.join(f'<circle cx="{x}" cy="{y}" r="{q}"/>' for x,y,q in lob)
    g+=f'<g fill="{B}">{crown}</g><g fill="{A}">'+''.join(f'<circle cx="{x-6}" cy="{y-5}" r="{n(q*.8)}"/>' for x,y,q in lob[:5]+[(4,-86,30),(-14,-80,26),(32,-80,16)])+'</g>'
    d='';e=''
    for x,y,q in lob[:6]:
        for k in range(5):
            a=math.radians(200+k*26); X,Y=x-6+q*.66*math.cos(a),y-5+q*.66*math.sin(a); d+=f'M{n(X-3.500)} {n(Y+1.5)}Q{n(X)} {n(Y-3)} {n(X+4)} {n(Y+.6)}Q{n(X)} {n(Y-.6)} {n(X-3.5)} {n(Y+1.5)}Z'
    for k in range(20):
        a=r.uniform(0,6.28); q=r.uniform(6,34); X,Y=2+q*math.cos(a)*1.2,-84+q*math.sin(a); d+=f'M{n(X-3.500)} {n(Y+1.5)}Q{n(X)} {n(Y-3)} {n(X+4)} {n(Y+.6)}Q{n(X)} {n(Y-.6)} {n(X-3.5)} {n(Y+1.5)}Z'
    return g+fill(d,L,.75 if N else .9)
def bench(c): return line('M-14 0V-13M14 0V-13',c.ink,2)+line('M-17-8H17M-17-14H17',c.wood if c.day else '#8a6250',2.600)
def church(c,r,sky=0):
    """on top of the hill: a tower with a tall spire, the nave behind it to the left. 0 is the middle of the tower's foot; 232 high"""
    N=not c.day; W=c.stone if c.day else '#5b7390'; S=c.stoned if c.day else '#33496a'; T=c.trim; T2=c.trimd; R=c.slate[0] if N else c.slate[2]; R2='#12233c' if N else '#41617f'; lit=c.lit if N else c.pane; g=''
    def lan(x,y,w,h,f=lit): return fill(f'M{n(x-w/2)} {n(y)}V{n(y-h)}Q{n(x-w/2)} {n(y-h-w*.8)} {n(x)} {n(y-h-w*1.15)}Q{n(x+w/2)} {n(y-h-w*.8)} {n(x+w/2)} {n(y-h)}V{n(y)}Z',f)
    # the nave: its long roof, buttresses and lancets
    g+=rect(-112,-44,96,46,W)+poly([(-118,-42),(-104,-84),(-14,-84),(-14,-42)],R)+courses((-104,-84),(-14,-84),(-14,-42),(-118,-42),6,c.rcut,.9,.45,r,10,.35)+line('M-118-41.500L-104-84H-14',c.edge,2.2)+rect(-119,-43,103,3,T2)
    for k in range(5):
        x=-103+k*20; g+=poly([(x-3,2),(x-3,-36),(x+3,-40),(x+3,2)],T2 if N else T)
        if k<5: g+=lan(x+10,-8,8,16,T2 if N else T)+lan(x+10,-9,5.600,15)+line(f'M{x+10}-9V-29',c.ink if N else T,.9,1,'butt')
    # a small turret on the ridge
    g+=rect(-66,-94,7,12,W)+poly([(-68,-93),(-62.5,-116),(-57,-93)],R)+line('M-68-93L-62.500-116',c.edge,1.3)
    # the tower
    g+=rect(-19,-104,26,106,W)+rect(7,-104,13,106,S)+cuts([(-19,-104),(-8,-104),(-8,2),(-19,2)],0,8,1.7,c.cut,.5,.3,.9,r)+cuts([(7,-104),(20,-104),(20,2),(7,2)],62,7,1.6,c.ink,.45,.3,1,r)
    for y in (-102,-66,-36): g+=rect(-21,y,28,3,T)+rect(7,y,15,3,T2)
    g+=lan(-6,-70,13,18,T2 if N else T)+lan(-6,-70,10,17.500,c.ink)+line('M-10.500-74h9M-10.500-79h9M-10.500-84h9',T2,1.300,1,'butt')+lan(13.500,-70,6,16,c.ink)
    # a rose window with six leaves
    g+=f'<circle cx="-6" cy="-51" r="10" fill="{T}"/><circle cx="-6" cy="-51" r="8" fill="{lit}"/>'+line(''.join(f'M-6-51L{n(-6+8*math.cos(a))} {n(-51+8*math.sin(a))}' for a in [k*math.pi/3 for k in range(6)]),c.ink if N else T,1.1,1,'butt')+f'<circle cx="-6" cy="-51" r="2.400" fill="{c.lit2 if N else T}"/>'
    g+=lan(-6,2,15,18,T)+lan(-6,2,11,17.500,c.woodd)+line('M-6 2V-26',c.ink,1)
    # the spire: eight sides, of which three are seen, and four little ones round it
    for x,h in ((-17,22),(18,20)): g+=poly([(x-4,-104),(x,-104-h),(x+4,-104)],R)+line(f'M{x-4}-104L{x}{-104-h}',c.edge,1.3)
    g+=poly([(-15,-104),(0,-222),(17,-104)],R)+poly([(5,-104),(0,-222),(17,-104)],R2)+line('M-15-104L0-222',c.edge,2)+line('M-13.500-116l16 1M-11.500-132l13 1M-9.500-148l11 1M-7.500-164l8 1M-5.500-180l6 1',c.rcut,1.1,.7)
    g+=poly([(-9,-118),(-5,-130),(-1,-118)],T2 if N else T)+rect(-6.500,-122,3,5,lit)
    return g+line('M0-220V-236M-4.500-231H4.500',c.metal,2)
def warehouse(x,top,w,c,r,base=310):
    """a tall store with a hatch on every floor, one of them open and lit"""
    m=x+w/2; g=gable(x,top,w,w*.62,34,c,r,wall=2 if c.day else 4,kind='s',base=base,rows=(),attic=0); e=top+w*.62
    g+=poly([(m-3,top+13),(m+3,top+13),(m+3,top+18),(m-3,top+18)],c.ink)
    for k in range(4):
        y=e-10+k*30
        if y>252: break
        lit=k==1; g+=rect(m-10,y,20,22,c.trim if c.day else c.trimd)+rect(m-8,y+2,16,20,(c.lit if not c.day else '#f0cf8d') if lit else c.woodd)
        g+=(rect(m-17,y+2,7.5,20,c.wood)+rect(m+9.5,y+2,7.5,20,c.wood)+rect(m-5,y+14,6,8,'#b5493a')+rect(m+1.5,y+11,5,11,'#3c6285')) if lit else line(f'M{n(m)} {n(y+2)}v20M{n(m-6)} {n(y+7)}h4M{n(m+2)} {n(y+7)}h4',c.ink,1.1)
        for s in ((-1,1) if k else ()): g+=window(m+s*w*.33-4.5,y+3,9,14,c,r)
    return g
def telescope(c):
    """a small brass one on three wooden legs; 0 is the floor, 46 high"""
    B='#d9a441' if c.day else '#c9a868'; D='#9a6d24' if c.day else '#7f6a4c'; H='#f6dc94' if c.day else '#f3e2b2'
    g=line('M0-28L-11 0M0-28L11 0',c.woodd,2.6)+line('M0-28L1.500-.500',c.wood,2.4)+line('M-6-12H6',c.woodd,1.2)
    g+=f'<g transform="translate(0 -30) rotate(-34)"><path fill="{B}" d="M-17-3H4V3H-17ZM4-4.200H24V4.200H4ZM24-5.400H27.500V5.400H24Z"/><path fill="{D}" d="M-17 .6H4V3H-17ZM4 1H24V4.200H4ZM24 1.500H27.500V5.400H24ZM-19-2.200H-17V2.200H-19Z"/><path fill="{H}" d="M-15-2.200H3V-1.300H-15ZM6-3.200H23V-2H6Z"/></g>'
    return g+f'<circle cy="-29" r="2.800" fill="{D}"/>'
