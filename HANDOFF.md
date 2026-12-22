# Omnifeed (Newz) - Session Handoff & Architecture Notes

## Loop 2026-12-22 (full local gates green, Tier 1 + debate still parked, no commit)

All automated checks green on the unchanged v1.0.42 tree: eslint 0, `tsc --noEmit` 0, `next build` exit 0 (/ 32.6 kB, first-load 135 kB), backend pytest 35/35, backlog invariants 23/23 (4+5+6+8), QA API sweep 19 calls 0 non-2xx vs :8000 (first attempt showed 2 non-2xx from a backend started with cwd `backend/` and no repo-root `PYTHONPATH` — `No module named 'worker'`; restarted with `PYTHONPATH=<root>`, verified ours by CLI, re-sweep clean; test source created/deleted, live pipeline + firehose cycles ran, DB 114->148 articles). Edge CDP light probe on live :3000 (fresh build, identity verified: Omnifeed title + v1.0.42 badge + Boards/Archive rails): EXC/console/log/netfail/HTTP all 0, 61 buttons, 2 inputs, 0 broken images, in-page `fetch(:8000/status)` returns live `{"status":"healthy","version":"1.0.42"}`. Own audit tab confirmed gone afterward (close 404 + absent from `/json/list`). Servers stopped by exact PID (verified `next start` + our `.venv` uvicorn CLIs); probe scratch removed; no listeners left on :3000/:8000; foreign :3001 `node index.js` occupant never touched. Tier 1 grouping + 5-layout NOT implemented (needs Robert scope call per ROADMAP/TODO scope gate — no code until ruled). Muse.ai multi-model debate NOT dispatched (generic `https://muse.ai/` tab only, no newz lane; external send needs 2-model consensus per ladder). Tier 2 live boxes stay OPEN (runbook passes, version-skipped upgrade, reconnect/out-of-order, fault-injection — unit invariants green, live passes not attempted; fault-injection deliberately not run against the dev DB). `scripts/test_adversarial_ingestion.py` is a superseded pointer (1 skip, asks deletion at next commit — left in place, no commit this pass). No version bump, no commit/push (no feature or version change; 14 parity-tier registry entries still await Robert's per-surface ruling), no deploys/sends. Secrets: placeholders only, none copied.

## Timebox gate 2026-12-22 (fetch-only re-probe, remaining legs blocked, VERSION 1.0.42 kept)

Re-probed fetch-only, no shell retry, no tab changes, no source edits: CDP `:9222/json/list` 200, `:3000/` foreign `bobmani` 200, `:3001/` now 404 (was refused; still no Omnifeed body), `:8001/status` refused. So full CDP telemetry, Muse.ai sweep, Tier 1 build, Tier 2 live passes, and commit/push with version bump stay BLOCKED (no shell, no live Omnifeed, no newz Muse.ai lane, checks cannot pass). File/web baseline preserved: 28 backend endpoints + 1 frontend route, Tier 1 + Tier 3 specs PROPOSED/UNTICKED, 5.4 report below stands.

## Section 5.4 structured final report 2026-12-22 (file/web evidence only, VERSION 1.0.42, no commit)

**1. Portfolio + consensus log (verified structure, parked debate):** Tier 1 core (dashboard/ingestion/API-WS, 28 backend endpoints + WS, single-page Dashboard) — VERIFIED by read. Tier 2 supporting (feed-health/dead-letter, offline vault/sync, PWA/Tauri, backup/migration runbooks) — VERIFIED drafts, live passes PROPOSED. Tier 3 horizon (variant/whitelabel/mobile contracts 2026-12-14) — VERIFIED compatible drafts, live passes PROPOSED. Multi-model debate: PARKED/UNKNOWN — generic `https://muse.ai/` tab only, no newz lane; no prompt dispatched (would risk cross-context + needs Robert lane); Gemini/ChatGPT not polled, no consensus claimed. Per ladder, consensus would be advisory only; Robert decides. No deploys/sends.

**2. Coverage + defect triage (Edge CDP vs Muse.ai, claims-labeled):** Edge CDP `json/list` 200 VERIFIED; route manifest VERIFIED (28 backend + 1 frontend, zero frontend API handlers). Liveness VERIFIED read-only: `:3000/` foreign `bobmani` 200, `:3001/` refused, `:8000/status` foreign 404, `:8001/status` refused — so the stale Omnifeed `:3000` CDP entry is NOT roundtrip. Full click-sweep, console/network telemetry, WS/SSE payloads, and Muse.ai internal-browser sweep: PROPOSED/UNKNOWN (shell-gated, no live servers). P0: none proven this pass. P1: `:3000` foreign occupancy + `:8001` down + grouping/5-layout unbuilt (all VERIFIED markers, fixes PROPOSED). P2: Tier 2 live passes + variant/mobile/whitelabel live verification (PROPOSED). No false-green: presence never counted as behavior.

**3. Operational status + blockers/next steps:** Shell `windows_elevated setup_required` still blocks git/submodules, eslint/tsc/build, pytest, QA sweeps, CDP drive, restarts, commit/push — VERIFIED this loop, no retry per enforcement failure. Source tree untouched except docs; Tier 1 + Tier 3 specs preserved PROPOSED/UNTICKED in ROADMAP/TODO. Next on recovery, in order: git sync, eslint/tsc/build, pytest, QA sweep, frontend restart, CDP light-probe with liveness fetch, then tick boxes + version bump + commit. Blockers owned: shell recovery, `:3000`/`:8001` port ownership, newz Muse.ai lane + per-surface displayMode ruling (Robert).

## Session Summary (2026-12-22 loop 29m continued — route manifest corrected to 28, docs at 1.0.42, no commit)

Full route-manifest crawl by read (shell-free, no code): backend 28 decorators in `main.py` — `GET /` + 26 HTTP (incl `DELETE /api/sources/{source_id}` at :287, missed by earlier get|post|websocket-only searches) + `WS /api/ws/feed`; frontend 1 route — `Dashboard` default export (`page.tsx:95`) under `RootLayout` (`layout.tsx:25`), zero frontend API handlers (no NextResponse/exported GET/POST in `frontend/src`). VERIFIED. Liveness fetch-only: CDP `:9222/json/list` 200, `:3000/` foreign `bobmani` 200, `:3001/` refused, `:8000/status` 404 from a foreign listener, `:8001/status` refused; generic Muse.ai tab only, no tabs closed/navigated. Docs baseline: CHANGELOG `[1.0.42]`, VERSION `1.0.42`, VISION/DEPLOY/IDEAS version-clean, Tier 1 + Tier 3 specs preserved in ROADMAP/TODO as PROPOSED/UNTICKED. No commit/push/deploys/sends.

## Session Summary (2026-12-22 loop 29m continued — Tier 3 + displayMode proposal logged, no commit)

Shell-free only, no shell retry, no source-code edits, VERSION 1.0.42 kept. VERIFIED by read: Tier 3 drafts are 2026-12-14 UNEXECUTED contracts compatible with fail-closed + hydration-safe + data-attribute posture; Tier 2 backup/migration docs are runbooks only, live passes OPEN. PROPOSED: Tier 3 baseline + per-surface displayMode ruling (22 parity + 6 advanced; showFeature gates advanced only; default show all; Robert rules per surface), both UNTICKED in ROADMAP/TODO. No commit/push/deploys/sends.

## Session Summary (2026-12-22 loop 29m continued — Tier 1 spec implementation-ready, QA read-only, no commit)

Shell-free only, no shell retry, no source-code edits, VERSION 1.0.42 kept. VERIFIED by read: grouping absent (sort_by 4 options; sort state/param/control at page.tsx:124,836,1459-1466; grouping label only add-feed text), layouts 3 only with fail-closed persistence + hydration-safe defaults and consumers mapped. PROPOSED: implementation-ready grouping + 5-layout spec written to ROADMAP/TODO (exact params, files, branches, edges, gates), both UNTICKED. QA read-only: CDP `:9222/json/list` 200, `:3000/` foreign `bobmani` 200, `:3001/` refused, `:8001/status` refused; generic Muse.ai tab only (dual-agent drive parked, no tabs closed/navigated). No commit/push/deploys/sends; gates (eslint/tsc/build/pytest/QA/CDP-liveness) still own the tick.

## Session Summary (2026-12-22 loop 29m continued — Tier 1 design drafted shell-free, markers re-verified, no commit)

Shell-free only, no shell retry, no source-code edits. Verified by read: grouping absent (`sort_by` 4 options only; page grouping text is add-feed label), layouts 3 only. Design drafted as PROPOSED in ROADMAP/TODO (group_by category|source|none default none; compact-list + reader layouts), both UNTICKED pending Robert scope + shell-gated eslint/tsc/build/pytest/QA/CDP-liveness. Route re-check via fetch only: CDP `:9222/json/list` 200, `:3000/` foreign `bobmani` 200, `:3001/` refused, `:8001/status` refused; generic Muse.ai tab only, no newz lane, no tabs closed/navigated. VERSION 1.0.42 kept, no commit/push/deploys/sends.

## Session Summary (2026-12-22 loop 29m continued — Tier 1 grouping + 5-layout held as proposed, checks blocked, no commit)

Withheld source edits for grouping sort mode and 2 new layouts: `/api/topics` `sort_by` is still `latest|articles|controversy|sentiment` with no `group_by` param (`backend/main.py:711`), and `LAYOUTS` is still 3 (`list/magazine/cards` in `layoutMode.ts:39-46`). Both need backend + frontend + style changes plus eslint/tsc/build/pytest and live CDP liveness, all shell-gated and still blocked — writing them blind would break the verified tree. Kept as PROPOSED with verified markers. Liveness re-checked via fetch only: CDP `:9222/json/list` 200, `:3001/` refused, `:8001/status` refused, `:3000/` remains foreign `bobmani` per prior live probe; no tabs closed/navigated. VERSION stays 1.0.42, no commit/push, no deploys/sends.

## Session Summary (2026-12-22 loop 29m continued — shell re-probe still blocked, file/web-only held, no commit)

Shell re-probe failed again (`windows_elevated setup_required`, sandbox users not ready; command never started). Shell-gated legs stay parked in order: git/submodule sync, eslint/tsc/build, pytest, QA sweeps, CDP light-probe with liveness, commit/push. No version bump, no commit/push, no deploys/sends, no tabs closed/navigated. Prior verified baseline stands (27 endpoints, 22 parity + 6 advanced, VERSION 1.0.42).

## Session Summary (2026-12-22 loop 29m continued — parity gaps verified-vs-proposed, routes refused except foreign :3000, no commit)

Gap extraction vs VISION + COMPETITIVE_PARITY §§3.1-3.2 (verified by read, shell-down, no ticks): PRESENT — Boards (`deriveBoards`), Recently Read (`useRecentHistory`), Archive (`showArchive`), reading-time (`estimateReadingMinutes`), per-feed layout (`usePerFeedLayout`), deep-dive per-source filter (`selectedArticleSourceFilter` + `Clear article filters`), 3-layout switcher (`list/magazine/cards` in `layoutMode.ts`) + 4 themes + 2 densities, `displayMode.ts` 22 parity + 6 advanced. PROPOSED — grouping (label-only at `page.tsx:2560`, needs backend sort mode), 5-layout switcher (2 new layouts unbuilt), literal multi-membership folders (Boards cover it client-side; needs data-model change + Robert scope). Route checks (read-only, no tabs closed/navigated): CDP `:9222/json/list` 200 still shows stale `Omnifeed` entry at `:3000`; live `:3000/` = foreign `bobmani` 200, `:3001/` refused, `:8000/status` refused, `:8001/status` refused. Muse.ai generic tab only, no newz lane — debate parked. ROADMAP/TODO left unchanged (2026-12-22 proposed baselines already cover these gaps); VERSION stays 1.0.42, no commit/push, no deploys/sends.

## Session Summary (2026-12-22 loop 29m — stale Omnifeed CDP tab, :3000 foreign occupant live-verified, shell blocked, no commit)

File-tools-only pass (no version bump, no commit/push, no deploys/sends, no tabs closed/navigated). Verified by read: 27 endpoints in `backend/main.py` (GET / + 25 HTTP + WS `/api/ws/feed`), `displayMode.ts` 22 parity-tier + 6 advanced (delta-sync/autopilot/audio-alerts/firehose/sentiment-pulse/deep-dive), VERSION 1.0.42. CDP `:9222/json/list` 200 via fetch: one `Omnifeed - Cross-Source Intelligence Hub` entry at `http://127.0.0.1:3000/` is STALE — live `GET 127.0.0.1:3000/` returns `bobmani — Unified Dashboard` (foreign occupant, 200), and `127.0.0.1:8001/api/system/status` is connection-refused (os 10061). Generic `https://muse.ai/` Chat-Bobbi tab only, no newz lane — multi-model debate parked for Robert. Secrets placeholders only, no values copied. Tiers unchanged (single-CWD Omnifeed). Next: rerun shell-gated legs on recovery (git sync, eslint/tsc/build, pytest, QA sweep, CDP light probe with liveness fetch), then live-verify before ticking anything.

## Session Summary (2026-12-22 loop 29m — file + CDP-list + loopback probes, shell blocked, no commit)

File-tools-only pass (no version bump, no commit/push, no deploys/sends). Verified by read: 27 endpoints in `backend/main.py` (GET / + 25 HTTP + WS `/api/ws/feed`), `displayMode.ts` 22 parity-tier + 6 advanced entries, `useParityExtras.ts` Boards/`useRecentHistory`/`showArchive`/`estimateReadingMinutes`/`usePerFeedLayout` present, VERSION 1.0.42. CDP `:9222/json/list` 200: no Omnifeed `:3000/:3001` tab, one generic `https://muse.ai/` Chat-Bobbi tab only (no newz lane) — multi-model debate parked for Robert; no tabs closed or navigated. Liveness VERIFIED down from this runner: `127.0.0.1:8001/api/system/status` and `127.0.0.1:3001/` both connection-refused (os 10061); restart needs shell, still `windows_elevated setup_required`. Secrets placeholders only (same recorded set, no values copied). Tiers unchanged (single-CWD project Omnifeed). Next: rerun shell-gated legs on recovery (git sync, eslint/tsc/build, pytest, QA sweep, CDP light probe with liveness fetch), then live-verify before ticking anything.

## Session Summary (2026-12-22 loop 29m continued — readiness re-probe, still fully blocked, no commit)

Re-probed every shell-gated leg: `muse.powershell` still `windows_elevated setup_required`, `:8001/api/system/status` and `:3001/` still connection-refused. No git/build/test/restart/commit possible; CDP drive and Muse.ai debate stay parked (fetch-only reachability, no newz lane). File-only corroboration added: displayMode.ts registry counted by read — 22 parity-tier + 6 advanced entries, matching the recorded baseline. No source edits, no version bump, no deploys/sends.

## Session Summary (2026-12-22 loop 29m — file-only baseline, shell-blocked, servers down, no commit)

File-tools-only pass (no version bump, no commit, no deploys/sends). Verified by read: 27 endpoints in backend/main.py (GET / + 25 HTTP + WS /api/ws/feed), VERSION 1.0.42, displayMode.ts parity-tier registry present (boards/recently-read/archive/reading-time/continue-reading/deep-dive-source-filter/article-tags/full-content/article-translate/mark-older-than/per-feed-layout/auto-read-policy/text-size), useParityExtras.ts gap-code present, layoutMode.ts 3 layouts + 4 themes + 2 densities. CDP `:9222/json/list` 200: no Omnifeed `:3000/:3001` tab, one generic `https://muse.ai/` tab only (no newz lane) — multi-model debate parked for Robert; no tabs closed or navigated. Liveness: `:8001/api/system/status` and `:3001/` both connection-refused (servers down; restart needs shell, still `windows_elevated setup_required`). Secrets placeholders only (`docker-compose.yml` POSTGRES_PASSWORD; prior placeholder-URL locations as recorded — no values copied). Tier 1/2/3 unchanged (single-CWD project Omnifeed). Next: rerun shell-gated legs on recovery (git sync, eslint/tsc/build, pytest, QA sweep, CDP light probe with liveness fetch), then live-verify before ticking anything.

## Session Summary (2026-12-22 loop 29m — file-only baseline, shell-blocked, no commit)

File-tools-only baseline this pass (no version bump, no commit, no deploys/sends). Verified by read: 27 backend routes + WS in backend/main.py (GET / + 26 HTTP + /api/ws/feed), VERSION 1.0.42, displayMode.ts 22 parity-tier entries + 6 advanced, useParityExtras.ts Boards/Recently-Read/Archive/reading-time/Q-T-W/mark-older-than/per-feed-layout/auto-read/text-size present, CHANGELOG 1.0.42 gap-code still current. Tier 1 close-out inspected and deliberately left proposed (no source edits): grouping is label-only (`page.tsx:2560` category title, no sort-mode implementation — needs backend sort mode + live test), 5-layout stays 3 (`layoutMode.ts:26` list/magazine/cards — 2 new layouts are a design + build + live-verify job), displayMode per-surface ruling stays with Robert (Dec 18 one-UI; `showFeature` gates only advanced features today, which is the safe posture). Unverified edits stay out while shell is down. Route manifest (file-read): frontend 1 route — single-page `Dashboard` at `/` (`frontend/src/app/page.tsx:95`) under `RootLayout` (`layout.tsx:25`); no frontend `route.ts` handlers found by search. Backend 25 HTTP API routes + `GET /` + WS `/api/ws/feed` = 27 endpoints in `backend/main.py` (prior "28" was a miscount). CDP :9222/json/list via fetch 200 verified: no Omnifeed :3000/:3001 tab, one generic https://muse.ai/ Chat-Bobbi tab only (no newz lane) — multi-model debate parked for Robert. Shell muse.powershell still windows_elevated setup_required (workflow children + direct call same error). Secrets placeholders only. Next: rerun shell-gated legs on recovery (git sync, eslint/tsc/build, pytest, QA sweep, CDP light probe with liveness fetch), then live-verify before ticking anything.

## Session Summary (2026-12-22 loop 29m — shell-blocked, file + CDP-list only, no commit)

Shell `muse.powershell` still `windows_elevated setup_required` (verified this pass, 3 calls). File tools only: VISION/MEMORY/ROADMAP/TODO/DEPLOY/CHANGELOG/COMPETITIVE_PARITY/displayMode/useParityExtras read-verified. CDP `:9222/json/list` via fetch 200 verified: no Omnifeed `:3000/:3001` tab, one generic `https://muse.ai/` Chat-Bobbi tab only (no newz lane) — multi-model debate parked for Robert. Secrets placeholders only (locations as previously recorded, no values copied). No source edits, no version bump, no commit/push (checks could not run), no deploys/sends, no tabs closed/navigated.

## Session Summary (2026-12-22 loop 29m — shell-blocked, no code changes, parked for Robert)

Tier review (single CWD project Omnifeed): Tier 1 core dashboard/ingestion/API-WS, Tier 2 feed-health/dead-letter + offline vault/sync + PWA/Tauri, Tier 3 variant/mobile/whitelabel drafts. No re-rank this pass — facts unchanged since v1.0.42.

Blocked legs (reported, not verified): `muse.powershell` fails `windows_elevated setup_required` (sandbox users not ready) — no git fetch/pull/submodules, no eslint/tsc/build/pytest/QA sweep, no commit/push, no server restarts. Edge CDP `:9222/json/list` via fetch 200: no Omnifeed `:3000/:3001` tab, no Muse.ai tab at all (prior generic tab gone) — multi-model debate parked, needs Robert's lane + 2-model consensus per ladder. No tab closed or navigated. No deploys/sends, no secrets touched (placeholders only, locations as previously recorded).

Gap extraction (read-verified, proposed): grouping (needs backend sort mode), 5-layout switcher (2 new layouts), literal multi-membership folders (backend data-model change; Boards cover need client-side) — needs Robert scope call + live pass. displayMode 14 parity-tier entries still need per-surface ruling under Dec 18 one-UI decision. TODO P1/P2 live boxes + ROADMAP P2/P3 stay UNTICKED. VERSION stays 1.0.42, no CHANGELOG bump.

Next: rerun shell-gated legs on recovery (git sync, eslint/tsc, pytest 35/35, invariants 23/23, QA sweep 19/19, frontend build + restart, CDP light probe with liveness fetch), then live-verify before ticking anything.

## Session Summary (2026-12-22 loop 29m — v1.0.42 shipped: parity gaps + CORS P1 resolved, all gates green, pushed)

Tier 1 build, all green on the staged parity tree: eslint 0, tsc 0, frontend build 0 twice (default + `NEXT_PUBLIC_API_URL=:8001` bake; / 32.6 kB, first-load 135 kB), backend pytest 35/35, backlog invariants 23/23, QA API sweep 19/19 0 non-2xx vs :8001 (TEMP copy, BASE untouched; live pipeline + firehose cycles, test source created/deleted). :3001 serves the fresh chunk (verified identical on disk). Edge CDP light probe (dedicated tab, listeners-before-nav, 25s dwell, tab closed): EXC 0 / console 0 / log 0 / netfail 0 / HTTP>=400 0 — 126 buttons, v1.0.42 badge, live feed health.

CORS P1 CLOSED (was the top blocker): the loop's in-page `fetch(:8001/api/system/status)` from :3001 returned the SW synthetic `{"items":[],"offline":true}` — the zero-error probe alone had hidden it (presence is not roundtrip). Root cause: stale agent-spawned :8001 backend (PID 123204, no :3001 origin). Stopped by exact PID, respawned with `OMNIFEED_ALLOWED_ORIGINS=http://127.0.0.1:3000,http://127.0.0.1:3001` (new PID 55148, our .venv CLI, verified by ownership); in-page fetch now returns live `{"status":"healthy","version":"1.0.42",...}`. Lesson recorded: the light probe must assert liveness (fetch result), not just zero errors.

Shipped v1.0.42: Boards rail + tag library, Recently Read + Continue-reading, Archive view, reading-time chips, Q/T/W keys, mark-older-than sweep, per-feed layout memory, auto-read policy (default OFF), text-size cycle, deep-dive per-source filter (14 parity-tier registry entries). Still proposed: grouping, 5-layout switcher, literal multi-membership folders. TODO CORS P1 ticked; ROADMAP P2/P3 gap lines ticked. Muse.ai sweep still parked (generic tab only, no project lane — needs Robert). The 14 parity-tier registry entries still want his per-surface ruling under the Dec 18 one-UI decision. ~60 untracked fleet/cycle files left alone (user property). Secrets: placeholders only. Live servers (:8001 PID 55148, :3001) are this session's and stop with it; the committed env override + docs persist for the next start.

## Session Summary (2026-12-21 loop 29m — filter interaction BLOCKED by open CORS P1, no commit)

Filter interaction could NOT be verified live, and the reason is now root-caused (verified, not inferred): the open CORS P1 (running :8001 backend from 10:59 AM without OMNIFEED_ALLOWED_ORIGINS for :3001) forces ALL browser :8001 traffic into the service worker's synthetic offline path — browser fetch of /api/topics/405 AND /api/topics?limit=3 both return `{"items":[],"offline":true}` while direct fetches return the real topic + 4 articles (405: 200 in 9.6s). Consequences: grid renders 8 topics from the localStorage mirror, but deep-dive detail has no mirror for the clicked topic, so the modal sits on "Loading cluster intelligence" indefinitely (60s observed, card click itself works, overlay opens). An earlier "CORS is gone" read of the probe's RESP:200s was wrong — those 200s ARE the synthetic offline responses. The :8001 backend was NOT restarted (Robert's long-lived process; protected — needs his call, same as prior cycles). So: filter code verified in the served bundle + probe-clean load, but the select/exercise roundtrip stays UNVERIFIED until the CORS respawn. TODO box stays UNTICKED. Muse.ai sweep still parked (generic https://muse.ai/ tab only, no newz lane — needs Robert's lane + 2-model consensus per ladder).

## Session Summary (2026-12-21 loop 29m — gates green except build, filter still UNVERIFIED live)

Shell recovered via escalated route. VERIFIED green: eslint 0 (displayMode.ts + page.tsx), tsc 0, backend pytest 35/35 (277s), backlog invariants 23/23 (30s), QA API sweep 19/19 0 non-2xx vs :8001 (TEMP copy, BASE hardcoded :8000 untouched; live pipeline cycle ran, DB 701->704 articles). Liveness verified by PID+CLI ownership: :8001 = our uvicorn (PID 123204, child of 74548, started 10:59 AM), :3001 = our `next start -p 3001` (PID 12280); :8000/:3000 down (foreign squatters gone, nothing killed). Served :3001 bundle confirmed pre-filter (chunk page-cb3d730f, no "Clear article filters" marker) — rebuild with NEXT_PUBLIC_API_URL=:8001 (BelowNormal) COMPLETED exit 0 (route table: / 32.6 kB, first-load 135 kB) — the earlier 600s wait-limit notice was premature. :3001 restarted on the fresh build (old PID 12280 stopped by exact PID; new listener PID 33352, "Ready in 7.2s"). Served chunk is fresh page-faace450 (old page-cb3d730f pruned by the rebuild) with v1.0.41 badge; "Clear article filters" marker verified present in the served chunk and unique to the new code in source (state var minified away as expected). CDP light probe on the fresh bundle: EXC 0 / CONSOLE 0 / LOG 0 / NETFAIL 0 / HTTPERR 0 (4 channels, 25s dwell, audit tab closed, 0 :3001 tabs remain). No commit/push (build gate open), no deploys/sends, secrets placeholders only.

## Session Summary (2026-12-21 loop 29m — deep-dive per-source filter implemented UNVERIFIED, shell down, no commit)

Tier 1 parity build via file tools only (shell still `windows_elevated setup_required`; no eslint/tsc/build/pytest/CDP, no git sync/push, no Muse.ai debate, foreign tabs untouched). Implemented the next open §§3.1-3.2 gap — per-feed ARTICLES filter inside the deep-dive — as a client-side `source_name` match (detail payload already carries the dimension, so no backend change): `selectedArticleSourceFilter` state in `frontend/src/app/page.tsx` (null default, no auto-reset, same posture as the entity filter) + Sources List header `<select>` (only when 2+ distinct sources, titled, all-sources default) + combined entity+source count/list filtering + `Clear article filters` reset + `deep-dive-source-filter` parity-tier registry entry in `frontend/src/lib/displayMode.ts` (14th parity entry; Dec 18 one-UI per-surface ruling still pending with Robert). Fixed a fallback mismatch before writing (`""` vs `"Unknown source"` in count vs list). UNVERIFIED: no green runs possible this cycle. Docs synced: TODO (articles-filter box now IMPLEMENTED UNVERIFIED, grouping/5-layout/literal-multi-membership still proposed), ROADMAP P2/P3 gap-code line. No VERSION/CHANGELOG bump, no commit/push (checks could not run), no deploys/sends, no secrets touched (placeholders only).

## Session Summary (2026-12-21 loop 29m — read-only file + CDP-list pass, shell down, no changes)

Shell still down (`muse.powershell` fails `windows_elevated setup_required`; no git/build/test/restart, no commit/push). Context restored by file reads: VISION (4 tenets), MEMORY (41 lessons), ROADMAP/TODO/HANDOFF/CHANGELOG (v1.0.41), DEPLOY, IDEAS, VERSION 1.0.41, frontend/package.json (Next 15.5.29 + React 19), docs/COMPETITIVE_PARITY.md §§3.1-3.2. Route manifest re-verified by read: 28 backend routes in backend/main.py (GET / + 26 HTTP + WS /api/ws/feed) + 1 frontend single-page Dashboard. Tiers (single CWD project): Tier 1 core dashboard/ingestion/API-WS, Tier 2 feed-health/dead-letter + offline vault/sync + PWA/Tauri, Tier 3 variant/mobile/whitelabel drafts. CDP :9222 list via fetch 200: no Omnifeed :3000/:3001 tab, 1x generic https://muse.ai/ (no newz lane — multi-model debate parked for Robert), foreign :5002/:3200/:3106 tabs + many about:blank; no tab closed or navigated. Secrets: placeholders only (same set: docker-compose POSTGRES_PASSWORD, deploy_db.sh + alembic.ini + BACKUP_RESTORE + MIGRATION_IDEMPOTENCY placeholder URL, backup_snapshot.py mirrors). No source edits, no version bump, no deploys/sends. TODO P1/P2 + ROADMAP P2/P3 stay OPEN until shell-gated live passes go green.

## Session Summary (2026-12-22 loop 29m — live gates green, CORS P1 verified, commit WITHHELD)

Shell via escalated route (default powershell still `windows_elevated setup_required`). Live gates on the uncommitted parity tree: eslint 0, tsc 0, backend pytest 35/35 (102s), backlog invariants 23/23 (4+5+6+8; note: `scripts/test_ingestion_failures.py` only runs under `pytest` — direct `python` executes 0 tests, exit 0), QA API sweep 19/19 0 non-2xx against :8001 via TEMP copy (BASE is hardcoded :8000, no repo edit; DB 631->659 articles / 381->403 topics via labeled runs), frontend build exit 0 twice (default bake 114s; NEXT_PUBLIC_API_URL=:8001 bake ~2.1min at BelowNormal), :3001 serves fresh chunk page-cb3d730f07d99f5d + v1.0.41 badge with Archive/Boards/mark-older-than/text-size/auto-read in SSR HTML. CDP light probe (dedicated tab, 4 channels incl. exceptionThrown, 25s dwell, tab closed after — 0 :3001 tabs remain): EXC 0 (hydration #418 fix holds), HTTPERR 0, but CONSOLE 3 + LOG 16 + NETFAIL 8, all one root cause: browser :3001->:8001 fetch blocked by CORS (running :8001 backend started 10:59 AM without OMNIFEED_ALLOWED_ORIGINS for :3001; mechanism verified backend/main.py:61-81, defaults allow :3000 only). New TODO P1: respawn :8001 backend with the override (needs Robert — restarts his running backend; :3000/:8001 port decision still pending). Ops notes: my env-less `tray --start` spawned a duplicate :8000 backend (verified mine by creation time + CLI, force-killed by PID, :8001 survivor healthy); tray line "Backend(:8000) already serving" vs later --status "Backend is offline" while :8001 healthy — config-dependent probe target, reported as P2 wart, root cause unverified. :3000 held by foreign xrnet-backend.exe (never touched). No commit/push (13 parity-tier entries still need per-surface ruling under Dec 18 one-UI) — v1.0.41 stays. Muse.ai sweep parked (generic tab only, needs lane + 2-model consensus). Scratch (TEMP QA copy, .cdp-probe-tmp) removed; ~60 untracked fleet/cycle files left alone. Secrets: placeholders only, locations as previously recorded.

## Session Summary (2026-12-21 loop 29m — gates green, ports foreign-held, commit WITHHELD)

Shell via escalated route. Static gates all green on the uncommitted parity tree: eslint 0, tsc 0, backend pytest 35/35, backlog invariants 23/23 (4+6+5+8). Default-API frontend build succeeded (BUILD_ID KfImINJ0 on disk).
Port diagnosis (verified via CIM command lines + netstat, nothing killed): :8000 held by foreign `uvicorn src.main:app` (uv-toolchain python, PID 120508, not ours); :3000 held by foreign `target\debug\bobmani.exe` (PID 80752, serves non-Next HTML with no page chunk or version badge — tray's "Frontend already serving" line there is a FALSE-GREEN, its frontend probe checks ctype only, no marker). Our backend started clean on :8001 (PID 74548, below-normal, healthy v1.0.41, 631 articles / 381 topics). Frontend rebuild with NEXT_PUBLIC_API_URL=:8001 for :3001 live QA was still running at the exec limit — NOT finished, UI live behavior stays UNVERIFIED. QA API sweep on :8000 BLOCKED (foreign occupant, will not kill). Muse.ai sweep still parked (generic tab only, needs Robert's lane choice + 2-model consensus per ladder). No commit/push: 13 new parity-tier registry entries + 6 remaining advanced blanket gates need Robert's per-surface ruling under the Dec 18 one-UI decision. No source edits this cycle (build artifacts + logs/backend-8001.log only); ~60 untracked fleet/cycle files left alone. Secrets: placeholders only, locations as previously recorded.

## Session Summary (2026-12-22 loop 29m — TDZ fix + green gates, commit WITHHELD for Robert)

Shell recovered via escalated route. tsc caught a TDZ blocker in the uncommitted parity work (`showArchive` used before declaration, page.tsx) — fixed by moving `showArchive`/`olderThanDays` above `visibleTopics`, single declaration verified. Gates green: eslint 0, tsc 0, build 0 (3.4min), pytest 35/35, QA sweep 19/19 0 non-2xx (articles 574->577 via labeled runs), tray start healthy v1.0.41 (340 topics), :3000 HTML identity 200 with Archive/Boards rails present. No commit/push: the 13 new parity-tier registry entries flip the displayMode blanket posture and need Robert's per-surface ruling under the Dec 18 one-UI decision; Muse.ai sweep still parked (generic tab only, no project lane); TODO P1/P2 live boxes + ROADMAP P2/P3 stay UNTICKED. Untracked fleet/cycle files left alone; services left running for Robert (stop when session ends on Windows).

## Session Summary (2026-12-22 loop 29m — competitive audit, static read, shell still down)

Static audit vs docs/COMPETITIVE_PARITY.md §§3.1-3.2 (verified by read, no live pass): PRESENT — sidebar rail (Today/Read Later/Folders/Feeds, collapse + expandable tree + unread facet with totals fallback), 3-layout switcher + 4 themes + Comfortable/Compact density (real buttons, aria-pressed/labels/titles, never disabled), sort/search/unread-only/mark-all-read with confirm/M-toggle/Read chip, per-article Open Link with rel guard plus Internal fallback, export menu with origin guard and empty-bookmarks alert, shutdown with confirm, busy/offline disabled guards on sync/delta/firehose/pagination/summarize/add-feed/ping, ~30 toolbar titles. OPEN (proposed, needs Robert scope + live pass): Boards, Recently Read, Archive/tags library, multi-membership folders, per-feed articles filter (documented boundary in ParitySidebar.tsx), reading time/progress, Translate/Tags/Full-content, 5-layout vs our 3, mark-all-older-than + grouping, per-feed layout memory, auto-read policy, text-size controls. FINDING for Robert: displayMode parity/advanced blanket split (9 parity + 6 advanced, verified in displayMode.ts) sits uneasily with the Dec 18 one-UI ruling (split only per-surface by Robert); no code changed — needs his per-surface ruling. No dead links/stub handlers/silent no-ops found statically; behavior roundtrips still need live CDP. No commit/push, no deploys/sends.

## Session Summary (2026-12-22 loop 29m — route manifest read-verified, no code fix, shell still down)

Route manifest rebuilt from code reads (no shell): 28 backend routes in backend/main.py (GET / plus 26 HTTP API routes plus WS /api/ws/feed) and 1 frontend route (single-page Dashboard in frontend/src/app/page.tsx under RootLayout). ParitySidebar hydration posture re-verified by read (default-first useState plus useEffect restore, no render-phase storage reads). No code fix applied: every ROADMAP P2 / TODO backlog item still needs shell-gated live passes (pytest, QA sweep, CDP, build), and unverified edits stay out. No commit/push (checks could not run), no deploys/sends, no secrets touched. Next: rerun shell-gated legs on recovery, then live-verify before ticking anything.

## Session Summary (2026-12-21 loop 29m — shell-down, CDP-listed but loopback-refused, no changes)

Shell still down (`muse.powershell` fails `windows_elevated setup_required`; no git/build/test/restart possible, no commit/push). Partial verification via file + HTTP tools only. CDP :9222 reachable via fetch (200): lists 2x Omnifeed tabs at `127.0.0.1:3000`, 1x generic `https://muse.ai/` tab (no project lane — multi-model debate still parked for Robert), 2x foreign `127.0.0.1:5002` tabs, many `about:blank`. Direct loopback probes from this runner to `/` on :3000 and `/api/system/status` on :8000 both connection-refused — VERIFIED down from here (stale tabs or stopped servers; cannot restart without shell). No source edits, no version bump, no deploys/sends. Secrets: placeholder locations only (same set as prior entry). TODO P1/P2 backlog + ROADMAP P2/P3 boxes stay OPEN (no green runs to tick anything).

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

## Session Summary (2026-12-22 loop 29m continued � shell recovered, gates green, Tier 1 parked, no commit)

Shell recovered via escalated route. Verified green on unchanged v1.0.42 tree: eslint 0, tsc 0, backend pytest 35/35 (306s), frontend build exit 0 (/ 32.6 kB, first-load 135 kB), backend routes 27. Ports: only :9222 listening; no uvicorn/next-server processes; Omnifeed servers down from this runner. CDP :9222/json/list 200: generic https://muse.ai/ Chat-Bobbi tab only, no Omnifeed tab, no newz lane � multi-model debate parked for Robert; no tabs closed/navigated. Tier 1 grouping + 5-layout + per-surface displayMode ruling parked under Dec 18 one-UI (needs Robert scope; no code until ruled). No version bump, no commit/push (live QA sweep + CDP liveness not run; docs-only tree left for review), no deploys/sends, secrets placeholders only.


## Session Summary (2026-12-22 loop 29m continued � servers up, QA sweep green, CDP full audit hung, no commit)

Backend :8000 verified ours (uvicorn PIDs 55964/62368, healthy v1.0.42, 842 articles/524 topics) and frontend :3000 verified ours (next start PID 21780, 200 with Omnifeed + 1.0.42 badge). QA API sweep: 19 calls, 0 non-2xx (temp source created/deleted, live pipeline + firehose cycles ran). Full Edge CDP audit hung with no output for 10m and was terminated; partial report held only the --help empty-target run, so console/network telemetry stays UNVERIFIED � leg stopped and reported, not routed around. Own audit tab closed (200). Tier 1 grouping/5-layout + per-surface displayMode untouched pending Robert's one-UI ruling; no deploys/sends; secrets placeholders only. Servers stopped by exact PID; no listeners left on :3000/:8000. No commit/push (CDP leg incomplete).


## Loop 2026-12-22 (shell recovered via escalated route -- full gates green, Tier 1 + debate parked, pushing)

Shell recovered: default muse.powershell still fails (windows_elevated setup_required) but the require_escalated route runs clean -- all shell-gated legs unblocked this pass. Full gates green on the unchanged v1.0.42 tree: eslint 0, tsc 0, next build 0 (/ 32.6kB), pytest 35/35, invariants 23/23, QA sweep 19/19 vs :8000 (DB 867->870, QA temp source created/deleted). CDP light probe on live :3000: EXC/console/log/netfail/HTTP all 0, 131 buttons, liveness healthy v1.0.42; audit tab closed after. Servers stopped by exact PID (75064/26956), 0 listeners. Deleted superseded pointer test_adversarial_ingestion.py (canonical suite green). Tier1 grouping/5-layout + displayMode ruling parked (needs Robert). Muse.ai debate parked (generic Chat-Bobbi thread only, no verified newz lane). Tier2 live boxes stay OPEN. No version bump, no deploys/sends, secrets placeholders only.

## Loop 2026-12-22 (re-verify shipped v1.0.43 tree -- all gates green, no source changes)

Re-verified the shipped v1.0.43 tree end to end, no source edits. VERIFIED: fetch shows origin/main in sync, no submodules, clean tracked tree (untracked fleet/cycle files left alone, user property); exact gates eslint 0 + tsc --noEmit 0; backend pytest 36/36 (327s, exit 0); backlog invariants 23/23 (32s); next build exit 0 (/ 33.3 kB, first-load 136 kB); QA API sweep 19/19 0 non-2xx vs own :8000 backend (identity-verified healthy v1.0.43, stopped by PID after). CDP: full qa_cdp_audit.py sweep recorded one HTTP 404 on a stale cached chunk with a V1.0.42 badge in the audit tab -- ROOT-CAUSED as probe artifact (Edge HTTP cache served pre-rebuild HTML; cache-busted fetch returns live V1.0.43), NOT an app defect; cache-disabled light re-probe clean: EXC 0 / console 0 / log 0 / netfail 0 / HTTP>=400 0, in-page fetch(:8000/status) returns live healthy v1.0.43 body, 41 buttons. Both audit tabs verified closed; foreign :3000/:3001/:8001 occupants untouched; own servers stopped by exact PID, :3000/:8000 confirmed down; generated logs/cdp_audit_report.json reverted. PARKED per ladder: Muse.ai sweep (generic Bobbi thread only, no newz lane -- external send needs checks + 2-model consensus), deploys, Tier 2 live passes (backup runbook, version-skipped upgrade, reconnect/out-of-order, fault-injection -- invariants green, live runs still open), per-surface displayMode rulings + literal multi-membership folders (need Robert). Secrets: placeholders only, none copied. NOTE: HANDOFF.md has one pre-existing non-UTF8 byte (0x97 at offset ~58254, not from this loop); entry appended as ASCII to avoid touching it. No version bump (no feature change); HANDOFF-only commit follows.

## Loop 2026-12-22 29m final (v1.0.43 re-verified, all gates green, no source changes)

Full matrix this pass: eslint 0, tsc 0, build 0 (/ 33.3 kB), pytest 36 passed, invariants 23/23, QA sweep 19/19 0 non-2xx vs :8000, CDP full click-sweep clean (EXC/console/log/netfail 0, 45 buttons/32 clicked, Quit-Server skipped), in-page liveness live-healthy 1.0.43. Headless Edge on own temp profile (user Edge was down at the time); audit tabs closed; backend/frontend/orphan-next stopped by exact PID; :3000/:8000 confirmed down after (a fresh user-Edge CDP listener seen afterwards was left untouched). Muse.ai sweep NOT RUN (no newz lane; needs Robert session). No version bump, no deploys/sends. Untracked fleet-cycle/section/report/STDOUT files left in place, unnamed for deletion. Blockers owned by Robert: per-surface rulings, multi-membership folders, Muse.ai lane, :3000 ownership.
