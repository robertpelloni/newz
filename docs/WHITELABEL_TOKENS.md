# Whitelabel theme-token pipeline (TODO parity P3 — ROADMAP open box, line 23)

Status: DRAFTED 2026-12-14 from file reads only, UNEXECUTED.
No shell was available in this cycle (`muse.powershell` fails with
`windows_elevated setup_required`), so nothing here is live-verified.
Do not implement the pipeline until the token contract below is agreed;
do not tick the ROADMAP P3 whitelabel box until the live pass
in the last section goes green. The P3 mobile pass shares these tokens
(same palette on narrow screens); no separate mobile token set.

## Why this exists

`docs/COMPETITIVE_PARITY.md` section 5 rule 4 requires whitelabel
inheritance: every branded instance ships parity-mode defaults, and
theme tokens (colors, logo) swap without touching layout. Section 6
line 128 names the deliverable: "whitelabel token pipeline". The
`data-theme` palette-remap trick already proves the mechanism; this
contract extends it to brands.

## Ground facts (all VERIFIED by read-back this cycle)

- `frontend/src/lib/displayMode.ts` lines 100-104: mode mirrors onto
  `<html data-display-mode>` so CSS (and future whitelabel themes) can
  gate without JS. Lines 116-124: `showFeature` treats unknown ids as
  visible — brand gating must NOT rely on it; parity is the default,
  advanced stays behind `mode === "advanced"`.
- `frontend/src/lib/layoutMode.ts` lines 113-115 + 121-123: theme and
  density paint `<html data-theme>` / `<html data-density>`; lines
  70-79 `readOr` fails closed to defaults on corrupt values.
- `frontend/src/app/globals.css` lines 39-85: four `[data-theme]`
  scopes remap `--background`, `--foreground`, `--color-slate-*`,
  `--color-cyan-*` with zero class churn. Lines 94-96: `[data-density]`
  rescales `--spacing` only; type scale untouched.
- `frontend/src/app/page.tsx` line 93 display-mode hook, line 97
  layout/theme/density trio, line 1124 `<LayoutSwitcher>` six props —
  the layout surface brands must not alter.
- `docs/COMPETITIVE_PARITY.md` section 1 lines 13-20 (whitelabel =
  future, inherits parity), section 5 rules lines 106-118 (variant,
  naming, whitelabel-inheritance), section 6 line 128 (P3 box).
- `ROADMAP.md` line 23: P3 mobile wrapper parity pass + whitelabel
  theme-token pipeline still open.

## The design (no code yet — contract first)

1. **Tokens, not themes.** One fixed token key set, mirroring exactly
   what `[data-theme]` remaps today: `background`, `foreground`,
   `slate-950/900/800/700/500/400/300/200/100`, `cyan-400/300`, plus
   `logoSrc` and `brandName`. Nothing else. `--spacing` (density),
   layout ids, keymaps, and feature tiers are NEVER brand keys —
   density stays orthogonal, layout stays a parity contract.
2. **Brand registry (new, build-time JSON).** `whitelabel/brands/*.json`
   (new dir; `default.json` ships the current Midnight palette +
   Omnifeed wordmark). Runtime resolves one brand id (env
   `OMNIFEED_BRAND`, else `default`) and paints
   `<html data-brand="<id>">`; CSS `[data-brand="<id>"]` remaps the
   same palette variables as `[data-theme]`, composed UNDER the theme
   scope so user theme choice keeps working (brand sets the base,
   theme offsets it — same cascade trick as density + theme today).
3. **Fail closed, like everything else.** Unknown/corrupt brand id or
   unreadable JSON falls back to `default` (same posture as
   `displayMode` -> parity, `layoutMode.readOr`). Missing `logoSrc`
   falls back to the text wordmark; a brand that breaks the shell is a
   broken brand file, never a blank dashboard.
4. **Parity inheritance enforced.** A branded instance in parity mode
   renders the identical element set as unbranded parity (sidebar,
   Today, folder/feed rail with unread counts, search, sort,
   unread-only filter, mark-all-read over `visibleTopics`, full
   keymap, layout/density/theme controls). Brand config MUST NOT add,
   remove, reorder, rename, or gate elements. Advanced-mode extras
   stay behind `mode === "advanced"` for every brand.
5. **Desktop-width first, mobile inherits.** The P3 mobile wrapper
   pass consumes the same tokens; narrow screens get the same brand
   palette with the current stacked layout. No per-form-factor
   token forks.

## Gaps (do not fix in this doc cycle)

- Theme × brand cascade order needs a live visual check (brand base
  vs. user theme offset) once `data-brand` scopes exist.
- Logo asset pipeline (sizes, dark/light variants, PWA icons, Tauri
  bundle icons per brand) is out of scope for the token contract.
- Per-brand `displayMode` default beyond parity (a brand requesting
  advanced-by-default) is REJECTED by rule 4; if a customer demands
  it, that is a directive change, not a token.

## Invariant tests (new)

`scripts/test_whitelabel_tokens.py` (stdlib only, no DOM, no store)
models the contract: fixed token key allowlist, brand read fails
closed to `default`, brand config carries no layout/density/feature
keys, parity element set identical across brands, corrupt JSON fails
closed. Run with
`pytest scripts/test_whitelabel_tokens.py -v`.

## Live verification still required (needs a working shell)

- [ ] Run `pytest scripts/test_whitelabel_tokens.py -v` green.
- [ ] Implement `whitelabel/brands/default.json` + `data-brand` scope
  + brand resolver (fail-closed) + header logo/name read; run eslint
  + `tsc --noEmit` + production build green with zero console errors.
- [ ] Visual pass: default vs. one sample brand, parity element diff
  empty, theme × brand cascade screenshot pair recorded here.
