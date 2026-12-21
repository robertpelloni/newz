# Variant program harness (TODO parity P2 — ROADMAP open box, lines 20-22)

Status: DRAFTED 2026-12-14 from file reads only, UNEXECUTED.
No shell was available in this cycle (`muse.powershell` fails with
`windows_elevated setup_required`), so nothing here is live-verified.
Do not implement the variants until the telemetry contract below is
agreed; do not tick the ROADMAP P2 box until the live convergence pass
in the last section goes green.

## Why this exists

`docs/COMPETITIVE_PARITY.md` section 5 rule 1 requires the same parity
element to ship multiple implementations side by side, with task
completion measured, so convergence picks the most efficient layout on
evidence instead of taste. Section 6 line 127 names the deliverable:
"variant program harness (A/B layout registry, task-timing telemetry)".
The layout switcher (List/Magazine/Cards) already covers card density;
the variant program covers the larger shell arrangement: where the rail,
the list, and the detail live.

## Ground facts (all VERIFIED by read-back this cycle)

- `frontend/src/lib/displayMode.ts` lines 37-68: `FEATURES` registry, 15
  entries (9 parity + 6 advanced) with id/label/tier/why. `showFeature`
  (lines 116-124) treats unknown ids as visible; mode persists under
  `omnifeed_display_mode` (line 70), fails closed to `"parity"`
  (lines 77-84), hydrates SSR-safe (lines 92-98), mirrors onto
  `<html data-display-mode>` (lines 102-104).
- `frontend/src/lib/layoutMode.ts` lines 39-64: `LAYOUTS` (list /
  magazine / cards), `THEMES` (4), `DENSITIES` (comfortable / compact)
  catalogs with id/label/why/icon. Keys `omnifeed.layout` / `.theme` /
  `.density` (lines 66-68); `readOr` fails closed to defaults (lines
  70-79); `useLayoutMode` (lines 90-141) paints `data-theme` (lines
  113-115) and `data-density` (lines 121-123) onto `<html>`, so density
  re-scales `--spacing` with zero class churn.
- `frontend/src/components/LayoutSwitcher.tsx` lines 20-27: six-prop
  contract (`layout`/`theme`/`density` + three setters). Lines 1-9: leaf
  discipline (props in, callbacks out, no `page.tsx` imports, no cycle).
- `frontend/src/app/page.tsx`: display-mode hook line 93; layout trio
  line 97 (`density`/`setDensity` wired, v1.0.40 WIP intact);
  `visibleTopics` memo line 170 (the shared scope mark-all-read and the
  grid both use); `<LayoutSwitcher>` with all six props line 1124;
  `<ParitySidebar>` line 1227; mark-all-read over `visibleTopics` with
  `confirm()` lines 1358-1366; grid render line 1538; `pageSize` 9
  line 122.
- `frontend/src/components/ParitySidebar.tsx` lines 37-78: props
  interface + component; collapse persisted (lines 79-80); responsive
  `hidden lg:flex` posture (CHANGELOG [1.0.33]).
- `docs/COMPETITIVE_PARITY.md`: section 5 rules (variant rule 1, naming
  rule 3, whitelabel rule 4) lines 106-118; three-pane gap (Inoreader
  shell) section 3.2 line 68; views gap section 3.1 line 53.
- `MEMORY.md` hook-decomposition convention: feature hooks live in
  `frontend/src/hooks/`, own their persistence contract, take injected
  deps. Read state stays client-side by design (CHANGELOG [1.0.38]).

## The design (no code yet — contract first)

1. **Parity contract, not pixels.** Every variant implements the same
   element set: Today, Read Later, folder/feed rail with unread counts,
   search, sort, unread-only filter, mark-all-read over the shared
   `visibleTopics` scope, the full keymap (`j/k/b/f/m/r/1-7///?` per
   CHANGELOG [1.0.37]), and the layout/density/theme controls. Variants
   differ ONLY in arrangement. A variant missing a contract element is
   not a variant, it is a regression.
2. **Variant registry** (`frontend/src/lib/variantMode.ts`, new —
   mirrors `displayMode.ts` line for line): `VariantId =
   "magazine" | "three-pane" | "focus-list"` with an id/label/why
   catalog; persisted key `omnifeed.variant`; default `"magazine"`
   (the current shell); fail-closed `readOr` on corrupt values;
   `useVariantMode()` hydrates post-mount exactly like `useLayoutMode`.
   - `magazine` (default): current shell — ParitySidebar rail + topic
     grid + deep-dive modal.
   - `three-pane`: icon tab bar + context sidebar + reading panel with
     INLINE detail (no modal) — the Inoreader arrangement from the
     section 3.2 gap.
   - `focus-list`: narrow list column + adjacent reading pane —
     the Reeder arrangement (section 3.3 conventions).
3. **Variant switcher lives in advanced mode only** (parity section 5:
   "variant switcher in advanced mode"). Gate explicitly on
   `mode === "advanced"`, NOT on a registry entry — `showFeature`
   treats unknown ids as visible, which would leak the switcher into
   parity mode. Density/themes stay orthogonal: every variant renders
   the same `LayoutSwitcher` six-prop contract.
4. **Shared detail, not three details.** The deep-dive content comes
   from `useTopicDetail` (already a hook); the three-pane and
   focus-list variants render its payload inline instead of in a
   modal. One data path, three arrangements — otherwise telemetry
   compares fetch behavior, not layout.
5. **Desktop-width only.** Variants are `lg+` arrangements; below `lg`
   the shell falls back to the current stacked layout (same responsive
   posture as `ParitySidebar`). Narrow screens belong to the P3 mobile
   pass, not this harness.

## Task-timing telemetry (the measurement half)

Fixed benchmark task set — each maps to an existing parity element so
every variant CAN implement it:

- T1 triage: mark-all-read over the current view (the `visibleTopics`
  scope, `confirm()` included — timing covers the real flow).
- T2 navigate: apply a folder filter, open the first unread topic.
- T3 detail round-trip: open detail, close it (modal dismiss OR pane
  clear, per variant).
- T4 filter round-trip: unread-only toggle on, then off.
- T5 density switch: List to Magazine via the switcher (control-parity
  check, not a speed contest).

Measurement: `start = performance.now()` at intent (the click/keydown
handler entry); `end` after paint via double `requestAnimationFrame`.
That times what the user perceives, not what the handler returns.
Record `{v: variant, t: task, ms, at: ISO-timestamp}` in localStorage
under `omnifeed.variant_telemetry`, capped at 200 entries with
oldest-first eviction (same bounded-set posture as `omnifeed.read_ids`,
smaller cap), fail-closed to `[]` on corrupt JSON. Local-only — no
server upload, consistent with read state staying client-side by
design. Export is a JSON download through the synthetic-anchor path
(MEMORY.md export convention), so samples can be pasted into a cycle
report.

## Convergence rule (how the harness decides)

- Minimum 20 samples per (variant, task) pair before comparing.
- Compare MEDIANS per task (outlier-proof; means lie on triage tasks
  with `confirm()` dialogs).
- The winner arrangement becomes the parity default; the losers stay
  selectable in advanced mode. Nothing is removed — the displayMode
  posture ("hidden, not deleted") applies to layouts too.
- A variant that fails the parity contract (missing element, crash,
  zero console-error violations) is disqualified regardless of speed.

## Gaps (do not fix in this doc cycle)

- No telemetry exists anywhere today; `performance.now` + rAF timing
  has no in-repo precedent (the closest analog is pipeline cycle-time
  logging server-side).
- Keyboard focus model differs per variant (`focusedTopicIndex`
  assumes a grid); each variant needs its own focus math behind the
  same keymap.
- Whitelabel interplay: variant id is layout, theme tokens stay
  orthogonal via `data-theme` — but the P3 token pipeline may rename
  the hooks this design assumes. Reconcile when P3 starts.

## Invariant tests (new)

`scripts/test_variant_harness.py` (stdlib only, no DOM, no store)
models the contract: fixed variant set with magazine default,
unknown-stored-id fails closed to magazine, fixed five-task catalog,
bounded telemetry store with oldest-first eviction, median comparison,
export record shape. Run with
`pytest scripts/test_variant_harness.py -v`.

## Live verification still required (needs a working shell)

- [ ] Run `pytest scripts/test_variant_harness.py -v` green.
- [ ] Implement `variantMode.ts` + switcher (advanced-gated) + ONE
  additional variant (three-pane); run eslint + `tsc --noEmit` +
  production build green with zero console errors.
- [ ] Collect 20+ samples per (variant, task) across real sessions;
  export JSON; medians computed; winner recorded here.
- [ ] Tick the ROADMAP P2 variant box only after the winner ships as
  the parity default with losers retained in advanced mode.
