# MEMORY: Architectural Observations & Design Traits

## 1. Storage & Decoupling
- **Zero-Dependency Fallback**: `backend/database.py` seamlessly falls back to `sqlite:///./omnifeed.db` if PostgreSQL / Redis are unreachable, ensuring frictionless standalone execution.
- **Relational Schema**: `Topic`, `Article`, `ArticleTopic`, `Sentiment`, `Discussion`, and `Source` tables capture cross-referenced topic graphs and social discourse.

## 2. Ingestion & NLP Synthesis
- **Clustering**: Token-based Jaccard similarity ($sim \ge 0.25$) clusters related headlines and descriptions without requiring external cloud embeddings.
- **Entity Extraction**: Capitalized multi-word regex parsing extracts high-confidence named entities (people, organizations, places).
- **Timeline Milestones**: Every correlated article appends a timestamped wire record to `timeline_json`.
- **Local LLM Integration**: `worker/tasks.py` queries `OLLAMA_URL` (`http://localhost:11434/api/generate`) with graceful fallback to deterministic multi-source bullet synthesis.
- **Pipeline is synchronous**: `POST /api/sync/pipeline` runs ingestion + health probes serially (~138s / 10 sources). Any new caller must budget for minutes, not seconds; async job model is the planned fix (see ROADMAP).

## 3. Real-Time Streaming & UX
- **WebSocket Streaming**: Duplex WebSocket route `/api/ws/feed` broadcasts `sync_completed` and `firehose_pulse` events. Requires a WS library (`websockets`) importable by uvicorn at STARTUP - added to `backend/requirements.txt` in v1.0.5 after the live audit found every upgrade failing 404 on fresh installs.
- **Unified Frontend**: Next.js 15 + Tailwind CSS v4 in `frontend/src/app/page.tsx` consolidates all navigation, search, filters, pagination, and modal deep-dives onto a single screen. Note: the `Dashboard` component is a single ~3000-line unit (complexity 531, fan-out 258) - refactor candidate, all behavior changes there need the full UI sweep.
- **Offline-First Cache Mirrors**: ~23 `catch (_) {}` sites in `page.tsx` are INTENTIONAL localStorage mirrors (canonical state lives in React state / IndexedDB / backend). Keep the `/* why */` annotations when touching them; do not add error toasts to mirror writes. Exceptions: the durable bookmark-annotation write (~L745) and autopilot toggle (~L1538) must surface failures (TODO P1).
- **PWA & Desktop**: Service worker (`frontend/public/sw.js`) and Tauri v2 desktop scaffolding (`frontend/src-tauri/`) provide offline caching and native app builds.

## 4. Versioning & QA
- **Single-Source Versioning**: `VERSION.md` is the only place the version string lives. `backend/main.py` reads it at runtime; `frontend/next.config.ts` reads it at build time (`NEXT_PUBLIC_APP_VERSION`); Tauri manifests mirror it and must be bumped alongside. UI badge renders uppercase via CSS - DOM probes match `/^v/i`.
- **QA Harness**: `scripts/qa_api_sweep.py` (all API routes, non-destructive, labeled `[QA-AUDIT-TEST]`, never calls shutdown) + `scripts/qa_cdp_audit.py` (Edge CDP :9222 telemetry listeners before navigation). Run both before releases. Gotcha: the CDP click-sweep triggers real pipeline runs (Autopilot/Delta buttons) - budget 138s+ per click or use a light probe.
- **Pipeline Jobs (v1.0.6)**: `POST /api/sync/pipeline/async` + `GET /api/sync/pipeline/jobs/{id}`. The sync endpoint stays for scripts. Job registry is in-memory (FIFO cap 20) - jobs do not survive a restart.
- **FastAPI gotcha**: `response_model` STRIPS undeclared fields from responses. New response keys must be added to the schema class (e.g. `pollable_sources`/`idle_count` on `SourceHealthSummaryResponse`) or they silently vanish - cost one debugging round in v1.0.6.
- **SQLAlchemy typing (v1.0.6)**: `backend/models.py` uses `Mapped[]/mapped_column()`; non-PK fields are `Mapped[Optional[...]]` to preserve the legacy nullable=True DDL. Keep new models in this style - legacy `Column()` class attrs poison use-site typing with ~1 false positive each.
- **Idle semantics**: sources with empty URLs are non-HTTP transport listeners (firehose); they report `idle` and are excluded from uptime math. Do not reintroduce them as "unreachable".
- **Pipeline jobs (v1.0.7)**: `/async` coalesces onto an in-flight job (`coalesced: true`) - callers should treat that as success and poll the returned job. Fetches are parallel; persistence is SERIAL and plan-ordered (Jaccard clustering needs deterministic order; SQLAlchemy sessions are not thread-safe).
- **Feed timestamps**: `_parse_pubdate()` in `worker/tasks.py` is the single source for article `published_at` (RFC822 + ISO-8601, naive-UTC storage to match legacy rows). Never stamp ingestion time again - it flattens timeline ordering.
- **Lint gate**: `frontend/eslint.config.mjs` is a real flat config (`@typescript-eslint/parser` + `@next/eslint-plugin-next` + bug-class rules). `npx eslint "src/**/*.{ts,tsx}"` must exit 0. Keep new catch bindings named `_x` or omit the binding entirely.
- **Rebuild = restart for Next.js**: `next start` caches its build manifest at boot; rebuilding `.next` under it serves HTML referencing deleted chunks (400 on `page-*.js`, blank page, stale version badge). Always restart the server after a rebuild, and when the UI renders 0 topics, check for a stale build before suspecting the app.
- **Playwright against the live app**: never wait for `networkidle` (open WS + autopilot polling means it never settles) - wait on concrete selectors; poll IndexedDB reads (mirror writes are async); force UTF-8 stdout on Windows consoles.
- **Blank-dashboard failure family (4 causes, all fixed by v1.0.13)**: the "0 topics / blank page" symptom has four distinct root causes: (1) stale chunks — `next start` serves HTML referencing a deleted `page-*.js` after a rebuild -> restart the server; (2) dead backend — console `ERR_CONNECTION_REFUSED` on :8000 -> restart uvicorn; (3) export clobber — `build:tauri-web` used to overwrite the server-mode `.next` -> `next.config.ts` now splits `distDir` (`.next-tauri`), do not remove that split; (4) stale server — a restart silently failing and leaving the old listener up. ONE CHECK DIAGNOSES ALL FOUR: fetch `/`, extract `chunks/app/page-<hash>.js`, confirm that file exists in `.next/static/` (mismatch = cause 3 or 4), then confirm `/api/system/status` is 200 (cause 2).
- **Downloads/exports**: use a synthetic anchor (`a.target="_blank"; a.rel="noopener noreferrer"`) with a fail-closed origin assertion, never bare `window.open(url...)` - popup-blocker immune and the origin guard is explicit.
- **Hook decomposition convention** (v1.0.9): feature hooks live in `frontend/src/hooks/`, own their persistence contract documented in the docstring, and take injected deps (`onAlert`, `topics`) instead of reaching for Dashboard state.
