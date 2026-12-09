/**
 * Single source for the backend origin. Read from the environment at build
 * time (Next.js inlines NEXT_PUBLIC_* into the client bundle).
 *
 * Why this module: page.tsx and the feature hooks all need the API origin
 * (fetch calls, export URL building, the open-redirect origin guard).
 * Duplicating the env read per file invites drift; this pins the literal
 * to exactly one place (four hooks had re-grown their own copies by v1.0.36).
 *
 * Why 127.0.0.1 and not localhost (v1.0.36 hardening): on Windows
 * `localhost` resolves to ::1 first, so any foreign service bound to
 * 0.0.0.0:8000 answers our API calls - observed 2026-12-09 when a non-Omnifeed
 * Go service hijacked the port and poisoned the sources cache with its own
 * JSON. Our uvicorn binds 127.0.0.1 explicitly; this literal pins the client
 * to exactly that interface. NEXT_PUBLIC_API_URL still overrides for
 * real deployments where the API is remote.
 */
export const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";
