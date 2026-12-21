"""Shell-free adversarial tests for worker/tasks.py ingestion (TODO P2).

TODO.md P2 "Adversarial ingestion failure tests" asks for dead feeds,
malformed XML, rate-limit responses, DB disconnect mid-pipeline, and
clock-skew dedup (plus verifying whether unique constraints on external
IDs exist). Live-network and live-DB legs need a working shell, so they
stay UNEXECUTED while `muse.powershell` is down. This file covers the
part that needs neither: the fetcher failure contracts, using pytest +
stdlib only with `requests.get` and the dead-letter recorders stubbed.
Run with:

    pytest scripts/test_ingestion_failures.py -v

Status: DRAFTED 2026-12-14, UNEXECUTED (authoring cycle had no working
shell). Do not tick the TODO.md P2 box until this file passes AND the
live legs (real 429/timeout feeds, DB disconnect mid-pipeline, clock
skew against sample data) go green.
"""

import datetime
import importlib.util
import os
import sys
import xml.etree.ElementTree as ET

import pytest

# worker/tasks.py opens with `from backend.database import SessionLocal`,
# so the project root must be importable. Plain `pytest scripts/...`
# puts scripts/ (not the root) on sys.path, which would make every
# load_tasks() call raise ImportError. The insert below is a no-op when
# the root is already present (e.g. `python -m pytest` from the root).
_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _ROOT not in sys.path:
    sys.path.insert(0, _ROOT)

TASKS = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    "..",
    "worker",
    "tasks.py",
)


def load_tasks():
    spec = importlib.util.spec_from_file_location("worker_tasks_adv", TASKS)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class Recorder:
    """Stand-in for the dead-letter record/resolve DB writers."""

    def __init__(self):
        self.recorded = []
        self.resolved = []

    def record(self, label, url, error_class, http_status, message):
        self.recorded.append(
            {
                "label": label,
                "url": url,
                "error_class": error_class,
                "http_status": http_status,
                "message": str(message),
            }
        )

    def resolve(self, url):
        self.resolved.append(url)


class FakeResponse:
    def __init__(self, status_code=200, content=b""):
        self.status_code = status_code
        self.content = content


GOOD_RSS = (
    b"<rss><channel>"
    b"<item><title>Adv Test Story</title>"
    b"<link>http://example.com/a</link>"
    b"<description>Body text here.</description>"
    b"<pubDate>Mon, 08 Dec 2026 12:00:00 GMT</pubDate>"
    b"</item></channel></rss>"
)


def install(mod, rec, getter):
    mod.requests.get = getter
    mod.record_ingestion_failure = rec.record
    mod.resolve_ingestion_failures = rec.resolve
    return rec


def test_rate_limit_429_records_http_with_status():
    mod = load_tasks()
    rec = Recorder()
    install(mod, rec, lambda *a, **k: FakeResponse(429, b""))
    out = mod.fetch_rss_feed("http://example.com/feed", label="Adv Feed")
    assert out == []
    assert len(rec.recorded) == 1
    row = rec.recorded[0]
    assert row["error_class"] == "http"
    assert row["http_status"] == 429
    assert row["url"] == "http://example.com/feed"
    assert rec.resolved == []


def test_malformed_xml_records_parse_class():
    mod = load_tasks()
    rec = Recorder()
    install(mod, rec, lambda *a, **k: FakeResponse(200, b"<rss><broken"))
    out = mod.fetch_rss_feed("http://example.com/feed", label="Adv Feed")
    assert out == []
    assert len(rec.recorded) == 1
    assert rec.recorded[0]["error_class"] == "parse"
    assert rec.recorded[0]["http_status"] is None


def test_timeout_records_timeout_class():
    mod = load_tasks()
    rec = Recorder()

    def raise_timeout(*a, **k):
        raise mod.requests.exceptions.Timeout("timed out")

    install(mod, rec, raise_timeout)
    out = mod.fetch_rss_feed("http://example.com/feed", label="Adv Feed")
    assert out == []
    assert len(rec.recorded) == 1
    assert rec.recorded[0]["error_class"] == "timeout"


def test_connection_error_records_fetch_class():
    mod = load_tasks()
    rec = Recorder()

    def raise_conn(*a, **k):
        raise mod.requests.exceptions.ConnectionError("dns fail")

    install(mod, rec, raise_conn)
    out = mod.fetch_rss_feed("http://example.com/feed", label="Adv Feed")
    assert out == []
    assert len(rec.recorded) == 1
    assert rec.recorded[0]["error_class"] == "fetch"


def test_success_resolves_and_records_nothing():
    mod = load_tasks()
    rec = Recorder()
    install(mod, rec, lambda *a, **k: FakeResponse(200, GOOD_RSS))
    out = mod.fetch_rss_feed("http://example.com/feed", label="Adv Feed")
    assert len(out) == 1
    assert out[0]["title"] == "Adv Test Story"
    assert rec.recorded == []
    assert rec.resolved == ["http://example.com/feed"]


def test_error_class_mapping():
    mod = load_tasks()
    assert mod._error_class_for(ET.ParseError("x")) == "parse"
    assert (
        mod._error_class_for(mod.requests.exceptions.Timeout("t"))
        == "timeout"
    )
    assert (
        mod._error_class_for(
            mod.requests.exceptions.ConnectionError("c")
        )
        == "fetch"
    )
    assert mod._error_class_for(ValueError("other")) == "error"


def test_pubdate_garbage_falls_back_to_now():
    mod = load_tasks()
    before = datetime.datetime.utcnow()
    parsed = mod._parse_pubdate("not a date at all")
    after = datetime.datetime.utcnow()
    assert before <= parsed <= after


def test_dedup_is_title_based_no_external_id_constraint():
    """Lock in the CURRENT contract so the TODO question stays answered.

    cluster_and_persist skips on `Article.title` equality, and
    backend/models.py defines no UNIQUE on Article.url (plain String,
    no unique=True, no UniqueConstraint). Clock-skewed reingests of the
    same URL with a retitled headline WILL insert a second row. If a
    future change adds a URL/external-ID unique constraint, update this
    test to assert it instead.
    """
    import ast

    with open(TASKS, "r", encoding="utf-8") as f:
        tree = ast.parse(f.read())
    cluster = next(
        n
        for n in tree.body
        if isinstance(n, ast.FunctionDef)
        and n.name == "cluster_and_persist"
    )
    assert "title" in ast.dump(cluster)
    models_py = os.path.join(
        os.path.dirname(os.path.abspath(__file__)),
        "..",
        "backend",
        "models.py",
    )
    with open(models_py, "r", encoding="utf-8") as f:
        models_src = f.read()
    assert "UniqueConstraint" not in models_src
    assert "unique=True" not in models_src
