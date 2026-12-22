# How big the bookcases are

Nobody has held a tape measure against the two bookcases yet. The sizes the app works with are
estimates, worked out from books whose height is known. They stay estimates until somebody measures;
[one measurement per bookcase](#replace-the-estimate-with-a-tape-measure) replaces them.

| | Black bookcase (blue room) | Built-in bookcase (loft) |
|---|---|---|
| Size in use, width x height x depth | 2410 x 2297 x 278 mm | 1969 x 3192 x 306 mm |
| First estimate | 2518 x 2400 x 290 mm | 2122 x 3440 x 330 mm |
| Correction factor from the books | 0.9568 ± 0.0023 | 0.9284 ± 0.0033 |
| Factor in the house file | 0.957 ± 0.004 | 0.928 ± 0.01 |
| So the width is likely within | 1 cm | 2 cm |
| Books it rests on | 17, on three shelves | 3, on one shelf |

The house file is [`datasets/house/house.json`](../datasets/house/house.json). It holds the rounded
factors with a wider margin, and that is the margin to count on: the ± of the calculation only says
how well these few books agree with each other. The loft is the less certain of the two.

The depth can't be seen in a photo from the front. It is a guess that was scaled along, and only the
3D view uses it.

## Why it matters

Positions are stored in millimetres on the front of the bookcase. Where a book stands follows from
the photo, whatever the scale; how tall and thick it is does not. True sizes make the 3D rooms and
the books in them right, make sorting by height mean something, and let the app compare a spine with
the size of a known edition later on.

## How the sizes were found

**A photo gives proportions, never size.** The four corners of a bookcase in the wide photo tell
where the camera stood and how width relates to height. That gave the outlines in the house file.
Their overall size was a guess, and it turned out 4% and 7% too large.

**A book of a known edition is a ruler.** Publishers and booksellers state the height of a paperback
to the millimetre. So the question became: by which factor must the whole bookcase shrink, for these
books to come out at their published height?

**Perspective had to be taken out first.** Books stand a few centimetres behind the front edge, so
the camera sees them smaller than something of the same size at the front edge. The wide photo of
the black bookcase was taken from about 2.9 metres away, where 8 centimetres already make a
difference of almost 3%. The close-up photos settle how far back the books stand, because they also
show the front edges of the opening and the foot of the stack.

So everything was solved together, per bookcase, by least squares:

- one lens for the phone and one scale for the bookcase;
- the position of the camera for the wide photo and for each close-up;
- how far behind the front edge the lying and the standing books are;
- the two ends of every known spine, found to a fraction of a pixel.

The outcome is the factor in the table and its margin. The paperbacks in the stack on the fifth
shelf of the right section, for example, turned out to lie 7 to 8.5 cm behind the front edge.

### The check

With the factor applied, the books measure this much in the wide photo. None is off by more than 1.4
mm.

| Book | Published | In the photo |
|---|---|---|
| **Black bookcase** | | |
| The Lovely Bones (Picador) | 196 mm | 197.0 mm |
| Q & A (Black Swan) | 198 mm | 197.6 mm |
| The Book Thief (Black Swan) | 198 mm | 196.6 mm |
| F. R. Leavis: A Life in Criticism (Penguin) | 198 mm | 196.8 mm |
| The Chosen (Penguin) | 198 mm | 198.4 mm |
| The Ingenious Edgar Jones (Headline Review) | 198 mm | 197.0 mm |
| The Kalahari Typing School for Men (Abacus) | 196 mm | 196.8 mm |
| The Last Wish (Gollancz) | 198 mm | 198.6 mm |
| Hamlet (Dover Thrift) | 209.6 mm | 209.3 mm |
| 3 Willows (Delacorte) | 216.7 mm | 217.5 mm |
| **Built-in bookcase** | | |
| Jules Verne: Seven Novels (Barnes & Noble) | 241 mm | 240.8 mm |
| The Count of Monte Cristo (Barnes & Noble) | 240 mm | 239.2 mm |
| The Lord of the Rings, illustrated by Alan Lee | 254 mm | 253.9 mm |

Seven more books on the same shelves of the black bookcase were only measured in the close-ups:
three Collins Classics, two other Dover Thrift editions, Fight Club and Ender's Game.

A second check doesn't depend on any single title. In the wide photo of the black bookcase the
heights of all 552 books pile up at the usual formats (178, 198, 210, 216, 234 mm) when they are
stretched by 1.6%. For books that stand about 65 mm behind the front edge 2.3% is expected, so the
two agree to within 1%. The same check is no use in the loft. It points about 5% lower there, but
most of those books are leather-bound sets that follow no standard format. It is one more reason to
measure the loft first.

### Where the published heights come from

| Books | Height | Source |
|---|---|---|
| The Kalahari Typing School for Men, Abacus | 196 mm | [waterstones.com](https://www.waterstones.com/book/9780349117041) |
| The Lovely Bones, Picador | 196 mm | [theportobellobookshop.com](https://theportobellobookshop.com/9780330485388) |
| The Book Thief, Black Swan | 198 mm | [strangebooks.co.uk](https://www.strangebooks.co.uk/book/markus-zusak/the-book-thief/xoOB3zxM/) |
| Dover Thrift editions, looked up for Macbeth in the same series | 8.25 to 8.26 inch (209.6 to 209.8 mm) | [christianbook.com](https://www.christianbook.com/macbeth/9780486278025/pd/78026), [biblio.co.nz](https://biblio.co.nz/0486278026) |
| Collins Classics, looked up for The Scarlet Letter | 178 mm | [angusrobertson.com.au](https://www.angusrobertson.com.au/books/the-scarlet-letter-nathaniel-hawthorne/p/9780007350926) |
| 3 Willows, Delacorte | 8.53 inch (216.7 mm) | [biblio.com](https://www.biblio.com/0385736762) |
| Jules Verne: Seven Novels, Barnes & Noble leatherbound | 241 mm | [qbd.com.au](https://www.qbd.com.au/sterling-leatherbound-classics-jules-verne-seven-novels/jules-verne/9781435122956) |
| The Count of Monte Cristo, Barnes & Noble leatherbound | 239 to 241 mm | [barnesandnoble.com](https://www.barnesandnoble.com/w/the-count-of-monte-cristo/alexandre-dumas/1106658788), [foyles.co.uk](https://www.foyles.co.uk/book/9781435132115) |
| The Lord of the Rings, illustrated by Alan Lee | 254 mm | [blackwells.co.uk](https://blackwells.co.uk/bookshop/product/The-Lord-of-the-Rings-by-J-R-R-Tolkien-Alan-Lee/9780261102309) |

The other paperbacks were taken at 198 mm, the usual height of a British B-format paperback, without
a page of their own. A trimmed book can differ a millimetre or two from what the shop says; that is
in the margins.

## How the app applies it

The factor isn't calculated by the app. The calculation above was done once, outside this
repository, and its result is in the house file under `calibration`.

`uv run shelf seed` loads the house file at the first estimate, reads all photos, and then calls
`calibrate_house` ([`services/house.py`](../backend/src/shelf/services/house.py)). That multiplies
the bookcase by its factor through `resize_unit`: width, height, depth, outline, the thickness of
the boards, every shelf, every book on it, and the link between each photo and the bookcase. Nothing
moves with respect to anything else, and the 3D room is fitted to the new size. The bookcase is
marked `measured: "books"`, and its page in the app says "Worked out from books of known size."

A bookcase added in the app goes another way. Its proportions come from the four corners in the
photo and its size from the width that was typed in. Without a width the app assumes 33 cm per shelf
and says "Guessed from the photo; measure the width to make every size right."

## Replace the estimate with a tape measure

One number per bookcase is enough: the outside width.

1. In the app: Library, then the bookcase under Places, then the line with its size under "About
   this place".
2. Measure from outside edge to outside edge, at the front. For the built-in bookcase do that below
   the slope of the roof, where it has its full width.
3. Type the width in centimetres and save.

The app sends this as the change `measure_unit`
([`services/ops.py`](../backend/src/shelf/services/ops.py)). It divides the new width by the width
it had, scales everything by that factor with the same `resize_unit`, and marks the bookcase
`measured: "tape"`. The page then says "Measured with a tape." The estimate is replaced, not
averaged with it, and measuring again simply replaces it again.

What to expect: about 241 cm for the black bookcase and 197 cm for the built-in one. More than 1 cm
off for the first or 2 cm for the second would be a surprise, so measure twice before believing it.

**If the tape can't reach the outside edges** of the built-in bookcase, measure the inside of its
third shelf from the top in the right section. That should be 90 cm. Multiply by 2.1875 and enter
the result (90.0 cm gives 196.9 cm).

**Measure the height too, as a check.** The app has no field for it, because the height follows from
the photo: it should be 0.953 times the width for the black bookcase and 1.621 times for the
built-in one. If it is clearly different, the corners in the photo were marked in the wrong place.

**For a library that is ever built anew from the photos**, put the measurement in the house file as
well: `scale` becomes the measured width divided by `width_mm` there (2518 or 2122).
