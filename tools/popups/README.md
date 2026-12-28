# Are the pop-ups good enough?

Draws every pop-up with the app's own code, as a phone of 384 points wide shows it, and checks what it shows and what it
says. What is good enough, and why, is in [RUBRIC.md](RUBRIC.md); what came out for the pop-ups in the app is in
[results.json](results.json), and the claims of 20 of them looked up one by one in [fact-check-20.json](fact-check-20.json).

```sh
npm install && npm run bundle        # the drawing library, and the app's scissors and stage
python ask.py ../../library/live/data/library.json ../../library/base/data/popups.json ../../library/live/data out/all.json
node plant.mjs out/all.json ../../library/live/data/library.json out/planted.json out/key.json
./run.sh out/planted.json out/planted && ./run.sh out/all.json out/all        # about 3 seconds a book
node check.mjs out/all.json out/all ../../library/live/data/library.json out/all.check.json
node check.mjs out/planted.json out/planted ../../library/live/data/library.json out/planted.check.json out/key.json
python batch.py ../../library/live/data/library.json out                      # deals them out to readers
node score.mjs out ../../library/live/data/library.json results.json
```

| | |
|---|---|
| `entry.ts`, `screen.mjs`, `picture.mjs`, `run.mjs`, `run.sh` | Draw. `gl` gives three.js a screen without a browser. A second pass gives every part a colour of its own: that tells how much of it is hidden, how large it is and how well it stands out, by day and by night |
| `words.mjs`, `look.mjs`, `check.mjs` | What a script decides, about the words and about the drawing |
| `reader.md`, `batch.py` | What a reader is told, and what they get. A reader never made what they read. Spoiled pop-ups are among them, under names that give nothing away |
| `plant.mjs` | 32 faults made on purpose: invented events, endings given away, blurb talk, misspelt names, another scene, another face, another place, floating, cut off, hidden, too small |
| `score.mjs` | Adds it all up, and says which of the 32 were found |
| `check.test.mjs` | `npm test`: the faults that are in the words alone, without drawing |

On 27 December 2026 all 32 were found: 17 by the script, 30 by the readers.

In `results.json` the scores for the pictures of the 383 older pop-ups are those of that evening, moved by what a second
reader saw in a blind comparison of each before and after things got their real size: 164 have nothing under a 4, against
149 before. `byEye` marks the 115 that keep the arrangement they had, because they had lost something. `wave` marks the
ones that were made after the check was there; those only come in with nothing under a 4. `mended` marks the older ones that
were held against a synopsis on 28 December, mended, and read again by somebody who hadn't seen them. The scores are from after that.
