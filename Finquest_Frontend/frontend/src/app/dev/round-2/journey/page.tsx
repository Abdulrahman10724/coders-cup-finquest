import { notFound } from "next/navigation";
import { RoundTwoJourneyExperience } from "@/features/round-two/cinematic/round-two-journey";
import { r2Mono } from "@/features/round-two/fonts";

// Development-only visual harness. The production journey remains auth and round-gate protected.
export default function RoundTwoJourneyPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  return <div className={r2Mono.variable}><RoundTwoJourneyExperience/></div>;
}
