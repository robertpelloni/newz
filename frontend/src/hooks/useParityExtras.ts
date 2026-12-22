// useParityExtras — open COMPETITIVE_PARITY gap closes (Boards, Recently
// Read, Archive, reading ergonomics, article actions, per-feed layout).
//
// WHY: docs/COMPETITIVE_PARITY.md §§3.1-3.2 names a dozen parity elements we
// lacked (Boards, Recently Read, Archive/tags, reading time, reading
// progress, Translate/Tags/Full-content keys, mark-all-older-than, per-feed
// layout memory, auto-read policy, text-size controls). This module owns the
// client-side state for all of them so page.tsx stays a wiring layer; every
// piece follows the repo's standing contracts:
//
// - Hydration-safe: defaults on first paint, localStorage restored in effects
//   (the v1.0.41 #418 posture — no render-phase storage reads).
// - Fail-closed trust boundaries: corrupt entries degrade to defaults, never
//   to a crash (the v1.0.36 posture).
// - Additive only: auto-read defaults OFF and per-feed memory only overrides
//   the layout after an explicit feed switch, so existing behavior is byte
//   identical until the user touches the new controls.
//
// Multi-membership folders (§3.2 gap) are covered structurally, not literally:
// categories stay single (a backend data-model change), but Boards are
// tag-based collections and one bookmarked topic carries many tags — so a
// topic IS in many boards at once. Grouping (group_by none|category|source)
// and the 5-layout switcher (compact-list + reader) now ship; literal
// multi-membership folders stay proposed (see TODO).

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LayoutId } from "../lib/layoutMode";
import type { BookmarkAnnotation } from "../utils/offlineStore";

// ---------------------------------------------------------------------------
// Reading time (parity §3.2: estimated reading time per card)
// ---------------------------------------------------------------------------

// Words assumed per correlated article when only the cluster summary is
// loaded (the card has no full text). 150 under-reads long-form but the chip
// is labeled estimated, and over-claiming minutes is the worse error.
const WORDS_PER_ARTICLE = 150;
const WORDS_PER_MINUTE = 200;

/** Whole minutes, minimum 1. Pure — safe for render. */
export function estimateReadingMinutes(
  summary: string | null | undefined,
  articleCount: number | null | undefined,
): number {
  const summaryWords = (summary || "").trim().split(/\s+/).filter(Boolean).length;
  const assumed = summaryWords + Math.max(0, articleCount || 0) * WORDS_PER_ARTICLE;
  return Math.max(1, Math.ceil(assumed / WORDS_PER_MINUTE));
}

// ---------------------------------------------------------------------------
// Mark-older-than (parity §3.1: mark-all-older-than menu)
// ---------------------------------------------------------------------------

/** True when the topic's newest stamp is older than `days` days. Pure. */
export function isOlderThanDays(
  firstSeen: string | null | undefined,
  lastUpdated: string | null | undefined,
  days: number,
): boolean {
  const stamp = lastUpdated || firstSeen;
  if (!stamp) return false;
  const when = new Date(stamp).getTime();
  if (Number.isNaN(when)) return false;
  return Date.now() - when > days * 24 * 60 * 60 * 1000;
}

// ---------------------------------------------------------------------------
// Boards (parity §3.1: curated collections) — derived from bookmark tags
// ---------------------------------------------------------------------------

export interface Board {
  /** Tag name; doubles as the tag-library entry (Archive/tags gap). */
  name: string;
  /** Bookmarked topics carrying the tag. */
  count: number;
}

/** Boards sorted by count desc, then name. Pure — safe for render. */
export function deriveBoards(
  annotations: Record<number, BookmarkAnnotation>,
): Board[] {
  const counts = new Map<string, number>();
  for (const key of Object.keys(annotations)) {
    const tags = annotations[Number(key)]?.tags;
    if (!Array.isArray(tags)) continue;
    for (const tag of tags) {
      const name = (tag || "").trim();
      if (!name) continue;
      counts.set(name, (counts.get(name) || 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------------------
// Recently Read + Continue reading (parity §§3.1-3.2: history + progress)
// ---------------------------------------------------------------------------

export interface RecentEntry {
  id: number;
  title: string;
  at: string;
}

const RECENT_KEY = "omnifeed.recently_opened";

function loadRecent(max: number): RecentEntry[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    // Trust boundary: only an array of {id:number,title:string} enters
    // state; anything else degrades to empty history.
    if (!Array.isArray(parsed)) return [];
    const clean = parsed.filter(
      (e): e is RecentEntry =>
        !!e &&
        typeof e === "object" &&
        typeof (e as { id?: unknown }).id === "number" &&
        typeof (e as { title?: unknown }).title === "string",
    );
    return clean.slice(0, Math.max(1, max));
  } catch {
    return [];
  }
}

/**
 * Device-local open history, most-recent-first. This is deliberately NOT the
 * server read set: read topics stay in the fetched pages, but titles of
 * paged-out topics would be lost — the ring buffer keeps id+title together
 * so Recently Read and Continue-reading render without another fetch.
 */
export function useRecentHistory(max: number): {
  history: RecentEntry[];
  recordOpened: (_id: number, _title: string) => void;
} {
  // Hydration-safe: empty on first paint, restored after mount.
  const [history, setHistory] = useState<RecentEntry[]>([]);

  useEffect(() => {
    setHistory(loadRecent(max));
  }, [max]);

  const recordOpened = useCallback(
    (id: number, title: string) => {
      setHistory((prev) => {
        if (prev.length > 0 && prev[0].id === id) return prev;
        const next: RecentEntry[] = [
          { id, title, at: new Date().toISOString() },
          ...prev.filter((e) => e.id !== id),
        ].slice(0, Math.max(1, max));
        try {
          localStorage.setItem(RECENT_KEY, JSON.stringify(next));
        } catch {
          // Best-effort mirror; session history survives without it.
        }
        return next;
      });
    },
    [max],
  );

  return { history, recordOpened };
}

// ---------------------------------------------------------------------------
// Text size (parity §3.2: text size +/−/0 reading ergonomics)
// ---------------------------------------------------------------------------

const TEXT_SCALES = [0.875, 1, 1.125, 1.25] as const;
const TEXT_SCALE_KEY = "omnifeed.text_scale";

function loadTextScale(): number {
  try {
    const raw = localStorage.getItem(TEXT_SCALE_KEY);
    const parsed = raw === null ? NaN : Number.parseFloat(raw);
    // Fail closed to 1: an unknown stored value must never blank the UI.
    return TEXT_SCALES.includes(parsed as (typeof TEXT_SCALES)[number])
      ? parsed
      : 1;
  } catch {
    return 1;
  }
}

/** Cycles Compact → Normal → Large → XL. Tailwind v4 rem utilities scale
 *  with the root font size, so one html-level write resizes the whole app. */
export function useTextScale(): {
  textScale: number;
  textScaleLabel: string;
  cycleTextScale: () => void;
} {
  const [textScale, setTextScale] = useState<number>(1);

  useEffect(() => {
    setTextScale(loadTextScale());
  }, []);

  useEffect(() => {
    document.documentElement.style.fontSize = `${16 * textScale}px`;
  }, [textScale]);

  const cycleTextScale = useCallback(() => {
    setTextScale((prev) => {
      const idx = TEXT_SCALES.indexOf(prev as (typeof TEXT_SCALES)[number]);
      const next = TEXT_SCALES[(idx + 1) % TEXT_SCALES.length];
      try {
        localStorage.setItem(TEXT_SCALE_KEY, String(next));
      } catch {
        // Session still rescales; only persistence degrades.
      }
      return next;
    });
  }, []);

  const label =
    textScale <= 0.875 ? "Compact" : textScale >= 1.25 ? "XL" : textScale > 1 ? "Large" : "Normal";
  return { textScale, textScaleLabel: label, cycleTextScale };
}

// ---------------------------------------------------------------------------
// Auto-mark-read policy (parity §3.1: auto-read posture)
// ---------------------------------------------------------------------------

const AUTO_READ_KEY = "omnifeed.auto_mark_read";

/** Default OFF: opening a topic must not change read state until the user
 *  opts in (additive-only contract). */
export function useAutoMarkRead(): {
  autoMarkRead: boolean;
  setAutoMarkRead: (_v: boolean) => void;
} {
  const [autoMarkRead, setAutoMarkReadState] = useState<boolean>(false);

  useEffect(() => {
    try {
      setAutoMarkReadState(localStorage.getItem(AUTO_READ_KEY) === "1");
    } catch {
      // Best-effort restore; the session default (off) stands.
    }
  }, []);

  const setAutoMarkRead = useCallback((v: boolean) => {
    setAutoMarkReadState(v);
    try {
      localStorage.setItem(AUTO_READ_KEY, v ? "1" : "0");
    } catch {
      // Session still toggles; only persistence degrades.
    }
  }, []);

  return { autoMarkRead, setAutoMarkRead };
}

// ---------------------------------------------------------------------------
// Per-feed layout memory (parity §3.2: per-feed reading style)
// ---------------------------------------------------------------------------

const LAYOUT_MAP_KEY = "omnifeed.layout_by_feed";

function readLayoutMap(): Record<string, LayoutId> {
  try {
    const raw = localStorage.getItem(LAYOUT_MAP_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    // Trust boundary: only known layout ids enter; poison degrades to {}.
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const clean: Record<string, LayoutId> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v === "list" || v === "magazine" || v === "cards") clean[k] = v;
    }
    return clean;
  } catch {
    return {};
  }
}

function feedKey(id: number | null): string {
  return id === null ? "all" : `feed:${id}`;
}

/**
 * Remembers the layout per feed and restores it on feed switches. The global
 * `omnifeed.layout` key (useLayoutMode) stays the source of truth on fresh
 * loads; this map only overrides after an explicit in-session feed change,
 * and only when that feed has a stored layout — otherwise the current layout
 * carries over untouched.
 */
export function usePerFeedLayout(
  layout: LayoutId,
  setLayout: (_id: LayoutId) => void,
  activeSourceId: number | null,
): void {
  const layoutRef = useRef<LayoutId>(layout);
  const feedRef = useRef<number | null>(null);
  const mountedRef = useRef(false);

  // Mirror the live layout for the save-on-switch path below.
  useEffect(() => {
    layoutRef.current = layout;
  }, [layout]);

  useEffect(() => {
    // First run: adopt whatever feed is active without touching the layout
    // (fresh loads keep the global persisted layout).
    if (!mountedRef.current) {
      mountedRef.current = true;
      feedRef.current = activeSourceId;
      return;
    }
    if (feedRef.current === activeSourceId) return;
    try {
      const map = readLayoutMap();
      // Save the outgoing feed's layout, then restore the incoming feed's.
      map[feedKey(feedRef.current)] = layoutRef.current;
      const restore = map[feedKey(activeSourceId)];
      localStorage.setItem(LAYOUT_MAP_KEY, JSON.stringify(map));
      if (restore && restore !== layoutRef.current) setLayout(restore);
    } catch {
      // Best-effort memory; the layout itself never breaks.
    }
    feedRef.current = activeSourceId;
    // setLayout is stable (useCallback in useLayoutMode); the live layout is
    // mirrored via layoutRef on purpose so manual layout switches do not
    // re-fire this effect.
  }, [activeSourceId, setLayout]);
}
