from fastapi import FastAPI, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect, Request
from fastapi.responses import Response, JSONResponse
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import Optional, Set, Dict, Any
from datetime import datetime, timezone
import asyncio
import os
import signal
import json
import threading
import io
import csv

try:
    from backend import models, database, schemas
except ImportError:
    import models, database, schemas

from fastapi.middleware.cors import CORSMiddleware

def get_app_version() -> str:
    """Dynamically read version string from root VERSION.md."""
    try:
        root_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        version_path = os.path.join(root_dir, "VERSION.md")
        if os.path.exists(version_path):
            with open(version_path, "r", encoding="utf-8") as f:
                return f.read().strip()
    except Exception:
        pass
    return "0.5.2"

APP_VERSION = get_app_version()
app = FastAPI(title="Omnifeed API", version=APP_VERSION)

class ConnectionManager:
    """Manages active WebSocket connections for live feed streaming."""
    def __init__(self):
        self.active_connections: Set[WebSocket] = set()

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.add(websocket)

    def disconnect(self, websocket: WebSocket):
        self.active_connections.discard(websocket)

    async def broadcast(self, message: dict):
        dead_connections = set()
        for connection in self.active_connections:
            try:
                await connection.send_json(message)
            except Exception:
                dead_connections.add(connection)
        for dead in dead_connections:
            self.active_connections.discard(dead)

manager = ConnectionManager()

# CORS is restricted to known app surfaces (local dashboard + Tauri shells) with
# an env override for deployments. The previous `allow_origins=["*"]` combined
# with allow_credentials let any website drive this API with cookies attached.
# OMNIFEED_ALLOWED_ORIGINS accepts a comma-separated list to extend at deploy time.
_DEFAULT_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "tauri://localhost",
    "http://tauri.localhost",
]
_allowed_origins = [
    o.strip() for o in os.environ.get("OMNIFEED_ALLOWED_ORIGINS", "").split(",") if o.strip()
] or _DEFAULT_ORIGINS

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize tables
models.Base.metadata.create_all(bind=database.engine)

# Dependency
def get_db():
    db = database.SessionLocal()
    try:
        yield db
    finally:
        db.close()

def get_live_telemetry_snapshot(db: Session) -> dict:
    """Helper to extract lightweight current system telemetry and recent topic deltas."""
    art_count = db.query(models.Article).count()
    top_count = db.query(models.Topic).count()
    disc_count = db.query(models.Discussion).count()

    # Calculate quick sentiment
    sentiments = db.query(models.Sentiment).order_by(models.Sentiment.id.desc()).limit(50).all()
    scores = [s.overall_score for s in sentiments if s.overall_score is not None]
    avg_score = round(sum(scores) / len(scores), 2) if scores else 0.0

    # Get 5 most recent topics
    recent_topics = db.query(models.Topic).order_by(models.Topic.last_updated.desc()).limit(5).all()
    recent_items = []
    for t in recent_topics:
        count = db.query(models.ArticleTopic).filter(models.ArticleTopic.topic_id == t.id).count()
        latest_sentiment = db.query(models.Sentiment).filter(models.Sentiment.topic_id == t.id).order_by(models.Sentiment.id.desc()).first()
        controversy = 0.0
        sentiment = 0.0
        if latest_sentiment and latest_sentiment.breakdown_json:
            controversy = latest_sentiment.breakdown_json.get("controversy", 0.0)
            sentiment = latest_sentiment.overall_score or 0.0
        recent_items.append({
            "id": t.id,
            "title": t.title,
            "summary": t.summary,
            "category": t.category,
            "first_seen": t.first_seen.isoformat() if t.first_seen else None,
            "last_updated": t.last_updated.isoformat() if t.last_updated else None,
            "article_count": count,
            "controversy_score": round(controversy, 2),
            "sentiment_score": round(sentiment, 2),
            "is_breaking": (controversy >= 0.4 or count >= 15),
        })

    return {
        "counts": {
            "articles": art_count,
            "topics": top_count,
            "discussions": disc_count
        },
        "overall_sentiment": avg_score,
        "recent_topics": recent_items
    }

@app.get("/")
def read_root():
    return {"message": "Welcome to Omnifeed API", "version": get_app_version()}

@app.websocket("/api/ws/feed")
async def websocket_feed_endpoint(websocket: WebSocket, db: Session = Depends(get_db)):
    """Real-time streaming channel for new topics, feed updates, and live alerts."""
    await manager.connect(websocket)
    try:
        # Send initial handshake confirmation along with immediate telemetry snapshot
        snapshot = get_live_telemetry_snapshot(db)
        await websocket.send_json({
            "event": "connected",
            "message": "Omnifeed live stream active",
            "telemetry": snapshot["counts"],
            "overall_sentiment": snapshot["overall_sentiment"],
            "recent_topics": snapshot["recent_topics"]
        })
        while True:
            # Keep connection alive and accept incoming pings, actions, or telemetry requests
            raw_data = await websocket.receive_text()
            if raw_data == "ping":
                await websocket.send_json({"event": "pong"})
            else:
                try:
                    payload = json.loads(raw_data)
                    action = payload.get("action")
                    if action == "request_snapshot":
                        curr_snapshot = get_live_telemetry_snapshot(db)
                        await websocket.send_json({
                            "event": "telemetry_snapshot",
                            "telemetry": curr_snapshot["counts"],
                            "overall_sentiment": curr_snapshot["overall_sentiment"],
                            "recent_topics": curr_snapshot["recent_topics"]
                        })
                except Exception:
                    # Ignore non-json raw text frames
                    pass
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception:
        manager.disconnect(websocket)

@app.get("/api/system/status")
def get_system_status(db: Session = Depends(get_db)):
    """System health check & telemetry."""
    article_count = db.query(models.Article).count()
    topic_count = db.query(models.Topic).count()
    discussion_count = db.query(models.Discussion).count()

    return {
        "status": "healthy",
        "version": get_app_version(),
        "database": "connected",
        "counts": {
            "articles": article_count,
            "topics": topic_count,
            "discussions": discussion_count
        }
    }

@app.get("/api/sources")
def get_sources(db: Session = Depends(get_db)):
    """List all registered news and social feed sources."""
    sources = db.query(models.Source).all()
    if not sources:
        # Seed and return default catalogue if empty.
        # 2026-12-08 QA audit: the original HN URL pointed at Firebase's JSON API
        # (the RSS parser chokes on it) and rss.msn.com no longer resolves at all,
        # so both were replaced with real RSS endpoints (Fox per VISION.md wires).
        defaults = [
            {"name": "Google News", "type": "mainstream", "url": "https://news.google.com/rss"},
            {"name": "Yahoo News", "type": "mainstream", "url": "https://news.yahoo.com/rss"},
            {"name": "Hacker News", "type": "aggregator", "url": "https://hnrss.org/frontpage"},
            {"name": "Reddit (r/news, r/tech)", "type": "social", "url": "https://reddit.com/r/news/.json"},
            {"name": "Fox News", "type": "mainstream", "url": "https://feeds.foxnews.com/foxnews/latest"},
        ]
        created = []
        for d in defaults:
            s = models.Source(name=d["name"], type=d["type"], url=d["url"])
            db.add(s)
            created.append(s)
        try:
            db.commit()
            for s in created:
                db.refresh(s)
            return [{"id": s.id, "name": s.name, "type": s.type, "url": s.url, "active": True} for s in created]
        except Exception:
            db.rollback()
            return [{"id": i + 1, "name": d["name"], "type": d["type"], "url": d["url"], "active": True} for i, d in enumerate(defaults)]

    result = []
    for s in sources:
        art_count = db.query(models.Article).filter(models.Article.source_id == s.id).count()
        result.append({
            "id": s.id,
            "name": s.name,
            "type": s.type,
            "url": s.url,
            "active": True,
            "article_count": art_count
        })
    return result

@app.post("/api/sources", response_model=schemas.SourceResponse)
def create_source(source_in: schemas.SourceCreate, db: Session = Depends(get_db)):
    """Register a new custom RSS/Atom feed source."""
    if not source_in.name.strip() or not source_in.url.strip():
        raise HTTPException(status_code=400, detail="Name and URL are required.")

    # Subscription-time validation (added 2026-12-08 QA audit): the RSS parser
    # only understands http(s) fetches, so reject other schemes up front instead
    # of letting every ingestion cycle log parse errors for them.
    from urllib.parse import urlparse
    parsed = urlparse(source_in.url.strip())
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise HTTPException(status_code=400, detail="URL must be a valid http:// or https:// feed address.")

    # Check for existing feed with same URL
    existing = db.query(models.Source).filter(models.Source.url == source_in.url.strip()).first()
    if existing:
        art_count = db.query(models.Article).filter(models.Article.source_id == existing.id).count()
        return {
            "id": existing.id,
            "name": existing.name,
            "type": existing.type,
            "url": existing.url,
            "active": True,
            "article_count": art_count
        }

    new_source = models.Source(
        name=source_in.name.strip(),
        type=source_in.type.strip() if source_in.type else "rss",
        url=source_in.url.strip()
    )
    db.add(new_source)
    db.commit()
    db.refresh(new_source)
    return {
        "id": new_source.id,
        "name": new_source.name,
        "type": new_source.type,
        "url": new_source.url,
        "active": True,
        "article_count": 0
    }

@app.delete("/api/sources/{source_id}")
def delete_source(source_id: int, db: Session = Depends(get_db)):
    """Remove a registered feed source."""
    source = db.query(models.Source).filter(models.Source.id == source_id).first()
    if not source:
        raise HTTPException(status_code=404, detail="Feed source not found.")
    db.delete(source)
    db.commit()
    return {"status": "success", "message": f"Source {source_id} removed successfully."}

def probe_single_source(source: models.Source) -> dict:
    import time
    import urllib.request
    # Non-HTTP transports (firehose listeners like Bluesky Jetstream / Mastodon
    # streams) legitimately have no pollable URL. Reported as "idle" and kept out
    # of reachability math so they stop dragging the fleet uptime down.
    if not (source.url or "").strip():
        return {
            "id": source.id,
            "name": source.name,
            "url": source.url or "",
            "status": "idle",
            "latency_ms": 0.0,
            "http_code": None
        }
    # Bind once: narrows the Optional column type for the type checker and
    # guarantees every probe/latency record below uses the same trimmed URL.
    url = (source.url or "").strip()
    start_time = time.time()
    try:
        req = urllib.request.Request(
            url,
            headers={"User-Agent": "Omnifeed-HealthCheck/1.0"}
        )
        # 10s budget matches fetch_rss_feed's ingestion timeout: the old 4s
        # window marked slow-but-alive feeds unreachable (2026-12-08: HN/Reddit
        # probed at 4-8s under load and were falsely flagged).
        with urllib.request.urlopen(req, timeout=10.0) as resp:
            status_code = resp.getcode()
            latency = (time.time() - start_time) * 1000.0
            return {
                "id": source.id,
                "name": source.name,
                "url": source.url,
                "status": "healthy" if status_code < 400 else "degraded",
                "latency_ms": round(latency, 1),
                "http_code": status_code
            }
    except Exception:
        latency = (time.time() - start_time) * 1000.0
        return {
            "id": source.id,
            "name": source.name,
            "url": source.url,
            "status": "unreachable",
            "latency_ms": round(latency, 1),
            "http_code": None
        }

@app.post("/api/sources/{source_id}/ping", response_model=schemas.SourcePingResponse)
def ping_source(source_id: int, db: Session = Depends(get_db)):
    """Probe feed source health and measure response latency."""
    source = db.query(models.Source).filter(models.Source.id == source_id).first()
    if not source:
        raise HTTPException(status_code=404, detail="Feed source not found.")
    return probe_single_source(source)

@app.post("/api/sources/ping-all", response_model=list[schemas.SourcePingResponse])
def ping_all_sources(db: Session = Depends(get_db)):
    """Probe health and measure response latency across all registered feed sources concurrently."""
    import concurrent.futures
    sources = db.query(models.Source).all()
    if not sources:
        return []

    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=min(len(sources), 8)) as executor:
        future_to_source = {executor.submit(probe_single_source, s): s for s in sources}
        for future in concurrent.futures.as_completed(future_to_source):
            try:
                results.append(future.result())
            except Exception:
                s = future_to_source[future]
                results.append({
                    "id": s.id,
                    "name": s.name,
                    "url": s.url,
                    "status": "unreachable",
                    "latency_ms": 0.0,
                    "http_code": None
                })
    return sorted(results, key=lambda x: x["id"])

@app.get("/api/ingestion/failures", response_model=schemas.IngestionFailuresResponse)
def get_ingestion_failures(limit: int = 50, include_resolved: bool = False, db: Session = Depends(get_db)):
    """Dead-letter feed for ingestion (v1.0.31): recent per-source fetch/parse
    failures with enough detail (class, HTTP status, message, timestamp) to
    answer "why has this feed gone stale?" without reading server logs.

    Open (unresolved) rows are the default view; a later successful fetch of
    the same source marks rows resolved so the list shows CURRENT problems.
    `include_resolved=true` returns the recent history instead, newest first.
    Dict-shape responses match get_sources_health_summary's style."""
    total_open = db.query(models.IngestionFailure).filter(
        models.IngestionFailure.resolved_at.is_(None)
    ).count()
    q = db.query(models.IngestionFailure)
    if not include_resolved:
        q = q.filter(models.IngestionFailure.resolved_at.is_(None))
    rows = q.order_by(models.IngestionFailure.created_at.desc()).limit(
        max(1, min(limit, 200))
    ).all()
    return {
        "total_open": total_open,
        "failures": [
            {
                "id": r.id,
                "source_label": r.source_label,
                "source_url": r.source_url,
                "error_class": r.error_class,
                "http_status": r.http_status,
                "message": r.message,
                "created_at": r.created_at,
                "resolved_at": r.resolved_at,
            }
            for r in rows
        ],
    }

@app.get("/api/sources/health-summary", response_model=schemas.SourceHealthSummaryResponse)
def get_sources_health_summary(db: Session = Depends(get_db)):
    """Aggregate real-time reachability, latency diagnostics, and uptime statistics across all registered feed sources."""
    import concurrent.futures
    from datetime import datetime, timezone

    sources = db.query(models.Source).all()
    if not sources:
        return {
            "total_sources": 0,
            "healthy_count": 0,
            "degraded_count": 0,
            "unreachable_count": 0,
            "uptime_percentage": 100.0,
            "average_latency_ms": 0.0,
            "probed_at": datetime.now(timezone.utc),
            "sources": []
        }

    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=min(len(sources), 8)) as executor:
        future_to_source = {executor.submit(probe_single_source, s): s for s in sources}
        for future in concurrent.futures.as_completed(future_to_source):
            try:
                results.append(future.result())
            except Exception:
                s = future_to_source[future]
                results.append({
                    "id": s.id,
                    "name": s.name,
                    "url": s.url,
                    "status": "unreachable",
                    "latency_ms": 0.0,
                    "http_code": None
                })

    sorted_results = sorted(results, key=lambda x: x["id"])
    healthy_count = sum(1 for r in sorted_results if r["status"] == "healthy")
    degraded_count = sum(1 for r in sorted_results if r["status"] == "degraded")
    unreachable_count = sum(1 for r in sorted_results if r["status"] == "unreachable")
    idle_count = sum(1 for r in sorted_results if r["status"] == "idle")

    # Uptime is computed over HTTP-pollable sources only: idle firehose listeners
    # have no URL to probe, so counting them as failures understates health.
    # total_sources still reports the full registry to keep the API contract
    # (total_sources == len(sources)); pollable_sources exposes the denominator.
    total = len(sorted_results)
    pollable = total - idle_count
    uptime_pct = round(((healthy_count + (0.5 * degraded_count)) / pollable) * 100.0, 1) if pollable > 0 else 100.0

    valid_latencies = [r["latency_ms"] for r in sorted_results if r["latency_ms"] > 0]
    avg_latency = round(sum(valid_latencies) / len(valid_latencies), 1) if valid_latencies else 0.0

    return {
        "total_sources": total,
        "pollable_sources": pollable,
        "healthy_count": healthy_count,
        "degraded_count": degraded_count,
        "unreachable_count": unreachable_count,
        "idle_count": idle_count,
        "uptime_percentage": uptime_pct,
        "average_latency_ms": avg_latency,
        "probed_at": datetime.now(timezone.utc),
        "sources": sorted_results
    }


@app.post("/api/sources/heartbeat", response_model=schemas.SourceHealthSummaryResponse)
def trigger_sources_heartbeat(db: Session = Depends(get_db)):
    """Trigger a concurrent health heartbeat probe across all registered feed sources and return fresh diagnostic telemetry."""
    return get_sources_health_summary(db=db)


@app.get("/api/sources/opml")
def export_sources_opml(db: Session = Depends(get_db)):
    """Export all registered RSS and Atom feed subscriptions as a standard OPML 2.0 XML document."""
    import xml.etree.ElementTree as ET
    from datetime import datetime, timezone

    sources = db.query(models.Source).all()

    opml = ET.Element("opml", version="2.0")
    head = ET.SubElement(opml, "head")
    title = ET.SubElement(head, "title")
    title.text = "OmniFeed Subscriptions"
    date_created = ET.SubElement(head, "dateCreated")
    date_created.text = datetime.now(timezone.utc).strftime("%a, %d %b %Y %H:%M:%S GMT")
    docs = ET.SubElement(head, "docs")
    docs.text = "http://opml.org/spec2.opml"

    body = ET.SubElement(opml, "body")
    outlines_group = ET.SubElement(body, "outline", text="Feeds", title="Feeds")

    for s in sources:
        outline_attrs = {
            "text": s.name or "Untitled Feed",
            "title": s.name or "Untitled Feed",
            "type": "rss" if s.type in ("rss", "mainstream", "aggregator") else s.type,
            "xmlUrl": s.url,
            "htmlUrl": s.url
        }
        ET.SubElement(outlines_group, "outline", **outline_attrs)

    xml_declaration = '<?xml version="1.0" encoding="UTF-8"?>\n'
    xml_content = xml_declaration + ET.tostring(opml, encoding="utf-8").decode("utf-8")
    return Response(content=xml_content, media_type="application/xml; charset=utf-8", headers={
        "Content-Disposition": "attachment; filename=omnifeed-subscriptions.opml"
    })


@app.post("/api/sources/opml", response_model=schemas.OPMLImportResponse)
async def import_sources_opml(request: Request, db: Session = Depends(get_db)):
    """Import and register RSS/Atom feed subscriptions from an uploaded OPML document."""
    import xml.etree.ElementTree as ET

    content_type = request.headers.get("content-type", "")
    body_bytes = await request.body()
    xml_str = ""

    if "application/json" in content_type:
        try:
            data = json.loads(body_bytes.decode("utf-8"))
            xml_str = data.get("opml", "") or data.get("xml", "") or data.get("content", "")
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid JSON payload.")
    else:
        xml_str = body_bytes.decode("utf-8", errors="replace")

    if not xml_str.strip():
        raise HTTPException(status_code=400, detail="Empty OPML content provided.")

    try:
        root = ET.fromstring(xml_str.strip())
    except ET.ParseError as e:
        raise HTTPException(status_code=400, detail=f"Failed to parse OPML XML: {str(e)}")

    imported_items = []
    imported_count = 0
    existing_count = 0

    for outline in root.findall(".//outline"):
        xml_url = outline.get("xmlUrl") or outline.get("url")
        if not xml_url:
            continue

        xml_url = xml_url.strip()
        feed_name = outline.get("title") or outline.get("text") or outline.get("name") or xml_url
        feed_type = outline.get("type", "rss").strip().lower()
        if feed_type not in ["rss", "atom", "mainstream", "aggregator", "social"]:
            feed_type = "rss"

        existing = db.query(models.Source).filter(models.Source.url == xml_url).first()
        if existing:
            existing_count += 1
            imported_items.append({
                "name": existing.name,
                "url": existing.url,
                "type": existing.type,
                "status": "existing"
            })
        else:
            try:
                new_s = models.Source(
                    name=feed_name.strip(),
                    type=feed_type,
                    url=xml_url
                )
                db.add(new_s)
                db.commit()
                db.refresh(new_s)
                imported_count += 1
                imported_items.append({
                    "name": new_s.name,
                    "url": new_s.url,
                    "type": new_s.type,
                    "status": "created"
                })
            except Exception:
                db.rollback()
                imported_items.append({
                    "name": feed_name.strip(),
                    "url": xml_url,
                    "type": feed_type,
                    "status": "failed"
                })

    return {
        "imported_count": imported_count,
        "existing_count": existing_count,
        "total_found": len(imported_items),
        "sources": imported_items
    }


@app.get("/api/topics/delta", response_model=schemas.TopicDeltaResponse)
def get_topics_delta(
    since: Optional[str] = Query(None, description="ISO 8601 timestamp to retrieve topics updated strictly after"),
    category: Optional[str] = Query(None, description="Optional category filter (e.g. Technology, Politics)"),
    include_details: bool = Query(False, description="Whether to include full narrative timeline and article metadata for immediate offline caching"),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db)
):
    """Retrieve incremental topic updates modified or created after a specified timestamp for low-bandwidth delta syncing."""
    from datetime import datetime, timezone

    since_dt = None
    if since:
        try:
            # Handle potential trailing Z or ISO formats
            clean_since = since.replace("Z", "+00:00")
            since_dt = datetime.fromisoformat(clean_since)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid ISO timestamp format for 'since'. Expected format: YYYY-MM-DDTHH:MM:SSZ")

    query = db.query(models.Topic)
    if since_dt:
        query = query.filter(models.Topic.last_updated > since_dt)
    if category and category.lower() != "all":
        query = query.filter(models.Topic.category.ilike(category))

    topics = query.order_by(models.Topic.last_updated.desc()).limit(limit).all()

    results = []
    for t in topics:
        article_topics = db.query(models.ArticleTopic).filter(models.ArticleTopic.topic_id == t.id).all()
        article_count = len(article_topics)
        latest_sentiment = db.query(models.Sentiment).filter(models.Sentiment.topic_id == t.id).order_by(models.Sentiment.id.desc()).first()
        controversy_score = 0.0
        sentiment_score = 0.0
        if latest_sentiment and latest_sentiment.breakdown_json:
            controversy_score = latest_sentiment.breakdown_json.get("controversy", 0.0)
            sentiment_score = latest_sentiment.overall_score or 0.0

        topic_entry: Dict[str, Any] = {
            "id": t.id,
            "title": t.title,
            "summary": t.summary,
            "category": t.category,
            "first_seen": t.first_seen.isoformat() if t.first_seen else None,
            "last_updated": t.last_updated.isoformat() if t.last_updated else None,
            "article_count": article_count,
            "controversy_score": round(controversy_score, 2),
            "sentiment_score": round(sentiment_score, 2),
            "is_breaking": (controversy_score >= 0.4 or article_count >= 15),
        }

        if include_details:
            # Embed correlated articles, timeline events, and entity markers
            article_ids = [at.article_id for at in article_topics]
            articles = db.query(models.Article).filter(models.Article.id.in_(article_ids)).all() if article_ids else []
            articles_payload = [
                {
                    "id": a.id,
                    "title": a.title,
                    "url": a.url,
                    "published_at": a.published_at.isoformat() if a.published_at else None,
                    "excerpt": (a.raw_content[:250] + "...") if a.raw_content and len(a.raw_content) > 250 else (a.raw_content or ""),
                }
                for a in articles[:10]
            ]
            topic_entry["detail"] = {
                "id": t.id,
                "title": t.title,
                "summary": t.summary,
                "category": t.category,
                "first_seen": t.first_seen.isoformat() if t.first_seen else None,
                "last_updated": t.last_updated.isoformat() if t.last_updated else None,
                "timeline": t.timeline_json or [],
                "entities": t.entities_json or [],
                "articles": articles_payload,
                "sentiments": [
                    {
                        "overall_score": latest_sentiment.overall_score,
                        "breakdown_json": latest_sentiment.breakdown_json,
                    }
                ] if latest_sentiment else [],
            }

        results.append(topic_entry)

    return {
        "server_time": datetime.now(timezone.utc),
        "since": since_dt,
        "topics_count": len(results),
        "topics": results
    }

@app.get("/api/topics")
def get_topics(
    page: int = Query(1, ge=1),
    page_size: int = Query(12, ge=1, le=100),
    category: Optional[str] = None,
    source_id: Optional[int] = Query(None, ge=1),
    exclude_read_ids: Optional[str] = Query(None, description="Comma-separated topic ids the client marked read; excludes them from unread facet counts only"),
    q: Optional[str] = None,
    sort_by: str = Query("latest", pattern="^(latest|articles|controversy|sentiment)$"),
    group_by: str = Query("none", pattern="^(none|category|source)$"),
    db: Session = Depends(get_db)
):
    """Retrieve paginated topics with search, category filtering, and multi-criteria sorting."""
    query = db.query(models.Topic)
    if category and category.lower() != "all":
        query = query.filter(models.Topic.category.ilike(f"%{category}%"))
    if source_id is not None:
        # v1.0.34: per-feed filter (parity sidebar). Keep topics that have at
        # least one article from this source - a semi-join on the topic id so
        # the row grain stays one-per-topic (no DISTINCT needed, counts exact).
        topic_ids = db.query(models.ArticleTopic.topic_id).join(
            models.Article, models.Article.id == models.ArticleTopic.article_id
        ).filter(models.Article.source_id == source_id)
        query = query.filter(models.Topic.id.in_(topic_ids))
    if q:
        search_term = f"%{q.strip()}%"
        # Join correlated articles to enable deep textual search across full source reports
        query = query.outerjoin(models.ArticleTopic, models.Topic.id == models.ArticleTopic.topic_id)\
                     .outerjoin(models.Article, models.ArticleTopic.article_id == models.Article.id)\
                     .filter(
                         models.Topic.title.ilike(search_term) |
                         models.Topic.summary.ilike(search_term) |
                         models.Article.title.ilike(search_term) |
                         models.Article.raw_content.ilike(search_term)
                     ).distinct()

    total = query.count()
    topics = query.all()

    # Pre-build topic items with article count and sentiment attributes for accurate multi-criteria sorting
    items = []
    for t in topics:
        article_count = db.query(models.ArticleTopic).filter(models.ArticleTopic.topic_id == t.id).count()
        latest_sentiment = db.query(models.Sentiment).filter(models.Sentiment.topic_id == t.id).order_by(models.Sentiment.id.desc()).first()
        controversy_score = 0.0
        sentiment_score = 0.0
        if latest_sentiment and latest_sentiment.breakdown_json:
            controversy_score = latest_sentiment.breakdown_json.get("controversy", 0.0)
            sentiment_score = latest_sentiment.overall_score or 0.0

        # Primary source for grouping: first correlated article's source name.
        # WHY here and not in the sort branch: group_by=source needs a stable
        # per-topic key, and the topics endpoint returns plain dicts (no
        # response_model stripping), so this additive key cannot break older
        # clients that ignore unknown fields. Falls back to "Unknown".
        primary_source = "Unknown"
        try:
            first_link = (
                db.query(models.ArticleTopic)
                .filter(models.ArticleTopic.topic_id == t.id)
                .order_by(models.ArticleTopic.article_id.asc())
                .first()
            )
            if first_link is not None and first_link.article_id is not None:
                first_article = db.query(models.Article).filter(models.Article.id == first_link.article_id).first()
                if first_article is not None:
                    if first_article.source is not None and first_article.source.name:
                        primary_source = first_article.source.name
                    elif first_article.source_id is not None:
                        src = db.query(models.Source).filter(models.Source.id == first_article.source_id).first()
                        if src is not None and src.name:
                            primary_source = src.name
        except Exception:
            # Grouping must never break the topics list; degrade to Unknown.
            primary_source = "Unknown"

        items.append({
            "id": t.id,
            "title": t.title,
            "summary": t.summary,
            "category": t.category,
            "primary_source": primary_source,
            "first_seen": t.first_seen.isoformat() if t.first_seen else None,
            "last_updated": t.last_updated.isoformat() if t.last_updated else None,
            "article_count": article_count,
            "controversy_score": round(controversy_score, 2),
            "sentiment_score": round(sentiment_score, 2),
            "is_breaking": (controversy_score >= 0.4 or article_count >= 15),
        })

    # Sort items according to requested sort_by criterion
    if sort_by == "articles":
        items.sort(key=lambda x: (x["article_count"], x["last_updated"] or ""), reverse=True)
    elif sort_by == "controversy":
        items.sort(key=lambda x: (x["controversy_score"], x["article_count"]), reverse=True)
    elif sort_by == "sentiment":
        items.sort(key=lambda x: abs(x["sentiment_score"]), reverse=True)
    else:  # "latest" default
        items.sort(key=lambda x: x["last_updated"] or "", reverse=True)

    # Grouping (parity: Inoreader grouping): stable second sort by group key so
    # the within-group order stays exactly the requested sort order. Python's
    # sort is stable, so this never reorders peers — it only clusters groups.
    # group_by=none is byte-identical (no second sort, same slicing below).
    if group_by == "category":
        items.sort(key=lambda x: ((x["category"] or "General").strip() or "General").lower())
    elif group_by == "source":
        items.sort(key=lambda x: (x.get("primary_source") or "Unknown").lower())

    skip = (page - 1) * page_size
    paginated_items = items[skip:skip + page_size]
    total_pages = max(1, (total + page_size - 1) // page_size)

    # v1.0.33: global per-category facet counts for the parity sidebar's
    # folder rail. Computed over the UNFILTERED table (and deliberately not
    # derived from `items`) so the rail always shows true totals - Feedly and
    # Inoreader show folder TOTALS even while a filter or pagination is
    # active. One cheap GROUP BY; the sidebar prefers this over page-derived
    # counts and falls back to them offline.
    facet_rows = (
        db.query(models.Topic.category, func.count(models.Topic.id))
        .group_by(models.Topic.category)
        .all()
    )
    category_counts = {(c or "General").strip() or "General": n for c, n in facet_rows}

    # v1.0.38: unread facet for the folder tree. Read state is client-side by
    # design (no accounts), so the client sends its bounded read set and we
    # count topics OUTSIDE it per category. The read store is capped at 500
    # ids client-side; we hard-cap the parse at 1000 so a hostile payload
    # cannot bloat the NOT IN list. Only the facet is affected - the items
    # list above stays unfiltered.
    unread_counts: dict = {}
    if exclude_read_ids:
        read_ids = [int(x) for x in exclude_read_ids.split(",") if x.strip().isdigit()][:1000]
        if read_ids:
            unread_rows = (
                db.query(models.Topic.category, func.count(models.Topic.id))
                .filter(models.Topic.id.notin_(read_ids))
                .group_by(models.Topic.category)
                .all()
            )
            unread_counts = {(c or "General").strip() or "General": n for c, n in unread_rows}

    return {
        "items": paginated_items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
        "sort_by": sort_by,
        "group_by": group_by,
        "category_counts": category_counts,
        "unread_category_counts": unread_counts
    }

@app.get("/api/topics/export")
def export_topics(
    format: str = Query("json", pattern="^(json|csv)$"),
    category: Optional[str] = None,
    q: Optional[str] = None,
    include_articles: bool = Query(False, description="Include correlated source article citations and excerpts in export"),
    sort_by: str = Query("latest", pattern="^(latest|articles|controversy|sentiment)$"),
    db: Session = Depends(get_db)
):
    """Export filtered topics to CSV or JSON formats with optional correlated article excerpts for offline intelligence briefs and reporting."""
    query = db.query(models.Topic)
    if category and category.lower() != "all":
        query = query.filter(models.Topic.category.ilike(f"%{category}%"))
    if q:
        search_term = f"%{q.strip()}%"
        query = query.outerjoin(models.ArticleTopic, models.Topic.id == models.ArticleTopic.topic_id)\
                     .outerjoin(models.Article, models.ArticleTopic.article_id == models.Article.id)\
                     .filter(
                         models.Topic.title.ilike(search_term) |
                         models.Topic.summary.ilike(search_term) |
                         models.Article.title.ilike(search_term) |
                         models.Article.raw_content.ilike(search_term)
                     ).distinct()

    topics = query.all()
    data = []
    for t in topics:
        article_links = db.query(models.ArticleTopic).filter(models.ArticleTopic.topic_id == t.id).all()
        article_count = len(article_links)
        latest_sentiment = db.query(models.Sentiment).filter(models.Sentiment.topic_id == t.id).order_by(models.Sentiment.id.desc()).first()
        controversy_score = 0.0
        sentiment_score = 0.0
        if latest_sentiment and latest_sentiment.breakdown_json:
            controversy_score = latest_sentiment.breakdown_json.get("controversy", 0.0)
            sentiment_score = latest_sentiment.overall_score or 0.0

        item = {
            "id": t.id,
            "title": t.title,
            "category": t.category or "General",
            "article_count": article_count,
            "summary": t.summary or "",
            "controversy_score": round(controversy_score, 2),
            "sentiment_score": round(sentiment_score, 2),
            "first_seen": t.first_seen.isoformat() if t.first_seen else "",
            "last_updated": t.last_updated.isoformat() if t.last_updated else ""
        }

        if include_articles:
            articles = db.query(models.Article).join(models.ArticleTopic).filter(models.ArticleTopic.topic_id == t.id).limit(10).all()
            item["articles"] = [
                {
                    "id": a.id,
                    "title": a.title,
                    "url": a.url,
                    "published_at": a.published_at.isoformat() if a.published_at else "",
                    "excerpt": (a.raw_content[:200] + "...") if a.raw_content and len(a.raw_content) > 200 else (a.raw_content or "")
                }
                for a in articles
            ]
            if format == "csv":
                item["article_citations"] = "; ".join([f"{a.title} ({a.url})" for a in articles])

        data.append(item)

    # Sort exported records matching sort_by criterion
    if sort_by == "articles":
        data.sort(key=lambda x: (x["article_count"], x["last_updated"]), reverse=True)
    elif sort_by == "controversy":
        data.sort(key=lambda x: (x["controversy_score"], x["article_count"]), reverse=True)
    elif sort_by == "sentiment":
        data.sort(key=lambda x: abs(x["sentiment_score"]), reverse=True)
    else:  # "latest" default
        data.sort(key=lambda x: x["last_updated"], reverse=True)

    if format == "csv":
        output = io.StringIO()
        fieldnames = ["id", "title", "category", "article_count", "controversy_score", "sentiment_score", "summary", "first_seen", "last_updated"]
        if include_articles:
            fieldnames.append("article_citations")
        writer = csv.DictWriter(output, fieldnames=fieldnames, extrasaction='ignore')
        writer.writeheader()
        writer.writerows(data)
        csv_content = output.getvalue()
        return Response(
            content=csv_content,
            media_type="text/csv",
            headers={"Content-Disposition": 'attachment; filename="omnifeed_topics.csv"'}
        )

    return JSONResponse(
        content=data,
        headers={"Content-Disposition": 'attachment; filename="omnifeed_topics.json"'}
    )

@app.post("/api/topics/{topic_id}/summarize")
def summarize_topic(topic_id: int, db: Session = Depends(get_db)):
    """Generate or refresh bulleted AI intelligence summary for a topic."""
    topic = db.query(models.Topic).filter(models.Topic.id == topic_id).first()
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found")

    articles = db.query(models.Article).join(models.ArticleTopic).filter(models.ArticleTopic.topic_id == topic_id).all()
    from worker.tasks import generate_ai_summary
    # Total strings end-to-end: legacy rows can hold NULL in either column, and
    # generate_ai_summary requires list[str] (title must never be None).
    content_list = [a.raw_content or a.title or "" for a in articles]
    summary_text = generate_ai_summary(topic.title or "Untitled", content_list)
    topic.summary = summary_text
    db.commit()
    db.refresh(topic)

    return {
        "status": "success",
        "topic_id": topic.id,
        "summary": topic.summary
    }

@app.get("/api/topics/{topic_id}/entities")
def get_topic_entity_matrix(topic_id: int, db: Session = Depends(get_db)):
    """Extract entity co-occurrence frequency and article citation linkages."""
    topic = db.query(models.Topic).filter(models.Topic.id == topic_id).first()
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found")

    articles = db.query(models.Article).join(models.ArticleTopic).filter(models.ArticleTopic.topic_id == topic_id).all()
    entities = list(topic.entities_json or [])

    matrix = []
    for ent in entities:
        ent_lower = ent.lower()
        citing_articles = []
        for a in articles:
            text = f"{a.title} {a.raw_content or ''}".lower()
            if ent_lower in text:
                citing_articles.append({
                    "id": a.id,
                    "title": a.title,
                    "source": a.source.name if a.source else "News Feed"
                })
        matrix.append({
            "entity": ent,
            "mention_count": len(citing_articles),
            "citations": citing_articles
        })

    matrix.sort(key=lambda x: x["mention_count"], reverse=True)
    return {
        "topic_id": topic_id,
        "total_entities": len(entities),
        "entities": matrix
    }

@app.get("/api/topics/{topic_id}")
def get_topic(
    topic_id: int,
    timeline_order: str = Query("asc", pattern="^(asc|desc)$"),
    min_polarity: float = Query(0.0, ge=0.0, le=1.0),
    db: Session = Depends(get_db)
):
    topic = db.query(models.Topic).filter(models.Topic.id == topic_id).first()
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found")

    articles = db.query(models.Article).join(models.ArticleTopic).filter(models.ArticleTopic.topic_id == topic_id).all()
    discussions = db.query(models.Discussion).filter(models.Discussion.topic_id == topic_id).all()
    sentiments = db.query(models.Sentiment).filter(models.Sentiment.topic_id == topic_id).all()

    # Process and filter timeline milestones according to order and polarity threshold
    timeline = list(topic.timeline_json or [])
    if min_polarity > 0.0:
        timeline = [e for e in timeline if abs(e.get("polarity", 0.0)) >= min_polarity]

    timeline.sort(key=lambda x: x.get("timestamp", ""), reverse=(timeline_order == "desc"))

    return {
        "topic": {
            "id": topic.id,
            "title": topic.title,
            "summary": topic.summary,
            "category": topic.category,
            "first_seen": topic.first_seen.isoformat() if topic.first_seen else None,
            "last_updated": topic.last_updated.isoformat() if topic.last_updated else None,
            "entities": topic.entities_json or [],
            "timeline": timeline,
        },
        "articles": [
            {
                "id": a.id,
                "title": a.title,
                "url": a.url,
                "author": a.author,
                "published_at": a.published_at.isoformat() if a.published_at else None,
                "source_name": a.source.name if a.source else "News Feed"
            } for a in articles
        ],
        "discussions": [
            {
                "id": d.id,
                "platform": d.platform,
                "raw_comments_text": d.raw_comments_text,
                "sentiment_score": d.sentiment_score,
                "comment_topics": d.comment_topics
            } for d in discussions
        ],
        "sentiments": [
            {
                "id": s.id,
                "overall_score": s.overall_score,
                "breakdown_json": s.breakdown_json
            } for s in sentiments
        ]
    }

@app.get("/api/sentiment/pulse")
def get_sentiment_pulse(category: Optional[str] = None, db: Session = Depends(get_db)):
    """Aggregate pulse and controversy metrics with optional category breakdown."""
    query = db.query(models.Sentiment)
    if category and category.lower() != "all":
        query = query.join(models.Topic).filter(models.Topic.category.ilike(f"%{category}%"))

    sentiments = query.order_by(models.Sentiment.id.desc()).limit(100).all()
    if not sentiments:
        return {
            "overall_sentiment": 0.0,
            "positive_ratio": 0.33,
            "negative_ratio": 0.33,
            "neutral_ratio": 0.34,
            "sample_size": 0,
            "category": category or "All"
        }

    scores = [s.overall_score for s in sentiments if s.overall_score is not None]
    if not scores:
        avg = 0.0
    else:
        avg = sum(scores) / len(scores)

    pos = sum(1 for x in scores if x > 0.1)
    neg = sum(1 for x in scores if x < -0.1)
    neu = len(scores) - (pos + neg)
    total = max(len(scores), 1)

    return {
        "overall_sentiment": round(avg, 2),
        "positive_ratio": round(pos / total, 2),
        "negative_ratio": round(neg / total, 2),
        "neutral_ratio": round(neu / total, 2),
        "sample_size": len(scores),
        "category": category or "All"
    }

@app.post("/api/actions/sync")
async def trigger_sync(db: Session = Depends(get_db)):
    """Trigger background ingestion and clustering and broadcast optimized notification."""
    try:
        from worker.tasks import run_pipeline_standalone
        count = run_pipeline_standalone()
        snapshot = get_live_telemetry_snapshot(db)
        await manager.broadcast({
            "event": "sync_completed",
            "synced_articles": count,
            "message": f"Successfully ingested and clustered {count} items.",
            "telemetry": snapshot["counts"],
            "overall_sentiment": snapshot["overall_sentiment"],
            "recent_topics": snapshot["recent_topics"]
        })
        return {"status": "success", "synced_articles": count, "telemetry": snapshot["counts"]}
    except Exception as e:
        return {"status": "error", "message": str(e)}

@app.post("/api/firehose/simulate")
async def trigger_firehose(db: Session = Depends(get_db)):
    """Ingest simulated real-time micro-commentary from Bluesky Jetstream & Mastodon Fediverse."""
    try:
        from worker.tasks import ingest_social_firehose
        count = ingest_social_firehose()
        snapshot = get_live_telemetry_snapshot(db)
        await manager.broadcast({
            "event": "firehose_pulse",
            "ingested_events": count,
            "message": f"Live Firehose: Streamed {count} micro-commentary events from Bluesky & Mastodon.",
            "telemetry": snapshot["counts"],
            "overall_sentiment": snapshot["overall_sentiment"],
            "recent_topics": snapshot["recent_topics"]
        })
        return {"status": "success", "ingested_events": count, "telemetry": snapshot["counts"]}
    except Exception as e:
        return {"status": "error", "message": str(e)}

# Autopilot background ingestion state
autopilot_state = {
    "enabled": False,
    "interval_seconds": 60,
    "last_run": None,
    "run_count": 0
}

@app.get("/api/settings/autopilot")
def get_autopilot_status():
    """Query current autopilot automated ingestion status."""
    return autopilot_state

@app.post("/api/settings/autopilot")
async def set_autopilot_status(payload: dict):
    """Enable or disable periodic background ingestion."""
    if "enabled" in payload:
        autopilot_state["enabled"] = bool(payload["enabled"])
    if "interval_seconds" in payload and isinstance(payload["interval_seconds"], (int, float)):
        autopilot_state["interval_seconds"] = max(10, int(payload["interval_seconds"]))
    return {"status": "success", "autopilot": autopilot_state}

# ---------------------------------------------------------------------------
# Background pipeline job model (v1.0.6)
# WHY: the orchestrated cycle is synchronous multi-source I/O (~2 min on a
# 10-source config). As one blocking HTTP call it blew past client fetch
# timeouts (~90s observed) and let the 60s autopilot interval stack overlapping
# requests. Jobs turn one long request into start + poll without losing the
# sync path that scripts and the QA sweep rely on.
# Thread-safety note: job entries are mutated with single-key dict writes
# (GIL-atomic); the registry is pruned FIFO, capped at _PIPELINE_JOB_KEEP.
# ---------------------------------------------------------------------------
_pipeline_jobs: Dict[str, Dict[str, Any]] = {}
_PIPELINE_JOB_KEEP = 20


def _execute_pipeline_cycle() -> dict:
    """Run one full ingestion + diagnostics cycle. Shared by the synchronous
    endpoint and background jobs so exactly one orchestration body exists."""
    db = database.SessionLocal()
    try:
        from worker.tasks import run_pipeline_standalone
        pipeline_res = run_pipeline_standalone()

        # Probe feed health (concurrent per-source probing inside)
        health_summary = get_sources_health_summary(db)

        # Refresh snapshot
        snapshot = get_live_telemetry_snapshot(db)

        # Update autopilot cycle counters
        now_iso = datetime.now(timezone.utc).isoformat()
        autopilot_state["last_run"] = now_iso
        autopilot_state["run_count"] += 1

        return {
            "status": "success",
            "cycle": autopilot_state["run_count"],
            "timestamp": now_iso,
            "pipeline": pipeline_res,
            "health": health_summary,
            "telemetry": snapshot["counts"],
            "overall_sentiment": snapshot["overall_sentiment"],
            "recent_topics": snapshot["recent_topics"],
            "autopilot": autopilot_state,
        }
    finally:
        db.close()


def _pipeline_broadcast_payload(result: dict) -> dict:
    """Shape the WS event from a cycle result - both paths broadcast identical
    payloads so the frontend needs only one handler."""
    return {
        "event": "pipeline_completed",
        "cycle": result["cycle"],
        "timestamp": result["timestamp"],
        "pipeline": result["pipeline"],
        "health": result["health"],
        "telemetry": result["telemetry"],
        "overall_sentiment": result["overall_sentiment"],
        "recent_topics": result["recent_topics"],
    }


def _pipeline_job_runner(job_id: str, loop) -> None:
    """Thread body for background jobs. manager.broadcast is async, so the WS
    push is marshalled onto the event loop captured at start time. The
    broadcast is best-effort: a dead/closed loop (e.g. ephemeral TestClient
    portals, shutdown races) must never flip a successful cycle to failed."""
    try:
        result = _execute_pipeline_cycle()
        _pipeline_jobs[job_id].update(
            status="completed",
            finished_at=datetime.now(timezone.utc).isoformat(),
            result=result,
        )
    except Exception as e:
        # Failure is data, not a crash: record it so pollers see the reason.
        _pipeline_jobs[job_id].update(
            status="failed",
            finished_at=datetime.now(timezone.utc).isoformat(),
            error=str(e),
        )
        return

    # Best-effort WS notification AFTER the job is durably marked completed.
    # The coroutine is bound to a name first: if the bridge rejects it (closed
    # loop), it must be closed explicitly or Python warns about a coroutine
    # that was created but never awaited.
    coro = manager.broadcast(_pipeline_broadcast_payload(result))
    try:
        asyncio.run_coroutine_threadsafe(coro, loop)
    except Exception as e:
        coro.close()
        print(f"pipeline job {job_id}: WS broadcast skipped: {e}")


@app.post("/api/sync/pipeline")
async def run_orchestrated_sync_pipeline():
    """Synchronous compatibility path: runs the orchestrated cycle inline.
    Slow by nature (minutes on many sources) - prefer /async for anything
    user-facing. Returns the same cycle-result shape as background jobs.
    1. Multi-source ingestion & clustering
    2. Concurrent feed health diagnostics & latency heartbeat probing
    3. Live telemetry snapshotting and autopilot cycle counters
    4. Real-time WebSocket event broadcast
    """
    try:
        result = _execute_pipeline_cycle()
        await manager.broadcast(_pipeline_broadcast_payload(result))
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/sync/pipeline/async")
async def start_async_pipeline():
    """Start the orchestrated cycle as a background job and return immediately.
    Poll /api/sync/pipeline/jobs/{job_id}; completion also arrives over the
    /api/ws/feed WebSocket as `pipeline_completed`.

    Overlap guard (v1.0.7): if a cycle is already in flight the request is
    COALESCED onto that job (`coalesced: true`) instead of stacking a second
    full multi-source cycle on top. The 60s autopilot interval could
    previously outrun a ~138s cycle and pile up overlapping runs.
    """
    running = next(
        (j for j in _pipeline_jobs.values() if j["status"] == "running"),
        None,
    )
    if running:
        return {
            "job_id": running["job_id"],
            "status": "running",
            "coalesced": True,
            "poll": f"/api/sync/pipeline/jobs/{running['job_id']}",
        }

    job_id = f"job-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S%f')}"
    _pipeline_jobs[job_id] = {
        "job_id": job_id,
        "status": "running",
        "started_at": datetime.now(timezone.utc).isoformat(),
        "finished_at": None,
        "result": None,
        "error": None,
    }
    # FIFO prune keeps the registry bounded (jobs are diagnostics, not history).
    while len(_pipeline_jobs) > _PIPELINE_JOB_KEEP:
        _pipeline_jobs.pop(next(iter(_pipeline_jobs)))
    loop = asyncio.get_running_loop()
    threading.Thread(target=_pipeline_job_runner, args=(job_id, loop), daemon=True).start()
    return {"job_id": job_id, "status": "running", "coalesced": False, "poll": f"/api/sync/pipeline/jobs/{job_id}"}


@app.get("/api/sync/pipeline/jobs/{job_id}")
def get_pipeline_job(job_id: str):
    """Poll background pipeline job status/result."""
    job = _pipeline_jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Unknown pipeline job id.")
    return job

@app.post("/api/system/shutdown")
def shutdown_system():
    """Gracefully terminate backend process."""
    def kill_later():
        import time
        time.sleep(0.5)
        os.kill(os.getpid(), signal.SIGTERM)

    import threading
    threading.Thread(target=kill_later).start()
    return {"status": "shutting down"}
