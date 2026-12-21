from typing import Any, Optional, TYPE_CHECKING
import datetime

from sqlalchemy import Integer, String, DateTime, ForeignKey, Text, Float, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship

# Analyzer-only import: lets type checkers see Vector's real callable type even
# when the runtime import below fails (call site is guarded by HAS_VECTOR).
if TYPE_CHECKING:
    from pgvector.sqlalchemy import Vector

# Conditional import for Vector to avoid breaking tests if pgvector not properly installed
try:
    from pgvector.sqlalchemy import Vector
    HAS_VECTOR = True
except ImportError:
    HAS_VECTOR = False

try:
    from backend.database import Base
except ImportError:
    from database import Base

# NOTE (v1.0.6): models are typed with SQLAlchemy 2.0 Mapped[] annotations.
# WHY: legacy `Column(...)` class attributes type instance reads as
# `Column[...]`, which produced ~43 false-positive type errors at every use
# site in main.py (truthiness and round() on what are really plain values at
# runtime). Mapped[] makes the instance attribute types honest.
# Every non-PK field is Optional[] to keep the nullable=True DDL that the
# legacy Column() declarations produced - this migration is type-only and
# must not alter the schema.

class Source(Base):
    __tablename__ = "sources"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[Optional[str]] = mapped_column(String, index=True)
    type: Mapped[Optional[str]] = mapped_column(String)  # mainstream, aggregator, social
    url: Mapped[Optional[str]] = mapped_column(String)

class Article(Base):
    __tablename__ = "articles"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    source_id: Mapped[Optional[int]] = mapped_column(ForeignKey("sources.id"))
    title: Mapped[Optional[str]] = mapped_column(String, index=True)
    url: Mapped[Optional[str]] = mapped_column(String)
    raw_content: Mapped[Optional[str]] = mapped_column(Text)
    published_at: Mapped[Optional[datetime.datetime]] = mapped_column(DateTime)
    author: Mapped[Optional[str]] = mapped_column(String)

    source: Mapped[Optional["Source"]] = relationship("Source")

class Topic(Base):
    __tablename__ = "topics"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    title: Mapped[Optional[str]] = mapped_column(String, index=True)
    summary: Mapped[Optional[str]] = mapped_column(Text)
    category: Mapped[Optional[str]] = mapped_column(String)
    # Use Vector if available, else standard JSON for embedding backup.
    # Annotated Mapped[Any]: the backing column type is chosen at runtime.
    embedding_vector: Mapped[Optional[Any]]
    if HAS_VECTOR:
        embedding_vector = mapped_column(Vector(1536))
    else:
        embedding_vector = mapped_column(JSON)
    first_seen: Mapped[Optional[datetime.datetime]] = mapped_column(DateTime, default=datetime.datetime.utcnow)
    last_updated: Mapped[Optional[datetime.datetime]] = mapped_column(DateTime, default=datetime.datetime.utcnow)
    entities_json: Mapped[Optional[Any]] = mapped_column(JSON, default=list)  # Extracted people, orgs, locations
    timeline_json: Mapped[Optional[Any]] = mapped_column(JSON, default=list)  # Narrative chronological milestones

class ArticleTopic(Base):
    __tablename__ = "article_topics"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    article_id: Mapped[Optional[int]] = mapped_column(ForeignKey("articles.id"))
    topic_id: Mapped[Optional[int]] = mapped_column(ForeignKey("topics.id"))

    article: Mapped[Optional["Article"]] = relationship("Article")
    topic: Mapped[Optional["Topic"]] = relationship("Topic")

class Discussion(Base):
    __tablename__ = "discussions"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    topic_id: Mapped[Optional[int]] = mapped_column(ForeignKey("topics.id"))
    platform: Mapped[Optional[str]] = mapped_column(String)  # reddit, hackernews, twitter, etc.
    raw_comments_text: Mapped[Optional[str]] = mapped_column(Text)
    sentiment_score: Mapped[Optional[float]] = mapped_column(Float)
    comment_topics: Mapped[Optional[Any]] = mapped_column(JSON)

    topic: Mapped[Optional["Topic"]] = relationship("Topic")

class Sentiment(Base):
    __tablename__ = "sentiments"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    topic_id: Mapped[Optional[int]] = mapped_column(ForeignKey("topics.id"))
    overall_score: Mapped[Optional[float]] = mapped_column(Float)
    breakdown_json: Mapped[Optional[Any]] = mapped_column(JSON)

    topic: Mapped[Optional["Topic"]] = relationship("Topic")

class IngestionFailure(Base):
    """Dead-letter log for ingestion failures (v1.0.31).

    WHY: before this table, fetch/parse failures were print()-swallowed in
    worker/tasks.py and returned as empty result lists - "silent feed rot":
    a feed could die (DNS, 404, bad XML, rate-limit) and nothing in the UI
    showed why intelligence went stale. This is an APPEND-ONLY log; a later
    successful fetch of the same source marks old rows resolved_at (the
    resolver is cheap and keeps the UI list current without deleting
    history). Rows are keyed by source LABEL (not FK): failures often occur
    before a source row can be read, and default feeds (Google/Yahoo/Reddit)
    have no sources row at all.
    """
    __tablename__ = "ingestion_failures"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    source_label: Mapped[Optional[str]] = mapped_column(String, index=True)
    source_url: Mapped[Optional[str]] = mapped_column(String)
    error_class: Mapped[Optional[str]] = mapped_column(String, index=True)  # http, timeout, parse, fetch
    http_status: Mapped[Optional[int]] = mapped_column(Integer)
    message: Mapped[Optional[str]] = mapped_column(Text)
    created_at: Mapped[Optional[datetime.datetime]] = mapped_column(DateTime, index=True)
    resolved_at: Mapped[Optional[datetime.datetime]] = mapped_column(DateTime, nullable=True)
