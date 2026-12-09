from pydantic import BaseModel, ConfigDict
from typing import Optional, List, Dict, Any
from datetime import datetime

class TopicBase(BaseModel):
    title: str
    summary: Optional[str] = None
    category: Optional[str] = None

class TopicResponse(TopicBase):
    id: int
    first_seen: datetime
    last_updated: datetime

    model_config = ConfigDict(from_attributes=True)

class ArticleResponse(BaseModel):
    id: int
    title: str
    url: str
    published_at: Optional[datetime] = None
    author: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)

class DiscussionResponse(BaseModel):
    id: int
    platform: str
    sentiment_score: Optional[float] = None

    model_config = ConfigDict(from_attributes=True)

class SentimentResponse(BaseModel):
    id: int
    overall_score: float

    model_config = ConfigDict(from_attributes=True)

class SourceCreate(BaseModel):
    name: str
    type: Optional[str] = "rss"
    url: str

class SourceResponse(BaseModel):
    id: int
    name: str
    type: str
    url: str
    active: bool = True
    article_count: int = 0
    status: str = "healthy"
    latency_ms: Optional[float] = None

    model_config = ConfigDict(from_attributes=True)

class SourcePingResponse(BaseModel):
    id: int
    name: str
    url: str
    status: str
    latency_ms: float
    http_code: Optional[int] = None

class OPMLImportItem(BaseModel):
    name: str
    url: str
    type: str = "rss"
    status: str  # "created", "existing", "failed"

class OPMLImportResponse(BaseModel):
    imported_count: int
    existing_count: int
    total_found: int
    sources: List[OPMLImportItem]

class SourceHealthSummaryResponse(BaseModel):
    total_sources: int
    # v1.0.6: idle = non-HTTP sources (firehose listeners) with no URL to probe;
    # pollable_sources is the denominator actually used for uptime_percentage.
    # Defaults keep older clients/tests that don't send them working.
    pollable_sources: int = 0
    healthy_count: int
    degraded_count: int
    unreachable_count: int
    idle_count: int = 0
    uptime_percentage: float
    average_latency_ms: float
    probed_at: datetime
    sources: List[SourcePingResponse]

class IngestionFailureResponse(BaseModel):
    """One dead-letter row (v1.0.31). The endpoint returns plain dicts -
    matching get_sources_health_summary's style - so this model documents
    the contract without coupling the endpoint to ORM serialization."""
    id: int
    source_label: Optional[str] = None
    source_url: Optional[str] = None
    error_class: Optional[str] = None
    http_status: Optional[int] = None
    message: Optional[str] = None
    created_at: Optional[datetime] = None
    resolved_at: Optional[datetime] = None

class IngestionFailuresResponse(BaseModel):
    total_open: int
    failures: List[IngestionFailureResponse]

class TopicDeepDive(BaseModel):
    topic: TopicResponse
    articles: List[ArticleResponse]
    discussions: List[DiscussionResponse]
    sentiments: List[SentimentResponse]

class TopicDeltaResponse(BaseModel):
    server_time: datetime
    since: Optional[datetime] = None
    topics_count: int
    topics: List[Dict[str, Any]]
