# Drawing something new for the pop-ups

The app cuts everything from fixed lists. This is how something is added.

## A thing (an animal, a ship, a machine)

1. Draw it as an svg of flat colours, painted from the back to the front, in `app/scripts/popup-things/<the word with - for a space>.svg`.
   No strokes, no gradients: only filled shapes. `pen.py` here helps: `sm("x,y x,y ...")` is a smooth closed shape through these
   points, `pg` one with corners, `R("x,y ...", wide, end)` a strip along a line, `C(x, y, r, q)` a circle, `B(x, y, w, h)` a box,
   `use("tree", "translate(..) scale(..)", {"#old": "#new"})` puts an existing drawing inside, `write(name, wide, high, ("#rrggbb", shape,
   shape), ...)` saves. `wave1.py` is a file full of examples. Look at a few of the existing svgs of the same kind before you
   start (cat, wolf, bear, tall-ship): 4 to 9 colours, big calm shapes, a darker one for what lies behind, a lighter one where the
   light falls, few small details. It is shown some 40 to 150 pixels high, so what counts is the outline.
2. A row in `app/scripts/popup-kit.txt`: `word | how high next to a grown-up in front | other, words | real <metres> close lit air water far`.
   `real` is its true height. Not a word that another row has already.
3. `tools/popups/draw/kit.sh "word" sheet.jpg` cuts it and makes a sheet. Look at the sheet.

## A place

A function that makes layers of paper from the back to the front, in `app/src/popup/places/`. `tales.ts` has twenty of them:
rooms by `room('when it fits', (k) => ({ layers, ground, rows, fire }))`, places outside by `outside({...})` or as a `Place` with
`Pile`s. Take the nearest one as a start. The first argument says when to use it, for whoever writes the recipes. Rules: nothing
wider than 0.97 or higher than 1.5, the middle stays free for people, it has to work by day and by night (`mood.dark`, `lit`,
`fire`), the light and colours differ from the places there are, and it is recognised at a glance at 400 pixels wide. No words
written on anything.

## People: `app/src/popup/figure/`

Looks, hats, things to hold and poses. Find one that is close (grep its word) and follow it through all the files it is named in.

## Then

`npx vitest run src/popup/popup.test.ts -t "server chooses" -u` in `app/` writes the new words to the server's list,
`npm run bundle` in `tools/popups/` takes them along, `tools/popups/try.sh recipes.json folder` draws a scene with them. For a new
place also `npx vitest run src/popup/popup.test.ts -t "<its name>: at"`, and `npx tsc -p tsconfig.app.json --noEmit`.
