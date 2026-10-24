/** Public configuration only. No root .env is copied into the browser. */
export function getPublicConfig() {
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000/api/v1";
  const parsed = new URL(apiBaseUrl);
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
    throw new Error("NEXT_PUBLIC_API_BASE_URL must be an HTTP(S) URL without credentials.");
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
