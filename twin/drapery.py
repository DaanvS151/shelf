"""Cloth that hangs, and what it hangs from."""

import math

import bpy
import numpy as np
from mathutils import Matrix

import bmesh  # isort: skip
from shapes import curve, finish, net, new_object, parts, rod, soft_box, tube
from things import shape


@shape
def drape(size, of="linen", plans=(), hem=0.06, step=0.012, crease=None, ripple=None, shade=0.35):
    """A curtain as it hangs in the house; the origin is on the floor below its rail.
    ``plans``: the cloth seen from above at some heights (parts of the whole, from the hem up), each through the same
    number of points [along the rail, into the room]: the folds run from point to point. ``crease``: [height, how
    deep, how far it reaches] of the small folds where something holds it together. ``ripple``: [how deep, how wide] of the soft ones
    that run all the way down. ``shade``: how much light it keeps
    from what is behind it: cloth lets some through, and it is no box."""
    high = size[1]
    heights = np.array([p[0] for p in plans]) * high
    n = max(8, round(max(np.linalg.norm(np.diff(curve(p, 200), axis=0), axis=1).sum() for _, p in plans) / step))
    lines = np.array([curve(p, n) for _, p in plans])
    slopes = np.gradient(lines, heights, axis=0) if len(plans) > 2 else np.zeros_like(lines) + (lines[1] - lines[0]) / high
    levels = [0, hem - 0.003, hem, hem + 0.004, *np.linspace(hem, high, 9 * len(plans) - 6)[1:]]
    rows, uv = [], []
    arc = np.append(0, np.cumsum(np.linalg.norm(np.diff(lines[0], axis=0), axis=1)))
    for z in levels:
        i = min(max(np.searchsorted(heights, z) - 1, 0), len(plans) - 2)
        h = heights[i + 1] - heights[i]
        t = (z - heights[i]) / h
        p = (1 + 2 * t) * (1 - t) ** 2 * lines[i] + t * (1 - t) ** 2 * h * slopes[i] + t * t * (3 - 2 * t) * lines[i + 1] + t * t * (t - 1) * h * slopes[i + 1]
        out = np.gradient(p, axis=0)[:, ::-1] * [-1, 1]
        out /= np.linalg.norm(out, axis=1, keepdims=True)
        lift = np.full(n + 1, 0.0022 if z < hem - 0.001 else -0.0012 if z < hem + 0.001 else 0.0)  # the hem is folded double and stitched
        if ripple:
            deep, wide = ripple
            lift += deep * np.sin(arc * 2 * math.pi / wide + 1.1 * np.sin(arc * 13) + 0.5 * math.sin(z * 2.1)) * np.clip(np.minimum(arc, arc[-1] - arc) / wide, 0, 1)
        if crease:
            at, deep, far = crease
            lift += deep * math.exp(-(((z - at) / far) ** 2)) * np.sin(arc * 260 + 1.6 * np.sin(arc * 31) + (z - at) * 9 * np.sin(arc * 17))
        p = p + out * lift[:, None]
        rows.append([(x, -y, z + 0.004 * math.sin(a * 9 + 1) * (z < hem)) for (x, y), a in zip(p, arc, strict=True)])
        uv.append([(a / 0.22, z / 0.22) for a in arc])
    net(rows, of, uv=uv)
    x0, x1 = lines[..., 0].min(), lines[..., 0].max()
    y0, y1 = lines[..., 1].min(), lines[..., 1].max()
    return {"blocks": [[*(round(float(v), 3) for v in (x0, 0, y0, x1, high, y1)), shade]]}


@shape
def rail(size, of="rail-metal", brackets=(-0.44, 0.44)):
    """A straight tube along x before a wall, with plain caps; the origin is its middle. ``brackets``: where they are, as parts of its length."""
    x, r, wall = size[0] / 2, size[1] / 2, size[2]
    rod((-x, 0, 0), (x, 0, 0), r, of, "thing", sides=16)
    for end in (-1, 1):
        rod((end * x, 0, 0), (end * (x + 0.022), 0, 0), r * 1.18, of, "thing", sides=16)
    for part in brackets:
        at = part * size[0]
        tube([(at, 0, 0), (at, wall * 0.6, 0), (at, wall, 0)], 0.007, of)
        soft_box(at - 0.018, at + 0.018, wall - 0.005, wall, -0.03, 0.03, of, 0.0015)


@shape
def tie_back(size, of="carved-dark", strap="strap-dark", band=(), lobes=(), scrolls=()):
    """A bent strap round a curtain that ends in a carved leaf; the origin is on the wall.
    ``band``: the line of the strap, ``lobes``: [x, y, z, half as long, high, thick, turned in degrees],
    ``scrolls``: ridges on it, each a line of [x, z]. All in the shape's own axes: right, into the wall, up."""
    tube(curve(band, 26), 0.0105, strap, sides=8, flat=0.17, caps=True)
    front = min(p[1] for p in lobes)
    mesh = bmesh.new()

    def put(ob):
        mesh.from_mesh(ob.data)
        bpy.data.objects.remove(ob)

    for x, y, z, a, b, c, turn in lobes:
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1)
        spin = Matrix.Translation((x, y, z)) @ Matrix.Rotation(-math.radians(turn), 4, "Y") @ Matrix.Diagonal((a, c, b, 1))
        bmesh.ops.transform(bm, matrix=spin, verts=bm.verts)
        put(new_object("lobe", bm))
    for line in scrolls:
        points = curve([(x, front - 0.021 + 0.12 * abs(x + 0.02), z) for x, z in line], 5 * len(line))
        tube(points, np.interp(np.linspace(0, 1, len(points)), [0, 0.2, 1], [0.0035, 0.006, 0.0035]), of, caps=True)
        put(parts.pop())
    ob = new_object("carved", mesh)
    for kind, settings in (("REMESH", {"mode": "VOXEL", "voxel_size": 0.0018}), ("SMOOTH", {"factor": 0.5, "iterations": 1}), ("DECIMATE", {"ratio": 0.1})):
        m = ob.modifiers.new(kind, kind)
        for key, value in settings.items():
            setattr(m, key, value)
        if kind == "DECIMATE":  # to a fixed number, however it came out
            m.show_viewport = False
            bpy.context.view_layer.update()
            count = len(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.polygons)
            m.show_viewport, m.ratio = True, min(1, 1600 / (2 * count))
    bpy.context.view_layer.update()
    ob.data = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    ob.modifiers.clear()
    finish(ob, of, "thing", smooth=True)
    return {"blocks": [[-0.13, -0.085, -front - 0.03, 0.08, 0.08, -front + 0.03, 0.4]]}
