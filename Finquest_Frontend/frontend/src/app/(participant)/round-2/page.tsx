import type { Metadata } from "next";
import RoundTwoReplacement from "@/features/round-two/replacement/round-two-replacement";
import { enforceServerRoundAccess } from "@/lib/auth/round-access";

export const metadata: Metadata = { title: "Gringotts Credit Council · Round II" };

export default async function Round2Page() {
  await enforceServerRoundAccess(2);
  return (
    <div className="fixed inset-0 z-50 w-screen h-[100svh] overflow-hidden">
      <RoundTwoReplacement />
    </div>
  );
}