"""Make index.html, the checklist for on the phone.

The drawing comes from the layout of the bookcases in datasets/house/house.json, the numbers
from unread.json, and everything else from template.html. The result is one file that needs
nothing else, so it can be sent to a phone.
"""

import json
from pathlib import Path

HERE = Path(__file__).parent
HOUSE = HERE.parent.parent / "datasets" / "house" / "house.json"
SIDES = {2: ("left", "right"), 3: ("left", "middle", "right")}
ORDINALS = ("top", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth")


def shelf_names(labels: list[str]) -> dict[str, str]:
    """Names as in the app: A-1-3b is "left section, third shelf from the top, right half"."""
    sections: dict[str, list[str]] = {}  # each section with its rows, from the top down
    for label in labels:
        _, section, row = label.split("-")
        rows = sections.setdefault(section, [])
        if row.rstrip("ab") not in rows:
            rows.append(row.rstrip("ab"))
    side = dict(zip(sections, SIDES[len(sections)], strict=True))
    names = {}
    for label in labels:
        _, section, row = label.split("-")
        n = sections[section].index(row.rstrip("ab"))
        if n == 0:
            shelf = "top shelf"
        elif n == len(sections[section]) - 1:
            shelf = "bottom shelf"
        else:
            shelf = f"{ORDINALS[n]} shelf from the top"
        half = {"a": ", left half", "b": ", right half"}.get(row[-1], "")
        names[label] = f"{side[section]} section, {shelf}{half}"
    return names


def main() -> None:
    house = json.loads(HOUSE.read_text())
    count = json.loads((HERE / "unread.json").read_text())
    rooms = {room["key"]: room["name"] for room in house["rooms"]}
    cases = []
    for unit in house["units"]:
        names = shelf_names([shelf["label"] for shelf in unit["compartments"]])
        size = unit["calibration"]
        cases.append(
            {
                "id": unit["label"],
                "name": unit["name"],
                "room": rooms[unit["room"]],
                "size": [unit["width_mm"], unit["height_mm"]],
                "outline": unit["outline"],
                "sizes": [
                    {
                        "expected": round(unit[side] * size["scale"] / 10),
                        "margin": round(unit[side] * size["uncertainty"] / 10),
                    }
                    for side in ("width_mm", "height_mm")
                ],
                "shelves": [
                    {
                        "id": shelf["label"],
                        "name": names[shelf["label"]],
                        "polygon": shelf["polygon"],
                        "books": count["unread"][shelf["label"]],
                    }
                    for shelf in unit["compartments"]
                ],
            }
        )
    data = json.dumps({"counted": count["counted"], "cases": cases}, separators=(",", ":"))
    page = (HERE / "template.html").read_text().replace("__DATA__", data)
    (HERE / "index.html").write_text(page)
    shelves = [shelf for case in cases for shelf in case["shelves"] if shelf["books"]]
    print(f"{sum(shelf['books'] for shelf in shelves)} books on {len(shelves)} shelves")


if __name__ == "__main__":
    main()
