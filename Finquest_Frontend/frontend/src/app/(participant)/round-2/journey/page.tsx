import type { Metadata } from "next";
import { RoundTwoJourney } from "@/features/round-two/cinematic/round-two-journey";
import { r2Mono } from "@/features/round-two/fonts";

export const metadata: Metadata = { title: "Vaultbound Express · Round II" };

export default function RoundTwoJourneyPage() {
  return <div className={r2Mono.variable}><RoundTwoJourney/></div>;
}
