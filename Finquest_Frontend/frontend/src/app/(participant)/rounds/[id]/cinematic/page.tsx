import type { Metadata } from "next";
import { RoundCinematic } from "@/features/rounds/round-cinematic";

export const metadata: Metadata = { title: "Round cinematic" };

export default async function RoundCinematicPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RoundCinematic roundId={id} />;
}
