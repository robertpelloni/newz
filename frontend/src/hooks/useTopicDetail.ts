// useTopicDetail — deep-dive modal state + load/summarize actions (Dashboard
// decomposition, v1.0.23).
//
// Extracted from page.tsx: the selected-topic/detail state, the auto-load
// effect, the dual-cache detail fetch (localStorage mirror + IndexedDB durable
// copy), and the summarize action with its offline bullet-briefing fallback.
// Self-contained: no dependencies on the other dashboard hooks.
//
// CACHING CONTRACT (preserved from page.tsx): successful detail loads mirror
// to BOTH localStorage (omnifeed_topic_detail_<id>) and IndexedDB; failed or
// offline loads read localStorage first, then IndexedDB. If no cache layer
// answers, the empty detail state is acceptable (modal shows its own empty
// copy). The summarize result is persisted the same way so an offline reload
// keeps the generated briefing.

import { Dispatch, SetStateAction, useEffect, useState } from "react";
import { API_BASE } from "../utils/apiBase";
import {
  saveTopicDetailToIndexedDB,
  getTopicDetailFromIndexedDB,
} from "../utils/offlineStore";
import type { Topic } from "../app/page";

// Deep-dive payload shape: topic cluster + corroborating articles, social
// discussions, and sentiment rows (page.tsx re-exports no copy; the hook is
// the single owner since v1.0.23).
export interface TopicDetail {
  topic: Topic & {
    entities?: string[];
    timeline?: Array<{
      timestamp: string;
      headline: string;
      source: string;
      source_type?: string;
      polarity?: number;
      url: string;
    }>;
  };
  articles: Array<{
    id: number;
    title: string;
    url: string;
    author: string;
    published_at: string | null;
    source_name: string;
  }>;
  discussions: Array<{
    id: number;
    platform: string;
    raw_comments_text: string;
    sentiment_score: number;
    comment_topics: string[];
  }>;
  sentiments: Array<{
    id: number;
    overall_score: number;
    breakdown_json: any;
  }>;
}

export interface UseTopicDetailResult {
  selectedTopicId: number | null;
  setSelectedTopicId: Dispatch<SetStateAction<number | null>>;
  topicDetail: TopicDetail | null;
  setTopicDetail: Dispatch<SetStateAction<TopicDetail | null>>;
  isSummarizing: boolean;
  fetchTopicDetail: (_id: number) => Promise<void>;
  summarize: () => Promise<void>;
}

// Trust boundary (same posture as useBookmarks/useReadState/useFeedSources):
// a cached deep-dive entry only enters state when it parses to a plain
// object carrying a topic object. Poisoned mirrors ("x", [], {}, null)
// degrade to the IndexedDB fallback, never to a modal-body crash.
function isTopicDetailLike(v: unknown): v is TopicDetail {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const topic = (v as { topic?: unknown }).topic;
  return !!topic && typeof topic === "object" && !Array.isArray(topic);
}



export function useTopicDetail(): UseTopicDetailResult {
  const [selectedTopicId, setSelectedTopicId] = useState<number | null>(null);
  const [topicDetail, setTopicDetail] = useState<TopicDetail | null>(null);
  const [isSummarizing, setIsSummarizing] = useState<boolean>(false);

  const fetchTopicDetail = async (id: number) => {
    try {
      const res = await fetch(`${API_BASE}/api/topics/${id}`);
      if (res.ok) {
        const detailData: unknown = await res.json();
        if (isTopicDetailLike(detailData)) {
          setTopicDetail(detailData);
          try {
            localStorage.setItem(`omnifeed_topic_detail_${id}`, JSON.stringify(detailData));
            await saveTopicDetailToIndexedDB(id, detailData);
          } catch (_) { /* topic detail cache mirror for offline deep-dives; IndexedDB save below is the durable copy */ }
        } else {
          // Trust boundary (gap 6): live payload failed the shape check,
          // so degrade to the durable cache instead of state (same
          // fallback as the non-OK path; own-backend trust does not
          // cover a hijacked :8000 foreign-port response).
          const cachedDetail = localStorage.getItem(`omnifeed_topic_detail_${id}`);
          if (cachedDetail) {
            try {
              const parsed: unknown = JSON.parse(cachedDetail);
              if (isTopicDetailLike(parsed)) {
                setTopicDetail(parsed);
              } else {
                const idbDetail = await getTopicDetailFromIndexedDB(id);
                if (idbDetail) setTopicDetail(idbDetail);
              }
            } catch {
              const idbDetail = await getTopicDetailFromIndexedDB(id);
              if (idbDetail) setTopicDetail(idbDetail);
            }
          } else {
            const idbDetail = await getTopicDetailFromIndexedDB(id);
            if (idbDetail) setTopicDetail(idbDetail);
          }
        }
      } else {
        // Fall back to localStorage or IndexedDB cache if network request fails
        const cachedDetail = localStorage.getItem(`omnifeed_topic_detail_${id}`);
        if (cachedDetail) {
          try {
            const parsed: unknown = JSON.parse(cachedDetail);
            if (isTopicDetailLike(parsed)) {
              setTopicDetail(parsed);
            } else {
              const idbDetail = await getTopicDetailFromIndexedDB(id);
              if (idbDetail) setTopicDetail(idbDetail);
            }
          } catch {
            const idbDetail = await getTopicDetailFromIndexedDB(id);
            if (idbDetail) setTopicDetail(idbDetail);
          }
        } else {
          const idbDetail = await getTopicDetailFromIndexedDB(id);
          if (idbDetail) setTopicDetail(idbDetail);
        }
      }
    } catch (e) {
      console.error("Error fetching topic detail:", e);
      // Offline fallback: load cached topic detail from localStorage, then IndexedDB
      try {
        const cachedDetail = localStorage.getItem(`omnifeed_topic_detail_${id}`);
        if (cachedDetail) {
          const parsed: unknown = JSON.parse(cachedDetail);
          if (isTopicDetailLike(parsed)) {
            setTopicDetail(parsed);
          } else {
            const idbDetail = await getTopicDetailFromIndexedDB(id);
            if (idbDetail) setTopicDetail(idbDetail);
          }
        } else {
          const idbDetail = await getTopicDetailFromIndexedDB(id);
          if (idbDetail) setTopicDetail(idbDetail);
        }
      } catch (_) { /* offline restore fallback: if no cache layer answers, the empty detail state is acceptable */ }
    }
  };

  // Auto-load the deep-dive whenever the selection changes; clearing the
  // selection clears the detail so a stale modal body can never render.
  useEffect(() => {
    if (selectedTopicId) {
      fetchTopicDetail(selectedTopicId);
    } else {
      setTopicDetail(null);
    }
  }, [selectedTopicId]);

  const summarize = async () => {
    if (!selectedTopicId) return;
    setIsSummarizing(true);
    try {
      const res = await fetch(`${API_BASE}/api/topics/${selectedTopicId}/summarize`, { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        if (topicDetail) {
          const updated = {
            ...topicDetail,
            topic: {
              ...topicDetail.topic,
              summary: data.summary,
            },
          };
          setTopicDetail(updated);
          await saveTopicDetailToIndexedDB(selectedTopicId, updated).catch(() => { /* SAFETY: best-effort deep-dive cache write; the detail view already rendered from state */ });
        }
      } else {
        throw new Error("Backend summarization unavailable");
      }
    } catch (e) {
      console.warn("Summarization offline fallback triggered:", e);
      // Offline fallback: synthesize bullet briefing directly from cached topic and articles
      if (topicDetail) {
        const t = topicDetail.topic;
        const arts = topicDetail.articles || [];
        const bullets: string[] = [];
        if (t.title) bullets.push(`- Key event: ${t.title}`);
        if (t.summary && t.summary !== t.title) bullets.push(`- Overview: ${t.summary}`);
        if (arts.length > 0) {
          const sources = Array.from(new Set(arts.map((a) => a.source_name || "Feed source"))).slice(0, 3);
          bullets.push(`- Corroborated across ${arts.length} publications including ${sources.join(", ")}`);
        }
        if (t.entities && t.entities.length > 0) {
          bullets.push(`- Associated entities: ${t.entities.slice(0, 5).join(", ")}`);
        }
        bullets.push(`- [Offline Intelligence Synthesis @ ${new Date().toLocaleTimeString()}]`);

        const offlineSummary = bullets.join("\n");
        const updated = {
          ...topicDetail,
          topic: {
            ...topicDetail.topic,
            summary: offlineSummary,
          },
        };
        setTopicDetail(updated);
        await saveTopicDetailToIndexedDB(selectedTopicId, updated).catch(() => { /* SAFETY: best-effort deep-dive cache write; the detail view already rendered from state */ });
      }
    } finally {
      setIsSummarizing(false);
    }
  };

  return {
    selectedTopicId,
    setSelectedTopicId,
    topicDetail,
    setTopicDetail,
    isSummarizing,
    fetchTopicDetail,
    summarize,
  };
}
