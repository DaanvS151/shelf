# The library itself

What the app is filled with: the books of one house, photographed on 27 December 2026.

- `photos/`, `outlines/`, `readings/`, `base/`, `before/`, `state/`, `covers/`: what the scripts in [tools/scans](../tools/scans/README.md) work with.
- `live/data/`: the library, the pop-ups and the packs of pictures, exactly as they are in the live app.
- `live/originals/`: the photos and the few spines that the page only has smaller or sharpened. The server wants them; `shelf fill` takes in all of `live`.
- `covers-and-photos-to-retake.md`: per book which cover it has, and the spines that need a new photo.

What somebody rates, reads or lends is not in here. That stays with their account in the app. The cover art belongs to its publishers.
