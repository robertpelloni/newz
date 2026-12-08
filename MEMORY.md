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
- **QA Harness**: `scripts/qa_api_sweep.py` (all 25 API routes, non-destructive, labeled `[QA-AUDIT-TEST]`, never calls shutdown) + `scripts/qa_cdp_audit.py` (Edge CDP :9222 telemetry listeners before navigation). Run both before releases. Gotcha: the CDP click-sweep triggers real pipeline runs (Autopilot/Delta buttons) - budget 138s+ per click or use a light probe.
