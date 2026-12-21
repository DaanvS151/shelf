# Roadmap

Status as of 19 December 2026.

## Phase 0: before the trip (needs the house)
- [ ] Capture everything on the capture checklist (photos, answer key, measurements, room material).
- [ ] Home server ready to run unattended (power, Docker, Tailscale, SSH, Strata).
- [ ] GitHub: private code repo and private captures repo; Claude GitHub App installed on both.
- [ ] Run the spine-reading bake-off on the home server against the local Qwen and OpenRouter.

## Phase 1: foundation (can be done remotely)
- [x] Architecture and data model.
- [x] Location geometry: compartments as polygons, runs and stacks, position descriptions.
- [x] Rescan diff engine: copy assignment (duplicates), moves, new, not seen.
- [x] AI layer: model roles, local-first fallback with health checks, reader, verifier with approvals.
- [x] Database schema and first migration.
- [x] Image tools: quality checks, crops in every reading direction, tiles, perspective correction.
- [x] Draft answer key for the 10 sample photos; scorer; bake-off CLI.
- [~] Book-data adapters: Open Library, Wikidata series, Google Books, ISBN tools (untested against live APIs until network access is allowed).
- [~] Web app prototype: review queue, search, where-is-it (fixture data).
- [ ] Replace draft labels with the real answer key.

## Phase 2: scan and catalogue
- [ ] "Add a location" flow: overview photo, proposed compartment outlines, measurements.
- [ ] Alignment of compartment photos to the overview (de-duplicates overlaps, assigns compartments).
- [ ] Item detection (vision-model grounding first; fine-tuned open detector later from confirmed scans).
- [ ] Scan pipeline jobs: detect → read (all directions) → match → verify → review queue → commit.
- [ ] API endpoints for libraries, locations, scans, review, search; typed TypeScript client.
- [ ] Phone app on real data: capture screen with on-device quality check, review queue, search, where-is-it.
- [ ] Import the pre-trip captures as the initial scan.

## Phase 3: keep it current
- [ ] Rescan: reference-image fast path, diff, change report, accept/fix.
- [ ] Copy status: out, lent, returned; "last seen".

## Phase 4: bookshop mode
- [ ] On-device barcode scan, offline catalogue on the phone, work-level ownership check.
- [ ] Series gaps and wishlist.

## Phase 5: voice librarian and MCP
- [ ] MCP server with library tools (Open WebUI integration).
- [ ] Voice session: speech-to-text on the server, librarian agent, streamed speech.

## Phase 6: 3D twin
- [ ] Units from measurements and photos; books sized and textured from real spines; props.
- [ ] Live "find it" overlay by aligning the camera to the stored compartment photo.
