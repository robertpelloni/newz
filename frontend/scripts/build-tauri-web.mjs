#!/usr/bin/env node
/**
 * Build the static export the Tauri desktop shell loads from disk.
 *
 * Why a script: the export mode is an env switch on next.config.ts
 * (OMNIFEED_TAURI=1 -> output: "export"), and setting env vars portably from
 * an npm script needs either cross-env (a dependency) or a tiny launcher.
 * This launcher is the dependency-free version and works the same on
 * Windows/macOS/Linux.
 *
 * Output: frontend/out/ (the directory src-tauri/tauri.conf.json's
 * frontendDist points at), synced from the export dir after the build.
 */
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const frontendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const nextBin = path.join(frontendDir, "node_modules", "next", "dist", "bin", "next");
const result = spawnSync(process.execPath, [nextBin, "build"], {
  cwd: frontendDir,
  stdio: "inherit",
  env: { ...process.env, OMNIFEED_TAURI: "1" },
});

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}

// Sync the export into frontend/out/ (the tauri.conf.json frontendDist
// contract). With OMNIFEED_TAURI=1 the config sets distDir: ".next-tauri"
// (so the export can never clobber the server build's .next - see
// next.config.ts), and with output:"export" Next writes the export INTO
// distDir - so the export lands in .next-tauri/, not out/. Without this
// copy the desktop shell silently packages a STALE out/ (the 1.0.13
// regression this guards against). Fail closed: a missing export is a
// build error, not a quiet success.
const exportDir = path.join(frontendDir, ".next-tauri");
const outDir = path.join(frontendDir, "out");
if (!fs.existsSync(path.join(exportDir, "index.html"))) {
  console.error(`[build-tauri-web] export missing: ${path.join(exportDir, "index.html")}`);
  process.exit(1);
}
fs.rmSync(outDir, { recursive: true, force: true });
fs.cpSync(exportDir, outDir, { recursive: true });
if (!fs.existsSync(path.join(outDir, "index.html"))) {
  console.error(`[build-tauri-web] copy failed: ${path.join(outDir, "index.html")} missing`);
  process.exit(1);
}
console.log("[build-tauri-web] export synced to out/");
// Drop the intermediate export dir: out/ is the deliverable the Tauri
// build packages, and .next-tauri is fully reproducible on the next run.
// Keeping it around only invited tooling to lint minified bundles in it
// (the 1.0.14 checker noise); the server build's .next is untouched.
fs.rmSync(exportDir, { recursive: true, force: true });
process.exit(0);
