# Omnifeed (Newz) - Session Handoff & Architecture Notes

## Session Summary (v1.0.5 - QA Audit Hardening, Defect Fixes & Repeatable Audit Harness)
Session ran the full autonomous protocol: repo sync -> branch reconciliation -> build/test -> live runtime audit via Edge CDP -> defect fixes -> docs governance. Key outcomes:

1. **Repo Sync & Branch Reconciliation (Protocol #282)**:
   - `git fetch --all --tags`: no new upstream activity beyond known branches.
   - Merged `origin/dependabot/npm_and_yarn/frontend/npm_and_yarn-c9a801986b` into `main` (next 15.5.28 -> 15.5.29, postcss 8.5.32 -> 8.5.33); tree-health check passed (17/17 top-level entries). Production build re-verified clean after merge.
   - `origin/omnifeed-scaffolding-v1-12010847412342953271` (71 behind) and `origin/omnifeed-unified-dashboard-v0-2-0-6192871868108129425` (13 behind) have **zero unique commits** - fully merged/redundant, left untouched per retention protocol (no progress to lose).
   - `newz` has no submodules of its own (it is itself a submodule of the parent workspace at `../.git/modules/newz`).

2. **Test & Build Verification**:
   - Fresh Python env: created `.venv` (Python 3.13) and installed `backend/requirements.txt` (neither system Python 3.15 nor the workspace `.venv` had FastAPI/SQLAlchemy).
   - Backend: **32/32 tests passing** (was 31 in v1.0.4 notes; suite grew).
   - `scripts/test_offline_data_access.py` needs `playwright` pip package in the venv (installed; browsers were already present under `%LOCALAPPDATA%\ms-playwright`).
   - Next.js production build clean on both pre- and post-dependabot trees.

3. **Defects Found by Live Audit & Fixed (all verified in-browser via Edge CDP)**:
   - **P1 WebSocket dead**: `ws://localhost:8000/api/ws/feed` rejected with HTTP 404. Root cause: `backend/requirements.txt` had NO ASGI WebSocket library - uvicorn only registers WS support if one is importable at startup. Fixed by adding `websockets` to requirements; verified socket opens and streams the `connected` telemetry frame. **Any environment with a pre-fix venv must reinstall requirements and restart uvicorn.**
   - **P2 PWA icons**: `icon-192.png`/`icon-512.png` were actually ICO resources (48x48/32x32 frames) despite the manifest declaring 192/512 PNGs (Chrome: "Resource size is not correct"). Re-rendered true PNGs at declared sizes via System.Drawing; originals kept as `*.ico-backup`. Verified: warning gone, `imgBroken: 0`.
   - **P2 version drift**: UI badge fell back to hardcoded "0.6.0" vs VERSION.md 1.0.4. `frontend/next.config.ts` now reads `VERSION.md` at build time into `NEXT_PUBLIC_APP_VERSION` (single source of truth). **Caveat**: badge is uppercase in DOM (`innerText` applies CSS `uppercase`), so DOM probes should match `/^v/i`.
   - **Lint blockers**: 23 empty catch blocks in `frontend/src/app/page.tsx` annotated with per-site `/* why */` rationale (all are offline cache mirrors); 2 `as unknown as T` casts got `SAFETY:` invariant comments. Gotcha discovered mid-fix: line comments (`//`) inside single-line catch braces comment out the closing brace - use `/* */`.

4. **Repeatable QA Harness (new)**:
   - `scripts/qa_api_sweep.py`: exercises all 25 backend routes non-destructively (`[QA-AUDIT-TEST]` labels, guaranteed cleanup, NEVER calls `/api/system/shutdown`). Result this session: all routes 200.
   - `scripts/qa_cdp_audit.py`: Edge CDP :9222 audit - Runtime/Log/Network/Page listeners BEFORE navigation, render checks, button inventory with destructive-control blacklist. Full click-sweep note: clicking Autopilot/Delta triggers real pipeline runs (138s+), so budget accordingly or use the targeted light probe.

5. **Known Issues Tracked in TODO.md**:
   - P1 `POST /api/sync/pipeline` ~138s synchronous wall time (vs 90s client timeouts; autopilot 60s interval can overlap) - needs async job model.
   - P1 durable bookmark-annotation write silently swallowed (`page.tsx` ~L745 catch covers both mirror and IndexedDB write).
   - P1 autopilot toggle state desync on POST failure (`page.tsx` ~L1538).
   - P2 feed rot: 7/10 default sources unreachable (`rss.msn.com` DNS dead; HN URL is a JSON API being parsed as RSS).
   - P2 `Dashboard` component complexity 531 / fan-out 258 (refactor candidates recorded via pi-lens; not touched).
   - P2 `frontend/eslint.config.mjs` is empty - `next lint` runs with no rules (why lint output was silent despite warnings).

6. **Muse.ai Dual-Agent Audit: NOT dispatched** - both open Muse.ai threads ("Debating Bobfilez engine", pricing-spec lane) are unrelated to Omnifeed (full-page text search: zero newz/omnifeed mentions across 35-38KB page text), and one thread explicitly says "not the right lane". Per the audit directive's own no-pollution rule, dispatch is held until an Omnifeed/newz lane exists. **Successor: ask Robert which lane to use (or create one) before posting.**

## Active Runtime Environment:
- **Current Version**: v1.0.5 (tracked in `VERSION.md`, mirrored in `frontend/src-tauri/tauri.conf.json` + `Cargo.toml`).
- **Git Branch**: `main` (up to date with `origin/main` after Protocol #282 push).
- **Local runtime (may or may not still be up)**: FastAPI `http://127.0.0.1:8000` (uvicorn, BelowNormal priority) + Next.js production `http://127.0.0.1:3000` (`next start`, BelowNormal priority). Logs in `logs/`. Only these two PIDs belong to this project - do not touch other node/python processes on the box (many parallel agents run here).

## Next Steps for Successor Models:
- Implement async pipeline job model (ROADMAP item) - biggest UX win.
- Fix the three P1s in TODO.md.
- Fix feed source URLs / add format validation at subscription time.
- Consider Muse.ai lane setup for cross-model audit loops once Robert designates one.
