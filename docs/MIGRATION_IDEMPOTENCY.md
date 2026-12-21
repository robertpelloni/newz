# Migration idempotency and startup gating (TODO P2)

Status: DRAFTED 2026-12-13 from file reads only, UNEXECUTED.
No shell was available in this cycle (`muse.powershell` fails with
`windows_elevated setup_required`), so nothing here is live-verified.
Tick the TODO.md P2 checkbox only after the invariant tests below pass
and the live version-skipped upgrade pass in the last section goes green.

Ground facts (all VERIFIED by read-back this cycle):

- `backend/main.py` line 84: `models.Base.metadata.create_all(bind=database.engine)`
  runs at import time. There is no lifespan/on_startup gate, no alembic
  invocation, and no locking around it. The API accepts traffic whether or
  not migrations have run.
- `backend/database.py` lines 6-23: no `DATABASE_URL` (or an unreachable
  host) falls back to `sqlite:///./omnifeed.db`. The SQLite path never
  touches alembic at all; the schema comes only from `create_all`.
- `deploy_db.sh` lines 3-6: the Postgres path is manual. It exports
  `DATABASE_URL="postgresql://user:password@localhost/omnifeed"`, then runs
  `PYTHONPATH=.. alembic upgrade head` from `backend/`.
- `backend/alembic/env.py` lines 18-20 (v1.0.31 fix): online migrations now
  honor `DATABASE_URL` via `config.set_main_option`. Before the fix they
  silently used the ini placeholder and ignored the `deploy_db.sh` export.
  Offline mode reads the env var directly (line 53).
- Chain is linear, exactly two revisions: `bac6462afbcb` (initial schema,
  `down_revision = None`) then `c7d8e9f0a1b2` (ingestion_failures,
  `down_revision = 'bac6462afbcb'`). Both define matching downgrades.
- `CHANGELOG.md` line 99 records the v1.0.31 migration as cycle-tested
  upgrade, downgrade, then re-upgrade against a scratch database. That is
  the only idempotency evidence on record; it was not re-run this cycle.
- Divergence risk, Postgres versus SQLite: the initial revision creates
  `topics.embedding_vector` as `pgvector.sqlalchemy.Vector(1536)`, while
  `backend/models.py` lines 13-17 fall back to plain JSON when pgvector is
  not installed. A Postgres database built by `create_all` without pgvector
  and one built by alembic therefore differ on that column type.
- No unique constraints anywhere in either revision (all indexes
  `unique=False` except primary keys), so re-running `create_all` or
  re-applying a revision cannot collide on a business key. It can still
  collide with itself on table creation if two writers race, because there
  is no migration lock.

## The rule

1. Alembic owns the Postgres schema. `create_all` is a dev/SQLite
   convenience, never the production migrator.
2. Migrations run to head BEFORE the API accepts traffic, under a lock, so
   two replicas cannot interleave DDL. Desktop multi-version jumps (for
   example v1.0.29 to a future version) are just the version-skipped case
   of the same rule: `alembic upgrade head` from whatever stamped revision
   the database carries, no intermediate stops required.
3. `create_all` must stay safe to re-run (it is `CREATE TABLE IF NOT
   EXISTS` semantics) but must never be the thing that adds a new table or
   column in production. New schema ships as a revision with a matching
   downgrade, cycle-tested up, down, then up again on a scratch database.

## Gaps (open until the live pass)

1. No startup gate exists. `main.py` imports, calls `create_all`, and
   serves. A fresh Postgres deploy that skips `deploy_db.sh` boots on an
   empty database with no `alembic_version` row and no error.
2. No locking. Two API replicas starting at once can run `create_all`
   concurrently. Harmless today (no unique DDL beyond primary keys) but
   the hazard grows with every future revision that adds a constraint.
3. SQLite has no version stamp. There is no `alembic_version` equivalent on
   the fallback path, so a SQLite file cannot prove which revision it
   matches. The pgvector/JSON column divergence above is the concrete
   symptom.
4. Version-skipped upgrade untested. The recorded up/down/up pass covered
   head from head-minus-one. A jump from an older stamped revision (the
   desktop upgrade case the TODO names) has no recorded run.

## Invariant tests

`scripts/test_migration_idempotency.py` (stdlib only, no DB, no alembic)
models the contract: linear chain with no branches, head resolution from
any stamped revision (the version-skipped case), `create_all` re-run
safety, gate-before-traffic ordering, and downgrade/upgrade round-trip.
Run with `pytest scripts/test_migration_idempotency.py -v`.

## Live verification still required (needs a shell)

1. Scratch Postgres: `alembic downgrade base`, then `alembic upgrade head`
   from empty. Expect head stamped and all seven tables present.
2. Version-skipped: stamp `bac6462afbcb`, load sample rows, run
   `alembic upgrade head`. Expect `ingestion_failures` added and sample
   rows intact.
3. Re-run: `alembic upgrade head` twice in a row. Expect the second run to
   be a no-op with exit 0.
4. Downgrade round-trip: `alembic downgrade -1`, then `alembic upgrade
   head`. Expect head stamped again.
5. Negative: start the API against an empty Postgres WITHOUT running
   migrations. Record what serves today (gap 1 predicts: serves, unstamped).
   This is the case the future startup gate must turn into a refusal.
