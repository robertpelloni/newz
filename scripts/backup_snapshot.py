#!/usr/bin/env python3
"""Omnifeed one-click backup snapshot (TODO P1).

Implements `docs/BACKUP_RESTORE.md` sections 1-3 in one command:
  1. PostgreSQL dump (production path, `pg_dump -Fc` out of the compose `db`
     service into local-only `./backups/`).
  2. SQLite fallback file copy (`backend/omnifeed.db` -> `./backups/`).
Restore counterparts for both paths are included (`--restore-pg`,
`--restore-sqlite`); the restore steps follow the runbook (stop services,
copy/restore, `alembic upgrade head`, restart, verify via
`GET /api/system/status` version fingerprint).

Status: DRAFTED 2026-12-13, UNTESTED. The authoring cycle had no working
shell (`muse.powershell` fails with `windows_elevated setup_required`), so
nothing here has been executed — not even `--help`. Do not tick the
TODO.md P1 checkbox or treat the runbook as verified until the live pass
(BACKUP_RESTORE.md "Live verification still required") goes green.

Conventions followed (all VERIFIED by file read 2026-12-13):
- `docker-compose.yml`: service `db` = postgres:16, user `user`, password
  `password`, db `omnifeed`; named volume `postgres_data`. Redis has no
  volume and is excluded from backups by design.
- `deploy_db.sh`: `DATABASE_URL="postgresql://user:password@localhost/omnifeed"`,
  migrations via `PYTHONPATH=.. alembic upgrade head` from `backend/`.
- `backend/database.py`: no/unreachable `DATABASE_URL` falls back to
  `sqlite:///./omnifeed.db` relative to the backend working directory
  (`DEPLOY.md` runs uvicorn from `backend/`, so the live file is
  `backend/omnifeed.db`).
- Lifecycle: `scripts/system_tray.py --stop` / `--start` around
  file-level copies. Stops are best-effort and skippable (`--no-stop-services`)
  for scratch/CI use; the pg_dump path documents the stop in the runbook.
- Dumps live under `./backups/` (gitignored via the `backups/` entry in
  `.gitignore`) and are never committed.
"""

from __future__ import annotations

import argparse
import datetime
import os
import shutil
import subprocess
import sys

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_BACKUPS_DIR = os.path.join(REPO_ROOT, "backups")
DATABASE_URL = os.environ.get(
    "DATABASE_URL", "postgresql://user:password@localhost/omnifeed"
)


def run(cmd, **kwargs):
    """Run cmd, streaming output; returns the CompletedProcess."""
    print("+ " + " ".join(cmd))
    return subprocess.run(cmd, **kwargs)


def stop_services(skip: bool) -> None:
    if skip:
        print("(skipping service stop per --no-stop-services)")
        return
    tray = os.path.join(REPO_ROOT, "scripts", "system_tray.py")
    r = run([sys.executable, tray, "--stop"])
    if r.returncode != 0:
        print("WARNING: service stop reported failure; continuing anyway.")


def start_services(skip: bool) -> None:
    if skip:
        print("(skipping service start per --no-stop-services)")
        return
    tray = os.path.join(REPO_ROOT, "scripts", "system_tray.py")
    r = run([sys.executable, tray, "--start"])
    if r.returncode != 0:
        print("WARNING: service start reported failure; check logs/backend.log.")


def compose_db_container() -> str:
    """Resolve the running compose `db` container id (empty string if none)."""
    r = subprocess.run(
        ["docker", "compose", "ps", "-q", "db"],
        cwd=REPO_ROOT,
        capture_output=True,
        text=True,
    )
    if r.returncode != 0:
        return ""
    return (r.stdout or "").strip().splitlines()[0] if r.stdout.strip() else ""


def pg_dump(backups_dir: str, container: str = "") -> str:
    """Section 1: consistent pg_dump of the production database."""
    # Timestamp includes time-of-day: a date-only stamp would silently
    # overwrite the morning's dump on a second same-day run.
    stamp = datetime.datetime.now().strftime("%Y-%m-%d-%H%M%S")
    dest = os.path.join(backups_dir, f"omnifeed-{stamp}.dump")
    os.makedirs(backups_dir, exist_ok=True)
    cid = container or compose_db_container()
    if not cid:
        raise SystemExit(
            "ERROR: no running compose `db` container found "
            "(`docker compose ps -q db` empty). Start it with "
            "`docker compose up -d db` first."
        )
    tmp = f"/tmp/omnifeed-{stamp}.dump"
    r = run(["docker", "exec", cid, "pg_dump", "-U", "user", "-Fc", "omnifeed", "-f", tmp])
    if r.returncode != 0:
        raise SystemExit("ERROR: pg_dump inside the db container failed.")
    r = run(["docker", "cp", f"{cid}:{tmp}", dest])
    if r.returncode != 0:
        raise SystemExit("ERROR: docker cp of the dump file failed.")
    print(f"PostgreSQL dump: {dest}")
    return dest


def sqlite_backup(backups_dir: str) -> str:
    """Section 3: file copy of the standalone/desktop SQLite database."""
    src = os.path.join(REPO_ROOT, "backend", "omnifeed.db")
    if not os.path.exists(src):
        print(f"(no SQLite file at {src}; skipping sqlite backup)")
        return ""
    # Same time-of-day stamp as pg_dump: never silently overwrite an
    # earlier same-day backup.
    stamp = datetime.datetime.now().strftime("%Y-%m-%d-%H%M%S")
    os.makedirs(backups_dir, exist_ok=True)
    dest = os.path.join(backups_dir, f"omnifeed-sqlite-{stamp}.db")
    shutil.copy2(src, dest)
    print(f"SQLite backup: {dest}")
    return dest


def pg_restore(dump_file: str) -> None:
    """Section 2: restore a `.dump` file into a fresh/empty database."""
    if not os.path.exists(dump_file):
        raise SystemExit(f"ERROR: dump file not found: {dump_file}")
    r = run(["docker", "compose", "up", "-d", "db"], cwd=REPO_ROOT)
    if r.returncode != 0:
        raise SystemExit("ERROR: `docker compose up -d db` failed.")
    cid = compose_db_container()
    if not cid:
        raise SystemExit("ERROR: db container still not running after up -d.")
    r = run(["docker", "cp", dump_file, f"{cid}:/tmp/restore.dump"])
    if r.returncode != 0:
        raise SystemExit("ERROR: docker cp of the dump into the container failed.")
    r = run(["docker", "exec", cid, "pg_restore", "-U", "user", "-d", "omnifeed", "-c", "/tmp/restore.dump"])
    if r.returncode != 0:
        raise SystemExit("ERROR: pg_restore failed.")
    env = dict(os.environ, DATABASE_URL=DATABASE_URL)
    r = run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=os.path.join(REPO_ROOT, "backend"),
        env={**env, "PYTHONPATH": ".."},
    )
    if r.returncode != 0:
        raise SystemExit("ERROR: alembic upgrade head failed after restore.")
    print("Restore complete. Verify per runbook section 2:")
    print("  1. select version_num from alembic_version;  (== head)")
    print("  2. select count(*) from topics;  (non-zero)")
    print("  3. GET /api/system/status returns the expected `version`.")


def sqlite_restore(backup_file: str) -> None:
    """Section 3 restore: copy a backup file back over `backend/omnifeed.db`."""
    if not os.path.exists(backup_file):
        raise SystemExit(f"ERROR: backup file not found: {backup_file}")
    dest = os.path.join(REPO_ROOT, "backend", "omnifeed.db")
    shutil.copy2(backup_file, dest)
    print(f"SQLite restored: {backup_file} -> {dest}")
    print("Restart services, then verify via GET /api/system/status `version`.")


def main(argv=None) -> int:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--backups-dir", default=DEFAULT_BACKUPS_DIR)
    p.add_argument("--pg-only", action="store_true", help="only the PostgreSQL dump (section 1)")
    p.add_argument("--sqlite-only", action="store_true", help="only the SQLite file copy (section 3)")
    p.add_argument(
        "--no-stop-services",
        action="store_true",
        help="skip system_tray.py --stop/--start around the backup",
    )
    p.add_argument("--restore-pg", metavar="DUMP", default="", help="restore a .dump file (section 2) and exit")
    p.add_argument("--restore-sqlite", metavar="DB", default="", help="restore a SQLite backup file (section 3) and exit")
    args = p.parse_args(argv)

    if args.restore_pg:
        stop_services(args.no_stop_services)
        try:
            pg_restore(args.restore_pg)
        finally:
            start_services(args.no_stop_services)
        return 0
    if args.restore_sqlite:
        stop_services(args.no_stop_services)
        try:
            sqlite_restore(args.restore_sqlite)
        finally:
            start_services(args.no_stop_services)
        return 0

    do_pg = not args.sqlite_only
    do_sqlite = not args.pg_only
    # A desktop/standalone install has no compose `db` container, so a failed
    # PostgreSQL dump must not skip the SQLite copy: attempt each requested
    # path independently and fail only if nothing was produced.
    failures: list[str] = []
    made: list[str] = []
    stop_services(args.no_stop_services)
    try:
        if do_pg:
            try:
                made.append(pg_dump(args.backups_dir))
            except (Exception, SystemExit) as e:
                failures.append(str(e))
        if do_sqlite:
            try:
                dest = sqlite_backup(args.backups_dir)
            except (Exception, SystemExit) as e:
                failures.append(str(e))
            else:
                if dest:
                    made.append(dest)
    finally:
        start_services(args.no_stop_services)
    if failures and made:
        print(f"WARNING: PostgreSQL backup skipped ({failures[0]}); SQLite copy still taken.")
    if not made:
        raise SystemExit(failures[0] if failures else "ERROR: nothing was backed up.")
    print("Snapshot complete. Verify with runbook section 2 checks.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
