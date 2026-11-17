import type { ReactNode } from "react";
import { LivingVaultGame } from "@/features/round-three/living-vault-game";
import { enforceServerRoundAccess } from "@/lib/auth/round-access";
import { RoundEntryCinematic } from "@/features/rounds/round-entry-cinematic";

// Keep the game mounted while station URLs change, preserving local negotiation
// history and in-progress decisions across App Router navigation.
export default async function RoundThreeLayout({ children }: { children: ReactNode }) {
  await enforceServerRoundAccess(3);
  return <RoundEntryCinematic round={3}><LivingVaultGame />{children}</RoundEntryCinematic>;
}
