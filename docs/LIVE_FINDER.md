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

## How it is going to work (decided)

The owner's decision, 28 December 2026:

> Recognize the bookshelf bounds, then highlight based on the already known coordinates

So the camera looks for the **bookcase**, not for the book. The app knows the front of each bookcase in millimetres, with its
shelves and the box of every book on it. Once it sees where the edges of the bookcase lie in the picture, it knows where each
book lies in the picture too, and marks the one that is looked for, also when that is too thin or shiny to recognise.

## Open questions

The approach is decided; how to do it is not. The first three decide whether it works on the phone, so they come first.

1. **Finding the bounds.** How are the edges found: from the outer edges of the bookcase alone, from its shelves as well, or by
   holding the picture against a flat picture of the whole bookcase? The built-in one runs into the wall and the black one has
   a dark edge, so the outer edge may not always show.
2. **Is the phone fast enough?** Can it do that by itself, several times a second, inside the page, and follow the movement in
   between? What does it weigh as a download, and does it work on both phones?
3. **Does the live picture open on the phone?** Inside claude.ai's app and in the browser, and what if it is refused there?
4. **Which bookcase is it?** There are two. Does the app tell them apart by their shape, or take the one where the book stands?
5. **Closer by.** When only a part of the bookcase is in the picture, there are no outer bounds left. Do the shelves and the
   spines around it take over?
6. **How exact is it?** With a whole bookcase in the picture (2.41 by 2.30 metres, or 1.97 by 3.19), a millimetre is about 0.6
   to 0.7 of a pixel at 2560 × 1440. A usual spine is then 20 pixels wide, and the 122 books thinner than 15 millimetres are
   under 10. A mark that is off by one centimetre points at the neighbour. When does it mark the book, and when the piece of
   shelf round it?
7. **Books that moved** since the photos. The known place is all that this way goes by, so a book that was put back somewhere
   else gets marked where it isn't. Taking one out shifts its neighbours. How does it notice, and how are the places kept true?
8. **Second copies.** 76 titles have more than one copy. Mark them all, or the nearest one?
9. **Looking from the side.** The spines don't lie in one flat plane, so how far to the side does the mark still sit right?
10. **What stays of the photo?** A bookcase that the app doesn't know, or a pile, can't be found in this way. The reading of a
    photo for "do I have this?" is another feature and isn't part of this request.
