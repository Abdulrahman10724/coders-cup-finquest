import "server-only";

import { redirect } from "next/navigation";
import { getPublicConfig } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { RoundAccessState } from "@/types/api";

export async function enforceServerRoundAccess(requestedRound: 1 | 2 | 3): Promise<void> {
  const supabase = await createClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) redirect("/login");

  const response = await fetch(
    `${getPublicConfig().apiBaseUrl}/round-access?requested_round=${requestedRound}`,
    {
      headers: { Authorization: `Bearer ${session.access_token}` },
      cache: "no-store",
    },
  );
  if (response.status === 401) redirect("/login");
  if (response.status === 403) {
    const body = await response.json().catch(() => null) as
      | { detail?: string | Partial<RoundAccessState> }
      | null;
    const detail = body?.detail;
    if (detail && typeof detail === "object" && detail.redirect_path) {
      redirect(detail.redirect_path);
    }
    redirect("/auth/resolve");
  }
  if (!response.ok) throw new Error("Authoritative round access is temporarily unavailable.");

  const access = await response.json() as RoundAccessState;
  if (!access.can_access) redirect(access.redirect_path);
}
