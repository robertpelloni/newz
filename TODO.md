# Granular TODO & Immediate Engineering Backlog

## 2026-12-22 loop 29m final — verification only, no ticks changed

- [x] **Loop gate matrix green on v1.0.43 tree:** eslint/tsc/build 0, pytest 36 passed, invariants 23/23, QA sweep 19/19, CDP full sweep clean (EXC/console/log/netfail 0) + in-page liveness verified. Comment-only drift (displayMode/page.tsx comments, MEMORY + fragment docs) committed without version bump.
- [ ] **Needs Robert (unchanged):** per-surface hide rulings; literal multi-membership folders (backend data-model call); Muse.ai lane for the internal-browser sweep; :3000 ownership (:3000 currently free; Omnifeed served there this loop with default CORS).

## 2026-12-23 loop — grouping + 5-layout + per-surface infra LANDED, VERIFIED (all gates green, shipped 1.0.43)

- [x] **Code landed, gates green 2026-12-22:** `backend/main.py` `group_by=none|category|source` + `primary_source` + stable grouping + echo; `backend/tests/test_api.py::test_get_topics_grouping` passing (focused 1 passed; full suite 35 passed twice); `page.tsx` Group select + param + offline mirror + grouped headers (eqeqeq trio fixed); `layoutMode.ts` + `page.tsx` compact-list/reader branches; `displayMode.ts` `SurfaceId` + `showFeatureFor`/`setSurfaceOverride` (default show-all, no call-site behavior change); `qa_cdp_audit.py` Quit-Server guard. eslint 0, tsc 0, build 0, invariants 23/23, QA sweep 19/19, CDP light probe clean with liveness on :3001.
- [ ] **Needs Robert:** per-surface hide rulings (if any) under Dec 18 one-UI; literal multi-membership folders still need a backend data-model call.

## Tier 3 baseline + per-surface displayMode 2026-12-22 (shell-free, PROPOSED, NOT started, no ticks, VERSION 1.0.42)

- [ ] **Tier 3 baseline (verified drafts, UNEXECUTED):** variant/whitelabel/mobile contracts compatible with current fail-closed + hydration-safe + data-attribute posture; no code, live passes stay OPEN until shell returns.
- [ ] **Per-surface displayMode ruling (needs Robert):** 22 parity + 6 advanced verified; `showFeature` gates advanced only. Rule per surface (dashboard/deep-dive/drawer/brand), default show all, no blanket split. No code until ruled.

## Tier 1 implementation-ready spec 2026-12-22 (shell-free, PROPOSED, NOT started, no ticks, VERSION 1.0.42)

- [ ] **Grouping spec (verified absent, no code):** touch `main.py:711` (`group_by` none|category|source, default none), schema-class key for `primary_source` (response_model strips undeclared), `page.tsx:124,836,1459-1466` (groupBy state + param + Group select + page-1 reset + clear). Empty groups hidden, facet counts unchanged. Needs Robert scope + eslint/tsc/build + pytest + QA matrix + CDP liveness before starting.
- [ ] **5-layout spec (verified 3 today, no code):** touch `layoutMode.ts:26,39-46` (2 ids + catalog), `page.tsx:106,318,566,1228,1728-1828` (layout branches + keyboard path), persistence unchanged. Needs Robert scope + same gates + compact/reader visual check + one-UI ruling before starting.

## Tier Gap Extraction 2026-12-22 (file-only baseline — proposed, NOT started, no ticks)

- [ ] **Baseline re-verify 2026-12-22 (corrected 2026-12-23):** `backend/main.py` 28 decorators (GET / + 26 HTTP + WS), `displayMode.ts` 22 parity + 6 advanced, `useParityExtras.ts` gap-code present, VERSION 1.0.42. CDP 200 with no Omnifeed tab and no newz Muse.ai lane — live QA + debate parked. Shell-gated: git sync, eslint/tsc/build, pytest, QA sweep, CDP light probe with liveness fetch, commit/push.

## Tier Gap Extraction 2026-12-22 (shell-blocked — proposed, NOT started, no ticks)

- [ ] **Tier 1 proposal: grouping + 5-layout switcher + displayMode per-surface ruling** — grouping needs backend sort mode; 5-layout needs 2 new layouts; 14 parity-tier `displayMode.ts` entries need Robert's per-surface call under Dec 18 one-UI. Source: docs/COMPETITIVE_PARITY.md §§3.1-3.2 + live-gated since v1.0.42.
- [ ] **Tier 2 proposal: live-gated backlog passes** — backup/restore runbook + one-click snapshot, migration idempotency + version-skipped upgrade, client-storage sync + reconnect/out-of-order, adversarial fault-injection. Drafts exist (docs + scripts/invariants); live pytest + fault-injection passes still open.
- [ ] **Tier 3 proposal: variant/mobile/whitelabel baseline** — `docs/VARIANT_HARNESS.md`, `docs/WHITELABEL_TOKENS.md`, `docs/MOBILE_WRAPPER.md` stay drafts; keep warm with doc-level compatibility checks only until Robert lifts scope.

## Audit note 2026-12-22 (static read, shell-down — no boxes ticked)
Competitive audit vs docs/COMPETITIVE_PARITY.md §§3.1-3.2 logged to HANDOFF/ROADMAP: no dead links/stub handlers/silent no-ops found statically; open gaps (Boards, Recently Read, Archive/tags, multi-membership folders, per-feed articles filter, reading time/progress, Translate/Tags/Full-content, 5-layout vs 3, mark-all-older-than + grouping, per-feed layout memory, auto-read policy, text-size controls) stay proposed until live CDP pass. displayMode blanket-split question parked for Robert. Live-gated boxes below unchanged.

## High Priority

- [x] **P1: `POST /api/sync/pipeline` latency (~138s)** - mitigated in v1.0.6:
  async job model (`POST /api/sync/pipeline/async` + job polling), frontend
  polls instead of one blocking fetch. Remaining: per-source fetch
  parallelism inside `run_pipeline_standalone()` and an overlap guard so the
  60s autopilot interval cannot stack concurrent cycles.

- [x] **P1: durable annotation write swallowed** (`page.tsx` handleSaveAnnotation)

  - fixed in v1.0.6: mirror vs durable write split; failure surfaces and the
  editor stays open for retry.

- [x] **P1: autopilot toggle state desync** (`page.tsx` Autopilot toggle) -
  fixed in v1.0.6: failed/non-2xx settings POST rolls the toggle back and
  surfaces the failure.

- [x] **Feed source rot** - fixed in v1.0.6: HN seed healed to
  `https://hnrss.org/frontpage`, dead `rss.msn.com` replaced by Fox News,
  registry rows healed, subscription URLs validated at POST time.

- [x] **P2: autopilot overlap guard** - done in v1.0.7: `/async` coalesces
  onto the in-flight job (`coalesced: true`); verified live.

- [x] **P2: pipeline fetch parallelism** - done in v1.0.7: ThreadPoolExecutor
  across sources (persistence stays serial/order-stable). Live cycle time
  138s -> 44s.

- [x] **P2: `Dashboard` component split** - done (v1.0.9-v1.0.10):
  `useAudioAlerts`, `useBookmarks`, `useSyncEngine` extracted (2183 -> ~1830
  lines); TODO revisit if new UI work grows the file again.

- [x] **P2: ESLint real config** - done in v1.0.7: flat config with
  @typescript-eslint/parser + @next/eslint-plugin-next + bug-class core rules;
  9 findings fixed at source; lint green (exit 0).

- [x] Unify SQLite fallback in `backend/database.py`.

- [x] Implement `/api/system/status`, `/api/sources`, `/api/sentiment/pulse`, `/api/actions/sync`, and `/api/system/shutdown`.

- [x] Create multi-source RSS/JSON ingestion pipeline and unsupervised Jaccard clustering.

- [x] Build standalone system tray and server controller script (`scripts/system_tray.py`).

- [x] Rebuild single-page ultra-dense dashboard in Next.js 15 with Tailwind CSS v4.

- [x] Add detailed modal deep-dive for topic clusters.

- [x] Implement live WebSocket notifications on `/api/ws/feed` for streaming new topics.

- [x] Add bookmarking / topic export functionality to JSON/CSV directly from the UI.

- [x] Extract named entities (people, organizations, concepts) and chronological timeline evolution markers into `Topic` model.

- [x] Surface extracted entities and narrative timeline in the topic cluster modal deep-dive.

## Polish & Optimization

- [x] Provide tooltip guides on every metric and sentiment calculation.

- [x] Configure Tailwind v4 PostCSS compilation.

- [x] Add dark / high-contrast OLED mode toggle in dashboard header.

- [x] Implement pagination or virtualized scrolling for topic lists exceeding 100 entries.

- [x] Connect direct local LLM (Ollama) summary generator.

- [x] Integrate Bluesky AT Protocol firehose subscriber.

- [x] Implement Tauri v2 desktop application wrapper configuration (`frontend/src-tauri/`).

- [x] Add Next.js static build export configuration for desktop bundling.

- [x] Implement mobile PWA service worker with offline cache fallback (`manifest.json` and `sw.js`).

- [x] Complete end-to-end data flow architecture diagram and ingestion documentation in README.md.

- [x] Implement dynamic single-source versioning helper in `backend/main.py` referencing `VERSION.md`.

- [x] Enrich topic timeline tracking with chronologically sorted, rich correlation metadata and polarity indicators.

- [x] Detail Deep Architectural Component Specifications in README.md.

- [x] Refine Tauri v2 desktop application bundle (build.rs, icons, tauri::Builder) and offline UX banner.

- [x] Upgrade Service Worker with dedicated API cache bucket (`omnifeed-api-v2`) and offline localStorage fallback for topic feeds (v0.5.7).

- [x] Validate PWA offline operation via Playwright headless test and visual screenshot verification.

- [x] Implement topic bookmarking, localStorage state persistence, and "★ Bookmarks" filter tab (v0.5.8).

- [x] Implement Reading List Markdown and JSON export for offline briefs (v0.5.9).

- [x] Implement WebSocket auto-reconnect with exponential backoff and indicator tooltips (v0.6.0).

- [x] Multi-runtime platform detection (Tauri desktop / PWA / Web) and offline sync queue with automated replay (v0.6.1).

- [x] Automated PWA offline distribution build script (`scripts/build_offline_distribution.sh`) and offline documentation (v0.6.2).

- [x] End-to-end automated offline data access validation script (`scripts/test_offline_data_access.py`) and Tauri config v0.6.3 sync (v0.6.3).

- [x] Category tag filtering for saved reading list bookmarks (v0.6.4).

- [x] Breaking news controversy badges and Web Audio alert chimes (v0.6.5).

- [x] Offline topic detail caching and seamless cluster deep-dive modal fallback (v0.6.6).

- [x] Custom RSS feed subscription endpoint and dashboard feed management modal (v0.6.7).

- [x] Automated custom feed ingestion pipeline and per-source article productivity diagnostics (v0.6.8).

- [x] Real-time WebSocket streaming optimization with delta payload streaming and instant live state merging (v0.6.9).

- [x] Finalize PWA build process, Service Worker Background Sync (`sync-omnifeed-queue`), and offline sync documentation (v0.7.0).

- [x] Feed source health diagnostics and real-time endpoint latency probing (v0.7.1).

- [x] Unified PWA and Tauri desktop offline bundle validation (v0.7.2).

- [x] Implement IndexedDB offline intelligence vault and Offline Storage Governance modal with JSON vault export and cache purging (v0.7.3).

- [x] Implement bi-directional WebSocket telemetry snapshots and continuous client-side IndexedDB ingestion syncing (v0.7.4).

- [x] Refine Tauri native desktop integration with dynamic versioning and multi-runtime detection (v0.7.5).

- [x] Multi-action offline queue and manual modal replay controls (v0.7.6).

- [x] Offline IndexedDB client search, filtering, and heuristic AI briefing synthesis (v0.7.7).

- [x] Offline vault import restoration and persistent feed diagnostics (v0.7.8).

- [x] Implement concurrent bulk feed health probing endpoint and frontend controls (v0.7.9).

- [x] Multi-tier bookmark persistence in IndexedDB and offline vault export/import inclusion (v0.8.0).

- [x] Implement multi-criteria topic sorting in backend and frontend controls (v0.8.1).

- [x] Implement autopilot background ingestion pipeline and frontend toggle controls (v0.8.2).

- [x] Interactive narrative timeline chronological ordering and sentiment polarity filtering (v0.8.3).

- [x] Implement bulk offline deep-dive pre-caching and topic card cached badging (v0.8.4).

- [x] Topic narrative entity relationship matrix and interactive citation filtering (v0.8.5).

- [x] Category-scoped sentiment pulse telemetry and dynamic domain filtering (v0.8.6).

- [x] Multi-criteria topic export sorting and polarity score inclusion (v0.8.7).

- [x] OPML 2.0 feed subscription export and bulk outline import pipeline (v0.8.8).

- [x] IndexedDB feed vault and disconnected channel synchronization resilience (v0.8.9).

- [x] Custom bookmark annotation notes, tag taxonomies, and tag filtering (v0.9.0).

- [x] Intermittent connectivity delta sync engine, latency telemetry, and partial replay retry (v0.9.1).

- [x] Feed health diagnostics summary endpoint, uptime calculations, and UI warnings (v0.9.2).

- [x] Deep text search across correlated source articles and offline bookmark annotation notes (v0.9.3).

- [x] Export of filtered deep-search results with correlated article excerpts (v0.9.4).

- [x] Batch bookmark and unbookmark controls for filtered topic clusters (v0.9.5).

- [x] Dual-storage offline sync queue in IndexedDB and offline vault preservation (v0.9.6).

- [x] Keyboard shortcut navigation and accessibility controls with visual focus ring and help dialog (v0.9.7).

- [x] Offline storage auto-compaction and quota governance with visual telemetry progress bar (v0.9.8).

- [x] Periodic automated feed health heartbeat probe & diagnostics telemetry (v0.9.9).

- [x] Production General Availability release v1.0.0 and numerical category domain hotkeys (v1.0.0).

- [x] Offline sync audit history logging, conflict drawer inspector, and resilient queue reconciliation (v1.0.1).

- [x] Audio alert volume slider, tone profiles (chime, radar, sonar), and live test controls (v1.0.2).

- [x] Intermittent delta sync deep story ingestion & pre-caching pipeline into IndexedDB (v1.0.3).

- [x] Orchestrated autopilot ingestion pipeline endpoint (`POST /api/sync/pipeline`), cycle tracking, and sync audit logging (v1.0.4).

## Audit-Informed Backlog (v1.0.30, multi-model critique 2026-12-09)

Sourced from the dual-agent E2E audit cycle and a blunt multi-model
(Gemini + ChatGPT-perspective) architecture critique. Items already
covered elsewhere were verified and excluded: API binding defaults to
127.0.0.1 (v1.0.19), OPML export/import, per-source health badge +
heartbeat telemetry.

- [x] **P1: Ingestion dead-letter tracking** (v1.0.31) - shipped:
  `ingestion_failures` dead-letter table + alembic migration (cycle-tested
  up/down/up), recorder wired into both fetchers + the pipeline loop +
  firehose, resolve-on-success, `GET /api/ingestion/failures`, and an
  "Ingestion Health" panel in the Feeds modal. Also fixed alembic env.py to
  honor DATABASE_URL (deploy_db.sh exports were silently ignored).

- [ ] **P1: Backup/restore runbook + one-click snapshot** - documented
  and scripted PostgreSQL dump/restore, verified against a fresh install
  (critique: self-hosted setups lack automated backups; disk-full or a
  killed write currently has no recovery path; drafted 2026-12-13/14:
  `docs/BACKUP_RESTORE.md` sections 1-3 procedures + section 4 one-click
  OPEN + live boxes plus `scripts/backup_snapshot.py` plus
  `scripts/test_backup_snapshot.py` 4 invariants — live pytest +
  runbook sections 1-3 pass still open, do NOT tick until green).

- [ ] **P2: Migration idempotency & startup gating test** - verify
  Alembic migrations run with locking before the API accepts traffic and
  test a real version-skipped upgrade (e.g. v1.0.29 -> future) against
  sample data. Desktop users upgrade across multiple versions
  (drafted 2026-12-13/14: `docs/MIGRATION_IDEMPOTENCY.md` one-rule doc
  plus `scripts/test_migration_idempotency.py` 5 invariants — live pytest +
  version-skipped upgrade pass still open, do NOT tick until green).

- [ ] **P2: Single written sync rule for client storage** - one doc +
  invariant tests covering localStorage/IndexedDB/server reconciliation
  under WS out-of-order events, reconnect-after-sleep, and local mutation
  conflicts (critique: split source-of-truth hazard; drafted 2026-12-13/14:
  `docs/CLIENT_STORAGE_SYNC.md` extended version with Appendices A/B/C plus
  gaps 1-7 and `scripts/test_client_storage_sync.py` 6 invariants — live
  pytest + reconnect/out-of-order pass still open, do NOT tick until green).

- [ ] **P2: Adversarial ingestion failure tests** - dead feeds, malformed
  XML, rate-limit responses, DB disconnect mid-pipeline, clock skew
  dedup (verified: NO unique constraints on external IDs — `backend/models.py` has zero `unique` hits; dedup key is the title string, see `docs/ADVERSARIAL_INGESTION_TESTS.md` lines 33-36; drafted 2026-12-13/14:
  `docs/ADVERSARIAL_INGESTION_TESTS.md` adversary rules plus
  `scripts/test_ingestion_failures.py` 8 invariants — live pytest +
  fault-injection pass still open, do NOT tick until green).

## Gap Extraction 2026-12-21 (read-only, shell-down — proposed, NOT started)
- [ ] **P2 proposal: parity triage gaps** - Boards/curated collections, Recently Read/smart feeds, Archive + tag library, multi-membership folders (categories are single today). Source: docs/COMPETITIVE_PARITY.md §§3.1-3.2; frontend/src has zero hits for Boards/Recently-Read/Archive/multi-membership (read-verified). Needs Robert's scope call before build.
- [ ] **P2 proposal: reading ergonomics gaps** - reading time, reading progress/continue-reading, Translate (Q), Tags (T), Full-content (W), mark-all-older-than menu + grouping, per-feed layout memory. Source: same parity §§3.1-3.2; we ship 3 layouts (List/Magazine/Cards) vs Inoreader's 5. Needs Robert's scope call before build.
- Tier priorities recorded in HANDOFF.md 2026-12-21 entry (Tier 1 core / Tier 2 supporting / Tier 3 horizon). Secrets locations also recorded there; placeholders only, vault move only if they ever become real.

## Gap Extraction 2026-12-22 (live-gated 2nd pass — static gates green, UI client-fetch CORS-blocked P1)

- eslint 0, tsc 0, backend pytest 35/35, backlog invariants 23/23 (4+5+6+8), QA API sweep 19/19 0 non-2xx (vs :8001, TEMP copy), frontend build exit 0 (default + :8001-override bakes), :3001 HTML identity verified (fresh chunk page-cb3d730f + v1.0.41 badge + Archive/Boards/mark-older-than/text-size/auto-read in SSR). CDP light probe: EXC 0 / HTTPERR 0, but 3 console + 16 log + 8 netfail — single root cause below. Boxes below stay UNTICKED (TODO P1/P2 live boxes + new CORS P1 still open).
- [x] **P1: UI client fetch CORS-blocked on the :3001 posture** - VERIFIED live: browser :3001->:8001 fetch blocked (running :8001 backend started 10:59 AM without OMNIFEED_ALLOWED_ORIGINS for :3001; backend/main.py:61-81 defaults allow :3000 only). Fix is a :8001 backend respawn with `OMNIFEED_ALLOWED_ORIGINS=http://127.0.0.1:3001` (one-line env) + CDP re-probe. Needs Robert: restarts his running backend and the :3000/:8001 port decision is still pending. RESOLVED VERIFIED 2026-12-22 loop: stale agent-spawned :8001 backend (PID 123204, no :3001 origin) stopped by exact PID and respawned with `OMNIFEED_ALLOWED_ORIGINS=http://127.0.0.1:3000,http://127.0.0.1:3001`; in-page `fetch(:8001/api/system/status)` from :3001 now returns live `{"status":"healthy","version":"1.0.42",...}` (was synthetic `{"items":[],"offline":true}`), CDP re-probe clean.

## Gap Extraction 2026-12-22 (implemented, UNVERIFIED — shell down, no green runs)
- Code landed for the two P2 proposals above — VERIFIED 2026-12-22 loop (eslint 0, tsc 0, build 0, pytest 35/35, QA sweep 19/19, CDP light probe EXC/console/log/netfail/HTTP all 0 on the live :3001 bundle): Boards rail (tag collections, multi-membership by construction) + tag library in `ParitySidebar.tsx`; Recently Read rail + Continue-reading chip via `useRecentHistory` ring buffer in `frontend/src/hooks/useParityExtras.ts`; Archive view (`showArchive`, read-topics-only, precedence over unread-only); reading-time chips (`estimateReadingMinutes`); Translate (Q) / Tags (T) / Full-content (W) keys with toast-stated preconditions; mark-older-than sweep (`isOlderThanDays`, 3/7/30d); per-feed layout memory (`usePerFeedLayout`); auto-read policy toggle (default OFF); text-size cycle (root font-size 0.875/1/1.125/1.25). Registry entries added to `displayMode.ts` (all tier parity). Boxes above stay UNTICKED until live passes go green.
- Per-feed ARTICLES filter inside the deep-dive: IMPLEMENTED 2026-12-21, VERIFIED 2026-12-22 loop (same green gates + CDP clean; `Clear article filters` marker present in the served chunk): `selectedArticleSourceFilter` state in `frontend/src/app/page.tsx` (defaults null, same no-auto-reset posture as the entity filter) + per-source `<select>` in the Sources List header (rendered only when 2+ distinct `source_name` values; client-side `source_name` match, no backend/detail-query change) + combined count/list filtering with entity filter + `Clear article filters` reset + `deep-dive-source-filter` parity-tier registry entry in `displayMode.ts`. Do NOT tick until eslint/tsc/build + CDP live pass go green.
- Still proposed (no code): grouping (needs backend sort mode), 5-layout switcher (needs 2 new layouts), multi-membership folders as literal category membership (backend data-model change; Boards cover the need client-side). Needs Robert's scope call + live pass.
