/**
 * LayoutSwitcher (v1.0.36, Parity Program P2): the view-mode + theme toolbar
 * control that Feedly/Inoreader/Reeder all surface prominently.
 *
 * Structure: two segmented controls (grid layout, color theme) laid out as one
 * compact group. Self-contained leaf component (same discipline as
 * ParitySidebar): props in, callbacks out - no imports from page.tsx state, so
 * no import cycle can form.
 *
 * Accessibility contract: each segment is a real <button> with aria-pressed,
 * an aria-label naming the mode, and a title carrying the why - icon-only
 * controls must never be a guessing game. Disabled state is not used here:
 * every mode is always available, matching competitors.
 */

"use client";

import { LAYOUTS, THEMES, type LayoutId, type ThemeId } from "../lib/layoutMode";

export interface LayoutSwitcherProps {
  layout: LayoutId;
  theme: ThemeId;
  setLayout: (_id: LayoutId) => void;
  setTheme: (_id: ThemeId) => void;
}

/** Shared segment styling: tiny, high-value control group, not a hero widget. */
const segBase =
  "px-2 py-1 text-xs rounded transition border aria-pressed:font-semibold";

export function LayoutSwitcher({ layout, theme, setLayout, setTheme }: LayoutSwitcherProps) {
  return (
    <div
      className="flex items-center gap-2"
      role="group"
      aria-label="Topic grid layout and color theme"
    >
      {/* View layout: List / Magazine / Cards */}
      <div className="flex items-center rounded-lg border border-slate-700 bg-slate-900/70 p-0.5">
        {LAYOUTS.map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={layout === o.id}
            aria-label={`${o.label} layout`}
            title={`${o.label}: ${o.why}`}
            onClick={() => setLayout(o.id)}
            className={`${segBase} border-transparent ${
              layout === o.id
                ? "bg-cyan-600/30 text-cyan-300 border-cyan-500/50"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800"
            }`}
          >
            <span aria-hidden="true" className="mr-1">{o.icon}</span>
            {o.label}
          </button>
        ))}
      </div>

      {/* Color theme swatches */}
      <div className="flex items-center rounded-lg border border-slate-700 bg-slate-900/70 p-0.5">
        {THEMES.map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={theme === o.id}
            aria-label={`${o.label} theme`}
            title={`${o.label}: ${o.why}`}
            onClick={() => setTheme(o.id)}
            className={`${segBase} border-transparent ${
              theme === o.id
                ? "bg-cyan-600/30 text-cyan-300 border-cyan-500/50"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800"
            }`}
          >
            <span aria-hidden="true" className="mr-1">{o.icon}</span>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}