/**
 * Layout & theme modes for the topic grid (v1.0.36, Parity Program P2).
 *
 * Why this exists as its own module: Feedly, Inoreader and Reeder all ship a
 * view switcher (List / Magazine / Cards) plus themes as first-class toolbar
 * controls, so this is parity surface - not an advanced toggle. It follows the
 * same contract as displayMode.ts: a static catalog (id/label/why) plus one
 * small hook owning its persistence, so components stay leaf-level.
 *
 * Persistence contract: localStorage keys `omnifeed.layout` and
 * `omnifeed.theme`. Both fail closed to the defaults (magazine / dark) on a
 * corrupt or missing value - a bad persisted string must never blank the grid.
 *
 * Theme application: `useLayoutMode` writes `data-theme` onto
 * document.documentElement; globals.css remaps the Tailwind v4 `--color-*`
 * palette variables per `[data-theme]` scope. That keeps the hundreds of
 * hardcoded utility classes in page.tsx theme-aware with zero class churn -
 * the rejected alternative was a semantic class rewrite (bg-panel/text-muted)
 * across the whole dashboard for the same visual result.
 */

"use client";

import { useCallback, useEffect, useState } from "react";

export type LayoutId = "list" | "magazine" | "cards" | "compact-list" | "reader";
export type ThemeId = "dark" | "light" | "sepia" | "contrast";
export type DensityId = "comfortable" | "compact";

export interface ModeOption<T extends string> {
  id: T;
  label: string;
  /** Shown in the control's tooltip: parity rationale in the user's language. */
  why: string;
  /** Glyph for the segmented control. */
  icon: string;
}

export const LAYOUTS: ModeOption<LayoutId>[] = [
  { id: "list", label: "List", icon: "☰",
    why: "Compact rows: one line per topic for fast scanning - the classic newspaper-wire view." },
  { id: "magazine", label: "Magazine", icon: "▦",
    why: "Balanced cards with summaries - the Feedly/Inoreader default reading rhythm." },
  { id: "cards", label: "Cards", icon: "▢",
    why: "Large tiles that foreground each headline - best for touch and quick visual triage." },
  { id: "compact-list", label: "Compact list", icon: "≡",
    why: "Denser list rows for triage: titles only at a glance, same order as List." },
  { id: "reader", label: "Reader", icon: "📖",
    why: "Single-column reading pane: one story at a time for long-form focus." },
];

export const THEMES: ModeOption<ThemeId>[] = [
  { id: "dark", label: "Midnight", icon: "🌙",
    why: "Default dark palette (slate/cyan) - low glare for long reading sessions." },
  { id: "light", label: "Daylight", icon: "☀",
    why: "Bright paper-white palette - best in direct sunlight or bright rooms." },
  { id: "sepia", label: "Sepia", icon: "📜",
    why: "Warm paper tones - the Kindle-style comfort theme for long-form reading." },
  { id: "contrast", label: "High contrast", icon: "◐",
    why: "Maximum figure/ground separation - for accessibility and low-vision use." },
];

export const DENSITIES: ModeOption<DensityId>[] = [
  { id: "comfortable", label: "Comfortable", icon: "↕",
    why: "Default spacing rhythm - relaxed rows for casual reading." },
  { id: "compact", label: "Compact", icon: "≡",
    why: "Tighter rows show more topics per screen - the classic wire-service density (parity line 54)." },
];

const LAYOUT_KEY = "omnifeed.layout";
const THEME_KEY = "omnifeed.theme";
const DENSITY_KEY = "omnifeed.density";

function readOr<T extends string>(key: string, catalog: ModeOption<T>[], fallback: T): T {
  // Fail closed: an unknown stored id (old build, hand-edited storage) falls
  // back to the default instead of leaving the grid with no layout at all.
  try {
    const v = window.localStorage.getItem(key);
    return (catalog.some((o) => o.id === v) ? v : fallback) as T;
  } catch {
    return fallback;
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage can be full/blocked (private mode). The session still switches
    // modes; only persistence degrades.
  }
}

export function useLayoutMode(): {
  layout: LayoutId;
  theme: ThemeId;
  density: DensityId;
  setLayout: (_id: LayoutId) => void;
  setTheme: (_id: ThemeId) => void;
  setDensity: (_id: DensityId) => void;
} {
  // Hydration-safe: both start at the defaults and are replaced after mount,
  // exactly like useDisplayMode - a server render can't know localStorage and
  // a mismatched first paint is worse than one frame of default.
  const [layout, setLayoutState] = useState<LayoutId>("magazine");
  const [theme, setThemeState] = useState<ThemeId>("dark");
  const [density, setDensityState] = useState<DensityId>("comfortable");

  useEffect(() => {
    setLayoutState(readOr(LAYOUT_KEY, LAYOUTS, "magazine"));
    setThemeState(readOr(THEME_KEY, THEMES, "dark"));
    setDensityState(readOr(DENSITY_KEY, DENSITIES, "comfortable"));
  }, []);

  // The theme lives on <html data-theme>, not on any React subtree, so the
  // fixed chrome (header, sidebar, modals) recolors together.
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // Density lives on <html data-density> too: globals.css re-scales Tailwind
  // v4's --spacing variable under that scope, so every gap/padding utility
  // in the app compacts together with zero class churn (same trick as the
  // theme palette remap).
  useEffect(() => {
    document.documentElement.dataset.density = density;
  }, [density]);

  const setLayout = useCallback((id: LayoutId) => {
    setLayoutState(id);
    write(LAYOUT_KEY, id);
  }, []);

  const setTheme = useCallback((id: ThemeId) => {
    setThemeState(id);
    write(THEME_KEY, id);
  }, []);

  const setDensity = useCallback((id: DensityId) => {
    setDensityState(id);
    write(DENSITY_KEY, id);
  }, []);

  return { layout, theme, density, setLayout, setTheme, setDensity };
}