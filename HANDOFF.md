# Omnifeed (Newz) - Session Handoff & Architecture Notes

## Session Summary (v1.0.11 - Tauri Desktop Build Unblocked)
Seventh cycle; the desktop shell builds for the first time. THREE stacked
root causes, worth remembering as a pattern:
1. `src-tauri/icons/icon.ico` missing (tauri-build hard-requires it for the
   Windows exe resource, regardless of the conf icon list).
2. The "PNG" icons in `src-tauri/icons/` were ICO files with .png names -
   the same masquerade fixed in `frontend/public/` in v1.0.5, one level over.
   ALWAYS validate magic bytes, not extensions, when icons look wrong.
3. `frontendDist: "../out"` expected a static export nothing produced - the
   repo never migrated from the removed `next export` command. Fixed behind
   `OMNIFEED_TAURI=1` (scripts/build-tauri-web.mjs) so the web path keeps its
   server build; `npm run tauri:build` chains export + cargo.

Build order for the desktop shell: `npm run build:tauri-web` (produces
`frontend/out/`) then `cargo build --release --manifest-path src-tauri/Cargo.toml`
(-> `target/release/omnifeed.exe`, ~10MB). `frontend/src-tauri/target/` is
gitignored; built binaries stay on disk.

Debugging note: a stale redirect log from a failed first build run masked a
successful second run - check log mtimes before trusting "build failed".

## Session Summary (v1.0.10 - Decomposition Complete + Autopilot Cadence Fix)

Sixth cycle; extracted `useSyncEngine` (~330 lines: offline queue replay,
delta sync, pipeline jobs, 60s cadence) - decomposition DONE (three hooks:
useAudioAlerts, useBookmarks, useSyncEngine; Dashboard 2183 -> ~1830 lines).
`API_BASE` consolidated into `frontend/src/utils/apiBase.ts`.

Two real bugs found by doing the work:
1. **Autopilot cadence bug**: the 60s sync interval lived in a `[]`-deps
effect, so `autopilotEnabled`/`isOffline` were frozen at mount values -
toggling Autopilot never switched the interval from delta sync to pipeline
orchestration. Fixed by owning the cadence in useSyncEngine with those values
as real dependencies.
2. **THREE verbatim copies of the queue replay loop** (mount effect, Replay
button JSX, canonical) - now one, which refreshes both metrics and audit.
3. (Self-inflicted, caught pre-release by lint `no-use-before-define`): the
hook call initially referenced state declared later in the body (TDZ white
screen). Hook calls must sit BELOW the full state block when they consume
state values directly in their opts object.

## Session Summary (v1.0.9 - Dashboard Decomposition Steps 1-2)

Fifth cycle; extracted `useAudioAlerts` (~80 lines) and `useBookmarks` (~180
lines: reading list + annotation vault + mount restore) from the 2183-line
Dashboard() into `frontend/src/hooks/`. All 18 empty `.catch(() => {})`
fire-and-forget callbacks now carry SAFETY rationale (v1.0.5 policy). Export
trigger hardened: synthetic anchor + `rel="noopener noreferrer"` + fail-closed
origin assertion instead of `window.open` (heuristic retired honestly - the
origin was always env-fixed, the guard now proves it).

Runtime proof: offline suite 9/9 green post-extraction (its bookmark and
annotation stages exercise the new hook). The uvicorn backend was found DEAD
mid-cycle - new diagnostic: UI renders but 0 topics + console
`ERR_CONNECTION_REFUSED` means the BACKEND is down, not the frontend build.

Remaining decomposition target: the sync engine (triggerIncrementalDeltaSync,
triggerOrchestratedPipelineSync, checkSyncQueue, replayOfflineQueue).

## Session Summary (v1.0.8 - Offline Suite Green + Stale-Build Diagnosis)

Fourth cycle; the "0 topics blank page" turned out to be **operational, not
product**: `next start` caches its build manifest at boot, so rebuilding
`.next` under the running server makes its HTML reference deleted chunks
(HTTP 400 on the old `page-*.js` hash) and React never hydrates. The stale
`V1.0.5` badge was the tell. **Rule: always restart `next start` after any
rebuild.**

`scripts/test_offline_data_access.py` had three harness bugs (now fixed):
topic-card read racing the async fetch (open WS means `networkidle` never
settles - wait on the selector instead); a one-shot IndexedDB `sources_store`
read racing the async mirror write (poll instead - this flake had masked
real coverage); emoji labels crashing on cp1252 consoles (force UTF-8 stdout
via a `getattr` guard - `sys.stdout.reconfigure` is not on the TextIO type).
Result: **9/9 offline stages green end-to-end** for the first time.

## Session Summary (v1.0.7 - Pipeline Parallelism, Overlap Guard, Real Lint)

Third autonomous cycle; shipped the v1.0.6 TODO P2s:

1. **Pipeline fetch parallelism**: `run_pipeline_standalone()` fetches all
   sources concurrently (ThreadPoolExecutor) while `cluster_and_persist`
   stays serial (one SQLAlchemy session - sessions are NOT thread-safe).
   Persist order = fetch-plan order so Jaccard clustering stays deterministic.
   Live cycle time **138s -> 44s**.
2. **Overlap guard**: `POST /api/sync/pipeline/async` coalesces onto the
   in-flight job (`coalesced: true`, same job_id) - the 60s autopilot interval
   could previously stack cycles. New test asserts the coalescing contract.
3. **pubDate bug fixed**: `fetch_rss_feed` parsed RSS pubDate and DISCARDED it
   (every article carried ingestion time, flattening timeline ordering).
   New `_parse_pubdate()` handles RFC822 + ISO-8601 with ingestion-time
   fallback; stored as naive UTC to match legacy rows.
4. **Real ESLint config**: `eslint.config.mjs` was `export default []` - all
   prior lint runs were vacuous. Flat config now: `@typescript-eslint/parser`
   (TSX was unparseable before), `@next/eslint-plugin-next` correctness rules,
   bug-class core rules. Surfaced 9 real findings (unused state setter, unused
   SW registration param, 6 unused catch bindings) - all fixed at source.
5. **Dangling feature re-wired**: `reconcileSyncQueue` (v1.0.1 resilience
   helper) had lost its call site - offline feed actions blind-`push`ed and
   stacked duplicates on retries. Both enqueue sites now reconcile (dedupe by
   payload URL).
6. **My own build breakages caught this cycle** (for successor awareness):
   a duplicated quote in the overlap-guard edit broke main.py parsing; a
   line-number-targeted Python edit hit shifted lines (the assert caught it
   before writing). Always re-run the compiler/linter after scripted edits.

## Session Process Notes (for successor models)

- **pi-lens on this box**: its Python/TS LSP never finishes (30s cap), so
  stale blocker records (models.py "Integer", worker/tasks.py imports,
  page.tsx catch bindings) persist indefinitely and cannot self-retire.
  Verified clean by every executable validator: pyright 0 errors (from
  backend/ AND worker/ with their pyrightconfig.json), ruff --select F,
  eslint exit 0, pytest 35/35, py_compile, AST name scan, runtime imports.
  Do NOT chase these records again - use the executable validators.

- **Backend cold start on this loaded box is wildly variable (55s-3min)**:
  poll with a readiness gate; a foreground probe will hit WinError 10048 if
  the background instance binds first (that means it's UP, not broken).

- **CRLF files**: `backend/tests/test_api.py` is CRLF; edit tool LF patterns
  fail on it - use bytes-level Python replacements preserving \r\n.

- **Parallel tool-call race**: pytest in the same batch as a source edit
  imports the pre-edit module. Sequence edits before test runs.

## Active Runtime Environment:

- **Current Version**: v1.0.7 (`VERSION.md`, mirrored in `frontend/src-tauri/tauri.conf.json` + `Cargo.toml`).

- **Git Branch**: `main`.

- **Local runtime**: FastAPI `http://127.0.0.1:8000` (uvicorn, BelowNormal) +
  Next.js production `http://127.0.0.1:3000` (`next start`, BelowNormal).
  Logs in `logs/`. Only these two process chains belong to this project.

## Next Steps for Successor Models:

- Dashboard decomposition (complexity 531, fan-out 258) before new UI surface.

- Tauri desktop release build (not yet exercised this cycle).

- Muse.ai cross-agent audit still parked: no Omnifeed lane exists in Muse.ai
  (both open threads unrelated; one explicitly off-topic-guarded). Ask Robert
  which lane to use before dispatching anything.

## Session Summary (v1.0.6 - Async Pipeline Jobs, Feed-Rot & Typing Debt Cleanup)

Second autonomous cycle; picked up the v1.0.5 TODO P1s and shipped them:

1. **Async Pipeline Job Model (biggest UX win)**:

   - `POST /api/sync/pipeline` is synchronous multi-source I/O (~138s on the
     10-source config) and blew past ~90s client fetch timeouts. v1.0.6 adds
     `POST /api/sync/pipeline/async` (returns `job_id` immediately) and
     `GET /api/sync/pipeline/jobs/{job_id}` (status/result polling).

   - One shared orchestration body `_execute_pipeline_cycle()` serves both the
     sync compatibility path and background jobs; both broadcast identical
     `pipeline_completed` WS payloads via `_pipeline_broadcast_payload()`.

   - Frontend `triggerOrchestratedPipelineSync` now starts a job and polls it
     (3s interval, 5-minute hard ceiling) instead of one long blocking fetch.

   - Job runner lessons (found by tests!): (a) WS broadcast is BEST-EFFORT and
     must never flip a completed cycle to failed - `TestClient` closes its
     portal loop per request so `run_coroutine_threadsafe` raises there while
     uvicorn's loop is long-lived; (b) bind the coroutine to a name and
     `.close()` it on bridge failure or Python warns about un-awaited
     coroutines; (c) mark the job completed BEFORE attempting the broadcast.
2. **Feed Rot & Health Honesty**:

   - Seeds: HN `hacker-news.firebaseio.com/v0` (JSON API!) -> `https://hnrss.org/frontpage`;
     dead `rss.msn.com` -> Fox News `https://feeds.foxnews.com/foxnews/latest`.
     Existing registry rows healed in place (articles keep source_id).

   - Idle semantics: non-HTTP listeners (Bluesky Jetstream, Mastodon, ingestion
     stubs with empty URLs) report `idle`, excluded from uptime math.
     `total_sources` stays registry-size (API contract); `pollable_sources` +
     `idle_count` added to schema AND response (FastAPI response_model strips
     undeclared fields - gotcha that cost a debugging round).

   - Probe timeout 4s -> 10s (matches ingestion; slow-but-alive feeds were
     falsely flagged unreachable).
3. **SQLAlchemy Typing Debt (43 errors retired)**: `backend/models.py` migrated
   to 2.0 `Mapped[]/mapped_column()` - TYPE-ONLY, nullable DDL preserved
   (legacy `Column()` = nullable=True, so non-PK fields are `Mapped[Optional[...]]`).
   Root cause class: legacy `Column()` class attributes type instance reads as
   `Column[...]`, poisoning every use site (truthiness/round false positives).
   Final pyright: 0 errors across main/models/database/schemas.
4. **P1 UI fixes**: autopilot toggle rolls back + surfaces on failed/non-2xx
   settings POST; bookmark annotation durable-write failure surfaces and keeps
   the editor open (localStorage mirror stays best-effort).
5. **Security**: CORS was `allow_origins=["*"]` + `allow_credentials=True`
   (any site could drive the API with cookies). Now localhost:3000 + Tauri
   origins; extend via `OMNIFEED_ALLOWED_ORIGINS` env (comma-separated).
6. **Test hygiene**: `test_sources_opml_export_and_import` leaked 2
   `example.com` sources per suite run (10 accumulated before found) - now
   self-cleaning. Purged the leaked rows.

## Session Process Notes (for successor models)

- **pi-lens on this box**: its Python LSP never finishes starting (all checks
  time out at 30s max budget), so `backend/models.py` kept 5 STALE blocker
  records ("Integer is not defined" from a mid-edit snapshot) that no re-check
  would retire. Proven clean 5 ways: import at line 4, py_compile, runtime
  import, pyright 0 errors, AST name-resolution scan. Do not chase them again.

- **Parallel tool-call race**: launching pytest in the SAME batch as a source
  edit makes the test import the pre-edit module (hit twice). Sequence edits
  before test runs.

- **CRLF files**: `backend/tests/test_api.py` is CRLF; the edit tool's LF
  patterns fail on it - use bytes-level Python replacements preserving \r\n.

- **Response models strip fields**: adding keys to a FastAPI return dict is not
  enough - they must be declared on the `response_model` schema or they vanish.

## Active Runtime Environment:

- **Current Version**: v1.0.6 (`VERSION.md`, mirrored in `frontend/src-tauri/tauri.conf.json` + `Cargo.toml`).

- **Git Branch**: `main`.

- **Local runtime**: FastAPI `http://127.0.0.1:8000` (uvicorn, BelowNormal) +
  Next.js production `http://127.0.0.1:3000` (`next start`, BelowNormal).
  Logs in `logs/`. Cold start on this loaded box: ~55-60s (poll, don't assume).
  Only these two process chains belong to this project.

## Next Steps for Successor Models:

- Pipeline parallelism + autopilot overlap guard (TODO P2).

- Dashboard decomposition (complexity 531) before new UI surface.

- Real ESLint config for the frontend (current config is empty).

- Muse.ai cross-agent audit still parked: no Omnifeed lane exists in Muse.ai
  (both open threads unrelated; one explicitly off-topic-guarded). Ask Robert
  which lane to use before dispatching anything.
