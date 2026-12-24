# The drawings of the designs

Every design in `src/styles/looks` but Simple has one long drawing, and each page of the app shows another stretch of it.
These scripts make those drawings and the smaller ones (frames, bars, the pictures on empty pages).

| Folder | Design | Drawing | The rest |
| --- | --- | --- | --- |
| `karoo` | Karoo | `pano.py` | `bar.py` |
| `lamplight` | Lamplight | `pano.py` | `extra.py` |
| `garden` | Garden | `pano.py` | `extras.py`, `lily.py` |
| `paper` | Paper | `pano2.py` | `extras2.py` |
| `study` | Rooftops | `pan.py` | `extra.py` |
| `simple` | Simple | none, on purpose | `card.py` |

Run a script from its own folder, for example `cd garden && python pano.py`. It writes straight into `src/styles/looks`.
Lamplight also needs the Python package `shapely`. The colours by day and by night stand at the top of each set, one figure is one function.
The small pictures in `src/styles/looks/cards` are cut from these drawings by hand; `simple/card.py` draws its own.
