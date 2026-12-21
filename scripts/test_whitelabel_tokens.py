#!/usr/bin/env python3
"""Invariant tests for docs/WHITELABEL_TOKENS.md (parity P3 whitelabel).

Pure-Python model of the whitelabel token contract (no DOM, no store,
stdlib only): fixed token key allowlist mirroring the globals.css
[data-theme] remap, brand read fails closed to "default", brand configs
carry no layout/density/feature keys, parity element set is identical
across brands, corrupt JSON fails closed. Run with:

    pytest scripts/test_whitelabel_tokens.py -v

Status: DRAFTED 2026-12-14, UNEXECUTED (authoring cycle had no working
shell). Do not tick the ROADMAP P3 whitelabel box until this file passes
AND the live verification pass in docs/WHITELABEL_TOKENS.md goes green.
"""

from __future__ import annotations

import json

# Mirror of the token key set docs/WHITELABEL_TOKENS.md requires:
# exactly what [data-theme] remaps in frontend/src/app/globals.css
# (background, foreground, slate palette, cyan accents) plus brand
# identity (logoSrc, brandName). --spacing, layout ids, keymaps and
# feature tiers are NEVER brand keys.
TOKEN_KEYS = [
    "background",
    "foreground",
    "slate-950",
    "slate-900",
    "slate-800",
    "slate-700",
    "slate-500",
    "slate-400",
    "slate-300",
    "slate-200",
    "slate-100",
    "cyan-400",
    "cyan-300",
    "logoSrc",
    "brandName",
]

# Keys a brand file must never carry: layout/density/feature control
# stays a parity contract, not a per-customer setting.
FORBIDDEN_KEYS = [
    "layout",
    "density",
    "theme",
    "variant",
    "displayMode",
    "features",
    "keymap",
    "spacing",
]

DEFAULT_BRAND = "default"

# Parity element set every brand must render identically in parity mode
# (COMPETITIVE_PARITY parity contract; page.tsx toolbar + sidebar).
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


def read_brand(stored: str | None, known: list[str]) -> str:
    """Fail-closed brand read: unknown or missing ids fall back to the
    default instead of leaving the shell brand-less (same contract as
    layoutMode.readOr and displayMode -> parity)."""
    if stored in known:
        return stored  # type: ignore[return-value]
    return DEFAULT_BRAND


def load_tokens(raw: str | None) -> dict:
    """Fail-closed brand JSON load: corrupt or non-object payloads fall
    back to {} so the caller reverts to default tokens."""
    try:
        data = json.loads(raw or "{}")
        return data if isinstance(data, dict) else {}
    except (ValueError, TypeError):
        return {}


def brand_is_clean(config: dict) -> bool:
    """A brand config is clean when every key is allowlisted and none
    is a forbidden layout/feature key."""
    return all(k in TOKEN_KEYS for k in config) and not any(
        k in FORBIDDEN_KEYS for k in config
    )


def test_token_key_set_is_fixed() -> None:
    assert len(TOKEN_KEYS) == 15
    assert "background" in TOKEN_KEYS
    assert "cyan-300" in TOKEN_KEYS
    assert "logoSrc" in TOKEN_KEYS
    assert "brandName" in TOKEN_KEYS
    assert "spacing" not in TOKEN_KEYS


def test_unknown_brand_fails_closed() -> None:
    known = ["default", "acme"]
    assert read_brand(None, known) == "default"
    assert read_brand("evil-corp", known) == "default"
    assert read_brand("acme", known) == "acme"


def test_brand_config_carries_no_layout_keys() -> None:
    clean = {k: "x" for k in TOKEN_KEYS}
    assert brand_is_clean(clean)
    assert not brand_is_clean({**clean, "layout": "three-pane"})
    assert not brand_is_clean({**clean, "density": "compact"})
    assert not brand_is_clean({**clean, "displayMode": "advanced"})
    assert not brand_is_clean({"unknown-key": "x"})


def test_corrupt_brand_json_loads_empty() -> None:
    assert load_tokens(None) == {}
    assert load_tokens("not json{{{") == {}
    assert load_tokens('["default"]') == {}


def test_parity_elements_identical_across_brands() -> None:
    # Brands swap tokens only: the parity element set has no per-brand
    # fork. Model it as: element list for brand A == brand B == contract.
    brand_a = list(PARITY_ELEMENTS)
    brand_b = list(PARITY_ELEMENTS)
    assert brand_a == brand_b == PARITY_ELEMENTS
    assert "mark-all-read" in PARITY_ELEMENTS
    assert "keymap" in PARITY_ELEMENTS


def test_brand_tokens_serialize() -> None:
    tokens = {k: ("#000000" if k != "brandName" else "Acme") for k in TOKEN_KEYS}
    assert brand_is_clean(tokens)
    json.dumps(tokens)  # export/packaging must serialize


if __name__ == "__main__":
    import sys

    try:
        import pytest

        sys.exit(pytest.main([__file__, "-v"]))
    except ImportError:
        test_token_key_set_is_fixed()
        test_unknown_brand_fails_closed()
        test_brand_config_carries_no_layout_keys()
        test_corrupt_brand_json_loads_empty()
        test_parity_elements_identical_across_brands()
        test_brand_tokens_serialize()
        print("all whitelabel token invariants hold (stdlib fallback)")
