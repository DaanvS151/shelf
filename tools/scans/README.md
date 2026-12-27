# From photos of the bookcases to the live app

These scripts made the library of 27 December 2026: 857 books, 848 spines cut from the photos of that
evening, a front cover for 658 of them, and every book in its place on the 3D shelves. They are the
way that the preview on claude.ai is filled.

**The data isn't here.** This repository is public. The photos of the rooms, the list of books, the
spines and the covers of publishers stay out of it. They are in a private repository,
`shelf-library`. Clone it beside this one, and every script finds it there. Is it somewhere else? Then name
its folder in `SHELF_WORK`.

| In that folder | What |
|---|---|
| `photos/<batch>/*.jpg` | The photos, one shelf or a part of one on each |
| `outlines/*.txt` | The four corners of every spine on its photo, per shelf, from the left. What a word behind the corners means is in the first line of the files and in `run` in `build3d.py` |
| `readings/*.py` | What was read on each shelf: title, writer, photo |
| `base/data/` | The library with the names in it, before the spines were cut again |
| `before/` | The library and the packs of pictures of the version before |
| `state/` | `good.pkl`, `r2.pkl`, `man.pkl`: how each photo lies on the front of its bookcase. The scripts write their results here too |
| `covers/` | `need.json`: the copies without a cover. `eds.json`, `goog.json`: the editions that Open Library and Google Books know. `choice.py`, `choice2.py`: the cover that was picked for each. `pictures/`: those covers |
| `ship/data/` | The result, for the live app. Not in Git: `live/data/` is what the live app has now |

## Make the live app again

Python is that of the backend (`cd backend && uv sync`), Node that of the app (`cd app && npm ci`).

```sh
git clone https://github.com/DaanvS151/shelf-library ../shelf-library   # only for who may see it
cd tools/scans
python build3d.py     # cuts the spines out of the photos, and gives each book its size and place
python ship.py        # adds the covers, and packs everything into ship/data
cd ../../app
VITE_ADDRESS=https://claude.ai/artifact/… npx vite build --mode demo   # the app itself, in dist-demo
cd ../tools/scans
python release.py ../../app/dist-demo ../../../shelf-library/ship/data live.json > send.json
```

`live.json` is the list of files that the page has now, each with its `path` and `sha256`, as claude.ai gives it.
`release.py` says which files to send and which to take away, and keeps the page under the 512 files
it may have. Send them as a new version of the same page, so that its address and who may open it stay the same. One go
takes 64 MB: when it is more, send the app first and `data/` after it. What somebody changed
in the app is kept apart from these files, with their account, and is laid over the new library.
Save a copy of it before each new version all the same.

## New photos

1. Put them in `photos/<batch>/`. `match.py`, `chain.py` and `match2.py` find where each lies on its
   bookcase. `hfit.py PHOTO…` does it from the outlines, when they can't.
2. `view.py PHOTO x0 y0 x1 y1` shows a part with a ruler, to write the corners into `outlines/`.
   `out.py SHELF…` draws them on the photo. Each side is pulled onto the nearest edge by itself.
3. `build3d.py`, then `drawn.py state/lib.json NAME SHELF…` draws shelves as the app places them, and
   `spines.py` puts all spines on a few sheets, to compare with the photos.

## Covers

`openlibrary.py` and `google.py` ask which editions there are, `candidates.py` fetches small pictures
of them, with the publisher on the spine first, and `sheets.py` puts them beside that spine. Somebody
looks and writes the pick in `choice.py`: `e` for the same edition or the same art, `o` for another
one. `large.py` fetches those in large, `better.py` looks for a sharper picture of the same cover, and
`pairs.py` shows each beside its spine once more. For bound sets, which have no printed cover of their
own, it is `candidates_bound.py`, `sheets_bound.py` and `choice2.py`. A book without any gets a plain
cover in the colour of its spine: the app sets that by itself.

`walk.cjs` opens the built app without a browser and names a book, to see that it is saved. It
needs `jsdom`, and the app built as a single file.
