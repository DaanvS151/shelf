# Look at the app, and update the preview

Everything here works on the preview: the app as one page on claude.ai, without a server.

| | |
|---|---|
| `build.sh` | Builds it as the folders are now, with the library of `library/live/data` |
| `film.mjs`, `live.mjs`, `room.mjs` | The rooms of the genres on an emulated phone. The first lines of each say how |
| `phone.mjs` | What those use: that phone, with a stand-in for Claude and for the account. Use it for any other screen as well |
| `release.sh` | Builds it for good and says which files changed |

`film.mjs` needs Pillow for its Python. `live.mjs` is the one to trust for anything that flashes or jumps: `film.mjs` waits until everything is there, and
missed a black half second because of that.

## Update the preview

1. Commit. The build carries the number of the commit.
2. The page is the artifact "Shelf" of the owner. Ask for its files (`list_files`), save the answer, and note its version.
3. `VITE_ADDRESS=<address of the page> bash release.sh <that answer>`
4. `publish_files` with the lists `send` and `remove` of `send.json`, and the version as `base_version`. No more than 256 files in one go and 512 in all; it had
   508 on 28 December 2026.

`library/live/data` must be what the page has. Change it there and in `library/base/data` (`tools/popups/work/wave.py` does the latter for pop-ups; copy
`popups.json` over). After a change, `uv run pytest tests/services/test_fill.py` in `backend` says whether the
server can still take it in. **Never fill it with `shelf preview`**: that writes less than the page has.
