/**
 * Single source for the backend origin. Read from the environment at build
 * time (Next.js inlines NEXT_PUBLIC_* into the client bundle); the localhost
 * fallback keeps `npm run dev` working against the default uvicorn bind.
 *
 * Why a module: page.tsx and the feature hooks all need the API origin
 * (fetch calls, export URL building, the open-redirect origin guard).
 * Duplicating the env read per file invites drift; this pins the literal
 * to exactly one place.
 */
export const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
