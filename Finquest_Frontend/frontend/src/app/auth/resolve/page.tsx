"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, authorityApi } from "@/lib/api/client";
import { createClient } from "@/lib/supabase/client";

export default function ResolveAccountPage() {
  const router = useRouter();
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let retries = 0;
    const maxRetries = 3;

    async function tryResolve() {
      try {
        const authority = await authorityApi.resolve();
        if (active) router.replace(authority.destination);
      } catch (reason: unknown) {
        if (!active) return;
        if (reason instanceof ApiError && reason.status === 401 && retries < maxRetries) {
          retries++;
          setTimeout(tryResolve, 500);
          return;
        }
        if (reason instanceof ApiError && reason.status === 401) {
          await createClient().auth.signOut({ scope: "local" });
          router.replace("/login");
          return;
        }
        setError(reason instanceof Error ? reason.message : "Your account role could not be resolved.");
      }
    }

    void tryResolve();
    return () => { active = false; };
  }, [router]);

  return <main className="state-screen" aria-busy={!error}>
    <div className="state-panel">
      <h1>Resolving account authority</h1>
      <p>{error || "Confirming your server-authoritative competition role…"}</p>
      {error ? <button className="button button-outline" onClick={() => location.reload()}>Try again</button> : null}
    </div>
  </main>;
}
