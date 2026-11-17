/** Public configuration only. No root .env is copied into the browser. */

/** Same-origin by default: Vercel serves FastAPI at /api/v1; `next dev` proxies it to uvicorn. */
const DEFAULT_API_BASE_URL = "/api/v1";

export function getPublicConfig() {
  const apiBaseUrl = (process.env.NEXT_PUBLIC_API_BASE_URL || DEFAULT_API_BASE_URL).trim();
  if (!apiBaseUrl.startsWith("/")) {
    const parsed = new URL(apiBaseUrl);
    if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
      throw new Error("NEXT_PUBLIC_API_BASE_URL must be a same-origin path or an HTTP(S) URL without credentials.");
    }
  } else if (apiBaseUrl.startsWith("//")) {
    throw new Error("NEXT_PUBLIC_API_BASE_URL must not be protocol-relative.");
  }
  return {
    apiBaseUrl: apiBaseUrl.replace(/\/$/, ""),
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    supabasePublishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  };
}

export function requireSupabasePublicConfig() {
  const { supabaseUrl, supabasePublishableKey } = getPublicConfig();
  if (!supabaseUrl || !supabasePublishableKey) throw new Error("Supabase public configuration is missing.");
  return { supabaseUrl, supabasePublishableKey };
}
