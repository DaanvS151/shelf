# The capture guide as a checklist

`index.html` is the short version of [CAPTURE_GUIDE](../CAPTURE_GUIDE.md) for on the phone: both
bookcases as a drawing, with the number of books that still need a name on every shelf. Tap a shelf
when you have its photo. Around it stands the rest of the evening, in order: getting ready, sizes to
fill in, the film of each room, and the ornaments. The page is one file that needs nothing else, so send it to the phone and
open it in a browser. It keeps the ticks and the sizes by itself: in the browser, or with your account when the
page is opened on claude.ai. If neither is possible, it says so at the bottom.

It is meant for as long as the app doesn't run at home. After that, the Scan screen in the app shows
the same drawing with the numbers of that moment.

## Make it again

The numbers are from 22 December 2026. To count again, in this folder:

```sh
psql postgresql://shelf:shelf@localhost:5432/shelf -At -f count.sql > unread.json
python3 build.py
```

| | |
|---|---|
| `count.sql` | Asks the database how many books per shelf have no name; only reads |
| `unread.json` | The answer |
| `template.html` | The text, the look and the drawing |
| `build.py` | Puts the layout of the bookcases ([`house.json`](../../datasets/house/house.json)) and the numbers in the template |
