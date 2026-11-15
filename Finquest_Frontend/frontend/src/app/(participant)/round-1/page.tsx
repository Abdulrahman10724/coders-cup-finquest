import { RoundOnePageClient } from "@/features/round-one/round-one-page";
import { enforceServerRoundAccess } from "@/lib/auth/round-access";

export default async function Round1Page() {
  await enforceServerRoundAccess(1);
  return <RoundOnePageClient />;
}
