# Backup & restore runbook (TODO P1)

Status: procedures below are DOCUMENTED from verified repo files but NOT
yet executed live — no shell was available in the documenting cycle, so the
dump/restore commands are untested. Do not treat this page as verified
until the live pass (section 4) is done.

Ground facts (all VERIFIED by file read this cycle):

- `backend/database.py`: no `DATABASE_URL` (or unreachable host) falls back
  to `sqlite:///./omnifeed.db`, relative to the backend process working
  directory (`DEPLOY.md` runs uvicorn from `backend/`, so the live file is
  `backend/omnifeed.db` in a standard deploy).
- `docker-compose.yml`: Postgres 16 (`user`/`password`/`omnifeed`, port 5432,
  data in the named volume `postgres_data`). Redis (`redis:alpine`) has NO
  volume — its content is disposable by design (the pipeline job registry is
  in-memory per `MEMORY.md`), so Redis is excluded from backups.
- `deploy_db.sh`: sets
  `DATABASE_URL="postgresql://user:password@localhost/omnifeed"`, then runs
  `PYTHONPATH=.. alembic upgrade head` from `backend/` (migrations live in
  `backend/alembic`, see `backend/alembic.ini` `script_location`).
- Client state that never reaches the server (stays on the user's device):
  `omnifeed_cached_topics`, `omnifeed_sources_cache`,
  `omnifeed_topic_detail_<id>`, `omnifeed_bookmarks` (`DEPLOY.md` offline
  section), plus `omnifeed.read_ids`, `omnifeed.layout`, `omnifeed.theme`,
  `omnifeed.sidebar_tree_expanded` (per `CHANGELOG.md` v1.0.36–v1.0.39).

## 1. PostgreSQL dump (production path)

Stop writers first so the dump is consistent:

```bash
python scripts/system_tray.py --stop
docker exec <db-container> pg_dump -U user -Fc omnifeed -f /tmp/omnifeed-$(date +%F).dump
docker cp <db-container>:/tmp/omnifeed-$(date +%F).dump ./backups/
python scripts/system_tray.py --start
```

(`<db-container>` = the compose `db` service container; keep dumps under
local-only `./backups/` and do NOT commit them — covered by the `backups/`
entry in `.gitignore`.)

## 2. PostgreSQL restore (fresh install + disaster recovery)

```bash
docker compose up -d db
# create an empty database, then:
docker cp ./backups/omnifeed-<date>.dump <db-container>:/tmp/restore.dump
docker exec <db-container> pg_restore -U user -d omnifeed -c /tmp/restore.dump
cd backend
export DATABASE_URL="postgresql://user:password@localhost/omnifeed"
PYTHONPATH=.. alembic upgrade head   # no-op if the dump already includes alembic_version; heals a version-skipped gap otherwise
```

Verify after restore (all three must hold):

1. `docker exec <db-container> psql -U user -d omnifeed -c "select version_num from alembic_version;"`
   returns the head revision.
2. Row counts are non-zero: `select count(*) from topics;` (table names per
   `backend/models.py`: Source, Article, Topic, ArticleTopic, Sentiment,
   Discussion, plus `ingestion_failures` from v1.0.31).
3. `GET /api/system/status` on `127.0.0.1:8000` returns the expected `version`
   (identity-aware probe posture per `MEMORY.md` — a 200 from any listener is
   NOT proof; the version key is).

## 3. SQLite fallback file (standalone / desktop path)

The whole database is the single file `backend/omnifeed.db`:

```bash
python scripts/system_tray.py --stop
cp backend/omnifeed.db ./backups/omnifeed-sqlite-$(date +%F).db
python scripts/system_tray.py --start
```

Restore = stop services, copy the file back, restart. Verify with step 3 of
section 2 (the status endpoint works identically on SQLite).

## 4. Client-side state (bookmarks, read set, layout)

Server backups do NOT cover device-local state. Two layers:

- User self-service (exists today): bookmark JSON/CSV export from the
  dashboard UI.
- One-click snapshot (OPEN — script not yet written): export the localStorage
  keys listed above plus the IndexedDB vault to a single JSON file, and
  re-import on a fresh device. This is the remaining half of the TODO item
  alongside the live test of sections 1–3.

## 5. Recovery paths for the critique scenarios

- Killed write / corrupt SQLite: replace `backend/omnifeed.db` with the
  newest section-3 copy; if none exists, delete the file and restart — the
  app recreates an empty DB (fallback path in `database.py`), then re-run
  ingestion sync. Data loss without a backup copy is expected and accepted;
  the runbook's job is making the copy exist.
- Disk-full on Postgres volume: `docker compose down`, prune or extend the
  volume's disk, `up -d`, then section 2 restore from the newest dump.
- No backup exists at all: fresh install = `docker compose up -d` +
  `./deploy_db.sh` (empty schema at head) + ingestion sync + client
  re-export. This is the floor the runbook improves on, not a procedure
  that needs testing.

## Live verification still required (needs a working shell)

- [ ] Section 1 dump + section 2 restore against a scratch Postgres, ending
  with the three section-2 checks green.
- [ ] Section 3 file copy round-trip with the backend stopped/started via
  `system_tray.py`.
- [ ] End-to-end test `scripts/backup_snapshot.py`, which already exists
  (DRAFTED 2026-12-13 from runbook reads only — `--help` itself untested;
  implements sections 1–3 in one command). `scripts/test_backup_snapshot.py`
  DRAFTED 2026-12-13 covering the independent-path fallback logic with
  stubbed services/docker — UNEXECUTED, no shell this cycle.
- [ ] Tick the TODO.md P1 checkbox only after all three boxes above pass.
