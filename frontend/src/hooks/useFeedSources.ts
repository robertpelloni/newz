// useFeedSources — feed management state + actions (Dashboard decomposition, v1.0.22).
//
// Extracted from page.tsx: the sources/health summary state (including the
// toolbar badge data), the subscribe form state, and every feed action:
// add / delete / ping / heartbeat / ping-all / OPML export+import. The
// sources load path (`refreshSources`) now lives here with its full
// API -> IndexedDB -> localStorage fallback chain, so fetchSystemData only
// orchestrates its own status+pulse concerns.
//
// WRITES BOTH CACHES on every mutation (localStorage "omnifeed_sources_cache"
// + IndexedDB via saveSourcesToIndexedDB) because the read path prefers
// IndexedDB and falls back to localStorage only when IDB is empty; a write
// that touched only one store could return stale rows offline. Status-only
// mirrors (ping/heartbeat/ping-all) write localStorage alone and are marked
// reconstructible from /api/sources.
//
// Offline add/delete are ENQUEUED (reconcileSyncQueue for adds: re-queueing
// the same feed offline used to stack duplicates; it dedupes by payload URL)
// so the mutation replays once connectivity returns.

import { Dispatch, SetStateAction, useState } from "react";
import { API_BASE } from "../utils/apiBase";
import {
  reconcileSyncQueue,
  saveSourcesToIndexedDB,
  saveSyncQueueToIndexedDB,
  getSourcesFromIndexedDB,
} from "../utils/offlineStore";
import type { SyncQueueAction } from "../utils/offlineStore";

// Source row shape shared with useOfflineVault (vault export lists sources).
export interface FeedSource {
  id: number;
  name: string;
  type: string;
  url: string;
  active: boolean;
  article_count?: number;
  status?: string;
  latency_ms?: number;
}

export interface FeedHealthSummary {
  total: number;
  healthy: number;
  degraded: number;
  unreachable: number;
  uptimePct: number;
  avgLatency: number;
}

/** One dead-letter row from /api/ingestion/failures (v1.0.31). nullables
 * mirror the backend dict payload; created_at/resolved_at are ISO strings. */
export interface IngestionFailure {
  id: number;
  source_label: string | null;
  source_url: string | null;
  error_class: string | null;
  http_status: number | null;
  message: string | null;
  created_at: string | null;
  resolved_at: string | null;
}

export interface UseFeedSourcesOpts {
  isOffline: boolean;
  /** Live-status alert surface (page-level setLiveAlert). */
  onAlert: (_msg: string | null) => void;
  /** Lazy access to useSyncEngine's setPendingSyncCount (hook runs after this one). */
  setPendingSyncCount: () => Dispatch<SetStateAction<number>>;
}

export interface UseFeedSourcesResult {
  feedSources: FeedSource[];
  setFeedSources: Dispatch<SetStateAction<FeedSource[]>>;
  feedHealthSummary: FeedHealthSummary | null;
  showFeedsModal: boolean;
  setShowFeedsModal: Dispatch<SetStateAction<boolean>>;
  newFeedName: string;
  setNewFeedName: Dispatch<SetStateAction<string>>;
  newFeedUrl: string;
  setNewFeedUrl: Dispatch<SetStateAction<string>>;
  newFeedType: string;
  setNewFeedType: Dispatch<SetStateAction<string>>;
  feedSubmitError: string | null;
  setFeedSubmitError: Dispatch<SetStateAction<string | null>>;
  isAddingFeed: boolean;
  pingingSourceId: number | null;
  /** Open (unresolved) ingestion dead-letter rows, newest first. */
  ingestionFailures: IngestionFailure[];
  /** Count of open failures - drives the modal's warning badge. */
  ingestionFailuresOpen: number;
  fetchIngestionFailures: () => Promise<void>;
  refreshSources: () => Promise<void>;
  addFeed: (_e: React.FormEvent) => Promise<void>;
  deleteFeed: (_id: number) => Promise<void>;
  pingSource: (_id: number) => Promise<void>;
  heartbeat: () => Promise<void>;
  pingAll: () => Promise<void>;
  exportOpml: () => void;
  importOpml: (_file: File) => Promise<void>;
}



// The health-summary payload from /api/sources/health-summary and
// /api/sources/heartbeat maps onto the badge shape (long field names -> short).
const mapHealth = (data: {
  total_sources: number;
  healthy_count: number;
  degraded_count: number;
  unreachable_count: number;
  uptime_percentage: number;
  average_latency_ms: number;
}): FeedHealthSummary => ({
  total: data.total_sources,
  healthy: data.healthy_count,
  degraded: data.degraded_count,
  unreachable: data.unreachable_count,
  uptimePct: data.uptime_percentage,
  avgLatency: data.average_latency_ms,
});

export function useFeedSources(opts: UseFeedSourcesOpts): UseFeedSourcesResult {
  const { isOffline, onAlert, setPendingSyncCount } = opts;

  const [showFeedsModal, setShowFeedsModal] = useState<boolean>(false);
  const [feedSources, setFeedSources] = useState<FeedSource[]>([]);
  const [feedHealthSummary, setFeedHealthSummary] = useState<FeedHealthSummary | null>(null);
  const [ingestionFailures, setIngestionFailures] = useState<IngestionFailure[]>([]);
  const [ingestionFailuresOpen, setIngestionFailuresOpen] = useState<number>(0);
  const [newFeedName, setNewFeedName] = useState<string>("");
  const [newFeedUrl, setNewFeedUrl] = useState<string>("");

  const [newFeedType, setNewFeedType] = useState<string>("tech");
  const [feedSubmitError, setFeedSubmitError] = useState<string | null>(null);
  const [isAddingFeed, setIsAddingFeed] = useState<boolean>(false);
  const [pingingSourceId, setPingingSourceId] = useState<number | null>(null);

  // Mutation mirroring helper: write both caches so the offline read path
  // (IndexedDB first, localStorage fallback) sees the same rows regardless
  // of which store the next reader picks.
  const mirrorSources = async (updated: FeedSource[]) => {
    try {
      localStorage.setItem("omnifeed_sources_cache", JSON.stringify(updated));
    } catch (_) { /* full-quota mirror attempt; IndexedDB copy below is authoritative */ }
    await saveSourcesToIndexedDB(updated);
  };

  // Load path extracted from fetchSystemData: sources + health summary with
  // the offline fallback chain (API -> IndexedDB -> localStorage mirror).
  // Self-contained try/catch: a sources failure must not take down the
  // status/pulse loads that previously shared the outer catch.
  const fetchIngestionFailures = async () => {
    // v1.0.31 dead-letter telemetry. Advisory by contract: offline or failing
    // refreshes keep the last known list on screen and must never block the
    // sources list or the modal (same tolerance as the health summary).
    try {
      const res = await fetch(`${API_BASE}/api/ingestion/failures?limit=25`);
      if (res.ok) {
        const data = await res.json();
        setIngestionFailures(Array.isArray(data.failures) ? data.failures : []);
        setIngestionFailuresOpen(Number(data.total_open) || 0);
      }
    } catch {
      // SAFETY: advisory telemetry only - last known list stays visible.
    }
  };

  const refreshSources = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/sources`);
      if (res.ok) {
        // Trust boundary (v1.0.36 hardening): /api/sources MUST return a JSON
        // array. A foreign listener on the API port (observed 2026-12-09: a
        // non-Omnifeed Go service answered localhost:8000 with its own JSON
        // OBJECT) used to flow unguarded into state and crash the sidebar's
        // sources.slice() - blanking the whole dashboard to the error
        // boundary. Only arrays enter state and the mirrors.
        const sourcesData = await res.json();
        if (Array.isArray(sourcesData)) {
          setFeedSources(sourcesData);
          await mirrorSources(sourcesData);
        }
      }
    } catch {
      const idbSources = await getSourcesFromIndexedDB();
      if (Array.isArray(idbSources) && idbSources.length > 0) {
        setFeedSources(idbSources);
      } else {
        const cached = localStorage.getItem("omnifeed_sources_cache");
        if (cached) {
          // Same trust-boundary rule as the live path: cached bytes are only
          // trusted if they parse to an array (a poisoned entry degrades to
          // empty, not to a dashboard-killing crash).
          try {
            const parsed = JSON.parse(cached);
            if (Array.isArray(parsed)) setFeedSources(parsed);
          } catch { /* stale/corrupt cache entry is discarded and refetched live */ }
        }
      }
    }

    // Health summary is background telemetry: fire-and-forget with its own
    // cached mirror so the toolbar badge survives restarts.
    fetch(`${API_BASE}/api/sources/health-summary`)
      .then((r) => (r.ok ? r.json() : null))
      .then((health) => {
        if (health) {
          setFeedHealthSummary(mapHealth(health));
          try {
            localStorage.setItem("omnifeed_sources_health_summary", JSON.stringify(health));
          } catch (_) { /* health summary cache mirror; live badge state comes from the fetch result */ }
        }
      })
      .catch(() => { /* SAFETY: background telemetry refresh failure is tolerable; the outer catch covers source loading */ });

    // Dead-letter panel refresh rides the same load path as the sources list,
    // so opening the modal or hitting Refresh updates both together.
    fetchIngestionFailures();
  };

  const addFeed = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedSubmitError(null);
    if (!newFeedName.trim() || !newFeedUrl.trim()) {
      setFeedSubmitError("Please specify both a feed name and a valid URL.");
      return;
    }
    setIsAddingFeed(true);
    try {
      if (isOffline) {
        // Enqueue feed subscription while offline
        const simulatedSource: FeedSource = {
          id: Date.now(),
          name: newFeedName.trim(),
          url: newFeedUrl.trim(),
          type: newFeedType,
          active: true,
          article_count: 0,
        };
        const updated = [...feedSources, simulatedSource];
        setFeedSources(updated);
        await mirrorSources(updated);

        // Reconcile instead of blind-push: re-queueing the same feed offline
        // used to stack duplicates (reconcileSyncQueue dedupes by payload URL).
        // Trust boundary: poisoned queue mirror degrades to empty.
        const parsedOfflineQueue: unknown = JSON.parse(localStorage.getItem("omnifeed_sync_queue") || "[]");
        const queue: Array<SyncQueueAction> = Array.isArray(parsedOfflineQueue) ? parsedOfflineQueue : [];
        const merged = reconcileSyncQueue(queue, [{
          type: "add_feed",
          timestamp: new Date().toISOString(),
          payload: {
            name: newFeedName.trim(),
            url: newFeedUrl.trim(),
            type: newFeedType,
          },
        }]);
        localStorage.setItem("omnifeed_sync_queue", JSON.stringify(merged));
        await saveSyncQueueToIndexedDB(merged);
        setPendingSyncCount()(merged.length);
        setNewFeedName("");
        setNewFeedUrl("");
        onAlert("Feed subscription queued for sync once back online.");
        setTimeout(() => onAlert(null), 3000);
      } else {
        const res = await fetch(`${API_BASE}/api/sources`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: newFeedName.trim(),
            url: newFeedUrl.trim(),
            type: newFeedType,
          }),
        });
        if (!res.ok) {
          const err = await res.json();
          setFeedSubmitError(err.detail || "Failed to register feed.");
        } else {
          const created = await res.json();
          const updated = [...feedSources.filter((s) => s.id !== created.id), created];
          setFeedSources(updated);
          await mirrorSources(updated);
          setNewFeedName("");
          setNewFeedUrl("");
        }
      }
    } catch {
      // If network fails during online attempt, gracefully enqueue
      // (reconciled: a retried offline add must not stack duplicate entries).
      // Trust boundary: poisoned queue mirror degrades to empty.
      const parsedRetryQueue: unknown = JSON.parse(localStorage.getItem("omnifeed_sync_queue") || "[]");
      const queue: Array<SyncQueueAction> = Array.isArray(parsedRetryQueue) ? parsedRetryQueue : [];
      const merged = reconcileSyncQueue(queue, [{
        type: "add_feed",
        timestamp: new Date().toISOString(),
        payload: {
          name: newFeedName.trim(),
          url: newFeedUrl.trim(),
          type: newFeedType,
        },
      }]);
      localStorage.setItem("omnifeed_sync_queue", JSON.stringify(merged));
      setPendingSyncCount()(merged.length);
      onAlert("Network unreachable: Feed queued for background sync.");
      setTimeout(() => onAlert(null), 3000);
    } finally {
      setIsAddingFeed(false);
    }
  };

  const pingSource = async (id: number) => {
    setPingingSourceId(id);
    try {
      const res = await fetch(`${API_BASE}/api/sources/${id}/ping`, { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setFeedSources((prev) => {
          const updated = prev.map((s) =>
            s.id === id ? { ...s, status: data.status, latency_ms: data.latency_ms } : s
          );
          try {
            localStorage.setItem("omnifeed_sources_cache", JSON.stringify(updated));
          } catch (_) { /* per-source status mirror; reconstructible from /api/sources on reload */ }
          return updated;
        });
      }
    } catch (e) {
      console.error("Feed ping failed:", e);
      setFeedSources((prev) => {
        const updated = prev.map((s) => (s.id === id ? { ...s, status: "unreachable" } : s));
        try {
          localStorage.setItem("omnifeed_sources_cache", JSON.stringify(updated));
        } catch (_) { /* offline status fallback mirror; reconstructible from /api/sources on reload */ }
        return updated;
      });
    } finally {
      setPingingSourceId(null);
    }
  };

  const deleteFeed = async (id: number) => {
    if (!confirm("Are you sure you want to unsubscribe from this feed source?")) return;
    try {
      if (isOffline) {
        const updated = feedSources.filter((s) => s.id !== id);
        setFeedSources(updated);
        await mirrorSources(updated);

        // Trust boundary: poisoned queue mirror degrades to empty.
        const parsedDeleteQueue: unknown = JSON.parse(localStorage.getItem("omnifeed_sync_queue") || "[]");
        const queue: Array<SyncQueueAction> = Array.isArray(parsedDeleteQueue) ? parsedDeleteQueue : [];
        queue.push({
          type: "delete_feed",
          timestamp: new Date().toISOString(),
          source_id: id,
        });
        localStorage.setItem("omnifeed_sync_queue", JSON.stringify(queue));
        await saveSyncQueueToIndexedDB(queue);
        setPendingSyncCount()(queue.length);
        onAlert("Feed removal queued for sync once back online.");
        setTimeout(() => onAlert(null), 3000);
      } else {
        const res = await fetch(`${API_BASE}/api/sources/${id}`, { method: "DELETE" });
        if (res.ok) {
          const updated = feedSources.filter((s) => s.id !== id);
          setFeedSources(updated);
          await mirrorSources(updated);
        }
      }
    } catch (e) {
      console.error("Failed to delete feed:", e);
    }
  };

  const heartbeat = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/sources/heartbeat`, { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setFeedHealthSummary(mapHealth(data));
        if (Array.isArray(data.sources)) {
          setFeedSources((prev) => {
            const updated = prev.map((s) => {
              const found = data.sources.find((p: { id: number }) => p.id === s.id);
              return found ? { ...s, status: found.status, latency_ms: found.latency_ms } : s;
            });
            try {
              localStorage.setItem("omnifeed_sources_cache", JSON.stringify(updated));
            } catch (_) { /* source status mirror during pipeline refresh; reconstructible from /api/sources */ }
            return updated;
          });
        }
        onAlert(`💓 Heartbeat completed: ${data.uptime_percentage}% uptime across ${data.total_sources} feeds (${data.average_latency_ms}ms avg)`);
        setTimeout(() => onAlert(null), 3500);
      }
    } catch (e) {
      console.error("Heartbeat probe failed:", e);
    }
  };

  const pingAll = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/sources/ping-all`, { method: "POST" });
      if (res.ok) {
        const pingResults: Array<{ id: number; status: string; latency_ms: number }> = await res.json();
        setFeedSources((prev) => {
          const updated = prev.map((s) => {
            const found = pingResults.find((p) => p.id === s.id);
            return found ? { ...s, status: found.status, latency_ms: found.latency_ms } : s;
          });
          try {
            localStorage.setItem("omnifeed_sources_cache", JSON.stringify(updated));
          } catch (_) { /* source status mirror during pipeline refresh; reconstructible from /api/sources */ }
          return updated;
        });
        onAlert("Health diagnostics updated for all feed sources.");
        setTimeout(() => onAlert(null), 3000);
      }
    } catch (e) {
      console.error("Bulk ping failed:", e);
    }
  };

  // OPML export: plain download via anchor; the backend serializes /api/sources/opml.
  const exportOpml = () => {
    const downloadUrl = `${API_BASE}/api/sources/opml`;
    const a = document.createElement("a");
    a.href = downloadUrl;
    a.download = `omnifeed-subscriptions-${new Date().toISOString().slice(0, 10)}.opml`;
    a.click();
    onAlert("OPML subscriptions exported successfully!");
    setTimeout(() => onAlert(null), 3000);
  };

  const importOpml = async (file: File) => {
    try {
      const xmlContent = await file.text();
      const res = await fetch(`${API_BASE}/api/sources/opml`, {
        method: "POST",
        headers: { "Content-Type": "application/xml" },
        body: xmlContent,
      });
      if (res.ok) {
        const data = await res.json();
        onAlert(`Imported ${data.imported_count} new feeds (${data.existing_count} existing).`);
        setTimeout(() => onAlert(null), 4000);
        await refreshSources();
      } else {
        const errData = await res.json();
        onAlert(`OPML import failed: ${errData.detail || "Invalid format"}`);
        setTimeout(() => onAlert(null), 4000);
      }
    } catch {
      onAlert("Failed to process OPML file.");
      setTimeout(() => onAlert(null), 3000);
    }
  };

  return {
    feedSources,
    setFeedSources,
    feedHealthSummary,
    showFeedsModal,
    setShowFeedsModal,
    newFeedName,
    setNewFeedName,
    newFeedUrl,
    setNewFeedUrl,
    newFeedType,
    setNewFeedType,
    feedSubmitError,
    setFeedSubmitError,
    isAddingFeed,
    pingingSourceId,
    ingestionFailures,
    ingestionFailuresOpen,
    fetchIngestionFailures,
    refreshSources,
    addFeed,
    deleteFeed,
    pingSource,
    heartbeat,
    pingAll,
    exportOpml,
    importOpml,
  };
}
