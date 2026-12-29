"""Makes a room for the app, or a quick look at one.

    python make.py fantasy --look                 a small picture of the first view through an ordinary lens (half a minute to two)
    python make.py fantasy --look -30,0,60        somewhere else: lon, lat and how wide it sees; --wide 600 --samples 64 for a better one
    python make.py fantasy --quick                everything of the contract, small and rough
    python make.py fantasy --look --filled        the same with made-up books on the boards, as it will be in the app
    python make.py fantasy --fine                 for good: 2728 x 1804 (22 px a degree), in strips, so that others get their turn between them
    python make.py fantasy --again exposure=0.3   only develop and pack again, no rendering

Building goes on beside others; for rendering it takes its turn (a lock, and it is nice to them).
"""

import argparse
import fcntl
import importlib
import json
import math
import os
import re
import shutil
import sys
import time
from pathlib import Path

import numpy as np

import develop

GR = Path(os.environ.get("GR", Path.home() / ".cache" / "shelf-rooms"))  # models, raw light and tries: large, and never in Git
APP = Path(__file__).parents[2] / "app" / "public" / "genres"


class Turn:
    """Only one renders at a time."""

    def __enter__(self):
        for part in ("rooms", "shots", "tmp/drawn", "skies"):
            (GR / part).mkdir(parents=True, exist_ok=True)
        self.f = open(GR / "render.lock", "w")
        start = time.time()
        fcntl.flock(self.f, fcntl.LOCK_EX)
        if time.time() - start > 5:
            print(f"waited {time.time() - start:.0f} s for my turn", flush=True)

    def __exit__(self, *_):
        self.f.close()


def prepare(samples, wide, high):
    """How Cycles works here: enough bounces for a room, no caustics, each group of lights apart, the noise left in for develop.py."""
    import bpy

    s = bpy.context.scene
    s.render.engine = "CYCLES"
    c = s.cycles
    c.samples, c.use_denoising, c.use_adaptive_sampling, c.adaptive_threshold = samples, False, True, 0.04
    c.adaptive_min_samples = min(samples, 16)
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.transparent_max_bounces = 6, 3, 2, 6, 24
    c.caustics_reflective = c.caustics_refractive = False
    c.blur_glossy, c.sample_clamp_indirect, c.sample_clamp_direct = 1.0, 4.0, 0.0
    c.use_light_tree = True
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = wide, high, 100
    s.render.film_transparent = False
    s.render.threads_mode = "AUTO"
    s.render.use_persistent_data = True
    layer = bpy.context.view_layer
    layer.cycles.denoising_store_passes = True
    s.render.image_settings.media_type = "MULTI_LAYER_IMAGE"
    s.render.image_settings.file_format = "OPEN_EXR_MULTILAYER"
    s.render.image_settings.color_depth = "16"
    return s


def eye(r, lens=None):
    """The camera: the panorama part of the contract, or (lon, lat, how wide in degrees) through an ordinary lens."""
    import bpy

    cam = bpy.data.objects.get("eye") or bpy.data.objects.new("eye", bpy.data.cameras.new("eye"))
    if not cam.users_collection:
        bpy.context.scene.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    d = cam.data
    cam.location, d.clip_start, d.clip_end = (0, 0, r.eye), 0.02, 5000
    if lens:
        lon, lat, wide = lens
        d.type, d.sensor_fit, d.angle = "PERSP", "HORIZONTAL", math.radians(wide)
        cam.rotation_euler = (math.radians(90 + lat), 0, -math.radians(lon))
    else:
        d.type, d.panorama_type = "PANO", "EQUIRECTANGULAR"
        d.longitude_min, d.longitude_max = (math.radians(v) for v in develop.LON)
        d.latitude_min, d.latitude_max = (math.radians(v) for v in develop.LAT)
        cam.rotation_euler = (math.radians(90), 0, 0)
    return cam


def strips(path, count):
    """The big picture in strips, each its own file: the lock is free between them."""
    import bpy

    s = bpy.context.scene
    s.render.use_border, s.render.use_crop_to_border = True, True
    s.render.border_min_x, s.render.border_max_x = 0, 1
    for k in range(count):
        s.render.border_min_y, s.render.border_max_y = 1 - (k + 1) / count, 1 - k / count
        shoot(path.with_name("part.exr"), f"strip {k + 1} of {count}")
        path.with_name("part.exr").rename(path.with_name(f"{path.stem}-{k}.exr"))
    s.render.use_border = False


def made_up_books(r):
    """Books that stand in for the real ones, only for looking: never in the pictures for the app."""
    from mathutils import Matrix, Vector

    import stuff
    from build import new

    ran = np.random.default_rng(5)
    m, n, shader = stuff.blank("book")
    n.put(shader.inputs["Base Color"], n.add("Attribute", attribute_name="dye").outputs["Color"])
    shader.inputs["Roughness"].default_value = 0.6
    dyes = [(0.20, 0.02, 0.02), (0.03, 0.09, 0.05), (0.02, 0.04, 0.12), (0.25, 0.13, 0.04), (0.42, 0.33, 0.20), (0.07, 0.035, 0.02), (0.30, 0.07, 0.03), (0.05, 0.10, 0.12), (0.015, 0.015, 0.018), (0.36, 0.25, 0.05)]
    v, f, c = [], [], []

    def box(where, x, w, d, h, dye):
        k = len(v)
        v.extend(where @ Vector((x + a * w, y * d, z * h)) for a in (0, 1) for y in (0, 1) for z in (0, 1))
        for face, light in (((0, 1, 3, 2), 0), ((4, 6, 7, 5), 0), ((0, 4, 5, 1), 0), ((2, 3, 7, 6), 1), ((0, 2, 6, 4), 1), ((1, 5, 7, 3), 1)):
            f.append([k + i for i in face])
            c.append((0.55, 0.45, 0.32) if light else dye)

    for b in r.boards:
        a, e = Vector(b["at"]), Vector(b["to"])
        way = (e - a).normalized()
        where = Matrix.Translation(a) @ Matrix((way, Vector((-way.y, way.x, 0)).normalized(), Vector((0, 0, 1)))).transposed().to_4x4()
        x, full = 0.01, (e - a).length * ran.uniform(0.80, 0.98)
        while x < full - 0.05:
            w, h = ran.uniform(0.016, 0.052), min(ran.uniform(0.175, 0.245), b["high"] - 0.02)
            dye = np.array(dyes[ran.integers(len(dyes))]) * ran.uniform(0.7, 1.5)
            box(where @ Matrix.Translation((0, 0.012 + ran.uniform(0, 0.015), 0.001)), x, w - 0.001, 0.15, h, dye)
            box(where @ Matrix.Translation((0, 0.0112, h * 0.72)), x + 0.001, w - 0.003, 0.002, h * 0.07, (0.55, 0.36, 0.10))
            x += w
    for t in r.stands:
        where = Matrix.Translation(t["at"]) @ Matrix.Rotation(math.radians(t["turn"]), 4, "Z") @ Matrix.Rotation(-math.radians(t["lean"]), 4, "X")
        w, h, dye = t["high"] * 0.65, t["high"], np.array(dyes[ran.integers(8)]) * 1.4
        box(where, -w / 2, w, 0.024, h, dye)
        box(where @ Matrix.Translation((0, -0.001, h * 0.66)), -w * 0.36, w * 0.72, 0.001, h * 0.16, (0.65, 0.50, 0.24))
        box(where @ Matrix.Translation((0, -0.001, h * 0.14)), -w * 0.25, w * 0.5, 0.001, h * 0.40, dye * 0.4 + 0.1)
    ob = new("made-up books", v, f, m, smooth=False)
    layer = ob.data.attributes.new("dye", "FLOAT_COLOR", "CORNER")
    layer.data.foreach_set("color", np.repeat(np.hstack([np.array(c), np.ones((len(c), 1))]), 4, axis=0).astype(np.float32).ravel())


def shoot(path, name="light"):
    import bpy

    s = bpy.context.scene
    s.render.filepath = str(path)
    start = time.time()
    with Turn():
        begun = time.time()
        bpy.ops.render.render(write_still=True)
    print(f"{name}: {time.time() - begun:.0f} s (and {begun - start:.0f} s in the queue)", flush=True)


def white_books(r):
    """Every board full of light grey blocks, and a card on every stand: what the light does to a book is read from them."""
    import bpy
    from mathutils import Matrix, Vector

    from build import new

    m = bpy.data.materials.new("book")
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*(develop.GREY,) * 3, 1)
    p.inputs["Roughness"].default_value, p.inputs["Specular IOR Level"].default_value = 1.0, 0.1

    def box(w, d, h, where):
        v = [(x, y, z) for x in (0, w) for y in (0, d) for z in (0, h)]
        ob = new("white", v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m, smooth=False)
        ob.matrix_world, ob.pass_index = where, 77

    for b in r.boards:
        a, e = Vector(b["at"]), Vector(b["to"])
        way = (e - a).normalized()
        turn = Matrix((way, Vector((-way.y, way.x, 0)).normalized(), Vector((0, 0, 1)))).transposed().to_4x4()
        box((e - a).length - 0.01, min(0.15, b["deep"] - 0.03), min(0.225, b["high"] - 0.03), Matrix.Translation(a + way * 0.005) @ turn @ Matrix.Translation((0, 0.018, 0.001)))
    for t in r.stands:
        where = Matrix.Translation(t["at"]) @ Matrix.Rotation(math.radians(t["turn"]), 4, "Z") @ Matrix.Rotation(-math.radians(t["lean"]), 4, "X")
        box(t["high"] * 0.65, 0.022, t["high"], where @ Matrix.Translation((-t["high"] * 0.325, 0, 0.001)))


def distances(r, path):
    """How far everything is, for the parallax; glass and flames do not count."""
    import bpy
    from mathutils import Vector

    deps = bpy.context.evaluated_depsgraph_get()
    scene, out = bpy.context.scene, np.full((develop.GRID[1], develop.GRID[0]), 65535, np.uint16)
    start = Vector((0, 0, r.eye))
    for j, lat in enumerate(np.radians(np.linspace(develop.LAT[1], develop.LAT[0], develop.GRID[1]))):
        for i, lon in enumerate(np.radians(np.linspace(*develop.LON, develop.GRID[0]))):
            way = Vector((math.sin(lon) * math.cos(lat), math.cos(lon) * math.cos(lat), math.sin(lat)))
            at = start
            for _ in range(12):
                hit, p, _, _, ob, _ = scene.ray_cast(deps, at, way)
                if not hit or not ob.get("air"):
                    break
                at = p + way * 0.002
            if hit and (p - start).length < 60:
                out[j, i] = round((p - start).length * 1000)
    path.write_bytes(out.astype("<u2").tobytes())


def build(key):
    import bpy

    import build as shapes
    import kit

    bpy.ops.wm.read_factory_settings(use_empty=True)
    kit.stuff.forget()
    kit._loaded.clear()
    shapes.seed(sum(map(ord, key)) * 101)
    r = kit.Room(key)
    start = time.time()
    importlib.import_module(key).build(r)
    s = bpy.context.scene
    print(f"{key} built in {time.time() - start:.0f} s: {len(s.objects)} things, {sum(len(o.data.polygons) for o in s.objects if o.type == 'MESH') / 1e6:.2f} M faces, {sum((b['to'][0] - b['at'][0]) ** 2 + (b['to'][1] - b['at'][1]) ** 2 for b in r.boards) and sum(math.dist(b['at'], b['to']) for b in r.boards):.2f} m of board, {len(r.stands)} stands", flush=True)
    for b in r.boards:
        near = min(math.dist(b["at"], (0, 0, r.eye)), math.dist(b["to"], (0, 0, r.eye)))
        print("  board", r.angle(b["at"]), "to", r.angle(b["to"]), f"free {b['high']:.2f}, {near:.1f} m away")
    for t in r.stands:
        print("  stand", r.angle(t["at"]), f"{math.dist(t['at'], (0, 0, r.eye)):.1f} m away")
    return r


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("room")
    p.add_argument("--look", nargs="?", const="first")
    p.add_argument("--quick", action="store_true")
    p.add_argument("--fine", action="store_true")
    p.add_argument("--again", nargs="*")
    p.add_argument("--wide", type=int)
    p.add_argument("--samples", type=int)
    p.add_argument("--books", action="store_true", help="--look with the white blocks on the boards")
    p.add_argument("--out")
    p.add_argument("--filled", action="store_true", help="--look with made-up books")
    p.add_argument("--tall", action="store_true", help="--look lon,lat,wide in the shape of a phone")
    p.add_argument("--strips", type=int, default=6)
    args, more = p.parse_known_args([re.sub(r"^(-[\d.]+,)", r" \1", a) for a in sys.argv[1:]])
    folder = GR / "rooms" / args.room
    folder.mkdir(parents=True, exist_ok=True)
    first = GR / "shots" / f"{args.room}-first.png"
    if args.again is not None:
        develop.develop(folder, develop.words(args.again + more))
        develop.phone(folder, first)
        print(f"{develop.pack(folder, APP / f'{args.room}.bin') / 1000:.0f} kB packed")
        return
    os.nice(10)
    r = build(args.room)
    if args.books:
        white_books(r)
    if args.filled and args.look:
        made_up_books(r)
    if args.look:
        lens = (*r.look, 52) if args.look == "first" else tuple(map(float, args.look.split(",")))
        wide = args.wide or 384
        high = round(wide * (678 / 384 if args.look == "first" or args.tall else 0.8))
        prepare(args.samples or 48, wide, high)
        eye(r, lens)
        part = GR / "tmp" / args.room
        part.mkdir(parents=True, exist_ok=True)
        shoot(part / "raw.exr", "look")
        groups = develop.kept(part, "raw")
        how = {**develop.SETTINGS, **r.how, **develop.words(more)}
        out = Path(args.out) if args.out else GR / "shots" / f"{args.room}-look.png"
        seen = develop.picture(develop.mix(groups, how), how)
        develop.save(seen, out.with_suffix(".jpg"), 92)
        develop.judge(seen * 255)
        (part / "how.json").write_text(json.dumps(r.how))
        print(out.with_suffix(".jpg"), "groups:", *groups)
        return
    wide, high, samples = (2728, 1804, args.samples or round(48 * r.samples)) if args.fine else (args.wide or 868, round((args.wide or 868) * 82 / 124), args.samples or 32)
    for old in (*folder.glob("*.npz"), *folder.glob("*.exr")):
        old.unlink()
    (folder / "room.json").write_text(json.dumps(r.data(), indent=1))
    (folder / "how.json").write_text(json.dumps(r.how, indent=1))
    distances(r, folder / "depth.bin")
    prepare(samples, wide, high)
    eye(r)
    if args.fine:
        strips(folder / "raw.exr", args.strips)
    else:
        shoot(folder / "raw.exr", "room")
    white_books(r)
    s = prepare(max(samples, 48), 682, 451)
    import bpy

    bpy.context.view_layer.use_pass_object_index = True
    del s
    shoot(folder / "white.exr", "white books")
    develop.develop(folder)
    develop.phone(folder, first)
    print(f"{develop.pack(folder, APP / f'{args.room}.bin') / 1000:.0f} kB packed; {first}")
    if args.fine:
        shutil.copy(folder / "room.webp", GR / "shots" / f"{args.room}-room.webp")


if __name__ == "__main__":
    main()
