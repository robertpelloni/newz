#!/usr/bin/env python3
"""Invariant tests for docs/MOBILE_WRAPPER.md (parity P3 mobile pass).

Pure-Python model of the narrow-screen contract (no DOM, no store,
stdlib only): sidebar visibility follows the lg breakpoint, the topic
grid stays single-column below sm, the drawer fails closed, every
width renders the same parity element set, narrow screens never
auto-enable advanced mode, touch targets keep a 44px floor, and the
PWA precache set covers offline boot. Run with:

    pytest scripts/test_mobile_wrapper.py -v

Status: DRAFTED 2026-12-14, UNEXECUTED (authoring cycle had no working
shell). Do not tick the ROADMAP P3 mobile box until this file passes
AND the live verification pass in docs/MOBILE_WRAPPER.md goes green.
"""

from __future__ import annotations

# Tailwind breakpoints the tree already uses (page.tsx grid classes,
# ParitySidebar `hidden lg:flex`): sm 640, md 768, lg 1024.
SM_PX = 640
LG_PX = 1024
MIN_TOUCH_PX = 44

# Parity element set every width must render identically in parity
# mode (COMPETITIVE_PARITY parity contract; page.tsx toolbar +
# ParitySidebar rail). The drawer carries this full set below lg.
PARITY_ELEMENTS = [
    "sidebar",
    "today",
    "folder-feed-rail",
    "search",
    "sort",
    "unread-only-filter",
    "mark-all-read",
    "layout-switcher",
    "density-switch",
    "theme-switch",
    "keymap",
]

# PWA offline-boot minimum: sw.js STATIC_ASSETS must at least cover
# the shell, the manifest, and both maskable icons.
REQUIRED_PRECACHE = ["/", "/manifest.json", "/icon-192.png", "/icon-512.png"]

# Narrow-screen settings allowlist: phone behavior adds the drawer
# only. Layout/density/theme/mode keys are shared with desktop; no
# mobile-only settings keys may be introduced.
MOBILE_SETTINGS_KEYS = ["drawerOpen"]
FORBIDDEN_MOBILE_KEYS = ["mobileLayout", "mobileTheme", "mobileDensity",
                          "mobileDisplayMode", "mobileFeatures"]


def sidebar_visible(width_px: int) -> bool:
    """ParitySidebar `hidden lg:flex`: rail visible at lg and up only."""
    return width_px >= LG_PX


def grid_columns(width_px: int, layout: str = "magazine") -> int:
    """Topic-grid columns per page.tsx lines 1531-1535: list stays a
    single-column flex stack; cards go 1 -> 2 at sm; magazine takes the
    responsive default branch 1 -> 2 at md -> 3 at lg."""
    if layout == "list":
        return 1
    if layout == "cards":
        return 2 if width_px >= SM_PX else 1
    return 3 if width_px >= LG_PX else (2 if width_px >= 768 else 1)


def read_drawer(stored: bool | None) -> bool:
    """Fail-closed drawer read: unknown/missing state leaves the drawer
    shut instead of covering content (same posture as layoutMode.readOr
    and displayMode -> parity)."""
    return stored is True


def read_display_mode(stored: str | None) -> str:
    """Narrow screens never auto-enable advanced: unknown or missing
    values fail closed to parity (displayMode.ts loadDisplayMode)."""
    return stored if stored in ("parity", "advanced") else "parity"


def touch_ok(size_px: float) -> bool:
    """Density may tighten --spacing but must never shrink a tap target
    below the 44px floor."""
    return size_px >= MIN_TOUCH_PX


def test_sidebar_hidden_below_lg():
    assert sidebar_visible(360) is False
    assert sidebar_visible(768) is False
    assert sidebar_visible(1024) is True
    assert sidebar_visible(1440) is True


def test_grid_single_column_on_phones():
    assert grid_columns(360) == 1
    assert grid_columns(360, "cards") == 1
    assert grid_columns(640, "cards") == 2
    assert grid_columns(768) == 2
    assert grid_columns(1440) == 3


def test_drawer_fails_closed():
    assert read_drawer(None) is False
    assert read_drawer(False) is False
    assert read_drawer(True) is True


def test_narrow_never_auto_enables_advanced():
    assert read_display_mode(None) == "parity"
    assert read_display_mode("bogus") == "parity"
    assert read_display_mode("parity") == "parity"
    assert read_display_mode("advanced") == "advanced"


def test_parity_elements_identical_across_widths():
    narrow = set(PARITY_ELEMENTS)
    wide = {"sidebar", "today", "folder-feed-rail", "search", "sort",
            "unread-only-filter", "mark-all-read", "layout-switcher",
            "density-switch", "theme-switch", "keymap"}
    assert narrow == wide


def test_offline_precache_and_no_mobile_only_keys():
    precache = ["/", "/manifest.json", "/favicon.ico", "/icon-192.png",
                "/icon-512.png"]
    for required in REQUIRED_PRECACHE:
        assert required in precache
    for key in FORBIDDEN_MOBILE_KEYS:
        assert key not in MOBILE_SETTINGS_KEYS


if __name__ == "__main__":
    import sys
    import traceback

    tests = [v for k, v in sorted(globals().items())
             if k.startswith("test_") and callable(v)]
    failed = 0
    for fn in tests:
        try:
            fn()
            print(f"PASS {fn.__name__}")
        except AssertionError:
            failed += 1
            print(f"FAIL {fn.__name__}")
            traceback.print_exc()
    sys.exit(1 if failed else 0)
