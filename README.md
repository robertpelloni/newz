# newz (Omnifeed)

A multi-source news and sentiment aggregator: correlate the same story across Google News, Yahoo News, and Fox; merge in link-aggregator signals (Reddit, Hacker News, Lobsters, Digg) matched to those topics; read the articles and the comment threads; summarize both with highlights, topics, and sentiment; then layer social-media reaction (Bluesky AT Protocol, Mastodon, X/Twitter, Threads, LinkedIn, Facebook, 4chan) on top, presented as a high-density, topic-clustered news front page and unified dashboard.

## Status

**Active development (v1.0.39).** Last shipped: **2026-12-09** — v1.0.32–v1.0.39 Competitive Parity Program: parity shell (sidebar folder tree with exact unread counts, per-feed filter, layout/theme switcher, full keymap, read-state triage) matching Feedly/Inoreader element-for-element, with beyond-parity capabilities behind one `displayMode` switch. Full arc in `CHANGELOG.md`: v1.0.0 Production GA (2026-11-08) through v1.0.39 mark-all-read plus unread-only filter plus `m` toggle. Density (Comfortable/Compact) shipped in v1.0.40.

The Nov 8 commit calls v1.0.0 "Production General Availability" — that is the commit's label, not an independently verified deployment. There is no evidence in the repo of a live public deployment.

## Architecture

- **Ingestion** — RSS pollers for mainstream wires (Google News, Yahoo News, Fox); JSON parsers for link aggregators (Reddit, Hacker News, Lobsters, Digg, 4chan); social firehoses (Bluesky AT Protocol, Mastodon, Threads/X)
- **Normalization & clustering** — text sanitation, stop-word filtering, dedup by normalized URL/headline hash, Jaccard-similarity topic clustering (threshold ≥ 0.25), entity extraction, lexicon sentiment/controversy scoring, local LLM (Ollama/Llama3) synthesis with heuristic fallback
- **Persistence** — SQLite locally (`omnifeed.db`); PostgreSQL + pgvector for production (`DATABASE_URL`). Models: Source, Article, Topic, ArticleTopic, Sentiment, Discussion
- **Backend** (`backend/`) — FastAPI: REST endpoints for topics, timelines, summaries, sentiment pulse, CSV/JSON export; WebSocket feed (`/api/ws/feed`) for live updates
- **Worker** (`worker/`) — ingestion/sync jobs
- **Frontend** (`frontend/`) — Next.js 15 + Tailwind CSS v4 single-page dashboard: telemetry bar, search and category filtering, topic-cluster deep-dive modals, firehose/sync/export controls; Tauri v2 desktop wrapper and PWA offline caching

## Running

```bash
docker-compose up   # see docker-compose.yml and DEPLOY.md
```

See `DEPLOY.md` for deployment notes and `HANDOFF.md` for the current state of the work.
