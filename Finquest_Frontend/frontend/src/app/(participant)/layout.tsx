import { CompetitionShell } from "@/components/layout/competition-shell";
import { CompetitionProvider } from "@/features/competition/competition-provider";

export const dynamic = "force-dynamic";

export default async function ParticipantLayout({ children }: { children: React.ReactNode }) {
  return <CompetitionProvider><CompetitionShell>{children}</CompetitionShell></CompetitionProvider>;
}
