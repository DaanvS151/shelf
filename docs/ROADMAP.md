# Roadmap

Where things stand on 22 December 2026: the app works, from the first photo to the rooms in 3D. It
waits for better photos and for its server at home. After those come the larger wishes, in the order
in which they are worth doing.

| | What it gives | What it takes | Waits for |
|---|---|---|---|
| [First](#first-photos-and-the-server) | Every book has a name, on both phones | One evening, and an hour for the server | You, and the server |
| [A](#a-the-final-capture-and-much-better-3d) | Rooms and spines as sharp as the photos | The same evening, then some weeks of work in steps | The photos; for the splats an NVIDIA card |
| [B](#b-listen-and-read) | Listen to a book or read it, from its own page | Three steps, each useful by itself | The server, Audiobookshelf or Calibre |
| [C](#c-open-webui) | Ask about your books in the assistant you use already | A quarter of an hour | The server |
| [D](#d-the-same-voices-at-home) | The voices of the gallery, for everything they say; hearing at home | An evening; the app's part is done | The server |
| [E](#e-markers-on-the-shelves) | A shelf is always recognised, also after a big move | A day, and an hour of sticking | Only if recognising falls short |
| [F](#f-more-places) | The kids' room and every other shelf | Works today; half an hour per bookcase | Nothing |
| [G](#g-other-things-than-books) | The same for records, games, tools | Weeks, in steps | The books being right |

## First: photos and the server

- [ ] Do [the evening with the phone](CAPTURE_GUIDE.md): 552 books on 42 shelves are not recognised yet.
- [ ] Install the server and sign in both phones: [HANDOVER](HANDOVER.md).
- [ ] Answer the 15 open questions, and measure both bookcases ([why](CALIBRATION.md)).
- [ ] Try the local model. Nothing was read with it yet: does it read spines well enough, does it
  use the tools, and how long does it take? `shelf bakeoff` compares it with the cloud model on the
  sample photos. Then set its `paces`, so that a spoken question gets a quick answer.
- [ ] Try the camera and the voices in the app on both phones. If the browser's camera falls short,
  there is a way out (D1 in [DECISIONS](DECISIONS.md)).
- [ ] Check the answer key of the sample photos, `datasets/samples/labels.yaml`, with the books in
  hand. It is a draft, and comparing models is only as good as that key.

Synopses, covers and series follow by themselves, and so do the spines in the 3D rooms.

## A. The final capture, and much better 3D

**What it gives.** Now the wood is sharp and most books are not: their spines were cut from photos
taken from the other side of the room. After this you can walk up to a shelf and read it, and the
room around it is your own room instead of a drawing of it.

**What it needs from you** is in the [capture guide](CAPTURE_GUIDE.md): close-ups of every shelf at
about 4 pixels per millimetre, a slow 4K film of each room, 20 to 30 photos round each ornament, a
white sheet of paper in a photo for the colour, and measured sizes.

**The steps,** the most visible first. Each can be shown before the next one begins.

1. ~~**Sharper spines when you come close.**~~ Done: the books in view get their full picture on a
   second sheet (`twin/close.ts`), and a small model sharpens what was cut out of a photo
   (`imaging/sharpen.py`). With the new photos both have more to work with. Nothing has to change for that.
2. **The right colours.** From the photo with the white sheet follows how yellow and how dark the
   light was. Correct each photo with that before the spines are cut out, once per room and kind of
   light. *Work:* a step in `imaging/`, and a place to say which photo has the sheet. `exposure.ts`
   now evens out the brightness of each shelf by estimate; the sheet replaces guessing.
3. **The room as it really measures,** with larger pictures of the light. The measured sizes go into
   `twin/rooms.py`. The light on the bookcase goes from 2048 to 4096 pixels and that on the spines
   from 512 to 2048, so that shadows between books get an edge. *Work:* numbers in `bake.py` and some
   hours of calculating. *Costs:* a few times as much to fetch, so the small ones stay for a quick start.
4. **Ornaments after their photos.** The ones made in code get their shape and colour checked against
   20 photos instead of one. For those that nobody made, the photos give a real object instead of a
   photo on a card. *Work:* an hour or more for each.
5. **The room itself as Gaussian splats.** A splat is made of millions of soft coloured dots, worked
   out from a film. It looks like the real room from every side the film saw, cushions and curtains
   included. See below.

**How the splats would work**

- *Film to splat, on the server's graphics card.* [nerfstudio](https://github.com/nerfstudio-project/nerfstudio)
  takes a film (`ns-process-data video`, which needs COLMAP and FFmpeg to find out where the camera
  was), learns the room (`ns-train splatfacto`) and writes it out (`ns-export gaussian-splat`). Its
  documentation says about 6 GB of graphics memory, or 12 GB for `splatfacto-big`. Underneath is
  [gsplat](https://github.com/nerfstudio-project/gsplat), which can also be used directly. Both are
  Apache 2.0, and both need CUDA, so an NVIDIA card. The language model has to be off meanwhile.
- *In the app.* [Spark](https://github.com/sparkjsdev/spark) draws splats inside a three.js scene
  together with ordinary objects. It is MIT, asks for three.js 0.180 or newer (this app has 0.188),
  and says that it runs on phones. A room would be a compressed file (`.spz` or `.sog`).
- *What stays as it is.* A splat is one frozen picture in space. You can't take a book out of it,
  sort it, or switch on a lamp. So it becomes the room *around* the bookcase. The bookcase and its
  books stay the objects they are now, and are cut out of the splat. The four corners of the
  bookcase tell how the two fit together.
- *Day and evening* are two films, or one of the two keeps the room from Blender.
- *First try:* one room, one evening. Look at it on the phone. If it runs below 30 pictures per
  second or takes more than about 30 MB, it becomes a choice ("Real room") and not the standard.

**Decide first:** is there an NVIDIA card in the server, and how much memory does it have? Without
one, steps 1 to 4 still give most of the gain.

## B. Listen and read

**What it gives.** Explore the shelf, choose a book, learn about it, ask the librarian about it, and
then listen to the audiobook or read the ebook, without leaving the app. You go on where you were,
whichever app you used last.

**How it works.** Shelf doesn't store audiobooks or ebooks. [Audiobookshelf](https://github.com/advplyr/audiobookshelf)
and [Calibre](https://github.com/kovidgoyal/calibre) do that already. Shelf's server talks to them
and passes sound and text on to the phone. So a phone keeps one address and one way of signing in,
over Tailscale, and no key ever reaches it.

**1. Which of our books is it?** A list of matches, renewed every night and with a button.

- *Audiobookshelf:* `GET /api/libraries`, then `GET /api/libraries/:id/items`. An item carries title,
  author, ISBN and ASIN, how many sound files it has, and what kind of ebook, if any.
- *Calibre:* its content server has a catalogue at `/opds` (OPDS 1 as XML, and OPDS 2 as JSON when
  asked for `application/opds+json`), with covers and downloads. The catalogue leaves out the ISBN;
  `/ajax/book/<id>` has it. A server with passwords asks for digest sign-in unless it was started
  with `--auth-mode=basic`.
- *Matching:* by ISBN first. That will settle few of them, because an audiobook has another number
  than the paperback, and most of our numbers aren't on the spine. So mostly by title and author,
  with the comparing Shelf has (`metadata/matching.py`). In doubt it asks, like everything else does.
- A match belongs to the *work* and not to the copy: every printing on the shelf can be listened to.
- An audiobook of something that isn't on the shelves shows up in search as "only to listen to".

**2. Listen.** A button on the page of the book, and a small player that stays while you walk through
the app.

- `POST /api/items/:id/play` starts a session and says which sound files there are, and where you
  were. They come from `GET /public/session/:id/track/:index`.
- While it plays, `POST /api/session/:id/sync` tells where you are, with how long you listened, and
  `/close` ends it.
- The other direction: `GET /api/me/progress/:id` when a book is opened. Audiobookshelf also calls
  out changes over a socket (`user_item_progress_updated`), for later.
- Each person gets an API key of their own, made in Audiobookshelf for that user, so progress stays
  apart. Finished there means read here. Marking a book as read here doesn't move your place there.
- The phone's lock screen shows the cover and the buttons (Media Session). A screen that is off is
  the hard part of a web app: try that on both phones before building the rest.

**3. Read.** An EPUB reader inside the app.

- [foliate-js](https://github.com/johnfactotum/foliate-js) is small, MIT, opens EPUB, MOBI and AZW3,
  and doesn't need the whole file in memory. Its makers warn that it may change at any time, so it
  comes along as a fixed copy. [epub.js](https://github.com/futurepress/epub.js) is the alternative.
- A book can contain scripts. Both readers show it on our own address, so the server has to send a
  Content Security Policy that lets no script in a book run. That comes before the first book does.
- The place in a book is a CFI, a standard address inside an EPUB. The web reader of Audiobookshelf
  up to version 2 keeps the same in `ebookLocation`, with `ebookProgress` as a share of the whole
  (`PATCH /api/me/progress/:id`). So the two can go on from each other's place. Test it with version
  3 first.
- Calibre's catalogue has no place to store that; for those books Shelf keeps it.
- Kept on the phone: the book you are reading, so it works in a plane.

**4. The librarian can start it.** "Read me something" becomes a tool that opens the player or the
reader. It knows what can be listened to, because that is on the line of the book in its catalogue.

**What it takes.** A table for matches and a table for the keys of each person, an adapter for each of
the two, the player, the reader. Order: matching and Listen first, then Read, then the librarian.
Audiobookshelf is GPL; we only talk to it, so nothing of it ends up in this code.

*Checked on 22 December 2026* against Audiobookshelf 3.0.0 and Calibre's own source. The API pages
Audiobookshelf used to publish say themselves that they are out of date: go by
[`server/routers/ApiRouter.js`](https://github.com/advplyr/audiobookshelf/blob/master/server/routers/ApiRouter.js).

**Decide first:** do you have both, and where do they run? If Audiobookshelf holds the ebooks too,
Calibre isn't needed. Somebody has to make a key for each person there.

## C. Open WebUI

**What it gives.** In a chat with any model you can ask where a book is, what is missing from a
series, and who has what. It can look things up and can't change anything.

**What it takes.** Nothing has to be built: Shelf speaks MCP, and Open WebUI supports that.

1. In Shelf, on the owner's phone: **More**, **Connect another app**. It gives an address and a key.
2. In Open WebUI, as an administrator: Admin Settings, Integrations, Connectors. Add an MCP server
   (Streamable HTTP) with that address and the key as a Bearer token.
3. If Open WebUI runs in Docker on the same computer, use `http://host.docker.internal:8000/mcp/`.
4. Switch the tool on in a chat and ask "Do we have Dune?".

The tools were tried on the server's side, under that address. The screens of Open WebUI were not:
their names are from the notes of version 0.14.3 and may have moved.

*Later:* the characters as well. They are plain texts, so each could be a model in Open WebUI with
Shelf's tools. They would have to be copied by hand, so only do it if somebody uses it.

## D. The same voices at home

**What is there.** The voices of the gallery were recorded with
[Kokoro](https://github.com/hexgrad/kokoro). The app speaks with them for everything they say, as
soon as the voice container is switched on ([SERVER](SERVER.md#their-own-voices)).

**What is left.**

1. Switch it on and measure. On the processor a sentence should be ready in a second or two.
2. The gallery's voices were also made a little lower or higher afterwards. The container can't do
   that, so Granny Weatherwax and Gandalf sound somewhat younger than their recordings.
3. Hearing at home as well, so that nothing you say leaves the house: a server with Whisper, such as
   [Speaches](https://github.com/speaches-ai/speaches), and a switch in the app to prefer it to the
   phone's own recognition. Now it is only used by browsers that have none.

**Decide first:** is there graphics memory left next to the language model? If not, stay with the
processor.

## E. Markers on the shelves

**What it gives.** The app recognises a shelf by what stands on it. That works until somebody
rearranges a whole bookcase; then it asks. A small printed square at each end of a shelf always tells
which shelf it is, also when it is empty, and measures it as well.

**What it takes.** A page of squares to print (OpenCV, which is in the server already, can draw and
read them), two for each shelf, about 2 centimetres wide. A number stored with each shelf, and a
first look for squares in `imaging/align.py` before the comparison that is there now. Somebody has to
stick 90 of them on, straight, and look at them every day.

So only do this if the new photos show that recognising falls short. A gentler way with the same
effect is a new wide photo after a big move. That can't be replaced yet either, and is on the list
below.

## F. More places

**Works today.** Every other bookcase, cabinet or bedside shelf: **Scan**, **Add a bookcase or
another place**. It takes one photo with its four corners, the number of shelves and its width. It
gets a simple room in 3D by itself.

**The kids' room** is worth a little more:

- Picture books are thin, with little on the spine. Two or three photos per shelf, and expect more
  questions than elsewhere.
- Books that stand with the cover to the front are read from their cover, which goes better.
- Crates and piles can't be read. Those books go in by hand, or with the lens and "Add a book".
- *To build:* a mark "for the children" on a place, so that the librarian knows what to suggest at
  bedtime, and Jo March as the one who answers there.

**A room of its own in 3D,** like the two there are, means measuring, modelling in `twin/rooms.py`
and calculating the light: a day for each room. With the splats of A5 a film would do instead.

## G. Other things than books

**What it gives.** The same app for records, games, tools or a store cupboard: photograph a shelf,
know what is there and where, and hear what changed.

**What is general already.** Places and their openings, finding a photo on its bookcase, outlines at
any angle, positions, the comparison of two scans, questions for a person, the history, lending, the
line-up, and an agent per role.

**What is about books.** What a thing is (work, edition, copy), where facts come from (Open Library,
Wikidata, ISBN), what the reader and the detective are told to look for, series, and how a thing is
drawn. Those would become one description per kind of thing: its fields, its sources, its
instructions, its shape in 3D. The copy, which is the thing on the shelf, and everything about its
place stay as they are.

**When.** Not before the books are right. Until then the rule is that nothing new mixes the two:
place and photo code doesn't know what a book is, beyond a thickness and a length.

## Small, and useful soon

- **Keep photos that couldn't be sent.** They are only in memory, so closing the app loses them.
- **Bring over what was changed in the preview.** Every decision made there is written down in a
  list that the server can't read yet.
- **A quicker second scan.** Every photo is read from beginning to end, also when nothing changed.
  Comparing it with the previous photo first would leave only what is new.
- **Say when there is no model.** With a cloud key but no internet a photo is given up after three
  tries; it should wait, as it does without a key.
- **What is inside a box.** A box set counts as one book. The tables have room for more.
- **Books behind the books.** A second row isn't seen, and there is no way yet to say it is there.
- **The app in Afrikaans.** The librarian understands and speaks it, but the screens are in English.

## Done

**Scanning.** Photos are checked, placed, read and turned into books, and wait when the model is
asleep. You see every spine outlined as it was read. A second scan is compared with the first and
says what changed. Every scan can be undone. Doubts become questions, and a hint sends the checker
back to work.

**The library.** Search as you type, the place of every book in words and on a photo, finding it with
the camera, taking out, lending, moving and putting back, series with their gaps, wishes, what each
person has read. It works without a connection.

**In a shop.** The lens, for covers, shelves and barcodes.

**Talking.** With one of fourteen librarians, or with the book club, by voice or in writing. They know
the whole catalogue. MCP for other programs.

**The rooms.** Both rooms in 3D with the real spines and ornaments that do something, by day and in
the evening, and a simple room for every other bookcase.

**Around it.** Signing in with a link, two people, nightly look-ups for details and new volumes,
backups, a preview that keeps what you change, and tests of all of it.
