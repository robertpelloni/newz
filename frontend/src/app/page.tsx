"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useAudioAlerts } from "../hooks/useAudioAlerts";
import { useBookmarks } from "../hooks/useBookmarks";
import { useSyncEngine } from "../hooks/useSyncEngine";
import { useOfflineVault } from "../hooks/useOfflineVault";
import { useFeedSources } from "../hooks/useFeedSources";
import { useTopicDetail } from "../hooks/useTopicDetail";
import { useExportMenu } from "../hooks/useExportMenu";
import { useDisplayMode } from "../lib/displayMode";
import { useLayoutMode } from "../lib/layoutMode";
import { useReadState } from "../hooks/useReadState";
import { LayoutSwitcher } from "../components/LayoutSwitcher";
import { ParitySidebar } from "../components/ParitySidebar";
import { useSystemControls } from "../hooks/useSystemControls";
import {
  useRecentHistory,
  useTextScale,
  useAutoMarkRead,
  usePerFeedLayout,
  estimateReadingMinutes,
  isOlderThanDays,
  deriveBoards,
} from "../hooks/useParityExtras";
import { API_BASE } from "../utils/apiBase";
import {
  saveTopicsToIndexedDB,
  getTopicsFromIndexedDB,
  recordSyncAuditEntry,
  getSyncAuditHistory,
  clearSyncAuditHistory,
  SyncAuditEntry,
} from "../utils/offlineStore";

// Exported: shared UI data shapes (useSyncEngine and future hooks type
// against them; type-only imports erase at compile time so there is no
// runtime cycle with the hook modules).
export interface Topic {
  id: number;
  title: string;
  summary: string;
  category: string;
  primary_source?: string | null;
  first_seen: string | null;
  last_updated: string | null;
  article_count: number;
  controversy_score?: number;
  sentiment_score?: number;
  is_breaking?: boolean;
}

export interface SystemStatus {
  status: string;
  version: string;
  database: string;
  counts: {
    articles: number;
    topics: number;
    discussions: number;
  };
}

interface SentimentPulse {
  overall_sentiment: number;
  positive_ratio: number;
  negative_ratio: number;
  neutral_ratio: number;
  sample_size: number;
}

// TopicDetail moved into useTopicDetail (v1.0.23) alongside the deep-dive
// state it types; the hook is the single owner of the shape.

// FeedSource moved into useFeedSources (v1.0.22) alongside the feed state it
// types; re-exported here to keep this module's public contract stable for any
// external importer.
export type { FeedSource } from "../hooks/useFeedSources";


// Nested-ternary extraction (v1.0.12 style debt): ternary chains embedded
// in JSX are unreadable at this nesting depth and hide precedence bugs;
// named helpers keep the intent explicit and independently testable.
function syncButtonLabel(isSyncing: boolean, isOffline: boolean): string {
  if (isSyncing) return "⚡ Syncing Feeds...";
  if (isOffline) return "⚡ Queue Sync";
  return "⚡ Sync Ingestion";
}

function polarityColor(polarity: number): string {
  if (polarity > 0) return "text-emerald-400";
  if (polarity < 0) return "text-rose-400";
  return "text-slate-400";
}

export default function Dashboard() {
  const [topics, setTopics] = useState<Topic[]>([]);
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [pulse, setPulse] = useState<SentimentPulse | null>(null);
  // Display-mode switch (parity default; see docs/COMPETITIVE_PARITY.md).
  // showFeature() gates every beyond-parity control below so the default UI
  // matches competing feed readers element-for-element.
  const { mode: displayMode, setMode: setDisplayMode, showFeature } = useDisplayMode();
  // Layout/theme/density trio (v1.0.36 + v1.0.40 density): the hook owns
  // persistence and paints <html data-theme>/<html data-density>; the
  // switcher below only dispatches ids.
  const { layout, theme, density, setLayout, setTheme, setDensity } = useLayoutMode();
  // Read-state tracking (v1.0.37): competitor-grade "mark read" triage -
  // persisted set, dimmed read cards, driven by the m key and card UI.
  const { readIds, markRead, markUnread, markReadMany } = useReadState();
  const [activeCategory, setActiveCategory] = useState<string>("All");
  // Global per-folder facet totals from /api/topics (v1.0.33) - feeds the
  // parity sidebar's folder rail with competitor-true totals.
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number>>({});
  // Per-feed filter (v1.0.34): when set, the grid shows only topics with at
  // least one article from this source (parity rail's feed rows).
  const [activeSourceId, setActiveSourceId] = useState<number | null>(null);
  // Unread facet (v1.0.38): drives the folder tree's unread badges; refetched
  // whenever the read set changes so the numbers stay exact.
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  // Unread-only filter (v1.0.39, parity line 56): orthogonal to Bookmarks -
  // both can apply at once; the visibleTopics memo composes them.
  const [showOnlyUnread, setShowOnlyUnread] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortBy, setSortBy] = useState<string>("latest");
  // Grouping (parity: Inoreader grouping). Default "none" keeps order and
  // pagination byte-identical; category/source cluster the sorted page.
  // Hydration-safe: default first, localStorage restored in an effect.
  const [groupBy, setGroupBy] = useState<string>("none");
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("omnifeed.group_by");
      if (raw === "category" || raw === "source" || raw === "none") setGroupBy(raw);
    } catch {
      // Fail-closed to none; session still works, only persistence degrades.
    }
  }, []);
  const [wsConnected, setWsConnected] = useState(false);
  const [wsReconnectAttempts, setWsReconnectAttempts] = useState<number>(0);
  const [liveAlert, setLiveAlert] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [oledMode, setOledMode] = useState<boolean>(false);
  const [page, setPage] = useState<number>(1);
  const [pageSize] = useState<number>(9);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalTopics, setTotalTopics] = useState<number>(0);
  const [isOffline, setIsOffline] = useState<boolean>(false);
  const [platformName, setPlatformName] = useState<string>("Web");
  // Audio alert subsystem: tone synthesis + volume/tone preference state and
  // persistence (see useAudioAlerts for why it lives in its own hook).
  const {
    audioAlertsEnabled,
    setAudioAlertsEnabled,
    audioVolume,
    setVolume,
    alertTone,
    setTone,
    showAudioSettings,
    setShowAudioSettings,
    playChime,
  } = useAudioAlerts();

  // Reading list + annotation vault (see useBookmarks for the persistence
  // contract that used to be copy-pasted inline).
  const {
    bookmarkedIds,
    setBookmarkedIds,
    showOnlyBookmarks,
    setShowOnlyBookmarks,
    bookmarkAnnotations,
    setBookmarkAnnotations,
    activeBookmarkTagFilter,
    setActiveBookmarkTagFilter,
    editingAnnotationTopicId,
    setEditingAnnotationTopicId,
    annotationNoteInput,
    setAnnotationNoteInput,
    annotationTagsInput,
    setAnnotationTagsInput,
    toggleBookmark,
    handleBatchBookmarkVisible,
    handleBatchUnbookmarkVisible,
    handleSaveAnnotation,
  } = useBookmarks({ topics, onAlert: setLiveAlert });

  // Archive view (parity: read-topics counterpart of the unread filter).
  // Default off; takes precedence over the unread toggle when on.
  // Declared before visibleTopics (TDZ: the memo reads it).
  const [showArchive, setShowArchive] = useState<boolean>(false);
  // Mark-older-than sweep window (parity: Inoreader older-than menu).
  const [olderThanDays, setOlderThanDays] = useState<string>("7");

  // The grid's visible set (v1.0.39): ONE filter expression shared by the
  // topic map and the mark-all-read button so the two can never disagree
  // about what "the current view" means. The bookmarks/category/tag rules
  // are unchanged from the inline filter this replaces; the unread rule is
  // new and composes orthogonally. Declared after the hooks that feed it
  // (TDZ: block-scoped consts cannot be referenced above their declaration).
  const visibleTopics = useMemo(
    () =>
      topics.filter((t) => {
        if (showOnlyBookmarks) {
          if (!bookmarkedIds.includes(t.id)) return false;
          if (activeCategory !== "All" && (t.category || "").toLowerCase() !== activeCategory.toLowerCase()) return false;
          if (activeBookmarkTagFilter) {
            const tags = bookmarkAnnotations[t.id]?.tags || [];
            if (!tags.includes(activeBookmarkTagFilter)) return false;
          }
        }
        // Archive view (parity: read topics only) takes precedence over the
        // unread-only toggle — the two are mutually exclusive views, and
        // combining them could only ever render empty.
        if (showArchive) {
          if (!readIds.includes(t.id)) return false;
        } else if (showOnlyUnread && readIds.includes(t.id)) return false;
        return true;
      }),
    [topics, showOnlyBookmarks, showOnlyUnread, showArchive, bookmarkedIds, activeCategory, activeBookmarkTagFilter, bookmarkAnnotations, readIds]
  );
  const [autopilotEnabled, setAutopilotEnabled] = useState<boolean>(false);
  const [autopilotStats, setAutopilotStats] = useState<{ runCount: number; lastRun: string | null }>({
    runCount: 0,
    lastRun: null,
  });


  // Topic Deep-Dive Timeline & Entity Options
  const [timelineOrder, setTimelineOrder] = useState<"asc" | "desc">("asc");
  const [timelinePolarityFilter, setTimelinePolarityFilter] = useState<"all" | "positive" | "negative">("all");

  // Keyboard Shortcuts & Focused Card State
  const [focusedTopicIndex, setFocusedTopicIndex] = useState<number>(-1);
  const [showShortcutsModal, setShowShortcutsModal] = useState<boolean>(false);
  const [selectedEntityFilter, setSelectedEntityFilter] = useState<string | null>(null);
  // Deep-dive per-source article filter (parity: per-feed scoping inside the
  // open topic). Null = all sources. Client-side source_name match only, so
  // the detail payload shape is unchanged. No auto-reset on topic change by
  // design (same posture as the entity filter); a stale value degrades to an
  // empty list with a one-click clear, never to a crash.
  const [selectedArticleSourceFilter, setSelectedArticleSourceFilter] = useState<string | null>(null);

  // Feed management state + actions (sources, health badge, subscribe form,
  // add/delete/ping/heartbeat/ping-all/OPML) now live in useFeedSources (v1.0.22).
  // setPendingSyncCount is lazily wrapped: the getter closes over useSyncEngine's
  // setter, declared two hooks later and only invoked post-mount (TDZ-safe).
  const {
    feedSources,
    setFeedSources,
    feedHealthSummary,
    ingestionFailures,
    ingestionFailuresOpen,
    showFeedsModal,
    setShowFeedsModal,
    newFeedName,
    setNewFeedName,
    newFeedUrl,
    setNewFeedUrl,
    newFeedType,
    setNewFeedType,
    feedSubmitError,
    isAddingFeed,
    pingingSourceId,
    refreshSources,
    addFeed: handleAddFeed,
    pingSource: handlePingSource,
    deleteFeed: handleDeleteFeed,
    heartbeat: handleHeartbeat,
    pingAll: handlePingAll,
    exportOpml,
    importOpml,
  } = useFeedSources({
    isOffline,
    onAlert: setLiveAlert,
    setPendingSyncCount: () => setPendingSyncCount,
  });

  // Topic deep-dive state + load/summarize actions now live in useTopicDetail
  // (v1.0.23); summarize keeps its historical handleSummarize name via alias
  // so the modal JSX is untouched.
  const {
    selectedTopicId,
    setSelectedTopicId,
    topicDetail,
    isSummarizing,
    summarize: handleSummarize,
  } = useTopicDetail();

  // Export menu state + download actions now live in useExportMenu (v1.0.24);
  // handlers keep their historical names via alias so the menu JSX and the
  // keyboard handler are untouched.
  const {
    showExportMenu,
    setShowExportMenu,
    exportTopics: handleExport,
    exportBookmarks: handleExportBookmarks,
  } = useExportMenu({
    sortBy,
    activeCategory,
    searchQuery,
    topics,
    bookmarkedIds,
    bookmarkAnnotations,
  });

  // Toolbar control actions (sync / firehose pulse / shutdown) now live in
  // useSystemControls (v1.0.25); handlers keep their historical names via
  // alias so the toolbar JSX is untouched. fetchSystemData/fetchTopics are
  // lazily wrapped: the wrappers close over const bindings declared further
  // down and are only invoked post-mount (TDZ-safe).
  const {
    isSyncing,
    isFirehosing,
    sync: handleSync,
    firehosePulse: handleFirehosePulse,
    shutdown: handleShutdown,
  } = useSystemControls({
    isOffline,
    onAlert: setLiveAlert,
    setPendingSyncCount: () => setPendingSyncCount,
    refreshSystemData: () => fetchSystemData(),
    refreshTopics: () => fetchTopics(),
  });

  // Parity-gap extras (COMPETITIVE_PARITY §§3.1-3.2 follow-ups): recently-read
  // history + continue-reading, text size, auto-mark-read policy, per-feed
  // layout memory. All additive: auto-read defaults OFF and the layout map
  // only overrides after an explicit feed switch (see useParityExtras).
  const { history: recentHistory, recordOpened } = useRecentHistory(8);
  const { textScaleLabel, cycleTextScale } = useTextScale();
  const { autoMarkRead, setAutoMarkRead } = useAutoMarkRead();
  usePerFeedLayout(layout, setLayout, activeSourceId);
  // Every deep-dive open funnels through selectedTopicId (card click, sidebar
  // tree rows, Recently Read rows, keyboard Enter), so one effect records the
  // device-local read history and honors the auto-read policy for all paths.
  useEffect(() => {
    if (selectedTopicId === null) return;
    const opened = topics.find((t) => t.id === selectedTopicId);
    recordOpened(selectedTopicId, opened ? opened.title : `Topic ${selectedTopicId}`);
    if (autoMarkRead) markRead(selectedTopicId);
  }, [selectedTopicId, topics, recordOpened, autoMarkRead, markRead]);

  // Offline cache modal + metrics now live in useOfflineVault (v1.0.21).
  const [syncAuditLogs, setSyncAuditLogs] = useState<SyncAuditEntry[]>([]);
  const [showSyncAuditHistory, setShowSyncAuditHistory] = useState<boolean>(false);

  // Offline vault (v1.0.21 decomposition): cache modal + metrics + every
  // vault action (export/import/compact/purge/pre-cache) live in the hook.
  // setPendingSyncCount is lazy-wrapped (the fetchTopics TDZ pattern above):
  // it is destructured from useSyncEngine BELOW this call, and the wrapper
  // only dereferences it at import time - long after initialization.
  const {
    showOfflineModal,
    setShowOfflineModal,
    offlineMetrics,
    setOfflineMetrics,
    storageQuota,
    openOfflineModal,
    refreshMetrics,
    exportVault,
    importVault,
    compactVault,
    purgeCache,
    precacheDeepDives,
  } = useOfflineVault({
    onAlert: setLiveAlert,
    topics,
    bookmarkedIds,
    feedSources,
    bookmarkAnnotations,
    setBookmarkedIds,
    setFeedSources,
    setBookmarkAnnotations,
    setPendingSyncCount: (n) => setPendingSyncCount(n),
    setSyncAuditLogs,
    fetchTopics: () => fetchTopics(),
  });

  // Sync engine: offline queue replay, delta sync, pipeline jobs, and the
  // 60s cadence (see useSyncEngine for the consolidation rationale and the
  // autopilot-cadence fix). fetchTopics/fetchSystemData are lambda-wrapped:
  // they are `const`s declared later in this body, so passing them eagerly
  // would hit the temporal dead zone at hook-call time.
  const {
    isSyncingDelta,
    lastSyncTime,
    networkPingLatency,
    pendingSyncCount,
    setPendingSyncCount,
    replayOfflineQueue,
    triggerIncrementalDeltaSync,
    triggerOrchestratedPipelineSync,
  } = useSyncEngine({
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
    fetchTopics: () => fetchTopics(),
    fetchSystemData: () => fetchSystemData(),
  });


  const categories = ["All", "General", "Technology", "Business", "Politics", "Science", "Entertainment"];

  // Register PWA service worker, online/offline listener, offline sync replay, and load bookmarks
  useEffect(() => {
    if (typeof window !== "undefined") {
      // Platform detection: Tauri window object or PWA standalone mode
      // SAFETY: __TAURI__ / __TAURI_INTERNALS__ are injected at runtime by the
      // Tauri v2 shell onto the global window object; they are feature-probe
      // flags only (no methods invoked through this cast), so an untyped shape
      // here cannot produce a runtime call mismatch.
      const w = window as unknown as {
        __TAURI__?: unknown;
        __TAURI_INTERNALS__?: unknown;
      };
      if (w.__TAURI__ || w.__TAURI_INTERNALS__) {
        setPlatformName("Desktop");
      } else if (window.matchMedia("(display-mode: standalone)").matches) {
        setPlatformName("PWA");
      } else {
        setPlatformName("Web");
      }

      setIsOffline(!navigator.onLine);


      const handleOnline = () => {
        setIsOffline(false);
        replayOfflineQueue();
        triggerIncrementalDeltaSync();
      };
      const handleOffline = () => setIsOffline(true);
      window.addEventListener("online", handleOnline);
      window.addEventListener("offline", handleOffline);

      if ("serviceWorker" in navigator) {
        navigator.serviceWorker
          .register("/sw.js")
          .then(() => {
            // Listen for messages from service worker (e.g., background sync trigger)
            navigator.serviceWorker.addEventListener("message", (event) => {
              if (event.data?.type === "TRIGGER_QUEUE_REPLAY") {
                replayOfflineQueue();
              } else if (event.data?.type === "BACKGROUND_SYNC_COMPLETED") {
                fetchSystemData();
                fetchTopics();
              }
            });
          })
          .catch((err) => {
            console.warn("Service worker registration failed:", err);
          });
      }
      return () => {
        window.removeEventListener("online", handleOnline);
        window.removeEventListener("offline", handleOffline);
      };
    }
  }, []);

  // Global Keyboard Shortcuts Listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Do not trigger shortcuts when typing inside form fields
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        if (e.key === "Escape") {
          target.blur();
        }
        return;
      }

      if (e.key === "Escape") {
        if (selectedTopicId) setSelectedTopicId(null);
        else if (showShortcutsModal) setShowShortcutsModal(false);
        else if (showFeedsModal) setShowFeedsModal(false);
        else if (showOfflineModal) setShowOfflineModal(false);
        else if (showExportMenu) setShowExportMenu(false);
      } else if (e.key === "?" || (e.shiftKey && e.key === "/")) {
        e.preventDefault();
        setShowShortcutsModal((prev) => !prev);
      } else if (e.key === "/") {
        e.preventDefault();
        const searchInput = document.querySelector("input[placeholder*='Search topics']") as HTMLInputElement | null;
        if (searchInput) searchInput.focus();
      } else if (e.key === "j" || e.key === "ArrowRight") {
        e.preventDefault();
        if (topics.length > 0) {
          setFocusedTopicIndex((prev) => {
            const next = prev + 1;
            if (next >= topics.length) {
              if (page < totalPages) setPage((p) => p + 1);
              return 0;
            }
            return next;
          });
        }
      } else if (e.key === "k" || e.key === "ArrowLeft") {
        e.preventDefault();
        if (topics.length > 0) {
          setFocusedTopicIndex((prev) => {
            const prevIndex = prev - 1;
            if (prevIndex < 0) {
              if (page > 1) setPage((p) => p - 1);
              return Math.max(0, topics.length - 1);
            }
            return prevIndex;
          });
        }
      } else if (e.key === "Enter") {
        if (focusedTopicIndex >= 0 && focusedTopicIndex < topics.length && !selectedTopicId) {
          e.preventDefault();
          setSelectedTopicId(topics[focusedTopicIndex].id);
        }
      } else if (e.key === "b" || e.key === "B") {
        if (selectedTopicId) {
          e.preventDefault();
          toggleBookmark(selectedTopicId);
        } else if (focusedTopicIndex >= 0 && focusedTopicIndex < topics.length) {
          e.preventDefault();
          toggleBookmark(topics[focusedTopicIndex].id);
        }
      } else if (e.key === "f" || e.key === "F") {
        // Competitor star alias: Feedly/Inoreader users muscle-memory f for
        // favorite - it must land here, not bounce.
        if (selectedTopicId) {
          e.preventDefault();
          toggleBookmark(selectedTopicId);
        } else if (focusedTopicIndex >= 0 && focusedTopicIndex < topics.length) {
          e.preventDefault();
          toggleBookmark(topics[focusedTopicIndex].id);
        }
      } else if (e.key === "m" || e.key === "M") {
        // Mark read (competitor triage verb). Applies to the open deep-dive
        // when one exists, else the focused card; no auto-advance so the m-j
        // rhythm stays under the user's control.
        const readTarget = selectedTopicId ?? (focusedTopicIndex >= 0 && focusedTopicIndex < topics.length ? topics[focusedTopicIndex].id : null);
        if (readTarget !== null) {
          e.preventDefault();
          // M toggles read/unread (parity line 71) - the undo is the same
          // keystroke, like competitors. readIds is in the effect deps so the
          // toggle always sees the CURRENT read state.
          const wasRead = readIds.includes(readTarget);
          if (wasRead) markUnread(readTarget);
          else markRead(readTarget);
          setLiveAlert(wasRead ? "Marked as unread" : "Marked as read");
          setTimeout(() => setLiveAlert(null), 1500);
        }
      } else if (e.key === "r" || e.key === "R") {
        // Manual sync - the same action as the Sync Ingestion button.
        e.preventDefault();
        fetchTopics();
        fetchSystemData();
        setLiveAlert("Syncing feeds...");
        setTimeout(() => setLiveAlert(null), 2000);
      } else if (e.key === "!" || e.key === "@" || (e.shiftKey && (e.key === "1" || e.key === "2"))) {
        // Shift+1 / Shift+2: view-mode switch (Feedly's ⇧1/⇧2 expectation)
        // mapped onto our List / Magazine layouts; Compact list and Reader
        // stay switcher-only so the two-key parity shortcut never changes.
        // Event-shape note (caught by
        // QA): a real browser reports the SHIFTED character (e.key "!" / "@"),
        // while synthetic events and some keyboard layouts report the digit
        // plus a shift modifier. Both shapes must route here - and this branch
        // must precede the plain-digit category switcher, which stays reserved
        // for unshifted 1-7.
        e.preventDefault();
        const listFirst = e.key === "!" || e.key === "1";
        setLayout(listFirst ? "list" : "magazine");
        setLiveAlert(`Layout: ${listFirst ? "List" : "Magazine"}`);
        setTimeout(() => setLiveAlert(null), 1500);
      } else if (["1", "2", "3", "4", "5", "6", "7"].includes(e.key)) {
        e.preventDefault();
        const catIndex = parseInt(e.key, 10) - 1;
        if (catIndex >= 0 && catIndex < categories.length) {
          const chosenCategory = categories[catIndex];
          setActiveCategory(chosenCategory);
          setShowOnlyBookmarks(false);
          setPage(1);
          setLiveAlert(`Switched domain: ${chosenCategory}`);
          setTimeout(() => setLiveAlert(null), 2500);
        }
      } else if (e.key === "t" || e.key === "T") {
        // Tags (parity: Inoreader T) — open the note/tag editor for the open
        // or focused topic, prefilled exactly like the modal's Edit button.
        // Tags live on bookmarks, so an unbookmarked target says so in the
        // toast instead of silently doing nothing.
        const tagTarget = selectedTopicId ?? (focusedTopicIndex >= 0 && focusedTopicIndex < topics.length ? topics[focusedTopicIndex].id : null);
        if (tagTarget !== null) {
          e.preventDefault();
          if (!bookmarkedIds.includes(tagTarget)) {
            setLiveAlert("Bookmark first (B) — tags live on bookmarks, then T edits them");
            setTimeout(() => setLiveAlert(null), 2500);
          } else {
            const current = bookmarkAnnotations[tagTarget];
            setAnnotationNoteInput(current?.note || "");
            setAnnotationTagsInput((current?.tags || []).join(", "));
            setEditingAnnotationTopicId(tagTarget);
            if (selectedTopicId === null) setSelectedTopicId(tagTarget);
          }
        }
      } else if (e.key === "w" || e.key === "W") {
        // Full content (parity: Inoreader W) — open the first correlated
        // article of the OPEN deep-dive in a new tab (synthetic anchor, the
        // same popup-blocker-immune pattern as the export trigger). Without
        // an open topic there is no article to open, so the toast states the
        // precondition instead of a silent no-op.
        const fullUrl = topicDetail?.articles?.find((a) => a.url)?.url;
        if (fullUrl) {
          e.preventDefault();
          const anchor = document.createElement("a");
          anchor.href = fullUrl;
          anchor.target = "_blank";
          anchor.rel = "noopener noreferrer";
          document.body.appendChild(anchor);
          anchor.click();
          document.body.removeChild(anchor);
        } else {
          e.preventDefault();
          setLiveAlert("Open a topic deep-dive first (Enter) — W opens its full article");
          setTimeout(() => setLiveAlert(null), 2500);
        }
      } else if (e.key === "q" || e.key === "Q") {
        // Translate (parity: Inoreader Q) — machine-translate the first
        // correlated article via Google Translate in a new tab. Same
        // open-topic precondition as W, stated in the toast when unmet.
        const translatableUrl = topicDetail?.articles?.find((a) => a.url)?.url;
        if (translatableUrl) {
          e.preventDefault();
          const anchor = document.createElement("a");
          anchor.href = `https://translate.google.com/translate?sl=auto&tl=en&u=${encodeURIComponent(translatableUrl)}`;
          anchor.target = "_blank";
          anchor.rel = "noopener noreferrer";
          document.body.appendChild(anchor);
          anchor.click();
          document.body.removeChild(anchor);
        } else {
          e.preventDefault();
          setLiveAlert("Open a topic deep-dive first (Enter) — Q translates its article");
          setTimeout(() => setLiveAlert(null), 2500);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [topics, page, totalPages, selectedTopicId, focusedTopicIndex, showShortcutsModal, showFeedsModal, showOfflineModal, showExportMenu, readIds, topicDetail, bookmarkedIds, bookmarkAnnotations, setEditingAnnotationTopicId, setAnnotationNoteInput, setAnnotationTagsInput]);
  // Fetch initial telemetry and pulse + resilient live WebSocket connection with exponential backoff
  useEffect(() => {
    fetchSystemData();

    let ws: WebSocket | null = null;
    let reconnectTimeout: NodeJS.Timeout | null = null;
    let attempts = 0;
    let isUnmounted = false;

    const connectWebSocket = () => {
      if (isUnmounted) return;
      try {
        const wsUrl = API_BASE.replace(/^http/, "ws") + "/api/ws/feed";
        ws = new WebSocket(wsUrl);

        ws.onopen = () => {
          if (isUnmounted) return;
          setWsConnected(true);
          attempts = 0;
          setWsReconnectAttempts(0);
          try {
            // Request fresh initial snapshot
            if (ws && ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ action: "request_snapshot" }));
            }
          } catch (_) { /* snapshot re-request is best-effort; the reconnect handler re-syncs if the socket dropped mid-send */ }
        };

        ws.onmessage = (event) => {
          if (isUnmounted) return;
          try {
            const payload = JSON.parse(event.data);
            if (payload.event === "connected" || payload.event === "telemetry_snapshot") {
              if (payload.telemetry) {
                setStatus((prev) => prev ? { ...prev, counts: payload.telemetry } : null);
              }
              if (payload.overall_sentiment !== undefined) {
                setPulse((prev) => prev ? { ...prev, overall_sentiment: payload.overall_sentiment } : null);
              }
              if (Array.isArray(payload.recent_topics) && payload.recent_topics.length > 0) {
                saveTopicsToIndexedDB(payload.recent_topics).catch(() => { /* SAFETY: best-effort offline mirror of an already-rendered payload; a failed write just leaves the cache stale until the next sync */ });
              }
            } else if (payload.event === "pipeline_completed") {
              if (payload.cycle) {
                setAutopilotStats((prev) => ({
                  runCount: payload.cycle,
                  lastRun: payload.timestamp || prev.lastRun,
                }));
              }
              setLiveAlert(`⚡ Autopilot Cycle #${payload.cycle || 1}: Ingestion & clustering completed.`);
              if (audioAlertsEnabled) playChime();

              if (payload.telemetry) {
                setStatus((prev) => prev ? { ...prev, counts: payload.telemetry } : null);
              }
              if (payload.overall_sentiment !== undefined) {
                setPulse((prev) => prev ? { ...prev, overall_sentiment: payload.overall_sentiment } : null);
              }
              if (Array.isArray(payload.recent_topics) && payload.recent_topics.length > 0) {
                saveTopicsToIndexedDB(payload.recent_topics).catch(() => { /* SAFETY: best-effort offline mirror of an already-rendered payload; a failed write just leaves the cache stale until the next sync */ });
                // Same off-filter guard as the sync/firehose path below: only
                // prepend live rows into the unfiltered first page.
                setTopics((prevTopics) => {
                  if (page === 1 && activeCategory === "All" && !searchQuery.trim()) {
                    const existingIds = new Set(prevTopics.map((t) => t.id));
                    const fresh = payload.recent_topics.filter((t: Topic) => !existingIds.has(t.id));
                    return [...fresh, ...prevTopics].slice(0, pageSize);
                  }
                  return prevTopics;
                });
              }
              recordSyncAuditEntry({
                action_type: "pipeline_sync",
                status: "synced",
                details: `Autopilot cycle #${payload.cycle || 1}: Live telemetry & health diagnostics updated`,
                timestamp: payload.timestamp || new Date().toISOString(),
              }).catch(() => { /* SAFETY: audit-trail write is best-effort; losing one entry must not break live WS event handling */ });
            } else if (payload.event === "sync_completed" || payload.event === "firehose_pulse") {
              setLiveAlert(payload.message || "New stories ingested & clustered!");
              if (audioAlertsEnabled) playChime();

              // Optimistic instant telemetry update from WebSocket payload
              if (payload.telemetry) {
                setStatus((prev) => prev ? { ...prev, counts: payload.telemetry } : null);
              }
              if (payload.overall_sentiment !== undefined) {
                setPulse((prev) => prev ? { ...prev, overall_sentiment: payload.overall_sentiment } : null);
              }

              // Optimistic topic prepend if recent_topics are provided in delta
              if (Array.isArray(payload.recent_topics) && payload.recent_topics.length > 0) {
                // Keep IndexedDB offline vault fresh with incoming live delta
                saveTopicsToIndexedDB(payload.recent_topics).catch(() => { /* SAFETY: best-effort offline mirror of an already-rendered payload; a failed write just leaves the cache stale until the next sync */ });

                if (page === 1 && activeCategory === "All" && !searchQuery.trim()) {
                  setTopics((prev) => {
                    const map = new Map<number, Topic>();
                    payload.recent_topics.forEach((t: Topic) => map.set(t.id, t));
                    prev.forEach((t) => { if (!map.has(t.id)) map.set(t.id, t); });
                    return Array.from(map.values()).slice(0, pageSize);
                  });
                }
              } else {
                fetchTopics();
              }

              fetchSystemData();
              setTimeout(() => setLiveAlert(null), 4000);
            }
          } catch (err) {
            console.error("WS parse error:", err);
          }
        };

        ws.onclose = () => {
          if (isUnmounted) return;
          setWsConnected(false);
          // Exponential backoff: min 1s, doubling up to 16s
          attempts += 1;
          setWsReconnectAttempts(attempts);
          const delay = Math.min(1000 * Math.pow(2, attempts - 1), 16000);
          reconnectTimeout = setTimeout(connectWebSocket, delay);
        };

        ws.onerror = () => {
          if (ws) ws.close();
        };
      } catch {
        setWsConnected(false);
        attempts += 1;
        setWsReconnectAttempts(attempts);
        const delay = Math.min(1000 * Math.pow(2, attempts - 1), 16000);
        reconnectTimeout = setTimeout(connectWebSocket, delay);
      }
    };

    connectWebSocket();

    const interval = setInterval(fetchSystemData, 15000);

    return () => {
      isUnmounted = true;
      clearInterval(interval);
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      if (ws) ws.close();
    };
  }, []);

  // Reset page to 1 when filters, sort, or grouping change
  useEffect(() => {
    setPage(1);
  }, [activeCategory, searchQuery, sortBy, groupBy]);

  // Fetch topics and telemetry whenever category, search, sort, grouping, or pagination changes
  useEffect(() => {
    fetchTopics();
    fetchSystemData(activeCategory);
  }, [activeCategory, searchQuery, sortBy, groupBy, page, pageSize, activeSourceId, readIds]);

  const fetchSystemData = async (cat?: string) => {
    try {
      const activeCat = cat || activeCategory;
      const pulseUrl = new URL(`${API_BASE}/api/sentiment/pulse`);
      if (activeCat !== "All") pulseUrl.searchParams.append("category", activeCat);

      const [resStatus, resPulse] = await Promise.all([
        fetch(`${API_BASE}/api/system/status`),
        fetch(pulseUrl.toString())
      ]);
      if (resStatus.ok) setStatus(await resStatus.json());
      if (resPulse.ok) setPulse(await resPulse.json());

      // Sources + health-summary load (with the API -> IndexedDB ->
      // localStorage fallback chain) now lives in useFeedSources.refreshSources.
      await refreshSources();
    } catch (e) {
      console.error("Error fetching status or pulse:", e);
    }
  };

  const fetchTopics = async () => {
    setLoading(true);
    try {
      // If client is already offline, immediately bypass network and serve from IndexedDB/localStorage
      if (isOffline) {
        throw new Error("Offline mode active");
      }

      const url = new URL(`${API_BASE}/api/topics`);
      url.searchParams.append("page", page.toString());
      url.searchParams.append("page_size", pageSize.toString());
      url.searchParams.append("sort_by", sortBy);
      url.searchParams.append("group_by", groupBy);
      if (activeCategory !== "All") url.searchParams.append("category", activeCategory);
      if (activeSourceId !== null) url.searchParams.append("source_id", String(activeSourceId));
      // Unread facet (v1.0.38): send the bounded read set so the API can
      // compute exact per-folder unread counts. The items list is NOT filtered
      // by it - only the facet.
      if (readIds.length > 0) url.searchParams.append("exclude_read_ids", readIds.join(","));
      if (searchQuery.trim()) url.searchParams.append("q", searchQuery.trim());

      const res = await fetch(url.toString());
      if (res.ok) {
        const data = await res.json();
        if (data.offline) {
          // Service worker returned offline fallback token
          throw new Error("Service worker reported offline");
        }
        // Support both paginated object and legacy array format
        if (data.items) {
          setTopics(data.items);
          setTotalTopics(data.total);
          setTotalPages(data.total_pages);
          if (data.category_counts) setCategoryCounts(data.category_counts);
          if (data.unread_category_counts) setUnreadCounts(data.unread_category_counts);
          try {
            localStorage.setItem("omnifeed_cached_topics", JSON.stringify(data));
            await saveTopicsToIndexedDB(data.items);
          } catch (_) { /* topic cache mirror for offline reading; IndexedDB save below is the durable copy */ }
        } else if (Array.isArray(data)) {
          setTopics(data);
          setTotalTopics(data.length);
          setTotalPages(1);
          try {
            localStorage.setItem("omnifeed_cached_topics", JSON.stringify({ items: data, total: data.length, total_pages: 1 }));
            await saveTopicsToIndexedDB(data);
          } catch (_) { /* topic cache mirror for offline reading; IndexedDB save below is the durable copy */ }
        }
      }
    } catch {
      // Seamless offline recovery: load cached topics from IndexedDB / localStorage with client-side filtering
      try {
        let pool: Topic[] = [];
        const idbTopics = await getTopicsFromIndexedDB();
        if (idbTopics && idbTopics.length > 0) {
          pool = idbTopics;
        } else {
          const cached = localStorage.getItem("omnifeed_cached_topics");
          if (cached) {
            const parsed = JSON.parse(cached);
            pool = parsed.items || (Array.isArray(parsed) ? parsed : []);
          }
        }

        // Apply offline category filter
        let filtered = pool;
        if (activeCategory !== "All") {
          filtered = filtered.filter(
            (t) => t.category && t.category.toLowerCase() === activeCategory.toLowerCase()
          );
        }

        // Apply offline search query filter (matching topic title, summary, custom notes, and tags)
        const q = searchQuery.trim().toLowerCase();
        if (q) {
          filtered = filtered.filter((t) => {
            const matchTitle = t.title && t.title.toLowerCase().includes(q);
            const matchSummary = t.summary && t.summary.toLowerCase().includes(q);
            const noteObj = bookmarkAnnotations[t.id];
            const matchNote = noteObj?.note && noteObj.note.toLowerCase().includes(q);
            const matchTag = noteObj?.tags && noteObj.tags.some((tag) => tag.toLowerCase().includes(q.replace(/^#/, "")));
            return matchTitle || matchSummary || matchNote || matchTag;
          });
        }

        // Apply offline sorting (mirrors the API sort order)
        if (sortBy === "articles") {
          filtered.sort((a, b) => (b.article_count || 0) - (a.article_count || 0));
        } else if (sortBy === "controversy") {
          filtered.sort((a, b) => (b.controversy_score || 0) - (a.controversy_score || 0));
        } else if (sortBy === "sentiment") {
          filtered.sort((a, b) => Math.abs(b.sentiment_score || 0) - Math.abs(a.sentiment_score || 0));
        } else {
          filtered.sort((a, b) => (b.last_updated || "").localeCompare(a.last_updated || ""));
        }
        // Offline grouping: stable cluster after the sort above (group_by=none
        // skips this so the order stays byte-identical to the ungrouped path).
        if (groupBy === "category") {
          filtered.sort((a, b) => ((a.category || "General").trim() || "General").toLowerCase().localeCompare(((b.category || "General").trim() || "General").toLowerCase()));
        } else if (groupBy === "source") {
          filtered.sort((a, b) => ((a.primary_source || "Unknown").toLowerCase().localeCompare((b.primary_source || "Unknown").toLowerCase())));
        }

        const total = filtered.length;
        const totalP = Math.max(1, Math.ceil(total / pageSize));
        const offset = (page - 1) * pageSize;
        const paginated = filtered.slice(offset, offset + pageSize);

        setTopics(paginated);
        setTotalTopics(total);
        setTotalPages(totalP);
      } catch (err) {
        console.error("Offline recovery error:", err);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`min-h-screen ${oledMode ? "bg-black text-neutral-100" : "bg-slate-950 text-slate-100"} flex flex-col font-sans transition-colors duration-200`}>
      {/* Top Universal Navbar */}
      <header className={`border-b ${oledMode ? "border-neutral-800 bg-black/90" : "border-slate-800 bg-slate-900/90"} backdrop-blur sticky top-0 z-40 px-6 py-3 flex items-center justify-between`}>
        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-2">
            <span className="text-xl font-black tracking-wider text-cyan-400">OMNIFEED</span>
            <span className="text-xs uppercase px-2 py-0.5 font-bold bg-cyan-950 text-cyan-400 border border-cyan-800 rounded">
              v{status?.version || process.env.NEXT_PUBLIC_APP_VERSION || "dev"}
            </span>
            <span
              title={`Runtime environment: ${platformName} mode (Offline Cache & Sync Queue Active)`}
              className="text-[10px] uppercase px-1.5 py-0.5 font-semibold bg-slate-800 text-slate-300 border border-slate-700 rounded flex items-center space-x-1"
            >
              <span className="text-cyan-400">●</span>
              <span>{platformName}</span>
            </span>
          </div>
          <span className="text-xs text-slate-400 border-l border-slate-700 pl-4 hidden md:inline">
            Aggregated Cross-Source Intelligence Engine
          </span>
        </div>

        {/* Global Controls & Status Indicators */}
        <div className="flex items-center space-x-3">
          {/* Real-time Network Latency & Sync Pulse */}
          <div
            title={
              isOffline
                ? "Network Disconnected: Local offline cache and queue active"
                : `Network Active: ${networkPingLatency !== null ? `${networkPingLatency}ms latency` : "Connected"} (Last Sync: ${lastSyncTime || "Just now"})`
            }
            className="flex items-center space-x-1.5 text-xs bg-slate-800/80 px-2.5 py-1 rounded-full border border-slate-700/80 cursor-help"
          >
            <span
              className={`inline-block w-2 h-2 rounded-full ${
                isOffline
                  ? "bg-rose-500"
                  : wsConnected
                  ? "bg-emerald-400 animate-pulse"
                  : wsReconnectAttempts > 0
                  ? "bg-amber-400 animate-ping"
                  : "bg-cyan-400"
              }`}
            />
            <span className="text-slate-300 font-medium hidden sm:inline">
              {isOffline
                ? "Offline"
                : wsConnected
                ? "Live WS"
                : wsReconnectAttempts > 0
                ? `Reconnecting (${wsReconnectAttempts})`
                : "Polling"}
            </span>
            {networkPingLatency !== null && !isOffline && (
              <span className="text-[10px] text-cyan-300 font-mono hidden md:inline">
                {networkPingLatency}ms
              </span>
            )}
          </div>

<button
            onClick={handleSync}
            disabled={isSyncing}
            title={
              isOffline
                ? "Offline mode: Queues ingestion sync request to execute immediately when connectivity is restored"
                : "Fetch breaking stories from all sources and update clusters"
            }
            className="flex items-center space-x-1 px-3 py-1.5 text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white rounded transition shadow disabled:opacity-50 relative"
          >
            <span>{syncButtonLabel(isSyncing, isOffline)}</span>
            {pendingSyncCount > 0 && (
              <span
                title={`${pendingSyncCount} action(s) queued for replay upon reconnection`}
                className="ml-1 bg-amber-400 text-slate-950 text-[10px] font-black px-1.5 py-0.2 rounded-full animate-bounce"
              >
                {pendingSyncCount}
              </span>
            )}
          </button>

          {/* Manual Incremental Delta Sync Button (advanced tier) */}
          {showFeature("delta-sync") && (
          <button
            onClick={triggerIncrementalDeltaSync}
            disabled={isSyncingDelta || isOffline}
            title="Perform lightweight delta synchronization for new/updated topics over low-bandwidth or intermittent connections"
            className="px-2.5 py-1.5 text-xs font-semibold rounded border border-slate-700 bg-slate-800 hover:bg-slate-700 text-cyan-300 transition flex items-center space-x-1 disabled:opacity-40"
          >
            <span>{isSyncingDelta ? "🔄 Syncing..." : "🔄 Delta"}</span>
          </button>
          )}

          {/* Autopilot Ingestion Toggle (advanced tier) */}
          {showFeature("autopilot") && (
          <button
            onClick={async () => {
              const nextState = !autopilotEnabled;
              const prevState = autopilotEnabled;
              setAutopilotEnabled(nextState);
              try {
                const res = await fetch(`${API_BASE}/api/settings/autopilot`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ enabled: nextState, interval_seconds: 60 }),
                });
                // A non-2xx response used to fall through to the success path,
                // leaving the toggle claiming "enabled" while the backend had
                // refused the setting.
                if (!res.ok) throw new Error(`settings update failed (HTTP ${res.status})`);
                if (nextState) {
                  triggerOrchestratedPipelineSync();
                }
                setLiveAlert(nextState ? "Autopilot automated background ingestion enabled." : "Autopilot paused.");
                setTimeout(() => setLiveAlert(null), 3000);
              } catch (_) {
                // Roll back the optimistic toggle so UI state matches backend state.
                setAutopilotEnabled(prevState);
                setLiveAlert(nextState ? "Autopilot could NOT be enabled - the backend refused the settings update." : "Autopilot pause request failed - it may still be running.");
                setTimeout(() => setLiveAlert(null), 6000);
              }
            }}
            title={autopilotEnabled ? `Autopilot Active (${autopilotStats.runCount} cycles completed): Background pipeline running automatically` : "Enable Autopilot: Automatically ingest feeds and stream deltas"}
            className={`px-2.5 py-1.5 text-xs font-semibold rounded border transition flex items-center space-x-1.5 ${
              autopilotEnabled
                ? "bg-cyan-500/20 text-cyan-400 border-cyan-500/60 shadow-[0_0_10px_rgba(6,182,212,0.2)]"
                : "bg-slate-800 text-slate-400 border-slate-700 hover:text-slate-200"
            }`}
          >
            <span className={`inline-block w-1.5 h-1.5 rounded-full ${autopilotEnabled ? "bg-cyan-400 animate-ping" : "bg-slate-500"}`} />
            <span>{autopilotEnabled ? `⚡ Autopilot #${autopilotStats.runCount || 1}` : "⚡ Autopilot"}</span>
          </button>
          )}

          {/* Manage Feeds Button with Health Indicator */}
          <button
            onClick={() => setShowFeedsModal(true)}
            title={`Manage RSS/Atom feeds (${feedSources.length} active)${feedHealthSummary ? ` - Uptime: ${feedHealthSummary.uptimePct}%` : ""}`}
            className="px-2.5 py-1.5 text-xs font-semibold rounded border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 transition flex items-center space-x-1"
          >
            <span>📡 Feeds</span>
            {feedSources.length > 0 && (
              <span className="text-[10px] bg-slate-700 text-slate-300 px-1.5 py-0.2 rounded-full font-bold">
                {feedSources.length}
              </span>
            )}
            {feedHealthSummary && feedHealthSummary.unreachable > 0 && (
              <span
                title={`${feedHealthSummary.unreachable} feed(s) unreachable or degraded`}
                className="text-[9px] bg-amber-500/20 text-amber-300 border border-amber-500/40 px-1 py-0.2 rounded font-bold"
              >
                ⚠️ {feedHealthSummary.unreachable}
              </span>
            )}
          </button>

          {/* Offline Cache Manager Button */}
          <button
            onClick={() => openOfflineModal()}
            title="Manage IndexedDB and LocalStorage offline caches and backup offline intelligence archive"
            className="px-2.5 py-1.5 text-xs font-semibold rounded border border-slate-700 bg-slate-800 hover:bg-slate-700 text-cyan-300 transition flex items-center space-x-1"
          >
            <span>💾 Cache</span>
            {offlineMetrics.topicCount > 0 && (
              <span className="text-[10px] bg-cyan-950 text-cyan-400 border border-cyan-800 px-1.5 py-0.2 rounded-full font-bold">
                {offlineMetrics.topicCount}
              </span>
            )}
          </button>

          {/* Audio Chime Notification Toggle & Volume Controls (advanced tier) */}
          {showFeature("audio-alerts") && (
          <div className="relative inline-flex items-center">
            <button
              onClick={() => {
                const nextState = !audioAlertsEnabled;
                setAudioAlertsEnabled(nextState);
                if (nextState) playChime();
              }}
              title={audioAlertsEnabled ? "Audio chimes enabled for breaking news events" : "Enable audio chimes for breaking news events"}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-l border transition ${
                audioAlertsEnabled
                  ? "bg-amber-500/20 text-amber-400 border-amber-500/50"
                  : "bg-slate-800 text-slate-400 border-slate-700 hover:text-slate-200"
              }`}
            >
              {audioAlertsEnabled ? "🔔 Audio On" : "🔕 Audio"}
            </button>
            <button
              onClick={() => setShowAudioSettings((prev) => !prev)}
              title="Configure audio chime volume and tone synthesis"
              aria-label="Configure audio alert volume and tone settings"
              className={`px-1.5 py-1.5 text-xs font-semibold rounded-r border-t border-r border-b transition ${
                audioAlertsEnabled
                  ? "bg-amber-950/40 text-amber-400 border-amber-500/50 hover:bg-amber-900/60"
                  : "bg-slate-800 text-slate-400 border-slate-700 hover:text-slate-200 hover:bg-slate-700"
              }`}
            >
              ⚙
            </button>

            {/* Audio volume popover */}
            {showAudioSettings && (
              <div className="absolute top-full mt-2 left-0 z-50 w-56 bg-slate-900 border border-slate-700 rounded-lg p-3 shadow-2xl space-y-3 animate-fade-in">
                <div className="flex items-center justify-between text-xs font-bold text-slate-200">
                  <span>Audio Alert Preferences</span>
                  <button
                    title="Close audio alert settings panel"
                    onClick={() => setShowAudioSettings(false)}
                    className="text-slate-400 hover:text-white"
                  >
                    ✕
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Volume</span>
                    <span className="font-mono text-cyan-400 font-bold">{Math.round(audioVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={audioVolume}
                    onChange={(e) => {
                      // Persistence is folded into useAudioAlerts.setVolume
                      // (guarded best-effort mirror) so the UI holds no
                      // storage policy of its own.
                      setVolume(parseFloat(e.target.value));
                    }}
                    className="w-full accent-cyan-400 cursor-pointer h-1.5 bg-slate-800 rounded-lg appearance-none"
                  />
                </div>

                <div className="space-y-1">
                  <span className="text-[11px] text-slate-400 block">Tone Profile</span>
                  <div className="grid grid-cols-3 gap-1">
                    {(["chime", "radar", "sonar"] as const).map((t) => (
                      <button
                        title={`Select ${t} as the alert tone (previews immediately)`}
                        key={t}
                        onClick={() => {
                          // setTone persists; playChime previews the pick.
                          setTone(t);
                          playChime(t);
                        }}
                        className={`px-2 py-1 text-[10px] font-bold uppercase rounded border transition ${
                          alertTone === t
                            ? "bg-cyan-950 text-cyan-300 border-cyan-600"
                            : "bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-1 border-t border-slate-800 flex justify-between items-center">
                  <button
                    title="Play the selected tone once at the configured volume"
                    onClick={() => playChime()}
                    className="w-full px-2 py-1 text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 rounded transition flex items-center justify-center space-x-1"
                  >
                    <span>▶ Test Audio Alert</span>
                  </button>
                </div>
              </div>
            )}
          </div>
          )}

          {/* Display-mode switch (parity <-> advanced). One-UI default (Dec 18
              ruling): every parity-tier capability shows on every surface
              (incl. whitelabel). Advanced reveals our beyond-parity
              capabilities; per-surface hides happen only via Robert's
              recorded setSurfaceOverride rulings. Persisted in localStorage;
              see lib/displayMode.ts. */}
          <button
            onClick={() => setDisplayMode(displayMode === "advanced" ? "parity" : "advanced")}
            title={displayMode === "advanced"
              ? "Advanced mode: showing Omnifeed's beyond-parity capabilities. Click for Parity mode (only what competing feed readers have)"
              : "Parity mode: showing only the elements every competing feed reader has. Click for Advanced mode (firehose, autopilot, delta sync, audio alerts)"}
            aria-label="Toggle between Parity and Advanced display modes"
            className={`px-2.5 py-1.5 text-xs font-semibold rounded border transition ${displayMode === "advanced" ? "bg-purple-900/60 text-purple-300 border-purple-700" : "bg-slate-800 text-slate-300 border-slate-700 hover:text-white"}`}
          >
            {displayMode === "advanced" ? "⚡ Advanced" : "🎯 Parity"}
          </button>

          {/* View layout + theme switcher (v1.0.36). Parity-tier: every major
              competitor surfaces List/Magazine/Cards + themes in the toolbar. */}
          <LayoutSwitcher layout={layout} theme={theme} density={density} setLayout={setLayout} setTheme={setTheme} setDensity={setDensity} />

          {/* Text size (parity: Inoreader text-size controls). Cycles the root
              font size; Tailwind v4 rem utilities scale with it. */}
          <button
            onClick={cycleTextScale}
            title={`Reading text size: ${textScaleLabel} — click to cycle (Compact → Normal → Large → XL)`}
            aria-label={`Reading text size: ${textScaleLabel}`}
            className="px-2.5 py-1.5 text-xs font-semibold rounded border transition bg-slate-800 text-slate-300 border-slate-700 hover:text-white"
          >
            <span>A↕ {textScaleLabel}</span>
          </button>

          {/* Auto-mark-read policy (parity: Feedly auto-read posture). Default
              OFF — opening a topic never changes read state until opted in. */}
          <button
            onClick={() => setAutoMarkRead(!autoMarkRead)}
            title={autoMarkRead
              ? "Auto-mark on open is ON: opening a topic marks it read. Click to turn off."
              : "Auto-mark on open is OFF: opening a topic leaves read state untouched. Click to mark opened topics read automatically."}
            aria-pressed={autoMarkRead}
            className={`px-2.5 py-1.5 text-xs font-semibold rounded border transition ${autoMarkRead ? "bg-cyan-900/60 text-cyan-300 border-cyan-700" : "bg-slate-800 text-slate-300 border-slate-700 hover:text-white"}`}
          >
            <span>{autoMarkRead ? "✓ Auto-read on" : "Auto-read off"}</span>
          </button>

          {/* OLED Contrast Switch */}
          <button
            onClick={() => setOledMode(!oledMode)}
            title="Toggle OLED High-Contrast Mode"
            className={`px-2.5 py-1.5 text-xs font-semibold rounded border transition ${oledMode ? "bg-neutral-800 text-cyan-400 border-neutral-700" : "bg-slate-800 text-slate-300 border-slate-700 hover:text-white"}`}
          >
            {oledMode ? "☀️ Contrast" : "🌙 OLED"}
          </button>

          {/* Export Dropdown */}
          <div className="relative">
            <button
              onClick={() => setShowExportMenu(!showExportMenu)}
              title="Export current filtered topics to CSV or JSON"
              className="px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded transition flex items-center space-x-1"
            >
              <span>📥 Export</span>
              <span className="text-[10px]">▼</span>
            </button>
            {showExportMenu && (
              <div className="absolute right-0 mt-1 w-48 bg-slate-900 border border-slate-700 rounded-lg shadow-xl py-1 z-50 text-xs divide-y divide-slate-800">
                <div className="py-1">
                  <div className="px-3 py-1 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Feed Topics</div>
                  <button
                    title="Download every topic cluster and its articles as a JSON file"
                    onClick={() => handleExport("json")}
                    className="w-full text-left px-3 py-1.5 text-slate-300 hover:bg-slate-800 hover:text-cyan-400 transition"
                  >
                    Export All (JSON)
                  </button>
                  <button
                    onClick={() => handleExport("json", true)}
                    className="w-full text-left px-3 py-1.5 text-slate-300 hover:bg-slate-800 hover:text-cyan-400 transition"
                    title="Includes correlated article citations and text excerpts in JSON export"
                  >
                    Export with Articles (JSON)
                  </button>
                  <button
                    title="Download every topic cluster as CSV for spreadsheet analysis"
                    onClick={() => handleExport("csv")}
                    className="w-full text-left px-3 py-1.5 text-slate-300 hover:bg-slate-800 hover:text-cyan-400 transition"
                  >
                    Export All (CSV)
                  </button>
                </div>
                <div className="py-1">
                  <div className="px-3 py-1 text-[10px] font-semibold text-amber-500 uppercase tracking-wider">★ Reading List</div>
                  <button
                    title="Download your reading list with annotations as a Markdown document"
                    onClick={() => handleExportBookmarks("markdown")}
                    className="w-full text-left px-3 py-1.5 text-slate-300 hover:bg-slate-800 hover:text-amber-400 transition"
                  >
                    Export Bookmarks (MD)
                  </button>
                  <button
                    title="Download your reading list with annotations as JSON for backup or re-import"
                    onClick={() => handleExportBookmarks("json")}
                    className="w-full text-left px-3 py-1.5 text-slate-300 hover:bg-slate-800 hover:text-amber-400 transition"
                  >
                    Export Bookmarks (JSON)
                  </button>
                </div>
              </div>
            )}
          </div>

          {showFeature("firehose") && (
          <button
            onClick={handleFirehosePulse}
            disabled={isFirehosing}
            title="Stream real-time micro-commentary from Bluesky AT Protocol & Mastodon"
            className="flex items-center space-x-1 px-3 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded transition shadow disabled:opacity-50"
          >
            <span>{isFirehosing ? "🌊 Firehose Pulsing..." : "🌊 Stream Firehose"}</span>
          </button>
          )}

                    <button
            onClick={() => setShowShortcutsModal(true)}
            title="View keyboard shortcut controls (?)"
            className="px-2.5 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded transition flex items-center space-x-1"
          >
            <span>⌨️</span>
            <span className="hidden sm:inline">Keys</span>
          </button>

          <button
            onClick={handleShutdown}
            title="Safely terminate the backend server"
            className="px-3 py-1.5 text-xs font-semibold bg-red-950 hover:bg-red-900 text-red-300 border border-red-800 rounded transition"
          >
            Quit Server
          </button>
        </div>
      </header>

      {/* Parity shell (v1.0.33): competitor-familiar library rail beside the
          content. Filters drive the SAME state as the toolbar chips
          (activeCategory / showOnlyBookmarks), so the two surfaces can never
          disagree. Hidden on narrow screens (mobile pass owns that layout). */}
      <div className="flex items-start w-full">
        <ParitySidebar
          topics={topics}
          globalCategoryCounts={categoryCounts}
          unreadCategoryCounts={unreadCounts}
          onOpenTopic={(id) => setSelectedTopicId(id)}
          activeSourceId={activeSourceId}
          setActiveSourceId={setActiveSourceId}
          bookmarkedCount={bookmarkedIds.length}
          sources={feedSources}
          activeCategory={activeCategory}
          setActiveCategory={setActiveCategory}
          showOnlyBookmarks={showOnlyBookmarks}
          setShowOnlyBookmarks={setShowOnlyBookmarks}
          onManageFeeds={() => setShowFeedsModal(true)}
          readIds={readIds}
          recentHistory={recentHistory}
          boards={deriveBoards(bookmarkAnnotations)}
          activeBoard={activeBookmarkTagFilter}
          onSelectBoard={(name) => {
            // Boards filter the reading list by tag (one board = one tag).
            // Selecting always enters the bookmarks view; re-clicking the
            // active board clears the tag but stays in the reading list.
            setShowOnlyBookmarks(true);
            setShowArchive(false);
            setActiveBookmarkTagFilter(activeBookmarkTagFilter === name ? null : name);
          }}
          showArchive={showArchive}
          setShowArchive={setShowArchive}
        />
        <div className="flex-1 min-w-0">

      {/* Offline Status Banner */}
      {isOffline && (
        <div className="bg-amber-600 text-slate-950 text-xs font-bold px-4 py-1.5 text-center shadow transition-all">
          📡 Offline Mode: Displaying cached intelligence feeds from local service worker cache.
        </div>
      )}

      {/* Live Alert Toast */}
      {liveAlert && (
        <div className="bg-cyan-600 text-white text-xs font-semibold px-4 py-2 text-center shadow-lg transition-all animate-bounce">
          ⚡ {liveAlert}
        </div>
      )}

      {/* Main Consolidated Dashboard Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">

        {/* Metric Bar & Intelligence Highlights */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-slate-900 border border-slate-800 rounded-lg p-3">
            <div className="flex justify-between items-center text-xs text-slate-400">
              <span>Total Articles</span>
              <span title="Total raw items collected across all registered feeds" className="cursor-help">ⓘ</span>
            </div>
            <div className="text-xl font-bold text-slate-100 mt-1">
              {status?.counts?.articles ?? "0"}
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-lg p-3">
            <div className="flex justify-between items-center text-xs text-slate-400">
              <span>Active Topics</span>
              <span title="Distinct story clusters formed by keyword token similarity" className="cursor-help">ⓘ</span>
            </div>
            <div className="text-xl font-bold text-cyan-400 mt-1">
              {status?.counts?.topics ?? "0"}
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-lg p-3">
            <div className="flex justify-between items-center text-xs text-slate-400">
              <span>Discussions</span>
              <span title="Aggregated social commentary threads linked to topics" className="cursor-help">ⓘ</span>
            </div>
            <div className="text-xl font-bold text-purple-400 mt-1">
              {status?.counts?.discussions ?? "0"}
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-lg p-3">
            <div className="flex justify-between items-center text-xs text-slate-400">
              <span>Overall Sentiment</span>
              <span title="Lexicon-based global sentiment polarity (-1.0 to +1.0)" className="cursor-help">ⓘ</span>
            </div>
            <div className="text-xl font-bold text-emerald-400 mt-1">
              {pulse ? `${pulse.overall_sentiment > 0 ? "+" : ""}${Math.round(pulse.overall_sentiment * 100)}%` : "0%"}
            </div>
          </div>
        </div>

        {/* Global Controls & Filters */}
        <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* Real-time Search & Sort Controls */}
          <div className="flex flex-col sm:flex-row items-center gap-2 flex-1">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search topics, headlines, or keywords..."
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-4 py-2 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500 transition"
            />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              title="Sort topics by recency, coverage density, controversy, or polarity"
              className="w-full sm:w-auto bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-semibold text-cyan-300 focus:outline-none focus:border-cyan-500 transition"
            >
              <option value="latest">Sort: 🕒 Recent</option>
              <option value="articles">Sort: 📈 Most Active</option>
              <option value="controversy">Sort: 🔥 Controversy</option>
              <option value="sentiment">Sort: ⚡ Polarity</option>
            </select>
            <select
              value={groupBy}
              onChange={(e) => {
                const next = e.target.value;
                setGroupBy(next);
                try {
                  window.localStorage.setItem("omnifeed.group_by", next);
                } catch {
                  // Persistence is best-effort; the session grouping still applies.
                }
                setPage(1);
              }}
              title="Group topics: none (flat list), by category folder, or by primary source"
              className="w-full sm:w-auto bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-semibold text-cyan-300 focus:outline-none focus:border-cyan-500 transition"
            >
              <option value="none">Group: None</option>
              <option value="category">Group: Category</option>
              <option value="source">Group: Source</option>
            </select>
          </div>

          {/* Category Tabs & Bookmarks */}
          <div className="flex items-center space-x-1 overflow-x-auto pb-1 md:pb-0">
            <button
              onClick={() => {
                setShowOnlyBookmarks(!showOnlyBookmarks);
                if (showOnlyBookmarks) setActiveBookmarkTagFilter(null);
              }}
              title="Filter to bookmarked topics stored in local client memory"
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap flex items-center space-x-1 border ${
                showOnlyBookmarks
                  ? "bg-amber-500 text-slate-950 border-amber-400"
                  : "bg-slate-800/80 text-amber-400 border-slate-700 hover:bg-slate-800"
              }`}
            >
              <span>★ Bookmarks</span>
              <span className="text-[10px] px-1 py-0.2 rounded-full bg-slate-900/40">{bookmarkedIds.length}</span>
            </button>
            {/* Unread-only filter (parity line 56). Client-side read tracking,
                same posture as the Bookmarks filter. */}
            <button
              onClick={() => setShowOnlyUnread(!showOnlyUnread)}
              title="Show only topics you have not marked read (client-side read tracking; M toggles individual topics)"
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap flex items-center space-x-1 border ${
                showOnlyUnread
                  ? "bg-cyan-500 text-slate-950 border-cyan-400"
                  : "bg-slate-800/80 text-cyan-300 border-slate-700 hover:bg-slate-800"
              }`}
            >
              <span>● Unread</span>
            </button>
            {/* Mark all read (parity line 69). Scope = the CURRENT filtered
                view, and it shares the visibleTopics memo with the grid so
                the two can never disagree. Confirmed because it is bulk; the
                per-item undo is M or the clickable Read chip. */}
            <button
              onClick={() => {
                const ids = visibleTopics.map((t) => t.id);
                if (ids.length === 0) return;
                if (confirm(`Mark ${ids.length} topic(s) in the current view as read?`)) {
                  markReadMany(ids);
                  setLiveAlert(`Marked ${ids.length} topics as read`);
                  setTimeout(() => setLiveAlert(null), 2000);
                }
              }}
              title="Mark every topic in the current filtered view as read (undo individual topics with M or the Read chip)"
              className="px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap border bg-slate-800/80 text-slate-300 border-slate-700 hover:bg-slate-800"
            >
              <span>✓ Mark all read</span>
            </button>
            {/* Mark-older-than sweep (parity: Inoreader mark-all-as-read
                older-than menu). Marks topics older than N days read —
                newest stamp (last_updated, else first_seen) decides. */}
            <select
              value={olderThanDays}
              onChange={(e) => setOlderThanDays(e.target.value)}
              title="Age window for the older-than sweep: topics older than this are marked read"
              aria-label="Age window in days for the older-than sweep"
              className="px-2 py-1.5 rounded-lg text-xs font-semibold bg-slate-950 border border-slate-800 text-slate-300 focus:outline-none focus:border-cyan-500 transition"
            >
              <option value="3">Older than 3d</option>
              <option value="7">Older than 7d</option>
              <option value="30">Older than 30d</option>
            </select>
            <button
              onClick={() => {
                const days = Number.parseInt(olderThanDays, 10) || 7;
                const ids = topics
                  .filter((t) => !readIds.includes(t.id) && isOlderThanDays(t.first_seen, t.last_updated, days))
                  .map((t) => t.id);
                if (ids.length === 0) {
                  setLiveAlert(`Nothing older than ${days}d left unread`);
                  setTimeout(() => setLiveAlert(null), 2000);
                  return;
                }
                if (confirm(`Mark ${ids.length} topic(s) older than ${days} day(s) as read?`)) {
                  markReadMany(ids);
                  setLiveAlert(`Marked ${ids.length} older topics as read`);
                  setTimeout(() => setLiveAlert(null), 2000);
                }
              }}
              title="Mark every loaded topic older than the selected window as read (bulk triage for stale clusters)"
              className="px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap border bg-slate-800/80 text-slate-300 border-slate-700 hover:bg-slate-800"
            >
              <span>✓ Mark older read</span>
            </button>
            {categories.map((cat) => (
              <button
                title={`Filter the stream to ${cat} stories`}
                key={cat}
                onClick={() => {
                  setActiveCategory(cat);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
                  activeCategory === cat
                    ? showOnlyBookmarks
                      ? "bg-amber-600 text-white"
                      : "bg-cyan-600 text-white"
                    : "bg-slate-800/60 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Bookmark Tags Bar when Bookmarks active */}
          {showOnlyBookmarks && (
            <div className="flex items-center space-x-1.5 overflow-x-auto py-1 px-1 bg-amber-950/20 border border-amber-900/30 rounded-lg text-xs">
              <span className="text-[10px] font-bold uppercase text-amber-400 tracking-wider pl-1">
                Filter Tags:
              </span>
              <button
                title="Show bookmarks from every tag"
                type="button"
                onClick={() => setActiveBookmarkTagFilter(null)}
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition ${
                  activeBookmarkTagFilter === null
                    ? "bg-amber-500 text-slate-950 font-bold"
                    : "text-amber-300 hover:bg-amber-950/40"
                }`}
              >
                All Tags
              </button>
              {Array.from(
                new Set(
                  Object.values(bookmarkAnnotations).flatMap((a) => a.tags || [])
                )
              ).map((tag) => (
                <button
                  title={`Filter bookmarks by the #${tag} tag`}
                  key={tag}
                  type="button"
                  onClick={() =>
                    setActiveBookmarkTagFilter(activeBookmarkTagFilter === tag ? null : tag)
                  }
                  className={`px-2 py-0.5 rounded text-[11px] font-medium transition flex items-center space-x-1 ${
                    activeBookmarkTagFilter === tag
                      ? "bg-amber-500 text-slate-950 font-bold"
                      : "text-amber-300 bg-amber-950/40 hover:bg-amber-900/60 border border-amber-800/50"
                  }`}
                >
                  <span>#{tag}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Dynamic Clustered Topics Grid */}
        <section className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center space-x-3 flex-wrap gap-2">
              <h2 className="text-base font-bold text-slate-200 flex items-center space-x-2">
                <span>Dynamic Clustered Topics</span>
                <span className="text-xs font-normal text-slate-400 bg-slate-800 px-2 py-0.5 rounded-full">
                  {totalTopics} total
                </span>
              </h2>
              {/* Continue reading (parity: Inoreader continue-reading /
                  reading progress) — one click back to the last-opened
                  topic. Hidden while that topic is already open. */}
              {recentHistory.length > 0 && recentHistory[0].id !== selectedTopicId && (
                <button
                  onClick={() => setSelectedTopicId(recentHistory[0].id)}
                  title={`Resume where you left off: ${recentHistory[0].title}`}
                  className="px-2 py-0.5 bg-cyan-950/60 text-cyan-300 border border-cyan-800/60 rounded-full hover:bg-cyan-900/60 transition flex items-center space-x-1 text-[11px] font-semibold max-w-xs"
                >
                  <span>▶ Continue:</span>
                  <span className="truncate">
                    {recentHistory[0].title.length > 42
                      ? `${recentHistory[0].title.slice(0, 42)}…`
                      : recentHistory[0].title}
                  </span>
                </button>
              )}

              {topics.length > 0 && (
                <div className="flex items-center space-x-1.5 text-[11px]">
                  <button
                    onClick={handleBatchBookmarkVisible}
                    title="Bookmark all visible topic clusters on this page for offline vault access"
                    className="px-2 py-0.5 bg-amber-950/40 text-amber-300 border border-amber-800/60 rounded hover:bg-amber-900/60 transition flex items-center space-x-1"
                  >
                    <span>★</span>
                    <span>Bookmark Visible</span>
                  </button>
                  <button
                    onClick={handleBatchUnbookmarkVisible}
                    title="Remove visible topic clusters on this page from bookmarks"
                    className="px-2 py-0.5 bg-slate-800/60 text-slate-400 border border-slate-700 rounded hover:bg-slate-700/60 hover:text-slate-200 transition"
                  >
                    <span>☆ Clear</span>
                  </button>
                </div>
              )}
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="flex items-center space-x-2 text-xs">
                <button
                  title="Previous page of the topic list"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded disabled:opacity-30 disabled:pointer-events-none transition"
                >
                  ◀ Prev
                </button>
                <span className="text-slate-400 px-1">
                  Page <strong className="text-slate-200">{page}</strong> of <strong className="text-slate-200">{totalPages}</strong>
                </span>
                <button
                  title="Next page of the topic list"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded disabled:opacity-30 disabled:pointer-events-none transition"
                >
                  Next ▶
                </button>
              </div>
            )}
          </div>

          {loading ? (
            <div className="text-center py-12 text-slate-500 text-sm animate-pulse">
              Loading clustered intelligence feeds...
            </div>
          ) : (showOnlyBookmarks
                ? topics.filter((t) => {
                    if (!bookmarkedIds.includes(t.id)) return false;
                    if (activeCategory !== "All" && (t.category || "").toLowerCase() !== activeCategory.toLowerCase()) return false;
                    if (activeBookmarkTagFilter) {
                      const tags = bookmarkAnnotations[t.id]?.tags || [];
                      if (!tags.includes(activeBookmarkTagFilter)) return false;
                    }
                    if (searchQuery.trim()) {
                      const q = searchQuery.trim().toLowerCase();
                      const matchTitle = t.title && t.title.toLowerCase().includes(q);
                      const matchSummary = t.summary && t.summary.toLowerCase().includes(q);
                      const noteObj = bookmarkAnnotations[t.id];
                      const matchNote = noteObj?.note && noteObj.note.toLowerCase().includes(q);
                      const matchTag = noteObj?.tags && noteObj.tags.some((tag) => tag.toLowerCase().includes(q.replace(/^#/, "")));
                      if (!matchTitle && !matchSummary && !matchNote && !matchTag) return false;
                    }
                    return true;
                  })
                : visibleTopics
              ).length === 0 ? (
            <div className="text-center py-12 border border-dashed border-slate-800 rounded-xl text-slate-500 text-sm">
              {showArchive
                ? "Archive is empty — nothing marked read yet. Press M on a topic to file it here."
                : showOnlyBookmarks
                  ? `No bookmarked topics found matching current filters (${activeCategory}${activeBookmarkTagFilter ? `, #${activeBookmarkTagFilter}` : ""}). Bookmark topics to read offline anytime!`
                  : "No matching topic clusters found. Try hitting ⚡ Sync Ingestion."}
            </div>
          ) : (
            <div
              className={
                layout === "reader"
                  ? "flex flex-col gap-4 max-w-2xl mx-auto"
                  : groupBy !== "none"
                    ? "flex flex-col gap-4"
                    : layout === "list"
                      ? "flex flex-col gap-2"
                      : layout === "compact-list"
                        ? "flex flex-col gap-1"
                        : layout === "cards"
                          ? "grid grid-cols-1 sm:grid-cols-2 gap-5"
                          : "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
              }
            >
              {visibleTopics.map((t, idx) => {
                const isBookmarked = bookmarkedIds.includes(t.id);
                const isFocused = idx === focusedTopicIndex;
                const isRead = readIds.includes(t.id);
                // Group header: first appearance of this group on the page only,
                // so empty groups never render and facet counts stay untouched.
                const groupKey = groupBy === "category"
                  ? ((t.category || "General").trim() || "General")
                  : groupBy === "source"
                    ? (t.primary_source || "Unknown")
                    : null;
                const prev = idx > 0 ? visibleTopics[idx - 1] : null;
                const prevKey = prev === null || groupKey === null
                  ? null
                  : groupBy === "category"
                    ? ((prev.category || "General").trim() || "General")
                    : (prev.primary_source || "Unknown");
                const showHeader = groupKey !== null && groupKey !== prevKey;
                return (
                  <>
                    {showHeader && (
                      <div
                        key={`group-${groupKey}`}
                        className="text-xs font-bold uppercase tracking-wider text-cyan-300/90 pt-2"
                        title={groupBy === "category" ? "Category group" : "Primary-source group"}
                      >
                        {groupKey}
                      </div>
                    )}
                  <div
                    key={t.id}
                    onClick={() => {
                      setFocusedTopicIndex(idx);
                      setSelectedTopicId(t.id);
                    }}
                    className={`${isRead ? "opacity-60 saturate-50 " : ""}bg-slate-900 border transition cursor-pointer group shadow-sm relative ${
                      layout === "list"
                        ? "rounded-lg px-3 py-2 flex items-center gap-4"
                        : layout === "compact-list"
                          ? "rounded-md px-2 py-1 flex items-center gap-3"
                          : layout === "cards"
                            ? "rounded-2xl p-5 flex flex-col justify-between"
                            : "rounded-xl p-4 flex flex-col justify-between"
                    } ${
                      isFocused
                        ? "border-cyan-400 ring-2 ring-cyan-500/60 shadow-cyan-950/50"
                        : "border-slate-800 hover:border-cyan-500/50 hover:shadow-cyan-950/20"
                    }`}
                  >
                    <div className={`space-y-2 ${layout === "list" || layout === "compact-list" ? "flex-1 min-w-0" : ""}`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-800 text-cyan-400">
                            {t.category || "General"}
                          </span>
                          {isRead && (
                            <button
                              onClick={(e) => {
                                // stopPropagation: the chip is an undo control,
                                // not a card click - it must not open the deep-dive.
                                e.stopPropagation();
                                markUnread(t.id);
                              }}
                              title="Marked as read - click to mark unread (or press M on the focused topic)"
                              className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-800/70 text-slate-400 border border-slate-700/60 hover:text-cyan-300 hover:border-cyan-500/50 transition"
                            >
                              ✓ Read
                            </button>
                          )}
                          {t.is_breaking && (
                            <span
                              title={`High controversy / high-velocity topic (controversy: ${t.controversy_score})`}
                              className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-red-950/80 text-red-400 border border-red-800/80 animate-pulse flex items-center space-x-1"
                            >
                              <span>🔥</span>
                              <span>Breaking</span>
                            </span>
                          )}
                          {isOffline && (
                            <span
                              title="Full story cluster & articles cached in offline vault"
                              className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-cyan-950/70 text-cyan-300 border border-cyan-800/60"
                            >
                              💾 Cached
                            </span>
                          )}
                        </div>
                        <div className="flex items-center space-x-2">
                          <button
                            onClick={(e) => toggleBookmark(t.id, e)}
                            title={isBookmarked ? "Remove bookmark" : "Bookmark topic for offline reading"}
                            className={`text-xs px-1.5 py-0.5 rounded border transition ${
                              isBookmarked
                                ? "bg-amber-950/80 text-amber-300 border-amber-700/80"
                                : "text-slate-500 hover:text-amber-400 border-slate-800 hover:border-slate-700"
                            }`}
                          >
                            {isBookmarked ? "★" : "☆"}
                          </button>
                          <span className="text-[11px] text-slate-500">
                            {t.article_count} {t.article_count === 1 ? "source" : "sources"}
                          </span>
                          {/* Reading time (parity: Inoreader estimated reading
                              time) — cluster summary plus an assumed word
                              budget per correlated article; labeled estimated
                              because cards carry no full text. */}
                          <span
                            className="text-[11px] text-slate-500"
                            title={`Estimated reading time for this cluster: ~${estimateReadingMinutes(t.summary, t.article_count)} minute(s) at 200 words per minute`}
                          >
                            ⏱ ~{estimateReadingMinutes(t.summary, t.article_count)} min
                          </span>
                        </div>
                      </div>

                      <h3 className={`font-semibold text-slate-100 group-hover:text-cyan-300 transition ${layout === "cards" ? "text-base" : layout === "reader" ? "text-lg" : "text-sm"} ${layout === "list" || layout === "compact-list" ? "line-clamp-1" : "line-clamp-2"}`}>
                        {t.title}
                      </h3>

                      <p className={`${layout === "list" || layout === "compact-list" ? "hidden" : layout === "reader" ? "text-sm text-slate-300 leading-relaxed" : "text-xs text-slate-400 line-clamp-3 leading-relaxed"}`}>
                        {t.summary}
                      </p>

                      {/* Bookmark Annotation Note & Tags badge */}
                      {isBookmarked && bookmarkAnnotations[t.id] && (
                        <div className="pt-1.5 space-y-1">
                          {bookmarkAnnotations[t.id].note && (
                            <p className="text-[11px] text-amber-200/90 italic bg-amber-950/40 px-2 py-1 rounded border border-amber-900/40 line-clamp-2">
                              📝 {bookmarkAnnotations[t.id].note}
                            </p>
                          )}
                          {bookmarkAnnotations[t.id].tags && bookmarkAnnotations[t.id].tags.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {bookmarkAnnotations[t.id].tags.map((tag) => (
                                <span
                                  key={tag}
                                  className="text-[9px] font-semibold text-amber-300 bg-amber-950/60 px-1.5 py-0.2 rounded border border-amber-800/40"
                                >
                                  #{tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-500">
                      <span>Deep-dive cluster →</span>
                      <span>{t.last_updated ? new Date(t.last_updated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "Recent"}</span>
                    </div>
                  </div>
                  </>
                );
              })}
            </div>
          )}

          {/* Bottom Pagination Bar */}
          {totalPages > 1 && (
            <div className="flex justify-center items-center space-x-2 pt-4 text-xs">
              <button
                title="Previous page of the topic list"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="px-3 py-1.5 bg-slate-900 border border-slate-800 hover:border-cyan-600 text-slate-300 rounded-lg disabled:opacity-30 disabled:pointer-events-none transition"
              >
                ◀ Previous
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => (
                <button
                  title={`Go to page ${num}`}
                  key={num}
                  onClick={() => setPage(num)}
                  className={`w-8 h-8 rounded-lg font-medium transition ${page === num ? "bg-cyan-600 text-white" : "bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700"}`}
                >
                  {num}
                </button>
              ))}
              <button
                title="Next page of the topic list"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="px-3 py-1.5 bg-slate-900 border border-slate-800 hover:border-cyan-600 text-slate-300 rounded-lg disabled:opacity-30 disabled:pointer-events-none transition"
              >
                Next ▶
              </button>
            </div>
          )}
        </section>
      </main>

      {/* Topic Detail Modal */}
      {selectedTopicId && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full p-6 space-y-6 shadow-2xl relative my-8">
            <button
              title="Close the topic detail panel"
              onClick={() => setSelectedTopicId(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-2 rounded-lg bg-slate-800/60 hover:bg-slate-800 transition text-xs"
            >
              ✕ Close
            </button>

            {topicDetail ? (
              <>
                <div className="space-y-2 pr-10">
                  <div className="flex items-center space-x-2 flex-wrap gap-1">
                    <span className="text-xs font-bold uppercase px-2 py-0.5 rounded bg-cyan-950 text-cyan-400 border border-cyan-800">
                      {topicDetail.topic.category}
                    </span>
                    <button
                      title="Bookmark or unbookmark this topic for offline reading"
                      onClick={() => toggleBookmark(topicDetail.topic.id)}
                      className={`text-xs px-2.5 py-0.5 rounded border transition flex items-center space-x-1 ${
                        bookmarkedIds.includes(topicDetail.topic.id)
                          ? "bg-amber-950 text-amber-300 border-amber-700 font-semibold"
                          : "bg-slate-800 text-slate-400 border-slate-700 hover:text-amber-400"
                      }`}
                    >
                      <span>{bookmarkedIds.includes(topicDetail.topic.id) ? "★ Bookmarked" : "☆ Bookmark Topic"}</span>
                    </button>
                    {bookmarkedIds.includes(topicDetail.topic.id) && (
                      <button
                        title="Edit your note on this topic"
                        type="button"
                        onClick={() => {
                          const current = bookmarkAnnotations[topicDetail.topic.id];
                          setEditingAnnotationTopicId(
                            editingAnnotationTopicId === topicDetail.topic.id ? null : topicDetail.topic.id
                          );
                          setAnnotationNoteInput(current?.note || "");
                          setAnnotationTagsInput((current?.tags || []).join(", "));
                        }}
                        className="text-xs px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-800/60 transition"
                      >
                        📝 {bookmarkAnnotations[topicDetail.topic.id] ? "Edit Note / Tags" : "Add Note / Tags"}
                      </button>
                    )}
                  </div>

                  {/* Bookmark Annotation Editor */}
                  {bookmarkedIds.includes(topicDetail.topic.id) && (
                    editingAnnotationTopicId === topicDetail.topic.id ? (
                      <div className="bg-amber-950/20 border border-amber-800/40 rounded-lg p-3 space-y-2 mt-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                          Edit Bookmark Annotation
                        </span>
                        <textarea
                          placeholder="Private notes, insights, follow-up items..."
                          value={annotationNoteInput}
                          onChange={(e) => setAnnotationNoteInput(e.target.value)}
                          className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                          rows={2}
                        />
                        <input
                          type="text"
                          placeholder="Tags separated by commas (e.g. urgent, market-shift, tech-radar)"
                          value={annotationTagsInput}
                          onChange={(e) => setAnnotationTagsInput(e.target.value)}
                          className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                        />
                        <div className="flex justify-end space-x-2 pt-1">
                          <button
                            title="Discard note changes and close the editor"
                            type="button"
                            onClick={() => setEditingAnnotationTopicId(null)}
                            className="px-2 py-1 text-[11px] text-slate-400 hover:text-white transition"
                          >
                            Cancel
                          </button>
                          <button
                            title="Save this note to the offline vault"
                            type="button"
                            onClick={() => handleSaveAnnotation(topicDetail.topic.id)}
                            className="px-2.5 py-1 text-[11px] font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded transition"
                          >
                            Save Annotation
                          </button>
                        </div>
                      </div>
                    ) : bookmarkAnnotations[topicDetail.topic.id] && (
                      <div className="bg-amber-950/15 border border-amber-900/30 rounded-lg p-2.5 space-y-1 mt-2">
                        {bookmarkAnnotations[topicDetail.topic.id].note && (
                          <p className="text-xs text-amber-200 leading-relaxed italic">
                            📝 {bookmarkAnnotations[topicDetail.topic.id].note}
                          </p>
                        )}
                        {bookmarkAnnotations[topicDetail.topic.id].tags && bookmarkAnnotations[topicDetail.topic.id].tags.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {bookmarkAnnotations[topicDetail.topic.id].tags.map((tg) => (
                              <span key={tg} className="text-[10px] font-semibold text-amber-300 bg-amber-950/60 px-1.5 py-0.2 rounded border border-amber-800/40">
                                #{tg}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  )}
                  <h2 className="text-lg font-bold text-slate-100">
                    {topicDetail.topic.title}
                  </h2>
                  <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-400">
                        ✨ Synthesized Intelligence
                      </span>
                      <button
                        title="Generate a multi-source synthesis of this topic (uses the local LLM when available)"
                        onClick={handleSummarize}
                        disabled={isSummarizing}
                        className="px-2 py-0.5 text-[10px] font-semibold bg-cyan-950 text-cyan-300 border border-cyan-800 hover:bg-cyan-900 rounded transition disabled:opacity-50"
                      >
                        {isSummarizing ? "Synthesizing..." : "⚡ Refresh AI Summary"}
                      </button>
                    </div>
                    <div className="text-xs text-slate-300 leading-relaxed whitespace-pre-line font-mono">
                      {topicDetail.topic.summary}
                    </div>
                  </div>
                </div>

                {/* Extracted Named Entities */}
                {topicDetail.topic.entities && topicDetail.topic.entities.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase text-slate-400 tracking-wider">
                        Key Extracted Entities ({topicDetail.topic.entities.length})
                      </h4>
                      {selectedEntityFilter && (
                        <button
                          title="Remove the active entity filter and show all events"
                          type="button"
                          onClick={() => setSelectedEntityFilter(null)}
                          className="text-[10px] text-cyan-400 hover:text-cyan-300 transition"
                        >
                          Clear Entity Filter ✕
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {topicDetail.topic.entities.map((ent, idx) => {
                        const isSelected = selectedEntityFilter === ent;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setSelectedEntityFilter(isSelected ? null : ent)}
                            title={`Filter articles citing ${ent}`}
                            className={`px-2 py-0.5 rounded text-xs font-medium border transition flex items-center space-x-1 ${
                              isSelected
                                ? "bg-cyan-600 text-white border-cyan-400 shadow-sm"
                                : "bg-slate-800 text-cyan-300 border-slate-700 hover:border-cyan-500"
                            }`}
                          >
                            <span>👤</span>
                            <span>{ent}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Narrative Evolution Timeline */}
                {topicDetail.topic.timeline && topicDetail.topic.timeline.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase text-slate-400 tracking-wider">
                        Narrative Evolution Timeline
                      </h4>
                      <div className="flex items-center space-x-1.5 text-[10px]">
                        <button
                          title="Toggle timeline order between oldest-first and newest-first"
                          type="button"
                          onClick={() => setTimelineOrder(timelineOrder === "asc" ? "desc" : "asc")}
                          className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded border border-slate-700 transition"
                        >
                          {timelineOrder === "asc" ? "Oldest First ↑" : "Newest First ↓"}
                        </button>
                        <select
                          value={timelinePolarityFilter}
                          onChange={(e) => setTimelinePolarityFilter(e.target.value as "all" | "positive" | "negative")}
                          className="px-1.5 py-0.5 bg-slate-800 text-slate-300 rounded border border-slate-700 focus:outline-none"
                        >
                          <option value="all">All Sentiment</option>
                          <option value="positive">+ Positive</option>
                          <option value="negative">- Negative</option>
                        </select>
                      </div>
                    </div>
                    <div className="relative border-l border-cyan-800/60 ml-2 pl-4 space-y-3">
                      {[...topicDetail.topic.timeline]
                        .filter((event) => {
                          if (timelinePolarityFilter === "positive") return (event.polarity || 0) > 0.05;
                          if (timelinePolarityFilter === "negative") return (event.polarity || 0) < -0.05;
                          return true;
                        })
                        .sort((a, b) => {
                          const timeA = new Date(a.timestamp || 0).getTime();
                          const timeB = new Date(b.timestamp || 0).getTime();
                          return timelineOrder === "asc" ? timeA - timeB : timeB - timeA;
                        })
                        .map((event, idx) => (
                          <div key={idx} className="relative group">
                            <div className="absolute -left-[21px] top-1.5 w-2.5 h-2.5 rounded-full bg-cyan-400 group-hover:scale-125 transition" />
                            <div className="text-xs flex items-center space-x-2">
                              <span className="text-cyan-400 font-semibold">{event.source}</span>
                              {event.source_type && (
                                <span className="text-[10px] uppercase font-bold px-1.5 py-0.2 bg-slate-800 text-slate-400 rounded">
                                  {event.source_type}
                                </span>
                              )}
                              {event.polarity !== undefined && (
                                <span className={`text-[10px] font-bold ${polarityColor(event.polarity)}`}>
                                  {event.polarity > 0 ? "+" : ""}{Math.round(event.polarity * 100)}%
                                </span>
                              )}
                              <span className="text-slate-500">
                                {event.timestamp ? new Date(event.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "Recent"}
                              </span>
                            </div>
                            <p className="text-xs text-slate-200 mt-0.5">{event.headline}</p>
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                {/* Sources List (parity: per-feed scoping inside the deep-dive) */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold uppercase text-slate-400 tracking-wider">
                      Correlated Source Articles ({
                        topicDetail.articles.filter((a) => {
                          if (selectedEntityFilter && !a.title.toLowerCase().includes(selectedEntityFilter.toLowerCase())) return false;
                          if (selectedArticleSourceFilter && (a.source_name || "Unknown source") !== selectedArticleSourceFilter) return false;
                          return true;
                        }).length
                      })
                      {selectedEntityFilter && <span className="text-cyan-400 font-normal lowercase ml-1.5">(mentioning {selectedEntityFilter})</span>}
                      {selectedArticleSourceFilter && <span className="text-cyan-400 font-normal lowercase ml-1.5">(from {selectedArticleSourceFilter})</span>}
                    </h4>
                    {Array.from(new Set(topicDetail.articles.map((a) => a.source_name || "Unknown source"))).length > 1 && (
                      <select
                        value={selectedArticleSourceFilter || "all"}
                        onChange={(e) => setSelectedArticleSourceFilter(e.target.value === "all" ? null : e.target.value)}
                        title="Show correlated articles from one source only, or all sources"
                        className="px-1.5 py-0.5 bg-slate-800 text-slate-300 text-[10px] rounded border border-slate-700 focus:outline-none shrink-0"
                      >
                        <option value="all">All sources</option>
                        {Array.from(new Set(topicDetail.articles.map((a) => a.source_name || "Unknown source"))).sort((x, y) => x.localeCompare(y)).map((name) => (
                          <option key={name} value={name}>{name}</option>
                        ))}
                      </select>
                    )}
                  </div>
                  {(selectedEntityFilter || selectedArticleSourceFilter) && (
                    <button
                      title="Remove the active article filters and show every correlated article"
                      type="button"
                      onClick={() => { setSelectedEntityFilter(null); setSelectedArticleSourceFilter(null); }}
                      className="text-[10px] text-cyan-400 hover:text-cyan-300 transition"
                    >
                      Clear article filters ✕
                    </button>
                  )}
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {topicDetail.articles
                      .filter((art) => {
                        if (selectedEntityFilter && !art.title.toLowerCase().includes(selectedEntityFilter.toLowerCase())) return false;
                        if (selectedArticleSourceFilter && (art.source_name || "Unknown source") !== selectedArticleSourceFilter) return false;
                        return true;
                      })
                      .map((art) => (
                      <div key={art.id} className="bg-slate-950 p-3 rounded-lg border border-slate-800 text-xs flex justify-between items-center">
                        <span className="font-medium text-slate-200 truncate mr-2">{art.title}</span>
                        {art.url ? (
                          <a
                            href={art.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-cyan-400 hover:underline shrink-0"
                          >
                            Open Link ↗
                          </a>
                        ) : (
                          <span className="text-slate-500">Internal</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Aggregated Discussions */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase text-slate-400 tracking-wider">
                    Community & Social Context
                  </h4>
                  <div className="space-y-2">
                    {topicDetail.discussions.length > 0 ? (
                      topicDetail.discussions.map((d) => (
                        <div key={d.id} className="bg-slate-950 p-3 rounded-lg border border-slate-800 text-xs space-y-2">
                          <div className="flex justify-between items-center text-slate-400">
                            <span className="font-semibold text-cyan-400">{d.platform}</span>
                            <span>Polarity Score: {Math.round((d.sentiment_score || 0) * 100)}%</span>
                          </div>
                          <p className="text-slate-300">{d.raw_comments_text}</p>
                          {d.comment_topics && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {d.comment_topics.map((t, idx) => (
                                <span key={idx} className="bg-slate-900 border border-slate-800 px-1.5 py-0.5 rounded text-[10px] text-slate-400">
                                  #{t}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))
                    ) : (
                      <div className="text-xs text-slate-500 italic">No community discussions recorded for this topic.</div>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="py-12 text-center text-slate-500 text-sm animate-pulse">
                Loading cluster intelligence deep dive...
              </div>
            )}
          </div>
        </div>
      )}

      {/* Offline Storage & Cache Manager Modal */}
      {showOfflineModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-xl bg-slate-900 border border-cyan-800/80 rounded-xl p-6 shadow-2xl space-y-6">
            <button
              title="Close the offline cache panel"
              onClick={() => setShowOfflineModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white transition"
            >
              ✕
            </button>

            <div>
              <h2 className="text-xl font-bold text-cyan-400 flex items-center space-x-2">
                <span>💾 Offline Intelligence Storage</span>
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Omnifeed uses IndexedDB & Service Worker caches to provide seamless offline intelligence across Desktop, PWA, and Web.
              </p>
            </div>

            {/* Storage telemetry metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Cached Topics</span>
                <p className="text-xl font-bold text-cyan-300 mt-1">{offlineMetrics.topicCount}</p>
                <span className="text-[10px] text-slate-500">In IndexedDB store</span>
              </div>
              <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Cached Details</span>
                <p className="text-xl font-bold text-emerald-400 mt-1">{offlineMetrics.detailCount}</p>
                <span className="text-[10px] text-slate-500">Deep-dive stories</span>
              </div>
              <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Saved Feeds</span>
                <p className="text-xl font-bold text-purple-400 mt-1">{offlineMetrics.sourceCount || 0}</p>
                <span className="text-[10px] text-slate-500">Offline channels</span>
              </div>
              <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Estimated Footprint</span>
                <p className="text-xl font-bold text-amber-300 mt-1">
                  {(offlineMetrics.estimatedBytes / 1024).toFixed(1)} KB
                </p>
                <span className="text-[10px] text-slate-500">Persistent disk storage</span>
              </div>
            </div>

            {/* Browser Storage Quota Telemetry */}
            {storageQuota.quotaBytes > 0 && (
              <div className="bg-slate-950/70 p-3 rounded-lg border border-slate-800/80 flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-semibold text-slate-300 flex items-center space-x-1.5">
                    <span>📊 Storage Quota Governance</span>
                    <span className="text-[9px] bg-slate-800 text-cyan-400 px-1.5 py-0.5 rounded font-mono">
                      {storageQuota.percentUsed.toFixed(1)}% used
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {(storageQuota.usageBytes / (1024 * 1024)).toFixed(1)} MB used of {(storageQuota.quotaBytes / (1024 * 1024)).toFixed(0)} MB allocated quota
                  </div>
                </div>
                <div className="w-24 bg-slate-800 rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-cyan-500 h-1.5 rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.max(2, storageQuota.percentUsed))}%` }}
                  />
                </div>
              </div>
            )}

            {/* Offline actions */}
            <div className="space-y-3 pt-2">
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => exportVault()}
                  className="px-3 py-2 text-xs font-semibold bg-cyan-900/40 hover:bg-cyan-900/60 text-cyan-300 border border-cyan-700/60 rounded transition flex items-center space-x-1.5"
                >
                  <span>📦 Export Offline Vault</span>
                </button>

                <button
                  onClick={() => compactVault()}
                  title="Prunes oldest unbookmarked story details while strictly preserving all bookmarked topics, custom notes, and pending offline sync actions"
                  className="px-3 py-2 text-xs font-semibold bg-amber-950/40 hover:bg-amber-950/60 text-amber-300 border border-amber-800/60 rounded transition flex items-center space-x-1.5"
                >
                  <span>🗜️ Compact Vault</span>
                </button>

                <button
                  onClick={() => purgeCache()}
                  className="px-3 py-2 text-xs font-semibold bg-rose-950/40 hover:bg-rose-950/60 text-rose-300 border border-rose-800/60 rounded transition flex items-center space-x-1.5"
                >
                  <span>🧹 Purge Offline Cache</span>
                </button>

                <button
                  onClick={() => precacheDeepDives()}
                  title="Pre-fetch and persist deep-dive stories, narrative timelines, and correlated articles into IndexedDB"
                  className="px-3 py-2 text-xs font-semibold bg-emerald-950/60 hover:bg-emerald-900/80 text-emerald-300 border border-emerald-700/60 rounded transition flex items-center space-x-1.5"
                >
                  <span>⬇️ Pre-Cache All Deep-Dives</span>
                </button>

                <label className="px-3 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-800/80 rounded transition flex items-center space-x-1.5 cursor-pointer" title="Import a previously exported JSON vault: restores topics, bookmarks, notes, feeds, and queued sync actions">
                  <span>📥 Import Vault</span>
                  <input
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={async (e) => {
                      await importVault(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>

                <button
                  onClick={() => refreshMetrics()}
                  className="px-3 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded transition flex items-center space-x-1.5"
                >
                  <span>🔄 Refresh Metrics</span>
                </button>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                <span>
                  Pending Background Sync Queue: <strong className="text-slate-300">{pendingSyncCount} operations</strong>
                </span>
                <div className="flex items-center space-x-2">
                  <button
                    onClick={async () => {
                      const nextState = !showSyncAuditHistory;
                      setShowSyncAuditHistory(nextState);
                      if (nextState) {
                        const logs = await getSyncAuditHistory(25);
                        setSyncAuditLogs(logs);
                      }
                    }}
                    className="px-2 py-0.5 text-[11px] text-cyan-400 hover:text-cyan-300 hover:underline"
                  >
                    {showSyncAuditHistory ? "Hide Sync Audit Log ▲" : "View Sync Audit Log ▼"}
                  </button>
                  {pendingSyncCount > 0 && (
                    <button
                      onClick={replayOfflineQueue}
                      className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-950/60 hover:bg-emerald-900/80 text-emerald-300 border border-emerald-700/60 rounded transition flex items-center space-x-1"
                    >
                      <span>⚡ Replay Queue Now</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Sync Audit History Drawer */}
              {showSyncAuditHistory && (
                <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 space-y-2 mt-2 max-h-48 overflow-y-auto">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
                    <span>Sync Audit History & Conflict Log</span>
                    <button
                      onClick={async () => {
                        await clearSyncAuditHistory();
                        setSyncAuditLogs([]);
                      }}
                      className="text-[10px] text-rose-400 hover:text-rose-300 hover:underline"
                    >
                      Clear Log
                    </button>
                  </div>
                  {syncAuditLogs.length === 0 ? (
                    <p className="text-[11px] text-slate-500 italic">No synchronization events recorded yet.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {syncAuditLogs.map((log, idx) => (
                        <div
                          key={log.id || idx}
                          className="flex items-center justify-between text-[11px] bg-slate-900/80 p-2 rounded border border-slate-800"
                        >
                          <div className="flex items-center space-x-2">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                                log.status === "synced"
                                  ? "bg-emerald-950 text-emerald-400 border border-emerald-800/80"
                                  : log.status === "conflict_resolved"
                                  ? "bg-cyan-950 text-cyan-400 border border-cyan-800/80"
                                  : "bg-rose-950 text-rose-400 border border-rose-800/80"
                              }`}
                            >
                              {log.status}
                            </span>
                            <span className="font-mono text-slate-300 text-[10px]">{log.action_type}</span>
                            <span className="text-slate-400 truncate max-w-[240px] sm:max-w-[320px]">{log.details}</span>
                          </div>
                          <span className="text-[10px] text-slate-500 font-mono flex-shrink-0">
                            {new Date(log.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Feed Management Modal */}
      {showFeedsModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-xl w-full p-6 space-y-6 shadow-2xl relative my-8">
            <button
              onClick={() => setShowFeedsModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-2 rounded-lg bg-slate-800/60 hover:bg-slate-800 transition text-xs"
            >
              ✕ Close
            </button>

            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-white flex items-center space-x-2">
                  <span>📡 Feed Sources & Subscriptions</span>
                </h3>
                {feedHealthSummary && (
                  <div className="flex items-center space-x-2 text-[10px]">
                    <span className="bg-emerald-950 text-emerald-400 border border-emerald-800 px-2 py-0.5 rounded font-mono font-bold">
                      {feedHealthSummary.uptimePct}% Uptime
                    </span>
                    <span className="bg-slate-800 text-cyan-300 border border-slate-700 px-2 py-0.5 rounded font-mono">
                      ~{feedHealthSummary.avgLatency}ms
                    </span>
                  </div>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Configure news wires, custom RSS/Atom feeds, and monitor real-time channel health.
              </p>
            </div>

            {/* Dead-Letter Diagnostics (v1.0.31): surfaces the ingestion
                failure log that previously only reached server stdout. Always
                rendered so the green state is explicit reassurance, not an
                empty gap the user has to interpret. */}
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
              <h4 className="text-xs font-bold uppercase text-slate-300 tracking-wider flex items-center space-x-2">
                <span>🩺 Ingestion Health</span>
                {ingestionFailuresOpen > 0 ? (
                  <span
                    className="bg-red-950 text-red-400 border border-red-800 px-2 py-0.5 rounded font-mono font-bold"
                    title="Sources with unresolved fetch/parse failures in the dead-letter log"
                  >
                    ⚠️ {ingestionFailuresOpen} failing
                  </span>
                ) : (
                  <span
                    className="bg-emerald-950 text-emerald-400 border border-emerald-800 px-2 py-0.5 rounded font-mono"
                    title="No unresolved fetch/parse failures are recorded"
                  >
                    ✓ all feeds clear
                  </span>
                )}
              </h4>
              <p
                className="text-[10px] text-slate-500 mt-1"
                title="A row is recorded when a feed cannot be fetched or parsed (timeouts, HTTP errors, malformed XML) and clears automatically when the source fetches successfully again."
              >
                Dead-letter log of recent fetch/parse failures. Rows clear automatically when a source recovers.
              </p>
              {ingestionFailures.length > 0 && (
                <div className="mt-3 space-y-1.5">
                  {ingestionFailures.map((f) => (
                    <div
                      key={f.id}
                      className="flex items-start justify-between gap-2 bg-slate-900 border border-red-900/50 rounded px-2.5 py-1.5 text-[10px]"
                    >
                      <div className="min-w-0">
                        <div
                          className="text-slate-200 font-semibold truncate"
                          title={f.source_url || f.source_label || "Unknown source"}
                        >
                          {f.source_label || f.source_url || "Unknown source"}
                        </div>
                        <div className="text-red-300 font-mono truncate" title={f.message || "No detail recorded"}>
                          {f.error_class || "error"}
                          {f.http_status ? ` · HTTP ${f.http_status}` : ""}
                          {f.message ? ` · ${f.message}` : ""}
                        </div>
                      </div>
                      <div
                        className="text-slate-500 whitespace-nowrap font-mono"
                        title="When the failure was recorded (UTC)"
                      >
                        {f.created_at ? new Date(f.created_at).toLocaleString() : ""}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Subscribe Form */}
            <form onSubmit={handleAddFeed} className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-3">
              <h4 className="text-xs font-bold uppercase text-slate-300 tracking-wider">
                Subscribe to New Feed
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-400 uppercase mb-1" title="Display name for the feed as it appears in the source list">
                    Feed Name / Publication
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Ars Technica"
                    value={newFeedName}
                    onChange={(e) => setNewFeedName(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-400 uppercase mb-1" title="Category used for grouping and sentiment cross-referencing">
                    Feed Type
                  </label>
                  <select
                    value={newFeedType}
                    onChange={(e) => setNewFeedType(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500"
                  >
                    <option value="tech">Technology</option>
                    <option value="general">General / Mainstream</option>
                    <option value="business">Business</option>
                    <option value="politics">Politics</option>
                    <option value="science">Science</option>
                    <option value="social">Social Media</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-400 uppercase mb-1" title="RSS or Atom URL of the feed; leave empty for non-HTTP listeners (firehose sources)">
                  RSS / Atom Feed URL
                </label>
                <input
                  type="url"
                  placeholder="https://example.com/feed.xml"
                  value={newFeedUrl}
                  onChange={(e) => setNewFeedUrl(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
              </div>

              {feedSubmitError && (
                <div className="text-xs text-rose-400 bg-rose-950/40 border border-rose-900 p-2 rounded">
                  {feedSubmitError}
                </div>
              )}

              <button
                type="submit"
                disabled={isAddingFeed}
                className="w-full py-1.5 text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white rounded transition shadow disabled:opacity-50"
              >
                {isAddingFeed ? "Subscribing..." : "➕ Subscribe to Feed"}
              </button>
            </form>

            {/* Active Sources List */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase text-slate-400 tracking-wider">
                  Active Ingestion Channels ({feedSources.length})
                </h4>
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={exportOpml}
                    title="Export feed subscriptions as standard OPML 2.0 XML document"
                    className="px-2 py-1 text-[10px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded transition flex items-center space-x-1"
                  >
                    <span>📑 Export OPML</span>
                  </button>

                  <label
                    title="Import feeds from OPML or XML document"
                    className="px-2 py-1 text-[10px] font-semibold bg-cyan-950/60 hover:bg-cyan-900/80 text-cyan-300 border border-cyan-800 rounded transition flex items-center space-x-1 cursor-pointer"
                  >
                    <span>📥 Import OPML</span>
                    <input
                      type="file"
                      accept=".opml,.xml"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        await importOpml(file);
                        e.target.value = "";
                      }}
                    />
                  </label>

                  <button
                    type="button"
                    onClick={handleHeartbeat}
                    title="Run an automated health heartbeat across all registered feed sources and refresh global diagnostics"
                    className="px-2 py-1 text-[10px] font-semibold bg-cyan-950/60 hover:bg-cyan-900/80 text-cyan-300 border border-cyan-800 rounded transition flex items-center space-x-1"
                  >
                    <span>💓 Heartbeat</span>
                  </button>

                  <button
                    type="button"
                    onClick={handlePingAll}
                    title="Probe latency and reachability across all registered feed sources concurrently"
                    className="px-2 py-1 text-[10px] font-semibold bg-emerald-950/60 hover:bg-emerald-900/80 text-emerald-300 border border-emerald-800 rounded transition flex items-center space-x-1"
                  >
                    <span>⚡ Ping All</span>
                  </button>
                </div>
              </div>
              <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                {feedSources.map((source) => (
                  <div
                    key={source.id}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center space-x-2">
                        <span className="font-semibold text-slate-200">{source.name}</span>
                        <span className="text-[10px] uppercase font-bold px-1.5 py-0.2 bg-slate-900 text-cyan-400 rounded border border-slate-800">
                          {source.type}
                        </span>
                        <span className="text-[10px] text-emerald-400">● Active</span>
                        <span className="text-[10px] text-slate-400 bg-slate-900 px-1.5 py-0.2 rounded border border-slate-800 font-mono">
                          {source.article_count !== undefined ? `${source.article_count} articles` : "0 articles"}
                        </span>
                      </div>
                      {source.url && (
                        <p className="text-[11px] text-slate-500 truncate max-w-sm">{source.url}</p>
                      )}
                      {source.latency_ms !== undefined && (
                        <div className="flex items-center space-x-1 text-[10px] pt-0.5">
                          <span
                            className={
                              source.status === "healthy"
                                ? "text-emerald-400"
                                : source.status === "degraded"
                                ? "text-amber-400"
                                : "text-rose-400"
                            }
                          >
                            ● {source.status} ({source.latency_ms}ms)
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center space-x-1">
                      <button
                        onClick={() => handlePingSource(source.id)}
                        disabled={pingingSourceId === source.id}
                        title="Probe feed health and measure endpoint latency"
                        className="px-2 py-1 text-[10px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 rounded border border-slate-700 transition"
                      >
                        {pingingSourceId === source.id ? "Pinging..." : "⚡ Ping"}
                      </button>
                      {source.id > 5 && (
                        <button
                          onClick={() => handleDeleteFeed(source.id)}
                          title="Unsubscribe from feed source"
                          className="text-rose-400 hover:text-rose-300 p-1.5 rounded hover:bg-rose-950/40 transition"
                        >
                          🗑️
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Keyboard Shortcuts Reference Modal */}
      {showShortcutsModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl relative space-y-4">
            <button
              onClick={() => setShowShortcutsModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-2 rounded-lg bg-slate-800/60 hover:bg-slate-800 transition text-xs"
            >
              ✕ Close
            </button>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-cyan-400 flex items-center space-x-2">
                <span>⌨️</span>
                <span>Keyboard Shortcuts Reference</span>
              </h3>
              <p className="text-xs text-slate-400">Navigate and triage intelligence feeds without touching the mouse.</p>
            </div>
            <div className="space-y-2 text-xs divide-y divide-slate-800/80">
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-300">Next topic cluster</span>
                <kbd className="px-2 py-0.5 bg-slate-800 border border-slate-700 rounded text-cyan-400 font-mono">j</kbd>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-300">Previous topic cluster</span>
                <kbd className="px-2 py-0.5 bg-slate-800 border border-slate-700 rounded text-cyan-400 font-mono">k</kbd>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-300">Open focused cluster deep-dive</span>
                <kbd className="px-2 py-0.5 bg-slate-800 border border-slate-700 rounded text-cyan-400 font-mono">Enter</kbd>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-300">Toggle bookmark on focused / open topic</span>
                <kbd className="px-2 py-0.5 bg-slate-800 border border-slate-700 rounded text-amber-400 font-mono">b</kbd>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-300">Focus search bar</span>
                <kbd className="px-2 py-0.5 bg-slate-800 border border-slate-700 rounded text-cyan-400 font-mono">/</kbd>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-300">Close open modal or clear search focus</span>
                <kbd className="px-2 py-0.5 bg-slate-800 border border-slate-700 rounded text-slate-400 font-mono">Esc</kbd>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-300">Switch category domain (All → Entertainment)</span>
                <kbd className="px-2 py-0.5 bg-slate-800 border border-slate-700 rounded text-cyan-400 font-mono">1 – 7</kbd>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-300">Star / bookmark (alias of b)</span>
                <kbd className="px-2 py-0.5 bg-slate-800 border border-slate-700 rounded text-amber-400 font-mono">f</kbd>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-300">Mark focused / open topic read / unread (toggle)</span>
                <kbd className="px-2 py-0.5 bg-slate-800 border border-slate-700 rounded text-cyan-400 font-mono">m</kbd>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-300">Edit note / tags on focused / open bookmark</span>
                <kbd className="px-2 py-0.5 bg-slate-800 border border-slate-700 rounded text-amber-400 font-mono">t</kbd>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-300">Open full original article (open topic)</span>
                <kbd className="px-2 py-0.5 bg-slate-800 border border-slate-700 rounded text-cyan-400 font-mono">w</kbd>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-300">Translate open topic&apos;s article</span>
                <kbd className="px-2 py-0.5 bg-slate-800 border border-slate-700 rounded text-cyan-400 font-mono">q</kbd>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-300">Sync feeds &amp; refresh the grid</span>
                <kbd className="px-2 py-0.5 bg-slate-800 border border-slate-700 rounded text-cyan-400 font-mono">r</kbd>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-300">Switch view: List / Magazine</span>
                <kbd className="px-2 py-0.5 bg-slate-800 border border-slate-700 rounded text-cyan-400 font-mono">⇧1 / ⇧2</kbd>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-300">Toggle this help dialog</span>
                <kbd className="px-2 py-0.5 bg-slate-800 border border-slate-700 rounded text-cyan-400 font-mono">?</kbd>
              </div>
            </div>
          </div>
        </div>
      )}
        </div>
      </div>
    </div>
  );
}
