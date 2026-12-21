"""SUPERSEDED pointer — not a test suite.

A same-cycle draft duplicated the canonical adversarial suite at
`scripts/test_ingestion_failures.py` (8 tests against the real
`worker/tasks.py` with stubbed boundaries). This file is kept as a
single skipped test only because this cycle has no delete capability
(no working shell); DELETE this file at the next commit and run the
canonical suite instead:

    pytest scripts/test_ingestion_failures.py -v
"""

import pytest


@pytest.mark.skip(
    reason="Superseded by scripts/test_ingestion_failures.py; "
    "delete this pointer file at the next commit."
)
def test_superseded_by_test_ingestion_failures():
    pass
