"""class -> (day, night); 'k' lines go round things like the black of a woodcut"""
C={
 # fresh leaves
 'g1':('#8cbf6f','#459381'),'g2':('#5a9a56','#2a6f66'),'g3':('#34724c','#194c48'),'gc':('#d6ebab','#a6dcc4'),
 # leathery grey green: proteas, lavender, strelitzia
 's1':('#a3bf98','#5a9894'),'s2l':('#79a184','#3f7a7a'),'s2':('#79a184','#387378'),'s3':('#4f7c69','#204f57'),'sc':('#e0eccd','#b7dedb'),
 # deep: strap leaves, undergrowth
 'd1':('#3f7f52','#1f5c57'),'d2':('#2a6245','#144644'),'d3':('#1f4f3c','#0b2a2f'),'dc':('#9cc98a','#6fb5a3'),
 # protea
 'p1':('#f2a3a0','#e39aa4'),'p2':('#e0686f','#b95a70'),'p3':('#ad3d52','#7c364f'),'pc':('#ffe3da','#ffdcdc'),
 'pw':('#fff1e2','#f3e4dc'),'pv':('#e2a99c','#a98394'),
 # orange and blue of the strelitzia
 'o1':('#f9a03a','#ffab4a'),'o2':('#e4701f','#cf6426'),'oc':('#ffd98a','#ffe0a0'),'b1':('#3d5fc0','#6480e0'),'b2':('#28408f','#33499c'),
 # agapanthus
 'a1':('#8ea4e6','#9fb2f2'),'a2':('#5f78cd','#5f74c4'),'a3':('#41549f','#384a8c'),'ac':('#dfe6ff','#e2e9ff'),
 # red-hot pokers
 'r1':('#e8482b','#dc5237'),'r2':('#b52d1c','#8f2f2a'),'y1':('#f7c948','#f3cf6a'),'y2':('#dd9a24','#b3863c'),'yc':('#fff0b0','#fff3c4'),
 # white: arums, moonflowers
 'w1':('#fffdf3','#f6f7ea'),'w2':('#dfe6d3','#a9c4c0'),'w3':('#b7c7b0','#6d9496'),
 # lavender
 'v1':('#a58bd6','#a78fdd'),'v2':('#7a5fb2','#6a55a2'),
 # clay
 'c1':('#dc8a5c','#b9705a'),'c2':('#c06a3f','#8c4f45'),'c3':('#8f4527','#5c3436'),'cc':('#f6c39c','#e6a88c'),
 # wood and iron
 't1':('#a47a54','#5f6660'),'t2':('#7b5638','#3e4a49'),'t3':('#523723','#24302f'),'tc':('#d9b48c','#94a89c'),
 'i1':('#7f9a94','#5f8a8a'),'i2':('#4f6c69','#35595c'),'i3':('#2f4745','#1b3639'),'ic':('#d4e4dc','#b9dcd6'),
 # beasts
 'f1':('#a98a5b','#8f8a68'),'f2':('#6f5836','#54593f'),'f3':('#443420','#2b332c'),'fc':('#ecd9a6','#dcd9ae'),
 'n1':('#5d6a78','#56707e'),'n2':('#37424e','#2c4350'),'n3':('#1f272f','#152830'),'nc':('#eef1ec','#e4eeec'),
 'e1':('#25a37c','#2aa389'),'e2':('#13694f','#14645a'),'ec':('#a4f0c4','#aef2dc'),
 # ink
 'k':('#17332b','#06181b'),'kk':('#3b2a22','#141a1e'),
}
for a,b in (('f1p','f1'),('n1x','n1'),('n1x2','n1'),('r1x','r1'),('b1x','b1'),('pwx','pw'),('f1x','f1'),('fcx','fc'),('g2p','g2'),('g3p','g3')): C[a]=C[b]
C['nc2']=('#dfe0d2','#b9c9c6'); C['nc3']=('#a9ae9d','#7d9696')
C['t2p']=C['t2']; C['c2p']=C['c2']; C['d2p']=C['d2']; C['cc2']=C['cc']
C['l1']=('#eef4e2','#ffe3a0'); C['l2']=('#c5dccb','#f3b95c'); C['l3']=('#9fc3b4','#c07f3f'); C['lk']=('#6f9a86','#3f3a2a'); C['q1']=('#f3ead6','#7c9591'); C['q2']=('#d3c6aa','#4d6a6b'); C['q3']=('#a29476','#2c484c'); C['m1']=('#e9ddc4','#35565a'); C['m2']=('#cfbf9f','#284649'); C['m3']=('#a8977a','#19353a'); C['mc']=('#fbf4e4','#7fa9a4'); C['f0']=('#ffffff','#fff1c4')
C['i1p']=C['i1']; C['i2p']=C['i2']; C['q2p']=C['q2']; C['q3p']=C['q3']; C['m2p']=C['m2']; C['t2p']=C['t2']; C['z1']=('#8fc3c4','#2c6f78'); C['zc']=('#e6f6ee','#c9efe6')
KEY={ # which fills carry a dark line round them
 **{c:('#1f4a38','#0a2629') for c in('g2','s2','d1','d2')},
 'p1':('#8e2f45','#4c2239'),'p2':('#8e2f45','#4c2239'),'pw':('#a5655f','#5d4358'),
 'o1':('#8f3d10','#6d2f1b'),'b1':('#1c2c66','#1d2b63'),
 'a1':('#35468c','#29376f'),'a2':('#2c3b7a','#223062'),
 'r1':('#7e1c12','#571d20'),'y1':('#98610f','#6f5224'),
 'w1':('#5f7a66','#33595c'),
 'v1':('#4d3882','#3b2f6b'),
 'f1':('#33260f','#171f1b'),'n1':('#161d24','#0c1b22'),'e1':('#0d3b30','#0a3532'),
 'q1':('#6a5f49','#15292d'),'q2':('#6a5f49','#15292d'),'m1':('#8f7f62','#13292d'),'i1':('#1d312f','#0d2224'),'g1':('#1f4a38','#0a2629'),'nc2':('#3a4540','#0f2329'),'fcx':('#5a4522','#232a22'),
 'c1':('#5f2a17','#371f26'),
 't1':('#33200f','#121c1c'),
 'i2':('#1d312f','#0d2224'),
}
# the hazy things behind
C['h1']=('#d0e1c9','#1d5159'); C['h2']=('#b3cfae','#174149'); C['h3']=('#8db48d','#113840'); C['h4']=('#6d9a77','#2b6a6c'); C['hd']=('#e2edd9','#37777b'); C['he']=('#cfe2c6','#2e6a70')
C['wi']=('#51685a','#0a1c21'); C['bu']=('#fff6d8','#ffd98c'); C['hb']=('#ffffff','#ffc861'); C['ff']=('#fff','#f3f29a')
# ---- the garden after dark is leaf green, not teal: every plant colour turns a little towards the leaf; stone, zinc and glass stay cool
import colorsys
def leafy(h,by=27,sat=1.0):
    r,g,b=[int(h[i:i+2],16)/255 for i in(1,3,5)]; H,L,S=colorsys.rgb_to_hls(r,g,b); d=H*360
    if 135<d<212 and S>.12: d=max(138,min(d,183)-by); S=min(1,S*sat)
    return '#%02x%02x%02x'%tuple(round(v*255) for v in colorsys.hls_to_rgb(d/360,L,S))
PLANTS=[k for k in C if k[0] in 'gd' and k not in('g_',) or k in('s1','s2l','s2','s3','sc','h1','h2','h3','h4','hd','he','w3')]
for k in PLANTS: C[k]=(C[k][0],leafy(C[k][1]))
for k,v in list(KEY.items()): KEY[k]=(v[0],leafy(v[1])) if k in PLANTS else v
KEY['g2p']=KEY['g2']; del KEY['g2p']
C['h1']=('#d0e1c9','#286650'); C['hd']=('#e2edd9','#3f8a69'); C['h2']=('#b3cfae','#1f543f'); C['he']=('#cfe2c6','#37795a'); C['h3']=('#8db48d','#17412f'); C['h4']=('#6d9a77','#2f6e50'); C['d3']=('#1f4f3c','#0b261b')
# the mown path, and its edge
C['pa']=('#8fbb6d','#2c6b48'); C['pb']=('#6fa257','#205238'); C['pc1']=('#c4dc97','#57a273')
C['gr']=('#ead9b8','#5b7466'); C['gs']=('#cdb68c','#40584c')
C['l2k']=('#8fbf98','#a9743a'); C['lk']=('#5f936f','#5b4326')
C['m1']=('#e9ddc4','#3b5c57'); C['m2']=C['m2p']=('#cfbf9f','#2c4a45'); C['m3']=('#a8977a','#1a3531'); C['q1']=('#f3ead6','#819a92'); C['q2']=C['q2p']=('#d3c6aa','#506e67'); C['q3']=C['q3p']=('#a29476','#2f4d46')
# nasturtiums
C['na']=('#7fb861','#4a9c69'); C['nb']=('#54914c','#2e7650'); KEY['na']=('#24512f','#0b2c1f'); KEY['nb']=('#24512f','#0b2c1f')
C['no']=('#f28a2e','#f59a45'); C['nr']=('#cf4a22','#b5472e'); KEY['no']=('#8a340c','#5d2718')
# a ginger cat, the hedgehog, the chicks
C['k1']=('#e59a5f','#d9935f'); C['k2p']=('#c0703a','#975640'); C['k3']=('#a85a2c','#7d4431'); C['k4p']=('#fdf0dc','#f5e6cf'); C['k5']=('#f3b683','#f3bd86'); C['kl']=('#5f2a17','#3a2220'); KEY['k1']=('#5f2a17','#2b1a1c')
C['u1']=('#8a6a47','#8a7658'); C['u2']=('#5b412a','#51483a'); C['u3']=('#dcbf91','#d3c09b'); KEY['u1']=KEY['u2']=('#33260f','#171f1b')
C['b2p']=C['b2']
for a in('k1','u1','u2','p1','e1','g1','n1'): C[a+'p']=C[a]
def css(night,used=None,kw=1.1):
    i=1 if night else 0; o=''
    for c,v in C.items():
        if used is not None and c not in used: continue
        o+=f'.{c}{{fill:{v[i]}'
        if c in KEY: o+=f';stroke:{KEY[c][i]};stroke-width:{kw}'
        o+='}'
    return f'<style>path{{stroke-linejoin:round}}{o}</style>'
