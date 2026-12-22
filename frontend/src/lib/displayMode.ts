import { useCallback, useEffect, useState } from "react";

// ---------------------------------------------------------------------------
// Display-Mode foundation (v1.0.32; one-UI ruling Dec 18, per-surface infra v1.0.43)
// - see docs/COMPETITIVE_PARITY.md.
//
// WHY: every customer-facing surface (web, desktop wrapper, mobile, whitelabel)
// presents ONE default interface matching competing feed readers (Feedly /
// Inoreader / Reeder element parity). Beyond-parity capabilities stay built and
// switchable; a Simple/Advanced split happens only case-by-case per surface,
// ruled by Robert - never a blanket mode system. This module is the single
// source of truth for that posture:
//
//   "parity"   (default) - competitor-mapped elements, familiar names.
//   "advanced"          - reveals beyond-parity capabilities.
//
// The feature REGISTRY (below) is data-driven on purpose: adding a new
// capability means declaring its tier here once, then gating its UI with
// showFeature(). The mode is mirrored onto <html data-display-mode> so CSS
// (and future whitelabel themes) can gate without JS.
// ---------------------------------------------------------------------------

export type DisplayMode = "parity" | "advanced";

/** Per-surface scope for Robert's Dec 18 one-UI ruling.
 *
 * WHY: the default is ONE user interface — every parity-tier capability is
 * visible everywhere. A Simple/Advanced split happens only case-by-case, per
 * surface, ruled by Robert. This type names those surfaces so a future ruling
 * can hide a single parity entry on one surface without a blanket mode
 * system, feature flag, or tier gate. Until ruled, every surface shows all.
 */
export type SurfaceId =
  | "dashboard"
  | "deep-dive"
  | "mobile-drawer"
  | "whitelabel-brand";

export interface FeatureDef {
  /** Stable id used by showFeature() call sites. */
  id: string;
  /** Human label for settings/debug surfaces. */
  label: string;
  /**
   * "parity"   - competitors have an equivalent; visible in BOTH modes.
   * "advanced" - beyond-parity capability; hidden unless mode is "advanced".
   */
  tier: "parity" | "advanced";
  /** Why this tier (the parity-matrix rationale). */
  why: string;
}

export const FEATURES: FeatureDef[] = [
  { id: "refresh-sync", label: "Refresh / Sync Ingestion", tier: "parity",
    why: "Every feed reader has a Refresh control (Feedly R, Inoreader R)." },
  { id: "feed-sources", label: "Feed Sources & Subscriptions", tier: "parity",
    why: "Follow Sources / Add feed exists in every competitor." },
  { id: "offline-saved", label: "Saved / Offline Cache", tier: "parity",
    why: "Read Later + offline reading are standard (Feedly Read Later, Inoreader Saved)." },
  { id: "theme-toggle", label: "Theme switch", tier: "parity",
    why: "Dark/Light theme switching is standard; our OLED is just a theme." },
  { id: "export-opml", label: "Export / OPML", tier: "parity",
    why: "OPML import/export is table stakes for feed readers." },
  { id: "keyboard-shortcuts", label: "Keyboard shortcuts", tier: "parity",
    why: "Feedly '?' overlay and Inoreader 'H' overlay set the expectation." },
  { id: "parity-sidebar", label: "Library sidebar (Today / Read Later / Folders / Feeds)", tier: "parity",
    why: "Feedly and Inoreader anchor their entire UI on exactly this left rail - core navigation in both display modes." },
  { id: "layout-switcher", label: "Layout & theme switcher (List/Magazine/Cards + themes)", tier: "parity",
    why: "Feedly, Inoreader and Reeder all ship a prominent view-mode + theme control - users expect to pick their reading density." },
  { id: "triage-tools", label: "Triage tools (Mark all read + Unread filter)", tier: "parity",
    why: "Feedly's mark-all-as-read and unread-only toggle are core triage workflows (COMPETITIVE_PARITY lines 56/69)." },
  { id: "boards", label: "Boards (curated tag collections)", tier: "parity",
    why: "Feedly Boards / Inoreader tags library: one bookmark lives in many tag collections (multi-membership by construction)." },
  { id: "recently-read", label: "Recently Read history", tier: "parity",
    why: "Feedly Recently Read / Reeder smart history: device-local open history with one-click reopen." },
  { id: "archive", label: "Archive (read topics view)", tier: "parity",
    why: "Inoreader Saved/Archive + Reeder smart feeds: the read-side counterpart of the unread triage filter." },
  { id: "reading-time", label: "Estimated reading time chips", tier: "parity",
    why: "Inoreader estimated reading time: a per-cluster triage hint on every card." },
  { id: "continue-reading", label: "Continue reading resume", tier: "parity",
    why: "Inoreader continue-reading / reading progress: one click back to the last-opened topic." },
  { id: "deep-dive-source-filter", label: "Deep-dive per-source article filter", tier: "parity",
    why: "Feedly/Inoreader per-feed article scoping: narrow the open topic's correlated articles to one source (client-side source_name filter, no backend change)." },
  { id: "article-tags", label: "Tags action (T)", tier: "parity",
    why: "Inoreader Tags (T): note/tag editor for the open or focused topic." },
  { id: "full-content", label: "Full-content action (W)", tier: "parity",
    why: "Inoreader Full content (W): open the correlated original article." },
  { id: "article-translate", label: "Translate action (Q)", tier: "parity",
    why: "Inoreader Translate (Q): machine-translate the correlated original article." },
  { id: "mark-older-than", label: "Mark-older-than sweep", tier: "parity",
    why: "Inoreader mark-all-as-read older-than menu: bulk-triage everything older than N days." },
  { id: "per-feed-layout", label: "Per-feed layout memory", tier: "parity",
    why: "Feedly/Inoreader per-feed layout memory: each feed reopens in its own view." },
  { id: "auto-read-policy", label: "Auto-mark-read policy", tier: "parity",
    why: "Feedly auto-read posture: optionally mark topics read on open (default off)." },
  { id: "text-size", label: "Text-size controls", tier: "parity",
    why: "Inoreader text size +/−: root-level rescale for reading comfort." },
  { id: "delta-sync", label: "Delta Sync", tier: "advanced",
    why: "No competitor exposes a bandwidth-tiered incremental sync control." },
  { id: "autopilot", label: "Autopilot ingestion pipeline", tier: "advanced",
    why: "Background ingestion is implicit in competitors; our explicit pipeline + cycle telemetry is beyond parity." },
  { id: "audio-alerts", label: "Audio alerts & tone synthesis", tier: "advanced",
    why: "No major feed reader ships chime/tone alert customization." },
  { id: "firehose", label: "Firehose micro-commentary stream", tier: "advanced",
    why: "Live cross-platform micro-commentary aggregation is unique to us." },
  { id: "sentiment-pulse", label: "Sentiment pulse", tier: "advanced",
    why: "Cross-source sentiment telemetry has no competitor equivalent." },
  { id: "deep-dive", label: "Deep-Dive intelligence briefings", tier: "advanced",
    why: "Entity/timeline/synthesis briefings exceed competitor article views (parity target: a plainer topic detail)." },
];

const STORAGE_KEY = "omnifeed_display_mode";
const SURFACE_OVERRIDES_KEY = "omnifeed_display_surface_overrides";

const TIER_BY_ID = new Map<string, FeatureDef["tier"]>(FEATURES.map((f) => [f.id, f.tier]));

/** Surface overrides: surface -> feature id -> visible. Only explicit false
 * hides; every missing entry means visible (one-UI default: show all). */
type SurfaceOverrides = Partial<Record<SurfaceId, Record<string, boolean>>>;

function loadSurfaceOverrides(): SurfaceOverrides {
  try {
    const raw = localStorage.getItem(SURFACE_OVERRIDES_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as SurfaceOverrides;
  } catch {
    return {};
  }
}

/** Server-safe read: anything unknown or missing falls back to "parity" -
 *  the DEFAULT must never accidentally expose advanced surfaces (fail-closed
 *  toward parity, the same posture as the offline export UX). */
export function loadDisplayMode(): DisplayMode {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw === "advanced" ? "advanced" : "parity";
  } catch {
    return "parity";
  }
}

export function useDisplayMode(): {
  mode: DisplayMode;
  setMode: (_m: DisplayMode) => void;
  /** True when a feature should be visible in the current mode. */
  showFeature: (_id: string) => boolean;
  /** One-UI per-surface check: parity defaults visible everywhere; an explicit
   * false override hides one entry on one surface after Robert rules it. */
  showFeatureFor: (_surface: SurfaceId, _id: string) => boolean;
  /** Record Robert's per-surface ruling for one parity entry (additive only). */
  setSurfaceOverride: (_surface: SurfaceId, _id: string, _visible: boolean) => void;
} {
  // Hydrated after mount (not in the initializer) so server-rendered HTML is
  // always the parity default - no hydration mismatch on first paint.
  const [mode, setModeState] = useState<DisplayMode>("parity");
  const [overrides, setOverrides] = useState<SurfaceOverrides>({});

  useEffect(() => {
    setModeState(loadDisplayMode());
    setOverrides(loadSurfaceOverrides());
  }, []);

  // Mirror onto <html> for CSS/whitelabel gating. Done in an effect (and not
  // render) to keep the DOM mutation out of the render phase.
  useEffect(() => {
    document.documentElement.dataset.displayMode = mode;
  }, [mode]);

  const setMode = useCallback((m: DisplayMode) => {
    setModeState(m);
    try {
      localStorage.setItem(STORAGE_KEY, m);
    } catch {
      // Best-effort persistence: a storage failure must not break the toggle
      // (private-mode browsers); the session still switches live.
    }
  }, []);

  const showFeature = useCallback(
    (id: string) => {
      const tier = TIER_BY_ID.get(id);
      // Unknown ids are treated as parity-visible: a feature missing from the
      // registry is a documentation bug, not a reason to vanish from the UI.
      if (tier === undefined || tier === "parity") return true;
      return mode === "advanced";
    },
    [mode],
  );

  const showFeatureFor = useCallback(
    (surface: SurfaceId, id: string) => {
      if (!showFeature(id)) return false;
      // One-UI default: no override means visible. Only an explicit false
      // (a recorded Robert ruling) hides a parity entry on one surface.
      const perSurface = overrides[surface];
      if (!perSurface) return true;
      const value = perSurface[id];
      if (value === undefined) return true;
      return value !== false;
    },
    [showFeature, overrides],
  );

  const setSurfaceOverride = useCallback((surface: SurfaceId, id: string, visible: boolean) => {
    setOverrides((prev) => {
      const next: SurfaceOverrides = { ...prev, [surface]: { ...(prev[surface] || {}), [id]: visible } };
      try {
        localStorage.setItem(SURFACE_OVERRIDES_KEY, JSON.stringify(next));
      } catch {
        // Best-effort persistence; the session value still applies.
      }
      return next;
    });
  }, []);

  return { mode, setMode, showFeature, showFeatureFor, setSurfaceOverride };
}
