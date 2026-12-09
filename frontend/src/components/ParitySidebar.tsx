"use client";

import { useMemo, useState } from "react";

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
  category?: string | null;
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
}

const STORAGE_KEY = "omnifeed_parity_sidebar_collapsed";

export function ParitySidebar({
  topics,
  globalCategoryCounts,
  activeSourceId,
  setActiveSourceId,
  bookmarkedCount,
  sources,
  activeCategory,
  setActiveCategory,
  showOnlyBookmarks,
  setShowOnlyBookmarks,
  onManageFeeds,
}: ParitySidebarProps) {
  // Collapse is remembered across sessions like every competitor's rail.
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });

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
          }}
          title="Front-page view: all clustered topics, newest first"
          aria-current={!showOnlyBookmarks && activeCategory === "All"}
          className={`${rowBase} ${
            !showOnlyBookmarks && activeCategory === "All"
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
          onClick={() => setShowOnlyBookmarks(!showOnlyBookmarks)}
          title="Articles and topics you saved to read later"
          aria-current={showOnlyBookmarks}
          className={`${rowBase} ${
            showOnlyBookmarks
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
              }}
              title="Show topics from every folder"
              className={`${rowBase} ${
                activeCategory === "All" && !showOnlyBookmarks
                  ? "text-cyan-300 font-semibold"
                  : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
              }`}
            >
              <span className="truncate">All topics</span>
              <span className="text-[10px] text-slate-500 font-mono">{totalCount}</span>
            </button>
            {categoryCounts.map(([category, count]) => (
              <button
                key={category}
                onClick={() => {
                  setActiveCategory(category);
                  setShowOnlyBookmarks(false);
                  setActiveSourceId(null);
                }}
                title={`Filter the topic grid to the ${category} folder`}
                className={`${rowBase} ${
                  activeCategory === category && !showOnlyBookmarks
                    ? "text-cyan-300 font-semibold"
                    : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
                }`}
              >
                <span className="truncate">{category}</span>
                <span className="text-[10px] text-slate-500 font-mono">{count}</span>
              </button>
            ))}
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
