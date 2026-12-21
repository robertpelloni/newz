# Adversarial ingestion failure matrix (TODO P2)

Status: DRAFTED 2026-12-13 from file reads only, UNEXECUTED.
No shell was available in this cycle (`muse.powershell` fails with
`windows_elevated setup_required`), so nothing here is live-verified.
Tick the TODO.md P2 checkbox only after the invariant tests below pass
and the live fault-injection pass in the last section goes green.

Ground facts (all VERIFIED by read-back this cycle):

- `worker/tasks.py` lines 187-221 (`fetch_rss_feed`): `requests.get`
  with 10s timeout; status 200 parses `ET.fromstring(resp.content)` and
  takes up to `limit` `.//item` rows; any non-200 records a dead-letter
  row with class `http` and the status code, then returns `[]`; any
  exception records via `_error_class_for` and returns `[]`. A completed
  fetch (even empty) calls `resolve_ingestion_failures(url)`.
- `worker/tasks.py` lines 131-143 (`_error_class_for`): `ET.ParseError`
  maps to `parse`, `requests Timeout` to `timeout`, other
  `RequestException` to `fetch`, everything else to `error`. Ordering
  matters: parse is checked before the requests family.
- `worker/tasks.py` lines 104-128 (`_parse_pubdate`): RFC822 first via
  `parsedate_to_datetime` normalized to naive UTC, ISO-8601 fallback,
  final fallback `datetime.utcnow()`. A bad timestamp never fails a
  fetch; it only flattens timeline ordering.
- `worker/tasks.py` lines 282-286 (`cluster_and_persist` dedup): the
  ONLY duplicate guard is `Article.title == item title` skip. There is
  NO unique constraint on url or external id anywhere: `backend/models.py`
  lines 40-50 (`Article`) declares plain `String` url/title with an index
  on title only, and `backend/alembic/versions/bac6462afbcb_initial_schema.py`
  creates non-unique indexes. So the TODO parenthetical "unique
  constraints on external IDs already exist? verify" resolves to NO.
- `worker/tasks.py` lines 462-475 (pipeline fetch fan-out): per-feed
  thunks run in a `ThreadPoolExecutor`; a thunk-level crash is caught,
  dead-lettered via `_error_class_for`, and replaced with `([], typ)` so
  one bad custom URL cannot drop the other feeds. Persistence stays serial
  in plan order (lines 477-483) because Jaccard clustering is order
  dependent and sessions are not thread-safe.
- `worker/tasks.py` lines 146-166 / 169-184: both `record` and `resolve`
  open their own short-lived session and swallow ALL exceptions, so a DB
  disconnect during failure logging never breaks the fetch loop. The main
  `cluster_and_persist` path has NO such guard: a DB disconnect
  mid-persist propagates to the caller.
- `worker/tasks.py` lines 382-420 / 493-497: the social firehose builds
  timestamp-suffixed synthetic titles and is wrapped in its own try/except
  dead-lettered under the single label `Social Firehose`.

## Adversary matrix (expected behavior per current code)

1. Dead feed (DNS refused / connection error): `RequestException` ->
   class `fetch`, dead-letter row, return `[]`, other feeds unaffected.
2. Malformed XML (200 with garbage body): `ET.ParseError` -> class
   `parse`, dead-letter row, return `[]`, prior good rows untouched.
3. Rate limit (HTTP 429): non-200 path -> class `http`, status 429,
   dead-letter row, return `[]`. No backoff or retry today; the next
   autopilot cycle retries naturally.
4. DB disconnect mid-pipeline: fetch loop survives (record/resolve are
   swallow-all), but `cluster_and_persist` raises; the `finally: db.close()`
   in `run_pipeline_standalone` still runs. Partial inserts from earlier
   feeds in plan order REMAIN (no transaction across feeds).
5. Clock-skew dedup: same story re-published with a shifted `pubDate`
   but identical title is SKIPPED by the title check; same story with a
   retitled headline (even one word) is INSERTED as a new article and
   Jaccard-matched to the same topic with a second timeline marker
   (timeline dedup at lines 350-351 is by headline equality only).
6. Unparsable `pubDate`: falls back to ingestion time; fetch succeeds,
   timeline ordering for that article reflects arrival order, not event
   order.

## Known gaps (do not fix in this cycle)

- No DB-level uniqueness: two concurrent pipelines (or autopilot overlap
  before the v1.0.7 coalesce guard) can insert the same title twice; the
  title check is read-then-insert with no constraint to back it.
- Title-equality dedup is brittle: trivial retitles duplicate articles;
  URL-equality is never checked even though `url` is stored.
- 429/5xx have no backoff, and `resolve_ingestion_failures` treats one
  empty-but-200 fetch as "alive" even when the feed went permanently empty.
- Firehose synthetic titles embed `%H:%M:%S`, so every firehose cycle
  inserts new articles by construction (dedup can never hit).

## Invariant tests (new)

`scripts/test_ingestion_failures.py` (8 tests, created 2026-12-14) covers
rules 1-6 against the REAL `worker/tasks.py` (requests + recorders
stubbed; no network, no DB): 429 `http`/429, malformed-XML `parse`,
Timeout `timeout`, ConnectionError `fetch`, 200-success resolve,
`_error_class_for` mapping, pubdate fallback, title-dedup with the
no-UNIQUE-on-Article.url lock-in. Still UNEXECUTED (no working shell —
run `pytest scripts/test_ingestion_failures.py -v` when one works).
NOTE 2026-12-14: a same-day duplicate `scripts/test_adversarial_ingestion.py`
(pure-model of the same contracts) was retired to a superseded pointer
the same cycle it was drafted, after the canonical suite above was found;
delete that pointer file at the next commit.

## Live verification still required (needs a working shell)

- [ ] Run `pytest scripts/test_ingestion_failures.py -v` green.
- [ ] Fault-injection pass against a scratch backend: dead URL, local
  HTTP stub returning garbage XML, stub returning 429, DB stopped
  mid-persist, same-title resync, retitled resync. Confirm dead-letter
  rows (`GET /api/ingestion/failures`) show classes `fetch` / `parse` /
  `http` with the 429 status, and that one bad feed never drops the rest.
- [ ] Tick the TODO.md P2 checkbox only after both boxes above pass.
