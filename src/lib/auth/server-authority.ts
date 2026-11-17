import "server-only";

import { getServerApiBaseUrl, serverApiHeaders } from "@/lib/server-api";
import { createClient } from "@/lib/supabase/server";
import type { AccountAuthority } from "@/lib/api/client";

export type ServerAuthority =
  | AccountAuthority
  | { account_type: "unauthenticated" | "unassigned" | "unavailable" };

export async function resolveServerAuthority(): Promise<ServerAuthority> {
  const supabase = await createClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) return { account_type: "unauthenticated" };

  const url = `${await getServerApiBaseUrl()}/auth/authority`;
  const headers = { ...serverApiHeaders(), Authorization: `Bearer ${session.access_token}` };

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(url, { headers, cache: "no-store" });
      if (response.status === 401) return { account_type: "unauthenticated" };
      if (response.status === 403) return { account_type: "unassigned" };
      if (response.ok) return (await response.json()) as AccountAuthority;
      if (attempt === 0 && [500, 502, 503, 504].includes(response.status)) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        continue;
      }
      return { account_type: "unavailable" };
    } catch {
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        continue;
      }
      return { account_type: "unavailable" };
    }
  }
  return { account_type: "unavailable" };
}
