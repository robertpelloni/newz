# DEPLOY

Latest, highly detailed deployment and environment setup instructions.

1. Ensure Docker and Docker Compose are installed.
2. Start the database containers and run migrations:
   ```bash
   ./deploy_db.sh
   ```
3. For the backend:
   ```bash
   cd backend
   pip install -r requirements.txt
   uvicorn main:app --reload
   ```
   Note: `requirements.txt` includes `websockets` — it is a RUNTIME dependency
   (uvicorn only serves `/api/ws/feed` when a WS library is importable at
   startup). Upgrading from <= v1.0.4: reinstall requirements and restart
   uvicorn or the live feed socket will 404.
4. For the worker:
   ```bash
   cd worker
   pip install -r requirements.txt
   celery -A celery_app worker --loglevel=info
   ```
5. For the frontend:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

## Frontend Serving Model (important)

The system tray and `npm start` run **`next start`** - a PRODUCTION server that
serves the last `next build` output from `frontend/.next/`, NOT live sources.
After ANY frontend source change use this exact order:

1. STOP the frontend (kill the :3000 listener - `scripts/system_tray.py --start`
   is idempotent and will respawn it later).
2. Run `npm run build`, throttled to below-normal priority.
3. START via `scripts/system_tray.py --start`.

Never run `next build` while `next start` is serving from the same `.next/` -
the server serves a half-rewritten bundle (stale chunks 400, blank app). The
Tauri bundle build is exempt: `build:tauri-web` writes to `.next-tauri/`.

Offline & PWA Distribution Build

Omnifeed features a zero-dependency local SQLite fallback and client-side offline execution capabilities:

### 1. Automated PWA Distribution Build
Run the unified offline distribution build script from the repository root:
```bash
./scripts/build_offline_distribution.sh
```
This script:
- Verifies PWA manifest prerequisites (`frontend/public/manifest.json`, `sw.js`, and 192/512 icon assets).
- Compiles the Next.js production bundle.
- Runs the PWA compliance test suite to ensure service worker cache buckets (`omnifeed-api-v2` and static caches) are valid.

### 2. Native Desktop Shell (Tauri v2)
To compile or run the native desktop shell embedding the frontend:
```bash
cd frontend
npm run tauri:dev    # For live development with native window
npm run tauri:build  # Release exe only (src-tauri/target/release/omnifeed.exe)
npm run tauri:bundle # Release exe + Windows installers (NSIS setup + MSI)
```
- `tauri:bundle` runs the static web export first (`build:tauri-web`, which syncs
  it into `out/`), then `tauri build` for the bundles in
  `src-tauri/target/release/bundle/{nsis,msi}/`.
- Windows bundling requires `icons/icon.ico` to be listed in `bundle.icon`
  (v1.0.16 fix — the PNG-only array failed with "Couldn't find a .ico icon").
- The Tauri CLI lives in devDependencies (`@tauri-apps/cli@^2`); no global
  install or `cargo install tauri-cli` is needed.

### 2b. Operations Tray (server lifecycle)
```bash
pip install -r scripts/requirements-ops.txt   # optional: tray icon deps
python scripts/system_tray.py --tray          # desktop notification-area icon
python scripts/system_tray.py --status        # one-shot health JSON
python scripts/system_tray.py --start|--stop  # lifecycle from scripts/CI
python scripts/system_tray.py --sync          # on-demand ingestion sync
python scripts/system_tray.py --open          # open dashboard in browser
python scripts/system_tray.py --daemon        # interactive console menu (no pystray needed)

# Lifecycle behavior (v1.0.27): --start is idempotent (skips services that
# are already serving) and sweeps stale listeners before respawning, so a
# slow graceful-shutdown teardown can no longer race the respawn. Service
# output is captured at logs/backend.log (uvicorn) and logs/next.log
# (Next.js) so startup failures are diagnosable. All tray spawns run at
# below-normal priority so the workstation stays responsive.
```
- The tray icon shows a live health line and Start/Stop/Sync controls; it
  degrades to the console menu when pystray/Pillow are absent.
- Services spawned by Start run at below-normal priority so the workstation
  stays responsive.

### 3. Offline Architecture & Sync Mechanics
- **API Cache Layer:** `sw.js` caches all `/api/` GET requests using a Network-First, Cache-Fallback strategy into bucket `omnifeed-api-v3`.
- **LocalStorage Fallback:** Feed topics, custom feed catalogue, individual topic cluster deep-dives, and user bookmarks are automatically mirrored into `omnifeed_cached_topics`, `omnifeed_sources_cache`, `omnifeed_topic_detail_<id>`, and `omnifeed_bookmarks`.
- **Background Sync & Offline Queue:** Ingestion sync requests triggered while disconnected are queued into `omnifeed_sync_queue`. The application registers a Service Worker Background Sync event (`sync-omnifeed-queue`) which triggers automated queue replay when network connectivity is re-established, backed by window `online` listeners for browsers lacking the SyncManager API.
- **Service Worker Messaging:** The service worker coordinates state updates via `TRIGGER_QUEUE_REPLAY` and `BACKGROUND_SYNC_COMPLETED` messages, prompting automatic dashboard refresh without user intervention.
- **Platform Detection:** The dashboard identifies whether it is running as a Tauri desktop shell (`window.__TAURI__`), an installed PWA (`display-mode: standalone`), or standard web browser.

## QA Audit Harness (run before every release)

1. **API sweep** — exercises all 25 backend routes non-destructively. Test artifacts are
   labeled `[QA-AUDIT-TEST]` and cleaned up automatically; `/api/system/shutdown` is
   never called. Requires the backend running on `127.0.0.1:8000`:
   ```bash
   .venv/Scripts/python.exe scripts/qa_api_sweep.py
   ```
2. **Edge CDP audit** — attaches Runtime/Log/Network/Page listeners to a fresh tab on
   the running Microsoft Edge (CDP port 9222) BEFORE navigation, then sweeps render
   state and interactive controls (destructive controls are listed, never clicked).
   Report lands in `logs/cdp_audit_report.json`:
   ```bash
   .venv/Scripts/python.exe scripts/qa_cdp_audit.py [url]
   ```
   Note: the button sweep triggers real Autopilot/Delta pipeline runs (~138s each on
   a 10-source config) — budget accordingly.
