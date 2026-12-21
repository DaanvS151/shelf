# Decisions

Short records of choices made, newest last. Each says what was decided, why, and what would change it.

**D1. Web-first app, Capacitor as the escape hatch.** One TypeScript codebase runs on Android, laptop and TV (3D twin), and can be built and tested in cloud sessions. The camera sits behind its own interface; if the browser camera is not good enough on the user's phone, wrap with Capacitor and swap in a native camera plugin. *Revisit after the camera test on the real phone.*

**D2. Python backend (FastAPI, SQLAlchemy, Postgres).** Best ecosystem for image processing and OCR; Pydantic AI is Python. *Stable.*

**D3. Pydantic AI for all model calls and agents; no custom agent loop.** It gives the loop, tools, validated structured output with retries, provider switching, fallback, approval pauses (deferred tools), evals and tracing. pi (TypeScript, coding-agent oriented) and Open WebUI as an engine were considered and rejected for the backend; Open WebUI becomes a model hub and a chat front end via MCP. *Stable.*

**D4. Models by role, local first.** Roles (`spine_reader`, `detector`, `verifier`, `librarian`) map to endpoint chains in `config/models.yaml`. Local Qwen4-35B-A3B (Strata, OpenAI-compatible) first, OpenRouter (Muse Ember 1.1, Claude for development) as fallback. A health check skips a dead local endpoint instantly; bulk jobs can be set to wait for it. Every result records which model produced it. *Intelligence before cost.*

**D5. One verifier run per detection.** A run that waits for a person must not block the rest of the shelf, and small runs suit a 3B-active local model. Neighbours' readings are given as context. *Revisit if set-level reasoning suffers.*

**D6. Positions are geometry, descriptions are derived.** A placement stores a box in the unit's face frame (mm), orientation and reading order; "3rd from the top of the stack on the left" is generated. Compartments are polygons, so sloped-roof triangles work. *Stable.*

**D7. History is append-only.** `location_event` is the record; `placement` is the current projection. Bad scans can be undone; "last seen" is a query. *Stable.*

**D8. Rescans diff by sequence alignment.** LCS over each compartment's reading order, after assigning observations to specific copies (nearest previous position wins among duplicates; conflicting editions never match). Removing one book doesn't make the rest look moved. *Stable.*

**D9. Books in no database are first-class.** Works, editions and authors may originate from a model reading or manual entry and stay private to the library (`owner_library_id`). Needed for Afrikaans books and old sets. *Stable.*

**D10. Omnibus and containers modelled explicitly.** `edition_content` lists works inside an omnibus edition; `copy.container_copy_id` puts books inside a slipcase or box set; `book_set` + `volume_label` model publisher sets. *Stable.*

**D11. Development in cloud sessions, deployment on the home server.** Work continues while the user travels; the server is a deploy target reached over Tailscale; a GitHub self-hosted runner deploys on push. Photos live in a separate private captures repo. *Revisit if the captures outgrow GitHub.*

**D12. Permissive licences preferred.** Avoid AGPL dependencies (e.g. some YOLO distributions) so a product path stays open.
