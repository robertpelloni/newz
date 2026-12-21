# Omnifeed (Newz) - Session Handoff & Architecture Notes

## Session Summary (2026-12-21 loop 29m continued — fresh-build badge fix + full re-verify, v1.0.41)

No source changes (code already correct); the running bundle was stale (badge v1.0.40, chunk page-2dc67509927ea6fd). Rebuilt frontend (next build exit 0, below-normal), cycled the tray-owned Next listener by PID-ownership check, now serving v1.0.41 badge with fresh chunk page-70e4a9ea2f0baf02. Re-verified: backend pytest 35/35, eslint 0, tsc 0, backup 4/4, client-storage-sync 6/6, migration-idempotency 5/5, QA API sweep 19/19 0 non-2xx (DB 539->542 articles, 320->321 topics via labeled sweep runs), backend healthy v1.0.41 + frontend Omnifeed HTML identity-verified on :3000. CDP :9222 reachable (no Muse.ai/Omnifeed lane — sweep still parked for Robert's lane choice); WS exception-channel re-probe and full click-sweep not run (clicks fire real ~44s pipeline cycles). Secrets placeholders only. Tree clean except untracked user fleet files (left alone).

## Session Summary (2026-12-21 loop 29m — P0 hydration fix + green gates, v1.0.41)

Shell recovered via escalated route (early `windows_elevated setup_required` cleared; `require_escalated` probes green thereafter). Git: `main...origin/main` in sync, no submodules output; 3 prior-pass doc edits (HANDOFF/ROADMAP/TODO +24) kept; ~60 untracked fleet-*/section-*/report files left alone (user property, not ours).

Shipped v1.0.41: ParitySidebar hydration #418 root-caused (lazy localStorage initializers vs server prerender; corroborated collapsed=1 in-profile) and fixed to default-first + useEffect restore. Gates green: backend pytest 35/35 (124s), QA API sweep 19 calls 0 non-2xx (DB 295->310 topics via labeled sweep runs), eslint 0, tsc 0, CDP light probe clean (85 buttons/2 inputs, zero console/log/network failures, 0 broken images, fresh page hash 2dc67509927ea6fd verified on disk). Backlog invariant files 23/23 green (12s) - TODO boxes stay UNTICKED (live passes still open). Muse.ai sweep BLOCKED: generic https://muse.ai/ tab only, no Omnifeed lane - needs Robert's lane choice (per prior parking note). Full click-sweep not run (fires real ~44s pipeline cycles per click; light probe is the documented substitute). No pushes/deploys/sends; no secrets touched (placeholders only).

Next: commit + push v1.0.41 (this entry included); then Tier 2 live passes (backup runbook boxes, version-skipped upgrade, reconnect/out-of-order, fault-injection); Muse.ai lane + multi-model debate still needs Robert; :3000 ownership still pending.

## Session Summary (2026-12-21 loop 29m continued — read-only gap extraction, shell-down)

Tier priorities (single project in CWD): Tier 1 core — Omnifeed dashboard + ingestion + API/WS (majority effort when shell returns); Tier 2 supporting — feed health/dead-letter, offline vault/sync, PWA/Tauri packaging; Tier 3 horizon (never starve) — variant harness, mobile wrapper, whitelabel tokens (draft contracts only, baseline slice).

Gap extraction vs VISION.md + COMPETITIVE_PARITY.md (all read-verified, no execution): tenet 1 multi-source + tenet 2 clustering/provenance + tenet 3 single-page dashboard + tenet 4 offline fallback all PRESENT (30 routes, Jaccard 0.25, timeline/entities JSON, ParitySidebar/LayoutSwitcher/displayMode 9+6, keyboard parity, SQLite/PWA/Tauri/IndexedDB). Open parity gaps proposed in TODO (NOT started, needs Robert scope): Boards, Recently Read, Archive/tags, multi-membership folders, reading time/progress, Translate/Tags/Full-content, 5-layout vs our 3, mark-all-older-than + grouping, per-feed layout memory. ROADMAP P2/P3 boxes (variant, mobile, whitelabel) stay OPEN — draft docs only, no live pass.

Secrets locations (placeholders only, values never copied): docker-compose.yml POSTGRES_PASSWORD, deploy_db.sh + backend/alembic.ini + docs/BACKUP_RESTORE.md + docs/MIGRATION_IDEMPOTENCY.md placeholder `postgresql://user:password@localhost/omnifeed`.

Blocked legs (shell sandbox `windows_elevated setup_required`): no git fetch/pull/submodules, no builds/tests, no Edge CDP :9222, no Muse.ai sweep, no commit/push/deploy. Doc edits in this entry (ROADMAP/TODO/HANDOFF) are uncommitted. Next: rerun shell-gated legs on recovery, then live-verify the four TODO backlog items before ticking anything.

## Session Summary (v1.0.40 - density shipped + ingestion P0 fixed, 2026-12-21)

Loop 29m cycle, shell-capable. Shipped v1.0.40: density Comfortable/Compact
(parity line 54) plus a P0 product fix - `topics.embedding_vector` was NOT NULL
on fresh `create_all` DBs (v1.0.6 Mapped[] migration missed the Optional; the
alembic initial schema says nullable=True and nothing ever sets the column),
so every new-topic insert failed and firehose/pipeline returned HTTP 200 with
error bodies. One-word model fix; Postgres needs no migration. Proof:
backend pytest 34/34, QA API sweep 19/19 with live success bodies, CDP light
probe zero console errors / zero failed requests, UI pipeline cycles grew the
DB 254 -> 295 topics. Also fixed the stale `test_feed_source_health_ping`
assertion (accepts `idle`). No pushes/deploys/sends beyond the versioned
commit below; Muse.ai second leg still blocked (no newz lane - needs Robert);
TODO P1/P2 backlog (backup, migration idempotency, storage sync, adversarial)
still OPEN, drafts untouched, do NOT tick. `:8000` foreign squatter seen at
cycle start (tray left it alone); it exited on its own and the backend now
serves normally. Full `qa_cdp_audit.py` click-sweep does NOT fit a 5-minute
tool timeout (it fires real multi-minute pipeline cycles per click and its
report only writes at the end); the light probe above is the repeatable
substitute until the sweep learns per-control budgets.

## Session Summary (v1.0.32-v1.0.40 WIP - Competitive Parity Program, 2026-12-09)

Parity program shipped v1.0.32-v1.0.39 per CHANGELOG (read, not re-run this cycle): P0 displayMode foundation with parity/advanced registry defaulting to parity (v1.0.32); P1 parity rail with ParitySidebar, global folder facets, per-feed source_id filter, expandable folder tree with exact unread counts via exclude_read_ids (v1.0.33/v1.0.34/v1.0.38); P2 layout switcher List/Magazine/Cards plus four themes via useLayoutMode and data-theme remap (v1.0.36); P3 full keymap with useReadState, mark-all-read over the shared visibleTopics memo, unread-only filter, m toggle (v1.0.37/v1.0.39). Hardening carried: API_BASE pinned to 127.0.0.1:8000, trust-boundary guards on feed-source state, identity-aware tray probes, :3001 posture while :3000 is contested with workspace/dao Express (CHANGELOG [1.0.34]/[1.0.36]).

Density v1.0.40 WIP state (read-back VERIFIED this cycle): layoutMode.ts owns density/setDensity with omnifeed.density persistence and html data-density; LayoutSwitcher requires density/setDensity and renders the Comfortable/Compact segment; page.tsx line 97 destructures density/setDensity from useLayoutMode and line 1124 passes all six props to LayoutSwitcher. eslint plus tsc plus build NOT re-run (no shell); v1.0.40 commit WITHHELD (no commit asked for). Open: live verification (tray start, backend pytest, QA API sweep, CDP audit), TODO four-item backlog, :3000 ownership, Muse.ai lane name.

## Correction (2026-12-14, shell-down — read-back VERIFIED, no execution)

The DISCREPANCY note below (lines 28-32: "the file on disk is the short
76-line original") is STALE pre-§22. Workspace report §§22-24 reconciled
and verified the material: `docs/CLIENT_STORAGE_SYNC.md` on disk is the
extended version (Appendices A/B/C, gaps 1-7). Gap 6 (`useTopicDetail`
live `res.ok` path) was OPEN at the time of writing and is FIXED-
UNVERIFIED since workspace report §29 (guard enforced lines 92-93,
fallback lines 99-122); gap 7 (sync-queue mirror guards) is likewise
FIXED-UNVERIFIED. Do NOT re-do the merge; do NOT tick TODO P2
(nothing has a green run — correct as unchecked).

## Session Summary (2026-12-13 backlog-doc slices, shell-down — all UNEXECUTED)

Follow-up to the v1.0.32-v1.0.40 entry above. No shell was available
(`muse.powershell` fails `windows_elevated setup_required`), so everything
below is DRAFTED from file reads, read-back VERIFIED, never executed. TODO
P1: `scripts/backup_snapshot.py` (pg_dump -Fc via compose `db` + SQLite copy
into gitignored `./backups/`, tray --stop/--start around both) plus a
same-day-overwrite timestamp fix (`%Y-%m-%d-%H%M%S`); runbook live box still
open. TODO P2 sync rule: `docs/CLIENT_STORAGE_SYNC.md` (one rule + authority
ranking) with `scripts/test_client_storage_sync.py` (6 invariants);
`useBookmarks` mount-restore trust-boundary guards (ids numeric-array,
annotations plain-object); page.tsx `pipeline_completed` WS prepend now
carries the same All/empty-search guard as sync/firehose (staged, needs
tsc/build). TODO P2 migration: `docs/MIGRATION_IDEMPOTENCY.md` (alembic owns
Postgres, create_all is dev/SQLite convenience, 4 open gaps, 5-step live
pass) + `scripts/test_migration_idempotency.py` (5 invariants). TODO P2 adversarial:
`docs/ADVERSARIAL_INGESTION_TESTS.md` (per-adversary rules incl. NO
external-ID unique constraints, 6-step fault-injection pass) + `scripts/test_ingestion_failures.py`
(8 invariants, supersedes the 11-invariant `test_adversarial_ingestion.py` pointer stub;
the `route_fetch(200, None, [])` fix was on that superseded file).
ROADMAP: MSN→Fox + green-build accuracy fix. Correction: the DISCREPANCY
note formerly here (short 76-line original, reconcile before ticking) is
STALE pre-§22 — §§22-24 reconciled the material as Appendices A/B/C
(gaps 1-7, gap 4 OPEN cross-tab by design, rest FIXED/FIXED-UNVERIFIED)
and §29-§30 verified the guards; do NOT re-do the merge. Do NOT tick
TODO P2 (nothing has a green run). No version bump, no commit (WITHHELD), no
pushes/deploys/sends. Live work still open: 4 test files + 4 live passes +
backend pytest + QA sweep + CDP audit + eslint/tsc/build.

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

- **Current Version**: v1.0.39 (`VERSION.md`, mirrored in `frontend/src-tauri/tauri.conf.json` + `Cargo.toml`); density option (Comfortable/Compact, v1.0.40 WIP) staged uncommitted in the working tree; eslint/tsc/build NOT re-run since the §§10-12 staged edits (no shell).

- **Git Branch**: `main`.

- **Local runtime**: FastAPI `http://127.0.0.1:8000` (uvicorn, BelowNormal) +
  Next.js production `http://127.0.0.1:3001` (`next start`, BelowNormal;
  :3000 default contested with `workspace/dao` Express — see MEMORY.md:37).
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
