"""What things are made of. Photographed materials from the CC0 libraries, aged by us, and a few made with numbers.

Everything built with the kit has a picture layout ("uv") in metres, with the grain along u. A material therefore only has to
know how many metres one photo is. Attributes on a mesh that every material understands, each 0..1:
``worn`` (edges rubbed light), ``dirt`` (dark where hands and feet come, soot), ``lit`` (wax that glows near its flame).
"""

import math

import bpy

import library

_images, _made = {}, {}


def image(path, colour=False):
    key = str(path)
    if key not in _images:
        img = bpy.data.images.load(key, check_existing=True)
        if not colour:
            img.colorspace_settings.name = "Non-Color"
        _images[key] = img
    return _images[key]


def stained(m, rings=(), dents=0.6, scratches=0.5):
    """A table top that has been used: rings of wet mugs [(x, y, radius, how dark)] in the metres of the object, dents, and scratches every way."""
    m = m.copy()
    n = Nodes(m.node_tree)
    shader = next(k for k in m.node_tree.nodes if k.type == "BSDF_PRINCIPLED")
    where = n.add("TexCoord").outputs["Object"]
    part = n.add("SeparateXYZ", {0: where})
    colour, rough = shader.inputs["Base Color"].links[0].from_socket, shader.inputs["Roughness"].links[0].from_socket
    wobble = n.maths("MULTIPLY", n.maths("SUBTRACT", n.noise(where, 26, 3), 0.5), 0.006)
    breaks = n.between(n.noise(where, 17, 3), 0.36, 0.56)
    dark = 0.0
    for x, y, rad, much in rings:
        dx, dy = n.maths("SUBTRACT", part.outputs[0], x), n.maths("SUBTRACT", part.outputs[1], y)
        d = n.maths("SQRT", n.maths("ADD", n.maths("MULTIPLY", dx, dx), n.maths("MULTIPLY", dy, dy)))
        off = n.maths("ABSOLUTE", n.maths("SUBTRACT", n.maths("ADD", d, wobble), rad))
        dark = n.maths("MAXIMUM", dark, n.maths("MULTIPLY", n.maths("MULTIPLY", n.between(off, 0.0042, 0.0012), breaks), much))
    lines = 0.0
    for turn, across in ((0.4, 130), (1.3, 170), (-0.7, 150)):
        t = n.noise(n.add("Mapping", {"Vector": where, "Rotation": (0, 0, turn), "Scale": (5, across, 5)}), 1.0, 1)
        lines = n.maths("MAXIMUM", lines, n.between(t, 0.735, 0.76))
    pits = n.between(n.noise(where, 48, 2), 0.70, 0.80)
    light = n.mixed(1.0, colour, (1.6, 1.5, 1.35), "MULTIPLY")
    colour = n.mixed(n.maths("MULTIPLY", lines, scratches * 0.6), colour, light)
    colour = n.mixed(n.maths("MAXIMUM", dark, n.maths("MULTIPLY", pits, 0.4)), colour, n.mixed(1.0, colour, (0.28, 0.24, 0.22), "MULTIPLY"))
    n.put(shader.inputs["Base Color"], colour)
    n.put(shader.inputs["Roughness"], n.maths("ADD", rough, n.maths("MULTIPLY", dark, 0.15), clamp=True))
    was = shader.inputs["Normal"].links
    down = n.maths("ADD", n.maths("MULTIPLY", pits, -dents), n.maths("MULTIPLY", lines, -0.25 * scratches))
    n.put(shader.inputs["Normal"], n.add("Bump", {"Strength": 1.0, "Distance": 0.0015, "Height": down, **({"Normal": was[0].from_socket} if was else {})}))
    return m


def old_covers():
    """Leather and cloth of a hundred old books in one material: its colour is the attribute "dye", "gilt" is where there was gold on the back."""
    if "covers" in _made:
        return _made["covers"]
    m, n, shader = blank("covers")
    where = n.add("TexCoord").outputs["Object"]
    dye = n.add("Attribute", attribute_name="dye").outputs["Color"]
    patches = n.between(n.noise(where, 38, 5, 0.65), 0.3, 0.7, 0.72, 1.2, soft=False)
    colour = n.mixed(1.0, dye, n.add("CombineColor", {0: patches, 1: patches, 2: patches}), "MULTIPLY")
    rubbed = n.maths("MULTIPLY", n.add("Attribute", attribute_name="worn").outputs["Fac"], n.between(n.noise(where, 60, 4), 0.35, 0.62), clamp=True)
    colour = n.mixed(n.maths("MULTIPLY", rubbed, 0.75), colour, n.mixed(0.45, n.mixed(1.0, colour, (2.3, 2.0, 1.7), "MULTIPLY"), (0.17, 0.10, 0.05)))
    gold = n.maths("MULTIPLY", n.add("Attribute", attribute_name="gilt").outputs["Fac"], n.between(n.noise(where, 110, 3), 0.40, 0.60), clamp=True)
    colour = n.mixed(gold, colour, (0.30, 0.17, 0.05))
    n.put(shader.inputs["Base Color"], colour)
    n.put(shader.inputs["Metallic"], n.maths("MULTIPLY", gold, 0.6))
    n.put(shader.inputs["Roughness"], n.maths("SUBTRACT", 0.66, n.maths("MULTIPLY", gold, 0.25)))
    n.put(shader.inputs["Normal"], n.add("Bump", {"Strength": 0.6, "Distance": 0.0006, "Height": n.noise(where, 240, 3)}))
    _made["covers"] = m
    return m


def forget():
    """After an empty scene has been opened, everything made before is gone."""
    _images.clear()
    _made.clear()


class Nodes:
    """Shorthand for a node tree: n.add("ShaderNodeMath", {0: x}, operation="ADD") gives the node; values and sockets mix freely."""

    def __init__(self, tree):
        self.tree = tree

    def add(self, kind, inputs=None, **props):
        node = self.tree.nodes.new(kind if kind.startswith("ShaderNode") else f"ShaderNode{kind}")
        for k, v in props.items():
            setattr(node, k, v)
        for k, v in (inputs or {}).items():
            self.put(node.inputs[k], v)
        return node

    def put(self, socket, v):
        if isinstance(v, bpy.types.Node):
            v = v.outputs[0]
        if isinstance(v, bpy.types.NodeSocket):
            self.tree.links.new(v, socket)
        elif isinstance(v, (tuple, list)) and socket.type == "RGBA" and len(v) == 3:
            socket.default_value = (*v, 1)
        else:
            socket.default_value = v

    def maths(self, what, a, b=0.0, c=None, clamp=False):
        return self.add("Math", {0: a, 1: b, **({} if c is None else {2: c})}, operation=what, use_clamp=clamp).outputs[0]

    def mixed(self, share, a, b, how="MIX"):
        node = self.tree.nodes.new("ShaderNodeMix")
        node.data_type, node.blend_type = "RGBA", how
        for socket, v in zip((node.inputs[0], node.inputs[6], node.inputs[7]), (share, a, b), strict=True):
            self.put(socket, v)
        return node.outputs[2]

    def between(self, v, low, high, to_low=0.0, to_high=1.0, soft=True):
        node = self.add("MapRange", {0: v, 1: low, 2: high, 3: to_low, 4: to_high})
        node.interpolation_type = "SMOOTHSTEP" if soft else "LINEAR"
        return node.outputs[0]

    def noise(self, where, scale, detail=4.0, rough=0.55, warp=0.0):
        return self.add("TexNoise", {"Vector": where, "Scale": scale, "Detail": detail, "Roughness": rough, "Distortion": warp}).outputs[0]


def blank(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n = Nodes(m.node_tree)
    return m, n, m.node_tree.nodes["Principled BSDF"]


def _aged(n, shader, colour, rough, worn, dirt, dust, vary, where):
    """The marks of years, the same for every material."""
    if vary:
        big = n.noise(where, 1.3, 3)
        own = n.add("ObjectInfo").outputs["Random"]
        shade = n.maths("MULTIPLY", n.between(big, 0.25, 0.75, 1 - vary, 1 + vary, soft=False), n.between(own, 0, 1, 1 - vary, 1 + vary, soft=False))
        colour = n.mixed(1.0, colour, n.add("CombineColor", {0: shade, 1: shade, 2: shade}), "MULTIPLY")
    small = n.noise(where, 22, 5, 0.6)
    if worn:
        rubbed = n.maths("MULTIPLY", n.add("Attribute", attribute_name="worn").outputs["Fac"], n.between(small, 0.35, 0.65), clamp=True)
        light = n.mixed(1.0, colour, (1.9, 1.75, 1.55), "MULTIPLY")
        colour = n.mixed(n.maths("MULTIPLY", rubbed, worn), colour, light)
        rough = n.maths("SUBTRACT", rough, n.maths("MULTIPLY", rubbed, 0.12), clamp=True)
    if dirt:
        dark = n.maths("MULTIPLY", n.add("Attribute", attribute_name="dirt").outputs["Fac"], dirt, clamp=True)
        dark = n.maths("MULTIPLY", dark, n.between(small, 0.15, 0.6, 0.6, 1.0), clamp=True)
        colour = n.mixed(dark, colour, n.mixed(1.0, colour, (0.16, 0.13, 0.11), "MULTIPLY"))
    if dust:
        up = n.add("SeparateXYZ", {0: n.add("NewGeometry").outputs["Normal"]}).outputs[2]
        lying = n.maths("MULTIPLY", n.between(up, 0.75, 0.98), n.maths("MULTIPLY", n.between(small, 0.25, 0.7), dust))
        colour = n.mixed(lying, colour, (0.42, 0.37, 0.31))
        rough = n.maths("ADD", rough, n.maths("MULTIPLY", lying, 0.35), clamp=True)
    n.put(shader.inputs["Base Color"], colour)
    n.put(shader.inputs["Roughness"], rough)


def material(name, size=1.5, tint=(1, 1, 1), value=1.0, colourful=1.0, rough=1.0, bump=1.0, mapping="uv", across=False, vary=0.1, worn=0.5, dirt=0.8, dust=0.0, coat=0.0, sheen=None, fine=True, shift=True, relief=0.012):
    """A photographed material (any name of Poly Haven or ambientCG: `python library.py find oak`).

    size      metres that one photo covers          tint, value, colourful   colour, brightness, saturation (1 = as photographed)
    rough     times the roughness of the photo      bump     times its relief; relief: how deep the photo's height map is, in metres
    mapping   "uv" (everything the kit builds) or "box" (from three sides: stones, loose blocks, loaded models without a layout)
    across    the grain of the photo runs up instead of sideways: turn it
    """
    key = (name, size, tuple(tint), value, colourful, rough, bump, mapping, across, vary, worn, dirt, dust, coat, tuple(sheen or ()), fine, shift)
    if key in _made:
        return _made[key]
    files = library.texture(name, fine)
    m, n, shader = blank(name)
    if mapping == "uv":
        where = n.add("UVMap", uv_map="uv").outputs[0]
    else:
        where = n.add("TexCoord").outputs["Object"]
    solid = n.add("TexCoord").outputs["Object"]
    spot = n.add("Mapping", {"Vector": where, "Scale": (1 / size,) * 3, "Rotation": (0, 0, math.pi / 2 if across else 0)})
    if shift:  # no two boards from the same place of the photo
        own = n.add("ObjectInfo").outputs["Random"]
        n.put(spot.inputs["Location"], n.add("CombineXYZ", {0: n.maths("MULTIPLY", own, 17.31), 1: n.maths("MULTIPLY", own, 41.77), 2: n.maths("MULTIPLY", own, 7.13)}))

    def look(part, colour=False):
        t = n.add("TexImage", {"Vector": spot})
        t.image = image(files[part], colour)
        if mapping == "box":
            t.projection, t.projection_blend = "BOX", 0.25
        return t.outputs[0]

    colour = look("colour", True)
    if colourful != 1 or value != 1:
        colour = n.add("HueSaturation", {"Saturation": colourful, "Value": value, "Color": colour}).outputs[0]
    if tuple(tint) != (1, 1, 1):
        colour = n.mixed(1.0, colour, tuple(tint), "MULTIPLY")
    if "rough" in files:
        r = look("rough")
    elif "arm" in files:
        r = n.add("SeparateColor", {0: look("arm")}).outputs[1]
    else:
        r = 0.6
    r = n.maths("MULTIPLY", r, rough, clamp=True)
    _aged(n, shader, colour, r, worn, dirt, dust, vary, solid)
    normal = None
    if mapping == "uv" and "normal" in files and bump:
        normal = n.add("NormalMap", {"Strength": min(bump, 3.0), "Color": look("normal")}, uv_map="uv").outputs[0]
    elif "high" in files and bump:
        normal = n.add("Bump", {"Strength": min(bump, 1.0), "Distance": relief * max(bump, 1.0), "Height": look("high")}).outputs[0]
    if normal:
        n.put(shader.inputs["Normal"], normal)
    if coat:
        shader.inputs["Coat Weight"].default_value, shader.inputs["Coat Roughness"].default_value = coat, 0.25
    if sheen:
        shader.inputs["Sheen Weight"].default_value, shader.inputs["Sheen Roughness"].default_value = 1.0, 0.4
        shader.inputs["Sheen Tint"].default_value = (*sheen, 1)
    m["wide"] = size
    _made[key] = m
    return m


def plain(name, colour, rough=0.5, metal=0.0, vary=0.08, bump=0.15, grain=60.0, worn=0.0, dirt=0.6, dust=0.0, coat=0.0, spots=0.12, sheen=None, clear=0.0):
    """One colour, but never quite: paint, glaze, wax cloth. ``bump`` in millimetres; ``spots``: how much the shine differs from place to place."""
    key = ("plain", name, tuple(colour), rough, metal, vary, bump, grain, worn, dirt, dust, coat, spots, tuple(sheen or ()), clear)
    if key in _made:
        return _made[key]
    m, n, shader = blank(name)
    where = n.add("TexCoord").outputs["Object"]
    r = n.maths("ADD", rough, n.between(n.noise(where, 9, 5, 0.65), 0.3, 0.7, -spots, spots, soft=False), clamp=True)
    whole = n.add("RGB")
    whole.outputs[0].default_value = (*colour, 1)
    _aged(n, shader, whole.outputs[0], r, worn, dirt, dust, vary, where)
    shader.inputs["Metallic"].default_value = metal
    if bump:
        n.put(shader.inputs["Normal"], n.add("Bump", {"Strength": 0.6, "Distance": bump / 1000, "Height": n.noise(where, grain, 4)}))
    if coat:
        shader.inputs["Coat Weight"].default_value, shader.inputs["Coat Roughness"].default_value = coat, 0.08
    if sheen:
        shader.inputs["Sheen Weight"].default_value, shader.inputs["Sheen Tint"].default_value = 1.0, (*sheen, 1)
    if clear:
        shader.inputs["Transmission Weight"].default_value = clear
    _made[key] = m
    return m


def metal(name="brass", polish=0.5, tarnish=0.5):
    """brass, copper, iron, steel, gold, silver, bronze. ``polish`` 0..1; ``tarnish``: how much of it has gone dark and dull."""
    key = ("metal", name, polish, tarnish)
    if key in _made:
        return _made[key]
    bright, dull = {
        "brass": ((0.83, 0.58, 0.26), (0.20, 0.115, 0.045)),
        "copper": ((0.90, 0.46, 0.28), (0.19, 0.075, 0.04)),
        "iron": ((0.13, 0.125, 0.12), (0.035, 0.028, 0.024)),
        "steel": ((0.55, 0.55, 0.56), (0.18, 0.165, 0.15)),
        "gold": ((1.0, 0.72, 0.34), (0.42, 0.24, 0.09)),
        "silver": ((0.86, 0.85, 0.82), (0.22, 0.19, 0.16)),
        "bronze": ((0.50, 0.33, 0.18), (0.10, 0.075, 0.05)),
    }[name]
    m, n, shader = blank(name)
    where = n.add("TexCoord").outputs["Object"]
    clouds = n.noise(where, 14, 6, 0.62, 0.6)
    old = n.between(n.maths("ADD", clouds, n.maths("MULTIPLY", n.add("Attribute", attribute_name="dirt").outputs["Fac"], 0.4)), 0.62 - tarnish * 0.35, 0.82 - tarnish * 0.25)
    n.put(shader.inputs["Base Color"], n.mixed(old, bright, dull))
    n.put(shader.inputs["Roughness"], n.maths("ADD", n.between(old, 0, 1, 0.42 - polish * 0.32, 0.62 - polish * 0.15, soft=False), n.between(n.noise(where, 45, 3), 0.3, 0.7, -0.05, 0.05, soft=False), clamp=True))
    shader.inputs["Metallic"].default_value = 1.0 if name != "iron" else 0.85
    height = n.maths("ADD", n.noise(where, 25, 3), n.maths("MULTIPLY", n.noise(where, 160, 2), 0.25))
    n.put(shader.inputs["Normal"], n.add("Bump", {"Strength": 0.35, "Distance": 0.0012 if name == "iron" else 0.0006, "Height": height}))
    _made[key] = m
    return m


def glass(tint=(1, 1, 1), rough=0.0, thick=False, wavy=0.3, dirty=0.15):
    """Window glass lets light and view straight through (no caustics, no noise). ``thick``: bottles, crystals, lenses: real refraction."""
    key = ("glass", tuple(tint), rough, thick, wavy, dirty)
    if key in _made:
        return _made[key]
    m, n, shader = blank("glass")
    where = n.add("TexCoord").outputs["Object"]
    out = m.node_tree.nodes["Material Output"]
    through = n.add("BsdfTransparent", {"Color": tint})
    ripple = n.add("Bump", {"Strength": wavy, "Distance": 0.004, "Height": n.noise(where, 7, 2)})
    if thick:
        body = n.add("BsdfGlass", {"Color": tint, "Roughness": rough, "IOR": 1.48, "Normal": ripple})
        path = n.add("LightPath")
        straight = n.maths("MAXIMUM", path.outputs["Is Shadow Ray"], path.outputs["Is Diffuse Ray"])
        n.put(out.inputs[0], n.add("MixShader", {0: straight, 1: body, 2: through}))
    else:
        shine = n.add("BsdfGlossy", {"Roughness": 0.02 + rough, "Normal": ripple})
        clear = n.add("MixShader", {0: n.maths("MULTIPLY", n.add("Fresnel", {"IOR": 1.5, "Normal": ripple}), 0.9), 1: through, 2: shine})
        film_ = n.maths("MULTIPLY", n.between(n.noise(where, 5, 6, 0.7), 0.45, 0.9), dirty)
        haze = n.add("AddShader", {0: n.add("BsdfDiffuse", {"Color": (0.5, 0.48, 0.44)}), 1: through})
        n.put(out.inputs[0], n.add("MixShader", {0: film_, 1: clear, 2: haze}))
    m.node_tree.nodes.remove(shader)
    _made[key] = m
    return m


def rainy_glass(drops=1.0):
    """A pane with drops and running streaks: the drops bend what is behind them, the rest is window glass."""
    key = ("rain", drops)
    if key in _made:
        return _made[key]
    m, n, shader = blank("rainy-glass")
    out = m.node_tree.nodes["Material Output"]
    where = n.add("UVMap", uv_map="uv").outputs[0]
    warped = n.add("VectorMath", {0: where, 1: n.add("VectorMath", {0: n.add("TexNoise", {"Vector": where, "Scale": 30.0}).outputs[1], "Scale": 0.012}, operation="SCALE").outputs[0]}, operation="ADD").outputs[0]
    height = 0.0
    for scale, stretch, least in ((55, 1.0, 0.55), (120, 1.0, 0.45), (26, 0.75, 0.70)):
        spot = n.add("Mapping", {"Vector": warped, "Scale": (1, stretch, 1)})
        cells = n.add("TexVoronoi", {"Vector": spot, "Scale": float(scale)})
        there = n.between(n.add("SeparateColor", {0: cells.outputs["Color"]}).outputs[0], least, least + 0.02)
        bead = n.maths("SQRT", n.between(cells.outputs["Distance"], 0.05, 0.36 * drops, 1, 0, soft=False), clamp=True)
        height = n.maths("ADD", n.maths("MULTIPLY", n.maths("MULTIPLY", bead, there), 22 / scale), height)
    lanes = n.add("Mapping", {"Vector": warped, "Scale": (34, 0.9, 1)})  # streaks run down, each in its own lane
    lane = n.add("TexVoronoi", {"Vector": lanes, "Scale": 1.0})
    runs = n.between(n.add("SeparateColor", {0: lane.outputs["Color"]}).outputs[1], 0.72, 0.74)
    streak = n.maths("MULTIPLY", n.maths("SQRT", n.between(lane.outputs["Distance"], 0.0, 0.22, 1, 0, soft=False), clamp=True), runs)
    height = n.maths("MAXIMUM", height, n.maths("MULTIPLY", streak, 0.5))
    bent = n.add("Bump", {"Strength": 1.0, "Distance": 0.006, "Height": height})
    wet = n.add("BsdfGlass", {"Roughness": 0.0, "IOR": 1.33, "Normal": bent})
    clear = n.add("MixShader", {0: n.maths("MULTIPLY", n.add("Fresnel", {"IOR": 1.5}), 0.9), 1: n.add("BsdfTransparent"), 2: n.add("BsdfGlossy", {"Roughness": 0.03})})
    drop = n.maths("MULTIPLY", n.between(height, 0.02, 0.08), n.add("LightPath").outputs["Is Camera Ray"])
    n.put(out.inputs[0], n.add("MixShader", {0: drop, 1: clear, 2: wet}))
    m.node_tree.nodes.remove(shader)
    _made[key] = m
    return m


def wax(colour=(0.86, 0.74, 0.54), glow=(1.0, 0.42, 0.12), strength=1.6):
    """Candle wax: the light goes in and comes out softly; near the flame it glows (attribute "lit")."""
    key = ("wax", tuple(colour), strength)
    if key in _made:
        return _made[key]
    m, n, shader = blank("wax")
    shader.inputs["Base Color"].default_value = (*colour, 1)
    shader.inputs["Roughness"].default_value = 0.42
    shader.inputs["Subsurface Weight"].default_value = 0.7
    shader.inputs["Subsurface Radius"].default_value = (1.0, 0.45, 0.2)
    shader.inputs["Subsurface Scale"].default_value = 0.012
    shader.inputs["Emission Color"].default_value = (*glow, 1)
    n.put(shader.inputs["Emission Strength"], n.maths("MULTIPLY", n.add("Attribute", attribute_name="lit").outputs["Fac"], strength))
    where = n.add("TexCoord").outputs["Object"]
    n.put(shader.inputs["Normal"], n.add("Bump", {"Strength": 0.4, "Distance": 0.001, "Height": n.noise(where, 40, 3)}))
    _made[key] = m
    return m


def light_stuff(colour, strength, name="light"):
    m, n, shader = blank(name)
    n.put(m.node_tree.nodes["Material Output"].inputs[0], n.add("Emission", {"Color": tuple(colour), "Strength": strength}))
    m.node_tree.nodes.remove(shader)
    return m


def velvet(colour, vary=0.12):
    """Dark in the middle, light at the edges, and brushed one way here and another there."""
    key = ("velvet", tuple(colour), vary)
    if key in _made:
        return _made[key]
    m = plain("velvet", colour, 0.85, vary=vary, bump=0.5, grain=420, spots=0.05, dirt=0.5, sheen=tuple(min(1, c * 2.2 + 0.05) for c in colour))
    _made[key] = m
    return m


def picture_stuff(path, rough=0.75, value=1.0, bump=0.2, thin=0.0):
    """A picture on paper or canvas; the mesh has its layout in "uv" from 0 to 1. ``thin``: how much light comes through."""
    key = ("picture", str(path), rough, value, thin)
    if key in _made:
        return _made[key]
    m, n, shader = blank("picture")
    t = n.add("TexImage", {"Vector": n.add("UVMap", uv_map="uv").outputs[0]}, extension="EXTEND")
    t.image = image(path, True)
    colour = n.add("HueSaturation", {"Value": value, "Color": t.outputs[0]}).outputs[0]
    where = n.add("TexCoord").outputs["Object"]
    _aged(n, shader, colour, rough, 0, 0.7, 0, 0.05, where)
    if bump:
        n.put(shader.inputs["Normal"], n.add("Bump", {"Strength": 0.5, "Distance": bump / 1000, "Height": n.noise(where, 90, 5)}))
    if thin:
        out = m.node_tree.nodes["Material Output"]
        n.put(out.inputs[0], n.add("MixShader", {0: thin, 1: shader, 2: n.add("BsdfTranslucent", {"Color": colour})}))
    _made[key] = m
    return m


# ------------------------------------------------------------------ names for what every room needs
# Each is a function, so that a room can still change one thing: oak(value=0.8). The grain of the photo is set right here.


def _named(photo, **usual):
    return lambda **own: material(photo, **{**usual, **own})


oak = _named("wood_table_worn", size=1.2, across=True, tint=(1.15, 1.02, 0.86), value=1.25, dust=0.12)
oak_old = _named("rough_wood", size=1.4, across=True, tint=(1.0, 0.72, 0.48), value=0.85, worn=0.35, bump=1.4)
oak_light = _named("oak_veneer_01", size=1.2, across=True)
pine = _named("raw_plank_wall", size=2.0, tint=(1, 0.95, 0.85))
walnut = _named("walnut_veneer", size=1.2, across=True, coat=0.25)
mahogany = _named("lacquered_cherry_wood", size=1.2, across=True, coat=0.4)
def painted_wood(colour=(0.07, 0.17, 0.10), rough=0.45, worn=0.9, **own):
    """Old gloss paint on wood: rubbed through at the edges, dirty where hands come."""
    return plain("paint", colour, rough, worn=worn, bump=0.5, grain=22, vary=0.12, coat=0.15, **own)


floorboards = _named("old_wood_floor", size=2.0)
plaster = _named("white_rough_plaster", size=2.2, tint=(1.0, 0.93, 0.82))
plaster_clay = _named("clay_plaster", size=2.0, tint=(1.35, 1.32, 1.28))
stone = _named("worn_rock_natural_01", size=0.9, mapping="box", tint=(0.9, 0.9, 0.95), colourful=0.7, relief=0.01)
stone_wall = _named("old_stone_wall", size=2.4)
flagstones = _named("monastery_stone_floor", size=2.2)
brick = _named("medieval_red_brick", size=1.8)
brick_white = _named("whitewashed_brick", size=1.8)
tiles = _named("long_white_tiles", size=1.0)
terracotta = _named("terracotta_floor_tiles", size=1.6)
marble = _named("marble_01", size=1.2, rough=0.6)
slate = _named("slate_floor", size=2.0)
leather = _named("brown_leather", size=0.6)
leather_red = _named("leather_red_03", size=0.6)
linen = _named("rough_linen", size=0.35)
wool = _named("wool_boucle", size=0.4)
knitted = _named("knitted_fleece", size=0.35)
tweed = _named("poly_wool_herringbone", size=0.3)
hessian = _named("hessian_230", size=0.3)
corduroy = _named("ribbed_corduroy", size=0.3)
denim = _named("denim_fabric", size=0.3)
wallpaper = _named("decrepit_wallpaper", size=1.6)
