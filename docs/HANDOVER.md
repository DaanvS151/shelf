# Handover: the day the server lives again

From nothing to the app on both phones. About an hour, most of it waiting. This page is the whole
move; below it are [the steps](#the-steps) one by one, and [SERVER.md](SERVER.md) has the details.

> If Windows asks to initialise or format a disk, press **Cancel**. Shelf needs one folder, and
> leaves every drive as it is.

**What there is**

| | |
|---|---|
| The code | This repository. There are no keys in it, and no library |
| The library | One file, `shelf.zip`, made where the library is now (step 5). It is private: it holds your photos |
| The changes from the preview | A folder `preview`, fetched by whoever helps ([how](#from-the-preview)) |
| The server | Windows 10 with Docker Desktop, Git, Tailscale, and Strata with your model |

**What to run,** in PowerShell on the server, in this order:

```powershell
git clone <address of the repository> C:\Shelf
cd C:\Shelf\infra
Copy-Item .env.example .env
notepad .env                     # the password, time zone, backup folder and model
docker compose up -d --build

# Copy shelf.zip and the folder preview to the backup folder. Then:
docker compose stop app
docker compose exec backup shelf restore /backups/shelf.zip
docker compose start app
docker compose exec backup shelf bring /backups/preview

docker compose exec app shelf models check
tailscale serve --bg 8000        # prints the address for the next line
docker compose exec app shelf link --address https://machine.your-tailnet.ts.net
```

**How to see that it works**

| After | You see |
|---|---|
| `up` | `docker compose ps`: `db` and `app` are `healthy`. `http://localhost:8000` shows the welcome page |
| `restore` | The number of books and pictures, the same as when the file was made |
| `models check` | `UP` in front of `local` |
| `link` | A code. Scan it with the phone, and your library opens |
| The next morning | A file `nightly-` with the date in the backup folder |

**What you still have to decide**

- **The cloud, or not.** With an OpenRouter key a cloud model steps in when yours doesn't answer.
  That costs money, and that photo or question leaves the house. Without a key everything stays at
  home, and photos wait until your model is awake. You can add a key later.
- **Where the backups go.** Preferably a folder on another drive that is always connected.
- **The name of the machine** in Tailscale. It ends up in a public list, so change it before step 7
  if it says too much.
- **What the second person gets:** your whole Tailscale network, or only this machine. Only this
  machine is enough for Shelf.
- **Whether the repository stays public.** It holds ten photos of your bookcases, in
  `datasets/samples`, and older versions keep them after they are deleted. Making the repository
  private hides them all at once; Git then asks you to sign in when you fetch it.

## The steps

1. **Look at the computer.** Windows 10 starts, there is about 15 GB free on its drive, and sleep is
   set to Never. Note which graphics card it has and how much memory that card has; the
   [roadmap](ROADMAP.md) asks for it twice.
2. **Install** Docker Desktop, Git and Tailscale. ([Step 1](SERVER.md#1-install))
3. **Fetch the code** into `C:\Shelf`, copy `.env.example` to `.env` and fill it in. Choose the
   password before the first start. ([Step 2](SERVER.md#2-put-the-files-in-place))
4. **Start it** with `docker compose up -d --build`. ([Step 3](SERVER.md#3-start))
5. **Bring the library over.** Where it is now, `uv run shelf backup shelf.zip`; on the server,
   restore that file. ([Step 4](SERVER.md#4-fill-the-library))
   - From then on change nothing in the old place: a backup replaces a library, it can't be added to
     one.
   - What was changed in the preview on claude.ai comes along with `shelf bring`: answers, books,
     loans, slips, talks and what was looked up with the lens. You don't have to do anything for it.
     Whoever helps with the move fetches it: [From the preview](#from-the-preview), below.
6. **Check the model.** Start Strata, then `docker compose exec app shelf models check`.
   ([The local model](SERVER.md#the-local-model))
7. **Give it an address** with Tailscale: `tailscale serve --bg 8000`.
   ([Step 5](SERVER.md#5-give-it-an-address-with-tailscale))
8. **The first phone.** Make a link on the server and scan it. Then add Shelf to the home screen.
   ([Step 6](SERVER.md#6-sign-in-both-phones))
9. **The second phone.** Invite that person in Tailscale, and make a link under **More**, **People and
   phones**.
10. **Try it.** On each phone, one thing of each:
    - search for a book and open its page;
    - open a room in 3D;
    - photograph one shelf, press **Done**, and see it being read;
    - ask the librarian something out loud;
    - switch on flight mode and search again.
11. **Look at the backup the next morning.** There should be a `nightly-` file in the folder. Restore
    it once, next to the real library, to know that it works. ([Backups](SERVER.md#backups))

Then comes [the evening with the phone](CAPTURE_GUIDE.md), which gives the books their names.

## From the preview

For whoever helps with the move, with the tools that read the database of an artifact.

1. In an empty folder, save every document under `data/users/<id>` as `NAME.json`, or a list of them
   as one JSON Lines file. Do the same for the lists `lists/looks` and `lists/look-photos` under it.
   Keep these outside the repository: they are private.
   If both of you changed things there, make a folder for each, and add `--person NAME` below.
2. Put `data/library.json` of that preview next to them. It says how the library was when the preview
   began, so that nothing newer is overwritten.
3. See what would happen, then do it. On the server, with the folder in the backup folder as
   `preview`; the app can stay on:

   ```powershell
   docker compose exec backup shelf bring /backups/preview --try
   docker compose exec backup shelf bring /backups/preview
   ```

   Elsewhere, in the folder `backend`: `uv run shelf bring FOLDER --try`.

It says what came along, and what was left and why: a book that was lent to somebody else since, for
example. Doing it again brings only what is new. Each phone keeps small choices and the talk that was
going on for itself, so those stay behind. Delete the folder afterwards.

## Afterwards

**What was tried:** all of the commands above but the one of Tailscale, on a Linux computer, with a
real library and a stand-in for the model. **Not tried yet,** because the server was down: your model
with real photos, Tailscale with these two phones, and Windows itself. If one of those is stubborn,
start with [When something is wrong](SERVER.md#when-something-is-wrong).

**Before the app is ever sold or published,** the characters from novels under copyright have to come
out. The [README](../README.md#before-this-is-ever-sold) says where they are.
