"""Path-traced light for the empty shell of a room, and every shape in small binary files.

    python bake.py ROOM [--fine]        with SNAPSHOT, TEXTURES, WORK and OUT in the environment

``shell.json`` and ``shell.bin`` are the shell; ``things/<kind>.*`` the things that stand in it; ``bake.json``
says which pictures of light there are. Light adds up, so every source is baked alone: the sky, each lamp,
and the sun at three hours, of which only the light that has bounced is kept, because the app draws the
sun itself. The app adds them for the hour it is. For everything without a light map there is a grid of probes.

A picture of light holds the cube root of (irradiance / pi / ``scale``): an ordinary image has too few
steps for the dark corners otherwise. The app's shader undoes it.
"""

import hashlib
import json
import math
import os
import runpy
import sys
import time as clock
from pathlib import Path

import bpy
import numpy as np
from bpy_extras.mesh_utils import mesh_linked_uv_islands
from mathutils import Vector
from PIL import Image

FORMAT = 2
GRID = (24, 24, 8)  # probes across, up, and into the room
DEEP = (-0.20, 0.295, 0.56)  # where they stand in depth: the first, and how the steps grow
SIDES = [(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)]  # of a probe, in the app's axes
# How large a light map is and how many paths each of its points gets. What has bounced is soft.
WIDE = {"sky": 512, "lamp": 1024, "sun": 384, "spines": 256, "floor": 256}
PATHS = {"sky": 64, "lamp": 24, "sun": 64, "probes": 256, "around": 64}
SEEN = 4.5
COARSE = {"sky": 48, "lamp": 24, "sun": 64, "probes": 128, "around": 16}


def run(r, fine: bool):
    """Bakes what is out of date: everything after a change of the shell, one lamp when only that has moved."""
    out = r.WORK / r.SCENE
    out.mkdir(exist_ok=True)
    paths = PATHS if fine else COARSE
    piles = {g: [o for o in r.parts if o["group"] == g] for g in ("case", "room", "outside")}
    groups = {g: join(pile, g) for g, pile in piles.items()}
    lamps = {t["id"]: t for t in r.ROOM["things"] if "light" in t}
    sources = ["sky", *(f"lamp-{n}" for n in lamps), *(f"sun-{n}" for n in range(len(r.ROOM["suns"])))]
    things(r)
    shape = stamp(*(shape_of(r, ob) for ob in groups.values()), FORMAT)
    due = {s: stamp(shape, paths, WIDE, wants(r, s, lamps)) for s in sources}
    old = out / "bake.json"
    meta = json.loads(old.read_text()) if old.exists() else {}
    if meta.get("shell") != shape:
        meta = {"format": FORMAT, "shell": shape, "made": {}, "light": {}, "around": {"images": {}}, "lamps": {}, "bulbs": {}}
        for name in ("case", "room"):
            unwrap(r, groups[name], WIDE["lamp"] * (1 if fine else 0.5) * 3 / 4)
        groups["outside"].data.uv_layers.new(name="light")
        shell = {"unit": {k: round(v, 4) for k, v in zip(("width", "height", "depth"), (r.W, r.H, r.D), strict=True)}, "shelves": [c["polygon"] for c in r.UNIT["compartments"]], **export(groups, out / "shell.bin", small=True)}
        (out / "shell.json").write_text(json.dumps({**shell, "looks": looks(r, *groups.values())}, separators=(",", ":")))
        keep_maps(groups, out / "maps.npz")
    else:
        find_maps(groups, out / "maps.npz")
        shell = json.loads((out / "shell.json").read_text())  # how it shines may have changed, which moves no light
        (out / "shell.json").write_text(json.dumps({**shell, "looks": looks(r, *groups.values())}, separators=(",", ":")))
    lit = {n: r.place_of(t) @ Vector((x, -z, y)) for n, t in lamps.items() for x, y, z in [t["light"]["at"]]}
    meta["suns"] = r.ROOM["suns"]
    todo = [s for s in sources if meta["made"].get(s) != due[s]]
    print("to bake:", *todo or ["nothing"], flush=True)
    if todo:
        for source in light_up(r, groups, todo, meta, out, 1 if fine else 0.5, paths):
            meta["made"][source] = due[source]
            lamp = source.partition("-")[2]
            if lamp in lamps:  # where it was and what it gave: the app follows if it gets another bulb
                x, y, z = lit[lamp]
                meta["lamps"][lamp] = [round(x, 4), round(z, 4), round(-y, 4)]
                meta["bulbs"][lamp] = bulb(lamps[lamp])
            old.write_text(json.dumps(meta, separators=(",", ":"), default=float))  # stopped halfway, it goes on from here
    meta["made"] = due
    for kept in (meta["lamps"], meta["bulbs"]):
        for gone in kept.keys() - lamps.keys():
            del kept[gone]
    for kind in (meta["around"]["images"], *(more["images"] for more in meta["around"]["more"]), *meta["light"].values(), meta["probes"]["images"]):
        for gone in kind.keys() - set(sources):
            del kind[gone]
    old.write_text(json.dumps(meta, separators=(",", ":"), default=float))
    print("done", sum(f.stat().st_size for f in out.glob("*.webp")) // 1024, "KB of light")


def light_up(r, groups, todo, meta, out, share, paths):
    box = r.ROOM["box"]
    sheets = {
        "spines": white_sheet(r, [(0, 0.032, 0), (r.W, 0.032, 0), (r.W, 0.032, r.H), (0, 0.032, r.H)]),
        "floor": white_sheet(r, [(box["left"], -box["back"], 0.013), (box["right"], -box["back"], 0.013), (box["right"], 0, 0.013), (box["left"], 0, 0.013)]),
    }
    points, known = probe_points(r)
    grid = probes(r, points)
    meta["probes"] = {"size": GRID, "low": points[0, :2].round(4).tolist(), "high": points[-1, :2].round(4).tolist(), "deep": DEEP, "images": meta.get("probes", {}).get("images", {})}
    meta["around"]["at"] = [round(r.W / 2, 3), 1.25, 1.0]
    known_ = meta["around"].get("more", [])
    meta["around"]["more"] = [{**place, "images": known_[n]["images"] if n < len(known_) else {}} for n, place in enumerate(r.ROOM.get("mirrors", []))]
    lit = {g: groups[g] for g in ("case", "room")}
    for source in todo:
        start = clock.time()
        kind = source.partition("-")[0]
        light(r, source)
        for m in (m for n, m in r.shapes.materials.items() if n in r.shapes.OUTSIDE):  # so much brighter than its light in here is what you see outside
            m.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = SEEN if kind == "sky" else 0
        meta["around"]["images"][source] = around(r, out / f"around-{source}.webp", 256, paths["around"], meta["around"]["at"])
        for n, more in enumerate(meta["around"]["more"]):
            more["images"][source] = around(r, out / f"around{n}-{source}.webp", 256, paths["around"], more["at"])
        passes = {"INDIRECT"} if kind == "sun" else {"DIRECT", "INDIRECT"}
        for ob in lit.values():
            whiten(ob)

        def shoot(ob, wide, high, count=paths[kind]):
            r.cycles(count, denoise=False)
            r.scene.cycles.use_adaptive_sampling = False
            return bake(ob, wide, high, passes)

        for name, ob, wide in ((*pair, round(WIDE[kind] * share)) for pair in lit.items()):
            meta["light"].setdefault(name, {})[source] = store(clean(shoot(ob, wide, wide)), out / f"{name}-{source}.webp")
        for name, ob in sheets.items():
            wide = round(WIDE[name] * share)
            meta["light"].setdefault(name, {})[source] = store(clean(shoot(ob, wide, wide)), out / f"{name}-{source}.webp")
        scale, pixels = packed(filled(shoot(grid, GRID[0] * 6, GRID[1] * GRID[2], paths["probes"])[..., :3], known))
        Image.fromarray(pixels).save(out / f"probes-{source}.webp", lossless=True, method=6)
        meta["probes"]["images"][source] = {"image": f"probes-{source}.webp", "scale": scale}
        for ob in lit.values():
            colour_again(ob)
        print(source, f"{clock.time() - start:.0f}s", flush=True)
        yield source


def bulb(lamp: dict) -> list[float]:
    """What it gives of red, green and blue."""
    return [round(lamp["light"]["watts"] * c, 4) for c in lamp["light"]["colour"]]


def wants(r, source: str, lamps: dict):
    """All that this source depends on besides the shell. Another bulb is only a number (`bulb`)."""
    kind, _, n = source.partition("-")
    if kind == "lamp":
        return [r.ROOM.get("mirrors"), [lamps[n]["light"][k] for k in ("at", "radius", "aim", "narrow", "soft") if k in lamps[n]["light"]], [round(v, 4) for row in r.place_of(lamps[n]) for v in row]]
    sky = [] if n else [[o.get("sky") for o in r.ROOM["openings"]], r.ROOM.get("skylight")]
    return [{k: v for k, v in r.ROOM["window"].items() if k != "dusk"}, r.ROOM.get("doors"), r.ROOM.get("mirrors"), r.ROOM["suns"][int(n)] if n else None, *sky]


def stamp(*what) -> str:
    """A fingerprint: the same for the same things."""
    return hashlib.sha256(json.dumps(what, sort_keys=True, default=str).encode()).hexdigest()[:12]


def shape_of(r, ob) -> str:
    """Its form and what it is made of: that decides where light goes and what colour it gets."""
    co = np.empty(len(ob.data.vertices) * 3, np.float32)
    ob.data.vertices.foreach_get("co", co)
    out = hashlib.sha256(co.round(4).tobytes())
    for look in looks(r, ob).values():  # what you only see from close by doesn't change the light
        out.update(str([look.get(k) for k in ("colour", "tone", "metal")]).encode())
        if "image" in look:
            out.update((r.TEXTURES / f"{look['image']}.webp").read_bytes())
    return out.hexdigest()


def keep_maps(groups, path: Path):
    """Where every corner lies in the light map, so that one source can be baked again later."""
    maps = {}
    for name, ob in groups.items():
        uv = maps[name] = np.empty(len(ob.data.loops) * 2, np.float32)
        ob.data.uv_layers["light"].data.foreach_get("uv", uv)
    np.savez_compressed(path, **maps)


def find_maps(groups, path: Path):
    for name, uv in np.load(path).items():
        groups[name].data.uv_layers.new(name="light").data.foreach_set("uv", uv)


def light(r, source: str):
    """Only this source shines. The sun is white and so strong that a white wall facing it gives back 1."""
    kind, _, n = source.partition("-")
    r.light(source if kind != "sun" else "none")
    for o in r.scene.objects:
        if o.name.startswith("tree"):
            o.hide_render = kind == "sun"  # the app doesn't know them
    if kind == "sun":
        ob = r.lamp("SUN", "sun", (0, 0, 5), math.pi, (1, 1, 1), math.radians(0.53))
        ob.rotation_euler = sunlight(r.ROOM["window"], r.ROOM["suns"][int(n)]).to_track_quat("-Z", "Y").to_euler()


def sunlight(window, hour: float) -> Vector:
    """The way the light goes at this hour: from the middle of the window to where it lands (`tune` in the app's hours.ts)."""
    lands = np.array(window["lands"])
    middle = np.array(window["at"]) + np.array(window["across"]) / 2 + np.array(window["up"]) / 2
    x, y, z = [np.interp(hour, lands[:, 0], lands[:, i]) for i in (1, 2, 3)] - middle
    return Vector((x, -z, y))


def things(r):
    """Every kind of thing in a file of its own, with the boxes that are roughly its shape."""
    out = r.WORK / "things"
    out.mkdir(exist_ok=True)
    for kind, obs in r.things.items():
        r.things[kind] = [ob := join(obs, kind)]
        info = {**export({"thing": ob}, out / f"{kind}.bin", own_shade(ob)), "blocks": r.shades[kind], **({"rods": r.KNOWN[kind]["rods"]} if "rods" in r.KNOWN[kind] else {}), "looks": looks(r, ob)}
        (out / f"{kind}.json").write_text(json.dumps(info, separators=(",", ":")))


# --------------------------------------------------------------------------------- shapes


def own_shade(ob, far=0.22, rays=40):
    """How open every corner of a thing lies between its own folds, leaves and legs: 1 is open."""
    from mathutils.bvhtree import BVHTree

    mesh = ob.data
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices], [p.vertices for p in mesh.polygons])
    k = np.arange(rays) + 0.5
    up, turn = np.sqrt(1 - k / rays), k * math.pi * (1 + 5**0.5)  # more rays where more light comes from
    ways = np.stack([np.sqrt(k / rays) * np.cos(turn), np.sqrt(k / rays) * np.sin(turn), up], 1)

    def open_(p, n):
        n = Vector(n).normalized()
        a = n.orthogonal().normalized()
        b = n.cross(a)
        at, shut = Vector(p) + n * 0.0012, 0.0
        for x, y, z in ways:
            *_, d = tree.ray_cast(at, a * x + b * y + n * z, far)
            if d is not None:
                shut += (1 - d / far) ** 0.5
        return 1 - shut / rays

    return open_


def select(objects):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in objects:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def join(objects, name):
    select(objects)
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    return ob


def nearness(r, ob, faces) -> float:
    """How finely the light on these faces is kept: all of it close to the bookcase, less behind you."""
    p = np.mean([ob.data.polygons[i].center for i in faces], axis=0)
    away = np.linalg.norm(np.maximum(np.maximum(-p, p - (r.W, r.D, r.H)), 0))
    return float(np.clip(1.2 / max(away, 0.1), 0.35, 1))


def unwrap(r, ob, size):
    select([ob])
    layer = ob.data.uv_layers.new(name="light")
    ob.data.uv_layers.active = layer
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(58), island_margin=0.0, area_weight=0.0, correct_aspect=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    for faces in mesh_linked_uv_islands(ob.data):
        k = nearness(r, ob, faces)
        for i in faces:
            for n in ob.data.polygons[i].loop_indices:
                ob.data.uv_layers["light"].data[n].uv *= k
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.pack_islands(rotate=True, margin_method="FRACTION", margin=2.2 / size, shape_method="AABB")
    bpy.ops.object.mode_set(mode="OBJECT")


def white_sheet(r, corners):
    """What light would fall where the spines are, or on a rug. It feels the light but nothing feels it."""
    ob = r.sheet(corners, "white", "sheet", uv=True)
    ob.data.uv_layers.new(name="light")
    for a, b in zip(ob.data.uv_layers["light"].data, ob.data.uv_layers["tile"].data, strict=True):
        a.uv = b.uv
    ob.data.uv_layers.active = ob.data.uv_layers["light"]
    unseen(ob)
    return ob


def unseen(ob):
    for ray in ("camera", "diffuse", "glossy", "transmission", "shadow", "volume_scatter"):
        setattr(ob, f"visible_{ray}", False)


def probe_points(r):
    """Where the probes are, in the app's axes, and which of them stand free: not in a wall, a board or a table."""
    b = r.ROOM["box"]
    first, step, grows = DEEP
    x = np.linspace(b["left"] + 0.04, b["right"] - 0.04, GRID[0])
    y = np.linspace(0.04, b["ceiling"] - 0.04, GRID[1])
    z = first + step * (2 ** (grows * np.arange(GRID[2])) - 1)
    points = np.stack(np.meshgrid(z, y, x, indexing="ij")[::-1], axis=-1).reshape(-1, 3)
    for obs in r.things.values():
        for o in obs:
            o.hide_set(True)
    bpy.context.view_layer.update()
    seen = bpy.context.evaluated_depsgraph_get()
    ways = [Vector(v).normalized() for v in ((1, 0.1, 0.2), (-1, 0.2, 0.1), (0.1, 1, 0.2), (0.2, -1, -0.1), (0.1, 0.2, 1), (0.2, 0.1, -1))]

    def free(p):  # from inside of something you see the back of its faces
        at = Vector((p[0], -p[2], p[1]))
        hits = [(way, r.scene.ray_cast(seen, at, way)) for way in ways]
        return sum(not hit or normal.dot(way) > 0 for way, (hit, _, normal, *_) in hits) < 2

    known = np.array([free(p) for p in points])
    print("probes", len(known), "free", int(known.sum()), flush=True)
    return points, known


def probes(r, points):
    """A tiny white cube at every point; each of its sides is one pixel of the picture."""
    wide, high = GRID[0] * 6, GRID[1] * GRID[2]
    corners, uvs = [], []
    for n in range(len(points)):
        x, y, z = n % GRID[0], n // GRID[0] % GRID[1], n // (GRID[0] * GRID[1])
        at = Vector((points[n][0], -points[n][2], points[n][1]))
        for k, side in enumerate(SIDES):
            out = Vector((side[0], -side[2], side[1]))
            a = Vector((out.y, out.z, out.x)) * 0.002
            b = out.cross(a)
            corners += [at + out * 0.002 + p for p in (-a - b, a - b, a + b, b - a)]
            u, v = x + k * GRID[0], y + z * GRID[1]
            uvs += [(u / wide, v / high), ((u + 1) / wide, v / high), ((u + 1) / wide, (v + 1) / high), (u / wide, (v + 1) / high)]
    mesh = bpy.data.meshes.new("probes")
    mesh.from_pydata(corners, [], [(i, i + 1, i + 2, i + 3) for i in range(0, len(corners), 4)])
    layer = mesh.uv_layers.new(name="light")
    layer.data.foreach_set("uv", np.array(uvs, np.float32).reshape(-1))
    mesh.materials.append(r.material("white"))
    ob = bpy.data.objects.new("probes", mesh)
    r.scene.collection.objects.link(ob)
    unseen(ob)
    return ob


def filled(sheet, known):
    """What stands in a wall gets the light of its free neighbours, so that none of the dark in there leaks out."""
    nx, ny, nz = GRID
    light = sheet.reshape(nz, ny, 6, nx, 3).transpose(0, 1, 3, 2, 4).copy()  # depth, height, width, side, colour
    known = known.reshape(nz, ny, nx).copy()
    while not known.all():
        total, near = np.zeros_like(light), np.zeros(known.shape)
        for axis in range(3):
            for step in (1, -1):
                there = np.roll(known, step, axis)
                edge = [slice(None)] * 3
                edge[axis] = 0 if step == 1 else -1
                there[tuple(edge)] = False
                total += np.roll(light, step, axis) * there[..., None, None]
                near += there
        grow = ~known & (near > 0)
        light[grow] = total[grow] / near[grow][:, None, None]
        known |= grow
    return light.transpose(0, 1, 3, 2, 4).reshape(sheet.shape)


def export(groups, path: Path, shade=None, small=False):
    """Vertices by group and material: position, normal, texture and light coordinates, and how open they lie (``shade``).
    ``small``: places as whole numbers between two corners, the same for all pieces, so that what meets still meets (a tenth of a millimetre)."""
    blob, pieces = bytearray(), []

    def put(array):
        while len(blob) % 4:
            blob.append(0)
        at = len(blob)
        blob.extend(array.tobytes())
        return at

    low, high = [f([[v.co.x, v.co.z, -v.co.y] for ob in groups.values() for v in ob.data.vertices], axis=0) for f in (np.min, np.max)] if small else (0, 0)

    def whole(rows, a, b):
        """Whole numbers for the way from ``a`` to ``b``, and how to get back."""
        step = np.maximum(b - a, 1e-6) / 65535
        return {"from": np.round(a, 6).tolist(), "step": step.tolist()}, put(((rows - a) / step).round().clip(0, 65535).astype("<u2"))

    for group, ob in groups.items():
        mesh = ob.data
        lit = "light" in mesh.uv_layers
        mesh.calc_loop_triangles()
        n = len(mesh.loop_triangles)
        loops = np.empty(n * 3, np.int32)
        mesh.loop_triangles.foreach_get("loops", loops)
        which = np.empty(n, np.int32)
        mesh.loop_triangles.foreach_get("material_index", which)
        verts = np.empty(len(mesh.loops), np.int32)
        mesh.loops.foreach_get("vertex_index", verts)
        co = np.empty(len(mesh.vertices) * 3, np.float32)
        mesh.vertices.foreach_get("co", co)
        normals = np.empty(len(mesh.loops) * 3, np.float32)
        mesh.corner_normals.foreach_get("vector", normals)
        co, normals = co.reshape(-1, 3), normals.reshape(-1, 3)
        uvs = {}
        for name in ("tile", "light") if lit else ("tile",):
            uv = np.empty(len(mesh.loops) * 2, np.float32)
            mesh.uv_layers[name].data.foreach_get("uv", uv)
            uvs[name] = uv.reshape(-1, 2)
        for index, mat in enumerate(mesh.materials):
            chosen = loops.reshape(-1, 3)[which == index].reshape(-1)
            if not len(chosen):
                continue
            # Blender's z is up and y goes into the wall; the app has y up and z towards you
            p = co[verts[chosen]][:, [0, 2, 1]] * [1, 1, -1]
            q = normals[chosen][:, [0, 2, 1]] * [1, 1, -1]
            rows = np.hstack([p.round(5), q.round(3), *(uv[chosen].round(5) for uv in uvs.values())]).astype(np.float32)
            unique, inverse = np.unique(rows, axis=0, return_inverse=True)
            place, spread = unique[:, :3], unique[:, 6:8]
            steps = {}

            def put_places(name, rows, a, b):
                """As they are, or as whole numbers with how to get back."""
                if not small:
                    return put(rows.astype("<f4"))
                steps[name], at = whole(rows, a, b)
                return at

            shaded = shade and [shade((x, -z, y), (nx, -nz, ny)) for x, y, z, nx, ny, nz in unique[:, :6].tolist()]
            pieces.append(
                {
                    "group": group, "material": mat.name, "vertices": len(unique), "indices": len(inverse),
                    "position": put_places("position", place, low, high),
                    "normal": put((unique[:, 3:6] * 127).round().astype(np.int8)),
                    "tile": put_places("tile", spread, spread.min(axis=0), spread.max(axis=0)),
                    **({"light": put((unique[:, 8:10].clip(0, 1) * 65535).round().astype("<u2"))} if lit else {}),
                    **({"shade": put((np.clip(shaded, 0, 1) * 255).round().astype(np.uint8))} if shaded else {}),
                    "index": put(inverse.reshape(-1).astype("<u4" if len(unique) > 65535 else "<u2")),
                    **({"steps": steps} if small else {}),
                }
            )  # fmt: skip
    path.write_bytes(bytes(blob))
    return {"pieces": pieces}


def looks(r, *objects) -> dict:
    """What the materials look like, for the app (`Look` in room.ts)."""
    out = {}
    for name in sorted({m.name.partition("@")[0] for ob in objects for m in ob.data.materials}):
        about = r.MATERIALS[name]
        look = out[name] = {"rough": 0.7} | {k: about[k] for k in ("colour", "rough", "metal", "slope", "tone", "often", "wire", "sheen", "sheer", "dims", "own") if k in about}
        if "colour" not in about:
            look["image"] = about.get("image", name)
            if "tint" in about:
                look["colour"] = about["tint"]
        if "slope" in about:
            look["fine"] = about.get("fine", look.get("image")) + "-nr"
        if "through" in about:
            look["thin"] = True
    return out


# ---------------------------------------------------------------------------------- light


def whiten(ob):
    """Bakes store light, not colour, but metals have no diffuse part: treat them as paint."""
    for m in ob.data.materials:
        shader = m.node_tree.nodes.get("Principled BSDF")
        m["metal"] = shader.inputs["Metallic"].default_value
        shader.inputs["Metallic"].default_value = 0.0


def colour_again(ob):
    for m in ob.data.materials:
        m.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = m["metal"]


def bake(ob, width, height, passes):
    image = bpy.data.images.new("bake", width, height, float_buffer=True, alpha=True)
    image.generated_color = (0, 0, 0, 0)
    nodes = []
    for m in ob.data.materials:
        node = m.node_tree.nodes.new("ShaderNodeTexImage")
        node.image = image
        uv = m.node_tree.nodes.new("ShaderNodeUVMap")
        uv.uv_map = "light"
        m.node_tree.links.new(uv.outputs[0], node.inputs[0])
        m.node_tree.nodes.active = node
        nodes += [(m, node), (m, uv)]
    select([ob])
    ob.data.uv_layers.active = ob.data.uv_layers["light"]
    bpy.ops.object.bake(type="DIFFUSE", pass_filter=passes, margin=0, use_clear=True)
    pixels = np.empty(width * height * 4, np.float32)
    image.pixels.foreach_get(pixels)
    for m, node in nodes:
        m.node_tree.nodes.remove(node)
    bpy.data.images.remove(image)
    return pixels.reshape(height, width, 4)


def clean(pixels):
    """Fill the gaps between islands before denoising, so no dark edge bleeds in."""
    import cv2

    known = (pixels[..., 3] > 0.5).astype(np.uint8)
    light = pixels[..., :3].copy()
    light[known == 0] = 0
    light = spread(light, known, 8)
    light = denoise(light)
    light[known == 0] = 0
    full = spread(light, known, 24)
    rest = cv2.blur(full, (65, 65))
    empty = full.sum(axis=2) <= 0
    full[empty] = rest[empty]
    return full


def spread(light, known, steps):
    import cv2

    known = known.astype(np.float32)
    light = light * known[..., None]
    kernel = np.ones((3, 3), np.float32)
    for _ in range(steps):
        near = cv2.filter2D(known, -1, kernel, borderType=cv2.BORDER_CONSTANT)
        total = cv2.filter2D(light, -1, kernel, borderType=cv2.BORDER_CONSTANT)
        grow = (known == 0) & (near > 0)
        light[grow] = total[grow] / near[grow][:, None]
        known[grow] = 1
    return light


def denoise(light):
    import pyoidn

    return np.clip(pyoidn.denoise(np.ascontiguousarray(light, np.float32), filter_type="RTLightmap"), 0, None)


def packed(light):
    """As bytes with the top row first, and what they have to be multiplied with."""
    most = light.max(axis=2)
    scale = max(0.002, float(np.percentile(most, 99.7)))
    light = light / np.maximum(most / scale, 1)[..., None]  # what is brighter keeps its colour: a lamp stays warm
    return round(scale, 4), (np.cbrt(np.clip(light / scale, 0, 1)) * 255).round().astype(np.uint8)[::-1]


def store(light, path: Path):
    scale, pixels = packed(light)
    Image.fromarray(pixels).save(path, lossless=True)  # publish.py makes it small
    return {"image": path.name, "scale": scale}


def around(r, path: Path, width, samples, at):
    """The whole room as one picture from ``at``, for reflections."""
    cam = bpy.data.cameras.new("around")
    cam.type = "PANO"
    cam.panorama_type = "EQUIRECTANGULAR"
    ob = bpy.data.objects.new("around", cam)
    ob.location = (at[0], -at[2], at[1])
    ob.rotation_euler = (math.radians(90), 0, 0)
    r.scene.collection.objects.link(ob)
    r.scene.camera = ob
    r.scene.render.resolution_x, r.scene.render.resolution_y = width, width // 2
    r.cycles(samples)
    r.scene.view_settings.view_transform = "Raw"
    r.scene.render.image_settings.file_format = "OPEN_EXR"
    r.scene.render.image_settings.color_mode = "RGB"
    exr = path.with_suffix(".exr")
    r.scene.render.filepath = str(exr)
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(str(exr))
    pixels = np.empty(width * (width // 2) * 4, np.float32)
    image.pixels.foreach_get(pixels)
    pixels = pixels.reshape(width // 2, width, 4)[..., :3]
    bpy.data.images.remove(image)
    exr.unlink()
    bpy.data.objects.remove(ob)
    return store(pixels, path)


if __name__ == "__main__":
    room, *more = sys.argv[1:]
    here = Path(__file__).parent
    work = os.environ["WORK"]
    sys.argv = ["rooms.py", os.environ["SNAPSHOT"], os.environ["TEXTURES"], work, "bake", room, *more]
    runpy.run_path(str(here / "rooms.py"), run_name="rooms")
    sys.argv = ["publish.py", work, os.environ["TEXTURES"], os.environ["OUT"]]
    runpy.run_path(str(here / "publish.py"))
