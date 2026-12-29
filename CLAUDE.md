# Shelf

A home library app. Start with [docs/PICK_UP.md](docs/PICK_UP.md): how it stands, how to run it, what is next. How it is built:
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); why: [docs/DECISIONS.md](docs/DECISIONS.md).

## How the owner wants to work

- Report briefly, in plain words: what was wrong, what is done, what is next. Say honestly what wasn't tried. Say "updated" the app.
- Small changes go out as soon as they are ready. Don't make anybody wait for a big round.
- The owner uses an Android phone, dark, mostly inside the Claude app (384 px wide, 600 to 680 high). Test there, as a person would: every way in, with real
  loading times. Anything that moves is looked at frame by frame **in real time**, not only stepped (`tools/app/live.mjs`).
- Screens are calm and uncrowded. Every feature is easy to find, never in a menu behind a menu. Nothing is used twice out of laziness. Things that repeat get old fast.
- The scan feature must never fail. The librarians always know what somebody is looking at.
- One place for all chats with the librarians.
- The real walls and layout of the rooms stay as they are.

## Writing

- British spelling, short and plain, also in comments. No clever lines, nothing that sounds like a machine. Everything a character says follows [docs/VOICES.md](docs/VOICES.md).
- Sam, one of the librarians, is they/them.

## Rules

- **This repository is public.** No keys, no addresses of the home network, no names of people, no photos that show the rooms of the house.
- No names of AI models in code, commits or files other than settings that need them.
- OpenRouter costs the owner money: Muse Ember 1.1 only, unless they say otherwise. Characters and their tests run on the cheapest Claude model in the preview.
- Nothing hardcoded for these two bookcases: positions and names are data. Never overwrite `app/public/rooms/<room>/room.json` by hand.
- Models and pictures from outside: CC0 or CC-BY with the maker named in `docs/CREDITS.md` and `app/public/licences`.
- Don't fill `library/live/data` with `shelf preview`: see [tools/app](tools/app/README.md).
- Pitwall, the owner's other project, is read only from here.

## Checks before a commit

`npx tsc -b --noEmit`, `npx tsc -p e2e --noEmit` and `npx vitest run --exclude 'src/popup/**'` in `app`; with pop-ups touched also `src/popup`.
In `backend`: `uv run ruff check`, `uv run pytest` (ten minutes, needs PostgreSQL). The browser tests and pytest share a database: not at the same time.
