# Shelf: architecture (v0.1)

*Working name. Initial design, 19 December 2026. Open questions are listed at the end.*

Shelf is a home-library app: it scans bookshelves with a phone camera, identifies every book, records exactly where each physical copy sits, keeps those positions current as books move, and lets you search, explore and check "do I already own this?" in a bookshop. Later it adds a voice librarian and a 3D digital twin of the bookcases.

## 1. Goals

- **Know every book and where it is.** Position precise enough to walk up and put a finger on it.
- **Keep it current cheaply.** A rescan of a compartment is one photo; the app reports what changed.
- **Agent first, human last.** Models read and verify; a person only confirms what the agent cannot settle.
- **Intelligence before cost.** Use the strongest available model for each job; cost is a secondary concern because the primary model runs locally.
- **No vendor lock-in.** Any model behind an OpenAI-compatible API works; open data sources; open-source libraries (permissive licences preferred over AGPL so a product path stays open).
- **Fast.** Search, "where is it" and "do I own this" answer instantly and offline from data on the phone.
- **Built like a product.** Multi-tenant from day one, self-hostable, containerised.

Non-goals for v1: social features, reading-progress tracking beyond read/unread, e-books.

## 2. System overview

```
 Phone (web app, installable; Capacitor wrapper optional)        Home server (Docker Compose, Windows 10 + WSL2)
 ├─ local catalog (SQLite in the browser)  ◄──── sync ────►      ├─ api      FastAPI: REST + MCP server
 ├─ camera capture + on-device barcode scan                      ├─ worker   scan pipeline jobs, agents
 ├─ review queue, search, where-is-it                            ├─ postgres catalog, locations, events
 ├─ 3D viewer (three.js)                                         └─ storage  photos and crops (disk / S3-compatible)
 └─ voice UI                                                              │
                                                     ┌────────────────────┴──────────────────┐
                                           Models (by role, with fallback)          Book data sources
                                           ├─ local: Qwen4-35B-A3B via Strata       ├─ Open Library (primary)
                                           │   (OpenAI-compatible, over Tailscale)  ├─ Wikidata (series, authors)
                                           └─ cloud: OpenRouter (Muse Ember 1.1,    ├─ Google Books (optional)
                                               Claude for development)              └─ own records (Afrikaans etc.)
```

Everything server-side runs in containers on the home server and is reached over Tailscale. Nothing is exposed to the public internet.

## 3. Components

### 3.1 Phone app
- **Web-first:** TypeScript + React + Vite, installable PWA. If the browser camera proves too limited on the user's phone (focus, lens choice, background uploads), the same app is wrapped with Capacitor and the camera module is swapped for a native plugin. The camera sits behind its own interface from day one so that swap is contained.
- **Local-first data:** the full catalog (a few MB) lives on the phone in SQLite (WASM, stored in OPFS). Search, where-is-it and do-I-own-this never wait on the network. Photos and crops are fetched on demand and cached.
- **On-device work:** barcode scanning (zxing, compiled to WASM, in a Web Worker), capture quality checks (blur, tilt, glare) before upload.
- **3D:** three.js (React Three Fiber), instanced meshes and a texture atlas of real spine crops.

### 3.2 API server
- Python 3.13, FastAPI, SQLAlchemy 2, Alembic, Pydantic v2.
- REST API generated into a typed TypeScript client (OpenAPI).
- Also exposes an **MCP server** (Streamable HTTP) with library tools (`search_library`, `where_is`, `book_info`, `series_gaps`), so Open WebUI, Claude Desktop or any MCP client can chat with the library.

### 3.3 Worker
- Runs the scan pipeline as background jobs (Postgres-backed queue to start; durable-execution integration later if needed).
- The phone uploads and moves on; results arrive in the review queue while the user keeps scanning.

### 3.4 AI layer
- **Pydantic AI** provides the agent loop, tool calling, structured output with validation and retries, provider switching, approval pauses (deferred tools), streaming, evals (pydantic-evals) and OpenTelemetry tracing. We write tools, prompts and output schemas; no custom loop code.
- **Models are assigned by role**, each role mapping to an ordered list of model endpoints (first available wins via `FallbackModel`):

| Role | Job | Default chain |
|---|---|---|
| `spine_reader` | Read one spine crop (or a compartment tile) into structured text | local Qwen4 → OpenRouter |
| `verifier` | Check readings against candidates, neighbours and set clues; decide or shortlist | local Qwen4 (high reasoning) → OpenRouter |
| `detector` | Find item boxes and orientations in a compartment photo | local Qwen4 → OpenRouter |
| `librarian` | Voice/chat assistant over the library | local Qwen4 → OpenRouter |
| `embedder` | Text embeddings for semantic search | local (later) |

- **Per-job fallback policy:** interactive jobs (voice, bookshop, single-compartment rescan) fall back to cloud immediately; bulk jobs (first full scan, re-verification) can be set to wait for the local model.
- **Health check:** the local endpoint is probed periodically so a powered-off machine switches to fallback instantly instead of on timeout.
- **Provenance:** every model output stores the model name, prompt version and time. When a stronger model is configured, low-confidence results can be re-checked.
- **Portability:** local and OpenRouter endpoints are OpenAI-compatible. Claude can be reached via OpenRouter (or natively through Pydantic AI). Swapping models is configuration.

### 3.5 Book data
- **Open Library** (primary): search, editions vs works, covers.
- **Wikidata**: series membership and order (P179 + P1545), author information.
- **Google Books** (optional toggle; free but not open).
- **Own records**: many books here (Afrikaans titles, Huisgenoot cookbooks, old sets) are in no database. The app creates its own work/edition records from spine and cover photos; these are first-class.
- Every source sits behind one adapter interface; responses are cached so each book is fetched once.

### 3.6 Storage
- Postgres for everything structured. Use Docker named volumes (not Windows bind mounts) for performance.
- Photos: original captures, normalised copies, spine crops, cover photos. Local disk to start, S3-compatible later (the code uses a storage interface).

## 4. Data model

Tenancy: every row belongs to a **library** (a household); users are **members**. Shared per library: books and locations. Per user: read status, rating, notes, wishlist.

**Books**
- `work`: the abstract book ("The Book Thief"). Authors, original language, series memberships.
- `edition`: a published form (ISBN, publisher, year, format, language, physical dimensions if known).
- `copy`: one physical item you own. Has an edition (or only a work if the edition is unknown), condition, acquisition notes, reference spine image.
- `copy_content`: a copy can contain **several works** (Grolier Classics volumes, Heinemann/Octopus and "Treasury of World Masterpieces" omnibuses, Die Uile Omnibus).
- `copy.container_id`: a copy can sit **inside a container copy** (Dover Shakespeare slipcase, Treasure Island + King Arthur slipcase).
- `set` / `set_member`: publisher sets and numbered volumes (C J Langenhoven vols 1-16, Reader's Digest classics). Helps the verifier ("this matches the set's spine design") and allows "volume 13 is missing".
- `series` / `series_entry`: narrative series with positions (Discworld, Die Uile).
- Duplicates are simply several copies of one work or edition.

**Locations**
- `room` → `unit` → `compartment`.
- A **unit** is a freestanding bookcase, a built-in, or a simple container (nightstand, box). Simple units track membership only, not positions.
- A unit has a **face frame**: a 2D coordinate system in millimetres on its front (origin top-left). Compartments are **polygons** in that frame (bookcase B has triangular compartments under the roof slope).
- Compartment labels: `<bookcase>-<unit column>-<row>[a|b]`, e.g. `A-2-3`, `A-1-1b`.

**Placements and history**
- `placement`: where a copy currently is: compartment, box in the face frame, orientation (upright, flat, leaning, face-out), group (an upright run or a flat stack) and order within the group. Human-readable descriptions ("3rd from the top of the stack on the left") are generated, never stored.
- `location_event`: append-only history (placed, moved, not seen, marked out, lent, returned, removed). The current placement is a projection of events, so a bad scan can be undone and "last seen 12 March on B-3-2" is a query.
- `prop`: non-book objects on shelves (pot, Buddha, chess pieces, notebooks), kept out of the catalog but stored with positions so the 3D twin looks like the real bookcase.

**Scanning**
- `scan_session` (who, when, scope) → `capture` (one photo, quality report, alignment to the unit's overview) → `detection` (box, orientation, item kind, readings, candidates, decision, status, provenance) → `review_item` (what the human needs to decide).

## 5. Scan pipeline (initial scan)

1. **Set up the unit once** (the "add a location" flow): room, unit, overview photo; the app proposes compartment outlines (including odd shapes) and the user corrects them; a few measurements or a marker/card in frame give the scale.
2. **Capture**: one photo per compartment (plus half-compartment close-ups for tiny gilt lettering). On-device quality check asks for an immediate retake if blurry, tilted or glary.
3. **Align**: each capture is registered to the unit overview (feature matching + homography). This assigns compartments automatically and lets overlapping photos be de-duplicated by position.
4. **Detect**: find every item's box and orientation, classify book / container / non-book. Vision-model grounding first; a fine-tuned open detector later, trained on the confirmed scans.
5. **Read**: each crop is read in all plausible text directions (horizontal for stacks, top-to-bottom, bottom-to-top). The reader extracts title, author, publisher, volume number, set name, language, and any ISBN printed on the spine (old Penguins, Dover).
6. **Match**: ISBN first; otherwise catalog, then Open Library / Wikidata / Google Books, ranked by fuzzy title + author matching.
7. **Verify (agent)**: the verifier sees the readings, candidates, neighbours, set clues and its own tools (re-read at higher resolution, search again, compare cover). It either decides, or produces a ranked shortlist with a short rationale.
8. **Human review**: only undecided items reach the review queue. Confirming is one tap; a rejection with a hint ("it's the sequel") goes back to the agent, which retries (Pydantic AI deferred tools: approval required below the confidence threshold).
9. **Commit**: placements written as events; confirmed crops become each copy's reference image (used for rescans, the 3D texture and the test set).

## 6. Rescan and change report

1. Scope = the compartments covered by this scan session.
2. Detect and align as above.
3. **Fast path:** compare each new crop with the reference crops of the copies expected in that compartment (image similarity). Matches are confirmed by the verifier with context; uniform leather sets (identical spines) always go through reading, because images can't tell those volumes apart.
4. Unmatched items go through the full read/match/verify path.
5. **Assign copies**: when several copies share an identity (duplicates), prefer the copy last placed nearest to the observed position.
6. **Diff** each compartment's previous and new reading order (sequence alignment, like a text diff): unchanged, moved within, moved in from another compartment, moved out, new, not seen, unidentified.
7. "Not seen" first checks whether the copy appeared elsewhere in the same session; otherwise the user is asked: out, lent, or gone?
8. Report: "A-2-3: 2 new, 1 moved in from A-1-1, 1 not seen, 31 unchanged". Accept all or fix items.

## 7. Other features

- **Search**: instant on-device full-text (title, author, series, publisher, notes), typo-tolerant, English and Afrikaans; semantic search later via embeddings.
- **Where is it**: v1 shows the compartment photo with the book highlighted and a breadcrumb; v2 live camera overlay by aligning the camera frame to the stored photo (no LiDAR or ARCore needed).
- **Bookshop mode**: on-device barcode scan; cover recognition as backup; work-level matching so other editions count; series gaps ("you own 1, 2, 4; this is 5; missing 3"); wishlist. Works offline for books you own.
- **Voice librarian**: speech-to-text on the home server (Whisper), `librarian` agent with library tools, streamed speech output (Kokoro/Piper or the phone's voice). Owned books are recognised locally so the first sentence starts within about a second.
- **3D twin**: units modelled from measurements and the rectified photos; each book sized from the photo and textured with its real spine; props from the `prop` table; per-unit materials from close-up photos of the wood/paint.
- **MCP server**: the library as tools for Open WebUI and other assistants.

## 8. Evaluation

- **Answer-key compartments** (photographed book by book: cover, barcode or copyright page) are ground truth.
- Every model, prompt or pipeline change runs against them (pydantic-evals) and reports accuracy, latency and cost per model and role.
- **Bake-off CLI** (`shelf bakeoff`) runs the spine reader over a dataset with several model configurations and writes a comparison report. Runs anywhere with Python, including the home server against the local model.

## 9. Deployment and operations

- **Home server**: Windows 10 + Docker Desktop (WSL2). Docker Desktop only starts after login, so either auto-login or run the Docker engine as a service inside WSL2. BIOS "power on after power loss", no sleep, smart plug as last-resort power cycle.
- **Network**: Tailscale only (unattended mode, key expiry disabled for the server). Windows 10 no longer receives security updates; keep it off the public internet.
- **Deploys**: GitHub Actions self-hosted runner on the server (outbound connections only) pulls and runs `docker compose up -d` on push to `main`.
- **Backups**: nightly `pg_dump` + photo folder to a second disk or cloud bucket. Original captures are irreplaceable and are backed up first.

## 10. Security and privacy

- No public exposure; Tailscale ACLs; API keys for the model endpoint.
- Photos show the inside of the home: they stay in private storage; cloud model calls send only crops or compartment photos.
- Secrets never in the repo; `.env` on the server, network secrets in cloud dev environments.

## 11. Development workflow

- Development happens in Claude Code cloud sessions against GitHub; the home server is the deployment target.
- Two private repos: code, and captures (photos stay out of the code repo).
- Cloud sessions reach OpenRouter and the book-data sources; they cannot reach the Tailscale network, so local-model checks run on the server (bake-off CLI over SSH).

## 12. Open questions

1. Departure date (decides how much of the capture plan fits).
2. Printer available for shelf-ID markers? (Otherwise sticky notes + a bank card for scale.)
3. Is Strata on the home server or a separate PC? Windows 10 Home or Pro?
4. Any compartments two rows deep?
5. Final app platform: web-first assumed; decided by the camera test on the user's phone.
6. Product name.
