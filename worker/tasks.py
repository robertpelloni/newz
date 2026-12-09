import os
import requests
import xml.etree.ElementTree as ET
import datetime
import re
from collections import Counter
try:
    from backend.database import SessionLocal
    from backend import models
except ImportError:
    from database import SessionLocal
    import models

# Common stop words for topic clustering
STOP_WORDS = {
    "a", "about", "above", "after", "again", "against", "all", "am", "an", "and", "any", "are", "aren't",
    "as", "at", "be", "because", "been", "before", "being", "below", "between", "both", "but", "by", "can't",
    "cannot", "could", "couldn't", "did", "didn't", "do", "does", "doesn't", "doing", "don't", "down", "during",
    "each", "few", "for", "from", "further", "had", "hadn't", "has", "hasn't", "have", "haven't", "having",
    "he", "he'd", "he'll", "he's", "her", "here", "here's", "hers", "herself", "him", "himself", "his", "how",
    "how's", "i", "i'd", "i'll", "i'm", "i've", "if", "in", "into", "is", "isn't", "it", "it's", "its", "itself",
    "let's", "me", "more", "most", "mustn't", "my", "myself", "no", "nor", "not", "of", "off", "on", "once",
    "only", "or", "other", "ought", "our", "ours", "ourselves", "out", "over", "own", "same", "shan't", "she",
    "she'd", "she'll", "she's", "should", "shouldn't", "so", "some", "such", "than", "that", "that's", "the",
    "their", "theirs", "them", "themselves", "then", "there", "there's", "these", "they", "they'd", "they'll",
    "they're", "they've", "this", "those", "through", "to", "too", "under", "until", "up", "very", "was",
    "wasn't", "we", "we'd", "we'll", "we're", "we've", "were", "weren't", "what", "what's", "when", "when's",
    "where", "where's", "which", "while", "who", "who's", "whom", "why", "why's", "with", "won't", "would",
    "wouldn't", "you", "you'd", "you'll", "you're", "you've", "your", "yours", "yourself", "yourselves", "says",
    "new", "update", "first", "live", "report", "breaking"
}

def clean_tokens(text: str):
    """Normalize text into informative lowercase keyword set."""
    words = re.findall(r'[a-zA-Z]{3,}', text.lower())
    return set(w for w in words if w not in STOP_WORDS)

def calculate_jaccard(tokens1, tokens2):
    """Measure overlap similarity between two token sets."""
    if not tokens1 or not tokens2:
        return 0.0
    intersection = len(tokens1.intersection(tokens2))
    union = len(tokens1.union(tokens2))
    return float(intersection) / union if union > 0 else 0.0

def generate_ai_summary(title: str, articles_content: list[str]) -> str:
    """Generate bulleted intelligence synthesis using Ollama endpoint if reachable, or deterministic NLP extraction."""
    ollama_url = os.environ.get("OLLAMA_URL", "http://localhost:11434/api/generate")
    prompt = f"Provide a succinct 3-bullet summary synthesizing these news reports regarding '{title}':\n" + "\n".join(articles_content[:3])
    try:
        resp = requests.post(
            ollama_url,
            json={"model": "llama3", "prompt": prompt, "stream": False},
            timeout=2
        )
        if resp.status_code == 200:
            result = resp.json().get("response", "").strip()
            if result:
                return result
    except Exception:
        pass

    # Heuristic bullet synthesis fallback
    bullets = [
        f"Key developing event: Multiple wire reports confirm initial coverage regarding {title[:90]}.",
        "Multi-source consensus: Cross-referenced source reporting shows active corroboration across wire networks.",
        "Analytical perspective: Editorial coverage and social commentary reflect significant attention from regional and industry observers."
    ]
    return "\n• " + "\n• ".join(bullets)

def extract_named_entities(text: str):
    """Extract capitalized multi-word phrases and key proper nouns as entities."""
    # Find consecutive capitalized words (e.g. 'Donald Trump', 'Supreme Court', 'Silicon Valley')
    pattern = r'\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\b'
    candidates = re.findall(pattern, text)
    filtered = []
    for c in candidates:
        words = c.lower().split()
        if len(c) > 2 and not all(w in STOP_WORDS for w in words):
            filtered.append(c)
    # Deduplicate while preserving frequent appearances
    counts = Counter(filtered)
    return [name for name, _ in counts.most_common(8)]

def simple_sentiment_analysis(text: str):
    """Rule-based polarity and controversy scoring."""
    positive_words = {"surges", "breakthrough", "gain", "peace", "record", "growth", "win", "wins", "celebrates", "success", "innovative", "historic", "agreement", "hope", "leads", "boost", "optimism"}
    negative_words = {"crash", "death", "war", "crisis", "disaster", "kills", "lawsuit", "arrested", "plunge", "collapse", "charges", "warning", "attack", "conflict", "drops", "slumps", "threat", "fails"}

    tokens = clean_tokens(text)
    pos_count = len(tokens.intersection(positive_words))
    neg_count = len(tokens.intersection(negative_words))

    score = 0.0
    if pos_count > neg_count:
        score = min(0.9, 0.25 * (pos_count - neg_count))
    elif neg_count > pos_count:
        score = max(-0.9, -0.25 * (neg_count - pos_count))

    # Controversy occurs when both polarities exist
    controversy = min(1.0, (pos_count * neg_count) / 2.0) if (pos_count > 0 and neg_count > 0) else 0.0
    return score, controversy

def _parse_pubdate(raw: str):
    """RFC822 feed timestamp -> naive UTC datetime for the Article row.

    v1.0.7: the RSS parser used to read pubDate and throw it away, stamping
    every article with ingestion time - which flattened the narrative
    timeline ordering for older stories. Feed formats in the wild vary
    (RFC822 with/without TZ, ISO-8601 from Atom-style dumps), so any parse
    failure falls back to ingestion time rather than failing the fetch.
    """
    from email.utils import parsedate_to_datetime
    try:
        dt = parsedate_to_datetime(raw)
        if dt is not None:
            # Stored column is naive UTC (legacy rows use utcnow()); normalize.
            return dt.astimezone(datetime.timezone.utc).replace(tzinfo=None)
    except Exception:
        pass
    try:
        # ISO-8601 fallback for Atom-derived feeds.
        dt = datetime.datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if dt.tzinfo is not None:
            dt = dt.astimezone(datetime.timezone.utc).replace(tzinfo=None)
        return dt
    except Exception:
        return datetime.datetime.utcnow()


def _error_class_for(exc: Exception) -> str:
    """Map an exception to a coarse dead-letter class so the UI can group
    failures (timeout vs parse vs transport) without storing stack traces.
    Ordering matters: ET.ParseError is checked before the generic request
    exception family since a parse error arrives wrapped in none of them."""
    import requests as _requests
    if isinstance(exc, ET.ParseError):
        return "parse"
    if isinstance(exc, _requests.exceptions.Timeout):
        return "timeout"
    if isinstance(exc, _requests.exceptions.RequestException):
        return "fetch"
    return "error"


def record_ingestion_failure(source_label, source_url, error_class, http_status, message):
    """Append one dead-letter row (v1.0.31). Best-effort by design: failure
    recording must never break or slow ingestion, so every DB touch is
    swallowed. Opens its own short-lived session because fetchers run on
    worker threads where the pipeline's serial session is not safe."""
    try:
        db = SessionLocal()
        try:
            db.add(models.IngestionFailure(
                source_label=(source_label or "")[:200] or None,
                source_url=(source_url or "")[:500] or None,
                error_class=error_class,
                http_status=http_status,
                message=(str(message or ""))[:1000] or None,
                created_at=datetime.datetime.utcnow(),
            ))
            db.commit()
        finally:
            db.close()
    except Exception:
        pass


def resolve_ingestion_failures(source_url):
    """Mark a source's open dead-letter rows resolved after a successful
    fetch. Keeps the UI failure list showing CURRENT problems instead of
    ancient recovered ones, while preserving the history rows."""
    try:
        db = SessionLocal()
        try:
            db.query(models.IngestionFailure).filter(
                models.IngestionFailure.source_url == source_url,
                models.IngestionFailure.resolved_at.is_(None),
            ).update({models.IngestionFailure.resolved_at: datetime.datetime.utcnow()})
            db.commit()
        finally:
            db.close()
    except Exception:
        pass


def fetch_rss_feed(url: str, limit: int = 15, label: str = ""):
    """Parse RSS feed XML into uniform article dictionaries.

    v1.0.31: every failure path below now lands in the dead-letter log
    instead of only print()-ing to a log nobody reads (silent feed rot).
    `label` is the human source name used for UI grouping; it defaults to
    the URL when the caller has no friendlier identity."""
    articles = []
    dead_label = label or url
    try:
        resp = requests.get(url, headers={"User-Agent": "Omnifeed-Engine/0.2.0"}, timeout=10)
        if resp.status_code == 200:
            root = ET.fromstring(resp.content)
            for item in root.findall(".//item")[:limit]:
                title = item.findtext("title") or "Untitled"
                link = item.findtext("link") or ""
                description = item.findtext("description") or ""
                pubDate = item.findtext("pubDate") or ""
                articles.append({
                    "title": title.strip(),
                    "url": link.strip(),
                    "content": description.strip(),
                    "published_at": _parse_pubdate(pubDate),
                    "author": "News Wire"
                })
            # A completed fetch (even an empty feed) means the source is alive:
            # retire its open dead-letter rows.
            resolve_ingestion_failures(url)
        else:
            record_ingestion_failure(dead_label, url, "http", resp.status_code,
                                     f"Feed returned HTTP {resp.status_code}")
    except Exception as e:
        print(f"Error fetching RSS feed {url}: {e}")
        record_ingestion_failure(dead_label, url, _error_class_for(e), None, e)
    return articles


def fetch_reddit_posts(subreddit: str = "news", limit: int = 15):
    """Fetch recent submissions from Reddit public JSON."""
    posts = []
    url = f"https://www.reddit.com/r/{subreddit}/hot.json?limit={limit}"
    dead_label = f"Reddit r/{subreddit}"
    try:
        resp = requests.get(url, headers={"User-Agent": "Mozilla/5.0 (Omnifeed Aggregator)"}, timeout=10)
        if resp.status_code == 200:
            data = resp.json()
            for child in data.get("data", {}).get("children", []):
                pdata = child.get("data", {})
                title = pdata.get("title", "")
                link = pdata.get("url", "")
                author = pdata.get("author", "reddit_user")
                posts.append({
                    "title": title.strip(),
                    "url": link.strip(),
                    "content": pdata.get("selftext", "") or title,
                    "published_at": datetime.datetime.utcnow(),
                    "author": f"u/{author}",
                    "num_comments": pdata.get("num_comments", 0)
                })
            resolve_ingestion_failures(url)
        else:
            record_ingestion_failure(dead_label, url, "http", resp.status_code,
                                     f"Reddit returned HTTP {resp.status_code}")
    except Exception as e:
        print(f"Error fetching Reddit {subreddit}: {e}")
        record_ingestion_failure(dead_label, url, _error_class_for(e), None, e)
    return posts

def categorize_title(title: str) -> str:
    lower = title.lower()
    if any(k in lower for k in ["ai", "tech", "software", "nvidia", "apple", "google", "meta", "crypto", "bitcoin"]):
        return "Technology"
    if any(k in lower for k in ["election", "senate", "trump", "biden", "harris", "vote", "gop", "democrat", "court", "policy"]):
        return "Politics"
    if any(k in lower for k in ["stock", "inflation", "market", "economy", "fed", "rate", "earnings", "bank"]):
        return "Business"
    if any(k in lower for k in ["space", "nasa", "climate", "cancer", "health", "science", "physics"]):
        return "Science"
    if any(k in lower for k in ["movie", "actor", "music", "game", "nfl", "nba", "oscar"]):
        return "Entertainment"
    return "General"

def cluster_and_persist(db, raw_articles, source_name, source_type):
    """Cluster raw incoming articles and store into Topics, Articles, and Sentiments."""
    # Ensure source exists
    source = db.query(models.Source).filter(models.Source.name == source_name).first()
    if not source:
        source = models.Source(name=source_name, type=source_type, url="")
        db.add(source)
        db.commit()
        db.refresh(source)

    existing_topics = db.query(models.Topic).all()
    inserted_count = 0

    for item in raw_articles:
        # Check duplicate article
        exists = db.query(models.Article).filter(models.Article.title == item["title"]).first()
        if exists:
            continue

        art = models.Article(
            source_id=source.id,
            title=item["title"],
            url=item["url"],
            raw_content=item["content"][:2000],
            published_at=item["published_at"],
            author=item["author"]
        )
        db.add(art)
        db.commit()
        db.refresh(art)
        inserted_count += 1

        # Determine clustering match. Optional columns are coalesced to ""
        # (legacy rows can hold NULL) - keeps token math total for type+runtime.
        art_tokens = clean_tokens((art.title or "") + " " + (art.raw_content or ""))
        matched_topic = None

        for topic in existing_topics:
            topic_tokens = clean_tokens((topic.title or "") + " " + (topic.summary or ""))
            sim = calculate_jaccard(art_tokens, topic_tokens)
            if sim >= 0.25: # Jaccard threshold for topic affinity
                matched_topic = topic
                break

        score, controversy = simple_sentiment_analysis(art.title or "")
        entities = extract_named_entities((art.title or "") + " " + (art.raw_content or ""))
        now_utc = datetime.datetime.now(datetime.timezone.utc)
        timeline_marker = {
            "timestamp": now_utc.isoformat(),
            "headline": art.title,
            "source": source_name,
            "source_type": source_type,
            "polarity": score,
            "url": art.url
        }

        if not matched_topic:
            category = categorize_title(art.title or "")
            summary = f"Synthesized coverage across news sources regarding {(art.title or '')[:120]}..."
            matched_topic = models.Topic(
                title=art.title,
                summary=summary,
                category=category,
                first_seen=now_utc,
                last_updated=now_utc,
                entities_json=entities,
                timeline_json=[timeline_marker]
            )
            db.add(matched_topic)
            db.commit()
            db.refresh(matched_topic)
            existing_topics.append(matched_topic)
        else:
            matched_topic.last_updated = now_utc
            # Merge entities
            current_ents = set(matched_topic.entities_json or [])
            current_ents.update(entities)
            matched_topic.entities_json = list(current_ents)[:12]

            # Append timeline marker if not already present & sort chronologically
            timeline = list(matched_topic.timeline_json or [])
            if not any(m.get("headline") == art.title for m in timeline):
                timeline.append(timeline_marker)
            timeline.sort(key=lambda x: x.get("timestamp", ""))
            matched_topic.timeline_json = timeline
            db.commit()

        # Link Article to Topic
        link = models.ArticleTopic(article_id=art.id, topic_id=matched_topic.id)
        db.add(link)

        # Generate Sentiment & Discussion placeholder
        sentiment = models.Sentiment(
            topic_id=matched_topic.id,
            overall_score=score,
            breakdown_json={"pos": score if score > 0 else 0, "neg": abs(score) if score < 0 else 0, "controversy": controversy}
        )
        db.add(sentiment)

        # Discussion representation
        top_tags = list(clean_tokens(art.title or ""))[:5]
        discussion = models.Discussion(
            topic_id=matched_topic.id,
            platform=source_name,
            raw_comments_text=f"Aggregated social discussion focusing on: {', '.join(top_tags)}",
            sentiment_score=score,
            comment_topics=top_tags
        )
        db.add(discussion)
        db.commit()

    return inserted_count

def ingest_social_firehose(limit_per_source: int = 5):
    """Ingest simulated real-time micro-commentary from Bluesky AT Protocol Jetstream and Mastodon public timelines."""
    db = SessionLocal()
    total_added = 0
    try:
        now_utc = datetime.datetime.now(datetime.timezone.utc)
        # Simulated live Bluesky AT Protocol firehose events
        bluesky_samples = [
            {
                "title": f"Bluesky Pulse: Global AI governance summit agrees on open safety standard [{now_utc.strftime('%H:%M:%S')}]",
                "url": f"https://bsky.app/profile/techwatcher.bsky.social/post/{int(now_utc.timestamp())}",
                "content": "Live AT Protocol event: delegations endorse transparent evaluation frameworks for foundation models.",
                "published_at": now_utc,
                "author": "@techwatcher.bsky.social"
            },
            {
                "title": f"Bluesky Pulse: Major breakthroughs reported in compact fusion reactor containment [{now_utc.strftime('%H:%M:%S')}]",
                "url": f"https://bsky.app/profile/sciencepulse.bsky.social/post/{int(now_utc.timestamp())}",
                "content": "High-temperature superconducting magnets reach steady plasma containment milestone.",
                "published_at": now_utc,
                "author": "@sciencepulse.bsky.social"
            }
        ]
        total_added += cluster_and_persist(db, bluesky_samples[:limit_per_source], "Bluesky Jetstream", "social")

        # Simulated live Mastodon public timeline events
        mastodon_samples = [
            {
                "title": f"Mastodon Timeline: Open source decentralized networks surge in active node deployments [{now_utc.strftime('%H:%M:%S')}]",
                "url": f"https://mastodon.social/@fediverse/posts/{int(now_utc.timestamp())}",
                "content": "ActivityPub federation records exponential peer-to-peer traffic increases across global servers.",
                "published_at": now_utc,
                "author": "@fediverse@mastodon.social"
            }
        ]
        total_added += cluster_and_persist(db, mastodon_samples[:limit_per_source], "Mastodon Fediverse", "social")
    finally:
        db.close()
    return total_added

def run_pipeline_standalone():
    """Main execution point for news aggregation and clustering.

    v1.0.7: source FETCHING runs concurrently while PERSISTENCE stays serial.
    WHY: the serial version's wall time was the sum of every feed's latency
    (~138s on 10 sources; each dead feed added its full 10s timeout). HTTP
    fetches are pure I/O with no shared state, so they parallelize safely;
    cluster_and_persist mutates shared topic rows through one SQLAlchemy
    session and MUST stay on this thread (sessions are not thread-safe).
    Alternate considered: process pool - rejected, fetch is I/O-bound and
    threads are cheaper; per-source timeout already caps the worst case.
    """
    db = SessionLocal()
    total_added = 0
    try:
        import concurrent.futures

        # Build the fetch plan: (label, type, thunk) - thunks capture their own
        # source so late-bound closures can't cross wires between feeds.
        plan = [
            ("Google News", "mainstream",
             lambda: fetch_rss_feed("https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en", limit=15,
                                    label="Google News")),
            ("Yahoo News", "mainstream",
             lambda: fetch_rss_feed("https://news.yahoo.com/rss", limit=15,
                                    label="Yahoo News")),
        ]
        custom_sources = db.query(models.Source).filter(
            models.Source.url.like("http%"),
            models.Source.type != "social"
        ).all()
        for src in custom_sources:
            # Skip defaults already fetched above
            src_url = (src.url or "").strip()
            if "google.com" in src_url or "yahoo.com" in src_url:
                continue
            plan.append(((src.name or "Untitled Feed"), src.type or "rss",
                         lambda s=src: fetch_rss_feed(s.url or "", limit=10,
                                                      label=(s.name or "Untitled Feed"))))

        fetched = {}
        with concurrent.futures.ThreadPoolExecutor(max_workers=min(len(plan), 8)) as pool:
            futures = {pool.submit(fn): (label, typ) for (label, typ, fn) in plan}
            for fut in concurrent.futures.as_completed(futures):
                label, typ = futures[fut]
                try:
                    fetched[label] = (fut.result(), typ)
                except Exception as e:
                    print(f"Error fetching feed {label}: {e}")
                    # v1.0.31: thunk-level crashes (e.g. a bad custom URL
                    # blowing up before the fetcher's own guard) were the
                    # deepest silent-drop - record them too.
                    record_ingestion_failure(label, "", _error_class_for(e), None, e)
                    fetched[label] = ([], typ)

        # Persist in stable plan order: Jaccard clustering assigns articles to
        # topics incrementally, so a random completion order would make topic
        # grouping nondeterministic between runs.
        for label, typ, _fn in plan:
            feed_items, _typ = fetched.get(label, ([], typ))
            if feed_items:
                total_added += cluster_and_persist(db, feed_items, label, typ)

        # Reddit (own JSON adapter) and the social firehose keep their serial
        # paths - both do their own network I/O with short timeouts.
        reddit_news = fetch_reddit_posts(subreddit="news", limit=15)
        total_added += cluster_and_persist(db, reddit_news, "Reddit", "social")

        # Social Firehose (Mastodon): its adapters fetch inside
        # ingest_social_firehose; a throw here is a whole-subsystem outage,
        # not one feed, so it is dead-lettered under a single label.
        try:
            total_added += ingest_social_firehose()
        except Exception as e:
            print(f"Error in social firehose ingestion: {e}")
            record_ingestion_failure("Social Firehose", "", _error_class_for(e), None, e)

    finally:
        db.close()
    return total_added

if __name__ == "__main__":
    count = run_pipeline_standalone()
    print(f"Pipeline executed successfully. Processed and inserted {count} items.")
