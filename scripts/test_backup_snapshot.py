"""Shell-free unit tests for scripts/backup_snapshot.py (TODO P1).

Covers the 2026-12-13 independent-path fix in main(): a failed
PostgreSQL dump must not skip the SQLite copy on a desktop/standalone
box with no compose `db` container. All service/docker boundaries are
stubbed — no containers, no tray, no real databases. Run with:

    pytest scripts/test_backup_snapshot.py -v

Status: DRAFTED 2026-12-13, UNEXECUTED (authoring cycle had no working
shell). Do not tick TODO.md P1 or BACKUP_RESTORE.md boxes until both
this file AND the live end-to-end pass go green.
"""

import importlib.util
import os
import sys

import pytest

SCRIPT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "backup_snapshot.py")


def load_module():
    spec = importlib.util.spec_from_file_location("backup_snapshot", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def stub_lifecycle(mod):
    mod.stop_services = lambda skip: None
    mod.start_services = lambda skip: None


def test_pg_failure_still_takes_sqlite_copy(tmp_path):
    mod = load_module()
    stub_lifecycle(mod)
    made_sqlite = str(tmp_path / "sqlite-copy-taken")

    def fail_pg(backups_dir, container=""):
        raise SystemExit("ERROR: no running compose `db` container found.")

    def ok_sqlite(backups_dir):
        with open(made_sqlite, "w") as f:
            f.write("sqlite-backup-path")
        return made_sqlite

    mod.pg_dump = fail_pg
    mod.sqlite_backup = ok_sqlite
    rc = mod.main(["--backups-dir", str(tmp_path)])
    assert rc == 0
    assert os.path.exists(made_sqlite)


def test_pg_failure_with_nothing_else_fails():
    mod = load_module()
    stub_lifecycle(mod)

    def fail_pg(backups_dir, container=""):
        raise SystemExit("ERROR: no running compose `db` container found.")

    def skip_sqlite(backups_dir):
        return ""

    mod.pg_dump = fail_pg
    mod.sqlite_backup = skip_sqlite
    with pytest.raises(SystemExit):
        mod.main(["--backups-dir", os.path.join("nonexistent-tmp", "x")])


def test_pg_only_failure_still_fails_fast():
    mod = load_module()
    stub_lifecycle(mod)
    calls = []

    def fail_pg(backups_dir, container=""):
        raise SystemExit("ERROR: pg_dump inside the db container failed.")

    def spy_sqlite(backups_dir):
        calls.append(backups_dir)
        return ""

    mod.pg_dump = fail_pg
    mod.sqlite_backup = spy_sqlite
    with pytest.raises(SystemExit):
        mod.main(["--pg-only", "--backups-dir", "unused"])
    assert calls == []


def test_sqlite_only_never_touches_pg(tmp_path):
    mod = load_module()
    stub_lifecycle(mod)
    calls = []

    def spy_pg(backups_dir, container=""):
        calls.append(backups_dir)
        raise AssertionError("pg path must not run under --sqlite-only")

    def ok_sqlite(backups_dir):
        dest = os.path.join(backups_dir, "probe.db")
        os.makedirs(backups_dir, exist_ok=True)
        with open(dest, "w") as f:
            f.write("probe")
        return dest

    mod.pg_dump = spy_pg
    mod.sqlite_backup = ok_sqlite
    rc = mod.main(["--sqlite-only", "--backups-dir", str(tmp_path)])
    assert rc == 0
    assert calls == []
    assert os.path.exists(os.path.join(str(tmp_path), "probe.db"))


if __name__ == "__main__":
    sys.exit(pytest.main([__file__, "-v"]))
