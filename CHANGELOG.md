# CHANGELOG

Document every adjustment. Track a single, global version string/date/build number sourced from `VERSION.md`.

## [1.0.43] - 2026-12-22

### Added (Tier 1: grouping, 5-layout switcher, per-surface displayMode infra)

- **Topic grouping** (`GET /api/topics?group_by=none|category|source`, default none, 422 on unknown): `primary_source` additive item key with Unknown fallback, stable second sort preserving the requested `sort_by` order within groups, pagination/total/facets unchanged. Frontend Group select beside Sort, param plumbed, offline mirror, grouped headers (empty groups hidden). Focused test `test_get_topics_grouping` passing.
- **5-layout switcher**: `compact-list` (denser triage rows) + `reader` (single-column reading pane) join `list|magazine|cards`; catalog + switcher automatic.
- **Per-surface displayMode infra**: `SurfaceId` dashboard/deep-dive/mobile-drawer/whitelabel-brand + `showFeatureFor`/`setSurfaceOverride`, default show-all (one-UI safe, no call-site behavior change). Real hides wait on Robert's per-surface rulings.
- **QA harness hardening**: `qa_cdp_audit.py` `DESTRUCTIVE_RE` now also skips Quit Server buttons so the full click-sweep cannot shut down the server under test.

### Verified (all green this cycle)

- eslint flat gate 0, `tsc --noEmit` 0, `next build` exit 0 (/ 33.3 kB, first-load 136 kB), backend pytest 35/35 (focused grouping test 1 passed), backlog invariants 23/23, QA API sweep 19/19 0 non-2xx vs :8000.
- Edge CDP light probe on the live :3001 bundle: EXC 0 / console 0 / log 0 / netfail 0 / HTTP>=400 0, in-page `fetch(:8000/status)` returns live healthy body (1.0.42 at probe time, pre-bump), Live WS connected.
- Fixed en route: bare `==`/`!=` eqeqeq trio in the group-header block; stale-chunk false alarm traced to a dying :3000 server (foreign `xrnet-backend.exe` squats :3000, left untouched — Omnifeed serves on :3001 with dual-origin CORS).

## [1.0.42] - 2026-12-22

### Added (Parity Program P2/P3 gaps: Boards, history, Archive, reading ergonomics)

- **Boards rail + tag library** (`ParitySidebar.tsx` + `deriveBoards` in the new
  `frontend/src/hooks/useParityExtras.ts`): bookmark annotation tags become
  Feedly-style Boards — one bookmark lives in many collections
  (multi-membership by construction; literal multi-membership folders stay a
  proposed backend data-model change). Archive view (`showArchive`, read-topics
  grid with precedence over unread-only), Recently Read rail + Continue-reading
  chip (`useRecentHistory` ring buffer, cap 8), reading-time chips
  (`estimateReadingMinutes`), Translate (Q) / Tags (T) / Full-content (W) keys
  with toast-stated preconditions, mark-older-than sweep (3/7/30d), per-feed
  layout memory (`usePerFeedLayout`), auto-read policy (default OFF), text-size
  cycle (root font-size 0.875/1/1.125/1.25).
- **Deep-dive per-source article filter**: `selectedArticleSourceFilter` +
  per-source `<select>` in the Sources List header (2+ sources only,
  client-side `source_name` match, no backend change) + `Clear article
  filters` reset. 14 parity-tier registry entries added to `displayMode.ts`.
- Still proposed (no code): grouping (needs backend sort mode), 5-layout
  switcher (2 new layouts), literal multi-membership folders.

### Verified (all green this cycle, 2026-12-22 loop)

- eslint 0, `tsc --noEmit` 0, backend pytest 35/35, backlog invariants 23/23
  (4+5+6+8), QA API sweep 19/19 0 non-2xx vs :8001 (TEMP copy, BASE untouched;
  live pipeline + firehose cycles ran, test source created/deleted).
- Frontend build exit 0 twice (default bake + `NEXT_PUBLIC_API_URL=:8001`
  bake; route table / 32.6 kB, first-load 135 kB). :3001 serves the fresh
  chunk (verified identical on disk); Edge CDP light probe on the live bundle:
  EXC 0 / console 0 / log 0 / netfail 0 / HTTP>=400 0 (61 buttons, 3 inputs,
  live v1.0.41 badge in the served bundle — badge predates the 1.0.42 bump).
- Tauri mirrors bumped to 1.0.42 alongside VERSION.md.

## [1.0.41] - 2026-12-21

### Fixed (P0: React hydration error #418 on every load with persisted sidebar prefs)

- **ParitySidebar read localStorage during render**: `collapsed` and
  `expandedFolders` used `useState(() => localStorage...)` lazy initializers.
  The server prerender has no localStorage (defaults), the client hydrates
  with persisted values (this profile: collapsed=1, layout=cards,
  theme=contrast, density=compact, mode=advanced) - every load with
  non-default rail prefs threw `Minified React error #418` (uncaught
  exception, zero console/log/network signal otherwise). Converted both to
  the hydration-safe default-first + `useEffect` restore pattern already
  used by `useReadState` / `useLayoutMode` / `useDisplayMode`; verified it
  was the only render-phase storage read in `frontend/src` (page.tsx,
  LayoutSwitcher and all hooks read storage in effects/handlers only).
- Verified: exception probe on the old build reproduced #418 with full
  component stack; after the fix + rebuild + restart, two exception probes
  return `[]` and the CDP light probe reports zero console entries, zero log
  entries, zero failed requests, 0 broken images (85 buttons, 2 inputs,
  full render). One transient "Uncaught" appeared in the first post-restart
  probe run only and never reproduced - attributed to the cold-start race
  seconds after respawn, noted honestly.
- Backlog invariant files now green (23/23 in 12s): `test_backup_snapshot`
  (4), `test_migration_idempotency` (5), `test_client_storage_sync` (6),
  `test_ingestion_failures` (8). TODO boxes stay UNTICKED - the live passes
  (runbook boxes, version-skipped upgrade, reconnect/out-of-order,
  fault-injection) are still open per the gates in TODO.md.
- Also bumped the stale Tauri mirrors (`tauri.conf.json`, `Cargo.toml`
  1.0.39 -> 1.0.41 alongside VERSION.md).

## [1.0.40] - 2026-12-21

### Added (Parity Program: density switch, parity line 54)

- **Comfortable/Compact density**: third `LayoutSwitcher` segment + `density` in `useLayoutMode` (persisted `omnifeed.density`, fail-closed to Comfortable) + `[data-density]` rescale of Tailwind v4 `--spacing` in `globals.css` - the whole app compacts with zero class churn. Verified live via Edge CDP light probe: toggle clicks, `data-density` flips, persistence across reload, zero console errors, zero failed requests. eslint/tsc/build green.

### Fixed (P0: ingestion silently broken on fresh installs since v1.0.6)

- **`topics.embedding_vector` NOT NULL regression**: the v1.0.6 SQLAlchemy `Mapped[]` typing migration left this column as bare `Mapped[Any]` (NOT NULL DDL on fresh `create_all` databases) although the initial-schema migration declares it `nullable=True` and the file's own NOTE mandates `Optional[]` for every non-PK field. Nothing in the codebase ever sets the column (no embedding model in the pipeline), so EVERY new-topic insert failed with `IntegrityError` - `POST /api/firehose/simulate` and `POST /api/sync/pipeline` returned HTTP 200 with `{"status":"error"}` bodies and no broadcast, which also hung the WS broadcast test forever on `receive_json()`. Fixed to `Mapped[Optional[Any]]` (one word; Postgres needs no migration - its DDL was already nullable). Verified: backend suite 34/34 green, QA API sweep 19/19 with live `success` bodies, UI-triggered pipeline cycles grew the DB 254 -> 295 topics.
- **`test_feed_source_health_ping` stale assertion**: now accepts `"idle"` alongside healthy/degraded/unreachable, matching the idle contract in `probe_single_source`, the bulk ping test, and the v1.0.6 seed data (first seed row is the URL-less Bluesky Jetstream listener).

## [1.0.39] - 2026-12-09

### Added (Parity Program P2: the triage pair)

- **Mark all as read** (parity line 69): a toolbar button that marks every topic in the CURRENT filtered view read, with a `confirm()` dialog (bulk action). Scope is computed from the shared `visibleTopics` memo - the SAME expression the grid renders - so the button and the grid can never disagree about what "the current view" means (this replaced the inline grid filter, retiring a redundancy path). Bulk persistence is one state update + one write (not N re-serializations).
- **Unread-only filter** (parity line 56): a `● Unread` toggle (mirrors the Bookmarks toggle) that composes orthogonally with bookmarks/category filters.
- **`m` is now a read/unread toggle** (parity line 71) and the `✓ Read` chip is clickable (per-item undo, `stopPropagation` so it never opens the deep-dive). `useReadState` gains `markUnread` + `markReadMany`.
- Verified live: m toggles both ways, chip click undoes, mark-all dims the full visible grid (9/9), unread-only then shows 0 and restores on toggle-off, `exclude_read_ids` rides every refetch - zero console errors. eslint/tsc/build green.

## [1.0.38] - 2026-12-09

### Added (Parity Program P1 completion: folder tree with unread counts)

- **Expandable folder tree** (`ParitySidebar`): each folder row gains a chevron (persisted open/closed state in `omnifeed.sidebar_tree_expanded`, fail-closed on corrupt entries) that expands to reveal the folder's loaded top topics as child rows - click a child to open its deep-dive, or "View all" to apply the folder filter. This closes the last P1 line from COMPETITIVE_PARITY.md ("folder tree with unread counts").
- **Exact unread counts**: `GET /api/topics` gains `exclude_read_ids` (comma-separated, hard-capped at 1000 server-side) and returns `unread_category_counts` - per-folder counts of topics the client has NOT marked read. Read state stays client-side by design (no accounts); the bounded read set rides the request and only the FACET is affected (items stay unfiltered). Folder badges show unread (bold when >0) with totals in tooltips; offline/legacy payloads fall back to totals. Verified live: marking a topic read drops General 115 → 114 exactly, child rows open the deep-dive overlay, tree expansion survives reload - zero console errors.
- Also fixed during the cycle: the backend respawn silently failed twice because killed processes' orphaned children kept `logs/backend.log` locked (the new spawn's redirect died) - now handled by identifying holders via process command lines and killing by PID (they were our own stale spawns).

## [1.0.37] - 2026-12-09

### Added (Parity Program P3: keyboard parity)

- **Full competitor keymap** (`page.tsx` keydown effect + `?` overlay): `j`/`k` topic navigation (existing), `Enter` open (existing), `b` bookmark (existing), plus **`f`** (competitor star alias), **`m`** (mark focused/open topic read), **`r`** (sync feeds & refresh grid), **`⇧1`/`⇧2`** (switch List/Magazine view), `1-7` category domains (existing), `/` search focus (existing), `Esc` close (existing), `?` help overlay (existing, now documents every key).
- **`useReadState` hook** (`frontend/src/hooks/useReadState.ts`): persisted read tracking (`omnifeed.read_ids`, bounded 500 with oldest-first eviction, fail-closed on corrupt entries - same trust-boundary posture as v1.0.36). Read topics dim (`opacity-60 saturate-50`) with a `✓ Read` chip + tooltip so the dim is never ambiguous.

### Fixed (QA-caught handler bug)

- **`⇧1`/`⇧2` event-shape mismatch**: the first implementation matched only the shifted character (`e.key === "!"`/`"@"`), so synthetic events and some keyboard layouts (digit + `shiftKey`) fell through to the plain-digit category switcher - a silent wrong-action bug. Both shapes now route to the view switch, and the digit branch stays reserved for unshifted `1-7`. Verified with both event shapes via Playwright; category state untouched by either.
- Verified: j focus, f bookmark (Read Later counter moves), m dim + chip, r sync request fires, ⇧1/⇧2 layouts, `?` overlay lists all keys - zero console errors. eslint/tsc/build green.

## [1.0.36] - 2026-12-09

### Added (Parity Program P2: layout & theme switcher)

- **`LayoutSwitcher`** (`frontend/src/components/LayoutSwitcher.tsx`) + **`lib/layoutMode.ts`**: the view-mode + theme control Feedly/Inoreader/Reeder all surface - **List** (compact rows), **Magazine** (default cards), **Cards** (large tiles), plus **Midnight / Daylight / Sepia / High-contrast** themes. Segmented controls with tooltips + `aria-pressed`; selection persists (`omnifeed.layout`/`omnifeed.theme`) and fails closed to defaults on corrupt values. Registry entry `layout-switcher` (parity tier).
- Themes remap Tailwind v4 `--color-*` palette variables per `[data-theme]` scope (`globals.css`) - the whole app recolors (header, rail, cards, modals) with zero class churn. Layout variants drive the grid container + card density in `page.tsx`.

### Fixed (P0 discovered during QA: foreign service hijacked the API port)

- **Dashboard crash + data poisoning via `localhost` port hijack**: a non-Omnifeed Go service (`supertorrent.exe`, `bobcoin/go-supertorrent`) binds `0.0.0.0:8000`/`[::]:8000` and answers every `localhost:8000` fetch with its own JSON; its response poisoned `omnifeed_sources_cache` and the unguarded `setFeedSources(raw)` crashed `sources.slice()` - the whole dashboard died to the error boundary. Hardened on three axes:
  1. **Trust boundary** (`useFeedSources.refreshSources`): only JSON ARRAYS enter state and mirrors (live path, IndexedDB fallback, cache parse all guarded) - a poisoned entry now degrades to empty, verified by regression test.
  2. **`API_BASE` pinned to `127.0.0.1:8000`** (`utils/apiBase.ts`): our uvicorn binds 127.0.0.1 explicitly; on Windows `localhost` resolves to ::1 first so any `0.0.0.0` squatter wins - the literal pins the client to our exact interface. `NEXT_PUBLIC_API_URL` still overrides for real deployments.
  3. **Drift consolidation**: four hooks had re-grown private `const API_BASE` copies beside `utils/apiBase.ts`; all now import the single source.
- Verified: poisoned cache survives (no crash), real data restored (All topics 219, feed rows), layout switching, theme switching, persistence across reload - zero console errors. eslint/tsc/build green.

## [1.0.35] - 2026-12-09

### Fixed (operations: the tray no longer lies about readiness)

- **Identity-aware readiness probes** (`scripts/system_tray.py`): the old probe accepted any `status_code < 500` listener and cheerfully reported a foreign Express server squatted on :3000 as "frontend ready" (caught 2026-12-09 - that false green masked a dead dashboard). Probes now verify WHO answers: the backend must return our `/api/system/status` JSON (the `version` key is the fingerprint) and the frontend an HTML page. A stranger on the port is reported as `foreign process holds the port`, is **never killed** (not a project process), and is never spawned over.
- **`FRONTEND_URL`/`BACKEND_URL` env overrides are now honored end-to-end**: `start_services` hardcoded port 3000 despite the config existing at module top; the spawn, probe, and report now all follow `FRONTEND_URL`. Verified live in all three states: ours ("already serving"), foreign (warned, left alone, fails ready with the right reason), down (spawn + poll). The tray works on :3001 while the port-ownership question is open.

## [1.0.34] - 2026-12-09

### Added (Parity Program P1 completion: per-feed articles filter)

- **Feed rows in the parity rail are now live filters**: clicking a feed shows only topics carrying that feed's articles; clicking again clears. Verified end-to-end - the click fires `GET /api/topics?...&source_id=N` and the grid refilters (API-verified: source 1 -> 90 topics, source 2 -> 56, baseline 219). Feed and folder rows are alternative navigation axes (Feedly/Inoreader semantics): selecting one clears the other; Today resets all filters.
- **`GET /api/topics` gains `source_id`** (backend/main.py): a semi-join on `ArticleTopic -> Article.source_id` keeps the row grain one-per-topic (no DISTINCT needed, counts exact).
- Also fixed during the cycle: an ESLint `eqeqeq` violation in the new fetch guard (strict equality per repo rules).

### Operational notes

- Port :3000 was occupied by an unrelated project's Express server (`workspace/dao`); Omnifeed's frontend is currently served on :3001 with the backend started via the documented `OMNIFEED_ALLOWED_ORIGINS` override. CORS lockdown (v1.0.x hardening) correctly blocked :3001 until the override was applied - the security posture held as designed.

## [1.0.33] - 2026-12-09

### Added (Parity Program P1: the competitor-familiar library rail)

- **`ParitySidebar`** (`frontend/src/components/ParitySidebar.tsx`): the Feedly/Inoreader-style left navigation rail - Today, Read Later (with saved count), Folders (category domains, click-to-filter), and Feeds (per-source article counts + Manage), with competitor naming, tooltips, aria labels, a remembered collapse toggle (`«`/`»`), and a responsive `hidden lg:flex` posture (the mobile pass owns narrow layouts). Filters drive the SAME state as the toolbar chips (`activeCategory` / `showOnlyBookmarks`), so the two surfaces cannot disagree.
- **Global folder facet counts**: `GET /api/topics` now returns `category_counts` (unfiltered GROUP BY), and the rail prefers these true totals over page-derived ones - matching Feedly/Inoreader semantics where folders show TOTALS regardless of filter/pagination (verified live: All 219, General 115, Politics 47, Technology 45). The page-derived fallback keeps the rail honest offline. Registry entry `parity-sidebar` added to `displayMode.ts`.
- Verified: sections render, global counts exact, folder click drives `category=...` API filtering correctly, Read Later toggle works, collapse = 48px rail, zero console errors. eslint/tsc/py_compile/build all green.

## [1.0.32] - 2026-12-09

### Added (Parity Program P0: display-mode foundation)

- **`frontend/src/lib/displayMode.ts`**: the parity/advanced switch foundation - a data-driven feature registry (12 capabilities tiered "parity" vs "advanced" with rationale strings), a persisted `useDisplayMode()` hook (localStorage, fail-closed to "parity", SSR-safe hydration), and an `<html data-display-mode>` mirror for CSS/whitelabel gating.
- **Toolbar display-mode switch** ("🎯 Parity" / "⚡ Advanced") with tooltips explaining both postures. Default is **parity**: Delta Sync, Autopilot, Audio alerts, and the Firehose stream are hidden so the control bar shows only what competing feed readers have (Refresh, Feeds, Saved/Cache, theme, Export, Keys). One click reveals the full beyond-parity set; the choice persists across reloads. Nothing is removed - all capabilities keep developing behind the switch.
- Verified end-to-end: parity default hides advanced controls while parity controls stay visible; toggle reveals them; mode survives reload; zero console errors. eslint/tsc/build green.

### Fixed

- `DEPLOY.md` frontend-serving workflow ordering clarified to stop -> build -> start (the earlier wording could be read as build-while-serving, the exact wedge trigger).

## [1.0.31] - 2026-12-09

### Added (P1: dead-letter ingestion tracking - top critique item)

- **`ingestion_failures` dead-letter log**: per-source fetch/parse failures are now persisted (source label/URL, error class [http/timeout/parse/fetch], HTTP status, message, timestamp) instead of being print()-swallowed in `worker/tasks.py` - the "silent feed rot" gap. A later successful fetch marks the source's rows resolved, so the UI shows current problems without losing history. Recorded in both fetchers (non-200 + exceptions), the pipeline's future-exception path (thunk crashes), and the social firehose.
- **`GET /api/ingestion/failures`** endpoint (open rows by default, `include_resolved` history mode, bounded limit).
- **"Ingestion Health" panel** in the Feeds modal: open-failure count badge, per-row source/error/timestamp with tooltips, explicit green "all feeds clear" state. Verified end-to-end: worker-level e2e (dead URL -> row -> resolve -> cleanup), live endpoint, Playwright smoke, eslint/tsc/build green.
- **`docs/COMPETITIVE_PARITY.md`**: competitive-parity program kickoff (directive 2026-12-09) - full Feedly/Inoreader/Reeder element inventory with purpose/appearance/function mapping, parity-gap list, display-mode architecture (parity default, advanced behind one switch), and the layout-variant evolution program. ROADMAP.md tracks the milestone.

### Fixed

- **`alembic/env.py` ignored `DATABASE_URL`** in online mode: migrations silently used alembic.ini's placeholder Postgres URL, so `deploy_db.sh`'s export had no effect (found when a scratch-DB migration test hung on that dead endpoint). env.py now honors the env var like `backend/database.py` does. The new migration is cycle-tested (upgrade -> downgrade -> re-upgrade) against a scratch database.

### Documented

- `DEPLOY.md`: frontend serving model - the tray/npm start run `next start` (production server over `frontend/.next/`), so source changes need `npm run build` before restart; never build while serving (stale-chunk 400s). Root cause of the earlier "wedge" incidents.
- `TODO.md`: P1 dead-letter item completed; parity backlog added.

## [1.0.30] - 2026-12-09

### Fixed (found by the dual-agent audit cycle)

- **Dev-server wedge incident**: the live `next dev` process degraded into a mixed stale state (HTML shell rendered an old compiled bundle - e.g. a version string since removed from source - while two referenced JS chunks returned 400, so the app mounted no interactivity). Root-caused via cache-disabled CDP reload (proving server-side, not a stale client cache) and resolved by an exact-PID restart of the frontend through the tray's idempotent `--start` (v1.0.27 path: backend probed and skipped, frontend respawned with log capture). Full recovery verified in the CDP audit tab: 9 topic cards, API-driven version badge v1.0.30-ready, Live WS, zero 4xx/5xx, zero console errors. The `distDir: .next-tauri` guard held (no build clobber evidence); the wedge was internal HMR state drift.

### Verified (Edge CDP :9222 dual-agent audit)

- **Local primary audit green**: dedicated CDP audit tab with Runtime/Log/Network telemetry - all six interactive surfaces (Feeds modal, Offline Vault, Export menu, Keyboard Shortcuts, Audio popover, Deep-dive modal incl. entities/timeline/articles/summary) render and operate; edge states pass (empty-result filter, rapid-click sync x3); zero 4xx/5xx; zero console/page errors. Existing user tabs untouched (new audit tab only).
- **Cross-agent channel status**: Muse.ai tab is logged out at its landing page (no composer) - dispatch blocked, left untouched. Multi-model consensus delivered instead via a Gemini channel: blunt critique covering split source-of-truth (PostgreSQL vs IndexedDB/localStorage vs WS), single-node ingestion/serving coupling, agent-velocity vs. invariant risk, silent feed-rot observability gap, migration/idempotency and backup/restore gaps, and a ranked next-step list.

### Documented

- `TODO.md`: audit-informed backlog added (dead-letter tracking, backup/restore runbook, migration idempotency test, written client-storage sync rule, adversarial ingestion failure tests).

## [1.0.29] - 2026-12-08

### Verified (Section 4 exhaustive sweep)

- **Full API re-sweep green**: `qa_api_sweep.py` — 19 calls, 0 non-2xx, including the `[QA-AUDIT-TEST]` create/delete CRUD cycle (test feed cleaned up), heartbeat, firehose simulation, sync pipeline, delta, export, entities, and summarize. Backend healthy at v1.0.28 throughout.
- **Interactive QA green across every surface** post-decomposition: Feeds modal, Offline Vault modal, Export menu, Keyboard Shortcuts modal, Audio settings popover, and the topic deep-dive modal (entities / timeline / articles / summary sections all render). Controls exercised: OLED toggle, category filter, search. Zero console errors, zero page errors, zero 4xx/5xx.
- Harness lesson recorded (third occurrence): `innerText` applies CSS `text-transform`, so label probes must be case-insensitive — an earlier "missing deep-dive" report was this artifact, not a defect.

## [1.0.28] - 2026-12-08

### Changed

- **Section 3 nondestructive cleanup pass**: audited every script against the current repo layout — `deploy_db.sh` (root), `scripts/build_offline_distribution.sh` (self-locating), and the ops tooling (`qa_api_sweep.py`, `qa_cdp_audit.py`, `test_offline_data_access.py`, `validate_pwa.py`, `system_tray.py`) all path correctly; `__pycache__/` is properly gitignored and nothing regenerable is tracked. The script tree was already consolidated (root kept minimal), so no archival was needed.
- DEPLOY.md synced to reality: the tray CLI section now documents the full flag surface (`--sync`, `--open`, `--daemon` were missing), the v1.0.27 lifecycle behavior (idempotent `--start` with stale-listener sweep), the service log locations (`logs/backend.log`, `logs/next.log`), and the below-normal priority policy for all tray spawns.

## [1.0.27] - 2026-12-08

### Fixed

- **System tray `--start` backend failure** (found by the Section 2 verification run): the respawn raced the old backend's graceful teardown — uvicorn died on `bind` against a still-held port, and *silently*, because spawn output went to `DEVNULL` while the failure message pointed at log files that were never written. Fixed three ways: an already-serving guard (idempotent start, no respawn over healthy services), a stale-listener sweep before spawn (`_kill_port`), and real log capture — backend now appends to `logs/backend.log`, frontend to `logs/next.log`, matching the failure message's advice.
- Spawn logging is crash-proof: a shared `_open_log` helper creates `logs/` as needed and falls back to `os.devnull`, so a missing directory can never block service startup (uniform `TextIO` handle, clean `close`).

### Verified (Section 2 pass)

- Full tray lifecycle exercised on Windows: `--status` (healthy, version reported), `--sync` (real ingestion: 7 articles synced), `--stop` (graceful backend shutdown + frontend sweep, both ports confirmed down), `--start` (both services back and serving). The console-menu and pystray-fallback paths are unchanged and compile clean.

## [1.0.26] - 2026-12-08

### Changed

- **Dashboard layout value-ranking pass** (directive Section 1): the toolbar's 12 controls re-clustered by value tier — data & automation (Sync Ingestion, Delta, Autopilot, Feeds with its ⚠️ health badge, Cache) now sits as one unified block so freshness controls and feed health read together; then preferences (Audio + settings gear, OLED), outputs (Export, Firehose), help (Keys), and danger (Quit Server, still last). The audio settings gear also gained an `aria-label` (it renders as a bare glyph beside its paired toggle).
- Audit finding: the filter/sort surface was verified complete — the sort select exposes all four modes (Recent / Most Active / Controversy / Polarity) with matching offline sort branches and tooltips; no state-wired-but-unexposed controls were found.
- Verified: eslint + `tsc --noEmit` + production build clean; live DOM smoke confirms the new order, the Feeds modal working from its new position, and zero 4xx/5xx.

## [1.0.25] - 2026-12-08

### Changed

- **`useSystemControls` extraction — Dashboard decomposition COMPLETE**: the toolbar control actions (manual sync with offline queue + Background Sync registration, firehose pulse simulation, backend shutdown) and their busy flags moved from `page.tsx` into `frontend/src/hooks/useSystemControls.ts`. The WS transport lifecycle deliberately stays in `page.tsx` (transport infra, not a control).
- With this hook, all eight feature hooks are extracted (`useAudioAlerts`, `useBookmarks`, `useSyncEngine`, `useOfflineVault`, `useFeedSources`, `useTopicDetail`, `useExportMenu`, `useSystemControls`) — the decomposition milestone started at v1.0.9 is done. One orphaned import removed.
- Verified: eslint + `tsc --noEmit` + production build clean; live smoke proves each control end-to-end at the request level — sync dispatches `POST /api/actions/sync`, firehose dispatches `POST /api/firehose/simulate` followed by the full refresh chain, and shutdown's confirm dialog was exercised and safely dismissed with the backend staying alive (200).

## [1.0.24] - 2026-12-08

### Changed

- **`useExportMenu` extraction** (Dashboard decomposition milestone): the export dropdown's open state and both download paths moved from `page.tsx` into `frontend/src/hooks/useExportMenu.ts` — server-side topics export (with the v1.0.x open-redirect guard and synthetic-anchor download preserved verbatim) and client-side bookmarks export (JSON / Markdown reading list with annotations). ~120 lines out of the component; filters and bookmark state flow in as read-only inputs.
- Verified: eslint + production build clean; live smoke renders all five menu items, the bookmarks fail-closed alert fires exactly as designed with zero starred topics, and the backend export endpoint answers 200.

## [1.0.23] - 2026-12-08

### Changed

- **`useTopicDetail` extraction** (Dashboard decomposition milestone): the deep-dive modal's state (selection, detail payload, summarizing flag), its auto-load effect, the dual-cache detail fetch (localStorage mirror + IndexedDB durable copy), and the summarize action with its offline bullet-briefing fallback moved from `page.tsx` into `frontend/src/hooks/useTopicDetail.ts` — ~180 lines out of the component. Self-contained hook: no cross-hook dependencies. `TopicDetail` type ownership moved with it.
- Verified: eslint + production build clean; deep-dive modal smoke opens from a topic card, renders entities/sentiment, and the "Refresh AI Summary" action completes end-to-end (API 200, state machine transitions, deterministic backend summary confirmed identical to the rendered one).

## [1.0.22] - 2026-12-08

### Changed

- **`useFeedSources` extraction** (Dashboard decomposition milestone): feed management state (sources list, health badge, subscribe form) and every action — add / delete / ping / heartbeat / ping-all / OPML export+import — moved from `page.tsx` into `frontend/src/hooks/useFeedSources.ts`, ~330 lines out of the component. The sources load path (`refreshSources`) now owns its API -> IndexedDB -> localStorage fallback chain inside the hook, so `fetchSystemData` only orchestrates status+pulse. Offline add/delete stay queue-reconciled (URL-deduped) exactly as before.
- Consolidated four inline modal action bodies into named hook functions; `FeedSource` type ownership moved to the hook (page re-exports for compatibility).
- Verified: eslint + production build clean; live modal smoke renders all seven sections/actions, the fail-closed validation path works through the hook, and zero 4xx/5xx were observed.

## [1.0.21] - 2026-12-08

### Fixed

- **Label tooltip regression from 1.0.17** (found while extracting the vault handlers): the tooltip insert assumed multi-line tags, but the four `<label>` elements are single-line — their `title=` lines landed as JSX text children and would render as literal on-page text (Import Vault label + the three feed-form labels). All four folded into the tag as real attributes; verified in the live DOM.

### Changed

- **`useOfflineVault` extraction** (Dashboard decomposition milestone): the offline cache modal's state (open flag, storage metrics, browser quota) and all five actions (export/import/compact/purge/pre-cache) moved from `page.tsx` into `frontend/src/hooks/useOfflineVault.ts` — ~200 lines out of the component, the offline-persistence contract now lives in one documented place with the fail-closed policy preserved. Nine orphaned imports removed; `FeedSource` exported for hook typing.
- Verified: eslint + production build clean; live modal smoke shows all six vault actions working with no stray text and zero 4xx/5xx.

## [1.0.20] - 2026-12-08

### Changed

- **Toolbar value-ranking pass** (dashboard UI consolidation, directive Section 1): the highest-value action — Sync Ingestion — was buried in the last toolbar cluster between Firehose and Quit Server. The single primary CTA now leads the control bar: `[status] → Sync Ingestion → Delta → Autopilot → utilities → terminal controls`. Verified live in the DOM (first toolbar button is now Sync Ingestion).

## [1.0.19] - 2026-12-08

### Added

- **Real desktop tray icon** (`python scripts/system_tray.py --tray`): pystray notification-area icon wrapping the lifecycle functions — live health line (re-evaluated on each menu open), Open Dashboard (default action), Trigger Sync, Start/Stop Servers (background-threaded so the pipeline's 40s runs never freeze the menu), and Exit Tray. Uses the app's real icon from `src-tauri/icons/`. pystray + Pillow are optional (`scripts/requirements-ops.txt`); without them the console menu is the graceful fallback.
- **Below-normal priority for spawned services** (ops directive): `_spawn_low_priority()` launches uvicorn and the Next server at `BELOW_NORMAL_PRIORITY_CLASS` (Windows) / `nice(5)` (POSIX) so heavy builds and syncs don't hog the workstation.

### Fixed

- pystray calls callable menu labels WITH the MenuItem argument — the zero-arg health label crashed `icon.run()` at startup (caught live in `logs/tray_icon.log`); signature corrected and verified running stable.

## [1.0.18] - 2026-12-08

### Fixed

- **The "interactive" tray menu was inoperable** (directive Section 2 verification): `run_tray()` printed commands [1]-[5] and returned immediately — no input handling existed anywhere in the file. It now runs a real dispatch loop over the same functions the CLI flags use, with clean EOF/Ctrl+C exits and a refreshed status line after each action.
- **`_kill_port` could silently fail**: the PowerShell `Get-NetTCPConnection` lookup paid PS's cold start and its 10s timeout expired on a loaded box (observed live), leaving the port listening while `stop_services` claimed success. Replaced with instant `netstat -ano` parsing + `taskkill`, and stop now reports per-port truth instead of a blanket "all stopped".
- **`start_services` conflated launch with readiness**: "Services launched successfully" printed at spawn while nothing listened (npm + Next boot takes ~30s). It now probes both endpoints (60s budget) and reports exactly what is serving, failing closed on the rest.

### Verified

- Full interactive lifecycle: stop (both ports accurately reported) → start (readiness gate confirms both serving) → post-action status healthy. Unknown-command path and clean exit tested via piped stdin.

## [1.0.17] - 2026-12-08

### Added

- **Tooltip coverage completed across every interactive control** (dashboard UI audit, directive Section 1): a brace-depth JSX scan found 28 of 48 `<button>`/`<label>` elements without `title=`/`aria-label` — every one now carries a descriptive tooltip (tone pickers, export menu items, pagination, modal close/annotation controls, entity-filter chips, timeline toggle, vault import, feed form fields). Icon-only controls (📝 note editor, ✕ closers) included.
- Verified live in the rendered DOM across base view + export menu + audio panel + topic modal (including the bookmarked-only note button), 67 titled elements total.

## [1.0.16] - 2026-12-08

### Added

- **Windows installer bundling wired end-to-end**: `npm run tauri:bundle` runs the web export + `tauri build` via `@tauri-apps/cli@^2` (now a devDependency — no global `cargo install tauri-cli` needed), producing NSIS `Omnifeed_<ver>_x64-setup.exe` and MSI `Omnifeed_<ver>_x64_en-US.msi` in `src-tauri/target/release/bundle/`.
- DEPLOY.md updated with the real build commands (`tauri:build` = exe only, `tauri:bundle` = exe + installers).

### Fixed

- **"Couldn't find a .ico icon" bundle failure**: `bundle.icon` listed only PNGs while Windows NSIS/WIX requires a `.ico` entry — `icons/icon.ico` existed but wasn't listed. Added to the array.

## [1.0.15] - 2026-12-08

### Fixed

- **Export Offline Vault handler is now fail-closed** (interrupted v1.0.12 queue item): the inline onClick read five IndexedDB stores plus localStorage fallbacks with no guard, so any rejection was an unhandled promise and the button a silent no-op. Wrapped in try/catch mirroring the import handler's failure UX (alert + state intact).
- **Nested ternaries de-nested** into named module helpers (`syncButtonLabel`, `polarityColor`) — the JSX-embedded chains at the sync button and firehose polarity badge hid precedence bugs at their nesting depth.

### Verified

- eslint gate clean; production `next build` clean. (The import-vault handler was found already guarded — no change needed there.)

## [1.0.14] - 2026-12-08

### Fixed

- **Tauri export path regression from 1.0.13** (caught minutes after release by the follow-up verification): with `output: "export"` Next writes the export INTO `distDir`, so the new `.next-tauri` split left `out/` (the `frontendDist` contract `tauri.conf.json` points at) stale — the desktop shell would have packaged old assets. `scripts/build-tauri-web.mjs` now syncs the export into `out/` and **fails closed** if either side lacks `index.html`, then removes the reproducible `.next-tauri` intermediate (kept tooling from linting minified bundles in it).
- Verified end-to-end: `out/index.html` fresh with matching chunk hash, server `.next` untouched by the export, intermediate cleaned.

## [1.0.13] - 2026-12-08

### Fixed

- **Export builds no longer clobber the server build** (4th and final cause of the recurring blank-dashboard symptom): `next build` writes `.next` in BOTH server and export modes, so `build:tauri-web` silently replaced the artifacts the running `next start` serves — the HTML then referenced deleted chunks (400 on `page-*.js`, no hydration, stale version badge). `next.config.ts` splits `distDir` by mode (`.next-tauri` for the Tauri export), so the two builds can no longer collide; verified the server `BUILD_ID` survives a full export build.
- **Stale-server detection rule encoded**: a restart can silently fail (the old listener survives); the definitive check is comparing the page chunk hash in served HTML against `.next/static/chunks/app/page-*.js` on disk. This cycle's blank page was only diagnosed because that comparison showed `fdd51d01` (served) vs `f81bd74c` (disk).

### Verified

- Interactive API sweep: 19 calls across 25 routes, 0 non-2xx against live v1.0.12 (registry 8 sources intact; create/delete pair self-cleans).
- Headless render after clean restart: 268 articles, 9 topic cards, zero 4xx/5xx, badge matching VERSION.md.

## [1.0.12] - 2026-12-08

### Fixed

- **System tray/lifecycle CLI was unrunnable on Windows** (`scripts/system_tray.py`): `stop_services()` shelled out to `fuser` (Linux-only, crashed with FileNotFoundError before it could report) and `start_services()` hardcoded `python3` (absent on Windows) + bare `npm` (unresolvable without the `.cmd` shim) and bound the API to `0.0.0.0`, contradicting the v1.0.6 CORS posture. Now cross-platform: port-scoped kill via `Get-NetTCPConnection`/`taskkill` (POSIX keeps `fuser`), `sys.executable` (respects the running venv), `npm.cmd` on Windows, `127.0.0.1` default with `BACKEND_HOST` override.

### Verified

- Desktop shell **smoke test PASS**: `omnifeed.exe` boots ("Initializing Omnifeed Desktop Shell") and stays alive under observation.
- Tray CLI end-to-end: `--status` reports healthy/connected (v1.0.11, 226 articles / 97 topics / 226 discussions); `_kill_port` verified against a throwaway listener only (live servers untouched).
- Ops notes: turn-boundary restarts kill detached PowerShell-launched children (backend died twice that way; the frontend survived) - launch services via bash `nohup ... &` instead. Backend WS-abort noise (`_call_connection_lost` ConnectionResetError) is benign, not a crash traceback.

## [1.0.11] - 2026-12-08

### Fixed

- **Tauri desktop release build unblocked** (three stacked root causes):
  1. `src-tauri/icons/icon.ico` was missing entirely - `tauri-build` requires it for the Windows exe resource regardless of the conf icon list. Generated a real 7-size ICO.
  2. The three "PNG" icons in `src-tauri/icons/` were **ICO files with .png names** (the same masquerade fixed in `frontend/public/` in v1.0.5, never checked at this level). All rebuilt as true PNGs from the known-good PWA source.
  3. `frontendDist: "../out"` pointed at a static export the build never produced - the repo predates the removed `next export` command and never migrated to `output: "export"`. `next.config.ts` now flips export mode via `OMNIFEED_TAURI=1`; the web path keeps its server build.
- `npm run tauri:build` now chains `build:tauri-web` (dependency-free Node launcher setting the env var portably) before cargo; `beforeBuildCommand` points at it for tauri-CLI users.
- Lint config declares Node globals for script/config files (new build script tripped `no-undef` on `process`).
- `.gitignore`: `frontend/src-tauri/target/` (the release build tree + exe would have been staged wholesale).

### Verified

- `cargo build --release` completes (1m49s incremental) producing `omnifeed.exe` (~10 MB) - the desktop shell builds for the first time. Static export `out/` generated and load-bearing for the shell.

## [1.0.10] - 2026-12-08

### Changed

- **Dashboard decomposition step 3 (final)**: extracted `useSyncEngine` (~330 lines: offline queue bookkeeping + replay, incremental delta sync, orchestrated pipeline job, 60s cadence). Dashboard() is down from 2183 to ~1830 lines across the three extractions; `API_BASE` now lives once in `frontend/src/utils/apiBase.ts`.
- **Redundant code paths combined**: the offline queue replay existed as THREE verbatim copies (mount effect, Replay button JSX, and the canonical path). One canonical `replayOfflineQueue` remains and now refreshes BOTH metrics and audit history after draining (each old copy refreshed only one).

### Fixed

- **Autopilot cadence bug**: the 60s sync interval lived in an effect with `[]` deps, so `autopilotEnabled`/`isOffline` were frozen at their mount values - toggling Autopilot never changed what the interval did (it fired delta syncs forever). The cadence now lives in `useSyncEngine` tracking those values as real dependencies.
- A temporal-dead-zone wiring bug in the extraction itself (hook call referencing later-declared state) was caught by lint before release and the hook relocated below the state block.

### Verified

- Offline suite 9/9 green post-extraction (queue accumulation, replay modal, vault import exercise the consolidated path); eslint exit 0; next build clean.

## [1.0.9] - 2026-12-08

### Changed

- **Dashboard decomposition steps 1-2**: extracted `useAudioAlerts` (~80 lines: tone synthesis, preference state + persistence) and `useBookmarks` (~180 lines: reading list, annotation vault, 4 callbacks, the mount-restore block) into `frontend/src/hooks/`. Dashboard() is down from 2183 to ~1900 lines; the persistence contract that was copy-pasted 8x is now documented once per hook.
- All 18 empty `.catch(() => {})` fire-and-forget callbacks carry SAFETY rationale comments per the v1.0.5 annotation policy.

### Security

- Export open-redirect hardening: `handleExport` asserts its URL origin matches `API_BASE` (fail closed) and triggers downloads via a synthetic anchor with `rel="noopener noreferrer"` instead of `window.open` (also popup-blocker immune).

### Verified

- Offline suite 9/9 green end-to-end post-extraction (bookmark/annotation/vault paths exercise the new hook at runtime); eslint exit 0; next build clean.
- Ops note: the uvicorn backend was found dead mid-cycle (all API calls refused); restarted and re-verified. Diagnosis: if the UI renders but shows 0 topics with `ERR_CONNECTION_REFUSED` in console, the backend - not the frontend - is down.

## [1.0.8] - 2026-12-08

### Fixed

- **Stale frontend server served a mismatched build** (the real cause of the "0 topics" blank page): `next start` caches its build manifest at boot, so rebuilding `.next` under a running server makes its HTML reference deleted chunks (HTTP 400 on `page-*.js`) and React never hydrates. Diagnosed via a headless-render probe; restarted on the fresh build (9 topics render). Failure mode recorded in HANDOFF.md/MEMORY.md: **always restart `next start` after a rebuild.**
- `scripts/test_offline_data_access.py` harness, three bugs surfaced by running it: topic cards read immediately after `domcontentloaded` raced the async fetch (and a live WS stream means `networkidle` never settles) -> waits on the card selector; IndexedDB `sources_store` read once before the async mirror write landed -> polls now (this flake had masked real coverage); emoji status labels crashed on Windows cp1252 consoles -> stdout forced to UTF-8 via a typed-safe `getattr` guard.

### Verified

- Offline suite **9/9 green end-to-end**: PWA cache, IndexedDB vault, bookmarks + annotations, deep-dive pre-cache, offline banner + cached badges, offline search, sync-queue accumulation & replay modal, vault import restore.
- Backend pytest 33/33; overlap-guard coalescing contract intact.

## [1.0.7] - 2026-12-08

### Added

- **Pipeline fetch parallelism**: `run_pipeline_standalone()` now fetches all sources concurrently (ThreadPoolExecutor, per-source 10s timeout) while persistence stays serial and order-stable (Jaccard clustering mutates shared topic rows). Live cycle wall time **138s -> 44s**. Feed `pubDate` is now honored (RFC822 + ISO-8601 fallbacks) instead of being parsed and discarded - articles previously all carried ingestion timestamps, flattening narrative timeline ordering.
- **Pipeline overlap guard**: `POST /api/sync/pipeline/async` coalesces onto an in-flight job (`coalesced: true`) instead of stacking a second full cycle - the 60s autopilot interval could previously outrun a long cycle and pile up overlapping runs.
- **Real ESLint configuration**: `frontend/eslint.config.mjs` was `export default []` (every "no errors" lint run was vacuous). Now a flat config with `@typescript-eslint/parser` (TSX was previously unparseable), `@next/eslint-plugin-next` correctness rules, and bug-class core rules (unused bindings, `eqeqeq`, `prefer-const`). Lint is green: 0 problems.
- `worker/pyrightconfig.json` so analyzers resolve the project venv for worker modules.

### Fixed

- **Dangling `reconcileSyncQueue` feature**: the v1.0.1 "resilient queue reconciliation" helper had lost its call site - offline feed actions were blind-`push`ed and duplicates stacked on retries. Both enqueue sites (`handleAddFeed` online-failure and network-failure paths) now reconcile with dedupe by payload URL.
- 9 unused-binding lint findings fixed at source (unused state setter, unused service-worker registration param, 6 unused catch bindings dropped as optional catch bindings).
- `worker/tasks.py` typing: Optional columns coalesced at every token-math/categorization use site (Pyright 0 errors).

### Verified

- Backend 35/35 tests (incl. new coalescing test asserting the second start returns the in-flight job); ESLint exit 0; Next.js production build clean; live: overlap guard coalesces, cycle completes in 44s, WS healthy.

### Notes

- Dependabot group bump merged (Protocol #283: postcss 8.5.34).

## [1.0.6] - 2026-12-08

### Added

- **Async pipeline job model (P1 fix)**: `POST /api/sync/pipeline` runs a synchronous multi-source cycle that took ~138s and blew past client fetch timeouts. New `POST /api/sync/pipeline/async` starts the cycle as a background job and returns a job id immediately; `GET /api/sync/pipeline/jobs/{job_id}` polls status/result. The sync endpoint remains as a compatibility path (scripts, QA sweep). Both share one orchestration body (`_execute_pipeline_cycle`) and broadcast identical `pipeline_completed` WS events. The dashboard's Autopilot/Delta trigger now starts a job and polls it (5-minute hard ceiling) instead of one long blocking fetch.
- `pollable_sources` and `idle_count` fields on `GET /api/sources/health-summary` (schema + response).
- Pyright configuration (`pyrightconfig.json` at repo root and `backend/`) so analyzers resolve the project `.venv`.

### Fixed

- **Feed source rot (P1)**: default Hacker News URL pointed at Firebase's JSON API (RSS parser errored every cycle) and `rss.msn.com` is DNS-dead. Seeds healed to `https://hnrss.org/frontpage` and Fox News (`https://feeds.foxnews.com/foxnews/latest`); existing registry rows healed in place. `POST /api/sources` now rejects non-http(s) URLs at subscription time.
- **Health metrics honesty (P1)**: non-HTTP transport listeners (Bluesky Jetstream, Mastodon, ingestion stubs with empty URLs) were counted as "unreachable", understating fleet health (30% on a healthy fleet). They now report `idle` and are excluded from the uptime denominator (uptime over pollable sources only; `total_sources` still equals the registry size). Probe timeout raised 4s -> 10s to match ingestion (slow-but-alive feeds were falsely flagged).
- **Autopilot toggle state desync (P1)**: the toggle optimistically showed "enabled" even when the settings POST failed or returned non-2xx. It now rolls back to the prior state and surfaces the failure.
- **Durable annotation write swallowed (P1)**: `handleSaveAnnotation` wrapped both the localStorage mirror and the durable IndexedDB write in one silent catch. The mirror is still best-effort, but a durable-write failure now surfaces and keeps the editor open for retry.
- **SQLAlchemy typing debt**: `backend/models.py` migrated to 2.0 `Mapped[]/mapped_column()` annotations (type-only; nullable DDL preserved). This retired 43 false-positive type errors at use sites in `main.py` (legacy `Column()` attributes typed instance reads as `Column[...]`). Remaining 3 errors fixed at source: probe URL narrowing and total-string summary inputs. Pyright: `0 errors` across `main.py`, `models.py`, `database.py`, `schemas.py`.
- **CORS wildcard with credentials (security)**: `allow_origins=["*"]` + `allow_credentials=True` let any website drive the API with cookies. Now restricted to the local dashboard + Tauri origins, extensible via `OMNIFEED_ALLOWED_ORIGINS`.
- **Test hygiene**: `test_sources_opml_export_and_import` leaked two `example.com` sources per suite run (10 accumulated). It now unregisters them; leaked rows purged from the registry.
- Unused imports (`typing.List`, `sys`, `asyncio` pre-job-model) removed; job-runner WS broadcast is best-effort and never flips a completed cycle to failed (also closes the coroutine on bridge failure to avoid un-awaited-coroutine leaks).

### Verified

- Backend 34/34 tests; Next.js production build clean; live verification over HTTP: health contract (`total/pollable/idle`), async job lifecycle (start -> completed, cycle 1), WS `connected` frame; CDP spot-check console/log clean.

## [1.0.5] - 2026-12-08

### Fixed

- **Live feed WebSocket dead on fresh installs (P1)**: `backend/requirements.txt` shipped no ASGI WebSocket library, so uvicorn rejected every `ws://host/api/ws/feed` upgrade with 404 (surfaced by the 2026-12-08 CDP audit as `WebSocket connection to 'ws://localhost:8000/api/ws/feed' failed`). Added `websockets` to `backend/requirements.txt` and verified the socket now opens and streams the `connected` telemetry frame.
- **PWA icons were ICO files with .png names (P2)**: `frontend/public/icon-192.png` and `icon-512.png` were Windows icon resources (48x48/32x32 frames) while `manifest.json` declared 192x192/512x512 PNGs, triggering Chrome's `Resource size is not correct` manifest warning. Re-rendered both to true PNGs at the declared dimensions (originals preserved as `*.ico-backup`).
- **Version drift in dashboard badge (P2)**: the header badge fell back to hardcoded `0.6.0` while `VERSION.md` said 1.0.4. `frontend/next.config.ts` now reads `VERSION.md` at build time and exposes `NEXT_PUBLIC_APP_VERSION`, making `VERSION.md` the true single source for the UI badge.
- **23 empty catch blocks annotated (lint blockers)**: all silent `catch (_) {}` swallows in `frontend/src/app/page.tsx` now carry per-site `/* why this is safe */` rationale (offline cache mirrors are reconstructible from IndexedDB/backend). Two genuinely risky swallows are flagged with TODO(p1) markers in code and in `TODO.md` (durable annotation write at ~L745; autopilot toggle state desync at ~L1538).
- **Two `as unknown as T` casts documented (lint blockers)**: added `SAFETY:` invariant comments for the `webkitAudioContext` and Tauri `window` feature-probe casts in `frontend/src/app/page.tsx`.

### Added

- **Repeatable QA audit harness**: `scripts/qa_api_sweep.py` (non-destructive full-route API sweep with `[QA-AUDIT-TEST]` labels and guaranteed cleanup; never calls `/api/system/shutdown`) and `scripts/qa_cdp_audit.py` (Edge CDP :9222 audit: Runtime/Log/Network/Page listeners attached before navigation, render checks, control inventory, destructive-control blacklist). Both documented in `DEPLOY.md`.
- **Merged `origin/dependabot/npm_and_yarn/frontend/npm_and_yarn-c9a801986b`** (Protocol #282): `next` 15.5.28 -> 15.5.29, `postcss` 8.5.32 -> 8.5.33. Production build re-verified clean.

### Known Issues (tracked in TODO.md)

- `POST /api/sync/pipeline` completes but takes ~138s wall time on a 10-source config (sequential fetch + health probe), which exceeds typical client fetch timeouts (observed at 90s). Needs async job model or per-source parallelism.
- Feed health: 7 of 10 default sources unreachable (DNS/URL rot: `rss.msn.com` no longer resolves, HN feed URL points at a non-RSS JSON endpoint).

## [1.0.4] - 2026-11-08

### Added

- **Orchestrated Autopilot Ingestion Pipeline Endpoint**:
  - Implemented `POST /api/sync/pipeline` in `backend/main.py` executing an end-to-end coordinated ingestion lifecycle:
    - Runs multi-source RSS/Atom channel ingestion, deduplication, Jaccard similarity clustering, sentiment lexicon scoring, and timeline correlation (`run_pipeline_standalone()`).
    - Executes automated channel reachability and latency diagnostics across all active news feeds (`get_sources_health_summary()`).
    - Captures updated live telemetry snapshots and increments cycle execution counters (`last_run`, `run_count`).
    - Broadcasts real-time WebSocket notifications (`pipeline_completed`) to all connected frontend clients.
  - Added unit test `test_orchestrated_sync_pipeline_endpoint` in `backend/tests/test_api.py` (31/31 backend tests passing).
- **Interactive Autopilot Cycle Tracking & Sync Audit History**:
  - Wired frontend "⚡ Autopilot" toggle button in `frontend/src/app/page.tsx` to automatically trigger `POST /api/sync/pipeline` on interval, displaying real-time cycle execution counters (`⚡ Autopilot #<count>`).
  - Recorded pipeline synchronization operations in client-side IndexedDB `sync_audit_store` for transparent offline auditing.
  - Linked the "Show Sync Audit Log" toggle in the Offline Storage Manager modal to dynamically refresh and display the latest sync records.

## [1.0.3] - 2026-11-08

### Added

- **Intermittent Delta Sync Deep Story Ingestion & Pre-Caching**:
  - Enhanced incremental delta sync endpoint (`GET /api/topics/delta`) in `backend/main.py` with `category` domain filtering and optional `include_details=true` query parameter.
  - When `include_details=true`, delta sync batches embed comprehensive correlated source article excerpts, narrative timeline milestones, extracted entity markers, and sentiment breakdowns directly into the payload.
  - Extended frontend delta sync engine (`triggerIncrementalDeltaSync`) in `frontend/src/app/page.tsx` to automatically persist fetched deep-dive story objects directly into IndexedDB `details_store` (`saveTopicDetailToIndexedDB`) alongside summary topic cards.
  - Added automatic execution audit tracking recording `delta_sync` operations with itemized counts into `sync_audit_store` for full offline transparency.
  - Added backend unit and integration tests in `backend/tests/test_api.py` validating category-filtered delta sync and embedded topic detail structures (30/30 backend tests passing).
  - Verified end-to-end with Playwright and automated offline test suite (9/9 passing).

## [1.0.2] - 2026-11-08

### Added

- **Audio Alert Volume & Tone Synthesis Controls**:
  - Implemented configurable audio volume slider (0% to 100%) and tone profile synthesis (`chime`, `radar`, `sonar`) via Web Audio API without external audio dependencies.
  - Added persistent audio preferences in LocalStorage (`omnifeed_audio_volume`, `omnifeed_alert_tone`).
  - Added popover configuration UI with live audio alert test playback in the header operations bar.

## [1.0.1] - 2026-11-08

### Added

- **Sync Audit Logging & Conflict History**:
  - Implemented `sync_audit_store` in IndexedDB v4 (`frontend/src/utils/offlineStore.ts`) with functions `recordSyncAuditEntry`, `getSyncAuditHistory`, and `clearSyncAuditHistory` tracking background and manual synchronization replay history.
  - Added collapsible Sync Audit History & Conflict Log drawer in the Offline Storage & Cache Manager modal displaying real-time execution status badges (`synced`, `failed`, `conflict_resolved`), itemized details, and execution timestamps.
  - Implemented `reconcileSyncQueue` and structured action metadata (`retry_count`, `last_error`, `status`) to avoid duplicate background operations and gracefully track offline failures.
  - Ensured offline sync queue actions in error catch blocks persist concurrently to IndexedDB `metrics_store`.

## [1.0.0] - 2026-11-08

### Added

- **Production General Availability & Rapid Category Hotkeys**:
  - Implemented numerical keyboard hotkeys `1` through `7` in `frontend/src/app/page.tsx` allowing instant switching across intelligence domains ("All", "General", "Technology", "Business", "Politics", "Science", "Entertainment") without mouse usage.
  - Enhanced the Keyboard Shortcuts Reference modal with domain switching guidance (`1 – 7`).
  - Reached Production General Availability (v1.0.0) milestone with consolidated single-page dashboard, dual-tier SQLite/PostgreSQL persistence, local AI summarization, real-time WebSocket streaming, PWA offline caching, IndexedDB v3 vault, feed health heartbeat diagnostics, and full desktop Tauri v2 packaging.

## [0.9.9] - 2026-11-08

### Added

- **Periodic Automated Feed Health Heartbeat & Diagnostics**:
  - Implemented `POST /api/sources/heartbeat` in `backend/main.py` executing concurrent HTTP latency probing and uptime telemetry across all registered RSS/Atom feeds, returning `SourceHealthSummaryResponse`.
  - Added "💓 Heartbeat" interactive action button in the Feed Sources modal of `frontend/src/app/page.tsx` updating overall channel reachability metrics, average latencies, and per-source status badges.
  - Added unit test `test_sources_heartbeat_trigger` in `backend/tests/test_api.py` (30/30 backend tests passing).
  - Validated with Playwright tests, offline caching suite (9/9 passed), and screenshot verification.

## [0.9.8] - 2026-11-08

### Added

- **Offline Storage Auto-Compaction & Quota Governance**:
  - Implemented `compactOfflineVault(preserveLimit)` in `frontend/src/utils/offlineStore.ts` pruning oldest unbookmarked story details from IndexedDB `details_store` while strictly preserving bookmarked topics, user notes/tags, feed sources, and pending offline sync actions.
  - Implemented `getStorageQuotaEstimate()` in `frontend/src/utils/offlineStore.ts` querying `navigator.storage.estimate()` for total disk quota allocation and active utilization percentages.
  - Integrated Storage Quota Governance progress bar and telemetry badges in the Offline Storage & Cache Manager modal of `frontend/src/app/page.tsx`.
  - Added "🗜️ Compact Vault" trigger button with live feedback notifications informing users of pruned detail counts.
  - Validated compaction behavior, quota calculations, and visual rendering via Playwright end-to-end tests and visual screenshot inspection.

## [0.9.7] - 2026-11-08

### Added

- **Keyboard Shortcut Navigation & Accessibility Controls**:
  - Implemented global `keydown` event listener in `frontend/src/app/page.tsx` supporting rapid triaging and keyboard-driven navigation:
    - `j` / `ArrowRight`: Navigate forward to the next topic cluster card across pages.
    - `k` / `ArrowLeft`: Navigate backward to the previous topic cluster card across pages.
    - `Enter`: Open focused cluster deep-dive modal.
    - `b`: Toggle bookmark on focused cluster card or inside active deep-dive modal.
    - `/`: Focus search bar input field instantly.
    - `Escape`: Close active modal or blur search input.
    - `?`: Toggle Keyboard Shortcuts Reference modal.
  - Added visual focus ring indicator (`ring-2 ring-cyan-500/60 shadow-lg`) highlighting the active topic cluster card during keyboard traversal.
  - Added "⌨️ Keys" quick-access action button to dashboard header opening the Keyboard Shortcuts Reference dialog.
  - Added accessible Keyboard Shortcuts Reference modal dialog detailing all keybindings.
  - Automated Playwright end-to-end verification of keyboard traversal, modal triggers, bookmarking, and visual modal rendering.

## [0.9.6] - 2026-11-08

### Added

- **Dual-Storage Offline Sync Queue in IndexedDB & Vault Backup Preservation**:
  - Implemented `saveSyncQueueToIndexedDB` and `getSyncQueueFromIndexedDB` in `frontend/src/utils/offlineStore.ts` storing uncommitted sync operations in IndexedDB `metrics_store`.
  - Added dual-write and fallback synchronization across IndexedDB and `localStorage` in `frontend/src/app/page.tsx` during offline queue enqueue, replay, and purge.
  - Included pending sync queue operations (`syncQueue`) in offline vault JSON export archives and restoration workflows (`importOfflineVault`).
  - Extended Playwright automated test suite in `scripts/test_offline_data_access.py` validating IndexedDB sync queue persistence.

## [0.9.5] - 2026-11-08

### Added

- **Batch Bookmark & Unbookmark Controls for Filtered Clusters**:
  - Implemented `handleBatchBookmarkVisible` and `handleBatchUnbookmarkVisible` in `frontend/src/app/page.tsx` allowing one-click batch bookmarking or removal of all visible topics on the current view/page.
  - Multi-tier synchronization updates across both IndexedDB (`saveBookmarksToIndexedDB`) and `localStorage` (`omnifeed_bookmarks`) with real-time feedback toast notifications.
  - Added "★ Bookmark Visible" and "☆ Clear" batch control pills directly beside the topic count header in the main dashboard view.
  - Validated batch bookmarking workflows and counter badges via automated Playwright testing.

## [0.9.4] - 2026-11-08

### Added

- **Export of Correlated Article Highlights and Excerpts**:
  - Enhanced `GET /api/topics/export` in `backend/main.py` with `include_articles` query parameter, including correlated source article titles, URLs, publication dates, and text excerpts in JSON artifacts, and concatenated article citations in CSV exports.
  - Added "Export with Articles (JSON)" action button to the global export dropdown menu in `frontend/src/app/page.tsx`.
  - Added unit test `test_export_topics_with_correlated_articles` in `backend/tests/test_api.py` (29/29 backend tests passing).
  - Verified Next.js production build and automated Playwright offline test suite (9/9 steps passing).

## [0.9.3] - 2026-11-08

### Added

- **Deep Text Search Across Correlated Articles & Bookmark Notes**:
  - Expanded backend search in `GET /api/topics` and `GET /api/topics/export` (`backend/main.py`) to join correlated source articles (`ArticleTopic` -> `Article`), searching across topic title, summary, article headline, and raw article text content with distinct topic resolution.
  - Enhanced client-side offline and bookmark search in `frontend/src/app/page.tsx` to search across custom bookmark annotation notes, categorization tags, and offline article text.
  - Added automated unit test `test_topics_search_across_correlated_articles` in `backend/tests/test_api.py` (28/28 backend tests passing).
  - Validated offline Playwright suite `scripts/test_offline_data_access.py` and visual UI responsiveness.

## [0.9.2] - 2026-11-08

### Added

- **Subscribed Feed Health Diagnostics Summary & Channel Monitoring**:
  - Implemented `GET /api/sources/health-summary` in `backend/main.py` aggregating reachability, concurrent latency measurements, and system uptime percentages across all registered feed sources.
  - Added `SourceHealthSummaryResponse` schema in `backend/schemas.py`.
  - Added dynamic uptime percentage and latency telemetry badges in the "Feed Sources & Subscriptions" modal of `frontend/src/app/page.tsx`.
  - Added real-time degraded channel warnings (`⚠️ <count>`) on the navbar Feeds button.
  - Added automated unit and integration test `test_sources_health_summary_endpoint` in `backend/tests/test_api.py` (27/27 backend tests passing).

## [0.9.1] - 2026-11-08

### Added

- **Intermittent Connectivity Offline Resiliency & Automated Periodic Delta Sync**:
  - Incremental topic delta synchronization endpoint (`GET /api/topics/delta?since=...`) in `backend/main.py` allowing low-bandwidth updates and timestamp-based diff ingestion.
  - Added `TopicDeltaResponse` schema in `backend/schemas.py`.
  - Added interactive "🔄 Delta" sync trigger and live roundtrip latency indicator (`● Live WS <latency>ms`) in the navigation bar of `frontend/src/app/page.tsx`.
  - Implemented automatic periodic 60-second delta synchronization background worker and window online reconnection handlers.
  - Enhanced offline queue replay with partial failure resilience: unfulfilled actions remain preserved in `omnifeed_sync_queue` if network drops intermittently mid-replay.
  - Automated unit test `test_topics_incremental_delta_sync` in `backend/tests/test_api.py` (26/26 backend tests passing).

## [0.9.0] - 2026-11-08

### Added

- **Custom Bookmark Annotation Notes & Categorization Tags**:
  - Upgraded IndexedDB offline database schema to `DB_VERSION = 3` with dedicated `bookmark_notes` object store in `frontend/src/utils/offlineStore.ts`.
  - Added persistent client-side storage helpers `saveBookmarkAnnotationToIndexedDB`, `getBookmarkAnnotationsFromIndexedDB`, and `deleteBookmarkAnnotationFromIndexedDB`.
  - Integrated interactive bookmark annotation and tag editor within the topic cluster deep-dive modal in `frontend/src/app/page.tsx` (`📝 Edit Note / Tags`, rich note textarea, tag chips editor, and save handler).
  - Rendered inline notes and tag badges on bookmarked cards in the main feed view.
  - Added dynamic bookmark tag filter pills (`#tag`) in the header filtering bar when viewing saved bookmarks.
  - Enriched universal Reading List export in both JSON and Markdown formats (`handleExportBookmarks`) to include custom user notes and associated tag taxonomies.
  - Fully preserved bookmark annotations in offline vault JSON archives (`exportOfflineVault` and `importOfflineVault`).
  - Extended Playwright automated test suite in `scripts/test_offline_data_access.py` validating IndexedDB v3 `bookmark_notes` persistence.

## [0.8.9] - 2026-11-08

### Added

- **IndexedDB Feed Vault & Disconnected Source Resilience**:
  - Upgraded IndexedDB offline intelligence database schema to `DB_VERSION = 2` with dedicated `sources_store`.
  - Added persistent client-side caching of all news and custom RSS/Atom feeds via `saveSourcesToIndexedDB` and `getSourcesFromIndexedDB`.
  - Wired optimistic offline updates for feed subscription additions and deletions directly into the IndexedDB vault, ensuring channels remain accessible across browser restarts during complete network disconnections.
  - Extended the "Offline Intelligence Storage" modal with "Saved Feeds" metric cards, updated footprint analytics, and full feed sources preservation in JSON vault exports and imports.
  - Enhanced automated Playwright suite in `scripts/test_offline_data_access.py` to assert IndexedDB feed source persistence.

## [0.8.8] - 2026-11-08

### Added

- Standardized OPML 2.0 subscription export endpoint (`GET /api/sources/opml`) in `backend/main.py` formatting all active feed subscriptions into compliant XML outline trees.
- Bulk OPML subscription import endpoint (`POST /api/sources/opml`) in `backend/main.py` parsing XML/JSON outlines with deduplication and transactional insertion.
- Frontend OPML Export and Import controls in `frontend/src/app/page.tsx` within the Feed Subscriptions & Sources modal with toast notifications.
- Automated unit and integration test `test_sources_opml_export_and_import` in `backend/tests/test_api.py` (25/25 tests passing).

## [0.8.7] - 2026-11-08

### Added

- Multi-criteria priority sorting for intelligence export reports (`GET /api/topics/export?sort_by=...`), exporting clusters strictly ordered by coverage density, controversy, sentiment polarity, or recency.
- Included controversy score and sentiment score attributes within exported CSV and JSON artifacts.
- Frontend export handler synchronization in `frontend/src/app/page.tsx` passing active sort state to generated reports.
- Automated unit test `test_export_topics_with_sorting` in `backend/tests/test_api.py` (24/24 tests passing).

## [0.8.6] - 2026-11-08

### Added

- Scoped sentiment pulse telemetry endpoint `GET /api/sentiment/pulse?category=...` in `backend/main.py` enabling category-level sentiment breakdown and polarity ratios.
- Real-time category-filtered sentiment radar updates in `frontend/src/app/page.tsx`, updating top dashboard metrics when selecting different intelligence domains.
- Automated unit test `test_sentiment_pulse_category_filter` in `backend/tests/test_api.py` (23/23 tests passing).

## [0.8.5] - 2026-11-08

### Added

- Topic narrative entity relationship matrix endpoint `GET /api/topics/{topic_id}/entities` in `backend/main.py`, providing entity co-occurrence counts and citing article linkages.
- Interactive entity network explorer in the topic cluster deep-dive modal in `frontend/src/app/page.tsx`, enabling click-to-filter highlighting of source articles mentioning selected entities.
- Automated unit test `test_topic_detail_entity_matrix_endpoint` in `backend/tests/test_api.py` (22/22 tests passing).

## [0.8.4] - 2026-11-08

### Added

- Bulk offline topic deep-dive pre-caching mechanism (`⬇️ Pre-Cache All Deep-Dives`) in `frontend/src/app/page.tsx`, allowing full narrative storylines, articles, and timelines to be indexed into `details_store` for zero-connectivity browsing.
- Topic card offline cached badge indicators (`💾 Cached`), visually confirming which story clusters are available locally in the IndexedDB vault during offline operations.
- Extended automated Playwright test suite in `scripts/test_offline_data_access.py` to validate pre-caching and offline cached badges.

## [0.8.3] - 2026-11-07

### Added

- Chronological ordering and polarity filtering query parameters (`timeline_order`, `min_polarity`) for `GET /api/topics/{topic_id}` in `backend/main.py`.
- Interactive timeline direction controls (Oldest First / Newest First) and polarity selector (+ Positive, - Negative, All Sentiment) in the topic cluster deep-dive modal in `frontend/src/app/page.tsx`.
- Automated unit test `test_topic_detail_timeline_ordering_and_filtering` in `backend/tests/test_api.py` (21/21 tests passing).

## [0.8.2] - 2026-11-07

### Added

- Autopilot background ingestion settings API (`GET` & `POST /api/settings/autopilot`) enabling automated dynamic scheduling and state inspection.
- Interactive "⚡ Autopilot" toggle button in the dashboard navbar (`frontend/src/app/page.tsx`) with real-time status pulses and tooltips.
- Automated unit test `test_autopilot_settings_lifecycle` in `backend/tests/test_api.py` (20/20 tests passing).

## [0.8.1] - 2026-11-07

### Added

- Multi-criteria topic sorting in backend API (`GET /api/topics?sort_by=...`), supporting ordering by recent updates (`latest`), article volume (`articles`), controversy level (`controversy`), and sentiment extremity (`sentiment`).
- Interactive sort selector dropdown in the global controls bar of `frontend/src/app/page.tsx`, supporting both online dynamic API sorting and offline IndexedDB client-side sorting.
- Automated unit test `test_get_topics_multi_criteria_sorting` in `backend/tests/test_api.py` validating sort ordering across all criteria (19/19 tests passing).

## [0.8.0] - 2026-11-07

### Added

- Multi-tier bookmark persistence layer synchronizing saved reading list IDs across both IndexedDB (`metrics_store`) and `localStorage` (`omnifeed_bookmarks`).
- Offline Vault bundle export and restoration now includes saved reading list bookmarks (`omnifeed_offline_vault_*.json`), enabling complete cross-machine bookmark preservation.
- Extended automated Playwright test suite in `scripts/test_offline_data_access.py` to validate bookmark creation, persistence, and vault restoration.

## [0.7.9] - 2026-11-07

### Added

- Concurrent bulk feed health diagnostics and latency probing endpoint `POST /api/sources/ping-all` in `backend/main.py`.
- Interactive "⚡ Ping All Feeds" button in the Feeds modal in `frontend/src/app/page.tsx` with instant batch health updates and offline local storage caching.
- Automated backend unit test `test_feed_sources_bulk_health_ping` verifying concurrent health status across all registered sources (18/18 tests passing).

## [0.7.8] - 2026-11-07

### Added

- Offline intelligence vault file import (`importOfflineVault`) and restoration button (`📥 Import Vault`) in the Offline Storage Manager modal.
- Persistent offline feed source health diagnostics and latency metrics stored in `omnifeed_sources_cache` for inspection in disconnected contexts.
- Extended automated Playwright verification in `scripts/test_offline_data_access.py` testing vault import restoration into IndexedDB.

## [0.7.7] - 2026-11-07

### Added

- Offline topic filtering and full-text keyword search directly executed over the IndexedDB persistent cache.
- Heuristic offline AI bullet briefing synthesis in `handleSummarize()`, allowing immediate cluster summaries when disconnected and saving updates to the local IndexedDB vault.
- Extended automated Playwright test suite in `scripts/test_offline_data_access.py` validating offline search queries and result rendering.

## [0.7.6] - 2026-11-07

### Added

- Multi-action offline synchronization queue supporting `add_feed`, `delete_feed`, and `sync_feeds` actions with optimistic UI feedback.
- Interactive queue inspection and instant manual queue replay button (`⚡ Replay Queue Now`) in the Offline Storage Manager modal.
- Extended Playwright automated test suite in `scripts/test_offline_data_access.py` to validate multi-action queue buildup and modal replay buttons.

## [0.7.5] - 2026-11-07

### Added

- Native Tauri v2 desktop integration refinement with runtime `get_desktop_info` command handler and dynamic build version logging.
- Enhanced cross-platform desktop runtime detection in `frontend/src/app/page.tsx` recognizing both `__TAURI__` and `__TAURI_INTERNALS__` objects.
- Dynamically synchronized Tauri build validation in `scripts/build_offline_distribution.sh` matching single-source `VERSION.md`.

## [0.7.4] - 2026-11-07

### Added

- Bi-directional WebSocket real-time streaming with immediate telemetry snapshots and topic delta delivery upon client connection handshake (`/api/ws/feed`).
- Interactive WebSocket client commands supporting `{"action": "request_snapshot"}` for on-demand live state retrieval.
- Automated client-side IndexedDB synchronization on live WebSocket delta events, keeping the offline intelligence vault continuously primed with incoming stories.
- Automated backend unit test `test_websocket_immediate_snapshot_and_request_action` validating WebSocket handshake, payload structure, and client request actions.

## [0.7.3] - 2026-11-07

### Added

- Client-side IndexedDB persistent storage vault (`frontend/src/utils/offlineStore.ts`) providing robust offline storage for clustered topics, detailed articles, and storage telemetry metrics.
- Interactive Offline Storage & Cache Manager modal accessible via the navigation header (`💾 Cache`), displaying stored topic counts, deep-dive detail counts, estimated byte footprint, and pending background sync queues.
- Offline Vault JSON archive export capability, enabling offline backups and data portability even in fully air-gapped environments.
- Selective offline cache purging and real-time storage metrics recalculation.
- Enhanced Playwright automated offline verification suite in `scripts/test_offline_data_access.py` testing IndexedDB record counts and modal interactions.

## [0.7.2] - 2026-10-24

### Added

- Synchronized Tauri desktop configuration bundle version to v0.7.2 in `frontend/src-tauri/tauri.conf.json`.
- Enhanced `scripts/build_offline_distribution.sh` with automated schema, version, and icon validation for Tauri v2 native desktop builds.
- Refined cross-platform runtime indicator badge in `frontend/src/app/page.tsx` with offline capability and sync queue guidance.
- Verified offline caching and queue operations across PWA and desktop configurations via Playwright test suite (`verify_platform_offline.py` and `scripts/test_offline_data_access.py`).
- All 16 backend unit and integration tests passing.

## [0.7.1] - 2026-10-24

### Added

- Feed Source Health Diagnostics & Latency Probing endpoint `POST /api/sources/{id}/ping` in `backend/main.py`.
- Response schemas `SourcePingResponse` and health metadata attributes (`status`, `latency_ms`) in `backend/schemas.py`.
- Interactive "⚡ Ping" action button on feed cards with real-time health indicator chips (`● healthy (<latency>ms)`) in `frontend/src/app/page.tsx`.
- Automated test `test_feed_source_health_ping` in `backend/tests/test_api.py` (16/16 backend tests passing).
- Verified feed health probe visual interactions via Playwright test (`verify_feed_ping.py`).

## [0.7.0] - 2026-10-24

### Added

- Upgraded Service Worker (`frontend/public/sw.js`) to cache buckets `omnifeed-static-v3` and `omnifeed-api-v3`.
- Implemented Service Worker Background Sync (`sync-omnifeed-queue`) and duplex client messaging handlers (`TRIGGER_QUEUE_REPLAY`, `BACKGROUND_SYNC_COMPLETED`, `SKIP_WAITING`, `PURGE_EXPIRED_CACHES`).
- Enhanced client-side service worker hooks in `frontend/src/app/page.tsx` registering `sync-omnifeed-queue` when queuing actions while disconnected.
- Enhanced PWA validation script (`scripts/validate_pwa.py`) checking Background Sync handlers, message dispatchers, and manifest compliance.
- Updated `DEPLOY.md`, `README.md`, and `VISION.md` with complete documentation for offline data synchronization.
- Verified PWA offline sync workflow via Playwright (`verify_pwa_sync.py`), offline distribution build (`scripts/build_offline_distribution.sh`), and 15/15 passing backend unit tests.

## [0.6.9] - 2026-10-24

### Added

- Optimized WebSocket broadcast streaming in `backend/main.py` with delta updates (`recent_topics`), live telemetry counts, and sentiment metrics delivered directly over the active socket.
- Added live snapshot telemetry helper `get_live_telemetry_snapshot(db)` in `backend/main.py`.
- Instantaneous client-side state merging in `frontend/src/app/page.tsx` directly inserting WebSocket topic deltas into page 1 clusters and updating telemetry counters without requiring full round-trip HTTP refetches.
- Added automated unit test `test_websocket_optimized_broadcast_payload` in `backend/tests/test_api.py` (16/16 tests passing).
- Verified WebSocket live broadcast streaming and instant UI updates via Playwright test suite (`verify_websocket_streaming_optimization.py`).

## [0.6.8] - 2026-10-24

### Added

- Integrated custom subscribed feeds directly into ingestion and clustering pipeline in `worker/tasks.py`.
- Added per-feed `article_count` productivity metrics in `GET /api/sources` and `backend/schemas.py`.
- Displayed live article count badges on source cards in the dashboard Feed Management modal (`frontend/src/app/page.tsx`).
- Updated unit test suite in `backend/tests/test_api.py` validating article count diagnostics (15/15 tests passing).
- Verified UI diagnostics with Playwright test (`verify_feed_source_diagnostics.py`).

## [0.6.7] - 2026-10-24

### Added

- Custom feed subscription endpoints (`POST /api/sources` and `DELETE /api/sources/{id}`) in `backend/main.py`.
- Dynamic Feed Sources & Subscriptions modal dialog in `frontend/src/app/page.tsx` with category type dropdown, subscription form, real-time channel counts, and unsubscribe actions.
- Local storage fallback for feed catalogue cache (`omnifeed_sources_cache`) during offline browsing.
- Unit test `test_custom_feed_subscription_lifecycle` in `backend/tests/test_api.py` (15/15 tests passing).
- Verified feed subscription workflow and modal UI via Playwright test (`verify_feed_subscription_modal.py`).

## [0.6.6] - 2026-10-24

### Added

- Offline topic detail caching in `frontend/src/app/page.tsx`: automatically saves fetched topic intelligence clusters, extracted entities, correlated articles, and narrative timelines into `localStorage` (`omnifeed_topic_detail_<id>`).
- Seamless offline modal viewing: clicking topic cluster cards while disconnected from the server falls back to locally cached cluster details with all narrative timelines and intelligence intact.
- Verified offline topic modal rendering using Playwright test suite (`verify_offline_topic_detail_modal.py`) and visual screenshot inspection.
- 14/14 backend unit/integration tests and automated offline access suite passing.

## [0.6.5] - 2026-10-24

### Added

- Breaking news controversy indicators ("🔥 BREAKING") on high-controversy and high-velocity topic clusters.
- Synthesized Web Audio API alert chime toggle ("🔔 Audio On" / "🔕 Audio") in dashboard header for instant auditory breaking alerts without external audio file dependencies.
- Backend `/api/topics` endpoint enhanced with `controversy_score`, `sentiment_score`, and `is_breaking` boolean flags.
- Verified breaking badges and audio toggle with Playwright test suite (`verify_breaking_alert_and_audio.py`).
- All 14 backend unit/integration tests passing.

## [0.6.4] - 2026-10-24

### Added

- Enhanced topic bookmark filtering with combined category tag selectors (All, General, Technology, Business, Politics, Science, Entertainment).
- Interactive amber highlighting for category filter pills when filtering saved reading list topics.
- Verified visual behavior and category empty states with Playwright test suite (`verify_bookmark_tag_filtering.py`).
- All 14 backend unit/integration tests passing.

## [0.6.3] - 2026-10-24

### Added

- Created dedicated end-to-end automated offline verification script (`scripts/test_offline_data_access.py`) simulating disconnected browser state, validating service worker caching, checking local topic persistence, and testing offline sync queue operations.
- Synchronized Tauri desktop configuration bundle version to v0.6.3 (`frontend/src-tauri/tauri.conf.json`).
- Verified 14/14 backend unit/integration tests and offline access suite execution.

## [0.6.2] - 2026-10-24

### Added

- Automated offline and PWA distribution build script (`scripts/build_offline_distribution.sh`) validating Web Manifest schemas, icons, Next.js build compilation, and service worker compliance.
- Added 192x192 and 512x512 maskable PWA icons to `frontend/public/` referenced in `manifest.json`.
- Comprehensive offline execution documentation in `DEPLOY.md` and `README.md` covering PWA caching, localStorage fallback, and offline sync queue mechanisms.
- Verified 14/14 backend unit/integration tests and production Next.js build pass.

## [0.6.1] - 2026-10-24

### Added

- Multi-runtime platform detection chip in navigation bar dynamically resolving `Desktop (Tauri)`, `PWA`, or `Web` based on browser capabilities and window bindings.
- Client-side persistent offline sync queue (`omnifeed_sync_queue`) stored in localStorage when disconnected from the backend.
- Dynamic "⚡ Queue Sync" action button with pulsing counter badge displaying pending synchronization operations while offline.
- Automated queue flush and ingestion execution upon network reconnection.
- Verified offline queuing, visual indicators, and headless interactions via Playwright test suite.
- All 14 backend unit and integration tests passing.

## [0.6.0] - 2026-10-24

### Added

- Resilient WebSocket streaming with exponential backoff automatic reconnection (1s scaling to 16s) in `frontend/src/app/page.tsx`.
- Connection lifecycle indicator badge with informative tooltip ("Live WS", "Reconnecting (attempt #)", or "Polling fallback").
- All 14 backend unit and integration tests passing.
- Verified visual connectivity indicators via automated Playwright test suite.

## [0.5.9] - 2026-10-24

### Added

- Curated Reading List Export in Markdown and JSON formats (`handleExportBookmarks`) for offline intelligence briefs and reporting.
- Restructured universal Export dropdown dividing standard filtered feed topics from starred reading list exports.
- Verified visual menu layout and blob generation via Playwright automated headless tests.
- All 14 backend unit and integration tests passing.

## [0.5.8] - 2026-10-24

### Added

- Client-side topic bookmarking and offline persistence: star bookmark toggle buttons on topic cards, in-modal bookmarking actions, and automatic localStorage synchronization (`omnifeed_bookmarks`).
- Interactive "★ Bookmarks" category filter button with real-time bookmarked count badge for zero-friction access to saved clusters.
- Verified persistent state across reloads and offline caching with Playwright headless test and screenshot validation.
- All 14 backend unit and integration tests passing.

## [0.5.7] - 2026-10-24

### Added

- Upgraded `frontend/public/sw.js` with dedicated `omnifeed-api-v2` cache bucket using Network-First with Cache Fallback for all `/api/` GET requests.
- Implemented automatic local storage backup caching and seamless recovery for topic intelligence in `frontend/src/app/page.tsx`.
- Created Playwright offline verification test (`/home/jules/verification/verify_pwa_offline.py`) and visually confirmed amber offline banner with cached topic rendering.
- Developed `/home/jules/self_created_tools/pwa_validator.py` for automated PWA asset and service worker compliance checking.
- Maintained 100% test pass rate across backend test suite (14/14).

## [0.5.6] - 2026-10-24

### Added

- Refined Tauri v2 desktop application bundle with `build.rs`, application icons (`icon.png`, `32x32.png`, `128x128.png`), and `tauri::Builder` runner in `frontend/src-tauri/src/main.rs`.
- Enhanced offline user experience with online/offline connectivity listeners and reactive status banners in `frontend/src/app/page.tsx`.
- All 14 backend unit and integration tests passing.

## [0.5.5] - 2026-10-24

### Added

- Explicit Deep Architectural Component Specifications in `README.md` detailing Component 1 (Multi-Source Data Ingestion Engine), Component 2 (Processing & Enrichment Pipeline), and Component 3 (Consolidated Presentation Layer).
- Fully documented backend, worker, frontend, and desktop subsystems.
- All 14 unit and integration tests passing.

## [0.5.4] - 2026-10-24

### Added

- Rich narrative evolution metadata (`source_type`, `polarity`, standardized timezone-aware UTC timestamps) in `worker/tasks.py`.
- Strict chronological timeline sorting when correlating new wire and social firehose articles.
- Visual timeline presentation updates in `frontend/src/app/page.tsx` displaying source badges, sentiment chips, and formatted timestamps.
- Automated unit test `test_chronological_timeline_metadata_and_ordering` in `backend/tests/test_api.py` (14/14 tests passing).

## [0.5.3] - 2026-10-24

### Added

- Dynamic single-source versioning helper (`get_app_version()`) in `backend/main.py` directly loading from `VERSION.md`.
- Synchronized API metadata, root route, and telemetry responses to `VERSION.md`.
- All 13 unit and integration tests passing.

## [0.5.2] - 2026-10-24

### Added

- Comprehensive multi-source and social data flow architecture design diagram in `README.md`.
- Formal mathematical Jaccard similarity and narrative evolution clustering specifications.
- Synchronized architecture tenets in `VISION.md` and design observations in `MEMORY.md`.
- All backend unit and integration tests passing (13/13).

## [0.5.1] - 2026-10-24

### Added

- Progressive Web App (PWA) manifest in `frontend/public/manifest.json`.
- Offline caching service worker in `frontend/public/sw.js` with stale-while-revalidate strategy.
- Automated service worker registration in `frontend/src/app/page.tsx` and PWA viewport/manifest metadata in `frontend/src/app/layout.tsx`.
- Verified production build and passing backend test suite (13/13).

## [0.5.0] - 2026-10-24

### Added

- Native cross-platform desktop bundle support using Tauri v2 in `frontend/src-tauri/`.
- Configured Tauri desktop window parameters, application identifiers, system tray integration, and custom protocol handlers.
- Configured Next.js static HTML export mode (`output: 'export'`) in `frontend/next.config.ts`.
- Added desktop workflow scripts (`tauri:dev`, `tauri:build`) in `frontend/package.json`.
- Verified static export build artifacts in `frontend/out/`.

## [0.4.0] - 2026-10-24

### Added

- Local LLM / Ollama bulleted summary generation bridge in `worker/tasks.py` with multi-source heuristic fallback.
- Topic summarization endpoint `/api/topics/{id}/summarize` in `backend/main.py`.
- Interactive "✨ Synthesized Intelligence" card and "⚡ Refresh AI Summary" action in frontend topic deep-dive modal (`frontend/src/app/page.tsx`).
- Real-time social firehose streaming via Bluesky AT Protocol Jetstream and Mastodon Fediverse (`/api/firehose/simulate`).
- Live WebSocket `firehose_pulse` event broadcast and frontend streaming toast notifications.
- Automated unit test suite additions covering AI summarization and firehose streaming (13/13 passing tests).

## [0.3.0] - 2026-10-24

### Added

- Unsupervised entity extraction in worker pipeline (`worker/tasks.py`) extracting proper nouns and high-value entities from correlated articles.
- Chronological narrative evolution timeline marker generation, linking milestone events across multiple news wire sources.
- Persisted `entities_json` and `timeline_json` fields to `Topic` model in `backend/models.py`.
- Topic details API endpoint `/api/topics/{id}` serialization of entity tags and chronological narrative evolution milestones.
- Interactive deep-dive modal UI updates in `frontend/src/app/page.tsx` displaying "Key Extracted Entities" badges and a visual "Narrative Evolution Timeline".
- Automated unit test `test_topic_detail_entities_and_timeline` in `backend/tests/test_api.py`.
- Updated database migrations and local SQLite schema backfills.

## [0.2.2] - 2026-10-24

### Added

- Server-side pagination metadata in `/api/topics` (`page`, `page_size`, `total`, `total_pages`).
- Interactive pagination navigation controls in the frontend dashboard (Next, Previous, and numbered page selectors).
- Automated unit test suite additions for topic pagination validation (`test_get_topics_pagination`).
- Aligned internal version identifiers across backend telemetry to v0.2.2.

## [0.2.1] - 2026-10-24

### Added

- Real-time WebSocket feed endpoint `/api/ws/feed` and connection manager in `backend/main.py`.
- Topic intelligence export endpoint `/api/topics/export` supporting CSV and JSON download.
- Live WebSocket auto-refresh and animated notification toast in `frontend/src/app/page.tsx`.
- Interactive CSV/JSON Export dropdown and OLED high-contrast mode toggle in dashboard header.
- Automated unit tests covering topic exports (JSON/CSV) and WebSocket duplex communication in `backend/tests/test_api.py`.

## [0.2.0] - 2026-10-24

### Added

- Dynamic SQLite database fallback (`sqlite:///./omnifeed.db`) if PostgreSQL is unavailable.
- Expanded FastAPI surface: `/api/system/status`, `/api/sources`, `/api/topics` (with search and category filtering), `/api/topics/{id}`, `/api/sentiment/pulse`, `/api/actions/sync`, and `/api/system/shutdown`.
- Unsupervised token-based Jaccard topic similarity clustering and lexicon polarity scoring in `worker/tasks.py`.
- Consolidated single-page operations dashboard in Next.js 15 + Tailwind CSS v4 (`frontend/src/app/page.tsx`).
- Deep-dive topic cluster exploration modal with source correlation and community social discussions.
- System tray & server lifecycle controller in `scripts/system_tray.py` (`--status`, `--sync`, `--open`, `--stop`).
- Unit and integration tests for API endpoints in `backend/tests/test_api.py`.
- Core documentation governance files (`VISION.md`, `MEMORY.md`, `DEPLOY.md`, `IDEAS.md`, `ROADMAP.md`, `TODO.md`, `HANDOFF.md`, `VERSION.md`).

## [0.1.1] - 2026-10-17

### Added

- Recreated missing documentation files.
- Prepared Alembic database deployment script.

## [0.1.0] - 2026-10-17

### Added

- Initial project scaffolding for Omnifeed.
- Core documentation files.
- Backend (FastAPI), Worker (Celery), and Frontend (Next.js) directories.
- `docker-compose.yml` for PostgreSQL and Redis.

## [0.1.2] - 2026-10-23

### Added

- RSS ingestion logic and mock tasks for Reddit API and AI summarization.
- Fixed pgvector fallback in Alembic migrations.
- Added database dependencies to worker requirements.
