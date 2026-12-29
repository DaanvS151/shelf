# Handover: the day the server lives again

From nothing to the app on both phones, with your books, photos and everything you did in the preview.

> **Not yet, on 29 December 2026.** The server doesn't know the library of 27 December: following this guide now brings back the
> books from before it. What has to be built first is in [PICK_UP](PICK_UP.md#what-is-left-in-this-order), 3.

Count on an hour and a half, most of it waiting. You don't need to know how it works. Do the steps
in this order, and go on only when you see what stands behind **You should see**. If you see something
else, stop there: nothing is lost by waiting. [When something is wrong](SERVER.md#when-something-is-wrong)
has the usual causes, and the exact text on your screen is what a helper needs.

> **Leave the drives as they are.** Shelf needs one folder. Nothing in this guide initialises, formats
> or partitions a drive, and Windows doesn't have to be installed again.
>
> - If Windows asks to **initialise** or **format** a disk, press **Cancel**. The data is often still there.
> - If Docker Desktop is on the computer already, keep it. Don't uninstall it, and don't press
>   **Clean / Purge data** or **Reset to factory defaults**: that destroys what other programs keep in it.

Commands go into **PowerShell**: press the Windows key, type `powershell`, press Enter. Copy one line at
a time, paste it with a right click, press Enter, and wait until it asks for the next one.

1. [Get the file with your library](#1-get-the-file-with-your-library)
2. [Look at the computer](#2-look-at-the-computer)
3. [Fetch the code](#3-fetch-the-code)
4. [Fill in the settings](#4-fill-in-the-settings)
5. [Start it](#5-start-it)
6. [Put your library in](#6-put-your-library-in)
7. [Bring what you did in the preview](#7-bring-what-you-did-in-the-preview)
8. [Check the model](#8-check-the-model)
9. [Give it an address](#9-give-it-an-address)
10. [Sign in the phones](#10-sign-in-the-phones)
11. [Try it](#11-try-it)
12. [Look again the next morning](#12-look-again-the-next-morning)

## 1. Get the file with your library

Do this on the day itself. First open the preview once more on every phone that used it, with a
connection, and leave it open for a minute, so that it can save the last things. From then on change
nothing in it.

Then ask in the conversation where the preview was made:

> Make `move.zip` for the move to my server, as `docs/HANDOVER.md` says under *For whoever helps*.

You get one file, `move.zip`. It is private, because it holds your photos and notes. Save it on the server,
in the folder Downloads.

**You should see** when you open it: `shelf.zip`, which is the library with its pictures, and a folder
`preview`, which is what you changed there.

## 2. Look at the computer

- Windows 10 starts, and `winver` says version 22H2.
- There is about 15 GB free on the drive with Windows.
- Settings, System, Power & sleep: sleep is on **Never**.

You need three programs. What is there already can stay.

| | How to see that it is there | Otherwise |
|---|---|---|
| Docker Desktop, 4.27 or newer | `docker version` shows a part **Client** and a part **Server** | [Installing](SERVER.md#1-install) |
| Git | `git --version` shows a number | [Installing](SERVER.md#1-install) |
| Tailscale | An icon beside the clock, and it says **Connected** | [Installing](SERVER.md#1-install) |

Is there a Client but no Server? Then start Docker Desktop, and wait until it says that it is running.

## 3. Fetch the code

```powershell
git clone https://github.com/DaanvS151/shelf.git C:\Shelf
cd C:\Shelf\infra
dir
```

If the repository is private, Git opens a window to sign in to GitHub.

**You should see** `docker-compose.yml` in the list, and `.env.example`.

From here on every command is for this folder. In a new window, type `cd C:\Shelf\infra` first.

## 4. Fill in the settings

```powershell
Copy-Item .env.example .env
notepad .env
```

Notepad opens. Every line is explained there; change these, save, and close it:

| Line | What to put behind the `=` |
|---|---|
| `POSTGRES_PASSWORD` | Any long row of letters and digits. You never have to type it again, but don't change it later |
| `TZ` | Your time zone, such as `Europe/London` |
| `BACKUP_FOLDER` | A folder on another drive that is always connected, such as `D:/Shelf backups`, with that slash. The folder is made; the rest of the drive stays as it is. No other drive? Leave the line as it is |
| `LOCAL_MODEL` | The name of your model. Start Strata and open `http://localhost:8080/v1/models` in a browser: it is the text behind `"id"` |
| `OPENROUTER_API_KEY` | Leave it empty, and no photo or question leaves the house. With a key a cloud model steps in when yours doesn't answer; that costs money. You can add it later |
| `WEB_SEARCH_URL`, `WEB_SEARCH_TOKEN` | Leave them empty for now. With them the librarians can look up a book they don't know; [how](#later-the-web-for-the-librarians) |

```powershell
docker compose config --quiet
```

**You should see** nothing at all. If it says `fill it in, in the file .env`, the password is missing.

## 5. Start it

```powershell
docker compose up -d --build
```

The first time this takes ten minutes or more, with a lot of text. Then:

```powershell
docker compose ps
```

**You should see** three lines: `db` and `app` say `healthy` (wait two minutes if they don't yet), and
`backup` says `starting`, which is right until its first backup. In a browser on the server,
`http://localhost:8000` shows a page of Shelf that asks for a link. That comes in step 10.

## 6. Put your library in

This unpacks the file into the backup folder. If you chose another folder in step 4, put that in the
place of `"C:\Shelf\infra\backups"`, with the quotes: `"D:\Shelf backups"`.

```powershell
Expand-Archive "$HOME\Downloads\move.zip" "C:\Shelf\infra\backups" -Force
docker compose stop app
docker compose exec backup shelf restore /backups/shelf.zip
docker compose start app
```

Type `/backups/` as it stands here, wherever your folder is.

**You should see** a sentence such as `339 books and 2782 pictures are back, as they were on 23 December
2026 at 19:29`. If it begins with `Nothing has changed`, the reason is behind it, and nothing is broken.

For the next ten minutes the computer is busy with the spines for the 3D rooms. You can go on.

## 7. Bring what you did in the preview

First only a look, which changes nothing:

```powershell
docker compose exec backup shelf bring /backups/preview --try
```

**You should see** `Would come along:` with a list, such as `7 books read, rated or written about`,
`2 books lent out`, `2 things the librarians know`. Under `Left as it is:` stands what doesn't come along,
and why. One line there is normal: `The talk that was going on, and small choices`.

If the list looks right, do it:

```powershell
docker compose exec backup shelf bring /backups/preview
```

**You should see** the same list, now under `Came along:`. Do it once more, and it says `There is nothing
new to bring`: twice does no harm.

| Comes along | Stays behind |
|---|---|
| What you read, are reading or want to read, with dates, stars and notes | How the app looks, and which librarian you chose |
| Loans, and what was taken out, moved, removed or missing | The talk that was going on. A talk you kept in a book does come along |
| Books you added, and the names you gave to spines, ornaments, rooms and bookcases | Voices that were fetched to the phone |
| Scans, with their history; photos that weren't read yet are read here within twenty minutes | A game of chess |
| The wish list, slips in books, what was looked up with the lens | The log of problems |
| What the librarians know about you, and what you are called | |

Did somebody else use the preview too, on their own account? Their folder is brought after step 10, when
they are in the library: `docker compose exec backup shelf bring /backups/preview-ann --person "Ann"`.

## 8. Check the model

```powershell
docker compose exec app shelf models check
```

**You should see** `UP` in front of `local`, with the name you filled in. `n/a` in front of `muse-ember` is
normal. If it says `DOWN`, start Strata; [more](SERVER.md#the-local-model). You can go on without it: only
reading photos and the librarians wait for it.

## 9. Give it an address

Phones only allow the camera on an address with https. Tailscale gives one, for your own devices only.
Do [the few settings](SERVER.md#5-give-it-an-address-with-tailscale) first, once. Then open PowerShell **as
administrator** (right click on it in the start menu):

```powershell
tailscale serve status
tailscale serve --bg 8000
```

**You should see** `No serve config` after the first. If it shows an address instead, another program uses
it: [then this](SERVER.md#5-give-it-an-address-with-tailscale). The second prints your address, like
`https://machine.your-tailnet.ts.net`. Open it in a browser on the server: the page that asks for a link again.

Never use `tailscale funnel`, and open no port in the router. That would put your library on the internet.

## 10. Sign in the phones

Switch on Tailscale on your phone. On the server, back in `C:\Shelf\infra`, with your own address:

```powershell
docker compose exec app shelf link --address https://machine.your-tailnet.ts.net
```

**You should see** a square code. Scan it with the camera of the phone, open the link in Chrome, and press
**Open the library**. Your books are there. Then, in the menu with three dots: **Add to home screen**.

The code works once, for a day. For the second phone, that person installs Tailscale and you
[let them in](SERVER.md#6-sign-in-both-phones); only this machine is enough. Then on your own phone:
**More**, **People and phones**, **Invite somebody**.

Remove the old icon of the preview from the home screen, so that nobody goes on in the wrong one.

## 11. Try it

| Do this on a phone | It works when |
|---|---|
| Open **More** | The number of titles is right, and it says your name |
| Home, **My lists**, **Lent out and away**; Settings, **What they know about you** | They hold what you did in the preview |
| Search for a book and open its page | You see its spine and its shelf |
| Open a room in 3D | The books stand in it |
| Photograph one shelf and press **Done** | The spines get outlines, and names. The first photo can take minutes |
| Ask the librarian something | An answer about your own books |
| Switch on flight mode, and search | Search still works. Switch it off again |

## 12. Look again the next morning

**You should see** a file in the backup folder that begins with `nightly-`, with last night's date. And
`docker compose ps` says `healthy` three times.

[Try that backup once](SERVER.md#backups), next to the real library. When that works, delete `move.zip`, and
in the backup folder `shelf.zip` and `preview`. Leave the preview on claude.ai for a week or two, until you
are sure that you miss nothing.

Then comes [the evening with the phone](CAPTURE_GUIDE.md), which gives the books their names.

## Later: the web for the librarians

The librarians search the web through the search router of Pitwall. That one only listens on its own machine
now, so this comes first, in Pitwall:

1. A way in over Tailscale to port 8091 of that machine: `tailscale serve`, or a bind on its address in the
   tailnet.
2. A grant in Pitwall's policy, for this server and that port only.
3. A shorter wait for each provider in `router.py`: 5 or 6 seconds instead of 20. Shelf gives up after 12, and
   Keenable wouldn't get its turn when Exa is slow.

Then put its address behind `WEB_SEARCH_URL` in `.env`, such as `http://search-host:8091`, and its token
(`router_token`) behind `WEB_SEARCH_TOKEN`. After `docker compose up -d`, `docker compose exec app shelf models
check` should say `UP` in front of `web search`. Until then everything works, and a librarian who doesn't know
a book says so. Both repositories can be read by everybody: the address and the token belong in `.env` only.

## What to decide

- **The cloud, or not:** the key in step 4.
- **The name of the machine** in Tailscale. It ends up in a public list, so change it before step 9 if it
  says too much.
- **Whether the repository stays public.** It holds ten photos of your bookcases, in `datasets/samples`,
  and older versions keep them after they are deleted. Making the repository private hides them all at once.

## For whoever helps

`move.zip` holds `shelf.zip` and a folder `preview`. Make it in an empty folder outside the repository,
give it to the owner, and delete your copy.

**`shelf.zip`** is the library that the last preview was made from, or a newer one. Where it is now, in the
folder `backend`, with the settings that the app has there: `uv run shelf backup shelf.zip`. After that,
change nothing there: a backup replaces a library, it can't be added to one.

**`preview`** holds what the database of that page has for this person, fetched with the tools that read
the database of an artifact:

1. The collection `data/users/<id>`, and under it the lists `lists/looks` and `lists/look-photos`. Save each as
   a JSON Lines file, one document on a line with its `id` and `data`, as the tool gives them. Go on until
   there is no next page. A document that is marked as too large comes without its data: fetch it by
   itself, and save only the data as `NAME.json`.
2. `data/library.json` from the files of that same page. It says how the library was when the preview began,
   so that nothing newer is overwritten.
3. Try it, on a copy of the library: `uv run shelf bring preview --try`. If a document is missing or damaged
   it says which, and changes nothing.

The rules let everybody read only their own documents, so a second person asks for theirs from their own
account. Make a folder for each, such as `preview-ann`, and use `--person`.

It can be done again later, with newly fetched documents: only what is new comes along. What was changed at
home since stays as it is, and is listed with the reason.

## What was tried, and what wasn't

Tried on 24 December 2026, on a Linux computer with Docker: steps 4 to 8 and 10 from nothing, with a real
library of 339 books from an older version, made-up changes of each kind that a script made in the preview
itself, and a stand-in for the model. The library was compared with what the preview showed, and opened
in a browser, where the librarian answered. Steps 6 and 7 were also done, without Docker, with a library
that had changes of an earlier preview in it already. Also a backup afterwards, putting it back, and trying one next to
the real library.

**Not tried,** because the server was down: Windows itself, with Docker Desktop, PowerShell and Notepad;
Tailscale with these phones; your model with real photos; and a cloud key. The images were built behind a
proxy, with its certificate added. The voice server wasn't built again.

**Before the app is ever sold or published,** the characters from novels under copyright have to come
out. The [README](../README.md#before-this-is-ever-sold) says where they are.
