"""Turns drawings (icons under a free licence, and our own SVGs) into paper for the pop-ups.

    python scripts/popup-kit.py ICONS_DIR src/popup/kit.json

Needs `shapely` and `svgelements`. ICONS_DIR holds the unpacked npm packages `@iconify-json/game-icons` and
`@iconify-json/fluent-emoji-high-contrast`. Which drawing is what stands in `scripts/popup-kit.txt`: a word, the
drawing, how high it is next to a grown-up (1), other words for it, and what else there is to know (its first lines
explain). Each becomes two sheets: the drawing, and the paper behind it that shows through its holes. Coordinates are
whole numbers, 1000 for the height. What neither set has is ours, in `scripts/popup-things/*.svg`.

People are our own drawings, `scripts/popup-people/*.svg`, in flat colours that say from which paper a part is cut
(`PAPERS`). The first line of such a file is a comment: how high, the colour of the clothes, other words for them,
and their skin when it isn't light.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

from shapely import affinity
from shapely.geometry import Polygon
from shapely.ops import unary_union
from svgelements import SVG, Close, Line, Move, Shape

SETS = {"g": "game-icons", "f": "fluent-emoji-high-contrast"}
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
    for fine in (1, 1.3, 1.6, 2, 2.4):
        front = written(area, fine)
        if len(json.dumps(front, separators=(",", ":"))) < 520:
            break
    return {"wide": round((x1 - x0) * scale), "front": front, "back": written(back, 2.8)}


HOW = {"far", "lit", "air", "water", "lines", "mirror", "open"}


def others(also: str, more: str) -> dict:
    words = more.split()
    where = next((w for w in words if w in ("air", "water", "far")), None)
    colour = next((w for w in words if w not in HOW and not w.lstrip("-").isdigit()), None)
    said = {"also": [w.strip() for w in also.split(",") if w.strip()], "where": where, "lit": "lit" in words, "colour": colour}
    return {k: v for k, v in said.items() if v}


PAPERS = {"#a00000": "main", "#0000a0": "second", "#e0b090": "skin", "#804020": "hair", "#202020": "dark", "#ffffff": "light"}


def person(path: Path) -> dict:
    """The sheets in the order in which they were drawn; what lies next to each other in one colour is one sheet."""
    from io import StringIO

    text = path.read_text()
    high, colour, also, skin = [f.strip() for f in f"{re.search('<!--(.*?)-->', text).group(1)}|||".split("|")[:4]]
    layers: list[tuple[str, object]] = []
    for shape in SVG.parse(StringIO(text)).elements():
        if not isinstance(shape, Shape) or str(shape.fill) == "None":
            continue
        of = PAPERS[shape.fill.hex.lower()]
        here = Polygon()
        for ring in rings(shape):
            here = here.symmetric_difference(Polygon(ring).buffer(0))
        if layers and layers[-1][0] == of:
            layers[-1] = (of, layers[-1][1].union(here))
        else:
            layers.append((of, here))
    whole = unary_union([area for _, area in layers])
    x0, y0, x1, y1 = whole.bounds
    scale = 1000 / (y1 - y0)
    fit = lambda area: affinity.scale(affinity.translate(area, -(x0 + x1) / 2, -y1), scale, -scale, origin=(0, 0))  # noqa: E731
    back = fit(whole).buffer(15)
    # Through a bow or a rope you see what is behind it; smaller holes are only gaps between arms and coats.
    holes = [Polygon(h) for p in polygons(back) for h in p.interiors]
    back = unary_union([Polygon(p.exterior) for p in polygons(back)]).difference(unary_union([h for h in holes if h.area > 9000]))
    sheets = [{"of": "back", "shapes": written(back)}, *({"of": of, "shapes": written(fit(area))} for of, area in layers)]
    return {"high": float(high), "wide": round((x1 - x0) * scale), **others(also, colour), **({"skin": skin} if skin else {}), "sheets": [s for s in sheets if s["shapes"]]}


def main(icons: Path, out: Path) -> None:
    here = Path(__file__).parent
    books = {k: json.loads((icons / v / "icons.json").read_text()) for k, v in SETS.items()}
    kit, wrong, taken = {}, [], set()
    for row in (here / "popup-kit.txt").read_text().splitlines():
        if not row.strip() or row.startswith("#"):
            continue
        word, drawing, high, also, more = [f.strip() for f in f"{row}||||".split("|")[:5]]
        drawing, *without = drawing.split()
        key, name = drawing.split(":")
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
        parts = sorted(polygons(area_of(svg), 0), key=lambda p: -p.area)
        area = unary_union([p for n, p in enumerate(parts) if f"-{n}" not in without])
        kit[word] = {"high": float(high), **others(also, more), **sheet(area, more.split())}
    if wrong:
        raise SystemExit("No such drawing, or a word that was there already: " + ", ".join(wrong))
    out.write_text(json.dumps(kit, separators=(",", ":"), ensure_ascii=False) + "\n")
    people = {p.stem.replace("-", " "): person(p) for p in sorted((here / "popup-people").glob("*.svg"))}
    out.with_name("people.json").write_text(json.dumps(people, separators=(",", ":"), ensure_ascii=False) + "\n")
    print(len(people), "people,", len(kit), "things,", round(out.stat().st_size / 1024), "KB")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
