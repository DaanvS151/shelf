# How Shelf works

What is there, and how the parts work together. Why it was built this way, and what was not chosen,
is in [DECISIONS](DECISIONS.md).

- [The parts](#the-parts)
- [What is stored](#what-is-stored)
- [From a photo to books on a shelf](#from-a-photo-to-books-on-a-shelf)
- [What was read, shown on the photo](#what-was-read-shown-on-the-photo)
- [The second scan of a shelf](#the-second-scan-of-a-shelf)
- [How doubts reach a person](#how-doubts-reach-a-person)
- [On the phone: fast, and without a connection](#on-the-phone-fast-and-without-a-connection)
- [The librarian](#the-librarian)
- [The lens](#the-lens)
- [The rooms in 3D](#the-rooms-in-3d)
- [How a book gets into the 3D room](#how-a-book-gets-into-the-3d-room)
- [Ornaments](#ornaments)
- [Models, and how to swap them](#models-and-how-to-swap-them)
- [What is known about a book](#what-is-known-about-a-book)
- [Work in the background](#work-in-the-background)
- [The log of problems](#the-log-of-problems)
- [Who gets in](#who-gets-in)
- [The preview without a server](#the-preview-without-a-server)
- [Limits to know about](#limits-to-know-about)

## The parts

```mermaid
flowchart LR
  subgraph phone["Phone"]
    app["App<br/>React, three.js"]
    kept[("Library and<br/>unsent changes")]
    app --- kept
  end
  subgraph home["Computer at home"]
    server["Server<br/>FastAPI and the job queue"]
    db[("Postgres")]
    pictures[("Pictures<br/>on disk")]
    local["Local model"]
    server --- db
    server --- pictures
    server -->|first| local
  end
  app -->|"https, over Tailscale"| server
  server -->|"when that fails, and<br/>there is a key"| cloud["Cloud model<br/>through OpenRouter"]
  server --> sources["Open Library, Wikidata<br/>Google Books"]
  other["Another program"] -->|MCP| server
```

One process does everything on the server: it answers the app, works through the jobs, serves the
files of the app itself and speaks MCP. Postgres holds all data, the job queue included. Pictures
are ordinary files, named after their content, so a picture never changes under its name and a phone
may keep it for ever.

The app is a website that installs itself on the phone (a PWA). It doesn't depend on Android.

## What is stored

| Tables | |
|---|---|
| `work`, `edition`, `author` | What was written, in which printing, and by whom. A work also has its kinds, its length and what librarians say of it for [What next?](#the-librarian), and the scenes of its pop-up book |
| `copy` | One book in this house. Two copies of the same edition are two rows |
| `series`, `series_entry` | All volumes of a series, also those nobody here has |
| `room`, `unit`, `compartment` | A room, a bookcase or other place, and a shelf or part of one |
| `placement` | What stands where now: outline, order on the shelf, and the photo it was seen in. A book moved by hand has no outline until the next photo, but keeps its thickness and height |
| `location_event` | Everything that ever happened to a copy. Only added to, never changed |
| `scan_session`, `capture`, `detection` | A scan, its photos, and each thing seen in them, with every reading |
| `review_item` | A question for a person, with the conversation of the checker that asked it |
| `loan`, `user_book_state`, `wishlist_item` | Who has it, how far each person is, and wishes |
| `memory` | What the librarians know about one person: single facts, noted in a talk or written down. Nobody else gets to see them |
| `look` | What one person looked up with the lens: the books that were read, the photo or barcode, and when. Whether we have them is worked out again when it is shown |
| `slip` | A piece of paper in a copy: a line from a librarian, or what was said about the book in a talk |
| `phone_log` | What went wrong on each phone, for sixty days: words of the app itself and numbers |
| `client_op` | Changes that were applied already, by the number the phone gave them |
| `metadata_cache` | Answers of Open Library and Wikidata |

Everything belongs to a `library`, and people are members of it.

**A position is geometry.** Each outline is stored in millimetres on the front of the bookcase,
measured from its top left corner. "Third shelf from the top, right section, seventh from the left"
is worked out from that when it is needed
([`domain/shelf_names.py`](../backend/src/shelf/domain/shelf_names.py)), so it can't get out of
step. Only a short code such as `A-2-3` is stored with a shelf. How the millimetres were found is in
[CALIBRATION](CALIBRATION.md).

## From a photo to books on a shelf

```mermaid
flowchart TD
  photo["Photo from the phone"] --> check["Store it, and judge<br/>sharpness, light and tilt"]
  check --> find["Find it in the wide photo<br/>of the bookcase"]
  find --> read["The reader lists everything<br/>it sees, with a box around it"]
  read --> cut["Each spine: exact outline,<br/>straight cut-out, colour"]
  cut --> sure{"Title read<br/>with confidence?"}
  sure -->|no| look["Second look: enlarged,<br/>twelve spines to a sheet"]
  sure -->|yes| who
  look --> who{"Which book is it?"}
  who -->|"not clear"| checker["The checker looks it up<br/>and weighs it"]
  who -->|"ours already, or<br/>in Open Library"| settle
  who -->|"hardly readable"| settle
  checker --> settle["Settle: compare all photos<br/>with the library, in one go"]
  settle --> book["A book in its place"]
  settle --> person["A question for a person,<br/>if the checker wasn't sure"]
  settle --> closer["A spine without a name"]
  closer --> detective["The detective goes along the shelf,<br/>a line-up tests its ideas"]
  detective -->|"likely"| book
  detective -->|"only an idea"| better["A guess, until there is<br/>a better photo"]
```

The steps up to the last one are done for each photo on its own, several at a time, while the person
takes the next one ([`services/scans.py`](../backend/src/shelf/services/scans.py)).

**It comes in.** The app sends the photo as the camera made it. The server keeps it at no more than
4096 pixels, without the place and time that phones write into photos. Only a photo of a whole
bookcase may be larger, up to 12,000: there a spine is 20 pixels wide otherwise. A photo that is too dark,
blurred, crooked or full of glare is read all the same, but the app says what is wrong and suggests
another try.

**Is there a model?** If the model at home doesn't answer and there is no key for a cloud model, the
photo waits. The server looks again every 30 seconds, for as long as it takes, and the app says
"Waiting for the model at home to wake up" ([`jobs.py`](../backend/src/shelf/jobs.py)). So you can
photograph with the model switched off. A photo is only given up when a model did answer and it went
wrong three times. Then the app offers "Try again".

**Stopping halfway.** "Stop this scan" asks one question: keep what was read, or throw the scan away.
Kept, the scan is settled with the photos that were read; the others stay with it and can be read
later. From that moment no photo of it is read any more, and an answer that was still on its way is
thrown away.

**Which shelf is it?** The photo is compared with the wide photo of each bookcase: points that look
the same in both (SIFT), and at least twelve of them that agree on one perspective
([`imaging/align.py`](../backend/src/shelf/imaging/align.py)). From then on every pixel has a place
in millimetres on the bookcase. If nothing fits, the shelf the person chose is used, and the photo
is taken to show that shelf from end to end. Without that, the app asks which shelf it was.

**Read it.** The reader gets the photo at up to 2048 pixels and lists everything it sees, books and
other things, with a box, title, author, language and how sure it is. The boxes are rough, so the
server finds the real outline of every spine itself and cuts it out straight
([`pipeline/vision.py`](../backend/src/shelf/pipeline/vision.py)). A book may stand at any angle. The
box around a slanting one says little: near 45 degrees a thick short book fills it just like a thin
long one. So the server tries every slant that fits the box and keeps the one whose two long sides
lie on edges in the photo ([`imaging/spines.py`](../backend/src/shelf/imaging/spines.py)). Slant,
thickness and length are stored, and the shelf view, the photo and the 3D room draw it like that.

**A second look.** Spines without a title, or read with less than 0.7 confidence, are cut from the
full photo, turned upright, enlarged and shown again, twelve to a sheet. When both looks agree the
confidence goes up; when they contradict each other it stays at 0.6 at most.

**Which book is it?** Cheap steps first
([`pipeline/identify.py`](../backend/src/shelf/pipeline/identify.py)):

1. The library itself. The same title and author, a little easier when the book stood in this place
   before. A worn spine nobody can read is recognised by its place, size and colour. In a series
   that looks all the same only one spine can be that book: one whose title was read, or else the
   nearest.
2. An ISBN on the spine, or a title in Open Library that fits, together with its author. A title
   alone is enough only if no other well-known book has it.
3. The checker, a small agent. It gets the spine itself to look at, not only what the reader made of
   it, and hears what the book was taken for in an earlier, wider photo. It searches book data and
   the library, looks at the neighbours on the shelf, and decides. It may save an answer by itself
   from a confidence of 0.85.
4. A person.

What was read with less than 0.45 confidence, and wasn't recognised in the first step, goes no
further. It stays on the shelf as a spine without a name until there is a better photo. A clearly
readable book that no database knows is kept, after a check, with the title on its spine.

**Wide photos** go the same way, shelf by shelf: every shelf is cut out of the photo and
straightened, and eight are read at once. What comes out is provisional. It fills the shelves, but
raises no questions, and a photo from close by always replaces it.

### The detective

After every scan somebody goes along the shelves again, for the spines that still have no name
([`services/detective.py`](../backend/src/shelf/services/detective.py),
[`ai/detective.py`](../backend/src/shelf/ai/detective.py)). The reader sees each photo once; the
detective gets one shelf and may look as often as it likes. It sees the whole shelf with a number on
every spine and a ruler along the edge, points anywhere, at any slant, and gets that strip straight
and large. It searches book data, asks what else an author wrote, and lets the books explain each
other: one readable volume gives away the set. It also reports books the reader passed over, and
outlines that lie wrong; the server then puts those on the nearest edges.

What it comes up with is an idea. **The line-up** tests it: another run sees the same spine with five
titles in random order, the idea among look-alikes such as other books by that author, and "none of
these". It isn't told which one is the idea. Not being picked out costs an idea most of its weight;
being picked out adds a little, because it is still the same photo.

| Confidence after that | From a wide photo | From close by |
|---|---|---|
| 0.85 and more | A book, "probably" | A book |
| 0.5 to 0.85 | A guess on the spine | A question for a person |
| 0.4 to 0.5 | A guess on the spine | A guess on the spine |

The bar comes from four shelves whose books were known from close by. From the wide photos alone 23
spines there got a name. All 21 at 0.85 or more were right, and one of the two below it.

It never touches what a person said, or a book that was named from close by. It looks at a spine once
for each photo of it. Without a model for the role `detective` this step is left out. By hand:
`shelf look-again B-2-5`.

### A better photo later

Photos get better, so nothing that came from one is final, except what a person said. For every book
the server knows how sharply it was seen, in pixels per millimetre (`detail`).

- A photo **from close by** replaces everything a wide one said about that spot. What the book was
  taken for goes along to the checker as an idea to test.
- **A new wide photo** of a bookcase we have (`POST /api/units/{id}/photo`) finds its own place by
  comparing it with the one before, or else asks for the four corners. From then on it is the map
  for photos from close by. Where it is at least a quarter sharper, it corrects names that came from
  the old one; where it can't read a title either, the earlier idea stays.
- It takes **nothing away from books that were seen from close by**. If it overlooks one, that one
  is not missing.
- Everything that is still unnamed is new to the detective again, with the better photo.

## What was read, shown on the photo

Everything the reader saw keeps its place in the photo, with four corners, so that a leaning book
gets a leaning outline. The server sends those along with the photo, as parts of its width and
height, and with what became of each: named, to ask you about, unreadable, or not a book
(`_outline` in [`api/scans.py`](../backend/src/shelf/api/scans.py)).

After **Done** the photos come by one after the other. A light passes over a photo while it is being
read. Then the outlines appear in reading order, with the titles below. In the report the same
photos stand under "The photos": tap one, and then a spine, to see how it was read
([`components/ReadPhoto.tsx`](../app/src/components/ReadPhoto.tsx)).

## The second scan of a shelf

There is no difference between a first scan and a later one, except for what the library knows
already. When all photos of a scan have been read, everything is compared in one go
([`domain/diff.py`](../backend/src/shelf/domain/diff.py),
[`pipeline/compartment.py`](../backend/src/shelf/pipeline/compartment.py)):

1. **Overlapping photos.** The same book in two photos becomes one, nearest pairs first and never
   further than 60 mm apart. A whole spine wins from one that was cut off by the edge of the photo.
   Two copies side by side stay two.
2. **What was in the picture?** Shelves where something was seen, that the person chose, or of which
   one photo shows at least 60%. A book whose spot was in no photo is never reported as gone.
3. **Who is who?** Every book seen is matched with a copy, cheapest pairs first: the same edition in
   the same place costs nothing, another shelf costs more. On the first look at a shelf, a book that
   is also known elsewhere counts as a second copy, unless this scan looked there too and didn't
   find it. In all other cases it has moved.
4. **Read differently?** A book that is gone, with a new one in exactly its spot, is often one book
   that was read in another way. If the titles are nearly the same, or fairly alike and it looks the
   same, it is that book. If only one of those holds, the app asks.
5. **Did it move?** The order on the shelf is compared with the longest row of books that kept their
   order. A few centimetres of shifting is not moving.

| The report says | when |
|---|---|
| New | it wasn't in the library |
| Came from another shelf, moved on this shelf | it was, somewhere else |
| Found again | it was missing, or had no place yet |
| Not seen | it should have been in the photo. It is marked missing, not removed |
| Corrected | it had only been read from the wide photo, and wrongly |
| A question, or needs a photo | nobody knows yet what it is |

A lent book that stands on its shelf again is back: the loan is closed by itself.

The result is applied at once, in one transaction. "Undo this scan" puts everything back as it was,
unless a newer scan covers the same shelves; then that one has to go first. A book that somebody
lent, moved or took along since then stays as they said. A book that the scan added goes, unless a
later scan saw it too. A scan nobody finishes
is finished by itself, about half an hour after its last photo.

## How doubts reach a person

```mermaid
sequenceDiagram
  participant C as Checker
  participant S as Server
  participant P as Person
  C->>S: Save "Works", 0.6 sure
  S->>S: Below 0.85: stop, keep the conversation
  S->>P: Question, with the spine and what the checker saw
  alt Yes, or another book
    P->>S: That's it
    S->>S: The spine becomes a book in the library
  else A hint
    P->>S: "It's the one with Billy Budd"
    S->>C: Goes on where it stopped, with the hint
    C->>S: Saves it, or asks again
  end
```

A question is a detection with a proposal, a few alternatives and a reason
([`services/reviews.py`](../backend/src/shelf/services/reviews.py)). In the app they come one after
the other under Scan, each with the spine large on the screen. "Not a book" turns it into an
ornament, "I don't know either" takes it off the list.

The checker isn't started again for a hint. Its conversation is stored in the database with the
question, and continues with "the person says this is wrong" and the hint.

A spine that can't be read is not a question, because a person can't answer it from the same photo.
Those are counted on the drawing of the bookcase under Scan: the number on a shelf is what is still
to be read there. Whoever knows the book can still name it: tap the spine, "I know this book".

All of them are together on one page, from Home ("Name books yourself"). It goes along the bookcases
shelf by shelf ([`UnnamedScreen.tsx`](../app/src/screens/UnnamedScreen.tsx)): on each shelf the books
without a name are the bright ones, with a number, and below it stand the same spines large enough to
read. Each is named there, confirmed, or said not to be a book, and the shelf can be photographed again.

From there, or from a shelf, there is also a round, one at a time: the same screen
as the questions, with a field for the title under each spine
([`lib/round.ts`](../app/src/lib/round.ts) has the order). Whatever is put off with "Later" comes last,
also the next time. "Part of a set" names several spines at once: one title, and numbers in the order
in which they stand. The spine is shown as it is in the photo, because sharpening guesses at letters.
A suggestion nobody could judge ("I don't know either") is not made again: that spine comes back last,
with an empty title.

`shelf ask-names` gives this round suggestions
([`services/likely.py`](../backend/src/shelf/services/likely.py)). It reads what the detective already
wrote down about spines seen from a distance, and asks about a title that a catalogue knows by the
writer who was read as well. Nothing gets a name by it. The app doesn't bring these questions up by
itself: from the same photo most people know no more.

## On the phone: fast, and without a connection

```mermaid
sequenceDiagram
  participant A as Screen
  participant K as Kept on the phone
  participant S as Server
  A->>K: Open the app
  K-->>A: Library as it was, shown at once
  A->>S: Anything newer than this?
  S-->>A: No, or the whole library again
  Note over A,S: Somebody lends a book
  A->>A: Shown as lent immediately
  A->>K: Change, with its own number
  A->>S: Change, as soon as there is a connection
  S-->>A: Done, or why not
```

**The whole library is on the phone.** It is one JSON document: 948 KB for these 827 books, 251 KB
as it is sent. The server keeps it ready for each person and gives it a revision number, so asking
for news costs next to nothing when there is none
([`services/snapshot.py`](../backend/src/shelf/services/snapshot.py),
[`app/src/data`](../app/src/data)). Everything on the screen is worked out from it on the phone,
search included. That is why the app reacts at once, and why it doesn't care about the connection.

**Search takes steps**, and only goes on when a step finds nothing (`find` in
[`data/library.ts`](../app/src/data/library.ts)): the words as they were typed, the words that were
meant (letters swapped, or a name that sounds the same), words that come close, and last what the
books are about. The last two stand under "Perhaps one of these". For the last one most of the words
have to be in one book, and too rare to be there by chance: "frodo" finds the book he is in, but
"war and peace" finds nothing rather than every book with a war in it.

**Changes are shown first and sent later.** Taking out, lending, moving, notes and the rest get a
number on the phone, go into a list, and are sent in order. If the answer got lost they are sent
again, and the server, which remembers the numbers, does nothing the second time. When the server
refuses something, the app says why and lets that change go.

**When you read a book** is a day, a month, a year or "long ago" ([`lib/reading.ts`](../app/src/lib/reading.ts)).
The app fills in today only for what happens today: starting on a book, and finishing one you were
reading. What was marked as read in any other way, also before there were dates, has none until you
give one. Putting a book back that you are reading asks once whether you have finished it.

**A removed book** stays in the snapshot under `removed`, and *Lent out and away* lists it with a button
to put it back. Not what a closer photo showed to be misread, nor a book that was bought again.

**Pictures** are fetched in the size the screen needs and kept, up to 6000 of them. The app itself
is kept as well. A new version is fetched in the background, after which the app reloads itself
once.

**The 3D rooms** are kept from the first time they are opened, spines included, and so are the
portraits of the librarians.

Not everything can work like that. Reading photos, the lens, the librarian, and looking up a book
that isn't here need the server. Photos of a scan that couldn't be sent yet wait for it as long as
the app stays open, also when somebody leaves the camera
([`lib/sending.ts`](../app/src/lib/sending.ts)).

## The librarian

The model gets the whole catalogue with every question, shelf by shelf: a line per title with its
author, year, series, length, spot and colour, and whether you have read it. That is possible up to 2000
titles, roughly 80,000 tokens. So it needn't search, and it can answer "something short and funny
that I haven't read". A larger library is searched with a tool instead
([`ai/librarian.py`](../backend/src/shelf/ai/librarian.py)).

What the catalogue has on just this question is easily overlooked in so long a text, so it stands beside
the question as well (`pointers`): an unconfirmed spine with that title, a title that is on the wish list
already, and the book that "the one with the dog and the mute boy" may be. That last one is looked for by
the rarest words of the question in the descriptions, which don't stand in the catalogue. Preview and
server are tested with the same `backend/tests/ai/pointers.json`.

For more it has tools: the details of a book, the state of a series, and the web for a book, a writer or a
fact it doesn't know. So a book needs no description here to be talked about. The model decides whether to
look, and an answer that needs nothing takes no longer. It may look three times and read two pages; when
somebody listens, or the book club waits, twice and no pages. What comes back is short, and marked as
information from strangers. Only a page that a search found, or whose link the person gave, is read. If it
still doesn't know the book it says so. In the book club only the one who answers first can look. Without a
[search service](#models-and-how-to-swap-them) it has Open Library instead.

**Books in the answer.** After a title the model writes its number, as in `[b12]`. The server takes
those out while the answer streams by, and tells the app which book was just named. The app shows
its cover, or, in the 3D room, takes it off the shelf. A book they took in hand
themselves stays there: their next question may well be about "it".
An ornament has a number too, as in `[o5]`, and so has a spine nobody has confirmed, `[s31]`: that
one gets a card to the place where it stands. Now and then the number is wrong. When the words right
before it are the whole title of another book in the house, the app takes that book. When an answer
has no number at all, it looks for whole titles of two words or more
([`lib/marked.ts`](../app/src/lib/marked.ts)).

**The wish list** changes by such marks only. `[+Title | Author]` after a book that isn't here gives
a button (a volume that is missing from a series has that mark in the catalogue, to be copied),
`[!Title | Author]` puts it on the list and `[-Title | Author]` takes it off. The app
never makes that up from the words of an answer; without a mark there is a button at most.

**Loans.** When you tell that you lent a book, the model writes `[b12 lent to Maria]`, and
`[b12 back]` when it has come back. The app shows a button for it, "Lend to Maria" or "It's back".
The tap on that is what notes it, in the same way as on the page of the book
([`lib/loans.ts`](../app/src/lib/loans.ts)). With two copies of a book it is the one in your hand
in the 3D room; anywhere else both are offered. Say something newer about that book, and the older
button goes. The server and the preview each read the marks, and
both are tested with `backend/tests/ai/loan_marks.json`.

**What they know about you.** Each question carries a short section with what you told the librarians
about yourself, numbered `m1`, `m2` and so on, and the books you loved, want to read or didn't like.
All of them share it, the book club too. The model adds to it with marks at the end of an answer:
`[remember Likes dystopian science fiction]` and `[forget m3]`, and `[b12 loved]` (or `read`,
`reading`, `want`, `gave up`, `not for me`) for what you say you did with a book of the house. These
are saved without a tap, but only once the answer is complete, and one line under it says so, with
Undo ([`lib/noting.ts`](../app/src/lib/noting.ts)). The line stays with that answer, and shows how it
is now: "Noted" or "Forgotten". What you take back, the model is told not to note again in that talk.
In the book club only the one who answers first writes such marks. Everything can be seen, changed and
removed under Settings, "What your librarians know", which is also the way to the round below. The marks are tested on both sides with
`backend/tests/ai/memory_marks.json`, the section with `about_them.json` beside it.

**Tempo.** A spoken question gets the model with as little thinking as it can do, a typed one a bit
more; `paces` in the model configuration says how that is done for each model. If an answer fails
before a word was said, it is tried once more.

**Characters** are texts in [`ai/personas.py`](../backend/src/shelf/ai/personas.py): people with a
taste and a way of speaking. There are fourteen: three made for this app, ten out of a novel or a
series, and one without any character. All follow the same manners, such as answering first and not
making anything up about a book. Their names, faces and voices for the phone are in
[`lib/persona.ts`](../app/src/lib/persona.ts), under the same keys. A new librarian needs both, a
portrait in two sizes and a recording in `app/public/people`.

**Notes about their own book.** Whoever comes out of a novel has a list of notes about it (`own`),
for when that book comes up. The model gets three of them with a question and others with the next,
because otherwise it would tell the same thing every time. A note about what was asked goes first. In
the app a small drawing passes by when somebody asks about that book ([`eggs/`](../app/src/eggs)), once in a conversation.

**The book club** is up to six of them in one room, and nobody arranges who says what. Everybody is
asked by themselves, with only what they would know: a model that plays five people in one answer
lets them speak in turn, each with a verdict of their own. The app only gives the word
([`lib/club.ts`](../app/src/lib/club.ts)):

1. The first time a book comes up, each of them makes up their mind about it, alone. That is kept
   with the book.
2. One answers the question, as a librarian on their own would: whoever is spoken to, whoever comes from
   that book, whoever has lived what "who of you has ever..." asks about, or else whoever cares about it
   most and has had the word least. Whoever is told to be quiet leaves this question to the others.
3. The others hear that. Each says what they would say to it and how much they want to, from 0 to 5.
   Whoever wants to most gets the word, and the rest hear that in turn, until nobody wants to or five
   have spoken. A line that repeats what was said already is dropped.
4. After a talk one more question: will two of them still remember something of this next month? Mostly
   not. What there is ("Granny gave in about the worms") is kept on the phone
   ([`lib/bonds.ts`](../app/src/lib/bonds.ts)) and told to those two the next time.

What stands in [`ai/regards.py`](../backend/src/shelf/ai/regards.py) is only how it began between
them. The questions are in [`ai/club.py`](../backend/src/shelf/ai/club.py), and `POST /api/club`
answers one of them at a time. That is up to fifteen small calls for one question, of about four
thousand tokens, so it wants a small, quick model. When one of them fails, that one says nothing.
For a vote everybody is asked at once, without the others' votes. On the screen it is one talk
([`lib/turns.ts`](../app/src/lib/turns.ts)): "Granny to Vimes: No." is an answer to Vimes, and hangs
on his.

**A tour of the shelves** ([`lib/tour.ts`](../app/src/lib/tour.ts)) is given by two of them, in the
3D room. One question, to somebody who knows both, finds six books on those shelves that these two
would like to show, and what each makes of them (`PLAN`): some they are both fond of, one that only
one of them has read, and at most two they really differ over, or it gets old. At each of them one tells why they stopped there (`STOP`) and
the other answers as in the club (`REPLY` with `ROUND`), each asked by themselves. The next book is
made ready while you are at this one. The tour is kept, so it can be left and gone on with, and the
books of the last tours aren't visited again soon. What each of them made of a book counts in the
book club afterwards.

**A conversation** is remembered for three hours, so "and who wrote it?" makes sense. The phone
keeps what was said and shows it again when you come back. What the model has to remember is only in
the memory of the server. When that is gone the phone sends the last eight questions along with their
answers. So any older chat can go on as well: all of them are kept, without a time limit
([`lib/talks.ts`](../app/src/lib/talks.ts)), and stand by day in one list, `/chats`. The camera and the
room in 3D have no chat of their own: they open this one, and send along what was in front of you
([`lib/carried.ts`](../app/src/lib/carried.ts)). An answer that was stopped halfway counts as far as it came. A photo
can go along with a question.

**What you like** you can tell in one round, `/taste`: first the kinds of books that stand here
([`lib/kinds.ts`](../app/src/lib/kinds.ts) says which kinds there are and how to see that a book is
one), then your own books one by one, with a tap for each. Every tap is a mark on that book, the
kinds become at most two memories, and your own words a third. The order
([`lib/taste.ts`](../app/src/lib/taste.ts)) begins with what most people know, each time another
writer and another kind, so that twenty taps already tell a lot; a series of three or more is one
card. At the end one librarian gets everything you ever marked, says in a few lines what it shows,
and proposes things to remember. Only what you keep is remembered. That is one question to the
model, `POST /api/taste` ([`ai/taste.py`](../backend/src/shelf/ai/taste.py)); without an answer the
round ends just as well.

**What next?** holds out three of your own books, each by another of the librarians you chose. It stands
on Home only while you aren't reading anything. It begins with what you marked "Want to read" and adds
others from the shelves; the row "Next to read" is there when this isn't. The phone chooses them
([`lib/whatnext.ts`](../app/src/lib/whatnext.ts)), without a model and without a connection. They stay
until you tap *Another*, choose a kind, or do something with one of the books, and what was passed over
comes again only after 250 others. Left out is what you have read or refused, what is lent or in
somebody else's hands, what is for looking things up, and a later volume of a series when you haven't
read the one before it; a book you want to read is only left out when it isn't at home. What you told
the librarians and the stars you gave count. *This one* is the ordinary mark "Reading", so it reaches
the server like any other, and for that day Home shows large where the book stands. Once you no longer
read anything the choice begins anew. Put away with the cross it comes back when you finish a book or
give up on one, and it is always on Home, at `/next`. Which books were held out is kept with your
other choices on the phone ([`lib/keep.ts`](../app/src/lib/keep.ts)).

What is said of a book, its kinds and its length are stored with the work. `shelf whatnext FILE` puts
them in, and may be run again with a longer file. The file has for each work `kinds` (the keys in
`lib/kinds.ts`), `pages`, and `says` with a `who` and a `text` of 240 characters at most. A book in it
with kinds and nothing said is only held out when you want to read it. A book that isn't in it gets the
first lines of its description, without a librarian, and its kinds are worked out from the subjects. The
preview gets all of this with `shelf preview`.

**Slips of paper.** A librarian leaves a line in a book, now and then with a word underneath from
another ([`services/slips.py`](../backend/src/shelf/services/slips.py) and
[`ai/slips.py`](../backend/src/shelf/ai/slips.py)). A slip waits between the pages until somebody
looks at the shelf. Then it may stick out of the book: one new one a day, three in the whole house at
most. The app and the server both count ([`data/changes.ts`](../app/src/data/changes.ts)), because
two phones can look at once. Once read it stays in the book, and it is on the book's page. "Write
back" opens a talk with these words as the first thing said. What is said about a book stays in it in
the same way: one slip for the household, with the last words that were spoken and the last twelve
questions, whoever asked them. The switch "Notes in books" is for one phone.

How they should sound is in [VOICES](VOICES.md). `shelf slips` writes some now, and
`shelf slips --import FILE` takes a list written elsewhere: `copy`, `who`, `text`, and perhaps
`under` with a `who` and a `text`. A line that somebody has read is never replaced, and a book the
model doesn't know stays empty and isn't asked about again.

The figures are cut out of the portraits ([`PaperFigure`](../app/src/components/PaperFigure.tsx)):
four poses in one picture for each, with their places in `app/public/people/figures/cast.json`.

**Pop-up books.** Any book opens as a pop-up book: three scenes of cut paper, with a sentence or two
under each, that show what sort of story it is. A model only writes down in words what is in a scene
([`ai/popups.py`](../backend/src/shelf/ai/popups.py)): the place, the time and the weather, a few things
with their colours, the people, and what is told. Of each person it says who they are, what they are
doing, what is in their hands and what they look like. The name ties the pages together: whoever is
called Danny on two pages has the same hair and the same clothes on both. The model chooses from the words in
[`popup_words.json`](../backend/src/shelf/ai/popup_words.json), a list the app makes of all it can cut. A
thing, person or colour that isn't in it is left out, and an opening in an unknown place goes as a
whole. With fewer than two openings left, or a text that doesn't fit, the model has to do it again.

The scenes are stored with the work, so they are the same for everybody and are paid for once.
`GET /api/works/{id}/popup` gives `{"openings": [...]}`
([`services/popups.py`](../backend/src/shelf/services/popups.py)). For a book that has none yet they are
thought up while somebody waits, and a second phone that opens the same book waits for the same answer.
If the web can be searched the model looks the book up first, by title and writer only, and tells the story
from those notes: a small model remembers how a book goes, and makes up the details.
A book the model doesn't know keeps an empty list and isn't asked about again. Without a model for it
the answer is empty as well, but nothing is stored; when the model doesn't answer it is a 409, as with
the other questions. `shelf popups` makes some now, `--most` says how many, and
`shelf popups --import FILE` takes those written elsewhere: an object with the scenes for each work id,
which replace what was there. `shelf preview` puts them in a file of their own, `popups.json`.

The app cuts and folds the paper ([`app/src/popup`](../app/src/popup)). Everything is drawn in code or comes from
one small file, so a book costs a kilobyte:

| | |
|---|---|
| [`fold.ts`](../app/src/popup/fold.ts) | The fold that real pop-up books are made with: a sheet with a crease, glued to both pages in a V. How far the book is open says where both halves are, so it gets up and lies down by itself |
| [`places/`](../app/src/popup/places) | A function for each place, that gives sheets with cards on them. Trees, waves and houses are drawn by dice, the same ones each time for the same book |
| `kit.json` | The things as outlines in coloured paper, made by [`popup-kit.py`](../app/scripts/popup-kit.py) from the drawings in `popup-things/`. To add one: a drawing in a few flat colours and a line in `popup-kit.txt` with how high it is. When a story asks for a red one, the colour there is most of changes, and its lights and shadows with it |
| [`figure/`](../app/src/popup/figure) | People with joints, put together while the book opens. A pose is a list of angles (`pose.ts`). Clothes follow the body, so each garment fits every pose (`clothes.ts`, `costumes.ts`), and hats, hair and faces turn along with the head (`heads.ts`, `hair.ts`, `faces.ts`, `helmets.ts`). `rides.ts` is what they sit in or on (a horse, a car, a wheelchair), `joined.ts` two people who hold each other. `held.ts` is what hands can hold, `kinds.ts` and `legends.ts` who there is and what they wear when nobody says so. To add one: a line in one of these |
| [`ground.ts`](../app/src/popup/ground.ts) | What is painted on the two pages: grass, boards, cobbles, rugs, water |
| [`mood.ts`](../app/src/popup/mood.ts) | What the time of day and the weather do to each colour, and the light that goes with them |
| [`compose.ts`](../app/src/popup/compose.ts) | From a recipe to sheets of paper: who stands where, without two in one spot. `far` puts somebody at the back and smaller. `faces` says which way somebody looks when that isn't to the middle, and `large` makes a giant of a thing. In a room, small things get a table to stand on. In the dark the nearest thing that burns becomes the lamp |
| [`stage.ts`](../app/src/popup/stage.ts) | The book itself: the cover, the pages, the light, a finger that turns a leaf |

All the paper of one opening is one mesh. Each corner knows its colour, its sheet and how it moves, and
the graphics chip does the rest ([`paper.ts`](../app/src/popup/paper.ts)), so a phone draws an opening in a few calls.
After a new place, thing or person, `npx vitest run src/popup -u` writes the list of words for the server.

**Voices** come from different places ([`lib/voice.ts`](../app/src/lib/voice.ts)):

| | Speaking | Hearing |
|---|---|---|
| The app at home | The phone's own voices, for each librarian another voice, speed and pitch | The phone's own speech recognition |
| The app at home with a voice server | Pocket TTS, for each librarian the voice of a clip; the phone's voice in Afrikaans, or for a minute after the server took more than six seconds | The same; the voice server only for browsers that can't, if it can hear |
| The preview on claude.ai | The voices claude.ai offers a page, four for the whole cast at different speeds; the phone's own if those aren't there | The dictation of claude.ai. Without it there is only typing |
| The preview, with *Their own voices* on | Everybody's own voice, made on the phone itself: see [the preview](#their-own-voices-made-on-the-phone) | As above |
| The gallery, the button on a portrait | A recording for each, made beforehand from the same clips | |

Speaking begins with the first sentence, while the rest is still being written. In the book club
everybody has a voice of their own. The screen of the phone stays on during a spoken conversation. After signing in
the app asks `/api/about` whether there is a voice server (`SHELF_VOICE_URL`;
[SERVER](SERVER.md#their-own-voices) has how to switch it on).

The librarians' own voices, from the server or made on the phone, don't get single sentences but
passages of whole sentences, up to 200 characters, so that the pace follows the meaning. Each is made
while the one before it is heard. What the server makes can be heard while it is being made; a browser
that can't do that (an iPhone, for one) gets sentences there, one by one.

**The voice server** ([`voices/`](../backend/src/shelf/voices)) is `shelf voices`, in a container of
its own from the same Dockerfile. It answers as OpenAI's speech does: `POST /v1/audio/speech` (with
`voice` the key of a librarian, `speed`, and `response_format` mp3 or wav), `GET /v1/models` and
`/health`. The model is Pocket TTS from Kyutai, five small networks that run with onnxruntime on
the processor.

- *A voice is a clip,* `clips/<key>.wav`, and nothing else. A clip with that name in the owner's folder
  goes first. The folder is looked at for every request, so a new clip needs no restart. What the
  model makes of a clip is worked out once, at the start or when the clip changes, and kept in memory.
- *Pace and rests* are those of the clip. Somebody who should speak faster needs a clip in which they do. Clips that
  were made a third slower by a computer sounded slow-witted, and longer rests like a machine, so neither is done any more.
  Nothing is changed in what the model says: no stretching, no shifting, no cleaning up, only 4.6 dB louder.
- *Names.* The model guesses how a name sounds, and says "Vimes" like "memes". `clips/sounds.json` has the spelling it gets
  to read instead, for everybody, or for one librarian: Atticus reads "Ah" for "I", which makes him sound more like the
  South. Nobody sees that spelling.
- *Silence behind the clip.* The model goes on where the clip ends. If that is on its last sound, it
  begins in the middle of a breath and swallows the first word of what it says. So `clip()` in
  `pocket.py` puts 0.3 seconds of silence behind every clip, and the script for the preview uses it
  too. Of what the model makes nothing is cut; there are at least 0.1 seconds of silence before it and
  0.25 behind it.
- *What it can't say.* A first word that stands by itself ("Yes. It is here") gets a comma instead, and so do a few words
  before a colon or a dash, because the model tends to swallow them. Letters that aren't Latin, and emoji, are left out: over those it babbles. The preview does the
  same (`tokens.ts`).
- *One answer at a time,* first come, first served. An mp3 goes out while it is made. When the app
  hushes or gives up it breaks off its request, our server passes that on, and the voice server
  leaves the rest for the next.
- *Two repairs* are made in the model as it is loaded (`REPAIRS` in `pocket.py`). The published
  encoder only heard the first 1.04 seconds of a clip. And the language model copied a memory for 1000
  frames at every step; it now gets one that fits the text, which gives the same sound in half
  the time.

The model isn't in the repository. The Dockerfile fetches it from a fixed address and checks it. To
run it without Docker, in `backend`:

```sh
mkdir -p data
curl -L https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/sherpa-onnx-pocket-tts-int8-2026-01-26.tar.bz2 | tar xj -C data
export SHELF_VOICE_MODEL_DIR=data/sherpa-onnx-pocket-tts-int8-2026-01-26
uv run shelf voices                                # on port 8880
SHELF_VOICE_URL=http://localhost:8880/v1 uv run uvicorn --factory shelf.api.app:create_app
```

Another program can look things up through MCP at `/mcp` (with or without a slash behind it), with a token from More, "Connect another
app". It can search, see a book, a series, what is lent out and an overview, and it can't change
anything.

## The lens

The camera picture goes to the model, which does one thing: say which books are in it, 15 at most.
What to say about them is decided by the library
([`services/lens.py`](../backend/src/shelf/services/lens.py)): you have it, you have it inside
another volume, it is on the wish list, it is missing from a series you have, or it is new. For that
last part Open Library and Wikidata get eight seconds; after that the answer comes without them. A
barcode is recognised by the phone, and needs no model as long as our own shelves or the catalogue
know its number.

A barcode goes from our own shelves, to the books that were photographed earlier, to Open Library and
Google Books together. When those two say something quite different about a number, neither is
believed. School books and books of small publishers are often in no catalogue. Then the server goes
on looking, in this order:

1. If there is a photo, the model reads which book the barcode is on, and that title is looked up.
2. If that gives nothing, the model of the role `librarian` looks for the number on the web, with the
   [search service](#models-and-how-to-swap-them) or by itself. Only the number goes along, and the
   name of the publisher or series beside it. It gets 45 seconds. Where the web can't be searched this
   step is left out.
3. If nobody knows, the answer is empty, and the app says so and asks for the front cover. The number
   is kept with what is read on that photo ([`services/looks.py`](../backend/src/shelf/services/looks.py)),
   so the same barcode is known the next time, also when the book wasn't added. If the model couldn't
   be reached, the app says that, and that the title can be typed.

**Typing instead** ([`TypedScreen`](../app/src/screens/TypedScreen.tsx)) gives the same answers to a
title, a writer or an ISBN. Our own books come out of the copy on the phone
([`lib/typing.ts`](../app/src/lib/typing.ts)), so they are there with every letter and without a
connection. Only what isn't among them is looked up.

A series with a number after it ("wheel of time 6") is that volume, and only the name of a series is
what we have of it and what to look for. Only the very book that was typed gets the large "You have
it"; what merely comes close stands under "Did you mean".

**What is probably at home** is one rule, `probably` in
[`data/library.ts`](../app/src/data/library.ts): a book of ours with that title on its spine or
inside it, or else a spine nobody confirmed that reads like it. `stock` goes over the volumes of a
series with it: which we have, which are probably here, and which are missing. Whatever says that a
volume is missing asks `stock`: the home page, the lists of series, the wish list, the lens and the
librarians. The server has the same rule for its own librarian (`_on_a_spine` in
[`services/library_view.py`](../backend/src/shelf/services/library_view.py)). A volume that
somebody else wrote than the rest of its series can say so (`authors`).

The scanned number stays with the book that is added, also when the record that was found is of
another edition (`isbn` in `BookCandidate`). So the second scan knows it at once, from our own
shelves. When there are several books in the photo and it isn't clear which one the number is of,
none of them gets it.

Of several books, what you don't have comes first and stands out in the photo; the rest is one line
that unfolds. The photo and its answer outlive the screen
([`lib/looking.ts`](../app/src/lib/looking.ts)): back brings them back, and so does the eye in the
bar for as long as nobody has seen the answer. A red dot on the eye says that one waits. After that
the eye means a new photo. As with every tab, tapping it while it is open leads to its start
(`goToTab` in [`lib/router.ts`](../app/src/lib/router.ts)); what was looked up is in the history.

**Find it with the camera,** on the page of a book, asks no model at all. The phone holds the camera's picture against a drawing
of the bookcase, made of the spines at their places, and lights up the book while somebody walks up to it. How that works, and
what was measured: [LIVE_FINDER](LIVE_FINDER.md).

## The rooms in 3D

A room is a description: [`twin/rooms/blue-room.json`](../twin/rooms) says how long the walls are,
where the window is, what everything is made of, and what stands where. Two things are made of it:

1. **An empty shell, in Blender.** `rooms.py` builds floor, walls, window and the bare bookcase, and
   `bake.py` follows the light through them. Every source of light gets pictures of its own: the sky,
   the sun at three hours, each lamp. `publish.py` puts them in `app/public/rooms`.
2. **Everything loose, as small files of its own.** A rug, a lamp, a chair, a plant: a shape in
   `rooms/things`, and a line in the description with its place. No loose thing is in the light of
   the shell.

So moving the chess table is changing one line. No light has to be calculated again, because the
phone works out what the table shades (below). The table in [`twin/README.md`](../twin/README.md)
says for every change what it takes.

Shown by the app with three.js ([`app/src/twin`](../app/src/twin)):

- **Light adds up.** On the phone the pictures of all sources are added into one, each as strong as it
  is at this hour (`glow.ts`, `hours.ts`), and the shade of what stands in the room is worked into it.
  That is done when the light or a thing changes, never while you walk about. Books, ornaments and
  chairs take their light from a grid of points in the room (`probes.ts`). A lamp that was moved is
  estimated (`estimate.ts`) until somebody calculates it.
- **The sun is sharp.** Direct sunlight isn't in the pictures. It comes through the window at the
  angle of the hour and throws shadows of its own (`sun.ts`).
- **The eye gets used to it.** How light the picture is follows the hour (`eye` in `hours.json`). A room
  can have an eye of its own for the evening (`dark` in its description): in the loft one lamp leads,
  and its corners stay dark.
- **You stand in the room.** `body.ts` is somebody of ordinary height who looks around, walks, comes
  close to a shelf and stops at walls and furniture (`place.ts`, `plan.ts`). What stands between you
  and a shelf you came close to steps aside.
- All books are drawn at once, as one object with as many copies as there are books. Their spines
  come from one large picture per bookcase that the server puts together from the cut-outs
  ([`services/atlas.py`](../backend/src/shelf/services/atlas.py)). A book without a usable picture
  gets a spine with its title set in type.
- That picture is fine enough to read a shelf from where you stand. Come closer, and the books in
  view get their full picture on a second sheet a moment later (`close.ts`).
- What you search for is lit: the room goes a little darker, and a small warm lamp shines on each find.
  The books and ornaments do that in their own drawing (`underLamp` in `light.ts`), and the light that
  falls round them is one sheet before the shelves (`pool.ts`), so sixty finds cost as much as one.
- A tiled floor mirrors the bookcase: the room is drawn a second time, small and from below the floor
  (`polished.ts`). A phone that can't keep up draws fewer dots while something moves, then gets a dull
  floor, then clear air.
- Nothing is drawn while nothing moves, so the phone stays cool.
- What can't be seen isn't drawn: worked out for every picture from where things stand (`unseen.ts`).
  What never moves against each other is drawn as one, within the room and within each thing
  (`gather.ts`), so a thing can still be moved or taken away.
- **It is made out of sight.** The room and what stands in it are fetched and brought to the graphics chip while the
  pictures of the spines are still coming (`expect` in `stage.ts`). Nothing is drawn under the picture that lies over
  it: the first thing drawn is the whole of it.
- The room is stretched to the measured size of the bookcase, so after a tape measurement nothing
  has to be made again.
- A bookcase nobody modelled gets a simple room, made on the spot from its measurements
  (`plain.ts`).
- A photo of a low shelf is dark, and in the room the shadow of the shelf would fall on those spines
  a second time. So the app measures how light each shelf is on the photo, and evens that out first
  (`exposure.ts`).

### How a book gets into the 3D room

By itself. Nothing is rendered again, because Blender only made the room and its light.

1. A photo is read. Each spine is cut out of it, straight, and stored with its place in millimetres.
2. The app fetches the library, and asks the server for the sheet of spines of this bookcase. The
   name of that sheet is made from what is on it. If a spine was added or replaced, that is another
   name, so the server puts a new sheet together from the cut-outs and keeps it.
3. The app gives each book a place, a size and a piece of the sheet. Depth isn't visible in a photo,
   so that follows from the height.
4. The light on the spines is a picture as well, laid over the front of the bookcase. A book on
   another shelf catches the light of that shelf.

So taking out, lending, moving, a new scan and a better photo are all visible the next time the room
is opened. A book without a usable picture gets its title in type, and one that was put on a shelf by
hand goes where there is room.

The shadow the books throw on the wood follows too, for the shell was calculated empty: what is on
the shelves is drawn into the light on the phone (`occupied.ts`).

### The room on the home screen

The home screen begins with a whole bookcase in its room
([`components/Hero.tsx`](../app/src/components/Hero.tsx)). First that is a picture, so it is there at
once. When the phone has been left alone for a moment the 3D takes its place, leans over a little to
look, and stops by itself. It is the same room as in the 3D view, only at another place on the page
([`twin/kept.ts`](../app/src/twin/kept.ts)), so a tap on it steps right in. With reduced motion, when
the phone saves data, or without 3D, the picture stays. With another app in front the room is left
alone too, and after two minutes it goes. The same picture is what you see in the 3D view until the room
is there.

The app makes that picture itself, for any bookcase, by day and in the evening: whenever the 3D view
is at rest and something else stands on the shelves than in the picture there is. A mark of what
stood there goes along (`markOf` in [`lib/view.ts`](../app/src/lib/view.ts)), and the server keeps
both on the bookcase, as `unit.view`. When the rooms are drawn in another way, raise `LOOK` in that
file, and every picture is made again. Until there is one the home screen shows the photo of the
bookcase, or else a drawing of its shelves. They show published covers, so they stay in the storage
of your own server too.

### Sharper than the photo

A spine that was photographed from across the room is a small, soft picture. The server makes a
sharper version of each in the background
([`imaging/sharpen.py`](../backend/src/shelf/imaging/sharpen.py)): a small network, Real-ESRGAN,
which runs on the processor through OpenCV and takes a few seconds for each spine. The photo itself
is kept and stays what the reader and the questions use, because a sharpened letter can be a wrong
letter. `shelf sharpen` does the whole library at once, and `SHELF_SHARPEN=false` turns it off.

A spine and a cover that were made from the published cover can take the place of the photo:
`shelf artwork FOLDER` ([`services/artwork.py`](../backend/src/shelf/services/artwork.py)). They
belong to the copy, so they stay with it when it moves or its shelf is scanned again. Such pictures
are the publisher's. Keep them in the storage of your own server, not in this repository.

### The room of a genre

`/genre/fantasy` opens as a room when there is a file `app/public/genres/fantasy.bin`; without one, or with `?all`, it is the
wall of covers. To give a genre a room is to add that file, and to run `twin/genres/doors.py` for its picture in the list of genres. `twin/genres` makes it: one Python file for each
room, and `make.py <room> --fine`. The file holds, one after the other:

- `room.webp`, the picture: 124 degrees wide and 82 high, seen from one place, at 22 dots a degree;
- `glow.webp`, what the flames add when they flare, and `light.webp`, how light a white book would be at every spot;
- `depth.bin`, how far away things are, one number for every degree, so that a book can stand behind a chair;
- `room.json`: the boards for the books and the stands for covers, in metres; where the flames are; what falls or floats.

In the app, `src/genre/choose.ts` gives every book its place, `flight.ts` is the way there, `stage.ts` draws it all in one
WebGL scene and `src/components/GenreRoom.tsx` is what you touch. The books leave from where they stand in the kept picture of
the bookcase (`home.ts`), so a moved book leaves from its new shelf. They fly as birds do: each opens (`wings.ts` is the
shape that can), beats its covers and goes with the flock, past you and out of sight. Then the bookcase opens (`halves.ts`
makes it of its boards and a block for every book; `case.ts` puts the kept picture on what it really shows, and gives the
rest its own colour, so an emptied place is a dark shelf and a pile falls when its lowest book goes), with nothing
in front of the new room, and the flock comes from behind you, goes in and settles on the boards. The best known land last,
right before you. The room is never waited for with a still screen: the flock flies round you until it is there. To see it
frame by frame, set `stepped` on the stage and move it on with `advance`.

### Ornaments

They are objects of their own ([`twin/decor`](../app/src/twin/decor)). Each kind is made in code, is
only fetched when it is there, and does something when it is tapped: chess, an owl, a Buddha,
flowers, keys, a pen, an air freshener, a music box, a clock, two kinds of tin, and a box that
passes for four old books. What comes out of that one leads to the books it is from (`LEADS` in `kinds.ts`).
On its own page an ornament can be turned round.

You can sit down at the chess table in the loft and play
([`twin/decor/chess`](../app/src/twin/decor/chess)). `match.ts` keeps the game, `men.ts` moves the
pieces. The rules and the engine are [js-chess-engine](https://github.com/josefjadrny/js-chess-engine)
(MIT, its licence travels along in `app/public/licences`). It thinks in a worker on the phone itself,
so it needs no server and no connection. The game and the level are kept on the phone.

Black is one of the librarians, whoever you choose, and somebody else looks on. They are the paper
figures of the book page, made to stand in the room by `paper.ts`. What they say over a game is
written beforehand, in `chirps.json`: a model needs longer for a remark than you for the next move.
`chatter.ts` decides when somebody speaks and which line it is. When you talk to your opponent, the
moves so far go along with the question.

The same figures stand in the bookcases. `dwellers.ts` looks every day for level places with nothing
in them, so nobody hides a book, and picks others the next day. Tap one, and they read out one of
their own slips about a book there, or say something about themselves; from there you can take the
book out, or talk on. They aren't in the still pictures of the home screen, and they step aside
while books are sorted or looked for.

The app recognises the kind by the name in the library (`kinds.ts`), so a wrong name can be put
right on the page of the ornament. One that nobody has made yet is its own photo on a card. The shape of the Buddha comes from `buddha.py`
and travels along in the code.

A shelf that is drawn flat (the home page, a shelf page, search) shows a still picture of the same
ornament, from [`twin/decor/stills`](../app/src/twin/decor/stills). When an ornament changes, run
`node src/twin/decor/stills/make.mjs` next to `npm run dev`, which takes them again.

### Making the rooms again

Only when a wall, a window, a material or the bookcase itself changes, or for a new room. Use a
separate Python environment with `bpy`, `numpy`, `shapely`, `opencv-python-headless`, `pillow` and
`pyoidn`; the rooms that are there now were made with Blender 5.3 as `bpy`. The library comes from
`shelf preview`, as `library.json`.

```sh
cd backend && uv run shelf preview /tmp/shelf && cd ../twin
# The description and the loose things, in seconds:
python rooms.py /tmp/shelf/library.json textures /tmp/rooms things blue-room
# The light, about 7 minutes for a room, and only what is out of date:
python rooms.py /tmp/shelf/library.json textures /tmp/rooms bake blue-room --fine
python publish.py /tmp/rooms textures ../app/public/rooms /tmp/shelf/library.json
```

`twin/textures` holds the pictures of the materials. The pattern of the rugs and the colours of tiles
and paint come from photos of the house, the relief from CC0 scans; no photo of a room is in here.

## Models, and how to swap them

Code never names a model. It asks for a role, and `backend/config/models.yaml` says which models
play it, in which order. [`models.example.yaml`](../backend/config/models.example.yaml) is the
example to start from; at home the same settings are part of
[`infra/docker-compose.yml`](../infra/docker-compose.yml).

| Role | What it does | Needs |
|---|---|---|
| `spine_reader` | Reads photos and enlarged spines | Vision, structured answers |
| `verifier` | The checker | Vision, tools |
| `detective` | Looks again at spines without a name, and the line-up. It takes many calls. May be left out | Vision, tools |
| `librarian` | Conversations, the lens, and short notes about books nobody describes | Vision, tools |
| `slips` | Writes the slips of paper in books, one call for each. May be left out | Structured answers |
| `popups` | Thinks up the scenes of the pop-up books, one or two calls for each, now and then while somebody waits. May be left out | Structured answers. With the web to search it looks the book up first; without, it tells what it remembers, and makes up more |
| `detector` | Nothing; it may be left out | |

```yaml
allowed_cloud_models: [meta/muse-ember-1.1]
endpoints:
  local-qwen:
    kind: openai_compatible            # anything that speaks like OpenAI
    base_url: http://strata-host:8080/v1
    model: qwen4-35b-a3b
    api_key_env: STRATA_API_KEY        # the name of the variable, never the key
    local: true                        # ask first whether it is awake
    paces:
      instant: {extra_body: {chat_template_kwargs: {enable_thinking: false}}}
  muse-ember:
    kind: openrouter
    model: meta/muse-ember-1.1
    api_key_env: OPENROUTER_API_KEY
roles:
  spine_reader: {chain: [local-qwen, muse-ember]}
  verifier: {chain: [local-qwen, muse-ember]}
  detective: {chain: [local-qwen, muse-ember]}
  librarian: {chain: [local-qwen, muse-ember]}
```

A local model is asked first whether it is there, for two seconds at most, and the answer is
remembered for half a minute. If it isn't, or gives an error, the next one in the chain takes over.

**The web is searched by a service of its own,** so that every model can do it, also the one at home:

```yaml
web_search:
  url: http://search-host:8091
  token_env: WEB_SEARCH_TOKEN          # the name of the variable, never the token
```

Any service will do that takes a bearer token and answers two questions
([`ai/web.py`](../backend/src/shelf/ai/web.py)): `POST /search` with `{query, count}` gives
`[{link, title, snippet}]`, and `POST /fetch` with `{urls}` gives
`[{page_content, metadata: {source, title}}]`. The search router of Pitwall
(`deploy/pitwall/search-router`), with Exa and Keenable behind it, is one. It is used by the librarians,
for the ISBN of a book that is in no catalogue, and for a pop-up book before it is made. When it doesn't
answer, everything goes on without it. `shelf models check` does one search to see whether it works.

> **Still to do for Pitwall's router:** it listens only on the network of its own containers and on
> `127.0.0.1:8091` of its machine. Shelf's server needs a way in over Tailscale: `tailscale serve` there, or
> a bind on the address that machine has in the tailnet, and a grant for this server in Pitwall's policy.
> And it needs the router's token.
>
> Its time for each provider has to be shorter too. It gives Exa twenty seconds before it asks Keenable, and
> Shelf waits twelve for a search. With five or six seconds each, Keenable gets its turn when Exa is slow.

Some endpoints can search the web themselves, those of `openrouter` for one. That costs a little
extra for each search, so it is off until an endpoint has `web_search: true`. It only counts where there is
no search service, and only for that ISBN and the pop-up books.

**A cloud model without a key is skipped,** as if it weren't in the chain. So without
`OPENROUTER_API_KEY` nothing leaves the house and nothing breaks: photos wait for the model at home,
and the librarian says that it can't answer right now. Whoever does have a key but wants a job to
stay at home can give that role `when_local_down: wait`. Photos then wait for the local model too.

**To swap a model** change the file and start the server again. For a new local model that is
`base_url` and `model`; for a new cloud model it also has to be in `allowed_cloud_models`. That list
is a guard against spending: with a cloud model that isn't on it, the server doesn't start.

**To choose one,** compare them on the sample photos, for which somebody wrote down what is in them:

```sh
uv run shelf models check                                  # which endpoints answer
uv run shelf bakeoff --endpoints local-qwen,muse-ember     # books found, authors right, time
```

While developing, `SHELF_MODEL_CACHE_DIR` records every answer. The same question then gets the same
answer again, without a model. That doesn't work for the librarian, whose answers are streamed.

## What is known about a book

[`services/enrich.py`](../backend/src/shelf/services/enrich.py) looks up what the spine doesn't say:

- **Open Library**: synopsis, subjects, years, authors, and the cover. It prefers the cover of a
  printing like the one on the shelf, by ISBN, publisher and language.
  A synopsis is often written to sell the book. Rules in
  [`metadata/blurb.py`](../backend/src/shelf/metadata/blurb.py) cut that out before it is kept:
  whole sentences with prizes, sales, films, printings, reviews and praise, and here and there an
  adjective. The page then says "From Open Library, shortened". A prize or a film in the story
  itself stays. Texts that are in the library already are left as they are.
- **Wikidata**: which series a book belongs to, in which order, and which volumes there are. That is
  how the gaps are found. Series are looked up again after 60 days, for new volumes.
- **The model**: if nobody has a synopsis, or nothing is left of it, a short note from memory. The page
  then says "Written by AI from memory", and a book it doesn't know gets none.

Both sources are asked at a steady pace, and faster if `SHELF_CONTACT` has an e-mail address. All
answers are kept in the database. Google Books is only asked for somebody who waits: see
[The lens](#the-lens).

## Work in the background

Jobs are rows in Postgres (Procrastinate), and the server process works through them
([`jobs.py`](../backend/src/shelf/jobs.py)). After a restart halfway a scan it goes on where it was.

| Job | When |
|---|---|
| Read a photo | As soon as it arrives. Three tries |
| Settle a scan | When the person is done and all photos are read. One at a time per library |
| Look again (the detective) | After each scan, shelf by shelf, for spines without a name |
| Look up details | After each scan, after adding or correcting a book, and every night at 02:23 UTC |
| Leave slips in books | Every night, ten books at most, if a model has the role `slips` |
| Make pop-up books | Every night, five books at most, if a model has the role `popups` |
| Forget old problems | Every night: lines of the log older than sixty days |
| Tidy up | Every ten minutes: finish scans that somebody walked away from, pick up jobs of a server that stopped, and photos that no job is going to read. Finished jobs are deleted after 14 days, at night |

At home a second container makes a backup every night; see [SERVER](SERVER.md).

## The log of problems

Each phone notes what goes wrong or takes long: errors, answers that failed, photos and barcodes that
weren't read, scans, the camera refused, the 3D room, a page that moves sideways
([`lib/diary.ts`](../app/src/lib/diary.ts)). A line is made of words of the app itself and numbers,
never of a title, a question, an answer or a name. The same thing again within a day is one line with
a count, and there are 250 at most.

At home the phone hands them to the server, and `shelf log` shows them
([SERVER](SERVER.md#what-went-wrong-on-a-phone)). In the preview they are a document with the
account. On the phone itself they are under Settings, "Problems on this phone", to read, clear or switch
off. A new screen needs a name in [`lib/problems.ts`](../app/src/lib/problems.ts).

## Who gets in

The server isn't on the internet: phones reach it over Tailscale. On top of that every phone signs
in once with a link or QR code that works one time, for 24 hours. The owner makes them under Settings,
"People and phones", and can sign a phone out from there. The very first one comes from
`uv run shelf link`. There are no passwords, and the database only holds hashes of links and tokens
([`services/access.py`](../backend/src/shelf/services/access.py)).

What leaves the house:

- titles, authors and ISBNs, to Open Library and Wikidata, and to Google Books when somebody looks up
  a barcode or a title that Open Library may not have, or a cover. The server asks for them, never
  the phone;
- photos, and questions together with the catalogue and what the librarians know about you, to the cloud model, but only when the local one
  doesn't answer;
- with `web_search`, what is looked up on the web: the words a librarian searches for, which are to be about
  books and not about you, the ISBN of a scanned book that is in no catalogue with the name of the
  publisher or series beside it, and title and writer for a pop-up book. It goes to the search service, or
  without one to the cloud model that searches by itself, also when the local model does answer;
- what you say to the librarian: recognising speech is done by the browser, and Chrome may send the
  recording to Google for that. Typing avoids it.

## The preview without a server

`npx vite build --mode demo` makes a version of the app that carries its own server
([`app/src/demo`](../app/src/demo)), as a private page on claude.ai. The screens are the same. A
request to `/api` ends up in `demo/server.ts` instead of on the network, and answers in the same way.
The library is a copy, written by `uv run shelf preview`: the data, the instructions of the reader
and the librarians, and all pictures in packs.

**It opens on a phone with mobile data**, so what is fetched when is a matter of order:

1. The page itself has the words for while it is coming, and asks for the library and the pictures of the
   rooms before the script of the app is here (`describe` in [`vite.config.ts`](../app/vite.config.ts)).
2. The account is asked for the changes of this person at the same moment. The first screen is drawn from those
   two and the changes: somebody whose own changes aren't on the phone sees no library without them, unless the
   account doesn't answer in three seconds. What is done on it is kept at once. What else came along follows.
   The letters of the look somebody chose are sent for as soon as it is known; until then the page has the phone's own.
3. Then all pictures in the size of a list, two small packs at a time ([`demo/packs.ts`](../app/src/demo/packs.ts)),
   and the other screens. The first two set out while the phone draws the first screen. What has come is
   shown now and then, whichever pack it was in.
4. Once those are here (`whenQuiet` in [`lib/sharp.ts`](../app/src/lib/sharp.ts)) the sharp pictures of what is
   further down the page and, unless the line is slow, the 3D.

What somebody opens goes before all of it (`hurry`): no more packs for the lists begin until that is there.
Sharp spines on a shelf they scroll past come along with the lists: others may not be here at all yet.

Reading photos, the lens and the librarian run on Claude, on the account of whoever looks at it. It
gets the instructions of the real server. A page gets few images to work with, so a photo goes along
as a whole and in up to three closer views, and there is no second look or checker. The real app
reads more carefully.

The librarians look things up on the web there too, if claude.ai offers it (`limits().webSearch`, and the
page has to declare it). Claude can't search and use the tools of the page in one question. So the search is
a tool, `search_web`, that asks Claude a second question with only what is looked for in it
([`demo/librarian.ts`](../app/src/demo/librarian.ts)): other answers stay as quick as they were, and nothing
about the house or the person goes along. It takes a while, and the talk says "Looking on the web".

A page there may show no picture from elsewhere, so the cover of a book that isn't yours can't come
from the catalogue as it does at home. Covers of books you may well come across travel with the page
(`data/covers.json` and its packs), and a front you photographed is its own cover
([`demo/covers.ts`](../app/src/demo/covers.ts)). Without those files it does the same with fewer covers.

**What is changed there is kept** ([`demo/changes.ts`](../app/src/demo/changes.ts)):

- Only the differences with the copy are kept, so a newer preview starts from the newer library. A
  book that was added in the preview and is in the newer library as well stays there once, with what
  was done to it in the meantime ([`demo/newer.ts`](../app/src/demo/newer.ts)).
- They go to the storage claude.ai gives a page for this account, and to the phone. So another phone
  with the same account shows them too, and without that storage the phone alone remembers them.
- Before writing, the page looks what is there and puts its own changes on top. Two phones or two
  tabs don't undo each other. The save before it stays until the new one is complete. An answer that
  claude.ai gives from its cache doesn't count: it may say that there is nothing where there is.
- A save takes several messages, and a page can be gone before the last of them. So every change also
  goes at once in a note, in one message, to the account and to the small storage of the browser if
  there is any ([`demo/unsent.ts`](../app/src/demo/unsent.ts)). The next page puts it on top of what was
  kept. Where both changed the same thing, the newer change stays.
- Small choices, and what grows over the weeks (the round, the club's evenings, who borrowed something),
  are in a document of their own ([`demo/choices.ts`](../app/src/demo/choices.ts)). What is done before
  the account has answered is added to it, item by item.
- Nobody has a name there until they say what they are called, under *People and phones* or in the round
  through their books: the copy was published by one person and is opened by others too. `shelf bring`
  takes that name along, and asks whose changes these are when it is somebody else's.
- A removed book is kept with its place and its volumes. One that went before that list was kept is
  known from the log, and comes from the copy the page began with.
- Spines cut out of new photos are large on the phone and small with the account.
- An unfinished scan goes on after a reload. A photo that wasn't read yet is kept for a day, in a
  document of its own ([`demo/aside.ts`](../app/src/demo/aside.ts)). A scan that is open on two
  devices is read by both, and applied by one.
- The latest five scans can be undone, also after a reload. With a newer library they can't any more.
- **More, Start again** throws all of it away.

`shelf fill` ([`fill.py`](../backend/src/shelf/services/fill.py)) makes the real library from the files of the preview, with
the same ids. When all is in, it writes the snapshot and lays it next to the file; on any difference that isn't
explained in `_as_shown_here` everything is taken back.

`shelf bring` puts these changes into the real library. [`kept.py`](../backend/src/shelf/services/kept.py)
reads the documents of the page, and [`bring.py`](../backend/src/shelf/services/bring.py) lays every
change next to three things: the library the preview began with, the library now, and what came along
before. What somebody changed at home since stays, and is reported. All of it happens, or nothing.
Pictures from the preview are small, so keep the photos you scan there.

### Their own voices, made on the phone

A page on claude.ai can't reach the voices at home, so there the phone makes them itself, with Pocket TTS
(Kyutai, 100 million parameters). It is off until somebody asks for it, among the librarians or where *Voice* is
chosen, because it takes about 90 MB. The code is in `app/src/demo/ownvoice/`:

- `kernels.c` is the arithmetic, 13 kB of WebAssembly, and `model.ts` the model. A general library for this was
  15 MB and needed three seconds for one second of sound, because it copied all that the model remembers at every step.
- `worker.ts` makes 80 milliseconds of sound at a time. From four cores on there are two of these workers, one
  that thinks what comes next and one that makes sound of it.
- `can.ts` tries what the app allows, `files.ts` fetches and keeps, `speaker.ts` puts the passages behind each
  other, and `own.ts` decides. After fetching, the phone makes one sentence: if it can't do that at least 1.15
  times as fast as people talk, everything stays as it was. The same if the app doesn't let a page run
  WebAssembly. Afrikaans is always for the phone's own voice.

What happened is kept with their choices under `ownvoice`: what was allowed, how long fetching took and how fast it
went, never what was said.

The files are made by `app/scripts/own-voice.py` from the published model and the same clips as at home
([how to change a voice](#changing-a-voice)), and lie beside the preview as `own-voice/`. They don't go into git. When
only voices have changed, about 2 MB, a phone that has the rest fetches them without asking. `node e2e/ownvoice.mjs DIST` tries all of it in a frame
with rules as strict as on claude.ai. The weights are CC BY 4.0; they were made smaller here (eight bits; with
four the first word of an answer was often swallowed),
as `app/public/licences/pocket-tts.txt` says.

### Changing a voice

A voice is one clip: `backend/src/shelf/voices/clips/<key>.wav`, with what is said in it beside it as `<key>.txt` (for
whoever makes the next one). One person talking for 8 to 16 seconds, clean, any sample rate.

1. Replace the clip. The voice server at home needs nothing else but a new build (`docker compose up -d --build`).
2. For the preview and the play buttons on the portraits run, in the root of the repository:

   ```sh
   python app/scripts/own-voice.py MODEL backend/src/shelf/voices/clips own-voice --voices
   ```

   `MODEL` is the folder of the voice server's model; the script says what else it needs. It makes the voices file
   in `own-voice/`, which goes beside the preview, and `app/public/people/*.mp3`, which go into git.
3. Write in [CREDITS](CREDITS.md) where the clip comes from and what its licence allows.

`backend/tests/voices/test_clips.py` fails when a clip, its text or its line in CREDITS is missing, or when a play button
still has the voice of another clip.

The rest of `own-voice/` is the model: made once, by the same command without `--voices` and with the exact weights (the script says which). To try a voice at home first, put
the clip in the server's own folder ([SERVER](SERVER.md#their-own-voices)). That takes no build and no script.

## Limits to know about

- **A photo that hasn't been sent yet is only in memory.** If the app is closed before it could be
  sent, it is gone. Keep the app open until every photo has been received.
- **With a cloud key but no internet, a photo can fail.** The server then has a model to ask, gets no
  answer, and gives up after three tries. "Try again" on that photo helps once there is a connection.
- **The wide photo of a bookcase is the map** on which all other photos are placed. After a bookcase
  has been filled very differently, new photos may no longer be recognised by themselves. A new wide
  photo puts that right; until then somebody has to choose the shelf.
- **A bookcase is flat.** Books in a second row behind the first are not seen.
- **The 3D rooms need a connection the first time.** After that the phone has them.
- **A photo of a shelf is kept at 4096 pixels at most,** and the spines in the 3D room at 2.4 pixels per
  millimetre at most. That is enough to read them; it isn't as sharp as the bookcase itself.
- **A box set is one book.** The tables have room for the volumes in it (`container_copy_id`), but
  nothing fills it in.
