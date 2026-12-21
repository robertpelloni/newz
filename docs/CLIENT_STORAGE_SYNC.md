# Client storage sync rule (TODO P2 — single written rule)

Status: DRAFTED 2026-12-13 from file reads only, UNEXECUTED.
No shell was available in this cycle (`muse.powershell` fails with
`windows_elevated setup_required`), so nothing here is live-verified.
Tick the TODO.md P2 checkbox only after the invariant tests below pass
and a live reconnect/out-of-order pass goes green.

Ground facts (VERIFIED by read-back this cycle):

- `frontend/src/utils/offlineStore.ts`: IndexedDB `omnifeed_offline_db`
  (v4) holds topics, details, metrics (incl. `sync_queue` key), sources,
  bookmark notes, sync audit. All save/get helpers are fail-closed
  (`try/except`-equivalent `try/catch`, warn + empty return).
- `frontend/src/hooks/useSyncEngine.ts` `checkSyncQueue` (lines 89-101):
  localStorage `omnifeed_sync_queue` is read FIRST (synchronous, instant
  paint); IndexedDB re-seeds the mirror only when the mirror is empty.
  `replayOfflineQueue` is the ONE canonical replay path with per-action
  retry in place (stays queued with incremented `retry_count` to 5).
- `frontend/src/hooks/useFeedSources.ts` header (lines 10-19): writes touch
  BOTH caches (localStorage `omnifeed_sources_cache` + IndexedDB) because
  the read path prefers IndexedDB and falls back to localStorage only when
  IDB is empty. Status-only mirrors (ping/heartbeat) write localStorage
  alone and are marked reconstructible from `/api/sources`. Offline
  add/delete are ENQUEUED with `reconcileSyncQueue` dedupe by payload URL.
- `frontend/src/hooks/useOfflineVault.ts` header (lines 23-37): IndexedDB
  is canonical, localStorage is the best-effort mirror; every restore path
  (import) writes BOTH before reporting success. Export/import are
  fail-closed.
- `frontend/src/hooks/useReadState.ts` (lines 6-17, 43-56): read ids live
  in localStorage `omnifeed.read_ids` as a JSON number array bounded to
  the most recent 500 (oldest-first eviction). Corrupt/non-array entries
  degrade to "nothing read", never to a crash.
- `MEMORY.md` section 3: ~23 `catch (_) {}` sites in `page.tsx` are
  INTENTIONAL localStorage mirrors; the durable bookmark-annotation write
  and autopilot toggle must surface failures.

## The rule

1. React state is canonical within a session. IndexedDB is the durable
   canonical across restarts. localStorage is a best-effort synchronous
   mirror for instant paint — never the durable truth, except for the two
   local-only sets below that never reach the server by design.
2. Local-only by design (no accounts, never reconciled against the
   server): `omnifeed.read_ids` (bounded 500), `omnifeed_bookmarks` +
   `omnifeed_bookmark_annotations`, layout/theme/sidebar keys
   (`omnifeed.layout`, `omnifeed.theme`, `omnifeed.sidebar_tree_expanded`),
   audio keys. These degrade to empty/defaults on corrupt entries.
3. Shared/server-derived state (topics, sources, details, sync queue):
   every mutation writes BOTH IndexedDB and the localStorage mirror before
   reporting success. Status-only telemetry may write the mirror alone and
   is reconstructible from the API.
4. Read order: paint from the synchronous mirror first, then reconcile
   from IndexedDB (re-seed the mirror when it is empty). Never leave the
   two stores diverged after a mutation completes.
5. Offline mutations enqueue a `SyncQueueAction` and dedupe by payload URL
   (`reconcileSyncQueue`); replay is single-path with per-action retry to
   5 attempts so one flaky action cannot drop the queue.
6. Conflict posture: a locally queued mutation wins until its replay
   succeeds; a server refetch wins for unqueued topic/source rows. WS
   out-of-order events and reconnect-after-sleep MUST merge idempotently
   into React state (unverified path — needs the live pass).

## Invariant tests (new)

`scripts/test_client_storage_sync.py` models rules 2-5 in pure Python
(stdlib only, no browser/IDB): mirror-both-or-fail, corrupt-degrades,
read-ids bound, queue dedupe by URL, retry cap. UNEXECUTED (no shell).

## Live verification still required (needs a working shell)

- [ ] Run `pytest scripts/test_client_storage_sync.py -v` green.
- [ ] Live pass: WS out-of-order events, reconnect-after-sleep, and a
  local-mutation conflict each merge without loss or crash, with the
  audit store recording `conflict_resolved` where applicable.
- [ ] Tick the TODO.md P2 checkbox only after both boxes above pass.

## Appendix A — exact orders per feature (reconciled 2026-12-13 from source reads)

Read orders (paint first, durable second):

- Sources (`useFeedSources.ts` `refreshSources` lines 170-202): API ->
  `saveSourcesToIndexedDB` + LS mirror on success (`mirrorSources`
  lines 143-148); on failure IndexedDB first, localStorage
  `omnifeed_sources_cache` only when IDB is empty. Both live and cached
  paths enforce the Array.isArray trust boundary (lines 181, 188, 198).
- Sync queue (`useSyncEngine.ts` `checkSyncQueue` lines 89-101,
  `replayOfflineQueue` lines 115-121): localStorage
  `omnifeed_sync_queue` first (synchronous paint); IndexedDB re-seeds
  the mirror only when the mirror parses to empty.
- Bookmarks (`useBookmarks.ts` lines 52-103): localStorage
  `omnifeed_bookmarks` / `omnifeed_bookmark_annotations` first;
  IndexedDB re-seeds the mirror only when the mirror key is absent.
  Poisoned entries degrade to empty via the Array.isArray guard
  (ids lines 59-60) and the plain-object guard (annotations lines
  81-83). Outer catch falls back to pure IndexedDB reads.
- Read ids (`useReadState.ts` `loadRead` lines 43-56): localStorage
  `omnifeed.read_ids` only, numeric-array filter + oldest-first
  500-bound; corrupt degrades to empty. No IndexedDB copy by design.

Write orders (state first, mirror second, durable third):

- Sources mutations (`mirrorSources` lines 143-148, addFeed lines
  242-244, online-create lines 280-282, deleteFeed lines 343-345):
  React state -> localStorage mirror -> `saveSourcesToIndexedDB`.
  Status-only ping/heartbeat/ping-all (lines 309-418) write the LS
  mirror alone and are reconstructible from `/api/sources`.
- Bookmarks (`toggleBookmark` lines 107-127, batch paths lines
  135-167): state -> LS mirror -> `saveBookmarksToIndexedDB`
  best-effort. Exception: `handleSaveAnnotation` lines 184-195 awaits
  `saveBookmarkAnnotationToIndexedDB` and surfaces failure instead of
  claiming success (editor stays open for retry).
- Sync queue mutations (`useFeedSources.ts` lines 248-260, 290-301,
  347-354; `useSyncEngine.ts` lines 179-189): localStorage +
  `saveSyncQueueToIndexedDB` together before reporting success; replay
  drains via the single `replayOfflineQueue` path with per-action
  in-place retry to 5 (`retry_count`, `failed` at >= 5, lines 161-178).
  `reconcileSyncQueue` (`offlineStore.ts` lines 353-378) dedupes
  `sync_feeds` to one, `delete_feed` by `source_id`, `add_feed` by
  payload URL.
- Vault import (`offlineStore.ts` `importOfflineVault` lines 399-470):
  writes IndexedDB stores only (topics/details/bookmarks/sources/
  annotations/queue); it does NOT re-seed the LS mirrors, so the next
  read re-seeds from IDB per the orders above.

## Appendix B — delta and WebSocket specifics (reconciled from reads)

- Delta (`useSyncEngine.ts` `triggerIncrementalDeltaSync` lines
  223-292): `GET /api/topics/delta?limit=25&include_details=true`
  plus `category` only when not `All` plus `since` from localStorage
  `omnifeed_last_delta_sync`. Cursor (`server_time`) is stored on any
  `res.ok` (lines 242-244), even with zero topics; merge is delta-wins
  by id (delta rows first, then previous rows fill gaps, line 258-263)
  sliced to `pageSize`. Embedded `detail` payloads are deep pre-cached
  via `saveTopicDetailToIndexedDB` (lines 251-256). Failures record a
  `delta_sync/failed` audit entry and leave the cursor unmoved.
- WebSocket (`page.tsx` lines 541-687): `onopen` sends
  `request_snapshot` best-effort; `connected`/`telemetry_snapshot`
  update telemetry + sentiment and mirror `recent_topics` to IDB with
  no list prepend; `pipeline_completed` (lines 583-617) and
  `sync_completed`/`firehose_pulse` (lines 618-649) both prepend only
  when `page === 1 && activeCategory === "All"` with an empty search
  query (pipeline guard lines 601-604, sync/firehose guard line 635),
  dedupe by id, slice to `pageSize`, mirror to IDB, and record an
  audit entry; off-filter events update telemetry only. `onclose`
  uses 1s doubling backoff capped at 16s (lines 658-662); `onerror`
  closes to trigger the same backoff. Baseline `fetchSystemData`
  refetch every 15s (line 679). No sequence numbers or version vectors
  anywhere in the WS path — out-of-order application is last-writer-
  wins by arrival order.
- Staleness: no TTL on any IDB read (`getTopics`/`getSources` return
  whatever is cached); the only freshness signal is the delta cursor
  and the 60s cadence (`useSyncEngine.ts` lines 365-377).
- Cross-tab: no `storage` event listener and no `BroadcastChannel`
  anywhere under `frontend/src` (both searched with zero hits) — two
  tabs mutate independent mirrors and converge only through the
  server on the next fetch/delta.

## Appendix C — known gaps and status

1. FIXED (read-back VERIFIED): `useBookmarks` mount restore enforces
   the numeric-array guard (lines 56-61).
2. FIXED (read-back VERIFIED): annotations restore enforces the
   plain-object guard (lines 77-83).
3. FIXED-UNVERIFIED: `pipeline_completed` prepend carries the same
   All/unfiltered-first-page guard as sync/firehose (`page.tsx` lines
   601-604). Needs `tsc` + build + live WS pass (shell down).
4. OPEN: no cross-tab convergence (no listener/channel); concurrent
   tabs can diverge until each refetches. No code change in this
   cycle — recorded for the live pass.
5. FIXED-UNVERIFIED: `useTopicDetail.ts` mount/fallback restore enforces
   the `isTopicDetailLike` guard (plain object carrying a `topic`
   object, lines 75-79); poisoned `omnifeed_topic_detail_<id>` mirrors
   degrade to the IndexedDB fallback on both the non-OK path (lines
   104-109) and the offline path (lines 126-131). Needs `tsc` + build
   + live deep-dive pass (shell down).
6. FIXED-UNVERIFIED: `useTopicDetail.ts` live `res.ok` path now
   enforces the same `isTopicDetailLike` guard before setting state
   or mirroring; a failed shape check degrades to the LS/IDB cache
   fallback (same as the non-OK path). Needs `tsc` + build + live
   deep-dive (shell down).
7. FIXED-UNVERIFIED (2026-12-14): every `omnifeed_sync_queue`
   localStorage read now enforces an `Array.isArray` guard and degrades
   a poisoned mirror (valid JSON, wrong shape) to empty:
   `useSyncEngine.ts` badge seed + canonical replay, `useFeedSources.ts`
   offline-add / retry-add / offline-delete, `useSystemControls.ts`
   `queueOfflineSync` (previously unguarded with no outer try/catch, so
   a poisoned mirror threw to the caller), `useOfflineVault.ts` export
   fallback; vault import rejects a non-object top level fail-closed.
   Needs `tsc` + build + live offline-queue pass (shell down).

Extended invariant checklist for the shell-capable session (pure
logic, no browser needed beyond what `test_client_storage_sync.py`
already models): write-both-or-fail, corrupt-degrades, read-ids 500
bound, queue URL dedupe, retry cap at 5, delta cursor advances only
on success, WS off-filter events leave the list untouched.
