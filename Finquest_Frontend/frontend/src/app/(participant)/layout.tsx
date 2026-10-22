import { redirect } from "next/navigation";
import { CompetitionShell } from "@/components/layout/competition-shell";
import { CompetitionProvider } from "@/features/competition/competition-provider";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function ParticipantLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) redirect("/login");
  return <CompetitionProvider><CompetitionShell>{children}</CompetitionShell></CompetitionProvider>;
}
