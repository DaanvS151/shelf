"""The kit of the genre rooms: the eye, the passes, and everything that rooms have in common. KIT.md tells how to use it.

    from kit import *
    def build(r):            # r: the Room; metres, x right, y away from you, z up; the eye is at (0, 0, r.eye)
        r.look = (-3, -2)
        ...
"""

import json
import math
import random
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

import library
import stuff
from build import *  # noqa: F403
from build import card, curve, grid_faces, lathe, new, noise3, place, rng, timber, tube
from stuff import *  # noqa: F403
from stuff import Nodes, blank, light_stuff, metal, plain, wax

ART = Path(__file__).parent / "art"
from develop import LAT, LON  # noqa: E402  (how much of the room the picture shows)


class Room:
    """What the app has to know about a room, gathered while it is built."""

    def __init__(self, key):
        self.key, self.eye, self.look, self.air = key, 1.5, (0, -1), "dust"
        self.boards, self.stands, self.flames, self.window = [], [], [], None
        self.how = {"exposure": 0.0, "weights": {}, "white": (1, 1, 1)}  # for develop.py
        self.samples = 1.0  # a room with much glass may want 1.5

    # -------------------------------------------------- where things are

    def far(self, lon, dist, z=None):
        """The point in the direction ``lon`` (degrees, right is positive) at ``dist`` metres over the floor."""
        a = math.radians(lon)
        p = (dist * math.sin(a), dist * math.cos(a))
        return p if z is None else (*p, z)

    def angle(self, p):
        """lon, lat of a point as the eye sees it, in degrees."""
        x, y, z = p[0], p[1], p[2] - self.eye
        return round(math.degrees(math.atan2(x, y)), 2), round(math.degrees(math.atan2(z, math.hypot(x, y))), 2)

    # -------------------------------------------------- what the app gets

    def board(self, a, b, high, deep, rank):
        """A shelf for the genre's books: a, b the left and right front corner of the top of the wood; free height; depth."""
        self.boards.append({"at": tuple(a), "to": tuple(b), "high": high, "deep": deep, "rank": rank})

    def stand(self, at, turn=0.0, lean=12.0, high=0.23):
        """A book with its cover to you: the middle of its foot; turn: which way it looks (0: straight at -y, along the line to an eye in front of it;
        positive: to the right as you look at it); lean: how far it leans back; high: how tall it may be."""
        self.stands.append({"at": tuple(at), "turn": turn, "lean": lean, "high": high})

    def flame(self, at, size):
        """Where something flickers: a place and its size in metres."""
        d = math.dist(at, (0, 0, self.eye))
        lon, lat = self.angle(at)
        self.flames.append([lon, lat, round(math.degrees(size / d), 2)])

    def pane(self, corners, weather="none"):
        """The window: four corners from the top left, clockwise."""
        self.window = {"quad": [list(self.angle(c)) for c in corners], "weather": weather}

    def data(self):
        t = lambda p: [round(p[0], 4), round(p[2], 4), round(-p[1], 4)]  # to the app's axes: y up, z towards you
        out = {
            "key": self.key, "eye": [0, round(self.eye, 3), 0], "span": {"lon": list(LON), "lat": list(LAT)}, "look": list(self.look),
            "boards": [{**b, "at": t(b["at"]), "to": t(b["to"]), "high": round(b["high"], 3), "deep": round(b["deep"], 3)} for b in self.boards],
            "stands": [{**s, "at": t(s["at"]), "high": round(s["high"], 3)} for s in self.stands],
            "flames": self.flames, "air": self.air,
        }  # fmt: skip
        return {**out, "window": self.window} if self.window else out


# ------------------------------------------------------------------ light


def group(ob, name):
    """Puts a light (or a thing that shines) in a group. "fire" and "candle" flicker in the app; "window", "lamp", "fill" don't."""
    layer = bpy.context.view_layer
    if name not in [g.name for g in layer.lightgroups]:
        layer.lightgroups.add(name=name)
    ob.lightgroup = name
    return ob


def air(ob):
    """Flames and glass: the depth map looks through them."""
    ob["air"] = True
    return ob


def lamp(at, watts, colour=(1, 0.62, 0.3), size=0.03, group_="lamp", kind="POINT", aim=None, wide=None, spread=180, seen=False):
    """A source of light. kind POINT, SPOT or AREA (``wide``: (width, height)); aim: the point it looks at."""
    d = bpy.data.lights.new("light", kind)
    d.energy, d.color = watts, colour
    ob = bpy.data.objects.new("light", d)
    if kind == "AREA":
        d.shape, d.size, d.size_y = "RECTANGLE", *(wide or (size, size))
        d.spread = math.radians(spread)
    elif kind != "SUN":
        d.shadow_soft_size = size
        if kind == "SPOT":
            d.spot_size, d.spot_blend = math.radians(spread), 0.6
    bpy.context.scene.collection.objects.link(ob)
    ob.location = at
    if aim is not None:
        ob.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    ob.visible_camera = seen
    return group(ob, group_)


def warm(kelvin):
    """The colour of something that glows: 1700 a coal, 1900 a candle, 2700 a bulb, 4000 the moon to the eye, 6500 daylight, 9000 a blue dusk."""
    t = kelvin / 100
    r = 255 if t <= 66 else 329.7 * (t - 60) ** -0.1332
    g = 99.47 * math.log(t) - 161.12 if t <= 66 else 288.12 * (t - 60) ** -0.0755
    b = 255 if t >= 66 else 0 if t <= 19 else 138.52 * math.log(t - 10) - 305.04
    c = [(max(0, min(255, v)) / 255) ** 2.2 for v in (r, g, b)]
    return tuple(max(v / max(c), 0.004) for v in c)


def outside(sky="qwantani_night", strength=1.0, turn=0.0, tint=(1, 1, 1), group_="window", seen=None, wide="1k"):
    """A real sky and land all round the room (any HDRI name of Poly Haven), which also gives its light through the windows.
    turn: degrees, to bring the right part of it before the window; seen: how bright it is to look at, when that must differ from its light."""
    w = bpy.data.worlds.new("outside")
    bpy.context.scene.world = w
    w.use_nodes = True
    n = Nodes(w.node_tree)
    back = w.node_tree.nodes["Background"]
    t = n.add("TexEnvironment", {"Vector": n.add("Mapping", {"Vector": n.add("TexCoord").outputs["Generated"], "Rotation": (0, 0, math.radians(turn))})})
    t.image = bpy.data.images.load(str(library.sky(sky, wide)))
    n.put(back.inputs[0], n.mixed(1.0, t.outputs[0], tuple(tint), "MULTIPLY"))
    if seen is None:
        back.inputs[1].default_value = strength
    else:
        path = n.add("LightPath")
        n.put(back.inputs[1], n.add("MapRange", {0: path.outputs["Is Camera Ray"], 3: strength, 4: seen}).outputs[0])
    layer = bpy.context.view_layer
    if group_ not in [g.name for g in layer.lightgroups]:
        layer.lightgroups.add(name=group_)
    w.lightgroup = group_
    return w


def view_behind(path, mid, wide, high, strength=1.0, turn=0.0, group_="window", lights=True, bright=8.0):
    """A picture of what is outside, on a card some metres behind the window (made by outside.py, or your own).
    bright: how much more the lightest points (moon, lit windows) shine than a picture can hold."""
    a = Matrix.Translation(mid) @ Matrix.Rotation(math.radians(turn), 4, "Z")
    c = [a @ Vector(v) for v in ((-wide / 2, 0, -high / 2), (wide / 2, 0, -high / 2), (wide / 2, 0, high / 2), (-wide / 2, 0, high / 2))]
    m, n, shader = blank("view")
    t = n.add("TexImage", {"Vector": n.add("UVMap", uv_map="uv").outputs[0]}, extension="EXTEND")
    t.image = stuff.image(path, True)
    n.put(m.node_tree.nodes["Material Output"].inputs[0], n.add("Emission", {"Color": t.outputs[0], "Strength": n.maths("MULTIPLY", n.between(n.add("SeparateColor", {0: t.outputs[0]}).outputs[0], 0.75, 1.0, 1.0, bright), strength)}))
    ob = air(group(card(c, m, name="view"), group_))
    ob.visible_diffuse = ob.visible_glossy = lights
    return ob


# ------------------------------------------------------------------ fire


def unlit(light, things):
    """This lamp does not shine on these things, and they throw no shadow of it: for lamps that help where nobody should see that they are there."""
    for attr in ("receiver_collection", "blocker_collection"):
        c = bpy.data.collections.new("unlit")
        for ob in things:
            c.objects.link(ob)
        for entry in c.collection_objects:
            entry.light_linking.link_state = "EXCLUDE"
        setattr(light.light_linking, attr, c)
    return light


def fire(r, at, wide=0.45, high=0.5, watts=60, turn=None, strength=1.0, seed_=1, logs=True, kelvin=1850, layers=3):
    """A wood fire: charred logs with glowing cracks, embers, and flames on cards that look at the eye. at: the middle of the hearth."""
    x, y, z = at
    ran = random.Random(seed_)
    turn = math.degrees(math.atan2(-x, y)) if turn is None else turn
    frame = Matrix.Translation(at) @ Matrix.Rotation(math.radians(turn), 4, "Z")
    own = set(bpy.data.objects)
    if logs:
        coal = _coal()
        for k, (a, b, rad) in enumerate((((-0.5, 0.05, 0.05), (0.48, 0.10, 0.06), 0.052), ((-0.40, -0.12, 0.045), (0.42, -0.10, 0.05), 0.045), ((-0.42, -0.06, 0.13), (0.30, 0.12, 0.17), 0.045), ((0.44, -0.13, 0.12), (-0.12, 0.14, 0.24), 0.038), ((-0.2, 0.16, 0.05), (0.36, 0.2, 0.1), 0.04))):
            p, q = (Vector((v[0] * wide, v[1] * wide * 1.3, v[2])) for v in (a, b))
            log(frame @ p, frame @ q, rad * (wide / 0.45) ** 0.5, coal, seed_ * 10 + k)
        for k in range(60):  # what has fallen through
            s = ran.uniform(0.008, 0.026)
            p = frame @ Vector((ran.gauss(0, 0.27) * wide, ran.gauss(-0.02, 0.17) * wide, s * 0.3))
            group(block((s * 1.5, s * 1.2, s), coal, (*p, ran.uniform(0, 180))[:3], round_=s * 0.3, rough=s * 0.2, step=s / 2, name="ember"), "fire")
    pictures = sorted(ART.glob("fire-*.png"))
    for k in range(layers):
        m = _flame_stuff(pictures[(seed_ + k) % len(pictures)], strength * ran.uniform(0.7, 1.1))
        w, h = wide * ran.uniform(0.85, 1.15), high * ran.uniform(0.95, 1.35)
        dx, dy = ran.uniform(-0.17, 0.17) * wide, (k / max(layers - 1, 1) - 0.5) * wide * 0.5
        flip = ran.choice((-1, 1))
        c = [frame @ Vector((dx + sx * w / 2 * flip, dy, sz * h + 0.03)) for sx, sz in ((-1, 0), (1, 0), (1, 1), (-1, 1))]
        ob = group(air(card(c, m, name="flame")), "fire")
        ob.visible_diffuse = ob.visible_shadow = False
    own = [ob for ob in bpy.data.objects if ob not in own]
    for dx, h, share in ((-0.18, 0.30, 0.3), (0.12, 0.38, 0.4), (0.02, 0.62, 0.3)):  # the light itself: some soft balls where the flames are
        unlit(lamp(frame @ Vector((dx * wide, -0.08 * wide, h * high)), watts * share, warm(kelvin), 0.07 * wide / 0.45, "fire"), own)  # so near they would bleach the logs
    r.flame(frame @ Vector((0, 0, high * 0.26)), max(wide, high) * 0.50)  # small: whatever is inside it wavers, a kettle too


def _flame_stuff(path, strength):
    m, n, shader = blank("flame")
    t = n.add("TexImage", {"Vector": n.add("UVMap", uv_map="uv").outputs[0]}, extension="CLIP")
    t.image = stuff.image(path)
    c = n.add("Gamma", {0: t.outputs[0], 1: 2.3}).outputs[0]
    heat = n.add("SeparateColor", {0: c}).outputs[0]
    dense = n.maths("MULTIPLY", heat, 0.75, clamp=True)  # a little of what is behind is hidden
    glow = n.add("Emission", {"Color": n.mixed(1.0, n.mixed(heat, (1.0, 0.30, 0.012), (1.0, 0.60, 0.11)), n.add("CombineColor", {0: heat, 1: heat, 2: heat}).outputs[0], "MULTIPLY"), "Strength": strength})
    n.put(m.node_tree.nodes["Material Output"].inputs[0], n.add("AddShader", {0: glow, 1: n.add("BsdfTransparent", {"Color": n.mixed(dense, (1, 1, 1), (0.25, 0.25, 0.25))})}))
    m.node_tree.nodes.remove(shader)
    return m


def _coal():
    """Wood that burns: black scales, grey ash on top, and fire in the cracks."""
    if "coal" in stuff._made:
        return stuff._made["coal"]
    m, n, shader = blank("coal")
    where = n.add("TexCoord").outputs["Object"]
    warped = n.add("VectorMath", {0: where, 1: n.add("VectorMath", {0: n.add("TexNoise", {"Vector": where, "Scale": 25.0, "Detail": 4.0}).outputs[1], "Scale": 0.02}, operation="SCALE").outputs[0]}, operation="ADD").outputs[0]
    cells = n.add("TexVoronoi", {"Vector": warped, "Scale": 75.0}, feature="DISTANCE_TO_EDGE").outputs[0]
    big = n.noise(where, 11, 5)
    up = n.add("SeparateXYZ", {0: n.add("NewGeometry").outputs["Normal"]}).outputs[2]
    ash = n.maths("MULTIPLY", n.between(up, 0.1, 0.9), n.between(n.noise(where, 34, 6), 0.46, 0.60))
    n.put(shader.inputs["Base Color"], n.mixed(ash, (0.016, 0.012, 0.010), (0.09, 0.08, 0.075)))
    shader.inputs["Roughness"].default_value = 0.85
    hot = n.maths("MULTIPLY", n.between(cells, 0.07, 0.0), n.between(big, 0.50, 0.68))
    under = n.maths("MULTIPLY", n.between(up, 0.1, -0.8), n.between(big, 0.38, 0.62))
    n.put(shader.inputs["Emission Strength"], n.maths("ADD", n.maths("MULTIPLY", hot, 1.1), n.maths("MULTIPLY", under, 0.7)))
    n.put(shader.inputs["Emission Color"], n.mixed(hot, (1, 0.22, 0.008), (1, 0.42, 0.03)))
    n.put(shader.inputs["Normal"], n.add("Bump", {"Strength": 1.0, "Distance": 0.004, "Height": n.maths("ADD", n.between(cells, 0, 0.14), n.noise(where, 60, 5))}))
    stuff._made["coal"] = m
    return m


def log(a, b, radius, mat, salt=0, group_="fire"):
    """A split or round log, not quite straight and not quite round."""
    a, b = Vector(a), Vector(b)
    w = np.linspace(0, 1, 26)
    pts = np.array([a.lerp(b, t) for t in w]) + np.stack([noise3(np.stack([w * 2, w * 0 + k, w * 0 + salt], 1)) for k in range(3)], 1) * radius * 0.5
    ob = tube(pts, radius * (1 + 0.15 * noise3(np.stack([w * 4, w * 0, w * 0 + salt], 1))), mat, sides=18, straight=True, name="log")
    v = np.array([p.co for p in ob.data.vertices])
    mid = np.array(a.lerp(b, 0.5))
    v += (v - mid) * 0 + np.stack([noise3(v, 22, salt + k, 3) for k in range(3)], 1) * radius * 0.28
    ob.data.vertices.foreach_set("co", v.ravel())
    ob.data.update()
    return group(ob, group_) if group_ else ob


def flame(r, at, high=0.034, strength=26.0, watts=0.9, lights=True, tell=True, group_="candle", lean=0.0):
    """The flame of a candle or a lamp, standing on its wick. at: the top of the wax."""
    t = np.linspace(0, 1, 18)
    rad = high * 0.21 * np.sin(np.pi * t**0.62) ** 0.9 * (1 - 0.35 * t) + 1e-4
    z = t * high
    m = stuff._made.get(("candle flame", strength))
    if not m:
        m, n, shader = blank("candle-flame")
        h = n.add("Attribute", attribute_name="lit").outputs["Fac"]
        ramp = n.add("ValToRGB", {0: h})
        e = ramp.color_ramp.elements
        e[0].position, e[0].color = 0.0, (0.03, 0.05, 0.16, 1)
        e[1].position, e[1].color = 1.0, (0.75, 0.21, 0.03, 1)
        for p, c in ((0.16, (0.12, 0.06, 0.05, 1)), (0.32, (0.62, 0.27, 0.075, 1)), (0.55, (1.0, 0.58, 0.22, 1)), (0.8, (1.0, 0.46, 0.13, 1))):
            q = e.new(p)
            q.color = c
        face = n.add("LayerWeight", {0: 0.35}).outputs["Facing"]
        full = n.maths("POWER", n.maths("SUBTRACT", 1.0, face, clamp=True), 0.8)
        glow = n.add("Emission", {"Color": ramp.outputs[0], "Strength": n.maths("MULTIPLY", full, strength)})
        n.put(m.node_tree.nodes["Material Output"].inputs[0], n.add("AddShader", {0: glow, 1: n.add("BsdfTransparent")}))
        stuff._made[("candle flame", strength)] = m
    foot = Vector(at) + Vector((0, 0, high * 0.12))
    ob = lathe(np.stack([rad, z], 1), m, None, sides=14, name="flame", marks=lambda v: {"lit": np.clip(v[:, 2] / high, 0, 1)})
    v = np.array([p.co for p in ob.data.vertices])
    v[:, 0] += (v[:, 2] / high) ** 2 * high * (lean + rng().normal(0, 0.05))
    ob.data.vertices.foreach_set("co", v.ravel())
    ob.matrix_world = Matrix.Translation(foot)
    ob.visible_diffuse = ob.visible_shadow = False
    group(air(ob), group_)
    tube([Vector(at) - Vector((0, 0, 0.004)), Vector(at) + Vector((0.0008, 0, high * 0.16)), Vector(at) + Vector((0.0025, 0, high * 0.3))], 0.0008, plain("wick", (0.02, 0.015, 0.012), 0.9, vary=0), sides=6, name="wick")
    if lights:
        lamp(foot + Vector((0, 0, high * 0.5)), watts, warm(1950), high * 0.18, group_)
    if tell:
        r.flame(foot + Vector((0, 0, high * 0.45)), high)


def candle(r, at, high=0.16, radius=0.019, lit=True, colour=(0.86, 0.74, 0.54), drips=5, watts=0.9, lean=0.0, tell=True):
    """A wax candle that has burnt for a while: a hollow top, runs of wax down its side. at: its foot."""
    ran = rng()
    m = wax(colour)
    prof = [(0.0005, 0), (radius * 0.98, 0), (radius, 0.003), (radius * 0.99, high * 0.5), (radius * 0.97, high - 0.004), (radius * 0.88, high), (radius * 0.68, high - 0.002), (radius * 0.35, high - 0.006), (0.0005, high - 0.007)]
    fine = np.vstack([np.linspace(prof[k], prof[k + 1], max(2, round(math.dist(prof[k], prof[k + 1]) / 0.006)) + 1)[:-1] for k in range(len(prof) - 1)] + [[prof[-1]]])
    ob = lathe(fine, m, None, sides=36, name="candle")
    v = np.array([p.co for p in ob.data.vertices])
    a, h = np.arctan2(v[:, 1], v[:, 0]), v[:, 2] / high
    rad = np.hypot(v[:, 0], v[:, 1])
    push = noise3(v, 30, ran.integers(1000)) * radius * 0.06 * (rad > radius * 0.8)
    for _ in range(drips):  # each run of wax ends in a drop
        w, end, broad = ran.uniform(-math.pi, math.pi), 1 - ran.uniform(0.12, 0.75) ** 1.3, ran.uniform(0.16, 0.34)
        d = np.abs((a - w + ran.normal(0, 0.05) * h + math.pi) % (2 * math.pi) - math.pi) / broad
        run = np.clip(1 - d, 0, 1) ** 0.7 * radius * ran.uniform(0.13, 0.26)
        down = np.clip((h - end) / 0.05, 0, 1)
        push = np.maximum(push, run * down * (rad > radius * 0.8) * (1 + 0.9 * np.exp(-(((h - end - 0.045) / 0.03) ** 2))))
    sag = 1 + push / np.maximum(rad, 1e-6)
    v[:, :2] *= sag[:, None]
    v[:, 2] -= np.clip(np.cos(a - ran.uniform(-3, 3)), 0, 1) * 0.004 * (h > 0.93)
    ob.data.vertices.foreach_set("co", v.ravel())
    near = ob.data.attributes.new("lit", "FLOAT", "POINT")
    near.data.foreach_set("value", (np.clip(1 - (high - v[:, 2]) / 0.045, 0, 1) ** 1.6 * (1.0 if lit else 0.0)).astype(np.float32))
    ob.matrix_world = place(at, ran.uniform(0, 360), lean)
    top = ob.matrix_world @ Vector((0, 0, high - 0.007))
    if lit:
        group(ob, "candle")
        flame(r, top, ran.uniform(0.028, 0.038), watts=watts, tell=tell)
    else:
        tube([top, top + Vector((0.001, 0, 0.006)), top + Vector((0.003, 0.001, 0.010))], 0.0009, plain("wick", (0.02, 0.015, 0.012), 0.9, vary=0), sides=6)
    return ob


def lantern(r, at, turn=0.0, size=None, watts=2.5, hang=None, name="candle_holder_old", group_="candle"):
    """A lantern with a candle in it. at: its foot; ``hang``: the height of the hook, then it hangs there on a wire."""
    t = model(name, at, turn, size)
    for part in t.parts:  # its own panes are painted dull: give them real glass
        for i, m in enumerate(part.data.materials):
            if m and "lass" in m.name:
                part.data.materials[i] = glass(tint=(1.0, 0.93, 0.80), dirty=0.5)
    foot, high = Vector(at), t.size[2]
    candle(r, foot + Vector((0, 0, high * 0.2)), high * 0.22, high * 0.075, watts=watts, drips=3)
    if hang:
        tube([foot + Vector((0, 0, high * 0.97)), foot + Vector((0.002, 0, hang - at[2]))], 0.0016, metal("iron"), sides=6, straight=True)
    return t


def string_lights(points, count=24, mat=None, colour=None, strength=60.0, watts=0.12, size=0.004, sagging=0.1, drop=0.012):
    """Small lamps on a wire. points: where it is fastened; between them it hangs through."""
    mat = mat or plain("wire", (0.05, 0.035, 0.02), 0.5)
    pts = []
    for a, b in zip(points[:-1], points[1:], strict=True):
        for t in np.linspace(0, 1, 12, endpoint=False):
            p = Vector(a).lerp(Vector(b), t)
            p.z -= sagging * 4 * t * (1 - t) * (Vector(b) - Vector(a)).length
            pts.append(p)
    line = curve([*pts, Vector(points[-1])], 400)
    tube(line, 0.0012, mat, sides=5, straight=True)
    bulb = light_stuff(colour or warm(2300), strength, "bulb")
    ran = rng()
    for k in range(count):
        p = line[int((k + 0.5) / count * 399)] + ran.normal(0, 0.004, 3)
        ob = lathe([(0.0003, 0), (size * 0.8, size * 0.5), (size, size * 1.4), (size * 0.6, size * 2.6), (0.0003, size * 3)], bulb, None, sides=10)
        ob.location = p - np.array([0, 0, drop])
        group(air(ob), "lamp")
        ob.visible_diffuse = ob.visible_shadow = False
        if k % 2 == 0:
            lamp(ob.location + Vector((0, 0, -0.004)), watts * 2, colour or warm(2300), 0.006)


# ------------------------------------------------------------------ models out of the library

_loaded = {}


class Thing:
    """A model that has been placed: .root moves it, .parts are its meshes, .size its box (wide, deep, high) in metres."""

    def __init__(self, root, parts, size):
        self.root, self.parts, self.size = root, parts, size

    def on(self, share=1.0, dx=0.0, dy=0.0):
        """A point on top of it (share of its height), in the room."""
        return self.root.matrix_world @ Vector((dx, dy, self.size[2] * share))


def model(name, at, turn=0.0, size=None, lean=0.0, roll=0.0, tint=None, value=1.0, rough=None, dusty=0.0, stuff_=None, only=None, skip=(), upright=None, cover=None, velvet_=0.0, light=0.0):
    """A model from the library, standing on ``at`` (the middle of its foot). Any model name of Poly Haven works too: it is fetched.

    size      longest side in metres, when it should differ from the index      turn     degrees; look at its thumbnail for its front
    tint, value, rough   corrections of colour, brightness, roughness           stuff_   one material for all of it instead of its own
    cover     a new colour for its cloth or leather; the folds and the wear of its own picture stay. light: only where its own colour is
              lighter than this (0..1), so that pale cloth is dyed and the dark wood round it is not. velvet_: 0..1, a pile that catches the light
    only/skip  parts of a set by a piece of their name (print(model(...).parts) shows them)
    """
    index = _index()
    entry = index.get(name, {})
    if name not in _loaded:
        path = library.MODELS / f"{name}.glb"
        if not path.exists():
            library.poly_model(name, True)
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(path))
        fresh = [o for o in bpy.data.objects if o not in before]
        bpy.context.view_layer.update()
        keep = []
        for o in fresh:
            if o.type == "MESH" and len(o.data.polygons) and "Icosphere" not in o.name:
                me = o.data.copy() if o.data.users > 1 else o.data
                me.transform(o.matrix_world)
                keep.append((o.name, me))
        for m in {m for _, me in keep for m in me.materials if m}:
            _lit(m)
        for o in fresh:
            bpy.data.objects.remove(o, do_unlink=True)
        _loaded[name] = keep
    meshes = [(n, me) for n, me in _loaded[name] if (not only or any(k in n for k in only)) and not any(k in n for k in skip)]
    pts = np.vstack([np.array([v.co for v in me.vertices]) for _, me in meshes])
    fix = Matrix.Rotation(math.radians(entry.get("turn", 0)), 4, "Z") @ Matrix(entry.get("fix", Matrix.Identity(4)))
    if upright:
        fix = Matrix(upright).to_4x4() @ fix
    pts = pts @ np.array(fix.to_3x3()).T
    lo, hi = pts.min(axis=0), pts.max(axis=0)
    k = (size or entry.get("longest") or max(hi - lo)) / max(hi - lo)
    if only and not size and entry.get("scale"):
        k = entry["scale"]
    base = Matrix.Scale(k, 4) @ Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2])) @ fix
    root = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(root)
    root.matrix_world = place(at, turn, lean, roll)
    parts = []
    for n, me in meshes:
        if tint or value != 1 or rough is not None or dusty or stuff_ or cover:
            me = me.copy()
            for i, m in enumerate(me.materials):
                me.materials[i] = stuff_ or _changed(m, tint, value, rough, dusty, cover, velvet_, light)
            if stuff_ and not me.materials:
                me.materials.append(stuff_)
        ob = bpy.data.objects.new(n, me)
        bpy.context.scene.collection.objects.link(ob)
        ob.parent = root
        ob.matrix_basis = base
        parts.append(ob)
    bpy.context.view_layer.update()
    return Thing(root, parts, tuple(float(v) for v in (hi - lo) * k))


def _lit(m):
    """Some scans come as pictures that shine by themselves ("unlit"): then no lamp touches them. Give those an ordinary surface."""
    nodes = m.node_tree.nodes
    if any(k.type == "BSDF_PRINCIPLED" for k in nodes):
        return
    pictures = [k for k in nodes if k.type == "TEX_IMAGE" and k.image]
    n = Nodes(m.node_tree)
    shader = n.add("BsdfPrincipled", {"Roughness": 0.6, "Base Color": pictures[0].outputs[0] if pictures else (0.5, 0.5, 0.5)})
    n.put(next(k for k in nodes if k.type == "OUTPUT_MATERIAL").inputs[0], shader)


def _index():
    if "index" not in _loaded:
        path = library.MODELS / "index.json"
        _loaded["index"] = {e["name"]: e for e in json.loads(path.read_text())} if path.exists() else {}
    return _loaded["index"]


def _mean(node):
    """How light a picture is on the whole (linear)."""
    key = ("mean", node.image.name)
    if key not in stuff._made:
        a = np.empty(len(node.image.pixels), np.float32)
        node.image.pixels.foreach_get(a)
        a = a.reshape(-1, node.image.channels)[::37, :3]
        g = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4) @ [0.2126, 0.7152, 0.0722]
        stuff._made[key] = float(np.median(g[g > 0.004])) if (g > 0.004).any() else 0.1
    return stuff._made[key]


def _changed(m, tint, value, rough, dusty, cover=None, velvet_=0.0, light=0.0):
    if m is None:
        return None
    m = m.copy()
    n = Nodes(m.node_tree)
    for shader in [k for k in m.node_tree.nodes if k.type == "BSDF_PRINCIPLED"]:
        socket = shader.inputs["Base Color"]
        now = socket.links[0].from_socket if socket.links else tuple(socket.default_value)[:3]
        if cover:
            own = [t for t in m.node_tree.nodes if t.type == "TEX_IMAGE" and t.image and t.outputs[0].links and any(s.to_node == socket.node or s.to_node.type == "MIX" for s in t.outputs[0].links)]
            grey = n.add("RGBToBW", {0: now}).outputs[0]
            usual = max(_mean(own[0]), light) if own else 0.3
            folds = n.maths("POWER", n.maths("DIVIDE", grey, usual), 0.75)
            dyed = n.mixed(1.0, n.add("CombineColor", {0: folds, 1: folds, 2: folds}), tuple(cover), "MULTIPLY")
            share = n.between(grey, light * 0.7, light * 1.15) if light else 1.0
            now = n.mixed(share, now, dyed)
            if velvet_:
                n.put(shader.inputs["Sheen Weight"], n.maths("MULTIPLY", share, velvet_))
                shader.inputs["Sheen Roughness"].default_value = 0.35
                shader.inputs["Sheen Tint"].default_value = (*[min(1, c * 2.5 + 0.08) for c in cover], 1)
        if tint or value != 1:
            now = n.mixed(1.0, now, tuple(c * value for c in (tint or (1, 1, 1))), "MULTIPLY")
        if dusty:
            up = n.add("SeparateXYZ", {0: n.add("NewGeometry").outputs["Normal"]}).outputs[2]
            now = n.mixed(n.maths("MULTIPLY", n.between(up, 0.6, 0.95), dusty), now, (0.42, 0.37, 0.31))
        n.put(socket, now)
        if rough is not None:
            s = shader.inputs["Roughness"]
            n.put(s, n.maths("MULTIPLY", s.links[0].from_socket if s.links else s.default_value, rough, clamp=True))
    return m


# ------------------------------------------------------------------ cloth


def drape(size, at, mat, over=(), pins=None, turn=0.0, step=0.018, frames=45, thick=0.004, stiff=0.6, bend=None, name="cloth", gap=0.004, wild=0.01, picture=None):
    """Cloth that falls over things and stays lying: throws, dust sheets, table cloths, rugs over a bench.
    picture: something of papers.py that is on all of it (a quilt).
    size: (wide, long); at: its middle before it falls; over: Things or objects; pins: function (u, v) 0..1 -> True where it is held."""
    n, m_ = max(3, round(size[0] / step)), max(3, round(size[1] / step))
    u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m_))
    u, v = u.ravel(), v.ravel()
    p = np.stack([(u - 0.5) * size[0], (v - 0.5) * size[1], np.zeros(len(u))], 1)
    p[:, 2] += noise3(p, 4, rng().integers(1000)) * wild
    f = grid_faces(m_, n)
    if picture:
        mat = stuff.picture_stuff(picture, 0.95, bump=1.5)
    ob = new(name, p, f, mat, (np.stack([u, v] if picture else [u * size[0], v * size[1]], 1))[f.ravel()])
    ob.matrix_world = place(at, turn)
    scene = bpy.context.scene
    walls = []
    for thing in over:
        for part in thing.parts if isinstance(thing, Thing) else [thing]:
            c = part.modifiers.new("hit", "COLLISION")
            part.collision.thickness_outer, part.collision.cloth_friction = gap, 25
            walls.append((part, c))
    c = ob.modifiers.new("cloth", "CLOTH")
    s = c.settings
    s.quality, s.mass, s.air_damping = 7, 0.35, 2.0
    s.tension_stiffness = s.compression_stiffness = 15 * stiff + 5
    s.shear_stiffness, s.bending_stiffness = 5 * stiff + 1, bend if bend is not None else 0.6 * stiff
    c.collision_settings.distance_min, c.collision_settings.use_self_collision, c.collision_settings.self_distance_min = gap, True, gap
    c.collision_settings.collision_quality = 4
    if pins:
        g = ob.vertex_groups.new(name="pin")
        g.add([int(i) for i in np.flatnonzero([pins(a, b) for a, b in zip(u, v, strict=True)])], 1.0, "REPLACE")
        s.vertex_group_mass = "pin"
    c.point_cache.frame_start, c.point_cache.frame_end = 1, frames
    for k in range(1, frames + 1):
        scene.frame_set(k)
    done = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    ob.modifiers.clear()
    ob.data = done
    for part, c in walls:
        part.modifiers.remove(c)
    scene.frame_set(1)
    soft = ob.modifiers.new("soft", "SUBSURF")
    soft.levels = soft.render_levels = 1
    if thick:
        t = ob.modifiers.new("thick", "SOLIDIFY")
        t.thickness, t.offset = thick, 0
    done.shade_smooth()
    return ob


def curtain(a, b, high, mat, folds=7, deep=0.05, gather=None, thick=0.0, name="curtain"):
    """A curtain that hangs in folds from a rail between a and b (points), ``high`` long; deeper folds at the foot.
    gather: (height share from the top, how far drawn together 0..1, to which side -1..1) for one that is tied back."""
    a, b = Vector(a), Vector(b)
    way = b - a
    out = Vector((way.y, -way.x, 0)).normalized()
    n, m_ = max(60, folds * 16), max(20, round(high / 0.03))
    ran = rng()
    ph = ran.uniform(0, 6, 4)
    rows, uv = [], []
    for v in np.linspace(0, 1, m_):
        t = np.linspace(0, 1, n)
        w = t * folds * 2 * math.pi + 0.9 * np.sin(t * 9 + ph[0]) + 0.35 * np.sin(v * 3 + t * 7 + ph[1])
        off = (np.sin(w) + 0.28 * np.sin(2 * w + ph[2])) * deep * (0.35 + 0.65 * v**0.7) * (0.8 + 0.3 * np.sin(t * 5 + ph[3]))
        x = t + 0.012 * np.cos(w) * v
        if gather:
            g = math.exp(-(((v - gather[0]) / 0.22) ** 2)) * gather[1] if v < gather[0] else gather[1] * (1 - 0.35 * (v - gather[0]) / (1 - gather[0]))
            x = x * (1 - g) + (0.5 + gather[2] / 2) * g
        rows.append([a + way * xx + out * oo - Vector((0, 0, high * v + 0.004 * math.sin(xx * 40) * v)) for xx, oo in zip(x, off, strict=True)])
        uv.append(np.stack([t * way.length * 1.8, np.full(n, high * (1 - v))], 1))
    f = grid_faces(m_, n)
    ob = new(name, np.array(rows).reshape(-1, 3), f, mat, np.vstack(uv)[f.ravel()])
    if thick:
        t = ob.modifiers.new("thick", "SOLIDIFY")
        t.thickness = thick
    return ob


def rug(at, wide, long, mat=None, picture=None, turn=0.0, fringe=0.05, thick=0.012, wavy=0.006, colour=(0.62, 0.52, 0.38)):
    """A rug on the floor, never quite flat, with fringes at its short ends (along y). Give a picture (0..1 over the rug) or a material."""
    n, m_ = round(wide / 0.02), round(long / 0.02)
    u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m_))
    u, v = u.ravel(), v.ravel()
    p = np.stack([(u - 0.5) * wide, (v - 0.5) * long, np.zeros(len(u))], 1)
    salt = rng().integers(1000)
    p[:, 0] += noise3(p * [0, 1, 0], 2.5, salt) * 0.012
    p[:, 2] = thick + np.clip(noise3(p, 2.2, salt + 1), 0, 1) * wavy * 2.2
    edge = np.minimum(np.minimum(u, 1 - u) * wide, np.minimum(v, 1 - v) * long)
    p[:, 2] -= np.clip(1 - edge / 0.02, 0, 1) ** 2 * thick
    f = grid_faces(m_, n)
    uv = np.stack([u, v], 1) if picture else np.stack([u * wide, v * long], 1)
    ob = new("rug", p, f, stuff.picture_stuff(picture, 0.95, bump=2.0) if picture else mat, uv[f.ravel()])
    ob.matrix_world = place(at, turn)
    if fringe:
        ran = rng()
        verts, faces = [], []
        for end in (-1, 1):
            for x in np.arange(-wide / 2 + 0.006, wide / 2, 0.009):
                q = np.array([(x + ran.normal(0, 0.002), end * long / 2, 0.006)] * 4)
                q[:, 1] += end * np.array([-0.004, 0.33, 0.66, 1]) * fringe * ran.uniform(0.75, 1.1)
                q[:, 0] += np.cumsum(ran.normal(0, 0.004, 4))
                q[:, 2] = [0.009, 0.006, 0.004, 0.003]
                k = len(verts)
                for c in q:
                    verts += [c + [-0.0016, 0, 0], c + [0.0016, 0, 0.0012]]
                faces += [(k + 2 * j, k + 2 * j + 1, k + 2 * j + 3, k + 2 * j + 2) for j in range(3)]
        fr = new("fringe", verts, faces, plain("fringe", colour, 0.95))
        fr.matrix_world = ob.matrix_world
    return ob


# ------------------------------------------------------------------ green and dried things


def herbs(at, long=0.34, stems=42, kind="lavender", spread=0.075, salt=0):
    """A bunch of herbs hung up to dry, head down, tied with string. at: the point where it is tied. kind: lavender, sage, wheat, roses."""
    ran = np.random.default_rng(salt + 5)
    leaf, head, stalk = {
        "lavender": ((0.20, 0.21, 0.13), (0.19, 0.12, 0.25), (0.25, 0.22, 0.12)),
        "sage": ((0.22, 0.25, 0.16), (0.24, 0.27, 0.18), (0.22, 0.17, 0.10)),
        "wheat": ((0.52, 0.38, 0.17), (0.60, 0.43, 0.19), (0.50, 0.36, 0.16)),
        "roses": ((0.14, 0.15, 0.08), (0.28, 0.045, 0.045), (0.16, 0.11, 0.06)),
    }[kind]
    mats = [plain(f"{kind}-{k}", c, 0.85, vary=0.3, bump=0.3) for k, c in zip(("stalk", "leaf", "head"), (stalk, leaf, head), strict=True)]
    v, f, s = [], [], []

    def petal(p, way, wide, long_, slot):
        """A small bent leaf of two quads."""
        way = way / np.linalg.norm(way)
        side = np.cross(way, ran.normal(0, 1, 3))
        side /= np.linalg.norm(side)
        out = np.cross(way, side)
        k = len(v)
        for t, w, o in ((0, 0.15, 0), (0.45, 1, 0.12), (1, 0.08, -0.1)):
            v.extend([p + way * long_ * t + side * wide * w / 2 + out * long_ * o, p + way * long_ * t - side * wide * w / 2 + out * long_ * (o - 0.05)])
        f.extend([(k, k + 1, k + 3, k + 2), (k + 2, k + 3, k + 5, k + 4)])
        s.extend([slot, slot])

    o = np.array(at, float)
    for _ in range(stems):
        a, far = ran.uniform(0, 2 * math.pi), spread * math.sqrt(ran.uniform(0, 1))
        end = o + [math.cos(a) * far, math.sin(a) * far, -long * ran.uniform(0.72, 1.05)]
        up = o + [-math.cos(a) * far * 0.35, -math.sin(a) * far * 0.35, long * ran.uniform(0.12, 0.26)]
        line = curve([up, o + [math.cos(a) * 0.006, math.sin(a) * 0.006, 0], (o + end) / 2 + [math.cos(a) * far * 0.25, math.sin(a) * far * 0.25, 0], end], 16)
        k = len(v)
        w = 0.0009 if kind != "roses" else 0.0014
        for p in line:
            v.extend([p + [w, 0, 0], p + [-w * 0.5, w * 0.87, 0], p + [-w * 0.5, -w * 0.87, 0]])
        f.extend([(k + 3 * i + j, k + 3 * i + (j + 1) % 3, k + 3 * i + 3 + (j + 1) % 3, k + 3 * i + 3 + j) for i in range(15) for j in range(3)])
        s.extend([0] * 45)
        way = line[-1] - line[-4]
        if kind == "lavender" or kind == "wheat":
            for t in np.linspace(0, 1, 13):
                p = line[-1] - way * 1.1 * t
                for _ in range(4):
                    petal(p, way + ran.normal(0, 0.55, 3) * np.linalg.norm(way), 0.004, 0.009 if kind == "lavender" else 0.013, 2)
        elif kind == "sage":
            for i in range(5, 16):
                for _ in range(2):
                    petal(line[i], line[min(i, 14) + 1] - line[min(i, 14)] + ran.normal(0, 0.016, 3), 0.013, ran.uniform(0.025, 0.045), 1)
        else:
            for _ in range(26):
                petal(line[-1], way * 0.5 + ran.normal(0, 0.35, 3) * np.linalg.norm(way), 0.016, 0.02, 2)
        for i in range(6, 13):
            if ran.random() < (0.5 if kind != "wheat" else 0.15):
                petal(line[i], line[i + 1] - line[i] + ran.normal(0, 0.012, 3), 0.004, ran.uniform(0.02, 0.04), 1)
    ob = new(f"herbs-{kind}", np.array(v), f, mats, slots=s, smooth=False)
    twine = plain("twine", (0.45, 0.33, 0.19), 0.9)
    for k in range(5):
        w = np.linspace(0, 2 * math.pi, 14)
        tube(np.stack([o[0] + 0.010 * np.cos(w), o[1] + 0.010 * np.sin(w), o[2] + 0.0022 * (k - 2) + 0.001 * np.sin(w)], 1), 0.0012, twine, sides=5, straight=True)
    tube([o, o + [0.004, 0, 0.05], o + [0, 0, 0.12]], 0.0011, twine, sides=5)
    return ob


# ------------------------------------------------------------------ paper


def paper(path, at, wide, high, turn=0.0, lean=0.0, curl=0.012, thin=0.0, lying=False, mat=None):
    """A sheet with something drawn on it (papers.py makes maps, letters, charts), pinned to a wall or lying on a table.
    at: its middle; for the wall it faces -y before ``turn``. ``curl``: how far its corners have come off."""
    m = mat or stuff.picture_stuff(path, 0.8, thin=thin)
    ran = rng()
    a, b = ran.uniform(-1, 1, 2)
    bend = lambda u, v: curl * (np.abs(u * 2 - 1) ** 3 * (0.5 + 0.5 * a * (v * 2 - 1)) + 0.6 * np.clip(1 - v * 2, 0, 1) ** 2 * (1 + b * (u * 2 - 1))) + 0.0015
    c = [(-wide / 2, 0, -high / 2), (wide / 2, 0, -high / 2), (wide / 2, 0, high / 2), (-wide / 2, 0, high / 2)]
    ob = card(c, m, "paper", 18, 18, bend)
    ob.matrix_world = place(at, turn, -90 if lying else lean)
    ob.data.shade_smooth()
    return ob


# ------------------------------------------------------------------ boards


def shelf(r, a, b, deep, mat, high, rank, thick=0.045, end=None, tell=True, **how):
    """A board for books, and its line in room.json. a, b: the left and right end of its front edge, at the top of the wood; it runs back from there."""
    a, b = Vector(a), Vector(b)
    way = (b - a).normalized()
    back = Vector((-way.y, way.x, 0)).normalized()
    drop = Vector((0, 0, -thick / 2))
    how = {"waney": 0.008, "sag": 0.003, "crooked": 0.003, "round_": 0.007, "worn": 0.7, **how}
    ob = timber(a + back * deep / 2 + drop, b + back * deep / 2 + drop, deep, thick, mat, end, name="board", **how)
    if tell:
        r.board(a, b, high, deep, rank)
    return ob
