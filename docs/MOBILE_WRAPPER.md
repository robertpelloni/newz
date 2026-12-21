# Mobile wrapper parity pass (TODO parity P3 — ROADMAP open box, line 23)

Status: DRAFTED 2026-12-14 from file reads only, UNEXECUTED.
No shell was available in this cycle (`muse.powershell` fails with
`windows_elevated setup_required`), so nothing here is live-verified.
Do not implement the wrapper until the contract below is agreed;
do not tick the ROADMAP P3 mobile box until the live pass
in the last section goes green. The whitelabel tokens in
`docs/WHITELABEL_TOKENS.md` are shared unchanged on narrow screens;
there is no separate mobile token set.

## Why this exists

`docs/COMPETITIVE_PARITY.md` section 1 covers mobile (PWA + future
wrapper) with Feedly / Inoreader mobile as the parity target, and
section 2 requires every surface to start in parity mode with advanced
capability one toggle away. The PWA already ships; the app shell is
already responsive (single-column base, sidebar hidden below `lg`).
This contract turns that accident into a guarantee: the same parity
element set on every width, the drawer as the narrow-screen sidebar,
touch targets a finger can hit, and offline-first behavior a phone
connection can survive.

## Ground facts (all VERIFIED by read-back this cycle)

- `frontend/src/components/ParitySidebar.tsx` line 159: the rail is
  `hidden lg:flex` — below 1024px there is no sidebar at all today,
  so narrow screens currently lose Today / Read Later / folder tree.
- `frontend/src/app/page.tsx` line 835: header is `sticky top-0 z-40`;
  line 1329: category tabs scroll `overflow-x-auto`; lines 1534-1535:
  topic grid is single-column base, `sm:grid-cols-2` for cards and
  `md:grid-cols-2 lg:grid-cols-3` otherwise — the responsive skeleton
  already exists, only the navigation gap is open.
- `frontend/src/app/layout.tsx` lines 15-23: `metadata.manifest` points
  at `/manifest.json`, `viewport.themeColor` is `#020617`, and there is
  NO `maximumScale` / `user-scalable=no` — pinch zoom stays available.
- `frontend/public/manifest.json`: `standalone` display, `start_url`
  `/`, `theme_color`/`background_color` `#020617`, maskable icons
  192 + 512. `frontend/public/sw.js` lines 1-9: `omnifeed-static-v3`
  precaches `/`, `/manifest.json`, icons; lines 20-31: activation
  evicts only non-current caches.
- `frontend/src/lib/displayMode.ts` lines 70-79: unknown or missing
  mode reads fail closed to `"parity"` — narrow screens must never
  auto-enable advanced. `frontend/src/lib/layoutMode.ts` lines 105-123:
  layout/theme/density hydrate post-mount and paint `<html data-theme>`
  / `<html data-density>`; corrupt values fail closed to defaults.
- `frontend/src-tauri/tauri.conf.json`: desktop window 1440x900, no
  mobile target configured — the "future wrapper" has no scaffold yet.
- `docs/VARIANT_HARNESS.md`: variants are `lg+` arrangements only;
  below `lg` is this pass's territory, not the harness's.

## The design (no code yet — contract first)

1. **Same parity elements on every width.** Sidebar, Today, folder/feed
   rail, search, sort, unread-only filter, mark-all-read, layout /
   density / theme switchers, keymap overlay — the drawer carries the
   rail's full contract, it never carries a subset.
2. **Drawer, not deletion.** Below `lg` the sidebar becomes a drawer
   (closed by default, fails closed on corrupt state), opened from the
   header. Selecting a filter navigates AND closes the drawer.
3. **Single column below `sm`, stable header.** topic grid stays
   one-up under 640px; the sticky header never overlaps content and
   never traps zoom. Density keeps working: compact only tightens
   `--spacing`, it never shrinks touch targets below 44px.
4. **Offline-first like the PWA.** The wrapper reuses the same
   precache set (`/`, manifest, icons) and the same IndexedDB vault as
   canonical store. A dead connection shows cached topics, never a
   blank page.
5. **Tokens and mode unchanged.** Whitelabel tokens, `displayMode`
   parity default, and the layout/density/theme keys behave identically
   on phone and desktop. No mobile-only settings keys.

## Live verification (all OPEN until a working shell exists)

- [ ] Run `pytest scripts/test_mobile_wrapper.py -v` green.
- [ ] Narrow pass at 360x740 and 768x1024: every parity element
  reachable, drawer opens/closes, one-column grid, no horizontal
  page scroll, header never covers content.
- [ ] Offline pass: airplane mode shows cached topics + vault, no
  blank dashboard; reconnect replays the queue.
- [ ] PWA install pass: manifest + icons install cleanly, standalone
  launch hits `/`, theme color correct.
- [ ] Record results here before ticking the ROADMAP P3 mobile box.
