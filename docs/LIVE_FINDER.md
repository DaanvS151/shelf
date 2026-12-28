# Find it on the shelf, live

Status: **built** (28 December 2026), not yet tried on the owner's phone.

## What was asked

In the owner's words:

> The find it on the shelf feature is useless. Needs a complete rebuild. I need to be able to point the camera at the
> entire bookshelf and the book I'm looking for needs to be highlighted live in the viewport, not via taking a picture first

So:

1. The camera can be pointed at **the entire bookshelf**, not at one shelf from close by.
2. The book that is looked for is **highlighted in the live picture** of the camera.
3. **No photo is taken first**: no shutter button, no still picture, no waiting for an answer about one.
4. It is a **complete rebuild** of the feature, not a change to the one there is.

And, the same day, about moving:

> For example i stand 3 meters away from the shelf and point the camera at it. It identifies and highlights the book. Then I
> walk 1 meter forwards. The image has now changed but the same book still needs to be stably highlighted.

> Recognize the bookshelf bounds, then highlight based on the already known coordinates

## How it works

Everything happens on the phone. No picture leaves it, and no model is asked. The code is in `app/src/find/`, the screen is
`app/src/screens/FindScreen.tsx`.

1. **What the front looks like.** `front.ts` draws the front of each bookcase from what the app has already: the picture of
   every spine at its box in millimetres, at the angle that it leans. So it works for any bookcase, and a book that was moved is
   drawn in its new place.
2. **Recognising.** `features.ts` and `match.ts` look for small patches of the camera's picture in that drawing. Enough of them
   that agree give how the front lies in the picture (`plane.ts`), and so where every book is. The spines around it do the work,
   so the outer edges needn't be in view. It tells the two bookcases apart in the same way.
3. **Following.** `follow.ts` and `finder.ts` hold each next picture against an earlier one from the same camera and against the
   drawing. When somebody comes nearer or goes round, a newer picture takes the place of the earlier one. After a jerk it first
   looks how far the picture went as a whole and how much larger it became, and then around where the bookcase was.
4. **How certain.** The spines near the book have to agree about its place. If they do, it says "There it is", otherwise "About
   here" with the two neighbours (`work.ts`, `told.ts`).
5. **The picture.** The mark is drawn on the picture that it was worked out for (`paint.ts`), so it doesn't lag behind.

Without a camera, as in the Claude app, the screen shows a drawing of the bookcase with the book lit. A photo can be
looked at in the same way.

## What was measured

On a computer, with two photos made months earlier. Books have moved since, so these are on the hard side.

| | Black bookcase | Loft |
| --- | --- | --- |
| Mark lies on the right book | 91 % of 115 | 92 % of 40 |
| Says it is certain | 68 % | 85 % |
| Is right when it says so | 96 % | 100 % |

- Walking from three metres to one with the phone in the hand, at the speed of a phone (guessed at 2.5 times slower than the
  computer): first lit after 2.0 to 2.5 seconds, then missing in 1 of some 740 pictures. At half that speed first lit after 4 to 5
  seconds, and missing in 1 of some 105.
- In a browser with a film as its camera, walking up to 1.2 metres and back: lit after 3.3 seconds, and never off after that.
- `app/src/find/finder.test.ts` holds on to the walk.

## What it can't do yet, or isn't known

- **The owner's phone.** How fast it is there, by lamplight as well, and whether it gets warm.
- **The Claude app gives no camera to a page.** The live picture needs a browser, such as Brave or Chrome.
- **Never another book marked as certain** isn't reached: 4 % on the black bookcase. With new photos of the shelves this
  gets better by itself.
- From very far aside, or when many books on a shelf have moved since the last scan, it finds the bookcase late or says "About
  here".

## When it is good

The four points above are the requirement. How to test them on the owner's phone is a **suggestion**, and so are the numbers:

- Stand where one whole bookcase is in the picture and choose a book: it lights up without a tap on anything else.
- It takes about two seconds at most, and the mark stays on the book while the phone moves, without lagging or jumping.
- Try 20 books on each bookcase, among them thin ones, glossy ones, high and low ones, and books lying flat: at least 18 of the
  20 are right, and never is another book marked as if it were certain.
- When it isn't sure, it marks the piece of shelf where the book should stand, and says so.
- By day and by lamplight, for a minute on end without the phone getting hot or the picture stuttering.
