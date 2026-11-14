import type { ReactNode } from "react";
import { LivingVaultGame } from "@/features/round-three/living-vault-game";
import { enforceServerRoundAccess } from "@/lib/auth/round-access";

// Keep the game mounted while station URLs change, preserving local negotiation
// history and in-progress decisions across App Router navigation.
export default async function RoundThreeLayout({ children }: { children: ReactNode }) {
  await enforceServerRoundAccess(3);
  return <><LivingVaultGame />{children}</>;
}
