"""Turns drawings (icons under a free licence, and our own SVGs) into paper for the pop-ups.

    python scripts/popup-kit.py ICONS_DIR src/popup/kit.json

Needs `shapely` and `svgelements`. ICONS_DIR holds the unpacked npm packages `@iconify-json/game-icons` and
`@iconify-json/fluent-emoji-high-contrast`. Which drawing is what stands in `scripts/popup-kit.txt`: a word, the
drawing, how high it is next to a grown-up (1), other words for it, and what else there is to know (its first lines
explain). Each becomes two sheets: the drawing, and the paper behind it that shows through its holes. Coordinates are
whole numbers, 1000 for the height. What neither set has is ours, in `scripts/popup-things/*.svg`.

People are not drawings: the app builds them itself (`src/popup/figure/`).
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from shapely import affinity
from shapely.geometry import LineString, Polygon
from shapely import set_precision
from shapely.ops import unary_union
from svgelements import SVG, Close, Line, Move, Shape

SETS = {"f": "fluent-emoji-flat", "t": "twemoji", "g": "game-icons"}
FINE = 1 / 260  # of the height: what is smaller than this nobody sees


def rings(shape) -> list[list[tuple[float, float]]]:
    out, ring = [], []
    for part in shape.segments():
        if isinstance(part, Move):
            if len(ring) > 2:
                out.append(ring)
            ring = [(part.end.x, part.end.y)] if part.end else []
        elif isinstance(part, Line | Close):
            if part.end:
                ring.append((part.end.x, part.end.y))
        else:
            ring += [(p.x, p.y) for p in (part.point(n / 10) for n in range(1, 11))]
    return [*out, ring] if len(ring) > 2 else out


def area_of(svg: str):
    """Everything that is filled, as one area: what lies inside another outline is a hole in it, and so on."""
    from io import StringIO

    whole = Polygon()
    for shape in SVG.parse(StringIO(svg)).elements():
        if isinstance(shape, Shape) and str(shape.fill) != "None":
            here = Polygon()
            for ring in rings(shape):
                here = here.symmetric_difference(Polygon(ring).buffer(0))
            whole = whole.union(here)
    return whole


def polygons(area, least: float = 60) -> list[Polygon]:
    parts = area.geoms if hasattr(area, "geoms") else [area]
    return [p for p in parts if isinstance(p, Polygon) and p.area > least]


def flat(ring) -> list[int]:
    points = [round(v) for x, y in list(ring.coords)[:-1] for v in (x, y)]
    return points


def written(area, fine: float = 0.8) -> list[list[list[int]]]:
    """`fine`: how far a line may stray, by FINE. A small round hole strays less, or it would become a square."""

    def less(ring) -> list[int]:
        most = min(1000 * FINE * fine, 2 + 0.02 * Polygon(ring).area ** 0.5)
        return flat(Polygon(ring).simplify(most).exterior)

    return [[less(p.exterior), *(less(h) for h in p.interiors if Polygon(h).area > 200)] for p in polygons(area, 200)]


def filled(area):
    return unary_union([Polygon(p.exterior) for p in polygons(area)])


def between_lines(area):
    """For a drawing in thick lines: the paper that lies between them, and what was solid black at its edge."""
    line = 24
    loose = [p for p in polygons(area) if any(q is not p and Polygon(q.exterior).contains(p) for q in polygons(area))]
    solid = area.buffer(-line * 1.9).buffer(line * 1.9).intersection(area)
    paper = filled(area).difference(area).buffer(line)
    return unary_union([paper, solid.difference(paper.buffer(line))]).difference(unary_union(loose))


def sheet(area, more: list[str], wide: float = 16) -> dict:
    turn = next((int(w) for w in more if w.lstrip("-").isdigit()), 0)
    area = affinity.scale(affinity.rotate(area, -turn), -1 if "mirror" in more else 1, 1)  # y still points down
    for lines in ("lines" in more, False):
        x0, y0, x1, y1 = area.bounds
        scale = 1000 / (y1 - y0)
        area = affinity.scale(affinity.translate(area, -(x0 + x1) / 2, -y1), scale, -scale, origin=(0, 0))
        if not lines:
            break
        area = affinity.scale(between_lines(area), 1, -1, origin=(0, 0))
    # The paper behind it: a little larger all round, without holes, and what lay loose is one now. Where one looks
    # through it, it only follows the lines.
    through = "open" in more
    grow, back, gap = (wide * 1.2, None, 0) if through else (wide * 2.2, None, 0)
    while back is None or (len(polygons(back)) > 1 and gap < 90):
        back = area.buffer(grow + gap).buffer(wide - grow - gap)
        gap += 8
    holes = [Polygon(h) for p in polygons(back) for h in p.interiors] if through else []
    back = filled(back).difference(unary_union([h for h in holes if h.area > 1500]))
    # As fine as it can be without one drawing taking up the room of five.
    # (`fine`: a round one, or one with much to see, may have some more.)
    for fine in (0.3, 0.5, 0.8, 1.2, 1.6) if "fine" in more else (1, 1.3, 1.6, 2, 2.4):
        front = written(area, fine)
        if len(json.dumps(front, separators=(",", ":"))) < (2400 if "fine" in more else 520):
            break
    return {"wide": round((x1 - x0) * scale), "front": front, "back": written(back, 1 if "fine" in more else 2.8)}


def lab(rgb: tuple[int, int, int]) -> tuple[float, float, float]:
    r, g, b = (v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in (c / 255 for c in rgb))
    x = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    y = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    z = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    return (
        0.2104542553 * x + 0.793617785 * y - 0.0040720468 * z,
        1.9779984951 * x - 2.428592205 * y + 0.4505937099 * z,
        0.0259040371 * x + 0.7827717662 * y - 0.808675766 * z,
    )


def painted(svg: str) -> list[tuple[str, object]]:
    """Every coloured piece, from the back to the front. A line becomes a strip of paper."""
    from io import StringIO

    out = []
    for shape in SVG.parse(StringIO(svg)).elements():
        if not isinstance(shape, Shape):
            continue
        clear = float(shape.values.get("opacity") or 1) * float(shape.values.get("fill-opacity") or 1)
        if shape.fill.value is not None and clear > 0.35:
            here = Polygon()
            odd = shape.values.get("fill-rule") == "evenodd"
            cut = sorted((Polygon(r).buffer(0) for r in rings(shape)), key=lambda q: -q.area)
            for one in cut:
                # Without the even-odd rule only what winds the other way is a hole; in these drawings that is
                # whatever lies wholly inside.
                here = here.symmetric_difference(one) if odd or here.contains(one) else here.union(one)
            out.append((shape.fill.hex[:7], here))
        if shape.stroke.value is not None and shape.stroke_width:
            wide = float(shape.stroke_width) * abs(shape.transform.determinant) ** 0.5 / 2
            lines = [LineString(r).buffer(wide) for r in rings(shape) if len(r) > 1]
            if lines:
                out.append((shape.stroke.hex[:7], unary_union(lines)))
    return out


def quiet(colour: str) -> str:
    """The same colour as it looks on dyed paper: never as loud as on a screen."""
    x, a, b = lab(tuple(int(colour[k : k + 2], 16) for k in (1, 3, 5)))
    much = (a * a + b * b) ** 0.5
    less = min(1, 0.135 / much) if much else 1
    x, a, b = 0.03 + x * 0.955, a * less + 0.002, b * less + 0.006
    q = [(x + 0.3963377774 * a + 0.2158037573 * b) ** 3, (x - 0.1055613458 * a - 0.0638541728 * b) ** 3]
    q.append((x - 0.0894841775 * a - 1.291485548 * b) ** 3)
    rgb = (
        4.0767416621 * q[0] - 3.3077115913 * q[1] + 0.2309699292 * q[2],
        -1.2684380046 * q[0] + 2.6097574011 * q[1] - 0.3413193965 * q[2],
        -0.0041960863 * q[0] - 0.7034186147 * q[1] + 1.707614701 * q[2],
    )
    coded = (12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055 for v in (max(0, v) for v in rgb))
    return "#" + "".join(f"{round(min(1, v) * 255):02x}" for v in coded)


MOST = 14  # sheets of paper for one thing


def art(pieces: list[tuple[str, object]], more: list[str]) -> dict:
    """The coloured sheets, each on the first level where it lies on everything that was painted before it."""
    turn = next((int(w) for w in more if w.lstrip("-").isdigit()), 0)
    whole = unary_union([a for _, a in pieces])
    middle = whole.centroid
    flip = -1 if "mirror" in more else 1
    put = lambda a: affinity.scale(affinity.rotate(a, -turn, origin=middle), flip, 1, origin=middle)  # noqa: E731
    pieces = [(c, put(a)) for c, a in pieces]
    x0, y0, x1, y1 = unary_union([a for _, a in pieces]).bounds
    scale = 1000 / (y1 - y0)
    fit = lambda a: affinity.scale(affinity.translate(a, -(x0 + x1) / 2, -y1), scale, -scale, origin=(0, 0))  # noqa: E731
    pieces = [(c, set_precision(fit(a).buffer(0), 0.5)) for c, a in pieces]
    # Colours that hardly differ are the same paper.
    papers: list[str] = []
    seen = []
    for colour, area in pieces:
        if area.area < 260:
            continue
        rgb = tuple(int(colour[n : n + 2], 16) for n in (1, 3, 5))
        same = next((q for q in papers if sum((m - n) ** 2 for m, n in zip(lab(rgb), lab(tuple(int(q[k : k + 2], 16) for k in (1, 3, 5))), strict=True)) < 0.0007), None)
        if not same:
            papers.append(colour)
        seen.append((same or colour, area))
    levels: list[list] = []
    for colour, area in seen:
        first = 0
        for n, (other, there) in enumerate(levels):
            if other != colour and there.intersection(area).area > 30:
                first = n + 1
        at = next((n for n in range(first, len(levels)) if levels[n][0] == colour), None)
        if at is None:
            levels.append([colour, area])
        else:
            levels[at][1] = levels[at][1].union(area)
    while len(levels) > MOST:
        levels.remove(min(levels, key=lambda q: q[1].area))
    # What covers most is the colour that another one takes the place of.
    much: dict[str, float] = {}
    for n, (colour, area) in enumerate(levels):
        much[colour] = much.get(colour, 0) + area.difference(unary_union([b for _, b in levels[n + 1 :]])).area
    main = lab(tuple(int(max(much, key=much.get)[k : k + 2], 16) for k in (1, 3, 5)))
    out = []
    for colour, area in levels:
        here = lab(tuple(int(colour[k : k + 2], 16) for k in (1, 3, 5)))
        kin = (here[1] - main[1]) ** 2 + (here[2] - main[2]) ** 2 < 0.004
        for fine in (0.5, 0.9, 1.4, 2):
            shapes = written(area, fine)
            if len(json.dumps(shapes, separators=(",", ":"))) < 900:
                break
        if shapes:
            out.append([("*" if kin else "") + quiet(colour), shapes])
    return {"wide": round((x1 - x0) * scale), "art": out}


HOW = {"far", "lit", "air", "water", "lines", "mirror", "open", "fine"}


def others(also: str, more: str) -> dict:
    words = more.split()
    where = next((w for w in words if w in ("air", "water", "far")), None)
    colour = next((w for w in words if w not in HOW and not w.lstrip("-").isdigit()), None)
    said = {"also": [w.strip() for w in also.split(",") if w.strip()], "where": where, "lit": "lit" in words, "colour": colour}
    return {k: v for k, v in said.items() if v}


def main(icons: Path, out: Path, only: set[str]) -> None:
    here = Path(__file__).parent
    books = {k: json.loads((icons / v / "icons.json").read_text()) for k, v in SETS.items()}
    kit, wrong, taken = {}, [], set()
    for row in (here / "popup-kit.txt").read_text().splitlines():
        if not row.strip() or row.startswith("#"):
            continue
        word, drawing, high, also, more = [f.strip() for f in f"{row}||||".split("|")[:5]]
        if only and word not in only:
            continue
        drawing, *without = drawing.split()
        key, name = drawing.split(":")
        drawn = here / "popup-things" / f"{word.replace(' ', '-').replace('’', '')}.svg"
        if drawn.exists() and "<!-- paper" in drawn.read_text():
            key, without = "o", []  # drawn for this, in colour
            name = drawn.stem
        ours = here / "popup-things" / f"{name}.svg"
        icon = books[key]["icons"].get(name) if key in books else ours.exists()
        if not icon or {word, *(w.strip() for w in also.split(","))} & taken:
            wrong.append(f"{word}: {drawing}")
            continue
        taken |= {word, *(w.strip() for w in also.split(",") if w.strip())}
        if key in books:
            size = icon.get("width") or books[key].get("width") or 16
            svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}">{icon["body"].replace("currentColor", "#000")}</svg>'
        else:
            svg = ours.read_text()
        if key == "g" or (key == "o" and "<!-- paper" not in svg):  # in one colour
            parts = sorted(polygons(area_of(svg), 0), key=lambda p: -p.area)
            area = unary_union([p for n, p in enumerate(parts) if f"-{n}" not in without])
            kit[word] = {"high": float(high), **others(also, more), **sheet(area, more.split())}
            continue
        pieces = [p for n, p in enumerate(painted(svg)) if f"-{n}" not in without]
        kit[word] = {"high": float(high), **others(also, more), **art(pieces, more.split())}
    if wrong:
        raise SystemExit("No such drawing, or a word that was there already: " + ", ".join(wrong))
    out.write_text(json.dumps(kit, separators=(",", ":"), ensure_ascii=False) + "\n")
    print(len(kit), "things,", round(out.stat().st_size / 1024), "KB")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]), set(sys.argv[3].split(",")) if len(sys.argv) > 3 else set())
