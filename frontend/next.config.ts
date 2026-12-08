import fs from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

// Single-source versioning: VERSION.md at the repo root is the one place the
// version string lives (per docs governance). Reading it at build time keeps
// the dashboard badge from drifting against backend/tauri manifests — the
// 2026-12-08 QA audit found the UI hardcoded "0.6.0" while VERSION.md said
// 1.0.4. Falls back to "dev" only if VERSION.md is somehow absent.
const versionPath = path.join(__dirname, "..", "VERSION.md");
const appVersion = fs.existsSync(versionPath)
  ? fs.readFileSync(versionPath, "utf8").trim()
  : "dev";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  env: {
    NEXT_PUBLIC_APP_VERSION: appVersion,
  },
};

export default nextConfig;
