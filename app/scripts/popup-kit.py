"""Turns our drawings into paper for the pop-ups.

    python scripts/popup-kit.py src/popup/kit.json [word,word]

Needs `shapely` and `svgelements`. `scripts/popup-kit.txt` lists the words, `scripts/popup-things/*.svg` are the
drawings: flat colours, painted from the back to the front. Every colour becomes a sheet of paper, on the lowest level
where it lies on all that was painted before it. Coordinates are whole numbers, 1000 for the height, and after the
first corner of an outline each says how far it is from the one before.

People are not drawings: the app builds them itself (`src/popup/figure/`).
"""

from __future__ import annotations

import json
import sys
from io import StringIO
from itertools import pairwise
from pathlib import Path

from shapely import affinity, set_precision
from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union
from svgelements import SVG, Close, Line, Move, Shape

FINE = 1 / 260  # of the height: what is smaller than this nobody sees


def rings(shape, least: int = 3) -> list[list[tuple[float, float]]]:
    out, ring = [], []
    for part in shape.segments():
        if isinstance(part, Move):
            if len(ring) >= least:
                out.append(ring)
            ring = [(part.end.x, part.end.y)] if part.end else []
        elif isinstance(part, Line | Close):
            if part.end:
                ring.append((part.end.x, part.end.y))
        else:
            ring += [(p.x, p.y) for p in (part.point(n / 10) for n in range(1, 11))]
    return [*out, ring] if len(ring) >= least else out


def polygons(area, least: float = 60) -> list[Polygon]:
    parts = area.geoms if hasattr(area, "geoms") else [area]
    return [p for p in parts if isinstance(p, Polygon) and p.area > least]


def flat(ring) -> list[int]:
    points = [(round(x), round(y)) for x, y in list(ring.coords)[:-1]]
    return [*points[0], *(v for (a, b), (x, y) in pairwise(points) for v in (x - a, y - b))]


def written(area, fine: float = 0.8) -> list[list[list[int]]]:
    """`fine`: how far a line may stray, by FINE. A small round hole strays less, or it would become a square."""

    def less(ring) -> list[int]:
        most = min(1000 * FINE * fine, 2 + 0.02 * Polygon(ring).area ** 0.5)
        return flat(Polygon(ring).simplify(most).exterior)

    return [[less(p.exterior), *(less(h) for h in p.interiors if Polygon(h).area > 200)] for p in polygons(area, 200)]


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


def apart(one: tuple, other: tuple) -> float:
    return sum((m - n) ** 2 for m, n in zip(one, other, strict=True))


def painted(svg: str) -> list[tuple[str, object]]:
    """Every coloured piece, from the back to the front. A line becomes a strip of paper."""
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
            lines = [LineString(r).buffer(wide) for r in rings(shape, 2)]
            if lines:
                out.append((shape.stroke.hex[:7], unary_union(lines)))
    return out


def rgb_of(colour: str) -> tuple[int, int, int]:
    return tuple(int(colour[k : k + 2], 16) for k in (1, 3, 5))


def quiet(colour: str) -> str:
    """The same colour as it looks on dyed paper: never as loud as on a screen."""
    x, a, b = lab(rgb_of(colour))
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


MOST = 16  # sheets of paper for one thing


def art(pieces: list[tuple[str, object]], dye: str | None = None) -> dict:
    """The coloured sheets, each on the first level where it lies on everything that was painted before it."""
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
        here = lab(rgb_of(colour))
        same = next((q for q in papers if apart(here, lab(rgb_of(q))) < 0.0007), None)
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
    # What covers most is the colour that another one takes the place of, unless the list says which one it is.
    much: dict[str, float] = {}
    for n, (colour, area) in enumerate(levels):
        much[colour] = much.get(colour, 0) + area.difference(unary_union([b for _, b in levels[n + 1 :]])).area
    main = lab(rgb_of(dye or max(much, key=much.get)))
    out = []
    for colour, area in levels:
        here = lab(rgb_of(colour))
        kin = (here[1] - main[1]) ** 2 + (here[2] - main[2]) ** 2 < 0.004
        for fine in (0.5, 0.9, 1.4, 2):
            shapes = written(area, fine)
            if len(json.dumps(shapes, separators=(",", ":"))) < 900:
                break
        if shapes:
            out.append([("*" if kin else "") + quiet(colour), shapes])
    return {"wide": round((x1 - x0) * scale), **({"main": quiet(dye)} if dye else {}), "art": out}


def main(out: Path, only: set[str]) -> None:
    here = Path(__file__).parent
    kit: dict[str, dict] = {}
    twice, taken = [], set()
    for row in (here / "popup-kit.txt").read_text().splitlines():
        if not row.strip() or row.startswith("#"):
            continue
        word, high, also, more = [f.strip() for f in f"{row}|||".split("|")[:4]]
        if only and word not in only:
            continue
        others = [w.strip() for w in also.split(",") if w.strip()]
        twice += sorted({word, *others} & taken)
        taken |= {word, *others}
        where = next((w for w in more.split() if w in ("air", "water", "far")), None)
        dye = next((w for w in more.split() if w.startswith("#")), None)
        said = {"also": others, "where": where, "lit": "lit" in more.split(), "close": "close" in more.split()}
        real = more.split()[more.split().index("real") + 1] if "real" in more.split() else None
        glow = next((w[5:] for w in more.split() if w.startswith("glow=")), None)
        drawing = here / "popup-things" / f"{word.replace(' ', '-').replace(chr(39), '')}.svg"
        kit[word] = {"high": float(high), **({"real": float(real)} if real else {}), **({"glow": glow} if glow else {}), **{k: v for k, v in said.items() if v}, **art(painted(drawing.read_text()), dye)}
    if twice:
        raise SystemExit("Words that were there already: " + ", ".join(twice))
    out.write_text(json.dumps(kit, separators=(",", ":"), ensure_ascii=False) + "\n")
    print(len(kit), "things,", round(out.stat().st_size / 1024), "KB")


if __name__ == "__main__":
    main(Path(sys.argv[1]), set(sys.argv[2].split(",")) if len(sys.argv) > 2 else set())
