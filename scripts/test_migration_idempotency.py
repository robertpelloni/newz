"""Shell-free static contract tests for Alembic migrations (TODO P2).

TODO.md P2 "Migration idempotency & startup gating test" asks for a
version-skipped upgrade against sample data plus proof that migrations run
with locking before the API accepts traffic. Both need a live database, so
they stay UNEXECUTED while `muse.powershell` is down. This file covers the
part that needs no database: the static contracts that make the live test
meaningful, using `ast` + pytest + stdlib only. Run with:

    pytest scripts/test_migration_idempotency.py -v

Status: DRAFTED 2026-12-14, UNEXECUTED (authoring cycle had no working
shell). Do not tick the TODO.md P2 box until these AND the live
version-skipped upgrade pass go green.
"""

import ast
import os

import pytest

VERSIONS_DIR = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    "..",
    "backend",
    "alembic",
    "versions",
)
ENV_PY = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    "..",
    "backend",
    "alembic",
    "env.py",
)
MAIN_PY = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    "..",
    "backend",
    "main.py",
)


def parse_versions():
    """Return {filename: {"revision": str, "down": str|None, "tree": AST}}."""
    found = {}
    for name in sorted(os.listdir(VERSIONS_DIR)):
        if not name.endswith(".py"):
            continue
        with open(os.path.join(VERSIONS_DIR, name), "r", encoding="utf-8") as f:
            tree = ast.parse(f.read())
        mod = {"revision": None, "down": None, "tree": tree}
        for node in tree.body:
            # Alembic templates use annotated assigns
            # (revision: str = '...'), i.e. AnnAssign, not Assign.
            if isinstance(node, ast.Assign) and len(node.targets) == 1:
                target, value = node.targets[0], node.value
            elif isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name):
                target, value = node.target, node.value
            else:
                continue
            if isinstance(target, ast.Name) and isinstance(value, ast.Constant):
                if target.id == "revision":
                    mod["revision"] = value.value
                elif target.id == "down_revision":
                    mod["down"] = value.value
        found[name] = mod
    return found


def test_revision_chain_is_linear():
    versions = parse_versions()
    assert len(versions) >= 2, "expected at least the initial + one follow-up migration"
    revisions = [v["revision"] for v in versions.values()]
    assert None not in revisions
    assert len(set(revisions)) == len(revisions), "duplicate revision ids"
    roots = [n for n, v in versions.items() if v["down"] is None]
    assert len(roots) == 1, f"expected exactly one root migration, got {roots}"
    downs = [v["down"] for v in versions.values() if v["down"] is not None]
    for down in downs:
        assert down in revisions, f"down_revision {down!r} points at a missing revision"


def test_every_revision_has_upgrade_and_downgrade():
    versions = parse_versions()
    for name, mod in versions.items():
        defs = {
            node.name
            for node in mod["tree"].body
            if isinstance(node, ast.FunctionDef)
        }
        assert "upgrade" in defs, f"{name} is missing upgrade()"
        assert "downgrade" in defs, f"{name} cannot roll back: missing downgrade()"


def _op_calls(funcdef, op_name):
    """Yield positional-arg node lists for every op.<op_name>(...) call."""
    for node in ast.walk(funcdef):
        if (
            isinstance(node, ast.Call)
            and isinstance(node.func, ast.Attribute)
            and isinstance(node.func.value, ast.Name)
            and node.func.value.id == "op"
            and node.func.attr == op_name
        ):
            yield node.args


def _index_name(arg):
    """op.create_index takes 'name' or op.f('name') — unwrap both."""
    if isinstance(arg, ast.Constant):
        return arg.value
    if (
        isinstance(arg, ast.Call)
        and isinstance(arg.func, ast.Attribute)
        and arg.func.attr == "f"
        and arg.args
        and isinstance(arg.args[0], ast.Constant)
    ):
        return arg.args[0].value
    return None


def test_downgrade_reverses_upgrade():
    """Every created table/index must be dropped; nothing extra dropped."""
    versions = parse_versions()
    for name, mod in versions.items():
        funcs = {
            node.name: node
            for node in mod["tree"].body
            if isinstance(node, ast.FunctionDef)
        }
        made_tables = {
            a[0].value
            for a in _op_calls(funcs["upgrade"], "create_table")
            if a and isinstance(a[0], ast.Constant)
        }
        dropped_tables = {
            a[0].value
            for a in _op_calls(funcs["downgrade"], "drop_table")
            if a and isinstance(a[0], ast.Constant)
        }
        assert made_tables, f"{name}: upgrade() creates no tables?"
        assert made_tables == dropped_tables, (
            f"{name}: upgrade tables {sorted(made_tables)} != "
            f"downgrade tables {sorted(dropped_tables)}"
        )
        made_indexes = {
            _index_name(a[0])
            for a in _op_calls(funcs["upgrade"], "create_index")
            if a
        } - {None}
        dropped_indexes = {
            _index_name(a[0])
            for a in _op_calls(funcs["downgrade"], "drop_index")
            if a
        } - {None}
        assert made_indexes == dropped_indexes, (
            f"{name}: upgrade indexes {sorted(made_indexes)} != "
            f"downgrade indexes {sorted(dropped_indexes)}"
        )


def test_env_honors_database_url():
    """env.py must read DATABASE_URL (v1.0.31 fix) or ONLINE migrations hit
    alembic.ini's dead placeholder."""
    with open(ENV_PY, "r", encoding="utf-8") as f:
        src = f.read()
    assert 'os.environ.get("DATABASE_URL")' in src


def test_startup_posture_is_create_all_not_gated_upgrade():
    """KNOWN GAP marker (TODO.md P2, second half): backend/main.py creates
    tables via Base.metadata.create_all at import and runs NO alembic
    upgrade under a lock before serving traffic. This test documents the
    current posture — when startup gating lands, UPDATE this test to assert
    the gate instead of the gap."""
    with open(MAIN_PY, "r", encoding="utf-8") as f:
        src = f.read()
    assert "metadata.create_all" in src
    assert "command.upgrade" not in src, (
        "startup now runs alembic upgrade: rewrite this marker test to "
        "assert the lock-then-upgrade gate"
    )


if __name__ == "__main__":
    import sys

    sys.exit(pytest.main([__file__, "-v"]))
