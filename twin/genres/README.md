# The five rooms of the genres

Whoever picks a genre sees those books fly out of the bookcase into a room of its own (D44 in [DECISIONS](../../docs/DECISIONS.md)). This folder makes
those rooms, with Blender as a Python module. They are finished: `app/public/genres/*.bin`. You only need this to change one or make another.

## On a new computer

```sh
python -m venv ~/rooms && . ~/rooms/bin/activate
pip install bpy==5.3.1 numpy scipy shapely opencv-python-headless pillow pyoidn     # Python 3.13
export GR=~/.cache/shelf-rooms        # models, raw light and tries; 3 GB, never in Git
python library.py restore             # the 252 models again, 1.2 GB; `restore NAME…` for only a few
python make.py fantasy --look         # half a minute to two minutes
```

`models.json` says what each model is, whose, under which licence and where it comes from. Materials and skies are fetched when a room asks for them.
The raw light of the five rooms was not kept (1.6 GB): `--again` only works after a `--fine` of your own, about 20 minutes a room.

    python make.py classic --look --wide 480 --samples 24     a look, into $GR/shots
    python make.py classic --look --filled                    the same with made-up books on boards and stands
    python make.py classic --look 40,-5,50                    look elsewhere: lon, lat, degrees wide (--tall for a phone's shape)
    python make.py classic --quick                            everything, small: 3 minutes
    python make.py classic --fine                             for good, in strips
    python make.py classic --again exposure=0.2               develop and pack again, nothing is rendered

Only one renders at a time; make.py sees to that itself. `fantasy.py` is the example to read first.

## What the owner wants

Big, warm, cosy and natural: the feeling of a wizard school's common room or a hobbit inn, without crests, names, characters or sets of any film or book.
Five rooms and no more; all other genres stay a wall of covers. Models from outside only CC0 or CC-BY.

Why it was claustrophobic: the eye stood 2.5 m from a bare stone wall, so a phone saw 1.7 m of it; no ceiling, no floor to speak of, no far end, everything brown and dark, nowhere to
sit. Cosy = a BIG warm space seen from a safe, soft corner of it, with somewhere to sit, light in many places, and a cold night outside a window.
Every room from now on:
- **The eye** stands or sits at one end of the room, 4.5 to 6 m from the far wall. The room is at least 5 m wide, 6.5 m deep, with its ceiling (beams, vault, canvas, dome) in the first
  picture, and the floor with a rug. Ceiling 3.2 m or higher unless the theme is a cabin or a compartment; there the depth and the windows do it.
- **Three depths** in the first view: something soft and near at the lower edge (arm of a chair, corner of a table with a mug and two or three books with their covers to you),
  the middle of the room (seats, rug, fire), and something beyond (a big window with a far view, a stair, a gallery, an arch into a next lit room).
- **Seats somebody wants**: at least two deep, worn, soft ones, with cushions or a blanket. Textiles on the walls or windows. More wood, plaster, cloth and rugs than stone.
- **Light**: 8 or more warm lights at different depths, so that no more than a tenth of the first view is nearly black, and faces of boards can be read. A cool contrast through the window. Bright
  enough to be happy to walk in on a phone in daylight: mean brightness of room.webp (sRGB) 95 to 130 of 255. Colours beside brown: deep red, bottle green, gold, blue.
- **Span** of the picture: lon -62..62, lat -42..40, at least 22 px a degree (about 2730 x 1804). A pack may be 1000 kB. Depth grid 125 x 83. `span` in room.json says it, and the app reads it from there.
- **First view** on a phone: 50 to 54 degrees wide and 74 to 80 high. The app starts wide, and glides closer (to about 30 degrees wide) when somebody taps a shelf or pinches; so textures and boards must hold when
  they are seen twice as large.
- **Boards**: 9 to 14 m in all. Tall open bookcases that belong to the room: on both sides of the fire or window at the far end (3.5 to 5 m away), AND along at least one side wall coming towards you, whose near end is
  1.8 to 2.5 m away, so that some spines are large enough to read. Books must be seen in the first view, in the middle of the picture.
- **Stands** (covers to you): 8 to 12, and at least four of them within 2 m of the eye: on the near table, the arm of the chair, a stool, a lectern. They are what people read first and tap.



## The order that works

1. **The shell** (15 minutes). Copy fantasy.py, keep `on`, `drawn` and `Stuffs`, empty the rest. Blender's axes: x right, y away from you, z up, metres; the eye is at (0, 0, 1.5). Floor, walls, ceiling, window, the boards, one lamp. Look.
2. **The big things**: seats, rug, table. Look. If the composition is not good now, no detail will save it.
3. **The light** (below). Look until it is a place where you would sit down.
4. **Things and wear**, near the eye first.
5. **Look round**: at least `--look 41,-4,52` and `--look -40,-4,50`. People drag.
6. `--quick`, then the real flight in the app (below), then `--fine`.

A room file needs one function:

    from house import *
    from kit import *

    def build(r):
        r.look, r.air = (-3, -1), "dust"      # where the first view points; what floats: embers, dust, rain...
        ...
        r.how.update(exposure=2.6, white=(0.74, 1.0, 1.6), weights={...})

## What there is

- **build.py**, shapes: `wall(line, high, material, photo, relief, holes)`, `Hole("box"|"arch"|"round"|"gothic", s, z, wide, high)`, `reveal`, `surround`, `sheet`, `timber(a, b, wide, thick, mat)`, `block`, `lathe(profile, mat, at)`, `tube`, `rope`, `ring`, `moulding`, `card`.
- **stuff.py**, materials: `oak`, `oak_old`, `floorboards`, `plaster_clay`, `stone`, `brick` and more by name; `material("any Poly Haven or ambientCG name", size, tint, value, colourful)`; `plain(name, colour, rough)`; `metal("brass"|"iron"|...)`, `glass`, `rainy_glass`, `velvet`, `wax`, `painted_wood`, `picture_stuff`; `stained(m, rings)` for a table that has been used. Colours are linear: (0.08, 0.004, 0.006) is a deep red.
- **kit.py**: `lamp`, `warm(kelvin)`, `candle`, `flame`, `fire`, `lantern`, `model`, `drape` (cloth that really falls), `curtain`, `rug`, `herbs`, `paper`, `view_behind`, `outside`, `unlit`; `r.stand`, `r.flame`, `r.pane`.
- **house.py**: `bookcase`, `ladder`, `beams`, `planks`, `tall_window`, `hearth`, `night_view`, `railing`, `winding_stair`, `round_door`, `wheel_light`, `hanging`, `cushion`, `book_rest`, `tomes`, `odds`, `tome`, `stoneware`, `mug`, `steam`, `jar_candle`, `open_book`, `snow_on`.
- **papers.py**: carpets, maps, letters, charts, hangings, patchwork. **outside.py**: views for a window; `veld-sunset` and `sea-gold` are written but were never looked at, so begin with them.
- **models**: 252 in `$GR/models/`, with sizes in `index.json` and a picture of each in `thumbs/`. `model("chesterfield_sofa", (x, y, 0), turn, size=1.9, cover=(r, g, b))` dyes the cloth and keeps its folds. At turn 0 its front looks at you.

Write every CC-BY model you use in `docs/CREDITS.md` and `app/public/licences/rooms.txt` (the lines are ready in `$GR/models/CREDITS.md`).

## Boards and stands

- **Metres of board for the owner's books: about 1.5 times what they need.** (This replaces the 9 to 14 m of the contract.) Fantasy, 110 books: 5.2 m. Classic, 208: 6.5 to 9 m. Adventure, 134: 6 m. Thriller, 40: 2 m. Afrikaans, 89: 4 m. make.py prints how many you have.
- **Every other board is baked full**, or the room looks bare. `tomes(a, b, deep, high, salt)` crams a board (its front edge from a to b) with old books without a title, darker and quieter than the owner's; `dark=0.7` makes them quieter still. Break the rows here and there with `odds(...)`.
- The owner's boards must be **in the first view**, at eye height: between -30 and 25 degrees. I had the longest one just outside it.
- `bookcase(..., ranks=[None, 3, 1, 2, None])`: 1 is filled first, `None` is not for the owner's books. `part=(0.3, 1)` gives only that part of each board to them; fill the rest.
- **The four near stands: within 20 degrees of the middle of the first view**, or a phone held upright cuts the outer ones off. Mine are at -5, 1, 9 and 16 degrees, looking at -3. Use `book_rest(...)`: covers lean at about 42 degrees and turn a little towards the eye.
- A stand on a sill or a mantel must be clear of what stands before it, seen from the eye. make.py prints the direction of each.

## Light

Every lamp belongs to a group (fire, candle, window, lamp, fill). The groups are rendered apart, so their strength and colour can be changed afterwards without a new render: `python make.py classic --again exposure=2.3 white=0.74,1,1.6 candle=0.6,0.7,1.2`. Try three mixes side by side before you touch a lamp. When one is right, write it in `r.how`.

- **Everything orange** is the first mistake with flames. Real candle colour, then take it back with `white=(0.74, 1.0, 1.6)` and a bluer weight for candles and lamps. Plaster turns cream, green turns green, and the window stays blue. This one step did more for my room than any model.
- **Flat light** is the second. One strong lamp that lights all of it makes a showroom. Let light pool: at the fire, at each lamp, under the gallery. Up in the beams it may be deep, never black.
- **Fire**: AgX turns a saturated orange-red to salmon pink. The flames in `kit.fire` are therefore more yellow than you would think. Leave them.
- **A lamp close to a thing bleaches it.** `unlit(lamp(...), [things])` keeps it off them. Logs and the chandelier needed that.
- One cool light through the window that falls on floor and furniture is worth ten more candles.
- `judge` prints the mean (95 to 130) and what is nearly black (at most 10 %) with every look.

## Mistakes I made

- The first room was a stone alcove. The owner found it claustrophobic. Big room, high ceiling, wood, cloth and plaster.
- **Things that touch a wall**: plaster has 2 cm of relief and comes through. Keep hangings 3.5 cm and backs of cases 6 cm away from the line of the wall.
- **Light leaks**: let walls run 20 cm past the ceiling and past each other at the corners.
- Coloured panes in a night window are only dark spots.
- Wood with a red photograph turns pink in warm light. Look at it in the room, not by itself.
- A block squeezed into a round shape bends its grain: give `block(..., shape=..., whole=True)`.
- An upright `timber` cannot know which side is its depth: give `facing=(x, y, 0)`. My cases beside the fire stood edgeways for hours, and the wall showed through them.
- Scans of animals, and models of plants with flat leaves, look cheap. Leave them out. I left out the cat.
- Things too tidy. A quilt over an arm, boots by the fire, a book left open on its face, rings on the table.
- Near things need real size: check them with `--look lon,lat,20 --tall`. The app comes that close.

## See it in the app

    bash ../../tools/app/build.sh
    cd ../../tools/app && node film.mjs classic /tmp/x.jpg 0,1,2,3,4,6 && node live.mjs classic /tmp/frames && node room.mjs classic /tmp/r rest,drag,pick

Books must be as bright as the room, stand on the boards and not float. A pack in `app/public/genres` is a room in the app at once.
Then `python doors.py adventure afrikaans classic fantasy thriller` makes the pictures of the doors, the credits get their lines, and it can go out.

## The files, in case you change the kit

`room.webp` is the finished picture. `glow.webp` is what is added when the flames flare: linear light as shown on the screen, divided by `glowMax`, gamma 2.2. `light.webp` is how light a white book is there: it is already corrected for the film (`lightMax`), so a cover times this looks right beside the picture. `depth.bin` is 125 x 83 distances in mm. The window's four corners cannot follow a pointed arch: `tall_window` keeps them inside it, so the very top gets no falling snow.

## A room is a picture taken from one spot, with data
Rendered with Blender Cycles (path traced), so it is photoreal and costs a phone nothing. The books are the only real 3D in it.

Folder while making: `$GR/rooms/<key>/`. In the app: one file `app/public/genres/<key>.bin` (a pack: the files under it, one after the other;
4 bytes little-endian length of a JSON index `{name:[offset,length]}` with offsets from the end of the index, then the index, then the data).
Keep a pack under 1000 kB.

- `room.webp`   the room without books, from the eye, equirectangular part: longitude -50..+50 degrees, latitude -34..+30, about 2600 x 1664 px
                (26 px a degree), tone mapped as it should look (sRGB). Quality about 80.
- `glow.webp`   half size or less, same projection: only the light that flickers (fire, candles), linear light divided by a `glowMax` and gamma 2.2 coded.
                The app shows room + (flicker - 1) * glow, so `room.webp` has the glow at its mean in it already.
- `light.webp`  quarter size, same projection: how light a white matt book is there (boards filled with white blocks, the front of the
                blocks where the spines will be), linear / `lightMax`, gamma 2.2. The app multiplies the spine pictures by it. It must
                also be right for the face-out books and roughly right for the air in the room (outside the boards: a plausible blur).
- `depth.bin`   uint16, a grid of 101 x 65 distances from the eye in mm (row by row from the top left; 65535 = far away), for a small parallax and so
                that a book behind a chair is hidden.
- `room.json`   {
    "key": "fantasy", "eye": [x,y,z] metres, "span": {"lon": [-50,50], "lat": [-34,30]}, "look": [lon, lat] where to look first,
    "glowMax": n, "lightMax": n, "colour": "#..." (the mean colour of the light in this room, for the way in), 
    "boards": [ { "at": [x,y,z] left front corner of the wood (top side of the board), "to": [x,y,z] right front corner, "high": free height,
                  "deep": depth, "rank": 1.. (1 is filled first) } ],
    "stands": [ { "at": [x,y,z] middle of the foot of the book, "turn": degrees round y, "lean": degrees back, "high": how tall a book of 1.0 may be (m) } ]
                 for books with their cover to you: 6 to 10 of them; on boards, a table, an armchair, a mantelpiece, a sill,
    "flames": [ [lon, lat, size in degrees] ], "air": "dust|embers|fireflies|none",
    "window": { "quad": [[lon,lat] x4 from top left clockwise], "weather": "rain|snow|stars|none" } or absent
  }
Axes: metres, x to the right, y up, z towards you. lon 0 looks to -z, positive to the right; lat positive up. The eye is a person of about 1.5 m,
standing or in a chair, about 2.2 to 2.8 m from the main boards.

Portrait first: a phone sees about 38 degrees wide and 60 degrees high at `look`. That first view must be a whole and beautiful picture by itself:
boards with room for books in the middle, a source of warm light, and something that says at once which genre this is. The buttons lie over the lowest
12% and the title over the top 10%. What stands left and right is the reward for looking round.
Room for books: 6 to 9 m of board in all inside lon -45..45, boards 0.24-0.30 m free height, 0.2-0.25 m deep. Spines are 10-60 mm wide, 180-250 mm high.
Nothing stands before the boards. No books of our own in the picture except where the stand-ins are truly part of the scene (old tomes in a corner) and
they can't be mistaken for the genre's own.

Where this part and the part about the first picture differ, the latter holds: it came after the owner had seen one.

## What each room is

fantasy: the common room of an old inn or tower for wizards and travellers, late on a winter evening. A large, slightly round room with a high ceiling of crooked dark beams and warm cream plaster between them. At the far end a wide low-arched fireplace with a good fire and a copper kettle; on both sides of it tall crooked oak bookcases up to the beams. Beside it a very tall leaded window with pointed arches: deep blue night, falling snow, moonlit mountains, a lake and a far castle with lit windows. Two or three deep, worn armchairs and a sofa in red velvet and brown leather with patchwork cushions, round a thick red and gold rug. A short winding wooden stair goes up to a small gallery with a railing and more books, and a round green door stands half open on a warm passage. A cartwheel chandelier full of candles hangs from a beam, more candles in jars at all heights, lanterns. Long woven wall hangings with OUR OWN motifs (moon and stars, a stag, a tree, a dragon). Near you a heavy round table: a steaming mug, a chess-like game with odd pieces, a crystal ball on a brass foot, a quill, an open star chart, books with their covers up. A brass astrolabe, herbs from the beams, a broom in a corner, a pointed hat on a peg, a sleeping cat only if it can be made beautiful. Embers in the air. It must feel large, golden and safe.

thriller: the saloon car of a grand night train, long and with depth: arched ceiling, walnut and brass inlay, deep armchairs, small lamps with red shades, a row of big windows with rain and the lights of a far town going by, luggage racks with a briefcase, a folded map with one place circled, a door at the end with a frosted pane and a shadow behind it. Exciting, and a place where you'd love to sit. Rain.

classic: a grand but lived-in library: dark panelling, rolling ladder, leather chesterfield, globe, marble mantel with fire, brass picture lights.

afrikaans: a Karoo farm-house front room at sunset: thick lime-washed walls, yellowwood ceiling and boards, riempie bench, stable door open on the stoep with veld, koppies, a windpomp and aloes in low sun, enamel coffee pot on a coal stove, a paraffin lamp, proteas in a jug, Nguni hide on a slate or misvloer. The owner is South African: every detail right, nothing Western or Mexican. Dust.

adventure: the captain's cabin of a sailing ship: curved stern windows on a sea at golden hour, swinging lantern, chest, sextant, charts, rope, a parrot perch only if beautiful, boards with a rail so that nothing falls.

What was made may differ in details: the files say.
