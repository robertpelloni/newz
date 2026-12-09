# Competitive Parity Program — Customer-Facing Surfaces

> **Directive (2026-12-09):** every customer-facing surface — web interface,
> web client, mobile app (wrapper or native), and whitelabeled branded pages —
> must be **visually identical in layout and function to comparable
> functionality on competing products**. All progress beyond parity is kept and
> developed further, but **hidden by default** and revealed by a switch. Parity
> is the default posture; superiority is one toggle away. The parity exercise is
> itself the organizing force for interface evolution: implement the same
> elements in multiple ways, learn from the variants, and converge on the most
> efficient, intuitive, rationally-ordered layouts.

## 1. Surfaces Covered

| Surface | Status | Parity target |
|---|---|---|
| Web dashboard (Next.js) | live (v1.0.x) | Feedly / Inoreader web |
| Desktop (Tauri wrapper) | shipped installers | same as web (wrapper parity) |
| Mobile (PWA + future wrapper) | PWA live | Feedly / Inoreader mobile |
| Whitelabeled branded pages | future | inherits parity mode by default |

## 2. The Display-Mode Architecture

- **`displayMode: "parity" | "advanced"`** — global, persisted, **default
  `"parity"`**. Every surface and every whitelabel instance starts in parity
  mode. One switch (and per-whitelabel config) flips to advanced.
- **Parity mode** shows only elements that map 1:1 to competitor elements: same
  position, same name family, same behavior. Nothing unique appears.
- **Advanced mode** reveals our beyond-parity features (deep-dive intelligence,
  firehose stream, autopilot, delta sync, audio alerts, sentiment pulse, dead-letter
  diagnostics, offline vault controls, etc.) without removing anything.
- **Innovation never stops** — new/better functionality is built continuously and
  lands in advanced mode first; when a competitor ships an equivalent, the
  feature graduates to a parity element with matching appearance.
- **Variant program (Section 5)** — the same parity element may ship multiple
  implementations (e.g. classic three-pane vs. magazine layout) behind the same
  parity contract, so we learn which arrangement is truly most efficient.

## 3. Competitor Element Inventory

Sourced from official docs (Feedly Help, Inoreader Help, vendor blog) and
product screenshots, Dec 2026.

### 3.1 Feedly (web + mobile)

| Element | Purpose | Appearance & function | Our equivalent | Status |
|---|---|---|---|---|
| Left sidebar | persistent navigation | collapsible, drag-reorder, favorites pinned top, per-section collapse | sidebar planned (currently single-page toolbar) | **Gap → build** |
| Today | frontpage of top unread | top ~10 most-shared unread across feeds | topic grid ("Dynamic Clustered Topics") | Parity (rename/reshape to "Today") |
| Read Later | bookmark queue | bookmark icon per article; private list | bookmarks + annotations (offline vault) | Parity + advanced (annotations hidden) |
| Boards | curated collections | star+ icon save; per-board lists | — | **Gap → build** (maps to topic pins) |
| Folders/Feeds tree | source organization | expand/collapse, unread counts per feed/folder | Feeds modal (flat list + health) | **Gap → tree with counts** |
| Views: Text-only / Magazine / Cards | reading density | per-feed layout memory | single grid | **Gap → layout switcher** |
| Density Compact/Comfortable | row spacing | toggle | — | **Gap → build** |
| Sorting Latest/Oldest/Top/Most Shared | ordering | dropdown | sort dropdown (limited) | Parity (extend options) |
| Unread-only filter | triage | toggle; auto-read after 30d | read/unread state | Parity (add auto-read policy) |
| Unread counts | orientation | dedup-aware counts; dedup toast | counts in stats bar | Parity (add per-feed counts) |
| Dark mode / Hide sidebar | comfort | theme switch; `[` | OLED toggle | Parity (rename to theme) |
| Keyboard shortcuts + `?` overlay | speed | full overlay; `⌘K` Go To; `G T/A/L`; `J/K`; `R`; `/` AI | Keys modal + hotkeys | Parity (align key names) |
| Search / Ask AI | retrieval | top search box; `/` | search input | Parity (AI hidden → advanced) |
| Article actions: bookmark, star+ board, note/highlight, share | triage | per-article icon row | bookmark/annotate/share | Parity (note/highlight → advanced) |
| Recently Read | history | bottom of sidebar | — | **Gap → build** |

### 3.2 Inoreader (web + mobile)

| Element | Purpose | Appearance & function | Our equivalent | Status |
|---|---|---|---|---|
| Three-pane shell: tab bar → sidebar → reading panel | master navigation | icon tab bar (Dashboards, Feeds, Saved, Team, Automate, Search, Add feed); context sidebar; reading panel | single page with modals | **Gap → three-pane variant** |
| Reading panel header | context controls | section name; Unread/All switch (⇧1/⇧2); search; Mark all as read (+ older-than menu); Refresh (R); More (layout/sort/group) | toolbar | Parity (add mark-all menu, grouping) |
| Layouts List/Expanded/Column/Card/Magazine (1–5) | per-feed reading style | numeric keys; per-feed memory | single grid | **Gap → 5-layout switcher** |
| Article actions: Read later (F), Tags (T), Mark read/unread (M), Summarize, Full content (W), Translate (Q), Share | full triage | action row in article view | bookmark/summarize/share | Parity (translate/tags → **Gap**) |
| Folders (flat, multi-membership) | grouping | sidebar tree, unread counts, unread-only toggle | categories (single) | **Gap → multi-membership folders** |
| Saved section: Read later, Archive, Annotations, Web pages, Uploads, tags | personal library | dedicated tab + counts | offline vault + bookmarks | Parity (archive/tags → **Gap**) |
| Automate: Rules, Filters, Spotlights, Digests, OPML, Reports | power workflows | dedicated tab | autopilot/delta (advanced-only) | Advanced-hidden (parity target: rules+filters) |
| Text size +/–/0; V open original; J/K navigate; D sidebar pin; H/? overlay | reading ergonomics | shortcuts | partial | **Gap → complete key parity** |
| Themes Aqua/Light/Sepia/Dark | appearance | profile menu switcher | dark/OLED toggle | **Gap → 4-theme switcher** |
| Continue reading / reading progress | resumption | progress bars | — | **Gap → build** |
| Estimated reading time | triage hint | per-article | — | **Gap → build** |

### 3.3 Reeder / NetNewsWire / classic three-pane readers

Standard conventions we must carry: three-pane column layout; unread bolding;
star/favorite; smart feeds (Recently Read, Starred); per-article "open original";
mark-all-as-read; refresh; OPML import/export. Our parity mode should feel
instantly recognizable to a Reeder user.

### 3.4 Aggregators (Google News / Apple News)

Card-based topic surfaces ("For You", "Headlines", "Full coverage" clusters),
source labels on cards, fact-check labels, local section. Our clustered topic
grid is already ahead here — **keep it, but reshape its parity presentation to
the card conventions** (source chips, timestamps, cluster counts).

## 4. Unique / Beyond-Parity Capabilities (hidden by default, developed further)

Deep-dive intelligence briefings (entities, timeline, sentiment) · Firehose live
stream + WS telemetry · Autopilot ingestion pipeline · Delta sync + offline
vault + queue reconciliation · Audio alert system (tones, volume) · Sentiment
pulse · Dead-letter ingestion diagnostics · Health/uptime telemetry with
per-source latency · QA automation harness (API sweep, CDP audit) ·
Cross-source discussion synthesis.

These remain first-class and keep evolving; in parity mode they are simply not
shown. A single switch (plus whitelabel config) reveals them.

## 5. Layout Variants & Evolution Principles

1. **Same element, multiple implementations** — e.g. `three-pane` vs
   `magazine` vs `focus-list` variants of the same parity contract. Run them
   side by side (variant switcher in advanced mode), measure task completion.
2. **Rational ordering** — most-used first: refresh/sync, search, filter, read
   state; navigation left, content center, detail right; destructive actions
   never in the primary row.
3. **Naming parity** — competitor-familiar words ("Read Later", "Today",
   "Mark all as read", "Folders") in parity mode; our brand language
   ("Deep-Dive", "Firehose") stays in advanced mode.
4. **Whitelabel inheritance** — every branded instance ships parity-mode
   defaults; theme tokens (colors, logo) swap without touching layout.

## 6. Implementation Roadmap (tracked in ROADMAP.md / TODO.md)

- P0: `displayMode` foundation (persisted; parity default; feature registry).
- P1: parity shell — sidebar + Today + folder tree with unread counts + Read
  Later; article action rows matching competitor sets.
- P1: layout switcher (List/Magazine/Cards) + density + theme set.
- P2: keyboard parity (J/K, F, M, R, ⇧1/2, `?` overlay) with our extras hidden.
- P2: variant program harness (A/B layout registry, task-timing telemetry).
- P3: mobile wrapper parity pass; whitelabel token pipeline.
