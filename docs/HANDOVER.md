# Handover: the day the server lives again

From nothing to the app on both phones. About an hour, most of it waiting. Every step says where the
details are in [SERVER.md](SERVER.md). **You decide** marks the moments where nobody can choose for
you.

**Before anything else:** if Windows asks to initialise or format a disk, press **Cancel**. Shelf
needs one folder and leaves every drive as it is.

1. **Look at the computer.** Windows 10 starts, there is about 15 GB free on its drive, and sleep is
   set to Never. Note which graphics card it has and how much memory that card has; the
   [roadmap](ROADMAP.md) asks for it twice.
2. **Install** Docker Desktop, Git and Tailscale. ([Step 1](SERVER.md#1-install))
3. **Fetch the code** into `C:\Shelf` and copy `.env.example` to `.env`.
   ([Step 2](SERVER.md#2-put-the-files-in-place))
   - **You decide: the password** of the database. Long, and before the first start.
   - **You decide: the cloud.** With an OpenRouter key a cloud model steps in when yours doesn't
     answer. That costs money, and that photo or question leaves the house. Without a key everything
     stays at home, and photos wait until your model is awake. You can add a key later.
   - **You decide: the backups.** Preferably a folder on another drive.
4. **Start it** with `docker compose up -d --build`. Done when `db` and `app` say `healthy`.
   ([Step 3](SERVER.md#3-start))
5. **Bring the library over.** On the computer where it is now, `uv run shelf backup shelf.zip`; on
   the server, restore that file. ([Step 4](SERVER.md#4-fill-the-library))
   - **You decide: this library, or an empty one.** This one has 827 books in their places, of which
     178 have a name.
   - What was changed in the preview on claude.ai doesn't come along. Scan those shelves again with
     the photos you kept.
6. **Check the model.** Start Strata, then `docker compose exec app shelf models check`. It should
   say `UP`. ([The local model](SERVER.md#the-local-model))
7. **Give it an address** with Tailscale: `tailscale serve --bg 8000`.
   ([Step 5](SERVER.md#5-give-it-an-address-with-tailscale))
   - **You decide: the name of the machine.** It ends up in a public list, so change it now if it
     says too much.
8. **The first phone.** Make a link on the server and scan it. Then add Shelf to the home screen.
   ([Step 6](SERVER.md#6-sign-in-both-phones))
9. **The second phone.** Invite that person in Tailscale, and make a link under **More**, **People and
   phones**.
   - **You decide: the whole network, or only this machine.** Sharing only the machine is enough for
     Shelf.
10. **Try it.** On each phone, one thing of each:
    - search for a book and open its page;
    - open a room in 3D;
    - photograph one shelf, press **Done**, and see it being read;
    - ask the librarian something out loud;
    - switch on flight mode and search again.
11. **Look at the backup the next morning.** There should be a `nightly-` file in the folder. Restore
    it once, next to the real library, to know that it works. ([Backups](SERVER.md#backups))

Then comes [the evening with the phone](CAPTURE_GUIDE.md), which gives the books their names.

**Not tried yet,** because the server was down while this was made: the local model with real photos,
Tailscale with these two phones, and Windows itself. If one of those is stubborn, start with
[When something is wrong](SERVER.md#when-something-is-wrong).

**Before the app is ever sold or published,** the characters from novels under copyright have to come
out. The [README](../README.md#before-this-is-ever-sold) says where they are.
