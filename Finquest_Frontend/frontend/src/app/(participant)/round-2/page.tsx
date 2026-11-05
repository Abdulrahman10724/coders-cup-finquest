import type { Metadata } from "next";
import { TreasuryWorkspace } from "@/features/round-two/treasury-workspace";
import { r2Mono } from "@/features/round-two/fonts";

export const metadata: Metadata = { title: "The Dark Lord's Treasury · Round II" };

export default function Round2Page() {
  return <div className={r2Mono.variable}><TreasuryWorkspace/></div>;
}
