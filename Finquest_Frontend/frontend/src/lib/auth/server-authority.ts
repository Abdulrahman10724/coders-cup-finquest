import "server-only";

import { getPublicConfig } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { AccountAuthority } from "@/lib/api/client";

export type ServerAuthority =
  | AccountAuthority
  | { account_type: "unauthenticated" | "unassigned" | "unavailable" };

export async function resolveServerAuthority(): Promise<ServerAuthority> {
  const supabase = await createClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) return { account_type: "unauthenticated" };

  try {
    const response = await fetch(`${getPublicConfig().apiBaseUrl}/auth/authority`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
      cache: "no-store",
    });
    if (response.status === 401) return { account_type: "unauthenticated" };
    if (response.status === 403) return { account_type: "unassigned" };
    if (!response.ok) return { account_type: "unavailable" };
    return await response.json() as AccountAuthority;
  } catch {
    return { account_type: "unavailable" };
  }
}
