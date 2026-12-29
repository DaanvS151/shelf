# Shelf on the server at home

From an empty folder to both phones signed in, on Windows 10 with Docker Desktop. Count on an hour,
most of it waiting for downloads. Afterwards Shelf starts by itself and makes a backup every night.

**Moving your library and what you did in the preview to this computer?** Follow
[HANDOVER](HANDOVER.md) step by step; it sends you here for the details.

> **Leave what is on this computer alone.** Shelf needs one folder of its own, and Docker keeps the
> rest inside a file on the Windows drive. No drive has to be initialised, formatted, partitioned
> or given another letter, and Windows doesn't have to be installed again.
>
> - If Windows says "You must initialize a disk" or "You need to format the disk", press
>   **Cancel**. The data is often still there, and either of the two can destroy it.
> - If virtualisation has to be switched on in the BIOS, change that one setting. Don't touch the
>   ones for storage (AHCI, RAID), or drives may no longer be readable.

1. [Install](#1-install)
2. [Put the files in place](#2-put-the-files-in-place)
3. [Start](#3-start)
4. [Fill the library](#4-fill-the-library)
5. [Give it an address with Tailscale](#5-give-it-an-address-with-tailscale)
6. [Sign in both phones](#6-sign-in-both-phones)

Later: [updating](#updating), [backups](#backups), [the local model](#the-local-model),
[when something is wrong](#when-something-is-wrong), [what never to do](#what-never-to-do).

Commands are for PowerShell. From step 3 on, run them in the folder `C:\Shelf\infra`.

## 1. Install

| | |
|---|---|
| Windows 10, version 22H2 | `winver` shows it. Docker needs 8 GB of memory, of which Shelf takes at most 2 and its [voices](#their-own-voices) up to 1.5 more, and about 15 GB free on the Windows drive is comfortable |
| [Docker Desktop](https://www.docker.com/products/docker-desktop/), 4.27 or newer | Is it there already? Keep it, and update it from its own menu if it is older. Keep the choice for WSL 2. Then Settings, General: switch on **Start Docker Desktop when you sign in to your computer** |
| [Git](https://git-scm.com/download/win) | The standard choices are fine |
| [Tailscale](https://tailscale.com/download) | On the server and on both phones |

Two things about Windows itself:

- Docker Desktop only runs while somebody is signed in to Windows. After a restart, for example for
  an update, Shelf is back once you have signed in.
- Set sleep to **Never**, under Settings, System, Power & sleep.

Microsoft has stopped supporting Windows 10, so a later Docker Desktop may refuse to install on it.
Shelf moves to another computer with one [backup](#backups).

## 2. Put the files in place

```powershell
git clone <address of the repository> C:\Shelf
cd C:\Shelf\infra
Copy-Item .env.example .env
notepad .env
```

Every line in `.env` is explained in the file. These matter now:

| Setting | |
|---|---|
| `POSTGRES_PASSWORD` | Required. A long row of letters and digits; you never have to type it again. Choose it before the first start |
| `TZ` | Your time zone, for the time of the nightly backup and the date on a loan |
| `SHELF_PORT` | Leave it at 8000, unless `Get-NetTCPConnection -LocalPort 8000` shows that another program has it. With another number, use that one in step 5 too |
| `BACKUP_FOLDER` | Preferably a folder on another drive, such as `D:/Shelf backups`, with forward slashes. The folder is made; whatever else is on that drive stays as it is |
| `LOCAL_MODEL_URL`, `LOCAL_MODEL` | Where Strata listens and what it calls the model |
| `OPENROUTER_API_KEY` | Optional. With a key, Muse Ember steps in when the local model doesn't answer; that costs money, and the photo or question then leaves the house. Without one, photos wait for the local model |
| `WEB_SEARCH_URL`, `WEB_SEARCH_TOKEN` | Optional. A service that searches the web, for a librarian who doesn't know a book; [what it has to answer](ARCHITECTURE.md#models-and-how-to-swap-them) |

## 3. Start

```powershell
docker compose up -d --build
docker compose ps
```

The first time takes five to ten minutes or more. After that `db` and `app` should say `healthy`
within a minute or two. `backup` says `starting` until there is a library and it has made its first
backup. `http://localhost:8000` on the server now shows the welcome page.

## 4. Fill the library

### The library of this repository

```powershell
docker compose exec backup shelf fill /library
```

It takes in what is in `library/live`, the library that the preview shows, compares all of it, and says how
many books there are. It only fills an empty installation.

### Or a library made elsewhere

On the computer where it is now, in the folder `backend`, with the settings that the app has there:

```sh
uv run shelf backup shelf.zip
```

Copy `shelf.zip` to the backup folder on the server (`C:\Shelf\infra\backups`, unless you chose
another). Then, on the server:

```powershell
docker compose stop app
docker compose exec backup shelf restore /backups/shelf.zip
docker compose start app
```

It answers with the number of books and pictures. The people come along as well, and a backup of an older
version is brought up to date. What was changed in the preview comes after this:
[HANDOVER, step 7](HANDOVER.md#7-bring-what-you-did-in-the-preview). If there are books
on the server already, it refuses and changes nothing. The first ten minutes the processor is busy
with the spines for the 3D rooms; the app can be used meanwhile.

### Or start with an empty one

```powershell
docker compose exec app shelf seed /shelf/empty-house.json --name "Home" --people "Ann, Ben" --no-details
```

Use your own names; the first is the owner. Do this once. Bookcases are then added in the app, under
**Scan**.

## 5. Give it an address with Tailscale

Phones only allow the camera on an https address, and Tailscale provides one. Only devices on your
own Tailscale network can open it.

1. Sign in to Tailscale on the server. In its menu in the tray, under Preferences, switch on **Run
   unattended**.
2. In the [admin console](https://login.tailscale.com/admin/machines), open the menu of the server
   and choose **Disable key expiry**. Otherwise it drops off the network after half a year.
3. The name of the machine ends up in a public list of certificates. If it says more than you like,
   change it now, in the same menu.
4. Under **DNS**, switch on **MagicDNS** and **HTTPS Certificates**.
5. In PowerShell as administrator:

```powershell
tailscale serve status
tailscale serve --bg 8000
```

The first command shows whether another program already uses the address. If so, give Shelf a port
of its own with `tailscale serve --bg --https=8443 8000`, and put `:8443` behind the address
everywhere below.

The second prints the address, like `https://machine.your-tailnet.ts.net`. It stays after a restart.
Only that full address works, with https in front.

## 6. Sign in both phones

**The first phone, the owner's.** Switch on Tailscale on the phone, signed in to the same account.
Then on the server, with your own address:

```powershell
docker compose exec app shelf link --address https://machine.your-tailnet.ts.net
```

Scan the code with the phone, or open the link that is printed below it. Open it in Chrome, because
the browser that opens the library is the one that stays signed in. Give the phone a name and press
**Open the library**. A link works once, for 24 hours.

**The second phone.** That person needs access to your Tailscale network first: in the admin
console, under **Users**, invite them, or share only this machine with them from its menu. They
install Tailscale and accept. Then on the owner's phone: **More**, **People and phones**.

- Is the name there already? Press **Add a phone** next to it.
- Otherwise press **Invite somebody**, fill in the name, and press **Make a link**.

Send the link with **Send the link**, or let the other phone scan the code.

**On the home screen.** On each phone, in Chrome: the menu with three dots, **Add to home screen**,
**Install**. Shelf then opens like any other app.

## Updating

```powershell
cd C:\Shelf
git pull
cd infra
docker compose exec backup shelf backup /backups
docker compose up -d --build
```

The library stays. Phones show "There is a new version of Shelf"; press **Use it**. Each update
leaves an old image of about 1 GB behind, which `docker image prune` clears away. What was kept to
build faster grows as well; `docker builder prune` clears that.

## Backups

Every night at 03:30 a file `nightly-<date>.zip` appears in the backup folder, with the database and
all pictures. If the computer was off, it is made soon after the next start. The last 14 nights
stay, and the first backup of each month for a year. Every file is a full copy, so with thousands of
photos the folder grows large.

**By hand,** while the app is in use:

```powershell
docker compose exec backup shelf backup /backups
```

**To another drive.** Change `BACKUP_FOLDER` in `.env` and run `docker compose up -d`. Use a drive
that is always connected, with its own letter; network drives with a letter don't work in Docker.
Backups that were already made stay in the old folder.

**Put one back.** This throws away what is in the library now, so it starts with a backup of that:

```powershell
docker compose exec backup shelf backup /backups
docker compose stop app
docker compose exec backup shelf restore /backups/nightly-2026-12-22.zip --replace
docker compose start app
```

Phones that were signed in after that backup was made need a new link.

**Try it once,** next to the real library, which stays as it is:

```powershell
$env:SHELF_PORT = 8001
docker compose -p shelf-try run --rm backup shelf restore /backups/nightly-2026-12-22.zip
docker compose -p shelf-try up -d app
docker compose -p shelf-try exec app shelf link --address http://localhost:8001
```

Open the link on the server and look around. Then clear it away:

```powershell
docker compose -p shelf-try down
docker volume rm shelf-try_database shelf-try_pictures
Remove-Item Env:SHELF_PORT
```

**To another computer.** Follow this guide there, with the newest backup as `shelf.zip` in step 4.

## The local model

```powershell
docker compose exec app shelf models check
```

`UP` means that it answers. It doesn't say whether the name is right: compare `LOCAL_MODEL` with the
list at `http://localhost:8080/v1/models`. `n/a` behind `muse-ember` is normal; it isn't tested, and
without a key it isn't used.

`DOWN`? Open that same address in a browser on the server. If it doesn't open there either, start
Strata. If it does, compare the port with `LOCAL_MODEL_URL`, and leave `host.docker.internal` in it:
inside a container, `localhost` is the container itself. After a change in `.env`:
`docker compose up -d`.

## Their own voices

The phone reads the answers aloud with its own voices. With the voice server beside the app every
librarian has a voice of their own, the same on every phone. It works on the processor, so the
graphics card stays with the language model, and nothing leaves the house.

1. In `.env`, take the `#` away in front of `COMPOSE_PROFILES=voice`.
2. `docker compose up -d --build`. The first time it fetches the model, 100 MB.
3. Close the app on the phone and open it again. Ask something out loud.

**What it takes.** 750 MB to 1 GB of memory, and 1.5 GB for a moment after a start; 300 MB more on the disk than Shelf without it, and a
processor with time to spare; it does nothing while nobody speaks. One second of speech is 0.4 seconds
of work for one core of a 2.1 GHz server processor (Xeon). On four of those cores, shared with other
work, the sentence "I would start with this one. It is short, it is funny, and the ending is better
than you expect." lasts about six seconds, and speech was made this much faster than it is spoken:

| `VOICE_THREADS` | First sound after | With the cores about full | With three times too much to do |
|---|---|---|---|
| 1 | 0.2 s | 2.8 times | 1.8 to 2.0 times |
| 2, the standard | 0.15 to 0.3 s | 3.3 times | 1.6 to 2.1 times |
| 4 | 0.2 to 0.3 s | 2.3 times | 1.3 times |

After a start it takes 10 to 30 seconds before everybody's voice is ready; who is asked for sooner goes
first. Chrome on Android begins to speak while the rest is being made. An iPhone waits for a whole
sentence, which took two to four seconds with two threads. Four threads were slower here; on a computer
with nothing else to do that may differ, but there was none to try.

The sound has to begin within six seconds, or the phone's own voice says it and the server is
left alone for a minute. That also happens when somebody else is being answered: it says one passage
at a time. If you hear the phone all the time, the computer is too slow or too busy.
See how long each takes with `docker compose logs voice`, try another number for `VOICE_THREADS`,
or put the `#` back. It speaks English only, so Afrikaans stays with the phone.

**A voice of your own.** Put a clip in the folder `C:\Shelf\infra\voices` (or `VOICE_FOLDER` in
`.env`), with the name of a librarian: with a `vimes.wav` there, Vimes sounds like that from the next
answer on. Take it away and he is himself again. The names are `nell`, `hester`, `sam`, `plain`,
`vimes`, `gandalf`, `atticus`, `poirot`, `granny`, `elizabeth`, `ramotswe`, `jo`, `becky` and
`nemo`.

- Ten seconds or so of one person talking, in a quiet room, in the mood you want to hear. Of a longer
  clip the first sixteen seconds count, and after the first minute nothing is read.
- `.wav`, `.flac`, `.ogg` or `.mp3`. A phone often records `.m4a`; save that as `.wav` first.
- Leave the clip as it was recorded: no noise suppression and no other pitch.
- Only somebody who agrees to it. The clip stays in that folder: it isn't part of the repository, and
  not of the nightly backup either.

If nothing changes, `docker compose logs voice` says what is wrong with the clip. Until it is put right
he keeps the voice he had.

**Another voice server** can take its place, as long as it answers `/v1/audio/speech` the way
OpenAI's does, as VoiceStudio does. Give its voices the names above, leave the `#` in front of
`COMPOSE_PROFILES`, and fill in `SHELF_VOICE_URL`, `SHELF_SPEAKING_MODEL` and, if it wants a key,
`SHELF_VOICE_KEY`. That was only tried with our own.

## When something is wrong

Start with these two, in `C:\Shelf\infra`:

```powershell
docker compose ps
docker compose logs --tail 60 app
```

| What you see | What to do |
|---|---|
| `fill it in, in the file .env in this folder` | There is no password in `.env`, or Notepad saved the file as `.env.txt` |
| Docker doesn't answer | Start Docker Desktop and wait until it says that it is running |
| An error about `configs` or `content` | Docker Desktop is too old; update it |
| The port is not available, already allocated or in use, or access to it is forbidden | Choose another `SHELF_PORT`, run `docker compose up -d`, and repeat `tailscale serve` with that port |
| `password authentication failed` | `POSTGRES_PASSWORD` was changed after the first start. Put the old one back, or give the database the new one: `docker compose exec db psql -U shelf -c "ALTER USER shelf PASSWORD 'the-new-one'"` |
| It works on the server, not on a phone | Is Tailscale on, on the phone? Is it the full https address? Does `tailscale serve status` on the server show it? |
| The camera doesn't open | The address has to start with https. Then look at the permissions for the site in Chrome |
| A photo says "Waiting" | The model at home doesn't answer; check [the local model](#the-local-model). The photos are read by themselves within a minute after it is back |
| A photo stays at "Reading" for more than ten minutes | `docker compose restart app` |
| A photo says "Failed" | A model did answer, and it went wrong three times. The log says why. Then tap the photo and choose **Try again** |
| `backup` is `unhealthy` | There has been no backup for 30 hours. `docker compose logs backup` says why |
| Nothing works after a restart | Somebody has to sign in to Windows first |
| A link doesn't work | It was used, or is older than a day. Make a new one |
| No phone is signed in any more | `docker compose exec app shelf link`, as in step 6. For somebody else, add `--person "Name"` |
| `Shelf is running on this database; stop it first` | `docker compose stop app`, and then the same command again |
| `A backup is being made at this moment` | Wait a minute, and then the same command again |
| `There is no /backups/preview`, or `no library.json here` | The folder `preview` isn't in the backup folder, or it isn't whole. Unpack it again |

`docker compose restart` never harms the library.

### What went wrong on a phone

Each phone keeps a log of what goes wrong: errors, slow or failed answers, photos that weren't read,
the camera refused, a 3D room that is slow. It hands that to the server, where it stays for sixty
days. This shows it, first a summary for each kind and then the lines:

```powershell
docker compose exec app shelf log
docker compose exec app shelf log --days 30 --kind answer
```

There are never titles, questions, answers, names, notes or photos in it. It does say which phone,
by the name under Settings, **People and phones**. On the phone itself it is under Settings, **Problems on
this phone**, where it can be cleared, here as well, and switched off.

## What never to do

**Don't put it on the open internet:** no `tailscale funnel`, and no open port in the router. With
`tailscale serve` only your own network can knock.

The library lives in two Docker volumes, `shelf_database` and `shelf_pictures`. They survive a
restart, an update and `docker compose down`. These destroy them, so never do them without a fresh
backup on another drive:

- `docker compose down -v`, or `docker volume prune --all`;
- **Clean / Purge data** or **Reset to factory defaults** in Docker Desktop;
- uninstalling Docker Desktop.
