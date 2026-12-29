"""Command line: `uv run shelf --help`."""

from __future__ import annotations

import asyncio
import uuid
from datetime import datetime
from pathlib import Path
from typing import Annotated

import httpx
import typer

from shelf.ai.models import ModelsConfig, build_endpoint_model, probe
from shelf.ai.web import Web, WebSilent
from shelf.eval.bakeoff import render_markdown, rescore, run_bakeoff
from shelf.eval.scoring import LabelFile, total

app = typer.Typer(help="Shelf home library tools", no_args_is_help=True)
models_app = typer.Typer(help="Model endpoints", no_args_is_help=True)
app.add_typer(models_app, name="models")

REPO = Path(__file__).resolve().parents[3]
DEFAULT_CONFIG = REPO / "backend" / "config" / "models.yaml"
DEFAULT_DATASET = REPO / "datasets" / "samples"


@models_app.command("check")
def models_check(
    config: Annotated[Path, typer.Option(help="Model config YAML")] = DEFAULT_CONFIG,
) -> None:
    """Check which endpoints answer (lists /models for OpenAI-compatible servers), and whether
    the web can be searched."""
    cfg = ModelsConfig.load(config)

    async def run() -> None:
        async with httpx.AsyncClient() as client:
            for name, ep in cfg.endpoints.items():
                if ep.base_url:
                    ok = await probe(ep, client, timeout=5)
                    typer.echo(f"{'UP  ' if ok else 'DOWN'}  {name:<16} {ep.base_url}  {ep.model}")
                else:
                    typer.echo(f"n/a   {name:<16} {ep.kind}  {ep.model}")
            if web := Web.of(cfg.web_search, client):
                try:  # a real search, or a wrong token wouldn't show
                    ok = bool(await web.search("Pride and Prejudice by Jane Austen", 1))
                except WebSilent:
                    ok = False
                typer.echo(f"{'UP  ' if ok else 'DOWN'}  {'web search':<16} {cfg.web_search.url}")

    asyncio.run(run())


@app.command()
def bakeoff(
    endpoints: Annotated[str, typer.Option(help="Comma-separated endpoint names")],
    config: Annotated[Path, typer.Option(help="Model config YAML")] = DEFAULT_CONFIG,
    dataset: Annotated[Path, typer.Option(help="Folder with images")] = DEFAULT_DATASET,
    labels: Annotated[Path | None, typer.Option(help="Labels YAML")] = None,
    images: Annotated[str | None, typer.Option(help="Comma-separated image names")] = None,
    out: Annotated[Path | None, typer.Option(help="Output folder")] = None,
    max_side: Annotated[int, typer.Option(help="Longest image side sent")] = 2048,
    concurrency: Annotated[int, typer.Option(help="Parallel requests per endpoint")] = 2,
) -> None:
    """Compare spine reading across model endpoints on labelled photos."""
    cfg = ModelsConfig.load(config)
    label_file = LabelFile.load(labels or dataset / "labels.yaml")
    names = [n.strip() for n in endpoints.split(",") if n.strip()]
    unknown = [n for n in names if n not in cfg.endpoints]
    if unknown:
        raise typer.BadParameter(f"unknown endpoints: {unknown}")
    models = {n: (build_endpoint_model(cfg, n), cfg.endpoints[n].model) for n in names}
    out_dir = out or REPO / "reports" / f"bakeoff-{datetime.now():%Y%m%d-%H%M%S}"
    image_list = [i.strip() for i in images.split(",")] if images else None
    report = asyncio.run(
        run_bakeoff(
            models,
            dataset_dir=dataset,
            labels=label_file,
            out_dir=out_dir,
            images=image_list,
            max_side=max_side,
            concurrency=concurrency,
        )
    )
    typer.echo(render_markdown(report).split("\n## Per image")[0])
    typer.echo(f"Full report: {out_dir / 'report.md'}")


@app.command()
def score(
    run_dir: Annotated[Path, typer.Argument(help="A bake-off output folder")],
    labels: Annotated[Path, typer.Option(help="Labels YAML")] = DEFAULT_DATASET / "labels.yaml",
) -> None:
    """Re-score saved bake-off outputs against (possibly corrected) labels."""
    label_file = LabelFile.load(labels)
    for endpoint, scores in rescore(run_dir, label_file).items():
        t = total(scores)
        typer.echo(
            f"{endpoint}: {t.found_required}/{t.required} books ({100 * t.recall:.0f}%), "
            f"authors {100 * t.author_accuracy:.0f}%, unmatched {t.unmatched_predictions}"
        )


# --------------------------------------------------------------------- running a library


@app.command()
def seed(
    house: Annotated[Path, typer.Argument(help="House file: rooms, bookcases, compartments")],
    name: Annotated[str, typer.Option(help="Name of the library")] = "Home",
    people: Annotated[str, typer.Option(help="Comma-separated names; the first is the owner")] = (
        "Owner"
    ),
    closeups: Annotated[Path | None, typer.Option(help="Folder with close-up photos")] = None,
    details: Annotated[bool, typer.Option(help="Also fetch synopses, covers and series")] = True,
) -> None:
    """Create a library from a house file and read its photos."""
    from shelf.seeding import seed_library

    asyncio.run(
        seed_library(
            house,
            name=name,
            people=[p.strip() for p in people.split(",") if p.strip()],
            closeups=closeups,
            details=details,
            say=typer.echo,
        )
    )


@app.command()
def enrich() -> None:
    """Fetch missing synopses, covers and series for every library."""
    from sqlalchemy import select

    from shelf.db.models import Library
    from shelf.wiring import running_services

    async def run() -> None:
        async with running_services() as services:
            with services.sessions() as db:
                libraries = list(db.scalars(select(Library.id)))
            for library_id in libraries:
                typer.echo(f"{await services.enricher.run(library_id)} books looked up")

    asyncio.run(run())


@app.command(name="look-again")
def look_again(
    shelf: Annotated[str | None, typer.Argument(help="Its label, such as B-2-5; or all")] = None,
    every: Annotated[bool, typer.Option(help="Also spines it looked at before")] = False,
) -> None:
    """Send the detective along spines nobody could name. The server does this after a scan."""
    from sqlalchemy import select

    from shelf.db.models import Compartment, Library
    from shelf.wiring import running_services

    async def run() -> None:
        async with running_services() as services:
            if not services.detective.on_duty:
                raise typer.BadParameter("no model has the role 'detective' in the models file")
            with services.sessions() as db:
                libraries = list(db.scalars(select(Library.id)))
                labels = {c.id: c.label for c in db.scalars(select(Compartment))}
            for library_id in libraries:
                for key in services.detective.shelves(library_id, again=every):
                    if shelf in (None, labels[key]):
                        done = await services.detective.look_into(library_id, key, again=every)
                        typer.echo(f"{labels[key]}: {done}")

    asyncio.run(run())


@app.command(name="ask-names")
def ask_names() -> None:
    """Ask in the app about spines in a wide photo that the detective had an idea about."""
    from sqlalchemy import select

    from shelf.config import Settings
    from shelf.db.models import Library
    from shelf.db.session import make_engine, session_factory
    from shelf.services.likely import ask_about_likely

    with session_factory(make_engine(Settings().database_url)).begin() as db:
        for library_id in db.scalars(select(Library.id)).all():
            titles = ask_about_likely(db, library_id)
            typer.echo("\n".join([*titles, f"{len(titles)} questions"]))


@app.command()
def slips(
    file: Annotated[
        Path | None,
        typer.Option("--import", help="JSON written elsewhere: copy, who, text, perhaps under"),
    ] = None,
    most: Annotated[int, typer.Option(min=1, help="How many books to write in")] = 10,
) -> None:
    """Let the librarians leave slips of paper in books. The server does a few every night."""
    from pydantic import TypeAdapter
    from sqlalchemy import select

    from shelf.db.models import Library
    from shelf.services.slips import Written, put_in
    from shelf.wiring import running_services

    async def run() -> None:
        async with running_services() as services:
            with services.sessions() as db:
                libraries = list(db.scalars(select(Library.id)))
            written = TypeAdapter(list[Written]).validate_json(file.read_bytes()) if file else []
            if not file and not services.slips.on_duty:
                raise typer.BadParameter("no model has the role 'slips' in the models file")
            for library_id in libraries:
                if file:
                    with services.sessions.begin() as db:
                        done = put_in(db, library_id, written)
                else:
                    done = await services.slips.write(library_id, most)
                typer.echo(f"{done} slips are in their books")

    asyncio.run(run())


@app.command()
def popups(
    file: Annotated[
        Path | None,
        typer.Option("--import", help="JSON written elsewhere: for each work its openings"),
    ] = None,
    most: Annotated[int, typer.Option(min=1, help="How many books to do")] = 5,
) -> None:
    """Make pop-up books of books that have none. The server does a few every night, and one that
    somebody opens at once."""
    from pydantic import TypeAdapter
    from sqlalchemy import select

    from shelf.ai.popups import Recipe
    from shelf.db.models import Library
    from shelf.services.popups import put_in
    from shelf.wiring import running_services

    async def run() -> None:
        async with running_services() as services:
            if file:
                written = TypeAdapter(dict[uuid.UUID, Recipe]).validate_json(file.read_bytes())
                with services.sessions.begin() as db:
                    changed, strangers = put_in(db, written)
                typer.echo(f"{changed} of {len(written)} books changed")
                if strangers:
                    typer.echo(f"{strangers} aren't here")
                return
            if not services.popups.on_duty:
                raise typer.BadParameter("no model has the role 'popups' in the models file")
            with services.sessions() as db:
                libraries = list(db.scalars(select(Library.id)))
            for library_id in libraries:
                typer.echo(f"{await services.popups.write(library_id, most)} pop-up books are made")

    asyncio.run(run())


@app.command()
def whatnext(
    file: Annotated[
        Path, typer.Argument(help="JSON: for each work its kinds, pages and what is said of it")
    ],
) -> None:
    """Put in what the app goes by in "What next?". The same file again changes nothing."""
    from pydantic import TypeAdapter

    from shelf.config import Settings
    from shelf.db.session import make_engine, session_factory
    from shelf.services.whatnext import Known, put_in

    known = TypeAdapter(dict[uuid.UUID, Known]).validate_json(file.read_bytes())
    with session_factory(make_engine(Settings().database_url)).begin() as db:
        changed, strangers = put_in(db, known)
    typer.echo(f"{changed} of {len(known)} books changed")
    if strangers:
        typer.echo(f"{strangers} aren't here")


@app.command()
def voices(
    host: Annotated[str, typer.Option(help="Who may ask; 0.0.0.0 is everybody")] = "127.0.0.1",
    port: Annotated[int, typer.Option()] = 8880,
) -> None:
    """The voice server: the librarians' own voices, made on the processor of this computer."""
    import uvicorn

    from shelf.config import Settings
    from shelf.voices.pocket import CLIPS, Pocket
    from shelf.voices.server import create_app

    settings = Settings()
    folder = Path(settings.voice_model_dir)
    try:
        speaker = Pocket(folder, settings.voice_threads)
    except (OSError, ValueError) as trouble:
        raise typer.BadParameter(
            f"no whole model in {folder}: {trouble}. docs/ARCHITECTURE.md says where to get it"
        ) from trouble
    clips = [Path(settings.voice_clips_dir), CLIPS]  # your own go first
    uvicorn.run(create_app(speaker, clips), host=host, port=port)


@app.command()
def artwork(
    folder: Annotated[Path, typer.Argument(help="One folder for each copy, named after its id")],
) -> None:
    """Give books their real spine and cover, made from the published artwork."""
    from shelf.config import Settings
    from shelf.db.session import make_engine, session_factory
    from shelf.services.artwork import load_artwork
    from shelf.storage import Storage

    settings = Settings()
    with session_factory(make_engine(settings.database_url)).begin() as db:
        done = load_artwork(db, Storage(settings.storage_dir), folder)
    typer.echo(f"{done['spines']} spines and {done['fronts']} covers, {done['skipped']} left out")


@app.command()
def sharpen() -> None:
    """Sharpen the spines that were cut out of photos. The server does this by itself too."""
    from sqlalchemy import select

    from shelf.config import Settings
    from shelf.db.models import Library
    from shelf.db.session import make_engine, session_factory
    from shelf.services.sharp_spines import sharpen_spines
    from shelf.storage import Storage

    settings = Settings()
    sessions = session_factory(make_engine(settings.database_url))
    with sessions() as db:
        libraries = list(db.scalars(select(Library.id)))
    for library_id in libraries:
        while left := sharpen_spines(sessions, Storage(settings.storage_dir), library_id):
            typer.echo(f"{left} to go")


@app.command()
def link(
    person: Annotated[str | None, typer.Option(help="Whose phone; default the owner")] = None,
    address: Annotated[str, typer.Option(help="Where phones reach the server")] = (
        "http://localhost:8000"
    ),
) -> None:
    """Make a one-time link (with a QR code) that signs in a phone."""
    import segno
    from sqlalchemy import create_engine, select
    from sqlalchemy.orm import Session

    from shelf.config import Settings
    from shelf.db.models import AppUser, MemberRole, Membership
    from shelf.services.access import sign_in_link

    with Session(create_engine(Settings().database_url)) as db:
        query = select(Membership, AppUser).join(AppUser, AppUser.id == Membership.user_id)
        members = db.execute(query.order_by(AppUser.created_at)).tuples().all()
        fitting = [
            m
            for m, user in members
            if (user.display_name == person if person else m.role == MemberRole.OWNER)
        ]
        if not fitting:
            names = ", ".join(user.display_name for _, user in members) or "nobody yet"
            raise typer.BadParameter(f"no such person; the library knows {names}")
        token = sign_in_link(db, fitting[0].library_id, fitting[0].user_id)
        db.commit()
    url = f"{address.rstrip('/')}/join#{token}"
    segno.make(url, error="l").terminal(compact=True)
    typer.echo(f"\n{url}\nWorks once, for 24 hours.")


@app.command(name="preview")
def preview_data(
    to: Annotated[Path, typer.Argument(help="Folder for the files, usually app/dist-demo/data")],
) -> None:
    """Write the library as files, for a preview of the app that needs no server."""
    from sqlalchemy import create_engine, select
    from sqlalchemy.orm import Session

    from shelf.config import Settings
    from shelf.db.models import MemberRole, Membership
    from shelf.preview import write_preview
    from shelf.storage import Storage

    settings = Settings()
    with Session(create_engine(settings.database_url)) as db:
        owner = db.scalars(select(Membership).where(Membership.role == MemberRole.OWNER)).first()
        if owner is None:
            raise typer.BadParameter("there is no library yet")
        for name, size in write_preview(db, Storage(settings.storage_dir), owner, to).items():
            typer.echo(f"{size / 1000:8.0f} KB  {name}")


@app.command()
def fill(
    folder: Annotated[Path, typer.Argument(help="The folder library/live of the repository")],
) -> None:
    """Fill an empty installation with the library that the preview shows."""
    from sqlalchemy import create_engine
    from sqlalchemy.orm import Session

    from shelf.config import Settings
    from shelf.services.fill import fill as fill_with
    from shelf.services.scans import ScanError
    from shelf.storage import Storage

    settings = Settings()
    try:
        with Session(create_engine(settings.database_url)) as db, db.begin():
            done = fill_with(db, Storage(settings.storage_dir), folder)
    except ScanError as exc:
        typer.echo(f"Nothing has changed. {exc}", err=True)
        raise typer.Exit(1) from exc
    typer.echo(f"{done} are in, and everything was compared with the preview.")


@app.command()
def bring(
    where: Annotated[
        Path, typer.Argument(help="Folder (or file) with the documents of the page's database")
    ],
    library_export: Annotated[
        Path | None,
        typer.Option(help="data/library.json of that preview; default: library.json next to them"),
    ] = None,
    person: Annotated[
        str | None, typer.Option(help="Whose changes; default: whose preview it was")
    ] = None,
    trying: Annotated[bool, typer.Option("--try", help="Say what would happen, and stop")] = False,
) -> None:
    """Bring over what was changed in the preview. Twice does no harm."""
    from shelf.services.bring import bring as bring_over
    from shelf.services.kept import read_kept
    from shelf.services.scans import ScanError
    from shelf.wiring import running_services

    async def run() -> None:
        kept = read_kept(where, library_export)
        async with running_services() as services:
            done = await asyncio.to_thread(
                bring_over,
                services.engine,
                services.storage,
                services.router,
                services.resolver,
                kept,
                person=person,
                trying=trying,
            )
        if kept.older:
            typer.echo("The last save there is damaged, so this is the one before it.")
        would = "Would come along" if trying else "Came along"
        typer.echo(f"{would}:" if done.came else "There is nothing new to bring.")
        for line in done.came:
            typer.echo(f"  {line}")
        if done.left:
            typer.echo("Left as it is:")
        for one in done.left:
            typer.echo(f"  {one['what']}: {one['why']}")
        if trying:
            typer.echo("Nothing has changed yet.")

    try:
        asyncio.run(run())
    except ScanError as exc:
        typer.echo(f"Nothing has changed. {exc}", err=True)
        raise typer.Exit(1) from exc


@app.command()
def log(
    days: Annotated[int, typer.Option(min=1, max=60, help="How far back")] = 7,
    kind: Annotated[str | None, typer.Option(help="Only this kind, as in the summary")] = None,
    lines: Annotated[int, typer.Option(min=0, help="How many lines, the latest ones")] = 100,
) -> None:
    """What went wrong on the phones: a summary for each kind, then the lines."""
    from shelf.config import Settings
    from shelf.db.session import make_engine, session_factory
    from shelf.services import phone_log

    engine = make_engine(Settings().database_url)
    try:
        with session_factory(engine)() as db:
            for line in phone_log.told(db, days=days, kind=kind, at_most=lines):
                typer.echo(line)
    finally:
        engine.dispose()


@app.command()
def backup(
    file: Annotated[Path, typer.Argument(help="The zip to write; in a folder it is named by date")],
    nightly: Annotated[
        datetime | None,
        typer.Option(formats=["%H:%M"], help="Keep running: one every night at this time"),
    ] = None,
    keep: Annotated[
        int, typer.Option(min=1, help="Nights to keep; from before that, one a month for a year")
    ] = 14,
) -> None:
    """Save the library with all its pictures in one file. The app can stay on."""
    from shelf.backup import BackupError, every_night, write_backup
    from shelf.config import Settings

    if nightly:
        every_night(Settings(), file, at=nightly.time(), keep=keep, say=typer.echo)
    if file.is_dir():
        file = file / f"shelf-{datetime.now():%Y-%m-%d-%H%M}.zip"
    try:
        contents = write_backup(Settings(), file)
    except (BackupError, OSError) as exc:
        typer.echo(f"No backup was made. {exc}", err=True)
        raise typer.Exit(1) from exc
    typer.echo(f"{contents} are in {file} ({file.stat().st_size / 1e6:.0f} MB)")


@app.command()
def restore(
    file: Annotated[Path, typer.Argument(help="A file made by shelf backup")],
    replace: Annotated[
        bool, typer.Option("--replace", help="Throw away the library that is here now")
    ] = False,
) -> None:
    """Put a backup back, into an empty installation unless told otherwise."""
    from shelf.backup import BackupError, restore_backup
    from shelf.config import Settings

    try:
        contents = restore_backup(Settings(), file, replace=replace)
    except (BackupError, OSError) as exc:
        typer.echo(f"Nothing has changed. {exc}", err=True)
        raise typer.Exit(1) from exc
    made = datetime.fromisoformat(contents.made).astimezone()
    typer.echo(f"{contents} are back, as they were on {made:%d %B %Y at %H:%M}")


if __name__ == "__main__":
    app()
