import { redirect } from "next/navigation";
import { CompetitionShell } from "@/components/layout/competition-shell";
import { CompetitionProvider } from "@/features/competition/competition-provider";
import { resolveServerAuthority } from "@/lib/auth/server-authority";

export const dynamic = "force-dynamic";

export default async function ParticipantLayout({ children }: { children: React.ReactNode }) {
  const authority = await resolveServerAuthority();
  if (authority.account_type === "unauthenticated") redirect("/login");
  if (authority.account_type === "unassigned") redirect("/login?error=unassigned");
  if (authority.account_type === "admin") redirect("/admin");
  return <CompetitionProvider><CompetitionShell>{children}</CompetitionShell></CompetitionProvider>;
}
