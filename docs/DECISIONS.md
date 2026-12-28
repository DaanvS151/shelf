# Decisions

Why Shelf is built the way it is, oldest first. Each one says what was decided, why, and what lost.
D1 to D12 were made before there was any code. Under each of those stands what became of it.

Changed since: [D4](#d4-models-by-role-the-local-one-first),
[D8](#d8-two-scans-are-compared-as-rows-of-books),
[D10](#d10-omnibuses-and-box-sets-have-their-own-place-in-the-data) and
[D11](#d11-made-elsewhere-installed-at-home).

## D1. A web app, installed on the phone

One codebase in TypeScript runs on a phone, a laptop and a television, and can be tried out without
a phone at hand. Lost: an app written for Android. Capacitor, a native shell around the same pages,
is the way out if the browser's camera isn't good enough.

*Still so.* The browser gives the full resolution of the sensor and the torch, so nothing asked for
Capacitor yet. The proof is a scan with the two phones themselves.

## D2. A server in Python

FastAPI, SQLAlchemy and Postgres. Image processing and the agent library both live in Python.

*Still so.*

## D3. Pydantic AI for everything that talks to a model

It has the loop, tools, structured answers that are checked and asked for again, streaming, a chain
of models, and runs that can stop for a person and continue later. Lost: a loop of our own, pi, and
Open WebUI as the engine. Open WebUI can still be a front end, through MCP (D22).

*Still so.* That a run can stop and continue is what makes hints work.

## D4. Models by role, the local one first

Code asks for a role; the configuration says which models play it, in which order. The model at home
comes first and a cloud model takes over when it doesn't answer. Every reading remembers which model
it came from. Lost: naming models in the code, and choosing by price. A better answer goes before a
cheaper one.

*Changed.* There are four roles, but `detector` has nothing to do: the reader finds the spines
itself (D15). New are a tempo for when somebody is waiting, and a list of cloud models that may be
used (D13).

## D5. One checker per doubtful spine

A run that waits for a person shouldn't hold up the rest of the shelf, and a small question suits a
small model. The neighbours on the shelf are given along. Lost: one conversation about a whole
shelf.

*Still so.* Up to twelve run side by side, and only for the spines that need it.

## D6. A position is geometry, a description is worked out

Stored are an outline in millimetres on the front of the bookcase, and the order on the shelf. "Top
shelf, left half" is made from that. Shelves are polygons, so a sloping roof is no special case.
Lost: storing shelf and position as text or numbers, which need updating whenever a neighbour moves.

*Still so.*

## D7. History is only added to

`location_event` is the record, `placement` what follows from it now. That makes undoing a scan
possible, and "where has it been" a question the database can answer.

*Still so.*

## D8. Two scans are compared as rows of books

First every book seen gets matched with a copy, then the order is compared by the longest row that
stayed the same. Taking one book out doesn't make the rest look moved. Lost: comparing position by
position.

*Changed, on three points.* A book within 5 centimetres of its old spot hasn't moved, whatever the
order says. A book whose spot was in no photo isn't judged. And on the first look at a shelf, a book
that is known elsewhere is a second copy.

## D9. A book that no database knows is a real book

Works, editions and authors may come from a spine or from a person, and then belong to this library
only (`owner_library_id`). Local books and old sets need it. Lost: only accepting books with a
number in some database.

*Still so.*

## D10. Omnibuses and box sets have their own place in the data

`edition_content` lists the works in one volume, a set and a volume label describe a publisher's
set, and `copy.container_copy_id` puts books in a box.

*Changed.* The first two are used: an omnibus counts for each volume in it. A box is one book for
now, because a photo of the outside doesn't show what is inside. Nothing fills in
`container_copy_id`.

## D11. Made elsewhere, installed at home

Building and testing doesn't need the server at home; it only runs the result.

*Changed.* There is no runner that installs every version by itself, and no separate repository for
photos: the ten sample photos are in `datasets/samples`, and new ones go straight into the app.
Installing and updating is a command, described in [SERVER](SERVER.md).

## D12. Free licences

No AGPL, so that everything stays possible with this code.

*Still so,* checked on 22 December 2026. Every package in the app is MIT, ISC or (the fonts) OFL. On
the server the Postgres driver, psycopg, is LGPL, and so are the libraries for sound that come with
soundfile (libsndfile, LAME and mpg123); the list of certificates, certifi, is MPL; the rest is as
free as the app. The speech model is CC BY, which asks for a name: [CREDITS](CREDITS.md). The network that sharpens spines, Real-ESRGAN, is BSD. Blender is GPL, but it only makes the rooms; nothing of it is in the
app.

---

The rest came while building.

## D13. A list of cloud models that may be used

A cloud model has to be in `allowed_cloud_models` by its exact name, or the server doesn't start.
Without it, a mistake in a name or a role could send hundreds of photos to an expensive model. Lost:
trusting whoever edits the file, and a limit on the key alone.

## D14. First a wide photo, then shelf by shelf

One photo of the whole bookcase fills all its shelves at once, provisionally, and is the map on
which every later photo finds its place. Photos from close by replace what it says. Lost: only
photos from close by, with an empty library until the last shelf is done.

## D15. The reader finds the spines

The model that reads also says where each spine is, and image processing makes the outline exact.
Lost: a detector trained for this, which would need many hand-drawn examples and one more model in
memory.

## D16. A photo finds its own shelf

It is compared with the wide photo, which also gives every book its place in millimetres. So two
photos may overlap, and nobody has to say where they are standing. Lost: labels or printed codes on
the shelves, and choosing the shelf for every photo. Choosing still works, for when it isn't
recognised.

## D17. A second look at doubtful spines, twelve at a time

Spines that weren't clear are cut out, turned upright, enlarged and shown again on one sheet. It
costs one question per twelve spines, and because the second reading knows nothing of the first, two
that agree mean something. Lost: one question per spine, and sending larger photos.

## D18. A scan is applied at once, and can be undone

Nearly everything in a scan is right, and going through it to say so is work nobody will do. So only
doubts become questions, and one button takes the whole scan back. Lost: a list of changes to
approve first.

## D19. Jobs in Postgres, in the server itself

Reading photos and looking up details are rows in the same database, and the same process works
through them. Nothing is lost in a restart, and a backup of the database has it all. Lost: Redis
with a worker of its own, which means two more things to keep running at home.

## D20. The whole library on the phone

It is one document of a few hundred kilobytes. With that, searching and leafing through is instant,
works without a connection, and there is one simple rule: the server's version is the right one.
Lost: asking the server for every screen, and a database in the browser that has to be kept in step.

It holds as long as the library fits. Ten times as many books would still be a few megabytes.

## D21. Changes are small messages with a number from the phone

"Lend this copy to somebody" is shown at once and sent when possible. Sending it twice does no harm,
because the server remembers the numbers. Lost: only changing things with a connection, and merging
two versions of the whole library.

## D22. One address for everything

The server hands out the app, its data, the pictures and MCP, so there is one address to remember
and one certificate. Lost: a separate web server in front of it.

## D23. Links instead of passwords

A link or QR code that works once signs a phone in for a year. Two people don't need accounts, and a
lost phone can be signed out. Lost: passwords, and letting in everybody on the home network.

## D24. Open sources for book data

Open Library and Wikidata may be asked without a key, and what they say may be kept. Wikidata knows
the order of a series, which is what finding gaps needs. Google Books isn't open data, so it is not a
source for the library as a whole. It is only asked when somebody waits with a barcode or a title,
because it knows many South African books that Open Library doesn't: of 17 numbers that were tried,
Open Library knew about 8 and the two together 15. It goes through a public feed that needs no key,
and that Google may close one day; then everything works as it did without it. Lost: the official
interface, which refuses nearly every question without a key.

## D25. Real sizes from books of a known edition

Books with a published height were used as a ruler, so the bookcases have about the right size
before anybody has measured. A tape measurement replaces it. Lost: waiting for that, and a bank card
in the photo. See [CALIBRATION](CALIBRATION.md).

## D26. The phone's own hearing and voice

It answers at once, costs no memory next to the language model, and is there on every phone. A voice
server is a choice for whoever has a computer that is quick enough, and the phone still takes over
when it is slow or off. Which one that is has changed: see D42. Lost, for now: Whisper at home. In
the preview a page on claude.ai may not open the microphone, so there claude.ai itself speaks and
takes dictation.

The price: Chrome may send what is said to Google to recognise it.

## D27. The librarian knows the catalogue by heart

The whole list of books goes along with every question. That way it misses nothing, can combine
("something short, funny, and not read yet"), and needn't look anything up before it speaks. Lost:
searching first, by words or by meaning, which finds what you ask for but not what you should have
asked. Above 2000 titles it does search.

## D28. Librarians with a character

Somebody with a taste gives better advice than a neutral voice, and is nicer to talk to. All follow
the same rules about what they may claim, and there is a plain one for whoever prefers that. Lost:
one neutral assistant.

Some of them come out of novels that are still in copyright. At home that is fine, but before this
is ever published or sold they have to go: `GUESTS` in `ai/personas.py`, the ones with a `from` in
the app's `lib/persona.ts`, and their portraits in `public/people`.

## D29. The lens reads, the library decides

The model only says which books are in the picture. Whether you have them is looked up. So it can
misread a title, but never invent that you own it. Lost: asking the model "do we have this?".

## D30. Rooms built in Blender, with their light in pictures

A few photos are too little for a scan of a room, and the phones have no LiDAR. A room modelled from
them, with the bookcase exactly as the library knows it, is sharp from every side, and following the
light beforehand gives real shadows that cost the phone nothing. Lost: photogrammetry and point
clouds, and working out the light on the phone. With a film of each room a scan does become possible,
for the room around the bookcase; see the [roadmap](ROADMAP.md#a-the-final-capture-and-much-better-3d).

## D31. three.js without a layer in between

All books of a room are one object with one drawing instruction and a shader of its own. React has
nothing to manage there. Lost: React Three Fiber.

## D32. One sheet of spines per bookcase

The server puts all cut-outs of a bookcase on one large picture. The phone fetches one file and
never has to switch while drawing. Lost: a picture per spine, hundreds of them.

## D33. A preview that brings its own server

The server at home was broken when the app was ready to be looked at. In the preview the same
screens run over a copy of the library, with a small server inside the page. It keeps only what
differs from that copy, with the claude.ai account and on the phone, because somebody who scans half
a bookcase there must not lose it. Lost: a demonstration
server on the internet, with somebody's library on it.

## D34. Answers of models can be recorded

While developing, a question that was asked before gets the same answer again. Runs over real photos
then cost nothing and can be compared. Lost: made-up answers, which never go wrong in the way real
ones do. The tests use a drawn bookcase, so they don't need a recording.

## D35. A backup is one file

`shelf backup` writes all tables and pictures to a zip over the normal database connection, and
`shelf restore` brings an old one up to date. Lost: `pg_dump` with a copy of the folder next to it,
which are two halves to keep together, and which needs a version that fits the database.

## D36. Ornaments are made in code

In a room with its light in pictures nothing can move, and an ornament that does something when it
is tapped has to. So those are drawn by the phone itself, each from a small piece of code that is
only fetched when there is such an ornament. Lost: leaving them in the room as Blender made it, and
ready-made models, which are large and never the ones in this house. As long as nobody has made one,
its own photo stands there on a card.

## D37. The book club is one answer

With several librarians in the room, one model writes what all of them say. So they hear each other,
the second one brings something new, and it takes as long as one answer. Lost: asking the model once
for each of them, which gives six answers that don't know about each other.

## D38. A photo waits for the model at home

The model at home shares a graphics card and is often off. A photo is then not a failure: it waits,
the app says so, and the server looks every 30 seconds. Only an answer that goes wrong counts as a
try. A cloud model without a key is skipped, so forgetting the key can't stop the reading. Lost:
three tries and then failed, which made you photograph a shelf again because a computer was asleep.

## D39. A second pair of eyes, and a line-up

A model that reads forty spines in one look misses the hard ones, and one that is asked to try
harder starts to guess. So the hard ones go to an agent that may look as often as it likes, and
every idea it has must be picked out of a line-up by another run that doesn't know the idea. On
shelves whose books were known, every name that passed the bar was right. Lost: letting several
runs vote, which costs more and repeats the same mistake, and lowering the bar, which gives more
names and makes all of them doubtful.

## D40. No house in the code

Rooms, bookcases, shelves, languages and sizes are data. A bookcase is an outline with openings in
millimetres, whatever its shape; a book is a line with a thickness, at any angle. Code never knows
a label, a room or a position. The two rooms that were modelled are content: a description in `twin/rooms/`,
found by the name that the bookcase carries. A place that nobody modelled gets a room that is drawn
round its own measurements. Lost: tuning things to the photos we happen to have, which looks better
today and works in one house.

## D41. What you tell a librarian is noted at once

A fact you mention in a talk is saved when the answer is complete, and one line under it says so, with
Undo. All librarians share what is known, and nobody else in the house sees it. Lost: asking each time
whether it may be noted, which interrupts a talk, and a summary the model rewrites after every talk,
which changes without anybody seeing it.

## D42. A voice is a clip, and it is made on the processor

This replaces Kokoro of D26, whose fixed voices made fourteen people sound like a few. Pocket TTS
speaks like any clip of ten seconds, so everybody can have a voice of their own, and the owner can
give somebody another one by putting a file in a folder. It is small enough for the processor, so it
doesn't compete with the language model for the graphics card, and nothing heavy has to run all day.

It is part of Shelf: a small server that speaks like OpenAI's, so another one can take its place. We
run the networks ourselves instead of through sherpa-onnx, which has the same model ready to use. It
costs some 200 lines, and it was needed: the published files used one second of the clip, and
sherpa-onnx makes the whole sentence before the first sound and can't stop halfway. The model is
fetched from one address with a fixed checksum while the image is built, and the container has no
way out to the internet.

Lost: Kokoro, which reads well but can't take on a voice; VoiceStudio as the standard, which is good
for making a clip but too heavy to leave on; and Afrikaans, which Pocket TTS doesn't speak either.

## D43. Everything is one tap from Home

The menus had grown by one feature at a time, and half of the app lay behind More, a screen nobody opens
to look for something. Home is now the list of what you can do, then the ways to look around, then your own
lists; the bar at the bottom has the five places people go back to. Settings has only settings. A new
feature gets a tile on Home or a place on the page it belongs to, never a line in a menu behind a menu.
People who had never seen the app were played by a model with a list of everyday tasks, before and after,
and what they stumbled over was the list of changes.

Lost: a short Home. It scrolls now, and the first screen has only the everyday things on it.

## D44. Five genres have a room, drawn once

Whoever picks fantasy sees those books leave their own shelves and fly into the common room of an inn. A room
like that can't be lit well on a phone, so it is drawn beforehand in Blender, as one wide picture seen from one
place, with a coarse map of how far everything is. The app stands the real books in it, at the right depth and
in the right light, and moves only them, the flames and the weather. That looks like a film and costs a phone
hardly anything.

There are five: fantasy, Afrikaans, old classics, thrillers and adventure. The owner found twenty too many, and
five can be made with care. The other genres are a wall of covers, as every genre is when the phone can't draw
in 3D, saves data, or has waited six seconds.

Lost: walking about in these rooms. You look round and come closer, and that is all. The rooms of the house
itself are real 3D and stay so.

## D45. One chat, and one list of all chats

The camera and the room in 3D had a small talk of their own, over the picture. Each kept its own words, and
nobody could find them again: only the last six talks were kept, on a page you saw after starting a new one.
Now everything that is asked goes to the one chat (`/ask`), which takes along what was in front of them: the book
in their hand, the photo, the shelf or the game of chess ([`lib/carried.ts`](../app/src/lib/carried.ts)). A question
about something else begins a new chat. All of them are kept, and stand by day in one list (`/chats`) that can be searched.

Lost: a book the librarian named came off the shelf in 3D by itself while they talked. Its card in the chat leads there.
