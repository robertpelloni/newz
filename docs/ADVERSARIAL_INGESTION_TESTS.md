# Adversarial ingestion failure tests (TODO P2)

Status: DRAFTED 2026-12-13 from file reads only, UNEXECUTED.
No shell was available in this cycle (`muse.powershell` fails with
`windows_elevated setup_required`), so nothing here is live-verified.
Tick the TODO.md P2 checkbox only after the invariant tests in
`scripts/test_ingestion_failures.py` pass AND the live fault-injection
pass in the last section goes green. (`scripts/test_adversarial_ingestion.py`
is a superseded single-skip pointer awaiting deletion at the next commit.)

Ground facts (all VERIFIED by read-back this cycle):

- `worker/tasks.py` lines 187-221 (`fetch_rss_feed`): non-200 status
  records one `http` dead-letter row with the status code (lines
  215-217); any exception records via `_error_class_for` (line 220).
  A completed fetch, even with zero items, calls
  `resolve_ingestion_failures(url)` (lines 212-214).
- `worker/tasks.py` lines 224-253 (`fetch_reddit_posts`): same shape.
  Non-200 records `http` (lines 248-249); exceptions recorded (line
  252); 200 calls resolve (line 246).
- `worker/tasks.py` lines 131-143 (`_error_class_for`): `ET.ParseError`
  maps to `parse`, `requests Timeout` to `timeout`, other
  `RequestException` to `fetch`, everything else to `error`. Parse is
  checked first because it arrives outside the requests family.
- `worker/tasks.py` lines 146-184 (`record_`/`resolve_`): both open
  their own short-lived session and swallow ALL DB exceptions. Failure
  recording can never break ingestion, but it can silently lose rows.
- `worker/tasks.py` lines 104-128 (`_parse_pubdate`): RFC822 with/without
  TZ, then ISO-8601 fallback; anything unparseable falls back to
  `utcnow()` (ingestion time), never a fetch failure.
- `worker/tasks.py` lines 269-299 (`cluster_and_persist`): dedup is a
  title-equality query (lines 284-286), then one commit PER ARTICLE
  (line 297) and per topic (line 338). No wrapping transaction.
- `backend/models.py` lines 40-48 (`Article`): NO external-ID column and
  NO unique constraint beyond the PK. Answer to the TODO parenthetical:
  unique constraints on external IDs do NOT exist; verify by reading
  the model. Dedup key is the human title string, not a feed GUID.
- `backend/models.py` lines 99-120 (`IngestionFailure`): append-only log
  keyed by source LABEL, resolved by source URL on next success.
- Timeout is a flat 10s on both fetchers; there is no retry, no
  backoff, and no `Retry-After` handling. HTTP 429 is just another
  `http` dead-letter row.

## The five adversaries

1. Dead feed (DNS death, 404, connection refused): must produce exactly
   one dead-letter row with class `fetch` (transport) or `http` plus the
   status, and must return an empty article list without raising.
2. Malformed XML (truncated feed, HTML error page with 200): `ET`
   raises `ParseError`, class must be `parse`, never `fetch`. A 200 with
   zero `<item>` nodes is ALIVE (resolve runs) even though it yields
   nothing; a parse exception is DEAD (record runs, resolve does not).
3. Rate limit (HTTP 429, with or without `Retry-After`): today recorded
   as plain `http` with status 429 and no retry. Test pins this current
   behavior; adding backoff is a lane decision, not part of this ticket.
4. DB disconnect mid-pipeline: per-article commits mean a kill after
   article N leaves N rows committed and the rest missing, with no
   rollback marker. The dead-letter writer itself swallows the same
   outage, so the failure may leave NO row. Tests pin the partial-commit
   shape so any future transaction wrapping must update them.
5. Clock-skew dedup: same story re-published with a shifted `pubDate`
   must still dedup (published_at is NOT part of the key), while two
   different stories with identical titles MUST still collide today
   (title-equality is exact after fetch-time strip). Tests pin both, so
   a future GUID/URL-keyed dedup must update them deliberately.

## Live fault-injection pass (UNEXECUTED)

Run each against a scratch SQLite database, all UNEXECUTED this cycle:

1. Point one test feed at an unroutable host: expect one row
   (`fetch` or `timeout`), empty articles, no raise.
2. Serve truncated XML with status 200: expect one `parse` row.
3. Serve an empty-but-valid feed with status 200: expect zero new rows
   and prior open rows for that URL resolved.
4. Serve HTTP 429 twice then 200: expect two `http`/429 rows, then
   resolve on the 200.
5. Kill the DB file handle mid-`cluster_and_persist` (or stop Postgres):
   record which article ids survived; confirm no rollback and no
   dead-letter row is guaranteed.
6. Re-ingest the same batch with all `pubDate` values shifted +24h:
   expect zero new articles (dedup by title), timeline order unchanged.

Companion: `scripts/test_ingestion_failures.py` (stdlib only, no
network, no DB). Promote gaps only by editing BOTH files together.
