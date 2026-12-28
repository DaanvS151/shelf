"""Fantasy: the common room of an old inn for wizards and travellers, late on a winter evening.

A wall of books beside you on the left with a gallery over it, the chimney with a good fire in the middle, a tall leaded window on snow, a lake and a far
castle; two deep chairs, a round table with books that wait. Look round to the right: a winding stair, a sofa, a round green door on a warm passage."""

import papers
from house import *  # noqa: F403
from kit import *  # noqa: F403

RED, GREEN, BROWN = (0.082, 0.0035, 0.006), (0.020, 0.065, 0.040), (0.13, 0.050, 0.020)
H = 4.0  # the ceiling
X0, X1, Y1 = -2.15, 3.55, 5.6  # left wall, right wall, far wall; the wall behind the eye is at -1.5


def drawn(name, how, *a, **k):
    """A picture of papers.py, made once."""
    path = library.GR / "tmp" / "drawn" / f"{name}.png"
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        how(path, *a, **k)
    return path


def quilt(path):
    """Two pieces of patchwork sewn together: a blanket for a chair."""
    import cv2

    a, b = (cv2.imread(str(drawn(f"patch{k}", papers.patchwork, k, 5))) for k in (7, 8))
    cv2.imwrite(str(path), np.vstack([a, b]))


def on(x, y, deg=0, z=0):
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(deg), 4, "Z")


class Stuffs:
    """What this room is made of."""

    def __init__(self):
        self.plaster = plaster_clay(value=1.75, tint=(1.28, 1.26, 1.17), colourful=0.40)
        self.oak = material("walnut_veneer", size=1.1, across=True, tint=(0.92, 0.86, 0.72), value=0.66, worn=0.9, dirt=0.6, dust=0.10, rough=1.15)
        self.table = oak(colourful=1.0, tint=(1.22, 0.96, 0.66), value=0.72, coat=0.22, worn=0.8, vary=0.05)
        self.beam = oak_old(value=0.95)
        self.wheel = oak_old(value=0.55, colourful=0.8)
        self.stone = stone(tint=(0.95, 0.91, 0.84), value=0.95, colourful=0.45)
        self.iron, self.brass = metal("iron", 0.35), metal("brass", 0.55, 0.5)
        self.green = painted_wood((0.022, 0.075, 0.040))


def build(r):
    r.look, r.air = (-3, -1), "embers"
    s = Stuffs()
    shell(r, s)
    far_wall(r, s)
    left_wall(r, s)
    right_side(r, s)
    seats(r, s)
    table(r, s)
    lights(r, s)
    # the lamps are as orange as real candles; the film takes some of that back, so that plaster stays cream and green stays green
    r.how.update(exposure=2.72, white=(0.74, 1.0, 1.6), weights={"candle": (0.62, 0.73, 1.28), "fire": (1.15, 0.80, 0.42), "lamp": (1.18, 1.36, 2.15), "window": (0.85, 0.9, 0.9)})


def shell(r, s):
    boards = floorboards(value=0.80, tint=(1.0, 0.86, 0.70), colourful=0.8)
    sheet([(X0 - 0.5, -2, 0), (X1 + 0.5, -2, 0), (X1 + 0.5, Y1 + 0.6, 0), (X0 - 0.5, Y1 + 0.6, 0)], boards, "old_wood_floor", 0.008, step=0.02, uneven=0.012, dirt=0.4)
    sheet([(X1 + 0.5, -2, H + 0.05), (X0 - 0.5, -2, H + 0.05), (X0 - 0.5, Y1 + 0.6, H + 0.05), (X1 + 0.5, Y1 + 0.6, H + 0.05)], s.plaster, "clay_plaster", 0.02, step=0.04, uneven=0.04)
    beams([((X0, y, H - 0.12), (X1, y + 0.05, H - 0.12)) for y in (0.8, 2.3, 3.8, 5.3)], 0.24, s.beam, joists=[((x, -1.5, H - 0.02), (x + 0.03, Y1, H - 0.02)) for x in np.arange(X0 + 0.3, X1, 0.6)])
    wall([(X1 + 0.2, -1.5), (X0 - 0.2, -1.5)], H + 0.2, s.plaster, step=0.1)
    rug((-0.15, 3.40, 0), 2.2, 2.7, picture=drawn("carpet", papers.carpet, seed=3), turn=4)


def far_wall(r, s):
    win = Hole("gothic", 1.63 - X0, 0.74, 1.27, 3.0)
    w = wall([(X0, Y1), (X1 + 0.3, Y1)], H + 0.2, s.plaster, "clay_plaster", 0.02, [win], step=0.02)
    reveal(w, win, 0.44, s.plaster)
    tall_window(r, w, win, s.beam, 3, deep=0.24, weather="snow")
    surround(w, win, s.stone, 0.13, long=0.26)
    night_view(r, w, win, ART / "castle-night.webp", moon=7, moon_from=(0.50, 33))
    at = w.at(win.s)
    block((1.50, 0.40, 0.07), s.stone, at @ Matrix.Translation((0, 0.06, win.z - 0.03)), round_=0.014, rough=0.005, step=0.025, dirt=0.2)
    snow_on(at @ Matrix.Translation((0, 0.29, win.z)), 1.25, 0.14, 0.10)
    for x, wide in ((-0.40, 0.34), (0.02, 0.36), (0.44, 0.33)):  # and in the corners of the lights
        snow_on(at @ Matrix.Translation((x, 0.258, win.z + 0.05)), wide, 0.03, 0.05, salt=int(x * 10) + 9)
    jar_candle(r, at @ Vector((-0.44, 0.02, win.z + 0.005)), 0.15, 0.046)
    jar_candle(r, at @ Vector((-0.31, -0.05, win.z + 0.005)), 0.10, 0.040, tint=(1.0, 0.75, 0.45))
    r.stand(at @ Vector((0.30, 0.02, win.z + 0.006)), 5, 14, 0.24)

    z = hearth(r, on(-0.55, Y1 - 0.55), 1.05, 0.86, 0.55, 1.5, H, s.plaster, s.stone, s.beam, s.iron, watts=80)
    face = Y1 - 0.55
    model("coffee_pot", (-1.16, face - 0.25, 0.14), 200, size=0.25)
    # the mantel: not crowded
    hanging(on(-0.56, face - 0.035, 0, 3.02), 0.80, 1.38, drawn("stag", papers.tapestry), rod=s.brass)
    for x, y, high, rad in ((-1.25, -0.10, 0.20, 0.023), (-1.17, -0.17, 0.11, 0.026), (0.17, -0.12, 0.16, 0.022), (0.10, -0.18, 0.08, 0.026)):
        lathe([(0.0005, 0), (0.045, 0.002), (0.050, 0.010), (0.047, 0.010), (0.030, 0.005), (0.0005, 0.004)], s.brass, (x, face + y, z), sides=28)
        candle(r, (x, face + y, z + 0.005), high, rad)
    model("dragon_statuette", (-0.98, face - 0.09, z), 12, size=0.27)
    model("armillary_big", (-0.10, face - 0.10, z), 20, size=0.40)
    r.stand((-0.60, face - 0.12, z), 4, 11, 0.24)
    r.stand((-0.38, face - 0.11, z), -5, 12, 0.22)
    # pegs on the chimney: a hat that has seen weather, and the astrolabe
    for x, high in ((-1.15, 2.62), (0.04, 2.55)):
        peg(on(x, face, 0, high), s.oak)
    pointed_hat((-1.15, face - 0.13, 2.56), turn=90, lean=62, size=0.36)
    hung = on(0.04, face - 0.055, 0, 2.21)
    model("astrolabe", hung @ Matrix.Rotation(math.radians(-90), 4, "Z"), upright=Matrix.Rotation(math.radians(31.4), 3, "Y"), size=0.30, tint=(0.95, 0.60, 0.24), value=0.42, rough=2.2)
    tube([hung @ Vector((0, 0.0, 0.29)), hung @ Vector((0, -0.02, 0.345))], 0.002, s.iron)

    rows = [0.12, 0.45, 0.78, 1.11, 1.44, 1.77, 2.10, 2.43]
    bookcase(r, on(-2.10, Y1 - 0.325), 0.74, rows, 0.26, s.oak, top=2.76, ranks=[None, None, None, 6, 5, 7, None, None])
    bookcase(r, on(0.27, Y1 - 0.325), 0.56, rows, 0.26, s.oak, top=2.78, lean=0.4, ranks=[None, None, 8, 3, 2, 4, None, None])
    f = Y1 - 0.315
    for k, z_ in enumerate(rows):  # the house's own books, and a few things between them
        if k not in (3, 4, 5):
            tomes((-2.07, f, z_), (-1.39, f, z_), 0.25, 0.28, 20 + k)
    for k, z_ in ((0, rows[0]), (1, rows[1]), (7, rows[7])):
        tomes((0.30, f, z_), (0.80, f, z_), 0.25, 0.28, 40 + k)
    odds((0.30, f, 2.10), (0.80, f, 2.10), 0.25, 0.28, 33, ("tomes", "bottle", "candle"), r=r)


def left_wall(r, s):
    w = wall([(X0, -1.5), (X0, Y1)], H + 0.2, s.plaster, "clay_plaster", 0.02, step=0.03)
    rows = [0.12, 0.45, 0.78, 1.11, 1.44, 1.77]
    near_, far_ = [None] * 6, [None, None, None, None, 1, None]  # the owner's own only where the first view sees them
    share = 0.30
    for y, ranks, lean in ((1.55, near_, 0.0), (3.25, far_, -0.25)):
        bookcase(r, on(-1.86, y, 90), 1.55, rows, 0.27, s.oak, top=2.08, ranks=ranks, lean=lean, part=(share, 1.0))
        side = (0, share - 0.01)
        for k, (z, rank) in enumerate(zip(rows, ranks, strict=True)):
            line = lambda p, q, z=z, y=y: ((-1.872, y + 0.03 + 1.49 * p, z), (-1.872, y + 0.03 + 1.49 * q, z))
            salt = int(y * 10) + k
            if rank is not None:  # what is left of the board with the owner's books
                tomes(*line(*side), 0.26, 0.28, salt)
            elif (k + int(y)) % 3 == 0:  # things in the middle of the row
                p = 0.30 + 0.25 * (k % 2)
                tomes(*line(0, p), 0.26, 0.28, salt)
                odds(*line(p + 0.01, p + 0.27), 0.26, 0.26, salt, (("jar", "scrolls"), ("box", "candle", "bottle"))[k % 2], full=1.0, r=r)
                tomes(*line(p + 0.28, 1), 0.26, 0.28, salt + 50)
            else:
                tomes(*line(0, 1), 0.26, 0.28, salt)
    # the gallery over it
    planks([(X0, 1.3, 2.32), (-1.45, 1.3, 2.32), (-1.45, 5.0, 2.32), (X0, 5.0, 2.32)], s.oak, along=False)
    timber((-1.47, 1.3, 2.23), (-1.47, 5.02, 2.235), 0.12, 0.18, s.beam, round_=0.015, rough=0.009, waney=0.01)
    for y in (1.42, 3.17, 4.9):
        timber((X0, y, 2.24), (-1.44, y, 2.24), 0.11, 0.13, s.beam, round_=0.014, rough=0.008)
    railing([(-1.48, 4.98, 2.34), (-1.48, 3.8, 2.34), (-1.48, 2.6, 2.34), (-1.48, 1.35, 2.34)], 0.80, s.oak)
    for y, wide in ((1.45, 1.05), (3.95, 1.00)):
        c = on(X0 + 0.30, y, 90, 2.335)
        bookcase(r, c, wide, [0.06, 0.38, 0.70], 0.24, s.oak, top=1.04, tell=False)
        for k, z in enumerate((0.06, 0.38, 0.70)):
            tomes(c @ Vector((0.03, 0.01, z)), c @ Vector((wide - 0.03, 0.01, z)), 0.23, 0.27, int(y * 10) + 100 + k)
    hanging(on(X0 + 0.035, 3.2, 90, 3.62), 0.95, 1.05, drawn("moon", papers.tapestry, "moon", 900, 1000, 5, ((26, 40, 70), (70, 18, 22), (196, 150, 74), (216, 198, 156), (40, 60, 46))), rod=s.brass)
    jar_candle(r, (-1.60, 4.35, 2.337), 0.14, 0.045)
    jar_candle(r, (-1.60, 2.95, 2.337), 0.12, 0.042, tint=(1.0, 0.75, 0.45))
    hanging(on(X0 + 0.035, 1.17, 90, 2.10), 0.60, 1.25, drawn("tree2", papers.tapestry, "tree", 700, 1400, 4, ((30, 58, 40), (20, 28, 44), (196, 146, 66), (214, 194, 150), (60, 80, 46))), rod=s.brass)
    # lamps under the gallery, for the books
    for y in (2.15, 3.95):
        lantern(r, (-1.36, y, 1.93), 25, 0.24, hang=2.2)
        lamp((-1.15, y, 1.80), 9, warm(2500), 0.10, "lamp")
    del w


def right_side(r, s):
    cy, cz, rad = 2.85, 0.96, 0.76
    door = Hole("round", Y1 - cy, cz, 2 * rad, 0)
    w = wall([(X1, Y1), (X1, -1.5)], H + 0.2, s.plaster, "clay_plaster", 0.02, [door], step=0.025)
    at = round_door(w, door.s, cz, rad, s.green, s.beam, s.iron, s.stone, s.plaster, ajar=80, hinge=-1, floor_=s.oak)
    lantern(r, at @ Vector((0.34, 1.05, 0.34)), 30, 0.24, hang=(at @ Vector((0, 0, 1.0))).z)
    lamp(at @ Vector((0.3, 1.0, 0.30)), 26, warm(2500), 0.12, "lamp")
    lamp(at @ Vector((0.0, 2.7, 0.2)), 18, warm(2300), 0.12, "lamp")
    block((0.9, 0.34, 0.16), s.stone, at @ Matrix.Translation((0, -0.14, -cz + 0.08)), round_=0.02, rough=0.007, step=0.03, dirt=0.4)
    # up to the other gallery, which goes on behind you
    newel = (2.78, 4.52, 0)
    winding_stair(r, newel, 0.70, 12, 0.195, 212, -282, s.oak)
    planks([(2.74, -1.0, 2.32), (X1, -1.0, 2.32), (X1, 3.86, 2.32), (2.74, 3.86, 2.32)], s.oak, along=False)
    timber((2.76, 3.88, 2.23), (2.76, -1.0, 2.23), 0.12, 0.18, s.beam, round_=0.015, rough=0.009)
    timber((2.74, 3.80, 2.23), (X1, 3.80, 2.23), 0.12, 0.17, s.beam, round_=0.015, rough=0.009)
    railing([(2.78, 3.72, 2.34), (2.78, 2.6, 2.34), (2.78, 1.4, 2.34), (2.78, 0.2, 2.34)], 0.80, s.oak)
    for k, high in ((2, 0.10), (6, 0.13)):
        a = math.radians(212 - 282 * (k + 0.5) / 12)
        jar_candle(r, (newel[0] + 0.55 * math.cos(a), newel[1] + 0.55 * math.sin(a), 0.195 * (k + 1) + 0.002), high, 0.040)
    jar_candle(r, (2.90, 3.3, 2.337), 0.13, 0.044)
    lantern(r, (2.66, 3.80, 1.86), 10, 0.27, hang=2.16)
    besom((3.30, 3.92, 0.01), (3.50, 3.86, 1.50))
    paper(drawn("map", papers.old_map, seed=6), on(X1 - 0.012, 1.62, -90, 1.62), 0.62, 0.46)
    treasure = model("treasure_chest", (3.10, 1.25, 0), -80, size=0.85)
    jar_candle(r, treasure.on(0.99, -0.1), 0.13, 0.044)


def seats(r, s):
    a = model("wing_chair_2", (-0.98, 3.55, 0), 56, size=1.16, cover=RED, velvet_=0.5)
    b = model("ArmChair_01", (0.66, 3.75, 0), -50, size=1.12, cover=GREEN, velvet_=0.5, light=0.22)
    c = on(-0.98, 3.55, 56)
    cushion(c @ Matrix.Translation((0.03, 0.10, 0.63)) @ Matrix.Rotation(math.radians(68), 4, "X") @ Matrix.Rotation(math.radians(8), 4, "Z"), 0.38, picture=drawn("patch2", papers.patchwork, 2, 4))
    r.stand(b.root.matrix_world @ Vector((0.0, -0.02, 0.50)), -46, 24, 0.23)
    # leather sofa under the gallery on the right
    sofa = model("chesterfield_sofa", (2.16, 1.72, 0), -78, size=1.95, cover=BROWN, rough=1.15)
    c = sofa.root.matrix_world
    for x, y, z, t, k in ((-0.55, 0.10, 0.60, 10, 1), (-0.22, 0.06, 0.58, -8, 3), (0.60, 0.10, 0.59, -14, 2)):
        cushion(c @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(66), 4, "X") @ Matrix.Rotation(math.radians(t), 4, "Z"), 0.40, picture=drawn(f"patch{k}", papers.patchwork, k, {1: 5, 2: 4, 3: 6}[k]))
    r.stand(c @ Vector((0.22, -0.10, 0.47)), -72, 30, 0.23)
    del a
    # a low stool between the chairs with the game
    stool = model("wooden_stool_01", (-0.10, 3.10, 0), 20, size=0.46)
    odd_game((-0.10, 3.10, stool.size[2]), 20, 0.15)
    lantern(r, (1.62, 4.55, 0.0), 30, 0.30, watts=3)
    jar_candle(r, (1.84, 4.72, 0.0), 0.13, 0.046, tint=(1.0, 0.75, 0.45))
    # somebody has only just got up
    c = b.root.matrix_world
    drape((0.56, 1.12), c @ Vector((0.40, -0.02, 1.0)), None, over=[b], turn=-50 + 90, frames=40, thick=0.012, bend=0.15, step=0.022, picture=drawn("quilt", quilt))
    open_book(on(-0.98, 3.55, 56) @ Matrix.Translation((0.02, -0.20, 0.515)), 25, cloth=(0.03, 0.05, 0.10))
    model("boots", (0.02, 4.72, 0.14), 28)
    model("firewood", (0.60, 4.98, 0), 8, size=0.52)


def table(r, s):
    """The heavy round table before you."""
    x, y, z, rad = 0.13, 1.60, 0.70, 0.49
    o = Vector((x, y, 0))
    n = 6
    cuts = np.linspace(-rad, rad, n + 1)
    turn = on(x, y, 14, z - 0.024)
    top = stained(s.table, [(-0.26, -0.24, 0.041, 0.8), (0.02, -0.40, 0.043, 0.6), (0.07, -0.37, 0.043, 0.5), (0.33, -0.22, 0.036, 0.6), (-0.40, 0.02, 0.043, 0.7)])
    for a, b in zip(cuts[:-1], cuts[1:], strict=True):  # six old boards sawn round
        m = (a + b) / 2

        def sawn(p, m=m):
            w = np.clip(p[:, 1] + m, -rad + 0.001, rad - 0.001)
            return np.stack([p[:, 0] * 2 * np.sqrt(np.maximum(rad**2 - w**2, 1e-6)), w, p[:, 2]], 1)

        block((1.0, b - a - 0.0022, 0.048), top, turn, shape=sawn, round_=0.007, rough=0.0022, step=0.016, worn=0.9, dirt=0.12, name="top", whole=True)
    lathe([(0.0005, 0.66), (0.24, 0.66), (0.24, 0.64), (0.13, 0.62), (0.075, 0.53), (0.12, 0.40), (0.085, 0.24), (0.12, 0.17), (0.12, 0.12), (0.0005, 0.12)][::-1], s.table, o, sides=44)
    for k in range(3):
        a = math.radians(k * 120 + 35)
        d = Vector((math.cos(a), math.sin(a), 0))
        timber(o + d * 0.06 + Vector((0, 0, 0.17)), o + d * 0.44 + Vector((0, 0, 0.045)), 0.09, 0.09, s.table, round_=0.018, name="leg")
    p = lambda dx, dy, h=0.0: (x + dx, y + dy, z + h)
    # four covers on two sloping rests, towards the eye
    book_rest(r, p(-0.180, -0.19), 0.325, s.oak, turn=7, lean=42)
    book_rest(r, p(0.180, -0.18), 0.325, s.oak, turn=-10, lean=42)
    paper(drawn("stars", papers.star_chart, seed=4), p(-0.08, 0.17, 0.003), 0.44, 0.44, turn=24, lying=True, curl=0.018)
    mug(p(-0.385, 0.06), 205)
    steam(p(-0.385, 0.06, 0.10), 0.09, 0.20, 0.022)
    crystal_ball(p(0.02, 0.30), 0.066, s.brass)
    h = tome(p(0.30, 0.18), 65, (0.19, 0.26, 0.052))
    h += tome(p(0.295, 0.185, h), 82, (0.17, 0.235, 0.040))
    candle(r, p(0.31, 0.19, h), 0.10, 0.026)
    quill(p(-0.17, 0.30), 40, 0.21)
    jar_candle(r, p(0.16, 0.37), 0.12, 0.042, tint=(1.0, 0.75, 0.45))


def lights(r, s):
    wheel_light(r, (0.12, 3.35, 2.98), 0.52, 10, s.wheel, s.iron, H - 0.26, fill=80, watts=1.0)
    lamp((0.6, -0.9, 1.9), 30, warm(2900), 0.4, "lamp", "SPOT", (0.2, 3.5, 0.4), spread=110)  # the lamps of the rest of the room, behind you
    for x, y, kind, k in ((-1.02, 3.70, "lavender", 1), (-0.72, 3.72, "sage", 2), (0.86, 3.70, "wheat", 3), (1.14, 3.72, "sage", 4), (1.42, 3.70, "lavender", 5)):
        herbs((x, y, H - 0.40 - 0.02 * (k % 3)), 0.38, stems=46, kind=kind, salt=k + 30)
