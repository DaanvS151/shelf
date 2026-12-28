"""A small picture of every model in a folder, with a man-made metre behind it, to throw out the ugly ones.

    python contact.py FOLDER OUT [names...]      sizes come from index.json or picked.json when there is one
"""

import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector


def bounds(obs):
    pts = [o.matrix_world @ Vector(c) for o in obs if o.type == "MESH" for c in o.bound_box]
    return Vector(map(min, zip(*pts, strict=True))), Vector(map(max, zip(*pts, strict=True)))


folder, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
sizes = json.loads(Path(sys.argv[3]).read_text()) if len(sys.argv) > 3 and sys.argv[3].endswith(".json") else {}
names = [a for a in sys.argv[3:] if not a.endswith(".json")]
seen = {}
notes = out / "sizes.json"
if notes.exists():
    seen = json.loads(notes.read_text())
for glb in sorted(folder.glob("*.glb")):
    n = glb.stem
    if names and n not in names or not names and (out / f"{n}.jpg").exists():
        continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    try:
        bpy.ops.import_scene.gltf(filepath=str(glb))
    except Exception as e:  # noqa: BLE001
        print("BAD", n, e)
        continue
    for o in list(s.objects):
        if o.type in ("LIGHT", "CAMERA"):
            bpy.data.objects.remove(o)
    bpy.context.view_layer.update()
    obs = [o for o in s.objects if o.type == "MESH" and not o.hide_render]
    if not obs:
        print("EMPTY", n)
        continue
    lo, hi = bounds(obs)
    size = hi - lo
    k = sizes[n]["size"] / max(size) if n in sizes else 1
    seen[n] = {"box": [round(v * k, 4) for v in size], "k": k, "tris": sum(len(o.data.loop_triangles) or len(o.data.polygons) for o in obs), "materials": len(bpy.data.materials)}
    s.render.engine = "CYCLES"
    s.cycles.samples, s.cycles.use_denoising, s.cycles.max_bounces = 20, True, 5
    s.render.resolution_x = s.render.resolution_y = 260
    w = bpy.data.worlds.new("w")
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.5, 0.52, 0.55, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.7
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 3, 0.3, (0.8, 0.2, 0.6)
    s.collection.objects.link(sun)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    s.collection.objects.link(cam)
    s.camera = cam
    mid, far = (lo + hi) / 2, size.length
    cam.data.lens, cam.data.clip_end, cam.data.clip_start = 60, far * 20, far / 100
    way = Vector((0.55, -1, 0.42)).normalized()
    cam.location = mid + way * far * 1.75
    cam.rotation_euler = (-way).to_track_quat("-Z", "Y").to_euler()
    s.render.image_settings.file_format = "JPEG"
    s.render.filepath = str(out / f"{n}.jpg")
    bpy.ops.render.render(write_still=True)
    notes.write_text(json.dumps(seen, indent=1))
    print("done", n, seen[n], flush=True)
