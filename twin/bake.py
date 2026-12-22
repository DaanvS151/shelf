"""Path-traced light for the rooms, stored in textures, and the geometry in a small binary file.

For every room: ``room.json`` + ``room.bin`` (geometry by material), light maps for day and
evening (one for the bookcase, one for the rest), the light that reaches the spines of the
books, and what the room looks like all around for reflections.

A light map holds the cube root of (irradiance / pi / ``scale``): an ordinary image has too few
steps for the dark corners otherwise. The app's shader undoes it.
"""

import json
import math
import time as clock
from pathlib import Path

import bpy
import numpy as np
from PIL import Image

TIMES = ("day", "evening")


def run(r, fine: bool):
    out = r.WORK / r.SCENE
    out.mkdir(exist_ok=True)
    size = {"case": 2048 if fine else 512, "room": 1536 if fine else 512}
    samples = 96 if fine else 24
    piles = {g: [o for o in r.parts if o["group"] == g] for g in ("case", "room", "outside")}
    groups = {g: join(piles[g], g) for g in ("case", "room")}
    for name, ob in groups.items():
        unwrap(ob, size[name])
    spines = spine_plane(r)
    for ob in piles["outside"]:
        ob.data.uv_layers.new(name="light")
    meta = export(r, {**groups, **{o["group"]: o for o in piles["outside"]}}, out)
    for ob in groups.values():
        whiten(ob)
    r.cycles(samples, denoise=False)
    r.scene.cycles.use_adaptive_sampling = False
    for when in TIMES:
        r.light(when, r.INFO)
        for name, ob in groups.items():
            start = clock.time()
            pixels = bake(r, ob, size[name], size[name])
            meta["light"].setdefault(name, {})[when] = store(pixels, out / f"{name}-{when}.webp")
            print(when, name, f"{clock.time() - start:.0f}s", flush=True)
        for b in r.blocks:
            b.hide_render = True
        pixels = bake(r, spines, 512, 512)
        meta["light"].setdefault("spines", {})[when] = store(pixels, out / f"spines-{when}.webp")
        for b in r.blocks:
            b.hide_render = False
    colour_again(groups.values())
    for when in TIMES:
        r.light(when, r.INFO)
        meta["around"][when] = around(r, out / f"around-{when}.webp", 512 if fine else 256, 64 if fine else 12)
        print(when, "around", flush=True)
    (out / "room.json").write_text(json.dumps(meta, separators=(",", ":")))
    print("done", sum(f.stat().st_size for f in out.iterdir()) // 1024, "KB")


# --------------------------------------------------------------------------------- shapes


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


def unwrap(ob, size):
    select([ob])
    layer = ob.data.uv_layers.new(name="light")
    ob.data.uv_layers.active = layer
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(58), island_margin=0.0, area_weight=0.0, correct_aspect=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, margin_method="FRACTION", margin=2.2 / size, shape_method="AABB")
    bpy.ops.object.mode_set(mode="OBJECT")


def spine_plane(r):
    """A white sheet where the spines are. It feels the light but nothing feels it."""
    y = 0.032
    ob = r.sheet([(0, y, 0), (r.W, y, 0), (r.W, y, r.H), (0, y, r.H)], "white", "spines", uv=True)
    ob.data.uv_layers.new(name="light")
    for a, b in zip(ob.data.uv_layers["light"].data, ob.data.uv_layers["tile"].data, strict=True):
        a.uv = b.uv
    ob.data.uv_layers.active = ob.data.uv_layers["light"]
    for ray in ("camera", "diffuse", "glossy", "transmission", "shadow", "volume_scatter"):
        setattr(ob, f"visible_{ray}", False)
    return ob


def export(r, groups, out):
    """Vertices by group and material: position, normal, texture and light coordinates."""
    blob, pieces = bytearray(), []

    def put(array):
        while len(blob) % 4:
            blob.append(0)
        at = len(blob)
        blob.extend(array.tobytes())
        return at

    for group, ob in groups.items():
        mesh = ob.data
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
        for name in ("tile", "light"):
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
            rows = np.hstack([p.round(5), q.round(3), uvs["tile"][chosen].round(5), uvs["light"][chosen].round(5)]).astype(np.float32)
            unique, inverse = np.unique(rows, axis=0, return_inverse=True)
            pieces.append(
                {
                    "group": group, "material": mat.name, "vertices": len(unique), "indices": len(inverse),
                    "position": put(unique[:, :3].astype("<f4")),
                    "normal": put((unique[:, 3:6] * 127).round().astype(np.int8)),
                    "tile": put(unique[:, 6:8].astype("<f4")),
                    "light": put((unique[:, 8:10].clip(0, 1) * 65535).round().astype("<u2")),
                    "index": put(inverse.reshape(-1).astype("<u4" if len(unique) > 65535 else "<u2")),
                }
            )  # fmt: skip
    (out / "room.bin").write_bytes(bytes(blob))
    info = r.INFO
    flip = lambda p: [round(p[0], 4), round(p[2], 4), round(-p[1], 4)]
    return {
        "unit": {"width": round(r.W, 4), "height": round(r.H, 4), "depth": round(r.D, 4)},
        "eye": flip(info["eye"]), "look": flip(info["look"]), "lamps": info["lamps"],
        "pieces": pieces, "light": {}, "around": {},
        "plain": {k: [[round(c, 4) for c in v[0]], v[1], v[2]] for k, v in r.PLAIN.items()},
    }  # fmt: skip


# ---------------------------------------------------------------------------------- light


def whiten(ob):
    """Bakes store light, not colour, but metals have no diffuse part: treat them as paint."""
    for m in ob.data.materials:
        shader = m.node_tree.nodes.get("Principled BSDF")
        m["metal"] = shader.inputs["Metallic"].default_value
        shader.inputs["Metallic"].default_value = 0.0


def colour_again(objects):
    for ob in objects:
        for m in ob.data.materials:
            m.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = m["metal"]


def bake(r, ob, width, height):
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
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=0, use_clear=True)
    pixels = np.empty(width * height * 4, np.float32)
    image.pixels.foreach_get(pixels)
    pixels = pixels.reshape(height, width, 4)
    for m, node in nodes:
        m.node_tree.nodes.remove(node)
    bpy.data.images.remove(image)
    return clean(pixels)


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


def store(light, path: Path):
    most = light.max(axis=2)
    scale = max(0.05, float(np.percentile(most, 99.7)))
    light = light / np.maximum(most / scale, 1)[..., None]  # what is brighter keeps its colour: a lamp stays warm
    pixels = (np.cbrt(np.clip(light / scale, 0, 1)) * 255).round().astype(np.uint8)[::-1]
    Image.fromarray(pixels).save(path, quality=90, method=5)
    return {"image": path.name, "scale": round(scale, 4)}


def around(r, path: Path, width, samples):
    """The whole room as one picture from in front of the shelves, for reflections."""
    cam = bpy.data.cameras.new("around")
    cam.type = "PANO"
    cam.panorama_type = "EQUIRECTANGULAR"
    ob = bpy.data.objects.new("around", cam)
    ob.location = (r.W / 2, -1.0, 1.25)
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
