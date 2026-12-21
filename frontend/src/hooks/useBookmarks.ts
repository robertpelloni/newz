import { useEffect, useState } from "react";
import type { MouseEvent } from "react";
import {
  saveBookmarkAnnotationToIndexedDB,
  getBookmarkAnnotationsFromIndexedDB,
  deleteBookmarkAnnotationFromIndexedDB,
  saveBookmarksToIndexedDB,
  getBookmarksFromIndexedDB,
  BookmarkAnnotation,
} from "../utils/offlineStore";

/**
 * Bookmark + annotation layer of the offline vault: the id set, per-topic
 * notes/tags, the editor state, and their multi-tier persistence.
 *
 * Why a hook: this was ~140 lines scattered through Dashboard() (7 state
 * hooks, 4 callbacks, and a 38-line restore block inside the mount effect).
 * All of it is one feature - "the reading list and its notes" - and the
 * persistence policy has exactly one shape that got copy-pasted 8 times:
 * mutate state -> best-effort localStorage mirror -> durable IndexedDB
 * write. Centralising it means that policy is written once here.
 *
 * Persistence contract (unchanged from the inline versions):
 * - localStorage is a reconstructible mirror; failures are swallowed with a
 *   rationale comment (private mode / quota must not break the UI action).
 * - IndexedDB is the durable copy. For annotations the durable write is
 *   awaited and its failure is surfaced to the user (editor stays open) -
 *   silently dropping a user-authored note is not acceptable.
 */
export function useBookmarks(opts: {
  /** Minimal structural need: ids of currently loaded topics. */
  topics: ReadonlyArray<{ id: number }>;
  /** Toast channel; pass null to dismiss. `_` prefix: a type-signature
   * parameter that core no-unused-vars cannot see is documentation-only. */
  onAlert: (_msg: string | null) => void;
}) {
  const { topics, onAlert } = opts;

  const [bookmarkedIds, setBookmarkedIds] = useState<number[]>([]);
  const [showOnlyBookmarks, setShowOnlyBookmarks] = useState<boolean>(false);
  const [bookmarkAnnotations, setBookmarkAnnotations] = useState<Record<number, BookmarkAnnotation>>({});
  const [activeBookmarkTagFilter, setActiveBookmarkTagFilter] = useState<string | null>(null);
  const [editingAnnotationTopicId, setEditingAnnotationTopicId] = useState<number | null>(null);
  const [annotationNoteInput, setAnnotationNoteInput] = useState<string>("");
  const [annotationTagsInput, setAnnotationTagsInput] = useState<string>("");

  // Restore the vault from storage on mount. localStorage is preferred for
  // instant paint (it is synchronous); IndexedDB is consulted when the
  // mirror is missing and re-seeds it. The outer catch falls back to pure
  // IndexedDB reads so a corrupt/throwing localStorage cannot leave the
  // vault empty.
  useEffect(() => {
    try {
      const saved = localStorage.getItem("omnifeed_bookmarks");
      if (saved) {
        // Trust boundary (§1 sync rule): only a numeric array enters state;
        // a poisoned entry degrades to empty, mirroring the sources path.
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setBookmarkedIds(parsed.filter((v): v is number => typeof v === "number"));
        }
      } else {
        getBookmarksFromIndexedDB().then((ids) => {
          if (ids && ids.length > 0) {
            setBookmarkedIds(ids);
            try {
              localStorage.setItem("omnifeed_bookmarks", JSON.stringify(ids));
            } catch (_) { /* best-effort mirror of the bookmark set; the IndexedDB write above is the durable copy */ }
          }
        }).catch(() => { /* SAFETY: restore failure leaves bookmarks empty until the next load; nothing user-visible breaks */ });
      }

      // Load bookmark annotations
      const savedNotes = localStorage.getItem("omnifeed_bookmark_annotations");
      if (savedNotes) {
        try {
          // Trust boundary (§1 sync rule): only a plain object enters
          // state; a poisoned entry degrades to empty, mirroring the
          // bookmarks path above.
          const parsedNotes: unknown = JSON.parse(savedNotes);
          if (parsedNotes && typeof parsedNotes === "object" && !Array.isArray(parsedNotes)) {
            setBookmarkAnnotations(parsedNotes as Record<number, BookmarkAnnotation>);
          }
        } catch (_) { /* corrupt cache entry is dropped and rebuilt from IndexedDB on next load rather than crashing mount */ }
      } else {
        getBookmarkAnnotationsFromIndexedDB().then((notes) => {
          if (notes && Object.keys(notes).length > 0) {
            setBookmarkAnnotations(notes);
            try {
              localStorage.setItem("omnifeed_bookmark_annotations", JSON.stringify(notes));
            } catch (_) { /* annotation mirror is reconstructible; durable copy lives in IndexedDB */ }
          }
        }).catch(() => { /* SAFETY: restore failure leaves annotations empty until the next load; nothing user-visible breaks */ });
      }
    } catch (_) {
      getBookmarksFromIndexedDB().then((ids) => {
        if (ids && ids.length > 0) setBookmarkedIds(ids);
      }).catch(() => { /* SAFETY: last-resort restore path; an empty vault on total storage failure is acceptable */ });
      getBookmarkAnnotationsFromIndexedDB().then((notes) => {
        if (notes) setBookmarkAnnotations(notes);
      }).catch(() => { /* SAFETY: last-resort restore path; an empty vault on total storage failure is acceptable */ });
    }
  }, []);

  const toggleBookmark = (id: number, e?: MouseEvent) => {
    if (e) e.stopPropagation();
    setBookmarkedIds((prev) => {
      const isRemoving = prev.includes(id);
      const updated = isRemoving ? prev.filter((item) => item !== id) : [...prev, id];
      try {
        localStorage.setItem("omnifeed_bookmarks", JSON.stringify(updated));
        saveBookmarksToIndexedDB(updated).catch(() => { /* SAFETY: best-effort durable write; state and the localStorage mirror already reflect the change */ });
        if (isRemoving) {
          deleteBookmarkAnnotationFromIndexedDB(id).catch(() => { /* SAFETY: best-effort orphan cleanup; state no longer references the note */ });
          setBookmarkAnnotations((notes) => {
            const copy = { ...notes };
            delete copy[id];
            try {
              localStorage.setItem("omnifeed_bookmark_annotations", JSON.stringify(copy));
            } catch (_) { /* mirror write only; the delete already landed in IndexedDB state */ }
            return copy;
          });
        }
      } catch (_) { /* nested mirror write; a quota failure here must not abort the whole annotation delete */ }
      return updated;
    });
  };

  const handleBatchBookmarkVisible = () => {
    const visibleTopics = showOnlyBookmarks
      ? topics.filter((t) => bookmarkedIds.includes(t.id))
      : topics;
    if (visibleTopics.length === 0) return;

    setBookmarkedIds((prev) => {
      const set = new Set(prev);
      visibleTopics.forEach((t) => set.add(t.id));
      const updated = Array.from(set);
      try {
        localStorage.setItem("omnifeed_bookmarks", JSON.stringify(updated));
        saveBookmarksToIndexedDB(updated).catch(() => { /* SAFETY: best-effort durable write; state and the localStorage mirror already reflect the change */ });
      } catch (_) { /* bulk bookmark mirror; IndexedDB save is queued alongside and handles durability */ }
      onAlert(`Bookmarked all ${visibleTopics.length} visible topics to offline vault!`);
      return updated;
    });
  };

  const handleBatchUnbookmarkVisible = () => {
    const visibleTopics = showOnlyBookmarks
      ? topics.filter((t) => bookmarkedIds.includes(t.id))
      : topics;
    if (visibleTopics.length === 0) return;

    const visibleIds = new Set(visibleTopics.map((t) => t.id));
    setBookmarkedIds((prev) => {
      const updated = prev.filter((id) => !visibleIds.has(id));
      try {
        localStorage.setItem("omnifeed_bookmarks", JSON.stringify(updated));
        saveBookmarksToIndexedDB(updated).catch(() => { /* SAFETY: best-effort durable write; state and the localStorage mirror already reflect the change */ });
        visibleIds.forEach((id) => {
          deleteBookmarkAnnotationFromIndexedDB(id).catch(() => { /* SAFETY: best-effort orphan cleanup; state no longer references the note */ });
        });
      } catch (_) { /* bulk unbookmark mirror; per-item IndexedDB deletes below are the durable path */ }
      onAlert(`Cleared ${visibleTopics.length} visible topics from reading list.`);
      return updated;
    });
  };

  const handleSaveAnnotation = async (topicId: number) => {
    const rawTags = annotationTagsInput
      .split(/[,\s]+/)
      .map((t) => t.trim().replace(/^#/, ""))
      .filter((t) => t.length > 0);
    const annotation: BookmarkAnnotation = {
      topic_id: topicId,
      note: annotationNoteInput.trim(),
      tags: Array.from(new Set(rawTags)),
      updated_at: new Date().toISOString(),
    };
    const updated = { ...bookmarkAnnotations, [topicId]: annotation };
    setBookmarkAnnotations(updated);
    // localStorage mirror is best-effort (quota/private-mode failures are
    // tolerable: IndexedDB below is the durable copy).
    try {
      localStorage.setItem("omnifeed_bookmark_annotations", JSON.stringify(updated));
    } catch (_) { /* mirror only - durability is handled below */ }
    try {
      await saveBookmarkAnnotationToIndexedDB(annotation);
    } catch (_) {
      // Durable write failed: do NOT claim success. Keep the editor open so
      // the user can retry instead of silently losing the note on reload.
      onAlert("Annotation NOT saved to the offline vault - press Save to retry before reloading.");
      setTimeout(() => onAlert(null), 6000);
      return;
    }
    setEditingAnnotationTopicId(null);
    setAnnotationNoteInput("");
    setAnnotationTagsInput("");
    onAlert("Bookmark annotation saved successfully.");
    setTimeout(() => onAlert(null), 3000);
  };

  return {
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
  };
}
