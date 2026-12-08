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

// Export builds must not clobber the server build: `next build` writes
// .next in BOTH modes, so the Tauri export silently replaced the server
// artifacts the running `next start` serves -> HTML referenced deleted
// chunks (400 on page-*.js, blank page, stale version badge). Splitting
// distDir by mode keeps each build in its own directory.
if (process.env.OMNIFEED_TAURI === "1") {
  nextConfig.distDir = ".next-tauri";
}

// Desktop shell (Tauri) loads the UI from disk, so it needs a fully static
// export (`next build` -> `out/`, which src-tauri/tauri.conf.json points
// frontendDist at). The web deployment keeps the server build + `next
// start`. One config serves both: OMNIFEED_TAURI=1 flips export mode on
// (scripts/build-tauri-web.mjs sets it). This repo never migrated from the
// removed `next export` command, which is why the Tauri build failed with
// "frontendDist ../out doesn't exist".
if (process.env.OMNIFEED_TAURI === "1") {
  nextConfig.output = "export";
}

export default nextConfig;
