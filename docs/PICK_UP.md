# Picking this up again

Where things stood on 29 December 2026, for whoever goes on: the owner, or somebody helping in a new session. Everything that was made is in this repository.

## How it stands

- **The app works, as a preview** on claude.ai: a private page of the owner called "Shelf". 857 books, 767 titles, in two bookcases. What is live is
  what `main` holds; the build number is under Settings.
- **The five genre rooms are finished**: fantasy, Afrikaans, old classics, thriller, adventure.
- **537 pop-up books** are in. 133 titles are still ticked open in [POPUP_WAVES](POPUP_WAVES.md).
- **The server at home was down**, so the server version has only run in tests and on a borrowed machine.

## Begin

On a new computer, or in a new cloud session with this repository:

```sh
cd app && npm ci && npx tsc -b --noEmit
npx vitest run --exclude 'src/popup/**'          # two minutes; with the pop-ups it takes much longer
bash ../tools/app/build.sh                        # the preview, with the library
```

For the server and the browser tests PostgreSQL has to run first: [README](../README.md#run-it-for-development). Looking at the app and updating
the preview: [tools/app](../tools/app/README.md).

## What is left, in this order

1. **The owner looks at it on the phone.** Never tried on a real one: how smoothly the books fly into a room, whether the dark flash before it is
   really gone, the live finder from three metres and by lamplight, and a screen reader.
2. **Pop-ups, waves 9 to 13**, and what is open in the earlier ones. How: [tools/popups](../tools/popups/README.md) and the briefs in `tools/popups/work/briefs`.
   A wave needs three makers, readers who haven't seen the making, and a round of mending; it is the most expensive work here. `collect.py`, then `wave.py`.
   Left out on purpose until somebody has read them: Magersfontein, Siener in die Suburbs, Faan se Stasie. Smaartie is skeel and Thirteen Cents get none.
3. **The move to the server**: [HANDOVER](HANDOVER.md). **One thing has to be built first:** the server can't read the library of 27 December. Its
   backup knows only the books from before that. It has to learn to take `library/live/data` in ([GAPS](GAPS.md), 27). The chats are kept
   with the account in the preview, but only on the phone in the server version.
4. **Better voices.** The ones that are there are placeholders, the owner said. How they are made: [VOICES](VOICES.md).
5. **The other gaps** in [GAPS](GAPS.md): series, sets in volumes, double titles, slips for the new books.
6. **Small things in the rooms**: the right-hand window of old classics is a little bright, its rain is painted and doesn't move, and the right end of the
   bookcase in adventure falls just outside the first view.
7. **Clearing up**: `wanted` in `app/src/lib/looking.ts`, `api.lens`, `app/src/demo/lens.ts` and the styles `.pointer` and `.way` are left from the old lens.

## What is not in here, and where it is

| | Where |
|---|---|
| What the owner rated, read, lent and chatted | With their account, in the database of the preview |
| Keys: OpenRouter, Pitwall's search | With the owner. Never in this repository, which everybody can read |
| Photos that show the rooms of the house | With the owner. They stay out of here and out of the app |
| The older server library from before 27 December, with its photos | Only on the computer where it was made. The newer library replaces it |
| The librarians' own voices (60 MB) | In the preview. `app/scripts/own-voice.py` makes them again |
| Blender models, 1.2 GB, and the raw light of the rooms | `python library.py restore` fetches the models; the light has to be rendered again. See [twin/genres](../twin/genres/README.md) |

## Branches

`main` is everything that counts. The others are there so that nothing is lost:

| | |
|---|---|
| `wip/story-so-far` | "Where was I?": who is who and what happened up to your page. Held back: a third of the answers about earlier volumes was wrong |
| `wip/guests-disagree` | Each librarian looks at another kind of thing in a book. Not better when read side by side, so not used |
| `archive/popups-26-december` | An older line of the pop-ups; what was good is in `main` in another form |
| `wip/new-rooms`, `wip/night`, `wip/in-progress`, `wip/faster-start`, `unnamed-books` | Older safety copies |
