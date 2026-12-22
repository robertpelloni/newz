"use client";

import { useEffect, useMemo, useState } from "react";

// ---------------------------------------------------------------------------
// ParitySidebar (v1.0.33) - the competitor-familiar navigation rail.
//
// WHY: Feedly and Inoreader both anchor their whole UI on a left sidebar
// (Today / Read Later / folder tree with unread counts / feed list). The
// parity program (docs/COMPETITIVE_PARITY.md) requires our default posture to
// match that arrangement element-for-element, so this rail uses competitor
// naming ("Today", "Read Later", "Folders", "Feeds") and ordering, and drives
// the SAME filter state the topic grid already uses - no parallel filtering
// logic. Structural prop types (no imports from page.tsx) keep this a leaf
// component with zero cycle risk.
//
// Known scope boundary (documented, tracked in TODO.md): feed rows show
// per-source article counts and open source management; a per-feed ARTICLES
// filter needs a source dimension in the topics query and lands with the
// folder-tree follow-up. Folder rows and Read Later are full click-to-filter.
// ---------------------------------------------------------------------------

export interface SidebarTopicLike {
  id: number;
  title?: string | null;
  category?: string | null;
  /** Article count hint for tree child rows (the deep-dive shows the full set). */
  article_count?: number | null;
}

export interface SidebarSourceLike {
  id: number;
  name: string;
  article_count?: number | null;
}

export interface ParitySidebarProps {
  topics: SidebarTopicLike[];
  /** Global per-folder totals from the /api/topics facet. Preferred over the
   *  page-derived fallback: competitors show folder TOTALS, not page counts. */
  globalCategoryCounts?: Record<string, number>;
  /** Unread facet (v1.0.38): per-folder count of topics the client has NOT
   *  marked read (exact global numbers - the client sends its bounded read
   *  set). Absent on offline/legacy payloads, which fall back to totals. */
  unreadCategoryCounts?: Record<string, number>;
  /** Open a topic deep-dive from a tree child row. */
  onOpenTopic: (_id: number) => void;
  /** Per-feed filter (v1.0.34): id of the source whose topics the grid shows.
   *  Feed rows and folder rows are ALTERNATIVE navigation axes (Feedly/Inoreader
   *  semantics): selecting one clears the other. */
  activeSourceId?: number | null;
  setActiveSourceId: (_id: number | null) => void;
  bookmarkedCount: number;
  sources: SidebarSourceLike[];
  activeCategory: string;
  setActiveCategory: (_c: string) => void;
  showOnlyBookmarks: boolean;
  setShowOnlyBookmarks: (_v: boolean) => void;
  onManageFeeds: () => void;
  /** Read id set (drives the Archive badge; the list itself stays server-side). */
  readIds: number[];
  /** Device-local open history, most-recent-first (Recently Read rail). */
  recentHistory: Array<{ id: number; title: string }>;
  /** Tag collections derived from bookmark annotations (Boards rail). */
  boards: Array<{ name: string; count: number }>;
  /** Currently selected board (null = every board); mirrors the tag filter. */
  activeBoard: string | null;
  onSelectBoard: (_name: string | null) => void;
  /** Archive view: the grid shows read topics only (Inoreader Saved/Archive). */
  showArchive: boolean;
  setShowArchive: (_v: boolean) => void;
}

const STORAGE_KEY = "omnifeed_parity_sidebar_collapsed";

export function ParitySidebar({
  topics,
  globalCategoryCounts,
  unreadCategoryCounts,
  onOpenTopic,
  activeSourceId,
  setActiveSourceId,
  bookmarkedCount,
  sources,
  activeCategory,
  setActiveCategory,
  showOnlyBookmarks,
  setShowOnlyBookmarks,
  onManageFeeds,
  readIds,
  recentHistory,
  boards,
  activeBoard,
  onSelectBoard,
  showArchive,
  setShowArchive,
}: ParitySidebarProps) {
  // Collapse is remembered across sessions like every competitor's rail.
  // Hydration-safe: expanded on first paint, restored after mount. A lazy
  // localStorage initializer would diverge from the server prerender (which
  // has no localStorage) and throw React hydration error #418 - the same
  // posture as useReadState / useLayoutMode / useDisplayMode.
  const [collapsed, setCollapsed] = useState<boolean>(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(STORAGE_KEY) === "1") setCollapsed(true);
    } catch {
      // Best-effort restore; the rail stays expanded for this session.
    }
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Best-effort persistence; the rail still collapses for this session.
      }
      return next;
    });
  };

  // v1.0.38: per-folder tree expansion (competitor folders are expandable
  // trees). Persisted so the tree reopens where you left it; fail-closed to
  // {} on a corrupt entry (v1.0.36 trust-boundary posture).
  const TREE_KEY = "omnifeed.sidebar_tree_expanded";
  // Hydration-safe (see collapsed above): nothing expanded on first paint,
  // persisted expansion restored after mount.
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      const raw = localStorage.getItem(TREE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        setExpandedFolders(parsed as Record<string, boolean>);
      }
    } catch {
      // Corrupt entry degrades to nothing expanded (v1.0.36 trust-boundary posture).
    }
  }, []);
  const toggleFolder = (category: string) => {
    setExpandedFolders((prev) => {
      const next = { ...prev, [category]: !prev[category] };
      try {
        localStorage.setItem(TREE_KEY, JSON.stringify(next));
      } catch {
        // Best-effort persistence; the tree still expands for this session.
      }
      return next;
    });
  };

  // "All topics" unread rollup: sum of the unread facet when present.
  const allUnread =
    unreadCategoryCounts && Object.keys(unreadCategoryCounts).length > 0
      ? Object.values(unreadCategoryCounts).reduce((s, n) => s + n, 0)
      : null;

  // Folder counts: the API's global facet wins when present (Feedly/Inoreader
  // semantics = folder totals). The derived fallback keeps the rail honest
  // when the facet is missing (legacy payload, offline cache) - it counts
  // only loaded pages, which is why the facet exists.
  const categoryCounts = useMemo(() => {
    if (globalCategoryCounts && Object.keys(globalCategoryCounts).length > 0) {
      return Object.entries(globalCategoryCounts).sort((a, b) => b[1] - a[1]);
    }
    const counts = new Map<string, number>();
    for (const t of topics) {
      const key = (t.category || "General").trim() || "General";
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [topics, globalCategoryCounts]);

  // "All topics" row shows the same universe the folder counts sum to.
  const totalCount = categoryCounts.reduce((sum, [, n]) => sum + n, 0);

  const rowBase =
    "w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded text-xs transition";

  return (
    <aside
      data-testid="parity-sidebar"
      aria-label="Primary navigation"
      className={`${
        collapsed ? "w-12" : "w-56"
      } shrink-0 hidden lg:flex flex-col bg-slate-950 border-r border-slate-800 h-[calc(100vh-3.5rem)] sticky top-14 overflow-y-auto transition-all`}
    >
      {/* Rail header + collapse toggle (Feedly's hide-sidebar control) */}
      <div className="flex items-center justify-between px-2.5 py-2 border-b border-slate-800">
        {!collapsed && (
          <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
            Library
          </span>
        )}
        <button
          onClick={toggleCollapsed}
          title={collapsed ? "Expand navigation sidebar" : "Collapse navigation sidebar"}
          aria-label={collapsed ? "Expand navigation sidebar" : "Collapse navigation sidebar"}
          className="text-slate-500 hover:text-slate-200 px-1.5 py-0.5 rounded hover:bg-slate-800 transition"
        >
          {collapsed ? "»" : "«"}
        </button>
      </div>

      {/* Top-level views (Feedly: Today / Read Later) */}
      <div className="p-2 space-y-0.5">
        <button
          onClick={() => {
            setActiveCategory("All");
            setShowOnlyBookmarks(false);
            setActiveSourceId(null);
            setShowArchive(false);
          }}
          title="Front-page view: all clustered topics, newest first"
          aria-current={!showOnlyBookmarks && !showArchive && activeCategory === "All"}
          className={`${rowBase} ${
            !showOnlyBookmarks && !showArchive && activeCategory === "All"
              ? "bg-slate-800 text-white font-semibold"
              : "text-slate-300 hover:bg-slate-900 hover:text-white"
          }`}
        >
          <span className="flex items-center gap-2 truncate">
            <span>🏠</span>
            {!collapsed && <span>Today</span>}
          </span>
        </button>

        <button
          onClick={() => {
            setShowOnlyBookmarks(!showOnlyBookmarks);
            setShowArchive(false);
          }}
          title="Articles and topics you saved to read later"
          aria-current={showOnlyBookmarks && !showArchive}
          className={`${rowBase} ${
            showOnlyBookmarks && !showArchive
              ? "bg-slate-800 text-white font-semibold"
              : "text-slate-300 hover:bg-slate-900 hover:text-white"
          }`}
        >
          <span className="flex items-center gap-2 truncate">
            <span>🔖</span>
            {!collapsed && <span>Read Later</span>}
          </span>
          {!collapsed && bookmarkedCount > 0 && (
            <span
              className="text-[10px] bg-slate-800 text-slate-300 border border-slate-700 px-1.5 py-0.2 rounded-full font-bold"
              title={`${bookmarkedCount} saved item(s)`}
            >
              {bookmarkedCount}
            </span>
          )}
        </button>

        {/* Archive (parity: Inoreader Saved/Archive + Reeder smart feeds).
            Read-side counterpart of the unread triage filter: the grid shows
            read topics only. Takes precedence over the unread toggle (the two
            are mutually exclusive views). */}
        <button
          onClick={() => {
            setShowArchive(!showArchive);
            setShowOnlyBookmarks(false);
            setActiveSourceId(null);
          }}
          title={`Already-read topics, newest first (${readIds.length} marked read) — the archive counterpart of the unread filter`}
          aria-current={showArchive}
          className={`${rowBase} ${
            showArchive
              ? "bg-slate-800 text-white font-semibold"
              : "text-slate-300 hover:bg-slate-900 hover:text-white"
          }`}
        >
          <span className="flex items-center gap-2 truncate">
            <span>🗄️</span>
            {!collapsed && <span>Archive</span>}
          </span>
          {!collapsed && readIds.length > 0 && (
            <span
              className="text-[10px] bg-slate-800 text-slate-300 border border-slate-700 px-1.5 py-0.2 rounded-full font-bold"
              title={`${readIds.length} topics marked read`}
            >
              {readIds.length}
            </span>
          )}
        </button>

        {/* Recently Read (parity: Feedly Recently Read / Reeder history).
            Device-local open history, most-recent-first — one click reopens.
            Rendered only with room (expanded rail) and non-empty history. */}
        {!collapsed && recentHistory.length > 0 && (
          <div className="pt-1">
            <div className="px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-slate-600">
              Recently Read
            </div>
            <div className="space-y-0.5">
              {recentHistory.slice(0, 8).map((entry) => (
                <button
                  key={entry.id}
                  onClick={() => onOpenTopic(entry.id)}
                  title={`Reopen: ${entry.title}`}
                  className={`${rowBase} text-slate-400 hover:bg-slate-900 hover:text-slate-200`}
                >
                  <span className="truncate">🕘 {entry.title}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Folders (competitor term) = our category domains, click-to-filter */}
      {!collapsed && (
        <div className="px-2 pb-2">
          <div className="px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-slate-600">
            Folders
          </div>
          <div className="space-y-0.5">
            <button
              onClick={() => {
                setActiveCategory("All");
                setShowOnlyBookmarks(false);
                setActiveSourceId(null);
                setShowArchive(false);
              }}
              title={`Show topics from every folder${allUnread !== null ? ` (${allUnread} unread of ${totalCount})` : ""}`}
              className={`${rowBase} ${
                activeCategory === "All" && !showOnlyBookmarks && !showArchive
                  ? "text-cyan-300 font-semibold"
                  : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
              }`}
            >
              <span className="truncate">All topics</span>
              <span className="text-[10px] font-mono text-slate-500">
                {allUnread !== null ? (
                  <span className={allUnread > 0 ? "text-cyan-300 font-semibold" : ""}>{allUnread}</span>
                ) : (
                  totalCount
                )}
              </span>
            </button>
            {categoryCounts.map(([category, count]) => {
              const unread = unreadCategoryCounts?.[category] ?? null;
              const isExpanded = !!expandedFolders[category];
              // Child rows come from the loaded topics (the grid's current
              // pages) - a quick drill-in, not a full folder listing; the
              // "View all" row applies the real filter for the whole folder.
              const children = topics
                .filter((t) => ((t.category || "General").trim() || "General") === category)
                .slice(0, 4);
              return (
                <div key={category}>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => toggleFolder(category)}
                      aria-expanded={isExpanded}
                      aria-label={`${isExpanded ? "Collapse" : "Expand"} the ${category} folder`}
                      title={`${isExpanded ? "Collapse" : "Expand"} the ${category} folder`}
                      className="px-1 py-1 text-[10px] text-slate-500 hover:text-cyan-300 transition"
                    >
                      {isExpanded ? "▾" : "▸"}
                    </button>
                    <button
                      onClick={() => {
                        setActiveCategory(category);
                        setShowOnlyBookmarks(false);
                        setActiveSourceId(null);
                        setShowArchive(false);
                      }}
                      title={`Filter the topic grid to the ${category} folder${unread !== null ? ` (${unread} unread of ${count})` : ""}`}
                      className={`flex-1 ${rowBase} ${
                        activeCategory === category && !showOnlyBookmarks && !showArchive
                          ? "text-cyan-300 font-semibold"
                          : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
                      }`}
                    >
                      <span className="truncate">{category}</span>
                      <span className="text-[10px] text-slate-500 font-mono">
                        {unread !== null ? (
                          <span className={unread > 0 ? "text-cyan-300 font-semibold" : ""}>{unread}</span>
                        ) : (
                          count
                        )}
                      </span>
                    </button>
                  </div>
                  {isExpanded && (
                    <div className="ml-5 mt-0.5 space-y-0.5 border-l border-slate-800 pl-2">
                      {children.map((t) => (
                        <button
                          key={t.id}
                          onClick={() => onOpenTopic(t.id)}
                          title="Open this topic's deep-dive"
                          className="w-full text-left px-2 py-1 rounded text-[11px] text-slate-400 hover:bg-slate-900 hover:text-cyan-300 transition truncate"
                        >
                          {t.title || "Untitled topic"}
                        </button>
                      ))}
                      <button
                        onClick={() => {
                          setActiveCategory(category);
                          setShowOnlyBookmarks(false);
                          setActiveSourceId(null);
                          setShowArchive(false);
                        }}
                        title={`Show all ${count} topics in ${category}`}
                        className="w-full text-left px-2 py-1 rounded text-[11px] text-cyan-500 hover:bg-slate-900 transition"
                      >
                        View all →
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Boards (parity: Feedly Boards / Inoreader tags library). Boards ARE
          the tag library: every bookmark tag is a board, and one bookmarked
          topic lives in as many boards as it has tags (multi-membership by
          construction — categories stay single). Clicking a board shows the
          reading list filtered to that tag; clicking again clears it. */}
      {!collapsed && (
        <div className="px-2 pb-2">
          <div
            className="px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-slate-600"
            title="Curated collections: every bookmark tag is a board, and one bookmark can live in many boards at once"
          >
            Boards
          </div>
          <div className="space-y-0.5">
            {boards.length === 0 ? (
              <div
                className="px-2.5 py-1 text-[10px] text-slate-600 italic"
                title="Bookmark a topic and add tags to start a board"
              >
                No boards yet — tag a bookmark to start one
              </div>
            ) : (
              boards.map((board) => (
                <button
                  key={board.name}
                  onClick={() => onSelectBoard(activeBoard === board.name ? null : board.name)}
                  aria-current={activeBoard === board.name}
                  title={`${board.count} bookmarked topic(s) in the ${board.name} board — click to filter, click again to clear`}
                  className={`${rowBase} ${
                    activeBoard === board.name
                      ? "text-amber-300 font-semibold"
                      : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
                  }`}
                >
                  <span className="truncate">📌 {board.name}</span>
                  <span className="text-[10px] font-mono text-slate-500">{board.count}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Feeds = registered sources with per-source article counts */}
      <div className="px-2 pb-2 mt-auto">
        {!collapsed && (
          <div className="flex items-center justify-between px-2.5 py-1">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-600">
              Feeds
            </span>
            <button
              onClick={onManageFeeds}
              title="Open feed source management (add, remove, health)"
              className="text-[10px] text-slate-500 hover:text-cyan-300 transition"
            >
              Manage
            </button>
          </div>
        )}
        <div className="space-y-0.5">
          {!collapsed &&
            sources.slice(0, 12).map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  // Feed rows are a navigation axis of their own: selecting a
                  // feed shows its topics; clicking it again returns to All.
                  setActiveSourceId(activeSourceId === s.id ? null : s.id);
                  setActiveCategory("All");
                  setShowOnlyBookmarks(false);
                  setShowArchive(false);
                }}
                aria-current={activeSourceId === s.id}
                title={`${s.name} - ${s.article_count ?? 0} article(s) ingested. Click to show only topics carrying this feed's articles; click again to clear.`}
                className={`${rowBase} ${
                  activeSourceId === s.id
                    ? "bg-slate-800 text-cyan-300 font-semibold"
                    : "text-slate-500 hover:bg-slate-900 hover:text-slate-200"
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <span>📡</span>
                  <span className="truncate">{s.name}</span>
                </span>
                <span className="text-[10px] font-mono">{s.article_count ?? 0}</span>
              </button>
            ))}
          {!collapsed && sources.length > 12 && (
            <button
              onClick={onManageFeeds}
              title="View all registered feed sources"
              className="w-full text-left px-2.5 py-1 text-[10px] text-slate-600 hover:text-slate-300 transition"
            >
              +{sources.length - 12} more…
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
