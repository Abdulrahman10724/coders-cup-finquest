"use client";

import Link from "next/link";
import { LockKeyhole } from "lucide-react";
import { useCompetition } from "@/features/competition/competition-provider";
import { CinematicHUD } from "./components/cinematic-hud";
import { InteractionPrompt } from "./components/interaction-prompt";
import { SceneFrame } from "./components/scene-frame";
import { useJourney } from "./hooks/use-journey";
import { useScenePreload } from "./hooks/use-scene-preload";

export function RoundTwoJourney() {
  const { rounds } = useCompetition();
  const round = rounds.find((item) => item.sequence === 2);
  const locked = !round || ["locked", "upcoming"].includes(round.state);

  if (!round) return <main className="r2c-gate" aria-busy="true"><div className="vault-loader"/><p>Verifying Round II access…</p></main>;
  if (locked) return <main className="r2c-gate"><LockKeyhole aria-hidden="true"/><h1>Round II remains sealed</h1><p>The cinematic route follows the same backend-authoritative release gate as the financial workspace.</p><Link href="/dashboard">Return to dashboard</Link></main>;

  return <RoundTwoJourneyExperience/>;
}

/** Visual experience only. Production access is always mediated by RoundTwoJourney above. */
export function RoundTwoJourneyExperience() {
  const journey = useJourney();
  useScenePreload(journey.index);

  return <main className="r2c-root">
    <CinematicHUD scene={journey.scene} index={journey.index} total={journey.total} onReset={journey.reset}/>
    <SceneFrame key={journey.scene.id} scene={journey.scene}/>
    <InteractionPrompt scene={journey.scene} canPrevious={journey.canPrevious} canNext={journey.canNext} final={!journey.canNext} onPrevious={journey.previous} onNext={journey.next}/>
  </main>;
}
