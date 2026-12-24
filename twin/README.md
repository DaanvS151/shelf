# The rooms

A room is a description: `rooms/<room>.json`. Blender makes an empty shell of it and follows the light through that;
everything loose is a small file of its own, and the app puts it where the description says.

| I want to | Do | Light |
|---|---|---|
| move books, take them away, bring in new ones | nothing here: that is the library | follows by itself |
| move, turn, take away or add a table, a chair, a rug, a lamp | change its line under `things` in the room | follows by itself; a lamp is estimated until somebody bakes it |
| another bulb: stronger, weaker, another colour | `light` of that lamp in the room | follows by itself, exactly |
| a darker or lighter evening | `dark` in the room (how light, how much light that takes, how deep the shadows stay), or `eye` in the app's `hours.json` for every room | nothing |
| use another table or lamp | another `kind`: a line in `things.json` (shape, material, size), or a new `@shape` in `things.py` | follows by itself |
| paint a wall, take another wood | a name in the room, a line in `materials.json` | bake |
| move a window, make a wall longer, hang a beam | `openings`, `box`, `beams` in the room | bake |
| change the bookcase | measure it again in the library | drawn from its measurements until somebody bakes |
| make a room for another bookcase | copy a room and change its numbers; `unit` is the label of the bookcase | bake |
| stand somewhere else when coming in | `views.first` in the room | nothing |

Metres and degrees; x to the right, y up, z towards you, from the front left foot of the bookcase.
`room.schema.json` says what a description may hold, and is checked before anything is made.

```sh
python rooms.py LIBRARY.json textures WORK things blue-room   # seconds: the description and the loose things
python rooms.py LIBRARY.json textures WORK bake blue-room     # a quick look; with --fine for good. Only what is out of date
python publish.py WORK textures ../app/public/rooms
python rooms.py LIBRARY.json textures WORK still blue-room first 24 60   # a path-traced picture, each source of light apart
python still.py WORK blue-room first OUT evening              # which is developed for an hour in seconds
```

`textures/` holds the pictures of the materials: measured from photos of the house, with relief from CC0 scans.
`outside.py` and `print.py` make what the windows show and the print in the loft, from CC0 panoramas (Poly Haven).
`buddha.py` belongs to an ornament of the app.

What to look at first when it looks wrong: the scale of a relief (`slope`), a wall that runs through an opening
(`openings` cut it by themselves), or a thing that is shaded by its own `blocks`.
