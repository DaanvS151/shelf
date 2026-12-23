"""A path-traced picture of a room with everything in it: what the app's picture is measured against.

    python rooms.py SNAPSHOT TEXTURES WORK_DIR still ROOM VIEW [SAMPLES] [PERCENT]
    python still.py WORK_DIR ROOM VIEW OUT_DIR [HOUR ...]

The first follows the light, once for each source of light alone, from the camera of a VIEW (a key of "views" in
the room, or "phone" and "shelf": exactly what the app showed when WORK_DIR/seen/*.json was taken).
The second adds the sources up as they are at an hour and develops the picture: quick, as often as you like.
Light adds up, so one set of renders holds every hour of the day.
"""

import json
import math
import sys
from pathlib import Path

import numpy as np

HIGH = 798  # of the canvas on the phone it is seen on

# ------------------------------------------------------------------------------ in Blender


def run(r, args):
    import bpy
    from mathutils import Matrix

    view, samples, percent = args[0], int((args + ["64"])[1]), int((args[1:] + ["100", "100"])[1])
    seen = r.WORK / "seen"
    shown = json.loads((seen / f"{r.SCENE}.json").read_text())
    for thing in r.ROOM["things"]:
        for piece in r.things[thing["kind"]]:
            put(r, piece, r.place_of(thing))
    glass = {f"lamp-{t['id']}": bulb(r, t) for t in r.ROOM["things"] if {"bulb", "face"} & t.get("light", {}).keys()}
    for pieces in r.things.values():
        for piece in pieces:
            bpy.data.objects.remove(piece)
    ornaments(r)
    camera = shoot_from(r, view, shown, seen)
    books(r, shown, seen, camera)
    scene = r.scene
    r.cycles(samples)
    scene.cycles.max_bounces, scene.cycles.diffuse_bounces, scene.cycles.glossy_bounces = 10, 8, 4
    scene.cycles.transmission_bounces = 6
    scene.cycles.sample_clamp_indirect = 8
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.render.threads_mode, scene.render.threads = "FIXED", 3
    scene.render.use_persistent_data = True
    scene.render.resolution_percentage = percent
    scene.render.image_settings.file_format = "OPEN_EXR"
    scene.render.image_settings.color_mode = "RGB"
    outside = {name: m for name, m in r.shapes.materials.items() if name in r.shapes.OUTSIDE}
    lamps = [f"lamp-{t['id']}" for t in r.ROOM["things"] if "light" in t]
    out = r.WORK / f"{r.SCENE}-{view}"
    out.mkdir(exist_ok=True)
    want = args[3].split(",") if len(args) > 3 else ["outside", "sky", *lamps, *(f"sun-{h}" for h in (*r.ROOM["suns"], 23.5))]
    for source in want:
        r.light("none" if source == "outside" else source)
        for m in outside.values():
            m.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = float(source == "outside")
        for name, shader in glass.items():
            shader.inputs["Emission Strength"].default_value = 9.0 * (source == name)
        scene.render.filepath = str(out / f"{source}.exr")
        bpy.ops.render.render(write_still=True)
        print(source, flush=True)


def bulb(r, thing):
    """The glass of a lamp, as the app draws it: you see it shine, but its light comes from the lamp itself."""
    from mathutils import Matrix

    about = thing["light"]
    r.parts.clear()
    if "face" in about:  # a round in the mouth of a shade, a little hollow
        size = about["face"] * thing.get("scale", 1)
        ob = r.shapes.ball((0, 0, 0), size, "opal", squash=0.12)
        ob.matrix_world = Matrix.Translation(r.place_of(thing) @ r.at(*about["at"])) @ (r.place_of(thing).to_3x3() @ r.at(*about["aim"])).to_track_quat("Z", "Y").to_matrix().to_4x4()
    else:
        ob = r.shapes.ball(r.place_of(thing) @ r.at(*about["at"]), about["bulb"], "opal")
    m = ob.data.materials[0] = ob.data.materials[0].copy()
    for ray in ("diffuse", "shadow", "transmission", "volume_scatter"):
        setattr(ob, f"visible_{ray}", False)
    shader = m.node_tree.nodes["Principled BSDF"]
    m.node_tree.links.new(shader.outputs[0], m.node_tree.nodes["Material Output"].inputs[0])
    shader.inputs["Emission Color"].default_value = (*about["colour"], 1)
    return shader


TELLS = {"hour": 360 * 10 / 12 + 5, "minute": 60}  # ten past ten, in degrees


def put(r, piece, where):
    from mathutils import Matrix

    ob = piece.copy()
    r.scene.collection.objects.link(ob)
    ob.hide_render = False
    turn = TELLS.get(piece["mat"].partition("@")[2], 0)
    ob.matrix_world = where @ piece.matrix_world @ Matrix.Rotation(math.radians(turn), 4, "Y")


def shoot_from(r, view, shown, seen):
    """The camera of the app, or one that somebody described: eye, look and how wide it sees (degrees from top to bottom)."""
    import bpy
    from mathutils import Matrix, Vector

    data = bpy.data.cameras.new("view")
    ob = bpy.data.objects.new("view", data)
    r.scene.collection.objects.link(ob)
    r.scene.camera = ob
    data.sensor_fit, data.sensor_height, data.clip_start = "VERTICAL", 24, 0.02
    views = r.ROOM.get("views", {})
    if view in views:
        about = views[view]
        tall, wide = HIGH, round(HIGH * about.get("shape", 412 / HIGH))
        eye, look = r.at(*about["eye"]), r.at(*about["look"])
        if "across" in about:  # level, as the app looks; what is higher or lower comes by a shift
            half = math.tan(math.radians(about["across"]) / 2)
            ahead = look - eye
            far = math.hypot(ahead.x, ahead.y)
            data.shift_y = ahead.z / far / (2 * half) * wide / tall
            about = {**about, "fov": 2 * math.degrees(math.atan(half * tall / wide)), "shift": data.shift_y}
            look = look.copy()
            look.z = eye.z
        ob.matrix_world = Matrix.Translation(eye) @ (look - eye).to_track_quat("-Z", "Y").to_matrix().to_4x4() @ Matrix.Rotation(-math.radians(about.get("roll", 0)), 4, "Z")
        data.lens = 12 / math.tan(math.radians(about["fov"]) / 2)
        data.shift_y = about.get("shift", 0)
    else:
        if view == "shelf":
            shown = json.loads((seen / f"{r.SCENE}-shelf.json").read_text())
        p, m = shown["camera"]["projection"], np.array(shown["camera"]["world"]).reshape(4, 4).T
        tall, wide = HIGH, round(HIGH * p[5] / p[0])
        turn = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))  # from the app's axes to Blender's
        ob.matrix_world = Matrix.Translation(r.at(*m[:3, 3])) @ (turn @ Matrix(m[:3, :3].tolist())).to_4x4()
        data.lens, data.shift_y = 12 * p[5], p[9] / 2
    r.scene.render.resolution_x, r.scene.render.resolution_y = wide, tall
    return ob


def ornaments(r):
    from mathutils import Matrix, Vector

    shelves = {c["id"] for c in r.UNIT["compartments"]}
    chess = any(t["kind"] == "chess" for t in r.ROOM["things"])  # then the men stand on their board
    for item in r.DATA["items"]:
        name = r.kinds.ornament(f"{item.get('is') or ''} {item.get('label') or ''}")
        if item["kind"] != "prop" or item["shelf"] not in shelves or not item.get("box") or not name or not name.isalpha() or (chess and (name == "men" or name in r.kinds.PIECES)):
            continue
        x0, y0, x1, y1 = (v * r.MM for v in item["box"])
        r.parts.clear()
        r.kinds.on_a_shelf(name, x1 - x0, y1 - y0)
        deep = 0.05 if name in ("men", *r.kinds.PIECES) else 0.10
        for piece in r.parts:
            piece.matrix_world = Matrix.Translation(Vector(((x0 + x1) / 2, deep, r.H - y1))) @ piece.matrix_world


def books(r, shown, seen, camera):
    """Every book as the app draws it, with its real spine; close by with the sharp picture of it."""
    import bpy
    from bpy_extras.object_utils import world_to_camera_view
    from mathutils import Matrix, Vector

    sheet = bpy.data.images.load(str(seen / shown["sheet"]))
    cover, pages = plain(r, "book-cover", 0.6), plain(r, "book-pages", 0.9)
    whole = pictured(r, "book-sheet", sheet)
    images = {i["id"]: i.get("image") for i in r.DATA["items"]}
    n = 10
    for k, name in enumerate(shown["ids"]):
        get = lambda key, size: shown[key][k * size : (k + 1) * size]
        x, y, z, roll = get("place", 4)
        wide, high, deep, yaw = get("dims", 4)
        sx, sy, sw, sh = get("spot", 4)
        *colour, kind = get("cloth", 4)
        lack = get("mark", 3)[2]
        verts, faces, uvs, mats = [], [], [], []
        for i in range(n + 1):
            off = i / n * 2 - 1
            bow = off * off * min(wide * 0.13, 0.005)
            for v in (-0.5, 0.5):
                verts.append((off * wide / 2, v * high, -bow))
        for i in range(n):  # the spine
            faces.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1))
            uvs.append([(i / n, 0), ((i + 1) / n, 0), ((i + 1) / n, 1), (i / n, 1)])
            mats.append(0 if kind < 2 else 1)
        a, b = 0, 2 * n
        back = len(verts)
        verts += [(-wide / 2, -high / 2, -deep), (-wide / 2, high / 2, -deep), (wide / 2, -high / 2, -deep), (wide / 2, high / 2, -deep)]
        faces.append((back + 2, back + 3, b + 1, b)[::-1])  # right: a cover, from the spine backwards
        uvs.append([(1, 0), (1, 1), (0, 1), (0, 0)])
        mats.append(0 if 1.5 < kind < 2.5 else 1)
        faces.append((a, a + 1, back + 1, back)[::-1])
        uvs.append([(0, 0)] * 4)
        mats.append(1)
        for v, order in ((1, 1), (0, -1)):  # top and bottom: pages
            ring = [2 * i + v for i in range(n + 1)] + [back + 2 + v, back + v]
            faces.append(tuple(ring)[::order])
            uvs.append([(0, 0)] * len(ring))
            mats.append(2)
        faces.append((back, back + 1, back + 3, back + 2))
        uvs.append([(0, 0)] * 4)
        mats.append(2)
        mesh = bpy.data.meshes.new("book")
        turn = Matrix.Rotation(roll, 4, "Z") @ Matrix.Rotation(yaw, 4, "Y")
        mesh.from_pydata([r.at(*(Vector((x, y, z)) + turn @ Vector(p))) for p in verts], [], faces)
        layer = mesh.uv_layers.new(name="tile")
        near = world_to_camera_view(r.scene, camera, r.at(x, y, z))
        sharp = seen / images[name] if images.get(name) and near.z < 1.6 and -0.2 < near.x < 1.2 and -0.2 < near.y < 1.2 else None
        if sharp and not sharp.exists():
            sharp = None
        for poly, corners in zip(mesh.polygons, uvs, strict=True):
            for loop, (u, v) in zip(poly.loop_indices, corners, strict=True):
                if 0.5 < kind < 1.5:
                    u, v = 1 - v, u
                layer.data[loop].uv = (u, v) if sharp else (sx + u * sw, 1 - (sy + v * sh))
        tint = mesh.attributes.new("tint", "FLOAT_COLOR", "FACE")
        shade = np.random.default_rng(k).uniform(0.8, 1.1)
        for poly in mesh.polygons:
            m = mats[poly.index]
            tint.data[poly.index].color = ((lack, lack, lack, 1), (*[c * lack for c in colour], 1), (0.62 * shade, 0.54 * shade, 0.41 * shade, 1))[m]
        mesh.materials.append(pictured(r, name, bpy.data.images.load(str(sharp))) if sharp else whole)
        mesh.materials.append(cover)
        mesh.materials.append(pages)
        mesh.polygons.foreach_set("material_index", mats)
        mesh.polygons.foreach_set("use_smooth", [i < n for i in range(len(faces))])
        mesh.validate()
        ob = bpy.data.objects.new("book", mesh)
        r.scene.collection.objects.link(ob)


def plain(r, name, rough):
    import bpy

    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    tint = nodes.new("ShaderNodeAttribute")
    tint.attribute_name = "tint"
    links.new(tint.outputs["Color"], nodes["Principled BSDF"].inputs["Base Color"])
    nodes["Principled BSDF"].inputs["Roughness"].default_value = rough
    return m


def pictured(r, name, image):
    """The picture of a spine; what is printed in gold is metal, as in the app."""
    m = plain(r, name, 0.5)
    nodes, links = m.node_tree.nodes, m.node_tree.links
    shader = nodes["Principled BSDF"]
    picture, uv = nodes.new("ShaderNodeTexImage"), nodes.new("ShaderNodeUVMap")
    picture.image, picture.extension, uv.uv_map = image, "EXTEND", "tile"
    links.new(uv.outputs[0], picture.inputs[0])
    times = nodes.new("ShaderNodeVectorMath")
    times.operation = "MULTIPLY"
    tint = next(n for n in nodes if n.type == "ATTRIBUTE")
    links.new(picture.outputs[0], times.inputs[0])
    links.new(tint.outputs["Color"], times.inputs[1])
    links.new(times.outputs[0], shader.inputs["Base Color"])
    split = nodes.new("ShaderNodeSeparateColor")
    links.new(picture.outputs[0], split.inputs[0])

    def step(value, low, high):
        node = nodes.new("ShaderNodeMapRange")
        node.interpolation_type = "SMOOTHSTEP"
        node.inputs["From Min"].default_value, node.inputs["From Max"].default_value = low, high
        links.new(value, node.inputs["Value"])
        return node.outputs["Result"]

    def maths(what, a, b):
        node = nodes.new("ShaderNodeMath")
        node.operation = what
        links.new(a, node.inputs[0])
        if isinstance(b, float):
            node.inputs[1].default_value = b
        else:
            links.new(b, node.inputs[1])
        return node.outputs[0]

    red, green, blue = split.outputs
    gold = maths("MULTIPLY", step(maths("DIVIDE", red, maths("ADD", blue, 0.012)), 1.9, 3.4), step(maths("DIVIDE", green, maths("ADD", red, 0.001)), 0.52, 0.72))
    gold = maths("MULTIPLY", gold, step(red, 0.1, 0.3))
    links.new(maths("MULTIPLY", gold, 0.8), shader.inputs["Metallic"])
    return m


# ---------------------------------------------------------------------- in the darkroom

# What each source gives at an hour (red, green, blue), and how long the film sees it. The numbers follow the
# sun: low and warm it is weak, and then the sky is blue. "eye": exposure; "warm": what the camera takes for white.
MOMENTS = {
    "morning": {"sun": (9, (4.6, 3.7, 2.6)), "sky": (0.50, 0.62, 0.80), "outside": (2.6, 2.9, 3.2), "eye": 2.7, "warm": (1.08, 1, 0.90)},
    "midday": {"sun": (12.5, (5.2, 4.6, 3.8)), "sky": (0.72, 0.80, 0.90), "outside": (3.4, 3.5, 3.6), "eye": 2.2, "warm": (1.05, 1, 0.94)},
    "gold": {"sun": (17, (5.6, 3.0, 1.15)), "sky": (0.30, 0.36, 0.46), "outside": (3.2, 2.2, 1.3), "eye": 2.4, "warm": (1.03, 1, 0.92)},
    "evening": {"lamps": 1.0, "sky": (0.004, 0.006, 0.011), "outside": (0.02, 0.034, 0.075), "eye": 3.45, "warm": (0.90, 1.05, 1.30)},
    "night": {"sun": (23.5, (0.07, 0.105, 0.17)), "late": 0.35, "sky": (0.006, 0.011, 0.024), "outside": (0.012, 0.02, 0.045), "eye": 4.2, "warm": (0.92, 1, 1.15)},
}


CONTRAST, GREY, WHITE = 1.30, 0.20, 14.0  # what 0.18 becomes, and what is quite white


def film(light):
    """Light to picture, as a good camera does it: contrast round a middle grey, a toe that lets the dark be dark
    without swallowing it, and a long shoulder in which bright things lose some of their colour."""
    x = np.maximum(light, 0)
    a, m, h = CONTRAST, 0.18, WHITE
    b = (-(m**a) + h**a * GREY) / ((h**a - m**a) * GREY)
    c = (h**a * m**a - h**a * m**a * GREY) / ((h**a - m**a) * GREY)
    curve = lambda v: v**a / (v**a * b + c)
    peak = np.maximum(x.max(axis=2, keepdims=True), 1e-6)
    whole, apart = x / peak * curve(peak), curve(x)  # by its brightest channel the hue stays; channel by channel it fades to white
    y = whole + (apart - whole) * 0.6
    return np.clip(np.where(y < 0.0031308, y * 12.92, 1.055 * np.maximum(y, 1e-6) ** (1 / 2.4) - 0.055), 0, 1)


def lens(light, seed=1):
    """What glass and film add: a breath of light round what is very bright, corners a little darker, a trace of grain."""
    import cv2

    h, w = light.shape[:2]
    bright = np.minimum(np.maximum(light - 1.2, 0), 6)
    halo = sum(cv2.GaussianBlur(bright, (0, 0), h * s) * k for s, k in ((0.006, 0.05), (0.03, 0.025), (0.09, 0.012)))
    y, x = np.mgrid[-1 : 1 : h * 1j, -1 : 1 : w * 1j]
    return (light + halo) * (1 - 0.16 * np.clip((x * x * 0.5 + y * y * 0.6), 0, 1) ** 1.5)[..., None]


def developed(folder: Path, moment: str, late=(), change=None, by_day={}):
    import OpenEXR

    m = {**MOMENTS[moment], **(change or {})}

    def got(name):
        channels = OpenEXR.File(str(folder / f"{name}.exr")).channels()
        return next(iter(channels.values())).pixels[..., :3].astype(np.float32)

    colour = lambda c: np.array(c, np.float32)
    light = got("sky") * colour(m["sky"]) * m.get("dusk", 1) + got("outside") * colour(m["outside"])
    if "sun" in m:
        hour, c = m["sun"]
        light += got(f"sun-{hour}") * colour(c)
    for path in folder.glob("lamp-*.exr"):
        share = m.get("lamps", 0)
        if moment not in ("evening", "night"):
            share = max(share, by_day.get(path.stem, 0))
        if path.stem in late:
            share = max(share, m.get("late", 0))
        if share:
            light += got(path.stem) * share
    picture = film(lens(light * m["eye"] * colour(m["warm"])))
    noise = np.random.default_rng(1).normal(0, 1, (*picture.shape[:2], 1)) * 0.006
    return np.clip(picture + noise * (1 - picture) ** 0.5, 0, 1)


if __name__ == "__main__":
    from PIL import Image

    work, room, view, out, *hours = sys.argv[1:]
    things = json.loads((Path(__file__).parent / "rooms" / f"{room}.json").read_text())["things"]
    by_day = {f"lamp-{t['id']}": t["light"].get("day", 0) for t in things if t.get("light")}
    late = {f"lamp-{t['id']}" for t in things if t.get("light", {}).get("late")}  # what stays on at night
    dusk = json.loads((Path(__file__).parent / "rooms" / f"{room}.json").read_text())["sun"].get("dusk", 1)
    for hour in hours or MOMENTS:
        picture = developed(Path(work) / f"{room}-{view}", hour, late, {"dusk": dusk if hour in ("evening", "night") else 1}, by_day)
        name = f"{room}-{hour}" + {"first": "", "phone": "-square"}.get(view, f"-{view}")
        Image.fromarray((picture * 255).round().astype(np.uint8)).save(Path(out) / f"{name}.jpg", quality=93)
