#!/usr/bin/env python3
"""Invariant tests for docs/VARIANT_HARNESS.md (parity P2 variant program).

Pure-Python model of the variant-harness contract (no DOM, no store,
stdlib only): fixed variant set with magazine default, unknown stored
ids fail closed to the default, fixed five-task benchmark catalog,
bounded telemetry store with oldest-first eviction, median comparison
for convergence, and the export record shape. Run with:

    pytest scripts/test_variant_harness.py -v

Status: DRAFTED 2026-12-14, UNEXECUTED (authoring cycle had no working
shell). Do not tick the ROADMAP P2 variant box until this file passes
AND the live verification pass in docs/VARIANT_HARNESS.md goes green.
"""

from __future__ import annotations

import json
import statistics


# Mirror of the VARIANTS catalog docs/VARIANT_HARNESS.md requires in
# frontend/src/lib/variantMode.ts. Magazine is the current shell, so it
# is the fail-closed default (same posture as displayMode -> parity).
VARIANTS = ["magazine", "three-pane", "focus-list"]
DEFAULT_VARIANT = "magazine"

# Fixed benchmark task catalog (T1..T5). Every variant must implement
# all five; a variant missing one is disqualified, not slower.
TASKS = ["mark-all-read", "folder-filter-open", "detail-round-trip",
         "unread-toggle-round-trip", "density-switch"]

STORAGE_CAP = 200


def read_variant(stored: str | None) -> str:
    """Fail-closed read of `omnifeed.variant`: unknown or missing values
    fall back to the default instead of leaving the shell variant-less
    (same contract as layoutMode.readOr)."""
    if stored in VARIANTS:
        return stored  # type: ignore[return-value]
    return DEFAULT_VARIANT


class TelemetryStore:
    """Minimal model of `omnifeed.variant_telemetry`: bounded local-only
    list, oldest-first eviction, fail-closed load."""

    def __init__(self) -> None:
        self.records: list[dict] = []

    def add(self, variant: str, task: str, ms: float, at: str) -> None:
        assert variant in VARIANTS, f"unknown variant: {variant}"
        assert task in TASKS, f"unknown task: {task}"
        self.records.append({"v": variant, "t": task, "ms": ms, "at": at})
        while len(self.records) > STORAGE_CAP:
            self.records.pop(0)

    @staticmethod
    def load(raw: str | None) -> list[dict]:
        try:
            data = json.loads(raw or "[]")
            return data if isinstance(data, list) else []
        except (ValueError, TypeError):
            return []


def median_for(records: list[dict], variant: str, task: str) -> float:
    """Convergence compares MEDIANS per (variant, task): means lie on
    triage tasks whose confirm() dialog injects outliers."""
    samples = [r["ms"] for r in records
               if r["v"] == variant and r["t"] == task]
    assert len(samples) >= 20, "convergence needs 20+ samples per pair"
    return statistics.median(samples)


def test_variant_set_is_fixed_three() -> None:
    assert VARIANTS == ["magazine", "three-pane", "focus-list"]
    assert DEFAULT_VARIANT == "magazine"


def test_unknown_stored_variant_fails_closed() -> None:
    assert read_variant(None) == "magazine"
    assert read_variant("grid-plus") == "magazine"
    assert read_variant("three-pane") == "three-pane"


def test_task_catalog_is_fixed_five() -> None:
    # Exact pin: every id maps to one doc task (T1..T5); a renamed or
    # added task must update docs/VARIANT_HARNESS.md alongside this list.
    assert TASKS == ["mark-all-read", "folder-filter-open",
                     "detail-round-trip", "unread-toggle-round-trip",
                     "density-switch"]


def test_store_evicts_oldest_first() -> None:
    store = TelemetryStore()
    for i in range(STORAGE_CAP + 5):
        store.add("magazine", "mark-all-read", float(i), "2026-12-14T00:00:00Z")
    assert len(store.records) == STORAGE_CAP
    assert store.records[0]["ms"] == 5.0


def test_corrupt_store_loads_empty() -> None:
    assert TelemetryStore.load(None) == []
    assert TelemetryStore.load("not json{{{") == []
    assert TelemetryStore.load('{"v": "magazine"}') == []


def test_export_record_shape() -> None:
    store = TelemetryStore()
    store.add("focus-list", "detail-round-trip", 412.5, "2026-12-14T00:00:00Z")
    rec = store.records[0]
    assert set(rec.keys()) == {"v", "t", "ms", "at"}
    json.dumps(store.records)  # export must serialize


def test_median_convergence_needs_twenty_samples() -> None:
    store = TelemetryStore()
    for i in range(20):
        store.add("three-pane", "detail-round-trip", 300.0 + i,
                  "2026-12-14T00:00:00Z")
    assert median_for(store.records, "three-pane", "detail-round-trip") == 309.5
    try:
        median_for(store.records, "magazine", "detail-round-trip")
    except AssertionError:
        return
    raise AssertionError("empty pair should not converge")


if __name__ == "__main__":
    import sys

    try:
        import pytest

        sys.exit(pytest.main([__file__, "-v"]))
    except ImportError:
        test_variant_set_is_fixed_three()
        test_unknown_stored_variant_fails_closed()
        test_task_catalog_is_fixed_five()
        test_store_evicts_oldest_first()
        test_corrupt_store_loads_empty()
        test_export_record_shape()
        test_median_convergence_needs_twenty_samples()
        print("all variant-harness invariants hold (pytest not installed)")
