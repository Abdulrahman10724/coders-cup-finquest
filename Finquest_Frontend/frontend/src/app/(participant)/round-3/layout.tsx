import type { ReactNode } from "react";
import { LivingVaultGame } from "@/features/round-three/living-vault-game";

// Keep the game mounted while station URLs change, preserving local negotiation
// history and in-progress decisions across App Router navigation.
export default function RoundThreeLayout({ children }: { children: ReactNode }) {
  return <><LivingVaultGame />{children}</>;
}
