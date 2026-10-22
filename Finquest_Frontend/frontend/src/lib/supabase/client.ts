import { createBrowserClient } from "@supabase/ssr";
import { requireSupabasePublicConfig } from "@/lib/env";

let browserClient: ReturnType<typeof createBrowserClient> | undefined;

export function createClient() {
  if (!browserClient) {
    const config = requireSupabasePublicConfig();
    browserClient = createBrowserClient(config.supabaseUrl, config.supabasePublishableKey);
  }
  return browserClient;
}
