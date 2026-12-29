"""Fetches models, materials and skies from the CC0 mirrors on GitHub, once, into a cache on disk.

    python library.py restore            all models of models.json again, on a new computer: 1.2 GB, a quarter of an hour
    python library.py models             the whole list below, packed as <name>.glb with an index
    python library.py index              what is in the folder of models: names, sizes, makers, licences
    python library.py find WORD          what there is with that word in its name

Poly Haven and ambientCG are both CC0. The mirror (github.com/zuujis-cc0) keeps the catalogue as MANIFEST.tsv files.
A room never needs this by hand: kit.material("medieval_blocks_02") and kit.model("ArmChair_01") call it.
"""

import json
import os
import struct
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

GR = Path(os.environ.get("GR", Path.home() / ".cache" / "shelf-rooms"))  # large, and never in Git
MODELS, TEXTURES, MANIFESTS = GR / "models", GR / "textures", GR / "dl" / "man"
MIRROR = "https://raw.githubusercontent.com/zuujis-cc0/{}/HEAD/{}"

# What the themes ask for. "2" behind a name: the finer pictures, for things that stand close to the eye.
WANTED = """
ArmChair_01/2 GreenChair_01/2 Ottoman_01 Rockingchair_01/2 Sofa_01/2 WoodenChair_01/2 WoodenTable_01/2 WoodenTable_02/2 WoodenTable_03/2
mid_century_lounge_chair/2 modern_arm_chair_01/2 sofa_02/2 sofa_03/2 round_wooden_table_01/2 round_wooden_table_02/2 small_wooden_table_01/2
side_table_01/2 side_table_tall_01 wooden_stool_01/2 wooden_stool_02/2 folding_wooden_stool vintage_cabinet_01/2 vintage_day_bed/2
vintage_wooden_drawer_01/2 GothicCabinet_01/2 GothicCommode_01/2 painted_wooden_chair_01 painted_wooden_chair_02 painted_wooden_bench/2
painted_wooden_stool painted_wooden_table/2 modern_coffee_table_01 gallinera_chair dining_chair_02 metal_office_desk/2 SchoolDesk_01
drawer_cabinet/2 old_bed_frame wooden_table_02/2 gothic_coffee_table/2 ClassicConsole_01/2
Chandelier_01 Chandelier_02 Chandelier_03 Lantern_01/2 brass_candleholders/2 brass_diya_lantern/2 desk_lamp_arm_01/2 industrial_wall_sconce
lantern_chandelier_01/2 lightbulb_01 vintage_oil_lamp/2 wooden_candlestick/2 wooden_lantern_01/2 street_lamp_01
antique_ceramic_vase_01/2 brass_vase_01/2 brass_vase_02 brass_vase_03/2 brass_vase_04 bull_head carved_wooden_elephant ceramic_vase_01 ceramic_vase_02
ceramic_vase_03 ceramic_vase_04 concrete_cat_statue fancy_picture_frame_01/2 fancy_picture_frame_02 gothic_statue hanging_picture_frame_01
hanging_picture_frame_02 hanging_picture_frame_03 horse_statue_01 lambis_shell lion_head/2 marble_bust_01/2 ornate_mirror_01/2 planter_pot_clay/2
standing_picture_frame_01 standing_picture_frame_02 throw_pillows_01/2 wall_clock
Camera_01/2 barrel_stove/2 chemistry_set/2 magnifying_glass_01/2 mantel_clock_01/2 vintage_electric_kettle vintage_grandfather_clock_01/2
vintage_microscope/2 binoculars vintage_binocular/2 television_02 scandinavian_masonry_heater
pocket_watch vintage_pocket_watch/2 seadogs_compass/2 round_spectacles vintage_suitcase/2 fishermans_hat cigarette_case
brass_goblets/2 brass_pan_01 brass_pot_01/2 brass_pot_02/2 ceramic_pot jug_01/2 metal_jug pot_enamel_01/2 tea_set_01/2 wine_bottles_01/2
wooden_bowl_01/2 wooden_bowl_02 wooden_cutting_board wooden_spoon food_apple_01 food_pomegranate_01 lemon carved_wooden_plate croissant yellow_onion
wine_barrel_01/2 wooden_barrels_01 treasure_chest/2 wicker_basket_01/2 wicker_basket_02/2 wooden_bucket_01/2 wooden_bucket_02 wooden_crate_01/2 wooden_crate_02
book_encyclopedia_set_01/2 postcard_set_01 standing_chalkboard_01 stationery_supplies binder_notebook
Ukulele_01 chess_set/2 dartboard rubber_duck_toy/2 football
antique_estoc/2 kite_shield/2 ornate_medieval_dagger/2 ornate_medieval_mace ornate_war_hammer
wooden_ladder wooden_ladder_02 spinning_wheel_01/2 watering_can_metal_01 wooden_axe wooden_broom hatchet
dutch_ship_large_01/2 ship_pinnace lifebuoy
anthurium_botany_01 calathea_orbifolia_01 fern_02 pachira_aquatica_01 potted_plant_01/2 potted_plant_02/2 potted_plant_04/2 moss_01 rock_moss_set_01
dry_branches_medium_01 tree_stump_01 namaqualand_boulder_02 namaqualand_boulder_04 namaqualand_rocks_01 namaqualand_stones_01
large_castle_door/2 stone_fire_pit/2 stone_01 single_root root_cluster_01
""".split()
TOO_BIG = 60e6  # bytes for one model


def fetch(repo: str, path: str, to: Path) -> Path:
    if not to.exists():
        to.parent.mkdir(parents=True, exist_ok=True)
        half = to.with_suffix(to.suffix + ".part")
        subprocess.run(["curl", "-sfL", "--retry", "3", "-o", str(half), MIRROR.format(repo, path)], check=True)
        half.rename(to)
    return to


_rows: dict[str, list] = {}


def manifests() -> None:
    """The lists of what the mirror has, from their addresses in mirrors.txt."""
    for repo in (Path(__file__).parent / "mirrors.txt").read_text().split():
        fetch(repo, "MANIFEST.tsv", MANIFESTS / f"{repo}.tsv")


def rows(kind: str) -> dict[str, list[tuple[str, str, int]]]:
    """asset -> [(repo, path, bytes)] for "models", "textures", "hdris" or "materials" (the last from ambientCG)."""
    if kind not in _rows:
        manifests()
        found = {}
        for sheet in sorted(MANIFESTS.glob(f"*-{kind}*.tsv")):
            for line in sheet.read_text().splitlines()[1:]:
                path, size = line.split("\t")[:2]
                if "/" in path:
                    found.setdefault(path.split("/")[0], []).append((sheet.stem, path, int(size)))
        _rows[kind] = found
    return _rows[kind]


def texture(name: str, fine: bool = True) -> dict[str, Path]:
    """The pictures of a material: colour, normal, rough, high (each may be missing)."""
    wide = "2k" if fine else "1k"
    kind = "textures" if name in rows("textures") else "materials"
    if name not in rows(kind):
        raise KeyError(f"no material {name}: python library.py find WORD")
    found = {}
    for repo, path, _ in rows(kind)[name]:
        low = path.lower()
        if not low.endswith((".jpg", ".png")) or wide not in low:
            continue
        for part, marks in (("colour", ("_diff_", "_diffuse_", "_color", "_col_")), ("normal", ("_nor_gl_", "normalgl")), ("rough", ("_rough_", "_roughness")), ("high", ("_disp_", "_displacement", "_height_")), ("arm", ("_arm_",)), ("metal", ("_metal_", "metalness"))):
            if any(m in low for m in marks):
                found.setdefault(part, (repo, path))
    if "rough" in found:
        found.pop("arm", None)
    return {part: fetch(repo, path, TEXTURES / name / path.split("/")[-1]) for part, (repo, path) in found.items()}


def sky(name: str, wide: str = "1k") -> Path:
    for repo, path, _ in rows("hdris")[name]:
        if path.endswith((".hdr", ".exr")) and wide in path:
            return fetch(repo, path, GR / "skies" / path.split("/")[-1])
    raise KeyError(name)


def pack(gltf: Path, glb: Path) -> None:
    """A .gltf with its loose files as one .glb."""
    doc = json.loads(gltf.read_text())
    blob, views = bytearray(), doc.setdefault("bufferViews", [])
    starts = []
    for buffer in doc["buffers"]:
        blob += b"\0" * (-len(blob) % 4)
        starts.append(len(blob))
        blob += (gltf.parent / buffer["uri"]).read_bytes()
    for view in views:
        view["byteOffset"] = view.get("byteOffset", 0) + starts[view.get("buffer", 0)]
        view["buffer"] = 0
    for image in doc.get("images", []):
        blob += b"\0" * (-len(blob) % 4)
        data = (gltf.parent / image.pop("uri")).read_bytes()
        image["bufferView"] = len(views)
        image["mimeType"] = "image/png" if data[:4] == b"\x89PNG" else "image/jpeg"
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(data)})
        blob += data
    blob += b"\0" * (-len(blob) % 4)
    doc["buffers"] = [{"byteLength": len(blob)}]
    text = json.dumps(doc, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    head = struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(text) + 8 + len(blob))
    glb.write_bytes(head + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(blob), b"BIN\0") + blob)


def poly_model(name: str, fine: bool = False) -> Path:
    glb = MODELS / f"{name}.glb"
    if glb.exists():
        return glb
    wide = "2k" if fine else "1k"
    files = [(repo, path, size) for repo, path, size in rows("models")[name] if f"/{wide}/" in path]
    if sum(size for *_, size in files) > TOO_BIG:
        raise ValueError(f"{name} is {sum(size for *_, size in files) / 1e6:.0f} MB")
    loose = GR / "dl" / "loose" / name
    for repo, path, _ in files:
        fetch(repo, path, loose / path.split(f"/{wide}/")[1])
    pack(next(loose.glob("*.gltf")), glb)
    subprocess.run(["rm", "-rf", str(loose)], check=True)
    repo = files[0][0]
    try:
        fetch(repo, f"previews/{name}.webp", MODELS / "thumbs" / f"{name}.webp")
    except subprocess.CalledProcessError:
        pass
    return glb


# ------------------------------------------------------------------ the index of the models

UGLY = """barrel_stove single_root root_cluster_01 stone_01 moss_01 tree_stump_01 football industrial_wall_sconce pot_enamel_01 wall_clock pachira_aquatica_01
ammonite_old bellows blankets cat_sleeping_2 candle_old crown_2 crystal_ball dog_sleeping dolls_house dolls_house_2 letter_sealed logs_2 metronome mushrooms overcoat
record_player victrola typewriter teddy hammock windmill wing_chair sewing_machine kettle_vintage hatchet drawer_cabinet round_wooden_table_02""".split()
# What a name does not tell. "front": how many degrees to turn it so that its front looks at -y (towards the eye in a room of the kit).
ABOUT = {
    "ammonite": ("a spiny sea shell", 0), "coffee_pot": ("a hammered copper kettle with a tall handle and green patina", 0), "coffee_pot_enamel": ("an Arabian brass coffee pot", 0),
    "candle_holder_old": ("a bronze lantern with six panes", 0), "parrot_crow": ("a crow", 0), "table_lamp_old": ("a green banker's lamp", 0), "bankers_lamp": ("a banker's lamp with a clear glass shade", 0),
    "cat_sleeping": ("a tabby cat asleep on a checked blanket (3D scan)", 0), "candelabra": ("a tall iron candle stand with two rings; real size about 1.6 m, give size=", 0),
    "teddy_sitting": ("an old teddy bear in a small wicker chair", 0), "whisky": ("whisky glasses and a bottle with a label: use only= or skip= for the glasses", 0),
    "quartz": ("a red-brown cluster of quartz", 0), "flamingo": ("a flamingo (for a lamp)", 0), "orrery": ("a table orrery, dark blue and gold", 0), "globe_vintage": ("a small globe of the moon with some leaves round it (skip them)", 0),
}  # fmt: skip


def index() -> None:
    """models/index.json: what every model is, how large, whose, under which licence. Ugly ones are thrown out."""
    import re

    looks = GR / "dl"
    makers = {}
    for repo in {r[0][0] for r in rows("models").values() if r[0][0].startswith("polyhaven")}:
        text = fetch(repo, "README.md", looks / "readme" / f"{repo}.md").read_text()
        makers.update(re.findall(r'href="([\w-]+)"><img.*?<sub>by (.*?) · ', text))
    picked = json.loads((looks / "picked.json").read_text())
    (MODELS / "thumbs").mkdir(exist_ok=True)
    out = []
    for sheet, folder in (("sheet2", MODELS), ("sheet", looks / "obj")):
        sizes = json.loads((looks / sheet / "sizes.json").read_text())
        for name, facts in sizes.items():
            if name in UGLY:
                (MODELS / f"{name}.glb").unlink(missing_ok=True)
                (MODELS / "thumbs" / f"{name}.jpg").unlink(missing_ok=True)
                continue
            if sheet == "sheet" and (folder / f"{name}.glb").exists():
                (folder / f"{name}.glb").rename(MODELS / f"{name}.glb")
            if not (MODELS / f"{name}.glb").exists():
                continue
            (MODELS / "thumbs" / f"{name}.jpg").write_bytes((looks / sheet / f"{name}.jpg").read_bytes())
            own = picked.get(name) if sheet == "sheet" else None
            wide, deep, high = facts["box"]
            out.append({
                "name": name, "what": ABOUT.get(name, (own["title"] if own else name.replace("_", " ").strip(" 0123456789"),))[0],
                "size": {"wide": wide, "deep": deep, "high": high}, "longest": max(facts["box"]), "scale": facts["k"],
                "licence": own["licence"] if own else "CC0", "maker": own["maker"] if own else makers.get(name, "Poly Haven"),
                "address": own["address"] if own else f"https://polyhaven.com/a/{name}", "from": "Objaverse (Sketchfab)" if own else "Poly Haven", "thumb": f"thumbs/{name}.jpg",
            })  # fmt: skip
    out.sort(key=lambda e: e["name"].lower())
    (MODELS / "index.json").write_text(json.dumps(out, indent=1))
    lines = [f"- {e['name']}: {e['what']} | {e['maker']} | {e['licence']} | {e['address']}" for e in out if e["licence"] != "CC0"]
    (MODELS / "CREDITS.md").write_text("# Models that need a credit when a room uses them (CC-BY 4.0)\n\n" + "\n".join(lines) + "\n\nAll others in index.json are CC0 (Poly Haven, museums on Sketchfab).\n")
    print(len(out), "models", sum(f.stat().st_size for f in MODELS.glob("*.glb")) / 1e6, "MB")


OBJAVERSE = "https://huggingface.co/datasets/allenai/objaverse/resolve/main/"


def again(e: dict) -> str:
    """One model of models.json, if it is not there yet. The Objaverse files are what somebody chose by eye; their makers are named there."""
    glb = MODELS / f"{e['name']}.glb"
    if not glb.exists():
        if "file" in e:
            half = glb.with_suffix(".part")
            subprocess.run(["curl", "-sfL", "--retry", "3", "-o", str(half), OBJAVERSE + e["file"]], check=True)
            half.rename(glb)
        else:
            poly_model(e["name"], e["fine"])
    size = glb.stat().st_size
    return f"{size / 1e6:6.1f} MB {e['name']}{'' if size == e['bytes'] else '  (another size than before)'}"


def restore(only: list[str]) -> None:
    """The folder of models as it was, with its index and the lines for the credits."""
    MODELS.mkdir(parents=True, exist_ok=True)
    known = json.loads((Path(__file__).parent / "models.json").read_text())
    rows("models")

    def one(e):
        try:
            return again(e)
        except Exception as problem:  # noqa: BLE001  (one that fails must not stop the others)
            return f"FAILED {e['name']} {problem}"

    with ThreadPoolExecutor(6) as pool:
        for line in pool.map(one, [e for e in known if not only or e["name"] in only]):
            print(line, flush=True)
    (MODELS / "index.json").write_text(json.dumps(known, indent=1))
    lines = [f"- {e['name']}: {e['what']} | {e['maker']} | {e['licence']} | {e['address']}" for e in known if e["licence"] != "CC0"]
    (MODELS / "CREDITS.md").write_text("# Models that need a credit when a room uses them (CC-BY 4.0)\n\n" + "\n".join(lines) + "\n")


def main() -> None:
    if sys.argv[1] == "restore":
        return restore(sys.argv[2:])
    if sys.argv[1] == "index":
        return index()
    if sys.argv[1] == "find":
        for kind in ("models", "textures", "materials", "hdris"):
            hits = [n for n in rows(kind) if sys.argv[2].lower() in n.lower()]
            print(kind, *hits)
        return

    def one(entry):
        name, _, fine = entry.partition("/")
        try:
            return f"{poly_model(name, bool(fine)).stat().st_size / 1e6:6.1f} MB {name}"
        except Exception as problem:  # noqa: BLE001  (one that fails must not stop the others)
            return f"FAILED {name} {problem}"

    with ThreadPoolExecutor(8) as pool:
        for line in pool.map(one, WANTED):
            print(line, flush=True)


if __name__ == "__main__":
    main()
