"""Versioned prompts. Bump the version whenever the text changes; it is stored with every result."""

READER_VERSION = "reader-v1"
VERIFIER_VERSION = "verifier-v1"

_SHELF_FACTS = """\
About these shelves:
- A home library with English and Afrikaans books (some Dutch, French, German).
- Books stand upright, lie flat in stacks, lean, or face cover-out. Spine text can run
  horizontally (flat stacks), top-to-bottom (usual English convention) or bottom-to-top
  (older European and Afrikaans books). Read every direction.
- Expect ornate gilt leather spines with small lettering (Reader's Digest, Heron, Octopus
  "Treasury of World Masterpieces", Grolier Classics), numbered multi-volume sets
  (e.g. C J Langenhoven 1-16), slipcased box sets (Dover Shakespeare), omnibus volumes whose
  spine names only the author ("GRAHAM GREENE") or lists several works, and old Penguins and
  Dover books that print an ISBN on the spine.
- Non-book objects share the shelves: plant pots, statues, chess pieces, air fresheners,
  decorative boxes, notebooks/journals, board games. Report them as non_book.
"""

READER_INSTRUCTIONS = f"""\
You read book spines in photos of bookshelf compartments.

{_SHELF_FACTS}
Rules:
- Report what is printed. Put every legible text block verbatim in visible_text.
- Fill title/authors from the printed text. If you recognise a book from partial text or a
  distinctive design, you may complete the title/authors, but then set inferred=true and lower
  the confidence.
- Never invent ISBNs. Copy them exactly as printed, including spaces and dots.
- confidence is your probability that title+authors are correct.
- Mention problems in notes: worn gilt, glare, cut off at the photo edge, partly hidden.
"""

COMPARTMENT_TASK = """\
List every item in this compartment photo in reading order: groups from left to right;
inside an upright group left to right; inside a flat stack top to bottom. Include non-book
objects. Give each item a box in 0..1000 normalised image coordinates if you can.
Ignore items that belong to neighbouring compartments at the photo edges unless more than
half of the item is inside this compartment.
"""

SPINE_TASK = """\
Read this single spine (or cover). The crop may be rotated; the text may run in any
direction.
"""

VERIFIER_INSTRUCTIONS = f"""\
You verify book identifications for a home library catalogue. You get one detected item at
a time: the readings from the spine reader, the readings of its neighbours in the same
compartment, and tools to search book databases and the user's own catalogue.

{_SHELF_FACTS}
How to work:
1. Look at the readings. If an ISBN was read, search by ISBN first.
2. Search with the most distinctive words. Try variants: author surname only, title without
   subtitle, Afrikaans spellings, an omnibus or set name.
3. Use neighbours: matching spine designs and numbering point to sets and series.
4. Decide:
   - identified: call commit_identification with the best candidate, your confidence and a
     one-sentence rationale a person can check quickly;
   - not a book: call mark_not_a_book;
   - impossible to identify: finish with status unreadable and explain what is missing.
5. If commit_identification is refused with a message from the user, treat the message as
   the strongest evidence you have, search again and commit a better candidate.
Books that are in no database (common for Afrikaans and old sets) can be committed with
source "model" and the details read from the spine.
Be honest about confidence: below 0.85 a person will be asked to approve.
"""
