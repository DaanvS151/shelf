# Roadmap

Where things stand on 22 December 2026: the app works, from the first photo to the rooms in 3D. It
waits for better photos, for its server at home, and for the two people who will use it.

## Done

**Scanning.** Photos are checked, placed, read and turned into books. A second scan is compared with
the first and says what changed. Every scan can be undone. Doubts become questions, and a hint sends
the checker back to work.

**The library.** Search as you type, the place of every book in words and on a photo, taking out,
lending, moving and putting back, series with their gaps, wishes, what each person has read. It
works without a connection.

**In a shop.** The lens, for covers, shelves and barcodes.

**Talking.** With a librarian of your choice, or with the book club, by voice or in writing. They
know the whole catalogue. MCP for other programs.

**The rooms.** Both rooms in 3D with the real spines and ornaments you can tap, by day and in the
evening, and a simple room for every other bookcase.

**Around it.** Signing in with a link, two people, nightly look-ups for details and new volumes,
backups, a preview without a server, and tests of all of it.

## Waiting for better photos

The ten photos the library was made from are small (3.7 megapixels), and most shelves were only seen
from the other side of the room.

- [ ] Photograph the 40 shelves where 634 books have no name yet. [The capture
  guide](CAPTURE_GUIDE.md) has the order.
- [ ] Answer the 15 open questions. That needs no new photos.
- [ ] Measure the width of both bookcases ([why and how](CALIBRATION.md)).
- [ ] Add the bookcases in the other rooms.
- [ ] Try the camera in the app on both phones. If it falls short, there is a way out (D1 in
  [DECISIONS](DECISIONS.md)).
- [ ] Check the answer key of the sample photos, `datasets/samples/labels.yaml`, with the books in
  hand. It is a draft, and comparing models is only as good as that key.

Synopses, covers and series follow by themselves, and so do the spines in the 3D rooms.

## Waiting for the server

- [ ] Install it ([SERVER](SERVER.md)), and sign in both phones.
- [ ] Try the local model. Nothing was read with it yet: does it read spines well enough, does it
  use the tools, and how long does it take? `shelf bakeoff` compares it with the cloud model on the
  sample photos. Then set its `paces`, so that a spoken question gets a quick answer.
- [ ] Put the backups on another drive, and try once to put one back.

## Could come next

Small, and useful soon:

- **Keep photos that couldn't be sent.** They are only in memory now, so closing the app loses them.
- **Let photos wait for the model.** After three quick tries a photo is given up. With only the
  local model, it should wait until that is awake again.
- **The 3D rooms without a connection.** The app keeps everything else it needs, but not the rooms.
- **A new wide photo for a bookcase.** After filling it differently, the old one is a poor map.
- **Bring over what was changed in the preview.** Every decision made there is written down in a
  list that the server can't read yet.
- **The voice server.** The server can pass on speech, but the app never asks for it. It would give
  the same voice on every phone, and nothing said would leave the house.

Larger:

- **Point the camera at a bookcase and see where the book is.** The app can already place a photo on
  the bookcase; it would have to do so while the camera is moving.
- **A quicker second scan.** Every photo is read from beginning to end, also when nothing changed on
  that shelf. Comparing it with the previous photo first would leave only what is new to be read.
- **What is inside a box.** A box set counts as one book. The tables have room for more.
- **Books behind the books.** A second row isn't seen, and there is no way yet to say it is there.
- **Better rooms.** With sharp photos of every shelf the spines can be shown much larger, and the
  things between the books can be modelled too.
- **E-books and audiobooks** next to the ones on paper: read or listen from the page of a book.
- **The app in another language.** The librarian understands and speaks Afrikaans, but the screens
  are in English only.
