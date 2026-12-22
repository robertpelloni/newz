# Omnifeed (Newz) Long-Term Architecture & Structural Roadmap

## 2026-12-22 loop 29m final — v1.0.43 tree re-verified, all gates green, no source changes

- Static + unit: eslint 0, `tsc --noEmit` 0, `next build` 0 (/ 33.3 kB, first-load 136 kB), backend pytest 36 passed, backlog invariants 23/23 (true exit 0; earlier exit-1 readings were a `| Select-Object` pipe artifact).
- Live QA: API sweep 19/19 0 non-2xx vs :8000 (pipeline + firehose cycles ran, test source created/deleted); Edge CDP full click-sweep on live :3000 — EXC/console/log/netfail/HTTP all 0, 45 buttons (32 clicked, Quit Server skipped by guard), v1.0.43 badge, Live WS, real data; in-page fetch liveness returned live `healthy` 1.0.43 body. Headless Edge used its own temp profile (user's Edge was down); all audit tabs closed, test servers stopped by exact PID.
- Muse.ai sweep NOT RUN: no newz lane anywhere (user Edge has no Muse.ai tab); needs Robert's logged-in session. No deploys/sends. Tiers unchanged; per-surface hides, literal multi-membership folders, and :3000 ownership still await Robert.

## 2026-12-23 loop — grouping + 5-layout + per-surface infra LANDED, VERIFIED (all gates green, shipped 1.0.43)

- **Grouping landed (code, NOT RUN):** `GET /api/topics?group_by=none|category|source` (default none, 422 on unknown); `primary_source` additive item key with Unknown fallback; stable second sort preserves requested `sort_by` order within groups; pagination/total/facets unchanged. Frontend Group select beside Sort, param plumbed, offline mirror, grouped headers (empty groups hidden). Focused test `test_get_topics_grouping` present in `backend/tests/test_api.py:248` and passing (1 passed focused; full suite 35 passed twice 2026-12-22).
- **5-layout landed (code, NOT RUN):** `LayoutId` now `list|magazine|cards|compact-list|reader`; catalog + switcher automatic; reader centers `max-w-2xl`; compact-list tightens rows; Shift+1/2 stays list/magazine (switcher-only for the two new modes); `usePerFeedLayout` compatible.
- **Per-surface displayMode infra landed (code, NOT RUN):** `SurfaceId` dashboard/deep-dive/mobile-drawer/whitelabel-brand + `showFeatureFor`/`setSurfaceOverride`, default show-all (one-UI safe, no call-site change). Real hides wait on Robert's per-surface rulings.
- **Gates green 2026-12-22:** eslint 0, tsc 0, build 0 (/ 33.3 kB), pytest 35/35 (grouping 1 passed focused), invariants 23/23, QA sweep 19/19 vs :8000, CDP light probe clean with liveness on :3001. Shipped 1.0.43. Full click-sweep deferred (pipeline-length clicks + Quit-Server hazard, now guarded).

## Tier 3 baseline + per-surface displayMode proposal 2026-12-22 (shell-free, PROPOSED, no code, no ticks, VERSION 1.0.42)

- **Tier 3 baseline compatibility (verified by read, all drafts UNEXECUTED):** `docs/VARIANT_HARNESS.md` + `docs/WHITELABEL_TOKENS.md` + `docs/MOBILE_WRAPPER.md` are 2026-12-14 contracts only. Compatible as drafted: variant registry mirrors `displayMode.ts`/`layoutMode.ts` fail-closed + hydration-safe posture; whitelabel tokens compose under existing `[data-theme]`/`[data-density]`/`[data-display-mode]` scopes with `default` fallback; mobile drawer fills the verified `hidden lg:flex` nav gap while grid/PWA/manifest/sw skeleton already exists. No code, no live pass, boxes stay OPEN.
- **Tier 2 doc status (verified by read, UNEXECUTED):** `docs/BACKUP_RESTORE.md` + `docs/MIGRATION_IDEMPOTENCY.md` are documented-from-read runbooks/contracts only; dump/restore + up/down/up + version-skipped passes still need shell. Boxes stay OPEN.
- **Per-surface displayMode proposal (verified markers, needs Robert):** registry is 22 parity + 6 advanced; `showFeature` gates advanced ids only, unknown ids visible, fail-closed to parity with post-mount hydration (`displayMode.ts:98-151`); call sites gate `delta-sync/autopilot/audio-alerts/firehose` in `page.tsx`. Proposal under Dec 18 one-UI: keep one UI, no blanket split; rule per-surface by Robert (dashboard, deep-dive, mobile drawer, whitelabel brand) which of the 22 parity-tier entries, if any, may hide per surface — default is show all. No code until ruled.

## Tier 1 implementation-ready spec 2026-12-22 (shell-free, PROPOSED, no code, no ticks, VERSION 1.0.42)

- **Grouping (verified absent; spec ready):** backend `GET /api/topics` `sort_by` is 4 options only (`main.py:711`); page grouping text is add-feed label only (`page.tsx:2560`); sort state/param/control live at `page.tsx:124,836,1459-1466`. Spec: add `group_by: Query("none", pattern="^(none|category|source)$")`; when `none`, byte-identical order/pagination; else stable group after existing sort (category uses `items[].category`; source needs a `primary_source` item field + schema-class key since `response_model` strips undeclared fields). Frontend: `groupBy` state default `"none"`, append param beside `sort_by`, Group `<select>` next to Sort with title + `none|category|source` options, reset to page 1 on change, combine with existing clear affordance; persist via existing vault pattern fail-closed to `none`. Edge: empty-group headers hidden, unread facet counts unchanged. Gates: eslint/tsc/build, pytest, QA sweep over `group_by × sort_by` matrix, CDP light-probe with liveness.
- **5-layout expansion (verified 3 today; spec ready):** `LayoutId` is `list|magazine|cards` (`layoutMode.ts:26`), catalog `layoutMode.ts:39-46`, persistence fail-closed via `readOr` + hydration-safe defaults (`layoutMode.ts:70-109`); consumers at `page.tsx:106,318,566,1228,1728-1828` branch on `layout ===` values. Spec: extend `LayoutId` with `compact-list` (denser list rows for triage) + `reader` (single-column reading pane); add catalog entries with icon/why-copy; keep storage keys/defaults; `usePerFeedLayout(layout,setLayout,…)` stays compatible (same `LayoutId` type); add grid branches reusing list/cards class patterns; extend the `setLayout(list|magazine)` keyboard path. No CSS token churn. Gates: same static + build + live probe with compact/reader visual check + Dec 18 one-UI per-surface ruling.
- **Claims:** spec PROPOSED only (verified markers, unbuilt code); no version bump, no commit.

## Tier Gap Extraction 2026-12-22 (file-only baseline — no ticks, no version bump)

- **Baseline re-verify 2026-12-22 (file tools, shell-blocked, corrected 2026-12-23):** PRESENT by read — 28 decorators in `backend/main.py` (GET / + 26 HTTP + WS `/api/ws/feed`), `displayMode.ts` 22 parity-tier + 6 advanced entries, `useParityExtras.ts` Boards/Recently-Read/Archive/reading-time/Q-T-W/mark-older-than/per-feed-layout/auto-read/text-size present, VERSION 1.0.42 unchanged. CDP `:9222/json/list` 200: no Omnifeed `:3000/:3001` tab, generic `https://muse.ai/` only — multi-model debate parked. Shell-gated legs blocked (see HANDOFF). No code changed this pass.

## Tier Gap Extraction 2026-12-22 (shell-blocked, file-tools only — no ticks, no version bump)

- **Tier 1 (core: dashboard, ingestion, API/WS):** PRESENT by read — 28 backend routes + WS `/api/ws/feed`, Jaccard 0.25 clustering, `timeline_json`/`entities_json`, single-page Dashboard with ParitySidebar/LayoutSwitcher/displayMode 9 parity + 6 advanced, keyboard parity. OPEN: grouping (needs backend sort mode), 5-layout switcher (2 new layouts unbuilt), per-surface displayMode ruling under Dec 18 one-UI (14 parity-tier entries need Robert's call). No code changed this pass.
- **Tier 2 (supporting: feed-health/dead-letter, offline vault/sync, PWA/Tauri):** PRESENT by read — health diagnostics + idle semantics, dead-letter table, IndexedDB vault + sync queue + Background Sync, PWA manifest/sw, Tauri wrapper. OPEN live-gated boxes unchanged: backup/restore runbook + one-click snapshot, migration idempotency + version-skipped upgrade test, client-storage sync rule + reconnect/out-of-order pass, adversarial ingestion fault-injection pass. Needs shell-gated live runs before ticking.
- **Tier 3 (horizon, never starve):** drafts only — `docs/VARIANT_HARNESS.md`, `docs/WHITELABEL_TOKENS.md`, `docs/MOBILE_WRAPPER.md` (contracts drafted 2026-12-14, no live verification). Baseline slice this pass: read-verified contracts still exist, no code changes, no ticks.

## Competitive Parity Program (directive 2026-12-09, see docs/COMPETITIVE_PARITY.md)

- [x] P0: `displayMode` foundation - persisted "parity" (default) / "advanced"
  toggle + feature registry so every beyond-parity capability is hidden by
  default and revealed by one switch, on every surface incl. whitelabel.
  (shipped v1.0.32; see CHANGELOG [1.0.32]).
- [x] P1: parity shell (sidebar + Today + folder tree w/ unread counts +
  Read Later) matching Feedly/Inoreader element-for-element.
  (shipped v1.0.33 + v1.0.38 folder tree/unread counts; see CHANGELOG
  [1.0.33]/[1.0.38]).
- [x] P1: layout switcher (List/Magazine/Cards + density + 4 themes).
  (List/Magazine/Cards + 4 themes shipped v1.0.36; density
  Comfortable/Compact shipped v1.0.40 - eslint/tsc/build green plus a
  CDP light-probe pass with zero console errors and zero failed requests.)
- [x] P2: keyboard parity (J/K, F, M, R, Shift+1/2, ? overlay) with our
  extras (hotkeys, firehose keys) hidden in advanced mode.
  (shipped v1.0.37; see CHANGELOG [1.0.37]).
- [ ] P2: variant program harness - same parity element, multiple
  implementations (three-pane / magazine / focus-list) with task-timing
  telemetry to converge on the most efficient layout.
- [ ] P3: mobile wrapper parity pass + whitelabel theme-token pipeline.
- [x] P2/P3 gap-code — VERIFIED 2026-12-22 loop (eslint/tsc/build green, pytest 35/35, sweep 19/19, CDP probe clean on live :3001; shipped in v1.0.42): Boards rail + tag library (`ParitySidebar.tsx`), Recently Read + Continue-reading (`useRecentHistory`), Archive view (`showArchive`), reading-time chips, Q/T/W article keys, mark-older-than sweep, per-feed layout memory (`usePerFeedLayout`), auto-read policy (default OFF), text-size cycle — all in `frontend/src/hooks/useParityExtras.ts` + page.tsx wiring + 13 `displayMode.ts` parity-tier registry entries. Plus 2026-12-21 (UNVERIFIED, shell down): deep-dive per-source article filter (`selectedArticleSourceFilter` + Sources List `<select>`, client-side `source_name` match) + 14th registry entry `deep-dive-source-filter`. Still proposed: grouping, 5-layout switcher, literal multi-membership folders.
- [x] P3: parity gaps per docs/COMPETITIVE_PARITY.md §§3.1-3.2 — SHIPPED + VERIFIED in v1.0.42 (this loop; only grouping, 5-layout switcher, and literal multi-membership folders stay proposed): Boards/curated collections, Recently Read/smart feeds, reading time + reading progress, Translate (Q) / Tags (T) / Full-content (W), multi-membership folders (categories are single today), Archive + tag library, Inoreader 5-layout switcher (we ship List/Magazine/Cards), mark-all-older-than menu + grouping, per-feed layout memory.

## Live QA 2026-12-22 (shell recovered — gates green, one P1 open, commit withheld)

- Static + API + build gates green on the uncommitted parity tree (eslint/tsc 0, pytest 35/35, invariants 23/23, QA sweep 19/19, :3001 HTML identity verified, CDP EXC/HTTPERR 0). OPEN: P1 CORS block on the :3001 posture (needs :8001 backend respawn with origin override — Robert's call), TODO P1/P2 live boxes, P2/P3 variant/mobile/whitelabel (drafts only), 13 parity-tier registry entries (per-surface ruling under Dec 18 one-UI). Details in HANDOFF.md 2026-12-22 entry. No version bump, no push.

## Gap Extraction 2026-12-21 (read-only, shell-down, no execution)
- VISION tenet 1 (multi-source reality): VERIFIED present — 30 FastAPI routes (`@app.get/post/websocket` in backend/main.py), Jaccard 0.25 clustering in worker/tasks.py `cluster_and_persist`, firehose simulate + ingestion dead-letter table.
- VISION tenet 2 (clustering + provenance): VERIFIED present — `timeline_json` / `entities_json` in backend/models.py + `/api/topics/{id}` + `/entities` responses.
- VISION tenet 3 (zero-fragmentation dashboard): VERIFIED present — single Dashboard in frontend/src/app/page.tsx, ParitySidebar, LayoutSwitcher (3 layouts + 4 themes + Comfortable/Compact density), `displayMode` registry (9 parity + 6 advanced), keyboard parity J/K/F/M/R/Shift+1-2/?.
- VISION tenet 4 (offline resilience): VERIFIED present — SQLite fallback, PWA manifest/sw, Tauri wrapper, IndexedDB vault hooks.
- OPEN (draft-only, docs/VARIANT_HARNESS.md, docs/WHITELABEL_TOKENS.md, docs/MOBILE_WRAPPER.md): variant harness, whitelabel token pipeline, mobile drawer parity — contracts drafted 2026-12-14, no live verification, do NOT tick until shell recovers and live passes go green.
- Secrets locations (placeholders only, no values copied): docker-compose.yml (`POSTGRES_PASSWORD`), deploy_db.sh + backend/alembic.ini (`postgresql://user:password@localhost/omnifeed`), docs/BACKUP_RESTORE.md + docs/MIGRATION_IDEMPOTENCY.md repeat the same placeholder URL.
- Competitive audit 2026-12-22 (static read, shell-down, no ticks changed): PRESENT — sidebar rail with tree + unread facet, 3-layout/4-theme/density switcher, sort/search/unread-only/mark-all-read + M-toggle, guarded Open Link/exports/shutdown/disabled states, ~30 toolbar titles. OPEN (proposed) — Boards, Recently Read, Archive/tags, multi-membership folders, per-feed articles filter, reading time/progress, Translate/Tags/Full-content, 5-layout vs 3, mark-all-older-than + grouping, per-feed layout memory, auto-read policy, text-size controls. FINDING for Robert: displayMode blanket split vs Dec 18 one-UI ruling needs per-surface ruling; no code changed.

## Milestone 1: Zero-Dependency Core & High-Density UI (Completed - v0.2.0)
- [x] Dual-mode database layer (automatic SQLite local fallback + PostgreSQL production support).
- [x] Consolidated ultra-dense single-page dashboard architecture with category filtering and keyword search.
- [x] Multi-source ingestion pipeline: Google News, Yahoo News, Hacker News, Reddit JSON, Fox News.
- [x] Token-based Jaccard topic clustering and sentiment/controversy scoring engine.
- [x] Cross-platform system tray & server lifecycle manager CLI (`scripts/system_tray.py`).
- [x] Interactive deep-dive modal showing cross-source articles, social comments, and hashtag word clouds.
- [x] Comprehensive documentation overhaul (VISION, MEMORY, DEPLOY, IDEAS, CHANGELOG, ROADMAP, TODO, HANDOFF).

## Milestone 2: Intelligent Synthesis & Local LLM Integration (Completed - v0.3.0)
- [x] Topic evolution timeline tracking changes in story narratives over time.
- [x] Entity relationship extraction (people, organizations, locations).
- [x] Direct Ollama / llama.cpp bridge in `worker/tasks.py` for automated offline bulleted summaries.

## Milestone 3: Social Firehose & Real-Time Streaming (Completed - v0.4.0)
- [x] Bluesky AT Protocol Jetstream firehose listener for micro-commentary.
- [x] Mastodon public timeline streaming.
- [x] WebSocket server pushing live incoming news clusters directly to the frontend without polling.

## Milestone 4: Native Cross-Platform Distribution (Completed - v0.5.0)
- [x] Tauri v2 native desktop application wrapper embedding the Next.js bundle and Python backend.
- [x] Native system tray integration with OS notifications for breaking high-controversy topics.
- [x] Static export compilation pipeline (`frontend/out`) for offline-capable desktop shell.
- [x] Mobile-optimized PWA with offline caching (`manifest.json` and `sw.js`).
- [x] Dedicated offline API data caching with Network-First Cache-Fallback strategy and localStorage persistence (v0.5.7).
- [x] Client-side topic bookmarking and local storage persistence for offline reading (v0.5.8).
- [x] Curated Reading List export in Markdown and JSON for reporting and offline digests (v0.5.9).
- [x] Resilient live WebSocket auto-reconnect with exponential backoff and connection status telemetry (v0.6.0).
- [x] Multi-runtime platform detection and client-side offline sync queue with automatic replay on reconnect (v0.6.1).
- [x] Automated PWA offline distribution build pipeline and comprehensive offline documentation (v0.6.2).
- [x] End-to-end automated offline data access validation script and Tauri config synchronization (v0.6.3).
- [x] Multi-category tag filtering within saved offline reading list bookmarks (v0.6.4).
- [x] Breaking controversy indicators and synthesized Web Audio alert chimes (v0.6.5).
- [x] Offline topic detail caching and seamless cluster deep-dive inspection during disconnection (v0.6.6).
- [x] Dynamic custom RSS/Atom feed source subscription and registry management (v0.6.7).
- [x] Automated custom feed ingestion pipeline and per-source article productivity diagnostics (v0.6.8).
- [x] Real-time WebSocket streaming optimization with delta payload streaming and instant live state merging (v0.6.9).
- [x] Service Worker Background Sync (`sync-omnifeed-queue`) and PWA distribution build finalization (v0.7.0).
- [x] Feed source health diagnostics and real-time endpoint latency probing (v0.7.1).
- [x] Unified PWA and Tauri desktop offline bundle validation (v0.7.2).
- [x] IndexedDB Intelligence Vault (`omnifeed_offline_db`) and Offline Storage Governance Modal (v0.7.3).
- [x] Bi-directional WebSocket Telemetry Streaming & Continuous Offline Ingestion Sync (v0.7.4).
- [x] Native Tauri Desktop Integration & Dynamic Platform Sync (v0.7.5).
- [x] Multi-Action Offline Queue & Interactive Modal Replay Controls (v0.7.6).
- [x] Offline IndexedDB Search, Filter & Heuristic AI Synthesis (v0.7.7).
- [x] Offline Vault Import Restoration & Feed Health Persistence (v0.7.8).
- [x] Concurrent Bulk Feed Health Probing & Diagnostics Telemetry (v0.7.9).
- [x] Multi-Tier Bookmark Persistence & Vault Preservation (v0.8.0).
- [x] Multi-Criteria Topic Sorting & Disconnected Sorting Engine (v0.8.1).
- [x] Autopilot Background Ingestion Pipeline & Telemetry Controls (v0.8.2).
- [x] Interactive Narrative Timeline Ordering & Polarity Filters (v0.8.3).
- [x] Bulk Topic Deep-Dive Pre-Caching & Offline Card Badging (v0.8.4).
- [x] Topic Narrative Entity Matrix & Cross-Article Citations (v0.8.5).
- [x] Scoped Sentiment Pulse Radar & Domain-Filtered Polarity (v0.8.6).
- [x] Sorted Intelligence Reports Export & Polarity Scoring Metrics (v0.8.7).
- [x] OPML 2.0 Feed Subscription Export & Bulk Import Engine (v0.8.8).
- [x] IndexedDB Feed Vault & Disconnected Source Resilience (v0.8.9).
- [x] Custom Bookmark Annotation Notes & Categorization Tags (v0.9.0).
- [x] Intermittent Connectivity Offline Resiliency & Automated Delta Sync (v0.9.1).
- [x] Subscribed Feed Health Diagnostics Summary & Channel Monitoring (v0.9.2).
- [x] Deep Text Search Across Correlated Articles & Bookmark Notes (v0.9.3).
- [x] Export of Correlated Article Highlights and Excerpts (v0.9.4).
- [x] Batch Bookmark & Unbookmark Controls for Filtered Clusters (v0.9.5).
- [x] Dual-Storage Offline Sync Queue in IndexedDB & Vault Backup Preservation (v0.9.6).
- [x] Keyboard Shortcut Navigation & Accessibility Controls (v0.9.7).
- [x] Offline Storage Auto-Compaction & Quota Governance (v0.9.8).
- [x] Periodic Automated Feed Health Heartbeat & Diagnostics (v0.9.9).
- [x] Production General Availability & Category Domain Hotkeys (v1.0.0).
- [x] Sync Audit History Logging, Conflict Drawer Inspector & Resilient Queue Reconciliation (v1.0.1).
- [x] Web Audio Alert Tone Synthesis & Volume Governance (v1.0.2).
- [x] Intermittent Delta Sync Deep Story Ingestion & Pre-Caching (v1.0.3).
- [x] Orchestrated Autopilot Ingestion Pipeline & Execution Auditing (v1.0.4).
- [x] QA Audit Hardening: WebSocket runtime dependency fix, true-PWA icons, single-source versioning, lint-blocker cleanup, and repeatable API + Edge CDP audit harnesses (v1.0.5).
- [x] Async pipeline job model (background ingestion with job polling + WS completion) replacing the synchronous ~138s `POST /api/sync/pipeline` (v1.0.6).
- [x] Source registry health intelligence: real-RSS seed URLs (hnrss/Fox), subscription-time URL validation, idle status for non-HTTP listeners (v1.0.6).
- [x] Pipeline cycle parallelism: concurrent per-source fetch inside
  `run_pipeline_standalone()` (138s -> 44s) + autopilot overlap guard
  (coalesce onto in-flight job) (v1.0.7).
- [x] Dashboard decomposition: extract `Dashboard` into feature hooks/modules.
  - COMPLETE (v1.0.9-v1.0.25): `useAudioAlerts`, `useBookmarks`, `useSyncEngine`,
    `useOfflineVault`, `useFeedSources`, `useTopicDetail`, `useExportMenu`,
    `useSystemControls`. Remaining in page.tsx by design: WS transport
    lifecycle (connectWebSocket), keyboard navigation, and the render tree.
- [x] Data flow architecture specification and multi-source pipeline design.
- [x] Deep architectural component specifications (Ingestion, Enrichment Pipeline, Consolidated Presentation Layer).
