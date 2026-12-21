#!/usr/bin/env python3
"""Invariant tests for docs/CLIENT_STORAGE_SYNC.md rules 2-5.

Pure-Python model of the dual-store contract (no browser, no IndexedDB,
no containers): a tiny TwoStore class stands in for (IndexedDB canonical
+ localStorage mirror), plus pure functions for the read-ids bound, the
sync-queue URL dedupe, and the retry cap.

Status: DRAFTED 2026-12-13, UNEXECUTED. The authoring cycle had no working
shell (`muse.powershell` fails with `windows_elevated setup_required`), so
not even `pytest --collect-only` has run. Do not tick the TODO.md P2
checkbox until this file passes AND the live browser pass in
docs/CLIENT_STORAGE_SYNC.md goes green.
"""

from __future__ import annotations

import json

MAX_READ = 500
MAX_RETRY = 5


class TwoStore:
    """Minimal (canonical, mirror) pair. Writes must touch both."""

    def __init__(self) -> None:
        self.canonical: dict = {}
        self.mirror: dict = {}

    def write_both(self, key: str, value) -> None:
        self.canonical[key] = value
        self.mirror[key] = value

    def read_paint_first(self, key: str):
        """Paint from mirror first; re-seed mirror from canonical if empty."""
        if self.mirror.get(key) not in (None, [], {}):
            return self.mirror[key], "mirror"
        val = self.canonical.get(key)
        if val is not None:
            self.mirror[key] = val
            return val, "reseeded"
        return None, "empty"


def load_read_ids(raw: str | None) -> list:
    """Fail-closed numeric-array parse with oldest-first 500 bound."""
    try:
        parsed = json.loads(raw) if raw else None
    except (ValueError, TypeError):
        return []
    if not isinstance(parsed, list):
        return []
    return [v for v in parsed if isinstance(v, int)][-MAX_READ:]


def reconcile_queue(queue: list, action: dict) -> list:
    """Dedupe offline-enqueued actions by payload URL (feed add path)."""
    url = (action.get("payload") or {}).get("url")
    if url:
        for existing in queue:
            if (existing.get("payload") or {}).get("url") == url:
                return queue
    return queue + [action]


def retry_or_drop(action: dict) -> str:
    """Per-action retry in place to 5 attempts, then drop."""
    if action.get("retry_count", 0) < MAX_RETRY:
        action["retry_count"] = action.get("retry_count", 0) + 1
        return "retry"
    return "drop"


def test_mutation_writes_both_stores():
    store = TwoStore()
    store.write_both("omnifeed_sources_cache", [{"id": 1}])
    assert store.canonical["omnifeed_sources_cache"] == [{"id": 1}]
    assert store.mirror["omnifeed_sources_cache"] == [{"id": 1}]


def test_empty_mirror_reseeds_from_canonical():
    store = TwoStore()
    store.canonical["q"] = [{"type": "add"}]
    val, source = store.read_paint_first("q")
    assert val == [{"type": "add"}] and source == "reseeded"
    assert store.mirror["q"] == [{"type": "add"}]


def test_corrupt_read_ids_degrade_to_empty():
    assert load_read_ids("not-json{") == []
    assert load_read_ids('{"poison": 1}') == []
    assert load_read_ids('["a", null, 3]') == [3]


def test_read_ids_bounded_oldest_first():
    ids = load_read_ids(json.dumps(list(range(600))))
    assert len(ids) == 500 and ids[0] == 100 and ids[-1] == 599


def test_queue_dedupes_same_url():
    q: list = []
    q = reconcile_queue(q, {"type": "add", "payload": {"url": "https://x/feed"}})
    q = reconcile_queue(q, {"type": "add", "payload": {"url": "https://x/feed"}})
    assert len(q) == 1
    q = reconcile_queue(q, {"type": "add", "payload": {"url": "https://y/feed"}})
    assert len(q) == 2


def test_retry_caps_at_five_then_drops():
    action: dict = {"type": "add", "retry_count": 0}
    for _ in range(5):
        assert retry_or_drop(action) == "retry"
    assert retry_or_drop(action) == "drop"


if __name__ == "__main__":
    import sys

    try:
        import pytest
    except ImportError:
        print("pytest not importable; cannot self-run")
        raise SystemExit(2)
    raise SystemExit(pytest.main([__file__, "-v"]))
