import { useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import {
  clearOfflineIndexedDB,
  getOfflineStorageMetrics,
  getStorageQuotaEstimate,
  getSyncAuditHistory,
  importOfflineVault,
  compactOfflineVault,
  getTopicsFromIndexedDB,
  getBookmarksFromIndexedDB,
  getSourcesFromIndexedDB,
  getBookmarkAnnotationsFromIndexedDB,
  getSyncQueueFromIndexedDB,
  saveSyncQueueToIndexedDB,
  saveTopicDetailToIndexedDB,
  type BookmarkAnnotation,
  type SyncAuditEntry,
} from "../utils/offlineStore";
import type { FeedSource } from "./useFeedSources";
import { API_BASE } from "../utils/apiBase";

/**
 * Offline vault management (v1.0.21 Dashboard decomposition).
 *
 * Owns the offline-cache modal state (open flag, storage metrics, browser
 * quota) and every action inside it: vault export/import, compaction, purge,
 * deep-dive pre-caching, and the metrics refresh. This is the persistence
 * contract for the "offline intelligence archive" as one unit: IndexedDB is
 * canonical, localStorage is the best-effort mirror, and every restore path
 * (import) writes BOTH before reporting success.
 *
 * Failure policy (carried over from the v1.0.15 hardening): the export and
 * import handlers are fail-closed - they alert and leave state intact rather
 * than throwing into React. The bulk pre-cache isolates per-topic failures so
 * one dead feed cannot abort a warm-up.
 */

export interface OfflineMetrics {
  topicCount: number;
  detailCount: number;
  sourceCount: number;
  estimatedBytes: number;
}

export interface StorageQuota {
  usageBytes: number;
  quotaBytes: number;
  percentUsed: number;
}

export interface OfflineVaultDeps {
  /** Raw alert setter (page's setLiveAlert); the hook handles auto-clearing. */
  onAlert: (_msg: string | null) => void;
  /** Current topic list: source for bulk deep-dive pre-caching. */
  topics: Array<{ id: number }>;
  /** Live state used as export fallbacks when IndexedDB mirrors are empty. */
  bookmarkedIds: number[];
  feedSources: FeedSource[];
  bookmarkAnnotations: Record<number, BookmarkAnnotation>;
  /** Restore targets for import (state + localStorage mirrors). */
  setBookmarkedIds: Dispatch<SetStateAction<number[]>>;
  setFeedSources: Dispatch<SetStateAction<FeedSource[]>>;
  setBookmarkAnnotations: Dispatch<SetStateAction<Record<number, BookmarkAnnotation>>>;
  setPendingSyncCount: Dispatch<SetStateAction<number>>;
  setSyncAuditLogs: (_logs: SyncAuditEntry[]) => void;
  /** Re-fetch topics from the API after an import restores IndexedDB. */
  fetchTopics: () => void;
}

export function useOfflineVault(deps: OfflineVaultDeps) {
  const [showOfflineModal, setShowOfflineModal] = useState(false);
  const [offlineMetrics, setOfflineMetrics] = useState<OfflineMetrics>({
    topicCount: 0,
    detailCount: 0,
    sourceCount: 0,
    estimatedBytes: 0,
  });
  const [storageQuota, setStorageQuota] = useState<StorageQuota>({
    usageBytes: 0,
    quotaBytes: 0,
    percentUsed: 0,
  });

  const alertTemporarily = (msg: string, ttlMs = 3500) => {
    deps.onAlert(msg);
    setTimeout(() => deps.onAlert(null), ttlMs);
  };

  /** Reload metrics + quota after any mutation so the modal reflects truth. */
  const refreshMetrics = async () => {
    const [m, q] = await Promise.all([getOfflineStorageMetrics(), getStorageQuotaEstimate()]);
    setOfflineMetrics(m);
    setStorageQuota(q);
  };

  /** Cache-button handler: gather all telemetry before the modal mounts. */
  const openOfflineModal = async () => {
    const [metrics, quota, auditLogs] = await Promise.all([
      getOfflineStorageMetrics(),
      getStorageQuotaEstimate(),
      getSyncAuditHistory(20),
    ]);
    setOfflineMetrics(metrics);
    setStorageQuota(quota);
    deps.setSyncAuditLogs(auditLogs);
    setShowOfflineModal(true);
  };

  /**
   * Export the offline vault as a dated JSON download. Fail-closed: reads
   * five IndexedDB stores plus localStorage fallbacks; any rejection would
   * otherwise be an unhandled promise and the button a silent no-op.
   */
  const exportVault = async () => {
    try {
      const idbTopics = await getTopicsFromIndexedDB();
      const idbBookmarks = await getBookmarksFromIndexedDB();
      const idbSources = await getSourcesFromIndexedDB();
      const idbNotes = await getBookmarkAnnotationsFromIndexedDB();
      const idbQueue = await getSyncQueueFromIndexedDB();
      const bookmarksToSave = idbBookmarks.length > 0 ? idbBookmarks : deps.bookmarkedIds;
      const sourcesToSave = idbSources.length > 0 ? idbSources : deps.feedSources;
      const notesList = Object.values(idbNotes).length > 0 ? Object.values(idbNotes) : Object.values(deps.bookmarkAnnotations);
      // Trust boundary: poisoned queue mirror degrades to empty in the export.
      const parsedExportQueue: unknown = JSON.parse(localStorage.getItem("omnifeed_sync_queue") || "[]");
      const queueToSave = idbQueue.length > 0 ? idbQueue : (Array.isArray(parsedExportQueue) ? parsedExportQueue : []);
      const blob = new Blob(
        [
          JSON.stringify(
            {
              exported_at: new Date().toISOString(),
              topics: idbTopics,
              bookmarks: bookmarksToSave,
              sources: sourcesToSave,
              annotations: notesList,
              syncQueue: queueToSave,
            },
            null,
            2
          ),
        ],
        { type: "application/json" }
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `omnifeed_offline_vault_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(`Failed to export vault: ${err instanceof Error ? err.message : "unknown error"}`);
    }
  };

  /**
   * Import a vault JSON. Restores IndexedDB first (canonical), then mirrors
   * bookmarks/sources/annotations/sync-queue into React state + localStorage.
   * Fail-closed on malformed JSON or a rejected restore.
   */
  const importVault = async (file: File | null | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed: any = JSON.parse(text);
      // Trust boundary: a vault file that parses to null/a string/an array
      // is malformed — fail closed to the import alert instead of crashing
      // on property access below.
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Malformed vault JSON");
      const result = await importOfflineVault(parsed);
      deps.fetchTopics();
      if (Array.isArray(parsed.bookmarks) && parsed.bookmarks.length > 0) {
        deps.setBookmarkedIds(parsed.bookmarks);
        localStorage.setItem("omnifeed_bookmarks", JSON.stringify(parsed.bookmarks));
      }
      if (Array.isArray(parsed.sources) && parsed.sources.length > 0) {
        deps.setFeedSources(parsed.sources);
        localStorage.setItem("omnifeed_sources_cache", JSON.stringify(parsed.sources));
      }
      if (Array.isArray(parsed.annotations) && parsed.annotations.length > 0) {
        const noteMap: Record<number, BookmarkAnnotation> = {};
        for (const a of parsed.annotations) {
          if (a && a.topic_id) noteMap[a.topic_id] = a;
        }
        deps.setBookmarkAnnotations((prev) => {
          const merged = { ...prev, ...noteMap };
          localStorage.setItem("omnifeed_bookmark_annotations", JSON.stringify(merged));
          return merged;
        });
      }
      if (Array.isArray(parsed.syncQueue) && parsed.syncQueue.length > 0) {
        localStorage.setItem("omnifeed_sync_queue", JSON.stringify(parsed.syncQueue));
        await saveSyncQueueToIndexedDB(parsed.syncQueue);
        deps.setPendingSyncCount(parsed.syncQueue.length);
      }
      const metrics = await getOfflineStorageMetrics();
      setOfflineMetrics(metrics);
      alertTemporarily(
        `Vault imported: ${result.topicsImported} topics, ${result.sourcesImported || 0} feeds, ${result.annotationsImported || 0} notes, ${result.bookmarksImported || 0} bookmarks, and ${result.syncQueueImported || 0} queued actions restored.`,
        3000
      );
    } catch {
      alert("Failed to import vault file. Ensure it is a valid JSON vault.");
    }
  };

  /** Prune oldest unbookmarked detail caches (bookmarks/notes/queue survive). */
  const compactVault = async () => {
    const result = await compactOfflineVault(30);
    await refreshMetrics();
    alertTemporarily(`🗜️ Compacted vault: pruned ${result.detailsPruned} unbookmarked detail caches (${result.remainingDetails} preserved)`);
  };

  /** Destructive: wipe IndexedDB + localStorage mirrors after confirmation. */
  const purgeCache = async () => {
    if (confirm("Purge IndexedDB and LocalStorage offline caches? Fresh data will be cached on subsequent requests.")) {
      await clearOfflineIndexedDB();
      localStorage.removeItem("omnifeed_cached_topics");
      await refreshMetrics();
    }
  };

  /**
   * Bulk warm-up: persist every topic's deep-dive into IndexedDB. Per-topic
   * isolation: one failed fetch must not abort the rest of the run.
   */
  const precacheDeepDives = async () => {
    deps.onAlert("Pre-caching all topic deep-dives for offline inspection...");
    let cachedCount = 0;
    for (const t of deps.topics) {
      try {
        const res = await fetch(`${API_BASE}/api/topics/${t.id}`);
        if (res.ok) {
          const data = await res.json();
          await saveTopicDetailToIndexedDB(t.id, data);
          cachedCount += 1;
        }
      } catch (_) {
        /* per-topic isolation: one failed pre-cache must not abort the rest of the bulk warm-up */
      }
    }
    const m = await getOfflineStorageMetrics();
    setOfflineMetrics(m);
    alertTemporarily(`Successfully pre-cached ${cachedCount} topic deep-dives!`);
  };

  return {
    showOfflineModal,
    setShowOfflineModal,
    offlineMetrics,
    // Exposed for useSyncEngine, which refreshes storage telemetry after
    // sync cycles (cross-hook state by necessity; the hook still owns it).
    setOfflineMetrics,
    storageQuota,
    openOfflineModal,
    refreshMetrics,
    exportVault,
    importVault,
    compactVault,
    purgeCache,
    precacheDeepDives,
  };
}
