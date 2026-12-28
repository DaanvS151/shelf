# Find it on the shelf, live

Status: **asked for, not built** (28 December 2026). This replaces the finder that the app has now.

## What was asked

In the owner's words:

> The find it on the shelf feature is useless. Needs a complete rebuild. I need to be able to point the camera at the
> entire bookshelf and the book I'm looking for needs to be highlighted live in the viewport, not via taking a picture first

So:

1. The camera can be pointed at **the entire bookshelf**, not at one shelf from close by.
2. The book that is looked for is **highlighted in the live picture** of the camera.
3. **No photo is taken first**: no shutter button, no still picture, no waiting for an answer about one.
4. It is a **complete rebuild** of the feature, not a change to the one there is.

## What it does now, and why that falls short

From `app/src/screens/LensScreen.tsx`, `lib/finding.ts` and `demo/lens.ts`:

1. "Find it" on the page of a book opens the lens with that book to look for (`/lens?find=…`).
2. The screen says "Fill the picture with one shelf". On the live page it may not show the camera's picture at all, but only
   "Take a photo": there the app waits with its own camera until the browser says that it is allowed (`live` in
   `components/Camera.tsx`).
3. A press takes a still. It is made smaller, to 1500 pixels, and sent to Claude, which reads the titles and gives a box round
   each. The app itself says that this can take half a minute.
4. Only then the book lights up, on the still, or an arrow says which shelf to try. For another shelf it all starts again.
5. From a whole bookcase it refuses: "Come closer. I see more than one shelf" (`wholeCase`).

Each point of the request is something that this way of working can't do: it needs a still, it is slow, it wants one shelf at a
time, and nothing follows the camera when it moves.

## When it is good

The four points above are the requirement. How to test them on the owner's phone is a **suggestion**, and so are the numbers:

- Stand where one whole bookcase is in the picture and choose a book: it lights up without a tap on anything else.
- It takes about two seconds at most, and the mark stays on the book while the phone moves, without lagging or jumping.
- Try 20 books on each bookcase, among them thin ones, glossy ones, high and low ones, and books lying flat: at least 18 of the
  20 are right, and never is another book marked as if it were certain.
- When it isn't sure, it marks the piece of shelf where the book should stand, and says so.
- By day and by lamplight, for a minute on end without the phone getting hot or the picture stuttering.

## What there is already

- **Where every book stands.** 857 books in two bookcases each have a box in millimetres on the front of their bookcase
  (`items[].box`), and every bookcase has its width, height and shelves (`units`).
- **A picture of every spine**: 840 of them, cut from the photos of 27 December.
- **Photos of every shelf, and how each lies on the front of its bookcase** (`library/photos`, `library/state`, and
  `items[].photo.quad`).
- **The camera**: a live picture of up to 2560 × 1440 and the light (`components/Camera.tsx`). The live page already declares
  that it uses the camera, so that needs no new permission from the page's side. The phone still asks.

## A direction to try first (suggestion, not decided)

Recognise the **bookcase** instead of the book. The app knows the front of each bookcase in millimetres, so when it knows how
the picture lies on that front, it knows where any book is, also one that is too thin or shiny to recognise. A few frames a second
are held against a flat picture of the whole bookcase to find that position; in between, the movement of the picture is
followed. Close by, the spine itself can confirm that the book is still there.

## Open questions

These are questions, not decisions. The first two decide whether it can be done this way at all, so they come first.

1. **Is the phone fast enough?** Can it place a whole bookcase in a live picture by itself, several times a second, inside the
   page? What does that weigh as a download, and does it work on both phones?
2. **Does the live picture open on the phone?** Inside claude.ai's app and in the browser, and what if it is refused there?
3. **Is there enough to see?** With a whole bookcase in the picture (2.41 by 2.30 metres, or 1.97 by 3.19), a millimetre is about
   0.6 to 0.7 of a pixel at 2560 × 1440. A usual spine is then 20 pixels wide, and the 122 books thinner than 15 millimetres
   are under 10, so titles can't be read. Is the pattern of spines and shelves enough?
4. **Books that moved** since the photos. Taking one out shifts its neighbours, and one that was put back somewhere else isn't
   where the app thinks. How does it notice, and what does it show then?
5. **Thin and glossy spines**, gold lettering, lamplight, and books in the shade of a deep shelf.
6. **Sets that look alike, and second copies.** 76 titles have more than one copy. Mark them all, or the nearest one?
7. **Books behind or on top of others**, lying flat, or on a shelf too high to see from the front.
8. **Looking from the side.** The spines don't lie in one flat plane, so how far to the side does the mark still sit right?
9. **What stays of the photo?** A bookcase that the app doesn't know, or a pile, can't be found in this way. The reading of a
   photo for "do I have this?" is another feature and isn't part of this request.
