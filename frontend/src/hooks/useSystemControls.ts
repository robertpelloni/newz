// useSystemControls — toolbar control actions (Dashboard decomposition,
// v1.0.25): manual sync, firehose pulse simulation, and backend shutdown.
//
// Extracted from page.tsx along with their busy flags (isSyncing /
// isFirehosing). The WS transport lifecycle (connectWebSocket, wsConnected,
// wsReconnectAttempts) deliberately stays in page.tsx: it is transport infra
// wired into the mount effect and topic stream updates, not a control.
//
// OFFLINE CONTRACT (preserved from page.tsx): sync while offline enqueues a
// sync_feeds action (plus Background Sync registration where supported) and
// refreshes on reconnect via the queue replay; network failure during an
// online attempt degrades to the same queue path with a live alert. The
// confirm()/alert() around shutdown is the deliberate fail-closed UX shared
// with useOfflineVault and useExportMenu.

import { Dispatch, SetStateAction, useState } from "react";
import { API_BASE } from "../utils/apiBase";
import { saveSyncQueueToIndexedDB } from "../utils/offlineStore";
import type { SyncQueueAction } from "../utils/offlineStore";

export interface UseSystemControlsOpts {
  isOffline: boolean;
  /** Live-status alert surface (page-level setLiveAlert). */
  onAlert: (_msg: string | null) => void;
  /** Lazy access to useSyncEngine's setPendingSyncCount (hook runs after this one). */
  setPendingSyncCount: () => Dispatch<SetStateAction<number>>;
  /** Lazy wrappers around page-level fetchers declared later in the component. */
  refreshSystemData: () => Promise<void>;
  refreshTopics: () => Promise<void>;
}

export interface UseSystemControlsResult {
  isSyncing: boolean;
  isFirehosing: boolean;
  sync: () => Promise<void>;
  firehosePulse: () => Promise<void>;
  shutdown: () => Promise<void>;
}



export function useSystemControls(opts: UseSystemControlsOpts): UseSystemControlsResult {
  const { isOffline, onAlert, setPendingSyncCount, refreshSystemData, refreshTopics } = opts;
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isFirehosing, setIsFirehosing] = useState<boolean>(false);

  // Queue path shared by the offline branch and the network-failure branch:
  // a sync_feeds action replays once connectivity returns (dedupe is NOT
  // applied here — each press is an intentional re-sync request).
  const queueOfflineSync = async () => {
    // Trust boundary: poisoned queue mirror degrades to empty (this path has
    // no outer try/catch, so an unguarded push would throw to the caller).
    const parsedQueue: unknown = JSON.parse(localStorage.getItem("omnifeed_sync_queue") || "[]");
    const queue: Array<SyncQueueAction> = Array.isArray(parsedQueue) ? parsedQueue : [];
    queue.push({ type: "sync_feeds", timestamp: new Date().toISOString() });
    localStorage.setItem("omnifeed_sync_queue", JSON.stringify(queue));
    await saveSyncQueueToIndexedDB(queue);
    setPendingSyncCount()(queue.length);
  };

  const sync = async () => {
    setIsSyncing(true);
    try {
      if (isOffline) {
        // Queue action for offline replay
        await queueOfflineSync();

        // Register Background Sync if supported
        if ("serviceWorker" in navigator && "SyncManager" in window) {
          navigator.serviceWorker.ready.then((reg: any) => {
            if (reg.sync) {
              reg.sync.register("sync-omnifeed-queue").catch(() => { /* SAFETY: Background Sync can be unsupported/denied; the foreground replay path drains the queue */ });
            }
          }).catch(() => { /* SAFETY: if the service worker never becomes ready the app still runs; offline caching is an enhancement */ });
        }

        onAlert("Offline: Ingestion sync queued to execute once back online.");
        setTimeout(() => onAlert(null), 3000);
      } else {
        await fetch(`${API_BASE}/api/actions/sync`, { method: "POST" });
        await refreshSystemData();
        await refreshTopics();
      }
    } catch (e) {
      console.error("Sync error:", e);
      await queueOfflineSync();
      onAlert("Network failure: Ingestion sync queued for background retry.");
      setTimeout(() => onAlert(null), 3000);
    } finally {
      setIsSyncing(false);
    }
  };

  const firehosePulse = async () => {
    setIsFirehosing(true);
    try {
      await fetch(`${API_BASE}/api/firehose/simulate`, { method: "POST" });
      await refreshSystemData();
      await refreshTopics();
    } catch (e) {
      console.error("Firehose error:", e);
    } finally {
      setIsFirehosing(false);
    }
  };

  const shutdown = async () => {
    if (confirm("Are you sure you want to quit the backend server?")) {
      try {
        await fetch(`${API_BASE}/api/system/shutdown`, { method: "POST" });
        alert("Backend server has been signaled to shut down.");
        refreshSystemData();
      } catch (e) {
        console.error("Shutdown error:", e);
      }
    }
  };

  return {
    isSyncing,
    isFirehosing,
    sync,
    firehosePulse,
    shutdown,
  };
}
