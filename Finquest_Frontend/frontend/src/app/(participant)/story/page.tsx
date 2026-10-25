"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { RoundVisualStory } from "@/components/cinema/RoundVisualStory";
import { useCompetition } from "@/features/competition/competition-provider";
import { apiRequest } from "@/lib/api/client";

export default function StoryPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { me } = useCompetition();
  const [error, setError] = useState("");
  const replay = searchParams.get("replay") === "1";

  useEffect(() => {
    if (me.profile.intro_completed_at && !replay) router.replace("/dashboard");
  }, [me.profile.intro_completed_at, replay, router]);

  async function complete() {
    setError("");
    try {
      await apiRequest("/me/intro-complete", { method: "POST" });
      router.replace("/dashboard");
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The briefing could not be recorded.");
    }
  }

  if (me.profile.intro_completed_at && !replay) return <main className="state-screen" aria-busy="true"><p>Opening the investigation vault…</p></main>;
  return <>
    <RoundVisualStory round={1} onComplete={complete} />
    {error ? <div role="alert" className="fixed bottom-24 left-1/2 z-[60] -translate-x-1/2 rounded border border-[#d64545]/60 bg-[#090c10]/95 px-5 py-3 font-spectral text-sm text-[#f0ede6] shadow-2xl">{error}</div> : null}
  </>;
}
