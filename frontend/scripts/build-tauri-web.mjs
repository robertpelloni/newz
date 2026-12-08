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
 * frontendDist points at).
 */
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

process.exit(result.status ?? 1);
