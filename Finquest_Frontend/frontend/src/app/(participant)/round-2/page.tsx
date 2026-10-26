import type { Metadata } from "next";
import { TreasuryWorkspace } from "@/features/round-two/treasury-workspace";

export const metadata: Metadata = { title: "The Dark Lord's Treasury · Round II" };

export default function Round2Page() {
  return <TreasuryWorkspace />;
}
