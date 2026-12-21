# Shelf (working name)

A home-library app: scan bookshelves with a phone, identify every book with AI (an agent checks the vision work and asks a person only when unsure), record exactly where each physical copy sits, keep that current with quick rescans, search and explore, and check "do I already own this?" in a bookshop. Later: a voice librarian and a 3D digital twin of the bookcases.

- Design: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Decisions: [docs/DECISIONS.md](docs/DECISIONS.md)
- Roadmap: [docs/ROADMAP.md](docs/ROADMAP.md)
- Capture checklist (before the trip): [docs/CAPTURE_GUIDE.md](docs/CAPTURE_GUIDE.md)

## Layout

```
backend/            Python 3.13 (uv): FastAPI, SQLAlchemy/Alembic, Pydantic AI
  src/shelf/domain/   pure logic: geometry (compartments, runs, stacks), rescan diff
  src/shelf/ai/       model roles + fallback, spine reader, verifier agent
  src/shelf/imaging/  quality checks, crops, tiles, perspective correction
  src/shelf/metadata/ Open Library, Wikidata, Google Books, ISBN tools
  src/shelf/db/       schema, migrations, queries
  src/shelf/eval/     scoring and the spine-reading bake-off
  config/             models.example.yaml (copy to models.yaml)
app/                web app (Vite + React + TypeScript, installable PWA), prototype
datasets/samples/   10 sample shelf photos + DRAFT labels (private photos: keep repo private)
infra/              docker-compose for the home server
docs/               design docs and the capture checklist page
```

## Backend

```sh
cd backend
uv sync
uv run pytest            # DB tests need PostgreSQL (SHELF_TEST_DATABASE_URL), else they skip
uv run ruff check . && uv run ruff format --check .
```

## Spine-reading bake-off (run on the home server)

Compares how well each model reads the sample photos. Works on Windows, macOS or Linux.

```sh
# Windows: install uv first:  powershell -c "irm https://astral.sh/uv/install.ps1 | iex"
cd backend
uv sync
cp config/models.example.yaml config/models.yaml   # set Strata's Tailscale address and model id
# set the keys in the environment (PowerShell: $env:OPENROUTER_API_KEY="..."; $env:STRATA_API_KEY="...")
uv run shelf models check
uv run shelf bakeoff --endpoints local-qwen,muse-ember
```

The report lands in `reports/bakeoff-<time>/report.md`, with each model's raw output saved so it can be re-scored after the labels are corrected: `uv run shelf score reports/bakeoff-<time>`.

The labels in `datasets/samples/labels.yaml` are a **draft** made from chat-resized photos; treat the numbers as indicative until the real answer key exists.

## Home server

```sh
cd infra
cp .env.example .env      # fill in
docker compose up -d
```

Not yet run on the real server.
