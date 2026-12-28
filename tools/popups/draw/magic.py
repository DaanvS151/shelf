"""Draws the magical things of the second wave as svg: python magic.py [name ...]   (needs shapely; the statue also `npm run bundle`)"""
from pen import *
import json, subprocess, sys
from shapely.geometry import Polygon
from shapely.ops import unary_union

def rings(d): return [[tuple(map(float, p.split())) for p in r.strip('MZ').split('L')] for r in d.replace('Z', 'Z|').split('|') if r]
def T(d, x=0, y=0, s=1, r=0, sx=1):
    """this shape, turned by r degrees, s times as large (sx=-1: the other way round), and put down at x, y"""
    a = math.radians(r); c, q = math.cos(a), math.sin(a)
    return ''.join(P([(x + s * (sx * u * c - v * q), y + s * (sx * u * q + v * c)) for u, v in ring]) for ring in rings(d))
def TT(parts, **k): return [(p[0], *[T(d, **k) for d in p[1:]]) for p in parts]
def area(parts):
    out = []
    for p in parts:
        for d in p[1:]:
            here = Polygon()
            for r in rings(d):
                if len(r) > 2: here = here.symmetric_difference(Polygon(r).buffer(0))
            out.append(here)
    return unary_union(out)
def cut(a, least=300, fine=1.2):
    """an area as one shape"""
    a = a.simplify(fine); out = ''
    for g in (a.geoms if hasattr(a, 'geoms') else [a]):
        if g.area > least: out += P(list(g.exterior.coords)[:-1]) + ''.join(P(list(h.coords)[:-1]) for h in g.interiors if Polygon(h).area > least)
    return out
def halo(parts, wide, colour='#f6e8cb', close=6):
    """the pale edge that scissors leave, as round the people"""
    return (colour, cut(area(parts).buffer(wide + close).buffer(-close)))
CREAM = '#f6e8cb'
def save(name, parts, most=16):
    """As `write`, in no more sheets of paper than popup-kit.py keeps (it drops the smallest, which are the eyes). What has a
    sheet of its colour further down already and is small is laid on that one, and what lies over it gets a hole there."""
    pieces = [(p[0], area([p]).buffer(0)) for p in parts]
    def stack(may):
        sheets = []
        for n, (c, a) in enumerate(pieces):
            over = [i for i, (o, b) in enumerate(sheets) if o != c and b.intersection(a).area > 20]
            first = over[-1] + 1 if over else 0
            at = next((i for i in range(first, len(sheets)) if sheets[i][0] == c), None)
            if at is None and n not in may:
                at = next((i for i in range(len(sheets) - 1, -1, -1) if sheets[i][0] == c), None)
                if at is not None:
                    for i in range(at + 1, len(sheets)): sheets[i][1] = sheets[i][1].difference(a)
            if at is None: sheets.append([c, a])
            else: sheets[at][1] = sheets[at][1].union(a)
        return sheets
    own = len({c for c, _ in pieces}); order = sorted(range(len(pieces)), key=lambda n: -pieces[n][1].area); may = set()
    for n in order:
        if len(stack(may | {n})) <= max(most, own): may.add(n)
    sheets = stack(may)
    x0, y0, x1, y1 = unary_union([a for _, a in sheets]).bounds
    from shapely.affinity import translate
    sheets, wide, high = [(c, translate(a, 2 - x0, 2 - y0)) for c, a in sheets], round(x1 - x0) + 4, round(y1 - y0) + 4
    print(f'{name}: {len(sheets)} sheets, {own} colours')
    write(name, wide, high, *[(c, cut(a, 40, .5)) for c, a in sheets])

def elf():
    # Dobby as the book has him: ears like a bat's, eyes as large as tennis balls, a long thin nose, and on him an old
    # pillowcase with holes torn for arms and legs. He has burst into tears, and begs with both hands.
    skin, deep, light, inner = '#a98a68', '#7d6248', '#c4a681', '#c98f7c'
    case, fold, stripe, dirt = '#e6dcc4', '#bdb093', '#8296a8', '#b59f78'
    leg = lambda x: (skin, R(f'{x},770 {x-6},850 {x+2},930', 40, 28))
    foot = lambda x: (skin, sm(f'{x-26},930 {x+4},908 {x+34},926 {x+92},944 {x+104},964 {x+84},976 {x-10},978 {x-34},964'))
    body = [
        (deep, R('300,772 312,850 308,926', 38, 27), sm('284,924 314,904 344,922 396,938 406,956 388,968 300,972 276,958')),
        leg(222), foot(222),
        # the far arm
        (deep, R('330,560 408,620 424,560', 34, 26)),
        # the pillowcase: its corners stick up at the shoulders, its hem is torn
        (case, pg('176,470 214,498 262,506 316,496 352,472 366,560 384,680 398,800 372,786 352,812 326,790 300,820 268,794 236,818 210,790 178,812 156,784 134,800 150,680 164,560')),
        (fold, pg('352,472 366,560 384,680 398,800 372,786 352,812 336,798 330,700 336,600 330,492'), R('214,520 200,640 196,770', 7, 13), R('272,640 266,720 270,790', 6, 12)),
        (stripe, *[R(f'{a} {b}', 9, smooth=False) for a, b in (('232,512', '222,792'), ('252,512', '248,796'), ('300,512', '308,800'), ('320,510', '326,786'))]),
        (dirt, sm('164,690 190,680 206,704 192,736 164,730'), sm('286,560 306,556 312,576 296,586')),
    ]
    ear = [(skin, sm('300,250 250,150 130,60 20,40 -20,70 20,120 0,140 40,180 40,215 90,250 110,290 200,320 280,330')),
        (inner, sm('262,268 214,190 120,110 30,72 60,130 60,160 90,196 100,232 150,262 200,286')),
        (deep, R('60,84 140,160 232,262', 9, 5), R('78,170 150,214 226,270', 8, 5))]
    ear2 = TT(ear, x=528, y=-6, s=.86, sx=-1, r=2)
    head = [
        (skin, sm('230,470 236,420 300,420 306,470 300,506 240,508')), (deep, sm('236,438 300,436 304,470 270,480 240,470')),
        (skin, sm('148,250 170,160 250,116 340,132 392,196 398,270 376,330 340,392 300,426 250,430 200,400 162,336')),
        (light, sm('190,210 230,158 300,146 344,176 300,170 250,186')),
        (deep, R('196,164 236,150 280,152', 6), R('206,140 244,130 280,132', 5)),
        # eyes
        (deep, C(228, 262, 57), C(344, 256, 49, 1.06)), ('#fbf4e4', C(228, 262, 50), C(344, 256, 43, 1.07)), ('#4f8a4a', C(240, 266, 33), C(352, 260, 29, 1.08)), ('#1f2a22', C(244, 268, 18), C(355, 262, 16, 1.08)), ('#fbf4e4', C(234, 255, 9), C(346, 250, 8)),
        (skin, pg('168,238 176,200 240,192 286,214 284,226 226,218'), pg('302,226 306,212 350,190 396,206 396,226 344,214')), (deep, R('170,226 214,196 278,206', 8, 6), R('308,204 348,186 392,202', 8, 6)),
        # the nose, long and thin like a pencil
        (light, sm('282,268 304,262 322,286 392,326 408,342 398,354 372,352 306,332 282,312')), (deep, R('296,336 372,354 402,350', 7, 4)),
        # the mouth, turned down
        ('#6b2f2c', sm('246,388 280,364 326,370 344,392 318,384 282,382')), (deep, R('236,392 280,366 330,370 350,396', 6, 6)), (light, sm('270,404 300,398 322,404 298,414')),
        # tears
        ('#a9d4ea', sm('206,316 220,308 232,322 230,372 222,392 206,392 198,374 202,336'), sm('352,312 364,306 374,318 374,352 362,366 350,356'), sm('184,420 194,440 190,456 176,456 172,440'), sm('386,400 396,420 392,434 380,434 376,420')), ('#eaf6fb', sm('210,330 218,328 216,372 208,376'), sm('356,324 362,322 362,346 356,350'))]
    hands = [
        (skin, R('196,556 246,650 330,612', 36, 26)), (deep, R('212,600 250,662 316,632', 7, 6)),
        (deep, sm('352,540 372,508 392,470 404,474 402,520 412,546 398,592 368,600')), (skin, sm('322,560 340,520 366,470 380,462 386,474 378,506 396,470 408,470 408,486 392,540 384,588 352,618 324,604')), (deep, R('376,506 366,540', 5), R('352,520 346,556', 5), R('392,520 382,556', 5))]
    all_ = [*ear2, *body, *ear, *head, *hands]
    save('house-elf', [halo(all_, 9), *all_])

def lynx():
    # A lynx of light: pale through and through, with a glow of its own round it. High behind, on large paws, with a ruff and a short tail.
    glow, dim, body, white, mark, dark = '#cfdff6', '#8596b3', '#a9b7cd', '#f6faff', '#74859f', '#4c5c7a'  # only what is lighter than the body shines
    legs_far = [(dim, sm('330,480 400,520 396,610 350,690 340,770 352,846 392,868 396,892 300,894 284,860 296,770 286,690 262,600'), sm('720,470 790,520 776,640 772,740 780,840 822,866 826,892 726,894 712,856 716,740 700,620'))]
    trunk = [
        (body, sm('214,300 168,262 128,254 104,276 108,308 140,320 180,350')), (dark, sm('128,250 98,268 96,304 118,322 138,312 128,286')),
        (body, sm('190,310 250,262 340,262 460,300 590,304 690,270 780,250 850,330 850,440 800,540 700,560 590,530 470,520 380,560 280,590 206,520 176,410')),
        (body, sm('186,380 260,330 350,400 352,500 290,590 226,660 214,720 236,800 244,850 292,872 296,900 186,902 168,866 172,780 142,700 158,600 196,520')),
        (body, sm('720,420 820,400 868,470 852,590 838,700 846,830 896,866 900,898 786,902 774,860 778,730 746,610')),
        (white, sm('300,276 460,312 590,318 690,284 772,262 700,312 590,338 450,334 320,304'), sm('222,560 250,500 300,470 270,540 240,620 212,700 204,640'), sm('470,508 590,520 700,540 760,470 740,560 640,560 520,540'), R('842,480 832,600 816,720', 26, 12), sm('190,870 240,866 286,882 280,896 194,896'), sm('792,868 846,862 890,880 884,894 796,896')),
        (mark, *[T(sm('-17,0 0,-10 17,0 0,10'), x=x, y=y, r=r, s=s) for x, y, r, s in ((252, 320, -20, 1), (330, 316, 0, 1.1), (290, 380, -30, 1.1), (232, 410, -50, 1), (380, 372, 10, 1.1), (450, 344, 10, 1), (330, 450, -40, 1.1), (250, 480, -60, 1), (430, 440, 0, 1.1), (520, 372, 0, 1.1), (520, 450, 0, 1), (600, 350, -5, 1), (620, 430, -8, 1.1), (690, 340, -15, 1), (700, 430, -20, 1), (226, 570, -50, 1), (188, 640, -60, .9), (806, 560, 80, .9), (800, 640, 85, .8), (760, 400, -30, .9))]),
        (dark, *[R(l, 5, 5) for l in ('220,880 220,898', '250,882 252,898', '826,878 826,896', '856,882 858,896')])]
    head = [
        (body, sm('792,140 768,70 776,22 812,60 868,112'), sm('932,108 958,50 994,20 1004,76 990,150')), (dark, sm('770,40 756,-20 752,-50 776,-22 798,40 790,58'), sm('980,44 1000,-10 1014,-46 1014,0 1002,54 992,62')), (mark, sm('806,124 790,84 796,62 846,112'), sm('950,112 966,74 984,58 984,124')),
        # the ruff
        (white, sm('764,220 748,300 716,350 762,350 758,410 806,384 820,452 862,404 892,450 916,396 960,410 962,360 1010,350 990,290')),
        (body, sm('772,226 790,146 850,104 930,104 992,146 1016,214 1000,262 960,300 890,316 812,292')),
        (mark, R('764,268 762,316 742,342', 13, 6), R('792,300 796,350 784,382', 13, 6), R('870,112 878,142 884,166', 10, 5), R('906,112 906,140 906,162', 10, 5), R('838,124 850,148 862,164', 9, 5), R('800,232 836,238 862,254', 9, 5)),
        (white, sm('876,206 850,176 890,164 922,184 912,214'), sm('946,206 960,176 992,174 1000,196 976,212'), sm('896,252 926,216 966,212 1006,232 1020,262 990,282 936,284')),
        (dark, sm('862,198 876,180 902,182 916,202 892,210'), sm('958,204 970,186 990,186 998,198 980,208'), sm('940,226 966,220 990,226 980,248 964,254 950,246'), sm('926,272 962,264 998,268 984,296 956,306 934,294')),
        (white, C(890, 194, 7), C(980, 195, 6))]
    all_ = TT([*legs_far, *trunk, *head], x=0, y=80)
    a = area(all_)
    save('silver-lynx', [(glow, cut(a.buffer(36).buffer(-6), fine=2)), (dark, cut(a.buffer(5), fine=2)), *all_])

def luggage():
    # The Luggage of the Discworld: a chest that is shut, with rows of small bare feet under it, and in a hurry.
    wood, light, deep, line = '#8a5632', '#a86f42', '#5a3520', '#6e4226'
    brass, shine, shade = '#c9952f', '#f0cd6c', '#8f6420'
    skin, dim = '#f3c8a8', '#d39a7c'
    def leg(x, y, a, b, c, s=1):
        """from the hip: the knee so far to the front, the heel so far, and the foot turned so"""
        k, h = (x + a, y + 62 * s), (x + b, y + 124 * s)
        r = math.radians(c); f = lambda u, v: (h[0] + s * (u * math.cos(r) - v * math.sin(r)), h[1] + s * (u * math.sin(r) + v * math.cos(r)))
        toes = C(*f(66, 8), 11 * s, 1, 10)
        return [R([(x, y - 14), k, h], 31 * s, 21 * s), P(S([f(*q) for q in ((-15, -16), (11, -14), (34, 0), (62, 4), (74, 16), (60, 25), (30, 21), (0, 27), (-22, 24), (-24, 8))])), toes]
    step = [(-10, -34, 26), (22, 26, -4), (26, 10, 0), (-2, -26, 18), (24, 34, -16), (10, -10, 8), (20, 22, 0)]
    back = [(dim, *[d for i in range(5) for d in leg(180 + i * 148, 600, *step[(i * 3 + 2) % 7], 1.65)])]
    front = [(skin, *[d for i in range(5) for d in leg(120 + i * 168, 620, *step[i], 1.85)])]
    box = [
        (deep, pg('40,300 60,640 880,640 900,300')), (wood, pg('52,318 70,628 870,628 888,318')),
        (light, pg('56,344 58,392 882,392 886,344'), pg('62,476 64,506 876,506 878,476')), (line, B(58, 400, 824, 9), B(64, 474, 812, 9), B(66, 548, 806, 9)),
        # the lid
        (deep, sm('30,306 34,220 70,130 140,76 260,50 470,42 680,50 800,76 870,130 906,220 910,306 880,322 470,326 60,322')), (wood, sm('48,292 54,216 88,142 154,96 268,70 470,62 672,70 786,96 852,142 886,216 892,292 860,302 470,306 80,302')),
        (light, sm('110,150 160,112 270,86 470,78 670,86 780,112 830,150 700,124 470,114 240,124'), sm('60,236 470,206 880,236 880,252 470,226 60,252')), (line, R('78,186 470,152 862,186', 9), R('56,262 470,240 884,262', 9)),
        # the line in between, where it opens: a little of what is behind
        ('#2a1a16', pg('40,304 900,304 896,326 44,326')),
    ]
    band = lambda x, w, b: P(S([(x + b, 318), (x + b * .9, 240), (x + b * .4, 150), (x, 60), (x + w, 56), (x + w + b * .4, 146), (x + w + b * .9, 236), (x + w + b, 318)], 6)) + pg(f'{x+b},330 {x+w+b},330 {x+w+b*.8},634 {x+b*.8},634')
    iron = [(shade, band(196, 62, -34), band(690, 62, 34)), (brass, band(196, 50, -34), band(702, 50, 34)), (shine, R('214,72 184,150 172,234 170,310', 11, 11), R('176,344 184,620', 11, 11, False), R('736,72 766,150 778,234 780,310', 11, 11), R('780,344 772,620', 11, 11, False)),
        (shade, *[C(x, y, 9, 1, 10) for x, y in ((208, 110), (186, 200), (184, 290), (186, 370), (190, 490), (194, 600), (742, 110), (764, 200), (766, 290), (764, 370), (760, 490), (756, 600))]),
        (brass, pg('38,560 100,576 104,642 58,642'), pg('902,560 840,576 836,642 882,642'), pg('34,300 90,300 86,344 40,340'), pg('906,300 850,300 854,344 900,340')),
        (shade, sm('404,286 536,286 540,400 512,440 470,452 428,440 400,400')), (brass, sm('414,278 526,278 530,392 504,428 470,438 436,428 410,392')), (shine, sm('424,288 470,284 470,300 432,306 428,370')), ('#2a1a16', C(470, 350, 17), pg('462,356 478,356 486,402 454,402'))]
    save('chest-on-little-legs', [*back, *front, *box, *iron])

def golem():
    # Dorfl: more than a head taller than a man, of red clay that was baked, cracked and mended for hundreds of years, with fire where eyes are.
    clay, light, deep, crack, patch = '#a8583a', '#c67a54', '#7c3b28', '#4a2119', '#c79a72'
    fire = '#ff5a30'
    far = [(deep, sm('470,290 560,300 610,370 616,480 640,590 610,640 556,630 540,500 500,420')), (deep, sm('360,640 500,640 506,760 498,870 520,930 580,952 590,980 390,980 384,860'))]
    body = [
        (clay, sm('180,640 330,650 346,770 326,880 344,934 396,956 404,982 176,982 170,900 158,770')), (light, sm('186,680 230,676 226,780 204,880 184,860 176,760')),
        (clay, sm('150,300 210,240 330,214 450,234 540,280 570,350 552,480 526,590 516,680 420,712 260,712 160,684 152,580 122,440')),
        (light, sm('176,316 240,262 340,240 430,250 380,276 290,310 220,380 180,440 160,380')),
        (deep, sm('540,300 566,360 548,480 522,590 512,676 440,700 480,580 510,450'), R('170,640 300,664 510,640', 15, 13)),
        # the head sits right on the shoulders
        (deep, sm('290,240 300,180 430,176 446,240 380,264')), (clay, sm('250,130 262,56 330,16 410,20 460,60 474,120 482,170 462,216 400,232 310,228 264,196')), (light, sm('270,110 292,56 346,34 396,40 340,66 306,110 296,170 276,160')),
        (deep, sm('346,96 380,92 424,104 424,116 384,108 350,112'), sm('438,104 464,92 484,96 484,108 466,106 442,116'), sm('428,134 444,132 456,166 444,176 424,172')),
        (crack, sm('348,134 366,110 410,112 426,136 406,160 366,158'), sm('440,132 454,110 484,112 490,136 476,158 450,156')), (fire, C(387, 135, 28, .74, 16), C(465, 134, 20, .95, 16)), ('#ffe9b0', C(389, 135, 11, .9, 12), C(466, 134, 9, 1, 12)),
        (crack, R('382,200 420,192 464,196', 10, 8)),
        # what is cracked and what is mended
        (crack, R('300,20 316,50 304,72 322,96', 9, 4), R('220,262 250,320 232,370 268,430 256,470', 11, 5), R('250,320 292,330 310,356', 8, 4), R('470,420 440,470 458,520 430,570', 10, 5), R('196,740 230,780 214,840 246,880', 10, 5), R('346,480 372,520 360,560', 8, 4)),
        (patch, sm('386,300 440,290 470,320 452,362 404,368 376,336'), sm('190,520 236,510 252,552 220,584 186,566')), (deep, *[R(l, 6, 6, False) for l in ('392,296 398,316', '424,286 426,306', '458,304 446,320', '474,336 456,340', '440,372 436,354', '404,376 408,358', '370,340 388,338', '206,510 212,526', '244,524 230,534', '250,562 234,556', '206,586 210,570')]),
    ]
    slate = [('#6a4428', pg('360,452 640,430 660,640 380,664')), ('#9a6a42', pg('368,460 632,440 640,520 636,440 632,440')), ('#37434a', pg('384,474 618,455 634,622 402,642')), ('#4d5b62', pg('384,474 618,455 621,480 400,560')), ('#e9eadf', R('420,520 452,506 470,524 500,502', 8, 6), R('430,566 476,560 512,562 556,548', 8, 6), R('436,604 480,600 506,596', 8, 6))]
    arm = [(clay, sm('150,300 210,300 240,380 230,480 262,560 340,580 400,576 420,610 396,660 320,668 220,650 150,580 110,470 112,370')), (light, sm('144,330 180,316 176,400 164,470 190,560 150,520 126,450 126,380')), (deep, R('232,430 236,500 272,556 350,574', 11, 6)), (clay, sm('376,566 430,560 446,580 440,600 450,618 438,636 440,652 420,668 376,666')), (deep, R('404,588 440,588', 6, 5), R('404,618 444,616', 6, 5), R('404,644 438,644', 6, 5)), (crack, R('150,440 186,460 176,500 206,530', 9, 4))]
    hand2 = [(deep, sm('606,560 640,546 668,560 664,590 672,612 650,640 616,640'))]
    all_ = [*far, *body, *slate, *hand2, *arm]
    save('clay-golem', [halo(all_, 9), *all_])

def flash():
    # The camera of a newspaper of long ago, on three legs, and the light that makes its photographer shriek.
    wood, light, deep, brass, shine, black, mid = '#8a5632', '#ab7244', '#4a2c1c', '#c9952f', '#f0cd6c', '#2c2630', '#4c434f'
    def star(x, y, n, a, b, turn=0, seed=3):
        import random; r = random.Random(seed)
        return P([(x + (k := (a * (.78 + .32 * r.random()) if i % 2 == 0 else b)) * math.cos(turn + i * math.pi / n), y + k * math.sin(turn + i * math.pi / n)) for i in range(2 * n)])
    burst = [('#cfe0ee', star(300, 236, 15, 300, 150, .1)), ('#ffffff', star(300, 236, 12, 218, 112, .3, 5))]
    legs = [(deep, R('330,640 400,1290', 30, 20, False)), (wood, R('300,640 130,1300', 32, 22, False), R('372,640 560,1300', 32, 22, False)), (light, R('292,660 128,1290', 9, 7, False), R('372,660 552,1290', 9, 7, False)), (brass, *[R(l, 38, 38, False) for l in ('228,914 219,948', '451,914 461,948')])]
    box = [
        (deep, pg('140,400 470,400 470,650 140,650')), (wood, pg('150,410 460,410 460,640 150,640')), (light, pg('150,410 460,410 460,432 150,432'), pg('172,456 300,456 300,614 172,614')), (deep, pg('182,466 290,466 290,604 182,604')), (wood, pg('190,476 282,476 282,596 190,596')),
        # the bellows, and the board with the lens
        (black, pg('460,420 490,434 500,430 520,446 530,442 550,458 560,455 580,470 580,590 560,602 550,598 530,612 520,608 500,624 490,620 460,634')), (mid, *[pg(f'{x},{a} {x+10},{a+4} {x+10},{b-4} {x},{b}') for x, a, b in ((488, 434, 620), (518, 446, 608), (548, 458, 598))]),
        (wood, pg('576,440 612,440 612,626 576,626')), (light, pg('576,440 590,440 590,626 576,626')), (brass, pg('610,492 676,484 676,582 610,574'), pg('672,470 700,466 700,600 672,596')), (shine, pg('610,504 676,498 676,514 610,518'), pg('672,484 700,480 700,500 672,502')), ('#a9d4ea', sm('700,476 712,500 714,534 712,566 700,590')),
        (deep, pg('130,640 616,640 616,668 130,668')), (brass, C(236, 536, 13), B(140, 400, 20, 24), B(450, 400, 20, 24), B(140, 626, 20, 24), B(450, 626, 20, 24)), (deep, pg('284,360 318,360 318,404 284,404'), pg('220,344 380,344 366,372 234,372')), (brass, pg('214,330 386,330 382,350 218,350'))]
    cloth = [('#3a2c4a', sm('126,400 150,380 250,392 262,440 230,470 214,560 226,680 196,760 150,730 110,770 88,700 104,560'))  , ('#58456c', sm('140,410 180,398 190,440 166,540 170,650 150,700 132,640 128,520'))]
    save('flash-camera', [*burst, *legs, *box, *cloth])

def fairy():
    # A circle drawn on the ground, in it bread, milk and honey, and over it somebody as large as a hand, who shines.
    glow, white, wing, vein, hair, hair2, dress, dress2, skin, cream, crust, gold = '#5f8cc8', '#8fb4e2', '#f4faff', '#7ea6d8', '#b79fdc', '#8d73bd', '#78bb9e', '#4a8f78', '#d9a98c', '#efe1c4', '#c07f30', '#d9a84e'  # her wings, the stars and the ring shine
    ringd = [(cream, C(500, 860, 470, .23, 40) + C(500, 860, 440, .215, 40))]
    food = [
        (DEEP, sm('150,860 180,800 290,770 400,790 436,840 420,872 300,884 180,880')), (crust, sm('158,846 190,796 290,772 392,792 424,838 400,860 300,866 180,864')), (gold, sm('190,816 240,786 320,780 380,800 320,806 240,820')), (cream, *[sm(f'{x},{y} {x+16},{y-26} {x+30},{y-28} {x+24},{y+8} {x+10},{y+18}') for x, y in ((220, 822), (272, 814), (324, 816))]),
        # a bowl of milk
        ('#3f6b86', sm('440,850 660,850 640,906 600,934 500,934 460,906')), (vein, sm('452,858 500,862 500,922 470,900')), (white, C(550, 850, 112, .24)), (wing, C(550, 853, 94, .19)),
        # a jar of honey
        (DEEP, sm('690,750 830,750 852,790 850,880 820,908 700,908 670,880 668,790')), (crust, sm('698,760 822,760 840,794 838,872 814,896 706,896 682,872 680,794')), (gold, sm('700,776 724,772 718,870 702,874')), (cream, pg('684,734 836,734 830,760 690,760')), ('#b0574a', sm('676,742 690,706 760,692 830,706 844,742 800,734 760,744 720,734'))]
    x, y = 500, 340
    aura = [(glow, C(x, y, 292, 1, 40)), (white, C(x, y, 222, 1, 36))]
    wings = [(wing, sm('480,330 400,190 270,110 190,130 210,230 310,320'), sm('480,350 360,350 260,410 250,480 330,480 440,410'), sm('520,330 610,180 740,110 812,140 780,240 680,320'), sm('520,350 640,350 740,410 744,480 660,478 560,410')),
        (vein, R('474,326 370,220 230,150', 9, 5), R('468,320 330,270 240,220', 7, 4), R('470,356 370,390 286,456', 8, 4), R('526,326 630,220 776,156', 9, 5), R('532,320 680,270 760,220', 7, 4), R('530,356 630,390 712,456', 8, 4))]
    who = [
        (skin, R('484,470 470,540 444,590', 30, 18), R('520,470 536,530 526,592', 30, 18), sm('452,576 440,600 420,612 446,614 462,594'), sm('516,586 516,612 540,622 540,594')),
        (skin, R('470,362 420,410 396,372', 24, 17), R('532,362 590,392 628,350', 24, 17), C(394, 362, 13), C(634, 342, 13)),
        (dress2, sm('462,340 540,340 548,420 586,500 548,490 536,520 508,496 482,524 466,490 426,500 456,420')), (dress, sm('470,340 520,340 516,420 530,480 506,474 484,500 474,470 444,480 468,420')),
        (hair2, sm('430,280 410,210 430,140 480,96 540,96 590,140 604,210 590,290 560,320 450,320')), (skin, B(486, 306, 30, 44), sm('446,230 460,186 500,170 546,184 562,230 550,284 504,316 458,284')),
        (hair, sm('436,250 416,200 430,140 470,120 480,74 508,112 548,84 556,124 598,150 590,200 582,246 560,204 520,190 500,204 470,192 450,214')),
        (DEEP, C(480, 246, 9, 1.3, 12), C(530, 246, 9, 1.3, 12)), ('#c97f72', C(464, 270, 12, .8, 12), C(546, 270, 12, .8, 12)), ('#b0574a', R('492,282 505,290 520,282', 6, 6))]
    spark = [(wing, *[pg(f'{a},{b-s} {a+s*.26},{b-s*.26} {a+s},{b} {a+s*.26},{b+s*.26} {a},{b+s} {a-s*.26},{b+s*.26} {a-s},{b} {a-s*.26},{b-s*.26}') for a, b, s in ((170, 560, 30), (846, 520, 34), (300, 660, 24), (706, 640, 26), (840, 90, 24), (150, 60, 26), (560, 700, 18))])]
    up = TT([*aura, *wings, *who], x=90, y=40, s=.84)
    save('tiny-fairy', [*ringd, *up, *spark, *food])

def tree_car():
    # The tree at the edge of the wood that hits back, with somebody's father's car in it.
    bark, dark, light, leaf, leaf2 = '#6f5443', '#3a2a26', '#977b5c', '#4f7345', '#83a35f'
    blue, blue2, sky, glass, pane, chrome, rubber, lamp = '#6fafcc', '#477f9c', '#93c2d3', '#2b3c4f', '#7391a8', '#b0b2ac', '#2a2730', '#fff3c4'  # what is lighter than this shines at night
    def fist(x, y, s, r, sx=1):
        """a knot at the end of a bough that has closed like a hand: four fingers and a thumb"""
        return TT([(dark, sm('-34,46 -58,0 -56,-54 -30,-88 10,-98 52,-88 78,-54 74,-8 48,24 36,50')), (bark, sm('-26,40 -48,0 -46,-50 -22,-78 12,-88 46,-78 66,-50 64,-12 40,14 28,40')),
            (dark, R('-20,-78 -14,-50 -20,-24', 8, 6), R('10,-88 14,-56 8,-26', 8, 6), R('40,-80 40,-54 34,-26', 8, 6), R('-46,-14 -10,-24 30,-24 40,-10 14,0 -30,4', 9, 7)), (light, *[sm(f'{a-9},-62 {a},-74 {a+10},-66 {a+4},-50 {a-6},-50') for a in (-33, -3, 27, 54)])], x=x, y=y, s=s, r=r, sx=sx)
    def bough(line, wide, end): return [(dark, R(line, wide, end)), (bark, R(line, wide - 24, end - 18))]
    def withes(x, y, n, l, c, seed, lean=0):
        """thin twigs with narrow leaves that hang down"""
        import random; q = random.Random(seed); out = ''
        for i in range(n):
            a, k = x + (i - (n - 1) / 2) * 30, l * (.7 + .5 * q.random()); line = S([(a, y), (a + lean * .5 + q.random() * 12, y + k * .5), (a + lean, y + k)], 6, False)
            out += R(line, 6, 3, False)
            for j in range(2, len(line), 2):
                for side in (-1, 1): out += T(sm('0,0 9,-7 32,-2 9,7', 3), x=line[j][0], y=line[j][1], r=90 - side * 38, s=1.05)
        return (c, out)
    behind = [*bough('570,700 470,520 330,380 214,250', 110, 58), *bough('640,700 740,500 880,350 960,200', 106, 56), *bough('600,660 600,430 566,260 590,120', 100, 54),
        *fist(196, 222, 1.12, -40), *fist(976, 172, 1.12, 26), *fist(594, 92, 1.12, 4),
        withes(360, 416, 4, 190, leaf, 1), withes(270, 320, 3, 150, leaf2, 4), withes(860, 390, 4, 170, leaf, 2), withes(918, 280, 3, 150, leaf2, 5)]
    # small and round, with two doors, and a rear window that leans the wrong way
    car = [
        (rubber, pg('50,196 760,196 740,238 80,238')),
        (blue2, sm('14,196 22,130 60,106 190,98 226,92 268,12 312,-24 440,-34 526,-20 552,6 520,88 640,98 736,118 772,160 768,210 720,228 60,228 20,216')),
        (blue, sm('24,178 34,130 72,114 196,108 236,98 278,18 318,-14 440,-24 520,-10 538,8 508,96 640,108 728,126 760,164 758,186 400,192')), (sky, sm('56,126 200,114 250,106 246,118 200,126 70,138'), sm('300,-4 440,-18 514,-4 440,-8 320,4'), sm('520,104 640,112 720,132 640,124 520,116')),
        (glass, pg('262,96 296,22 322,4 386,0 386,96'), pg('404,96 404,0 478,2 506,14 482,96')), (pane, pg('280,88 310,26 342,14 306,88'), pg('418,88 418,14 446,12 434,88')),
        (blue2, R('395,-4 395,214', 8, 8, False), R('486,108 504,210', 6, 6, False), R('246,108 240,170', 6, 6, False)),
        (chrome, B(30, 158, 724, 10), sm('-8,198 12,186 70,190 70,212 12,216'), sm('704,196 776,188 796,200 780,218 704,212'), B(414, 134, 36, 9)),
        (rubber, C(156, 222, 66), C(622, 222, 66)), (chrome, C(156, 222, 36), C(622, 222, 36)), (rubber, C(156, 222, 13), C(622, 222, 13)),
        (chrome, C(748, 144, 30, 1.1)), (lamp, C(756, 144, 23, 1.1)), ('#c4452f', C(26, 146, 14, 1.5))]
    at = dict(x=226, y=300, s=1.0, r=23)
    beam = [('#f6dc92', T(C(764, 146, 62), **at))]
    trunk = [
        (dark, sm('330,1100 420,1030 456,900 436,780 470,660 560,610 670,620 760,680 776,800 748,920 780,1020 880,1100')), (bark, sm('366,1096 448,1034 484,900 462,780 494,682 566,636 660,644 736,698 750,800 722,920 752,1024 832,1096')),
        (light, sm('480,1080 512,960 498,820 520,720 552,690 540,820 552,960 530,1080'), R('650,700 668,820 648,940 684,1060', 18, 10)), (dark, R('596,690 606,800 588,900 610,1010 594,1090', 14, 8), R('712,740 700,840 712,920', 12, 6), sm('590,810 640,790 668,826 646,870 600,864'), R('470,1030 436,1070 396,1094', 10, 6), R('744,1036 790,1084', 10, 6), R('520,900 536,960 526,1020', 9, 6))]
    front = [*bough('520,760 400,780 270,740 150,620', 96, 54), *bough('700,790 830,820 960,760 1040,660', 92, 52), *fist(130, 590, 1.2, -36), *fist(1056, 628, 1.15, 26),
        withes(330, 780, 4, 190, leaf, 7), withes(240, 730, 3, 150, leaf2, 9), withes(880, 800, 4, 180, leaf, 8), withes(980, 750, 3, 140, leaf2, 10),
        (leaf2, *[T(sm('0,0 14,-9 36,0 14,9'), x=x, y=y, s=1.3, r=r) for x, y, r in ((60, 780, 30), (1100, 860, 60), (330, 190, 60), (800, 150, -20), (440, 130, 20), (90, 400, -40), (1090, 380, 20))])]
    save('car-in-a-tree', [*behind, *trunk, *beam, *TT(car, **at), *front])

def statue():
    # What the memorial turns into: a man with untidy hair and glasses, a woman with long hair and their baby, of one stone, with caps of snow.
    ask = [
        {'kind': 'woman', 'seed': 'lily', 'told': {'skin': 'light', 'colour': 'grey', 'looks': ['long hair', 'blond hair', 'long dress'], 'pose': {'lean': -1, 'head': 12, 'near': [8, 82], 'far': [30, 72], 'legs': [[-3, -7], [11, 0]], 'hands': ['fist', 'fist'], 'full': True, 'busy': True}}},
        {'kind': 'man', 'seed': 'james', 'told': {'skin': 'light', 'colour': 'grey', 'looks': ['tousled hair', 'glasses', 'grey hair', 'robe'], 'pose': {'lean': 4, 'head': 12, 'near': [-14, 8], 'far': [34, 70], 'legs': [[-7, -10], [10, 3]], 'hands': ['open', 'flat'], 'full': True, 'busy': True}}}]
    her, him = json.loads(subprocess.run(['node', str(Path(__file__).with_name('people.mjs')), json.dumps(ask)], capture_output=True, text=True, check=True).stdout)
    tones = ['#4f555f', '#7f8790', '#9ca3ab', '#b3b8bb']  # only the snow is lighter than what shines at night
    def hewn(c):
        v = (int(c[1:3], 16) * .3 + int(c[3:5], 16) * .59 + int(c[5:7], 16) * .11) / 255
        return tones[0 if v < .3 else 1 if v < .52 else 2 if v < .74 else 3]
    def stand(leaves, x, y, sx, s=1.0):
        return [(hewn(c), *[''.join(P([(x + sx * s * a, y + s * b) for a, b in r]) for r in shape if len(r) > 2) for shape in shapes]) for c, shapes in leaves[1:]]
    foot = 700
    # The baby is what it is about, so it is larger and paler than the rest: on her arm, wrapped in a shawl, and with a dark edge round it.
    pale = '#dfe4e6'
    baby = [(tones[3], sm('322,290 352,276 392,292 436,328 464,372 448,402 410,404 362,376 328,336')), (tones[1], R('330,322 372,322 404,294', 8, 8), R('366,372 404,364 438,334', 8, 8)),
        (tones[3], C(352, 250, 47)), (pale, C(347, 254, 37)), (tones[0], C(334, 250, 5), C(358, 248, 5), R('336,267 347,272 358,265', 6, 6)), (pale, C(318, 316, 13))]
    arm = [(tones[2], R('486,330 492,382 452,412 384,404', 28, 22)), (pale, C(376, 401, 14, .85))]
    two = [*stand(him, 214, foot, 1), *stand(her, 500, foot, -1), halo(baby, 9, tones[0]), *baby, halo(arm, 6, tones[0]), *arm]
    a = area(two)
    # Snow lies wherever something looks up at the sky.
    def snow(a, deep, least):
        from shapely.affinity import translate
        cap = a.difference(translate(a, 0, deep)).buffer(-5).buffer(8)
        return unary_union([g for g in (cap.geoms if hasattr(cap, 'geoms') else [cap]) if g.area > least and g.bounds[1] < 200])
    caps = snow(a, 26, 700)
    plinth = [
        (tones[1], pg('70,706 640,706 640,742 70,742')), (tones[2], pg('96,742 614,742 614,960 96,960')), (tones[1], pg('540,742 614,742 614,960 540,960'), pg('140,780 500,780 500,924 140,924')), (tones[2], pg('152,792 488,792 488,912 152,912')), (tones[3], pg('70,706 640,706 640,718 70,718'), pg('40,960 670,960 670,976 40,976')), (tones[1], pg('40,976 670,976 670,1010 40,1010')),
        ('#f4f8fc', sm('60,712 90,690 170,696 260,688 360,697 450,688 560,694 630,690 652,712 640,730 610,720 580,734 530,718 460,728 400,716 330,728 260,716 200,732 150,718 100,730'), sm('30,966 60,944 110,950 96,960 330,962 614,960 610,948 660,946 682,966 660,980 560,970 420,980 300,970 160,982 60,976'))]
    save('statue-of-a-family', [halo(two, 7, tones[0]), *two, ('#f4f8fc', cut(caps, 500)), *plinth])

def crowns():
    # The chest of the treasure without its coins: the trunk of travelling actors, with the crowns they play kings in and the real one on top.
    from pen import OUT
    chest = [(c, d) for c, d in re.findall(r'<path fill="(#[0-9a-f]{6})"[^>]*? d="([^"]*)"', (OUT / 'treasure-chest.svg').read_text())][:6]
    crown = [(c, d) for c, d in re.findall(r'<path fill="(#[0-9a-f]{6})"[^>]*? d="([^"]*)"', (OUT / 'crown.svg').read_text())]
    absolute = lambda d: ''.join(P([(float(a), float(b)) for a, b in re.findall(r'(-?[\d.]+) (-?[\d.]+)', r)]) for r in d.split('Z') if r.strip())
    chest, crown = [[(c, absolute(d)) for c, d in q] for q in (chest, crown)]
    def put(x, y, s, r, tone={}, least=0): return [(tone.get(c, c), T(d, x=x, y=y, s=s, r=r)) for c, d in crown if area([(c, d)]).area > least]
    tin = {'#d3a13a': '#9aa3ab', '#ecc870': '#c4cbd0', '#a5752a': '#737c85', '#7f2426': '#2c4a63', '#a8322d': '#3d6f8e', '#f1e3c4': '#e3e7ea', '#2f5b45': '#7f2426', '#3d6f8e': '#a8322d', '#5f8fae': '#c4573a', '#c4573a': '#5f8fae'}
    copper = {'#d3a13a': '#b5673a', '#ecc870': '#d99468', '#a5752a': '#834322', '#7f2426': '#2f5b45', '#a8322d': '#4b7d5f', '#2f5b45': '#efe5d2'}
    save('trunk-of-crowns', [*chest, *put(72, 132, .46, -12, tin, 900), *put(376, 78, .46, 12, copper, 900), *put(172, 46, .6, 0, {}, 500), ('#d3a13a', B(36, 316, 608, 30)), ('#ecc870', B(40, 318, 600, 7)), ('#d3a13a', pg('286,330 394,330 394,360 286,360'))])

def wolf():
    # The wolf, sitting on nothing but looking up: only its neck and head are turned.
    from pen import OUT
    parts = [(c, ''.join(P([(float(a), float(b)) for a, b in re.findall(r'(-?[\d.]+) (-?[\d.]+)', r)]) for r in d.split('Z') if r.strip())) for c, d in re.findall(r'<path fill="(#[0-9a-f]{6})"[^>]*? d="([^"]*)"', (OUT / 'wolf.svg').read_text())]
    x0, y0 = 890, 330
    def turn(d, r=-34):
        a = math.radians(r); out = ''
        for ring in rings(d):
            q = []
            for x, y in ring:
                # nothing behind the shoulders moves, the head does so altogether, and the neck comes along
                k = max(0, min(1, (x - 740) / 170)) * max(0, min(1, (560 - y) / 190)); k = k * k * (3 - 2 * k)
                c, s = math.cos(a * k), math.sin(a * k)
                q.append((x0 + (x - x0) * c - (y - y0) * s, y0 + (x - x0) * s + (y - y0) * c + 120))
            out += P(q)
        return out
    save('wolf-looking-up', [(c, turn(d)) for c, d in parts])

ALL = {'trunk-of-crowns': crowns, 'wolf-looking-up': wolf, 'house-elf': elf, 'silver-lynx': lynx, 'chest-on-little-legs': luggage, 'clay-golem': golem, 'flash-camera': flash, 'tiny-fairy': fairy, 'car-in-a-tree': tree_car, 'statue-of-a-family': statue}
if __name__ == '__main__':
    for n in sys.argv[1:] or ALL: ALL[n]()
