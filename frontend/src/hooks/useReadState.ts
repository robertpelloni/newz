//
// useReadState (v1.0.37, Parity Program P3) - extracted from the keyboard
// parity work. Competing readers (Feedly/Inoreader/Reeder) all track read
// state and dim read articles; "mark read" is table-stakes triage.
//
// PERSISTENCE CONTRACT: read ids live in localStorage `omnifeed.read_ids` as
// a JSON number array, bounded to the most recent MAX_READ (500). Bounding
// matters: the set grows monotonically with reading history and the array is
// re-serialized on every mark, so an unbounded list would eventually make
// each keystroke more expensive and blow the 5MB quota. Oldest-first eviction
// matches "recent reading matters" - a topic read 500 clusters ago losing its
// dim is invisible in practice.
//
// Fail-closed contract (same posture as the sources cache in v1.0.36): a
// corrupt or non-array localStorage entry degrades to "nothing read", never
// to a crash. Writes are best-effort (private mode / full quota degrades
// persistence only; session behavior survives).
//
// DEPS: none - this hook owns exactly its key and exposes a minimal surface
// (readIds for render checks, isRead/markRead for actions). No cross-imports
// from page.tsx state.
//

"use client";

import { useCallback, useEffect, useState } from "react";

const READ_KEY = "omnifeed.read_ids";
const MAX_READ = 500;

export interface UseReadStateResult {
  /** The read id set as an array (for render-time includes checks). */
  readIds: number[];
  isRead: (_id: number) => boolean;
  /** Mark a topic read. Idempotent; no-op for already-read ids. */
  markRead: (_id: number) => void;
}

function loadRead(): number[] {
  try {
    const raw = window.localStorage.getItem(READ_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    // Trust boundary: only a numeric array is accepted (poisoned entries
    // degrade to empty, mirroring the useFeedSources rule).
    if (Array.isArray(parsed)) {
      return parsed.filter((v): v is number => typeof v === "number").slice(-MAX_READ);
    }
  } catch {
    // Corrupt JSON: treated as "nothing read".
  }
  return [];
}

function persist(ids: number[]): void {
  try {
    window.localStorage.setItem(READ_KEY, JSON.stringify(ids));
  } catch {
    // Full quota / private mode: session state survives, persistence degrades.
  }
}

export function useReadState(): UseReadStateResult {
  // Hydration-safe: empty on first paint, loaded after mount (same posture as
  // useDisplayMode / useLayoutMode - a server render cannot know localStorage).
  const [readIds, setReadIds] = useState<number[]>([]);

  useEffect(() => {
    setReadIds(loadRead());
  }, []);

  const markRead = useCallback((id: number) => {
    setReadIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id].slice(-MAX_READ);
      persist(next);
      return next;
    });
  }, []);

  const isRead = useCallback((id: number) => readIds.includes(id), [readIds]);

  return { readIds, isRead, markRead };
}