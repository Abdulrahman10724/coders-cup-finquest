"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { authorityApi } from "@/lib/api/client";

export default function ResolveAccountPage() {
  const router = useRouter();

  useEffect(() => {
    // Fast-forward directly to destination or login without getting stuck
    authorityApi
      .resolve()
      .then((auth) => {
        router.replace(auth.destination || "/welcome");
      })
      .catch(() => {
        router.replace("/welcome");
      });
  }, [router]);

  return (
    <main className="state-screen" aria-busy="true">
      <div className="state-panel">
        <h1>Entering FinQuest…</h1>
        <p>Directing to competition dashboard…</p>
      </div>
    </main>
  );
}
