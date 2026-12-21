import { useEffect, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import {
  getSyncQueueFromIndexedDB,
  saveSyncQueueToIndexedDB,
  saveTopicsToIndexedDB,
  saveTopicDetailToIndexedDB,
  recordSyncAuditEntry,
  getSyncAuditHistory,
  getOfflineStorageMetrics,
  SyncQueueAction,
  SyncAuditEntry,
} from "../utils/offlineStore";
import { API_BASE } from "../utils/apiBase";
import type { Topic, SystemStatus } from "../app/page";

export type AutopilotStats = { runCount: number; lastRun: string | null };
export type OfflineMetrics = {
  topicCount: number;
  detailCount: number;
  sourceCount: number;
  estimatedBytes: number;
};

/**
 * The sync engine: offline action-queue bookkeeping and replay, the
 * incremental delta sync, the orchestrated pipeline job, and the 60s sync
 * cadence.
 *
 * Why a hook: this was ~280 lines across four closures in Dashboard() plus a
 * THIRD verbatim copy of the replay loop inlined in the Replay button's JSX.
 * There is now exactly one replay implementation. The 60s cadence also moved
 * here out of the WebSocket effect: that effect has `[]` deps, so its
 * interval captured `autopilotEnabled`/`isOffline` at their mount values -
 * flipping the Autopilot toggle never changed what the interval did (it
 * kept firing delta syncs forever). The cadence effect below tracks those
 * values as real dependencies, which is the actual intended behavior.
 *
 * Injected deps instead of reaching for Dashboard state keeps this testable
 * and matches the house convention (see useBookmarks): state this hook owns
 * (isSyncingDelta, lastSyncTime, networkPingLatency, pendingSyncCount) is
 * returned for display; everything else arrives through opts.
 */
export function useSyncEngine(opts: {
  activeCategory: string;
  pageSize: number;
  autopilotEnabled: boolean;
  isOffline: boolean;
  setTopics: Dispatch<SetStateAction<Topic[]>>;
  setStatus: Dispatch<SetStateAction<SystemStatus | null>>;
  setAutopilotStats: Dispatch<SetStateAction<AutopilotStats>>;
  setOfflineMetrics: Dispatch<SetStateAction<OfflineMetrics>>;
  setSyncAuditLogs: Dispatch<SetStateAction<SyncAuditEntry[]>>;
  // `_` prefix on the type-signature params: documentation-only params that
  // core no-unused-vars cannot see as used (config allows /^_/).
  setLiveAlert: (_msg: string | null) => void;
  setIsOffline: (_v: boolean) => void;
  fetchTopics: () => void;
  fetchSystemData: () => void;
}) {
  const {
    activeCategory,
    pageSize,
    autopilotEnabled,
    isOffline,
    setTopics,
    setStatus,
    setAutopilotStats,
    setOfflineMetrics,
    setSyncAuditLogs,
    setLiveAlert,
    setIsOffline,
    fetchTopics,
    fetchSystemData,
  } = opts;

  const [isSyncingDelta, setIsSyncingDelta] = useState<boolean>(false);
  const [lastSyncTime, setLastSyncTime] = useState<string | null>(null);
  const [networkPingLatency, setNetworkPingLatency] = useState<number | null>(null);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);

  // ---- Offline action queue -------------------------------------------

  /**
   * Seed the pending-actions badge from storage. localStorage is read first
   * (synchronous, instant paint) with IndexedDB as the durable fallback that
   * also re-seeds the mirror.
   */
  const checkSyncQueue = async () => {
    try {
      // Trust boundary: a poisoned queue mirror (valid JSON, wrong shape)
      // degrades to empty instead of breaking the badge count.
      const parsedQueue: unknown = JSON.parse(localStorage.getItem("omnifeed_sync_queue") || "[]");
      let queue: Array<SyncQueueAction> = Array.isArray(parsedQueue) ? parsedQueue : [];
      if (queue.length === 0) {
        const idbQueue = await getSyncQueueFromIndexedDB();
        if (idbQueue.length > 0) {
          queue = idbQueue;
          localStorage.setItem("omnifeed_sync_queue", JSON.stringify(idbQueue));
        }
      }
      setPendingSyncCount(queue.length);
    } catch (_) { /* queue mirror is reconstructible from IndexedDB; live count still renders from React state */ }
  };

  /**
   * Drain the offline queue against the API. The ONE canonical replay path
   * (a second verbatim copy used to live inside the Replay button's JSX and
   * a third inside the mount effect - both folded in here).
   *
   * Per-action failure is retried in place: the action stays in the queue
   * with an incremented retry_count until it succeeds or hits 5 attempts,
   * so one flaky action cannot drop the rest of the queue.
   */
  const replayOfflineQueue = async () => {
    setIsOffline(false);
    try {
      const parsedReplayQueue: unknown = JSON.parse(localStorage.getItem("omnifeed_sync_queue") || "[]");
      let queue: Array<SyncQueueAction> = Array.isArray(parsedReplayQueue) ? parsedReplayQueue : [];
      if (queue.length === 0) {
        const idbQueue = await getSyncQueueFromIndexedDB();
        if (idbQueue.length > 0) {
          queue = idbQueue;
        }
      }
      if (queue.length > 0) {
        setLiveAlert(`Replaying ${queue.length} offline queued actions...`);
        const remaining: Array<SyncQueueAction> = [];
        for (const action of queue) {
          try {
            if (action.type === "sync_feeds") {
              const res = await fetch(`${API_BASE}/api/actions/sync`, { method: "POST" });
              if (!res.ok) throw new Error("Sync failed");
              await recordSyncAuditEntry({
                action_type: "sync_feeds",
                status: "synced",
                details: "Ingestion pipeline triggered successfully",
                timestamp: new Date().toISOString(),
              });
            } else if (action.type === "add_feed" && action.payload) {
              const res = await fetch(`${API_BASE}/api/sources`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(action.payload),
              });
              if (!res.ok) throw new Error("Add feed failed");
              await recordSyncAuditEntry({
                action_type: "add_feed",
                status: "synced",
                details: `Feed "${action.payload.name}" added (${action.payload.url})`,
                timestamp: new Date().toISOString(),
              });
            } else if (action.type === "delete_feed" && action.source_id) {
              const res = await fetch(`${API_BASE}/api/sources/${action.source_id}`, {
                method: "DELETE",
              });
              if (!res.ok) throw new Error("Delete feed failed");
              await recordSyncAuditEntry({
                action_type: "delete_feed",
                status: "synced",
                details: `Source ID ${action.source_id} removed`,
                timestamp: new Date().toISOString(),
              });
            }
          } catch (err: any) {
            // If an intermittent drop occurs during replay, increment retry count and retain
            const retryCount = (action.retry_count || 0) + 1;
            const failedAction: SyncQueueAction = {
              ...action,
              retry_count: retryCount,
              status: retryCount >= 5 ? "failed" : "pending",
              last_error: err?.message || "Network unreachable",
            };
            remaining.push(failedAction);
            await recordSyncAuditEntry({
              action_type: action.type,
              status: "failed",
              details: `Replay error (retry #${retryCount}): ${err?.message || "Unknown error"}`,
              timestamp: new Date().toISOString(),
            });
          }
        }
        if (remaining.length > 0) {
          localStorage.setItem("omnifeed_sync_queue", JSON.stringify(remaining));
          await saveSyncQueueToIndexedDB(remaining);
          setPendingSyncCount(remaining.length);
          setLiveAlert(`Partial connection: ${remaining.length} action(s) retained in queue.`);
        } else {
          localStorage.removeItem("omnifeed_sync_queue");
          await saveSyncQueueToIndexedDB([]);
          setPendingSyncCount(0);
          setLiveAlert("All offline queued actions synchronized successfully!");
        }
        fetchSystemData();
        fetchTopics();
        setLastSyncTime(new Date().toLocaleTimeString());
        // The Replay modal shows metrics + audit side by side; refresh both
        // so a manual replay immediately reflects the drained queue. (The old
        // button-local copy refreshed metrics; the effect-local copy refreshed
        // audit; the canonical path now does both.)
        const [metrics, auditLogs] = await Promise.all([
          getOfflineStorageMetrics(),
          getSyncAuditHistory(15),
        ]);
        setOfflineMetrics(metrics);
        setSyncAuditLogs(auditLogs);
        setTimeout(() => setLiveAlert(null), 3500);
      }
    } catch (_) { /* storage read/write failure leaves the queue as-is; the badge and next replay still work */ }
  };

  // Seed the badge once on mount (previously a call at the top of the
  // Dashboard mount effect).
  useEffect(() => {
    checkSyncQueue();
    // Deliberate: mount-only seed, matches previous behavior. (The
    // react-hooks/exhaustive-deps rule is not part of this lint config.)
  }, []);

  // ---- Incremental delta sync ----------------------------------------

  /**
   * Pull only what changed since the last delta sync and pre-cache deep-dive
   * payloads so offline mode has full detail available. Measures and reports
   * round-trip latency for the network diagnostics badge.
   */
  const triggerIncrementalDeltaSync = async () => {
    if (isSyncingDelta) return;
    setIsSyncingDelta(true);
    const pingStart = Date.now();
    try {
      const lastCheck = localStorage.getItem("omnifeed_last_delta_sync");
      const url = new URL(`${API_BASE}/api/topics/delta`);
      url.searchParams.append("limit", "25");
      url.searchParams.append("include_details", "true");
      if (activeCategory && activeCategory !== "All") {
        url.searchParams.append("category", activeCategory);
      }
      if (lastCheck) {
        url.searchParams.append("since", lastCheck);
      }
      const res = await fetch(url.toString());
      setNetworkPingLatency(Date.now() - pingStart);
      if (res.ok) {
        const delta = await res.json();
        if (delta.server_time) {
          localStorage.setItem("omnifeed_last_delta_sync", delta.server_time);
        }
        if (Array.isArray(delta.topics) && delta.topics.length > 0) {
          // Persist summary cards to IndexedDB
          await saveTopicsToIndexedDB(delta.topics);

          // Deep pre-cache embedded detail payloads for instant offline availability
          let detailsPreCached = 0;
          for (const t of delta.topics) {
            if (t.detail && t.id) {
              await saveTopicDetailToIndexedDB(t.id, t.detail);
              detailsPreCached += 1;
            }
          }

          setTopics((prev) => {
            const map = new Map<number, Topic>();
            delta.topics.forEach((t: Topic) => map.set(t.id, t));
            prev.forEach((t) => { if (!map.has(t.id)) map.set(t.id, t); });
            return Array.from(map.values()).slice(0, pageSize);
          });

          // Record delta sync event in IndexedDB sync audit history
          await recordSyncAuditEntry({
            action_type: "delta_sync",
            status: "synced",
            details: `Delta sync: ${delta.topics.length} topics updated, ${detailsPreCached} deep stories pre-cached`,
            timestamp: new Date().toISOString(),
          });

          const metrics = await getOfflineStorageMetrics();
          setOfflineMetrics(metrics);

          setLiveAlert(`⚡ Delta Sync: ${delta.topics.length} updated, ${detailsPreCached} deep stories pre-cached offline.`);
          setTimeout(() => setLiveAlert(null), 3500);
        }
        setLastSyncTime(new Date().toLocaleTimeString());
      }
    } catch (err: any) {
      console.warn("Incremental delta sync skipped:", err);
      await recordSyncAuditEntry({
        action_type: "delta_sync",
        status: "failed",
        details: `Delta sync failure: ${err?.message || "Connection timeout"}`,
        timestamp: new Date().toISOString(),
      });
    } finally {
      setIsSyncingDelta(false);
    }
  };

  // ---- Orchestrated pipeline job --------------------------------------

  /**
   * Kick the full ingestion pipeline as a backend job and poll to
   * completion (the v1.0.6 async job model - one blocking fetch used to
   * exceed ~90s client timeouts on legitimate multi-minute cycles).
   */
  const triggerOrchestratedPipelineSync = async () => {
    if (isSyncingDelta || isOffline) return;
    setIsSyncingDelta(true);
    try {
      // v1.0.6 async job model: start the pipeline as a background job and poll
      // it, instead of one blocking fetch that exceeded ~90s client timeouts
      // (the cycle legitimately takes minutes on slow networks).
      const startRes = await fetch(`${API_BASE}/api/sync/pipeline/async`, { method: "POST" });
      if (!startRes.ok) throw new Error(`pipeline start failed (HTTP ${startRes.status})`);
      const { job_id: jobId } = await startRes.json();

      let data: any = null;
      const deadline = Date.now() + 5 * 60 * 1000; // hard ceiling: a stuck job must not poll forever
      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 3000));
        const pollRes = await fetch(`${API_BASE}/api/sync/pipeline/jobs/${jobId}`);
        if (!pollRes.ok) throw new Error(`pipeline poll failed (HTTP ${pollRes.status})`);
        const job = await pollRes.json();
        if (job.status === "completed") {
          data = job.result;
          break;
        }
        if (job.status === "failed") throw new Error(job.error || "pipeline job failed");
      }
      if (!data) throw new Error("pipeline job did not finish within 5 minutes");

      if (data.autopilot) {
        setAutopilotStats({
          runCount: data.autopilot.run_count,
          lastRun: data.autopilot.last_run,
        });
      }
      if (data.telemetry) {
        setStatus((prev) => prev ? { ...prev, counts: data.telemetry } : null);
      }
      await recordSyncAuditEntry({
        action_type: "pipeline_sync",
        status: "synced",
        details: `Pipeline sync cycle #${data.autopilot?.run_count || 1} orchestrated`,
        timestamp: new Date().toISOString(),
      });
      setLiveAlert(`⚡ Autopilot Cycle #${data.autopilot?.run_count || 1} synchronized.`);
      setTimeout(() => setLiveAlert(null), 3000);
      fetchTopics();
      setLastSyncTime(new Date().toLocaleTimeString());
    } catch (err: any) {
      console.warn("Autopilot pipeline sync error:", err);
      await recordSyncAuditEntry({
        action_type: "pipeline_sync",
        status: "failed",
        details: `Pipeline error: ${err?.message || "Connection timeout"}`,
        timestamp: new Date().toISOString(),
      });
    } finally {
      setIsSyncingDelta(false);
    }
  };

  // ---- 60s cadence ----------------------------------------------------
  //
  // Owns the periodic sync decision that used to live inside the WebSocket
  // effect's interval (with mount-frozen state). Tracking autopilotEnabled /
  // isOffline as deps is the fix: toggling Autopilot now actually switches
  // the interval between delta sync and full pipeline orchestration.
  useEffect(() => {
    const cadence = setInterval(() => {
      if (navigator.onLine && !isOffline) {
        if (autopilotEnabled) {
          triggerOrchestratedPipelineSync();
        } else {
          triggerIncrementalDeltaSync();
        }
      }
    }, 60000);
    return () => clearInterval(cadence);
    // Deliberate: re-arm the cadence only when the decision inputs change.
  }, [autopilotEnabled, isOffline]);

  return {
    isSyncingDelta,
    setIsSyncingDelta,
    lastSyncTime,
    networkPingLatency,
    pendingSyncCount,
    setPendingSyncCount,
    checkSyncQueue,
    replayOfflineQueue,
    triggerIncrementalDeltaSync,
    triggerOrchestratedPipelineSync,
  };
}
