import "server-only";

import { headers } from "next/headers";
import { getPublicConfig } from "@/lib/env";

/**
 * Absolute API base URL for server-side fetches (server components, route guards).
 *
 * The browser can use the relative `/api/v1`, but Node's fetch needs an absolute URL.
 * Resolution order:
 *   1. NEXT_PUBLIC_API_BASE_URL when it is already absolute.
 *   2. INTERNAL_API_ORIGIN (e.g. http://127.0.0.1:8000 to skip the dev proxy hop).
 *   3. The incoming request's own origin (same deployment on Vercel).
 */
export async function getServerApiBaseUrl(): Promise<string> {
  const { apiBaseUrl } = getPublicConfig();
  if (!apiBaseUrl.startsWith("/")) return apiBaseUrl;

  const internal = process.env.INTERNAL_API_ORIGIN?.replace(/\/$/, "");
  if (internal) return `${internal}${apiBaseUrl}`;

  const incoming = await headers();
  const host = incoming.get("x-forwarded-host") ?? incoming.get("host");
  if (!host) throw new Error("Cannot resolve the API origin for a server-side request.");
  const proto = incoming.get("x-forwarded-proto")?.split(",")[0]?.trim()
    ?? (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  return `${proto}://${host}${apiBaseUrl}`;
}

/**
 * Extra headers for server-to-self API calls. When Vercel Deployment Protection is on
 * (preview deployments), "Protection Bypass for Automation" exposes
 * VERCEL_AUTOMATION_BYPASS_SECRET so internal fetches are not blocked.
 */
export function serverApiHeaders(): Record<string, string> {
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  return bypass ? { "x-vercel-protection-bypass": bypass } : {};
}
