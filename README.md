# Shelf

Shelf knows the books in a house: which ones there are, on which shelf each one stands, what is
missing from a series, and who borrowed what. You photograph a bookcase, it reads the spines, and
from then on it can tell you where to reach.

<p>
  <img src="docs/pictures/home.webp" width="32%" alt="The front page: search, a shelf of real spines, books that need a look, and series with gaps">
  <img src="docs/pictures/room.webp" width="32%" alt="A room in 3D with the bookcase and all its books">
  <img src="docs/pictures/book.webp" width="32%" alt="The page of a book: the book as an object, its place in words, and its spine outlined on the photo of the shelf">
</p>
<p>
  <img src="docs/pictures/reading.webp" width="32%" alt="A photo of a shelf with every spine outlined as it was read">
  <img src="docs/pictures/book-club.webp" width="32%" alt="The book club, before the first question">
</p>

It runs on a computer at home. The family uses it on their phones, as an app that opens at once and
keeps working without a connection. Reading spines and answering questions is done by a language
model: the one on the same computer first. A cloud model steps in when that one doesn't answer, but
only if you gave it a key. What the app knows about books comes from open sources, Open Library and
Wikidata. Google Books helps out with a barcode or a title they don't know.

There are two ways to run it:

| | Where | Who reads and answers | What you change |
|---|---|---|---|
| **The app** | On your own server, see [HANDOVER](docs/HANDOVER.md) | The model at home, or the cloud model | Is the library, for everybody |
| **The preview** | A private page on claude.ai, without a server | Claude, on your own account | Is kept for you alone, on a copy of the library |

## How far the library is

Every shelf was photographed again on 27 December 2026. Since then the library holds:

| | |
|---|---|
| Books seen | 857, on 45 shelves in two bookcases |
| Known by title | 840 |
| Without a title yet | 17, together on the page "Name books yourself" |
| With their own spine from these photos | 848 |
| With a front cover | 658 |

The books, spines, covers and photos themselves are in [library](library/README.md), and the build finds them there. [The capture
guide](docs/CAPTURE_GUIDE.md) is a plan for one evening with a phone. Installing it at home begins with
[the handover](docs/HANDOVER.md).

## What it can do

**Find a book.** Search answers while you type, on the phone itself. Typing mistakes, missing
accents, half words and names spelled the way another language does are forgiven. It also finds the
volumes you don't have yet, wishes, and spines that nobody has put a name to. No title like that?
Then it looks for the words in what the books are about. And from every search you can ask the
librarian, put it on the wish list, or add it by hand.

**Start at home.** The first screen goes from what people come for to what can wait: search or ask,
a shelf to browse along, all titles, what you are reading and what is off the shelves, the bookcases
with the questions about them, and last what to look out for.

**See where it stands.** The page of a book shows the book as you would hold it, with its own spine,
so you know what to look for. It says on which shelf that is, and shows the photo: first the
bookcase, then the shelf, then the spine. From there you take it out, lend it, move it or put it
back, and see where it has been. Can't see it? "Find it with the camera" looks along the shelf with
you. It also has the synopsis, the series with its gaps, and for each
person how far they are, their stars and their notes.

**Scan.** One photo per shelf. The app finds out by itself which shelf a photo shows, compares it
with what it knew, and says what is new, what moved and what it no longer sees. The result is
applied at once and can be undone as a whole. Every spine is outlined on the photo, so you can see
how it was read. If the model at home is asleep, the photos wait for it. One
book in your hand works too: you hear whether you have it, and a new one goes to the shelf you say.

**Answer a question.** What it isn't sure of, it asks: yes, another book, or not a book. A hint in
your own words sends it off to try again.

**Lens.** For in a shop. Point the camera at a book, a pile, a whole shelf or a barcode, and hear
whether you have it or whether it fills a gap in a series. What you don't have yet can go on the wish list.
You can also type the title, writer or ISBN.

**Talk to the librarian.** By voice or in writing. The librarian knows the whole catalogue by heart
and shows the books it names. You choose who answers: one of the app's own librarians, somebody out
of a novel, or the book club: up to six of them who talk it over, each with a voice of their own.
They remember what you tell them about yourself. "Tell your librarian what you like" is a quick round
through your books, with a tap for each: read it, loved it, not for me, want to read. What they know
is under Settings, where you can change it.

**Walk through the rooms.** Both rooms in 3D, modelled from the photos, by daylight or lamplight,
with the real spines on the shelves. A search lights books up; a tap takes one down. The whole
bookcase can be sorted by colour, height, author or year, and put back as it really stands. Tap the
ornaments as well.

**Add a place.** Any other bookcase needs one photo and the number of shelves. With its width in
centimetres every size is right as well.

**Share it.** A one-time link or QR code signs a phone in; there are no passwords. Another program
can look things up through MCP.

Searching, looking around and changing things work without a connection; changes are sent later. So
do the 3D rooms, once they have been opened. Scanning, the lens and the librarian need the server.

Going on with the work? Begin with [docs/PICK_UP.md](docs/PICK_UP.md).

## Before this is ever sold

Vimes, Granny Weatherwax, Gandalf, Atticus Finch, Mma Ramotswe and, in part, Hercule Poirot come from
novels that are still under copyright. Among your own family that is fine. They have to come out
before the app is published or sold:

- `GUESTS` in `backend/src/shelf/ai/personas.py`, with the texts above it;
- the same people in `PERSONAS` in `app/src/lib/persona.ts`, and `FIRST_CLUB` below it;
- their drawings in `app/src/eggs`, and the two hats in the picture `app/public/people/room.webp`;
- their portraits and recordings in `app/public/people`, and `docs/pictures/book-club.webp`;
- their clips in `backend/src/shelf/voices/clips`.

Elizabeth Bennet, Jo March, Becky Sharp and Captain Nemo come from books that are free. The photos in
`datasets/samples`, the covers and the ornaments belong to this house, so those come out too.

## Run it for development

You need Python 3.13 with [uv](https://docs.astral.sh/uv/), Node 22 or newer, and PostgreSQL 16 with
a user, a password and a database that are all called `shelf`. With Docker that is:

```sh
docker run -d --name shelf-dev-db -p 127.0.0.1:5432:5432 \
  -e POSTGRES_USER=shelf -e POSTGRES_PASSWORD=shelf postgres:16
```

**The server.** Start everything from `backend/`, because paths in the settings are relative.

```sh
cd backend
uv sync
cp config/models.example.yaml config/models.yaml   # then fill in where your models are, see below
uv run alembic upgrade head                        # makes the tables
```

**A library.** One of these two:

```sh
# The two bookcases, read again from the sample photos. Every photo goes to the models in
# models.yaml, so with a cloud model this costs money.
uv run shelf seed ../datasets/house/house.json --closeups ../datasets/samples

# An empty library. Bookcases are then added in the app, under Scan.
echo '{"rooms": [], "units": []}' > empty.json
uv run shelf seed empty.json --no-details
```

**Start it.** The server also does the work in the background; Vite serves the app and passes
everything else on to port 8000.

```sh
uv run uvicorn --factory shelf.api.app:create_app --port 8000
```

```sh
cd app
npm ci
npm run dev
```

**Sign in.** This prints a link and a QR code for the owner; `--person` makes one for somebody else.

```sh
cd backend
uv run shelf link --address http://localhost:5173
```

After `npm run build` the server serves the app itself, on its own address. Browsers only allow the
camera, and some other things the app needs, on `localhost` or over https, so for a phone follow
[docs/SERVER.md](docs/SERVER.md). The addresses of the API are in
`backend/src/shelf/api`, a file for each subject; the server has no page that lists them.

### Settings

Environment variables, or lines in `backend/.env`:

| Setting | Default | |
|---|---|---|
| `SHELF_DATABASE_URL` | `postgresql+psycopg://shelf:shelf@localhost:5432/shelf` | |
| `SHELF_STORAGE_DIR` | `data/storage` | Photos, spines and covers |
| `SHELF_MODELS_CONFIG` | `config/models.yaml` | Which model does what |
| `SHELF_APP_DIR` | `../app/dist` | The built app |
| `SHELF_CONTACT` | none | An e-mail address that goes along with questions to Open Library, which then answers three times as many per second |
| `SHELF_RUN_JOBS` | `true` | Do the background work in this process |
| `SHELF_JOB_CONCURRENCY` | `6` | How many jobs at once |
| `SHELF_MODEL_CACHE_DIR` | none | Record the answers of models here and replay them, so that a second run costs nothing |
| `SHELF_VOICE_URL` | none | A voice server, for the librarians' [own voices](docs/SERVER.md#their-own-voices). Without one the phone speaks |
| `SHELF_VOICE_KEY` | none | The key of that voice server, if it wants one |
| `SHELF_SPEAKING_MODEL`, `SHELF_SPEAKING_VOICE` | `pocket-tts`, `nell` | What to ask it for; the voice is for whoever has none of their own |
| `SHELF_HEARING_MODEL` | none | Its model for hearing, if it can hear; ours can't |
| `SHELF_VOICE_MODEL_DIR`, `SHELF_VOICE_CLIPS_DIR` | `data/pocket-tts`, `data/voices` | For `shelf voices` itself: the speech model, and clips of your own |
| `SHELF_VOICE_THREADS` | `2` | How many threads of the processor it uses |

The keys of the models are not among them. They are read from the environment only, under the names
that `models.yaml` gives them:

```sh
export OPENROUTER_API_KEY=...
```

A cloud model without a key is skipped. If no model is left, photos wait until the local one answers.
How to add or swap a model is in [ARCHITECTURE](docs/ARCHITECTURE.md#models-and-how-to-swap-them).

## Where things are

```
app/                    the app: React, TypeScript, Vite, three.js
  src/screens             the screens
  src/components          what they share
  src/data                the library on the phone: search, changes, what still has to be sent
  src/lib                 voice, photos, addresses, geometry
  src/twin                the rooms in 3D, and the ornaments in twin/decor
  src/eggs                small drawings for when it's about a librarian's own book
  src/demo                the server of the preview, inside the page
  public/rooms            the rooms as Blender made them
  public/people           portraits of the librarians, and what they sound like
  e2e                     tests in a browser
backend/                the server: FastAPI, SQLAlchemy, Postgres
  src/shelf/api           the addresses the app talks to
  src/shelf/services      scans, changes, questions, book details, places, sign-in
  src/shelf/pipeline      from a photo to known books
  src/shelf/imaging       finding a photo in the bookcase, straightening, cutting out spines
  src/shelf/ai            the models by role; reader, checker, librarian and lens
  src/shelf/voices        the voice server, and a clip of everybody's voice
  src/shelf/metadata      Open Library, Wikidata, Google Books, comparing titles
  src/shelf/domain        comparing shelves, geometry, names of shelves
  src/shelf/db            the tables
  src/shelf/eval          comparing models on the sample photos
  migrations              changes to the tables
  config                  models.example.yaml
twin/                   the Blender scripts that make the rooms
datasets/               the sample photos, what is in them, and the layout of both bookcases
infra/                  Docker Compose for the server at home
docs/                   see below
```

## Test it

```sh
cd backend
uv run pytest                                      # needs Postgres, see below
uv run ruff check && uv run ruff format --check

cd app
npm run typecheck
npm test                                           # the parts
npx playwright test                                # the whole app in a browser
```

The tests that need Postgres start from a database called `shelf_test`, and make and drop a
temporary one of their own. So make that one once, as a user who may make databases:

```sh
docker exec shelf-dev-db createdb -U shelf shelf_test
```

Without it those tests are skipped, and the browser tests don't start. `SHELF_TEST_DATABASE_URL`
points them at another server. Nothing real is asked: a drawn bookcase, a stand-in model and a
stand-in Open Library take the place of the outside world. Tests of the real services run only with
`SHELF_LIVE_TESTS=1`.

The browser tests build the app, start the real server on a database of its own, and stop it
afterwards. They need Playwright's browser once: `npx playwright install chromium`.

## Other things you may want to do

All from `backend/`, unless it says otherwise.

**Compare models on the sample photos.** The names are those in `models.yaml`. The results come in
`reports/` at the top of the repository and can be scored again later.

```sh
uv run shelf models check
uv run shelf bakeoff --endpoints local-qwen,muse-ember
uv run shelf score ../reports/bakeoff-<time>
```

**Save the library with all its pictures in one file, and put it back.** The server at home does the
first every night. Stop the server before the second; if there is a library already, `--replace`
throws that away.

```sh
uv run shelf backup shelf.zip
uv run shelf restore shelf.zip
```

**Fill an empty server with the library that the preview shows.**

```sh
uv run shelf fill ../library/live
```

**Look up missing synopses, covers and series.** This also happens by itself at night.

```sh
uv run shelf enrich
```

**Make the preview,** a version of the app that needs no server. First the page, then the data,
because the build empties its folder. The result in `app/dist-demo` goes to claude.ai as a private
page.

```sh
cd app && npx vite build --mode demo
cd ../backend && uv run shelf preview ../app/dist-demo/data
```

For the librarians' own voices in the preview, put `own-voice/` beside `data/`. `app/scripts/own-voice.py` makes it
and says what it needs; [ARCHITECTURE](docs/ARCHITECTURE.md#changing-a-voice) has how to change a voice.

**Fill the preview from new photos,** spines, covers and places: see [tools/scans](tools/scans/README.md).

**Make the 3D rooms again,** for example when a bookcase has been filled differently: see
[ARCHITECTURE](docs/ARCHITECTURE.md#the-rooms-in-3d).

## Documents

| | |
|---|---|
| [HANDOVER](docs/HANDOVER.md) | Step by step: from nothing to the app on both phones, with the library and the preview's changes |
| [CAPTURE_GUIDE](docs/CAPTURE_GUIDE.md) | One evening with a phone: what to measure, photograph and film, and what for |
| [capture-guide/](docs/capture-guide/README.md) | The same as a checklist for on the phone |
| [SERVER](docs/SERVER.md) | Installing it at home, phones, backups, and what to do when something is wrong |
| [ARCHITECTURE](docs/ARCHITECTURE.md) | How it works |
| [DECISIONS](docs/DECISIONS.md) | Why it works that way, and what was not chosen |
| [CREDITS](docs/CREDITS.md) | Whose work the voices are made with |
| [CALIBRATION](docs/CALIBRATION.md) | How the sizes of the bookcases were found, and how to correct them |
| [GAPS](docs/GAPS.md) | What the books that were added last still lack, and in which order that is fixed |
| [POPUP_WAVES](docs/POPUP_WAVES.md) | Which books get a pop-up, in which order, and how it is [checked](tools/popups/README.md) |
| [LIVE_FINDER](docs/LIVE_FINDER.md) | Finding a book live through the camera: how it works, what was measured, what isn't known yet |
| [ROADMAP](docs/ROADMAP.md) | What is waiting, what comes next, what each takes and gives |
