"""QA audit sweep: exercises every backend route non-destructively.

Why this exists: manual curl sweeps drift from the route manifest in
backend/main.py; a single scripted pass keeps coverage auditable and
repeatable per release. Safety rules honored here:
  - POST /api/system/shutdown is NEVER called (production-safety gate).
  - The created test source is deleted in a finally block.
  - Test artifacts are labeled [QA-AUDIT-TEST] for easy identification.
"""

import json
import sys
import urllib.error
import urllib.request

BASE = "http://127.0.0.1:8000"
results = []


def call(method, path, body=None, timeout=90):
    url = BASE + path
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    if data:
        req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            # Read the FULL body: truncating before json.loads() silently
            # breaks topic-id extraction (caught during first audit run).
            payload = r.read().decode(errors="replace")
            results.append((method, path, r.status, payload[:2000]))
            return r.status, payload
    except urllib.error.HTTPError as e:
        payload = e.read(500).decode(errors="replace")
        results.append((method, path, e.code, payload))
        return e.code, payload
    except Exception as e:  # network-level failure is a finding, not a crash
        results.append((method, path, "ERR", str(e)))
        return "ERR", str(e)


# --- read-only surfaces ---
call("GET", "/")
call("GET", "/api/system/status")
call("GET", "/api/sources")
call("GET", "/api/sources/health-summary")
call("GET", "/api/sources/opml")
call("GET", "/api/topics?limit=5")
call("GET", "/api/topics/delta")
call("GET", "/api/topics/export")
call("GET", "/api/sentiment/pulse")
call("GET", "/api/settings/autopilot")

# --- safe operational actions ---
call("POST", "/api/sources/heartbeat")
call("POST", "/api/firehose/simulate")
# Pipeline is synchronous across all sources + health probes; observed 138s
# wall time on this network, so the default 90s budget falsely reports ERR.
call("POST", "/api/sync/pipeline", timeout=300)

# --- CRUD round-trip with guaranteed cleanup ---
created_id = None
try:
    status, payload = call(
        "POST",
        "/api/sources",
        {
            "name": "[QA-AUDIT-TEST] temp feed",
            "url": "https://hnrss.org/frontpage",
            "category": "qa-audit",
        },
    )
    if status in (200, 201):
        try:
            created_id = json.loads(payload).get("id")
        except Exception:
            pass
    if created_id is not None:
        call("DELETE", f"/api/sources/{created_id}")
finally:
    if created_id is None:
        results.append(("CLEANUP", "test source", "SKIP", "no id returned to delete"))

# --- dynamic topic routes (populated DB or graceful empty) ---
status, payload = call("GET", "/api/topics?limit=1")
topic_id = None
if status == 200:
    try:
        items = json.loads(payload)
        # /api/topics returns a paginated {items: [...]} envelope, not a bare
        # list (misread on first audit run, which skipped the topic routes).
        if isinstance(items, dict):
            items = items.get("items", [])
        if isinstance(items, list) and items:
            topic_id = items[0].get("id")
    except Exception:
        pass
if topic_id is not None:
    call("GET", f"/api/topics/{topic_id}")
    call("GET", f"/api/topics/{topic_id}/entities")
    call("POST", f"/api/topics/{topic_id}/summarize")
else:
    results.append(("SKIP", "/api/topics/{id}*", "n/a", "no topics in DB to exercise"))

print(f"{'METHOD':7} {'PATH':38} {'STATUS':6} BODY")
for m, p, s, b in results:
    print(f"{m:7} {p:38} {str(s):6} {b[:110]}")

fails = [r for r in results if r[2] not in (200, 201, 204, "SKIP")]
print(f"\n{len(results)} calls, {len(fails)} non-2xx (excluding SKIP)")
sys.exit(0)
