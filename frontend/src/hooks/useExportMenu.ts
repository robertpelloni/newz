// useExportMenu — export menu state + download actions (Dashboard
// decomposition, v1.0.24).
//
// Extracted from page.tsx: the export-dropdown open state plus the two
// download paths:
//   - exportTopics: server-side serialization via /api/topics/export with the
//     current filters baked into the query string. Carries the v1.0.x
//     open-redirect guard (fail closed if the URL ever escapes the API
//     origin) and the synthetic-anchor download (popup-blocker exempt,
//     pinned rel="noopener noreferrer").
//   - exportBookmarks: client-side serialization of starred topics plus their
//     annotations (JSON or Markdown reading list) via Blob + anchor download.
//     Keeps the fail-closed alert() when nothing is starred (deliberate UX,
//     same policy as useOfflineVault).
//
// Self-contained except for read-only inputs (filters, topics, bookmark
// state) passed in by the component.

import { Dispatch, SetStateAction, useState } from "react";
import type { Topic } from "../app/page";
import type { BookmarkAnnotation } from "../utils/offlineStore";

export interface UseExportMenuOpts {
  /** Live filter state echoed into the server-side export query string. */
  sortBy: string;
  activeCategory: string;
  searchQuery: string;
  topics: Topic[];
  bookmarkedIds: number[];
  bookmarkAnnotations: Record<number, BookmarkAnnotation>;
}

export interface UseExportMenuResult {
  showExportMenu: boolean;
  setShowExportMenu: Dispatch<SetStateAction<boolean>>;
  exportTopics: (_format: "json" | "csv", _includeArticles?: boolean) => void;
  exportBookmarks: (_format: "markdown" | "json") => void;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export function useExportMenu(opts: UseExportMenuOpts): UseExportMenuResult {
  const { sortBy, activeCategory, searchQuery, topics, bookmarkedIds, bookmarkAnnotations } = opts;
  const [showExportMenu, setShowExportMenu] = useState<boolean>(false);

  const exportTopics = (format: "json" | "csv", includeArticles: boolean = false) => {
    setShowExportMenu(false);
    const url = new URL(`${API_BASE}/api/topics/export`);
    url.searchParams.append("format", format);
    url.searchParams.append("sort_by", sortBy);
    if (activeCategory !== "All") url.searchParams.append("category", activeCategory);
    if (searchQuery.trim()) url.searchParams.append("q", searchQuery.trim());
    if (includeArticles) url.searchParams.append("include_articles", "true");
    // SAFETY (open-redirect guard): the destination origin is fixed to API_BASE
    // at build time and user filter text only ever lands in encoded query
    // values, so this is our own export endpoint, never arbitrary navigation.
    // Assert the origin anyway: fail closed so a future refactor cannot
    // silently turn the export download into an open redirect.
    if (url.origin !== new URL(API_BASE).origin) {
      throw new Error(`export URL escaped the API origin: ${url.origin}`);
    }
    // Trigger via a synthetic anchor rather than window.open: anchor clicks
    // are exempt from popup blockers and let us pin rel="noopener noreferrer"
    // explicitly. Same UX as before (the backend serves the export as a
    // Content-Disposition download in a new tab).
    const anchor = document.createElement("a");
    anchor.href = url.toString();
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    anchor.click();
  };

  const exportBookmarks = (format: "markdown" | "json") => {
    setShowExportMenu(false);
    const saved = topics.filter((t) => bookmarkedIds.includes(t.id));
    if (saved.length === 0) {
      alert("No bookmarked topics to export. Star a topic first!");
      return;
    }

    if (format === "json") {
      const enriched = saved.map((t) => ({
        ...t,
        annotation: bookmarkAnnotations[t.id] || null,
      }));
      const blob = new Blob([JSON.stringify(enriched, null, 2)], { type: "application/json" });
      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = dlUrl;
      a.download = `omnifeed_bookmarks_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(dlUrl);
    } else {
      let md = `# Omnifeed Intelligence Reading List\n\n*Generated on: ${new Date().toUTCString()}*\n\n`;
      saved.forEach((t, i) => {
        const anno = bookmarkAnnotations[t.id];
        md += `### ${i + 1}. [${t.category?.toUpperCase() || "GENERAL"}] ${t.title}\n\n`;
        md += `> ${t.summary}\n\n`;
        md += `- **Articles correlated**: ${t.article_count}\n`;
        md += `- **Last updated**: ${t.last_updated || "N/A"}\n`;
        if (anno && anno.note) {
          md += `- **Note**: ${anno.note}\n`;
        }
        if (anno && anno.tags && anno.tags.length > 0) {
          md += `- **Tags**: ${anno.tags.map((tg) => `#${tg}`).join(" ")}\n`;
        }
        md += `\n---\n\n`;
      });
      const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = dlUrl;
      a.download = `omnifeed_bookmarks_${new Date().toISOString().slice(0, 10)}.md`;
      a.click();
      URL.revokeObjectURL(dlUrl);
    }
  };

  return {
    showExportMenu,
    setShowExportMenu,
    exportTopics,
    exportBookmarks,
  };
}
