import type { Metadata } from "next";
import RoundTwoReplacement from "@/features/round-two/replacement/round-two-replacement";

export const metadata: Metadata = { title: "Gringotts Credit Council · Round II" };

export default function Round2Page() {
  return <RoundTwoReplacement />;
}
