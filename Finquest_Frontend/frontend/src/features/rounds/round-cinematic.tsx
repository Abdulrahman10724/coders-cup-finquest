"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LockKeyhole } from "lucide-react";
import { RoundVisualStory } from "@/components/cinema/RoundVisualStory";
import { useCompetition } from "@/features/competition/competition-provider";
import { competitionApi } from "@/lib/api/client";
import { financeApi } from "@/lib/api/client";
import { RoundTwoCinematic } from "@/features/round-two/round-two-cinematic";
import type { RoundTwoScenario } from "@/types/api";

const WORKSPACE_BY_SEQUENCE: Record<number, string> = { 1: "/round-1", 2: "/round-2", 3: "/round-3" };

export function RoundCinematic({ roundId }: { roundId: string }) {
  const router = useRouter();
  const { rounds } = useCompetition();
  const summary = rounds.find((round) => round.id === roundId);
  const eligible = Boolean(summary && [1, 2, 3].includes(summary.sequence) && !["locked", "upcoming"].includes(summary.state));
  const [verified, setVerified] = useState(false);
  const [roundTwoScenario, setRoundTwoScenario] = useState<RoundTwoScenario>();
  const [message, setMessage] = useState("");

  useEffect(() => {
    let current = true;
    if (!summary || !eligible) return;
    Promise.all([competitionApi.round(summary.id), summary.sequence === 2 ? financeApi.scenario() : Promise.resolve(undefined)])
      .then(([, scenario]) => { if (current) { setRoundTwoScenario(scenario); setVerified(true); } })
      .catch((reason) => {
        if (!current) return;
        setMessage(reason instanceof Error ? reason.message : "Round access could not be verified.");
      });
    return () => { current = false; };
  }, [eligible, summary]);

  const enterWorkspace = useCallback(() => {
    if (!summary) return;
    router.replace(WORKSPACE_BY_SEQUENCE[summary.sequence] ?? "/dashboard");
    router.refresh();
  }, [router, summary]);

  if (!eligible || message || !summary) return <main className="state-screen"><div className="state-panel"><LockKeyhole aria-hidden="true" /><h1>Round access sealed</h1><p>{message || "This round remains sealed by the competition authority."}</p><Link href="/dashboard" className="button button-outline">Return to dashboard</Link></div></main>;
  if (!verified) return <main className="state-screen" aria-busy="true"><div className="vault-loader" aria-hidden="true" /><p>Verifying round authority…</p></main>;
  if (summary.sequence === 2 && roundTwoScenario) return <RoundTwoCinematic scenario={roundTwoScenario} onComplete={enterWorkspace}/>;
  return <RoundVisualStory round={summary.sequence as 1 | 2 | 3} onComplete={enterWorkspace} />;
}
