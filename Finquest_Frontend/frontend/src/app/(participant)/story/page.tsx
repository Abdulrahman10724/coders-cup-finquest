"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { StoryPlayer } from "@/features/story/story-player";
import { VaultBackdrop } from "@/components/vault-backdrop";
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
      throw reason;
    }
  }

  if (me.profile.intro_completed_at && !replay) return <main className="state-screen" aria-busy="true"><p>Opening the investigation vault…</p></main>;
  return <StoryPlayer backdrop={<VaultBackdrop className="story-backdrop" />} onComplete={complete} completionError={error} />;
}
