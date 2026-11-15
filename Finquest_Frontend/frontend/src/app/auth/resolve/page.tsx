"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, authorityApi } from "@/lib/api/client";
import { createClient } from "@/lib/supabase/client";

export default function ResolveAccountPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [isUnassigned, setIsUnassigned] = useState(false);
  const [statusMessage, setStatusMessage] = useState("Confirming your competition role…");

  useEffect(() => {
    let active = true;
    let retries = 0;
    const maxRetries = 5;

    async function tryResolve() {
      try {
        const authority = await authorityApi.resolve();
        if (active) router.replace(authority.destination);
      } catch (reason: unknown) {
        if (!active) return;

        // 401: Possible token propagation race right after sign-in
        if (reason instanceof ApiError && reason.status === 401) {
          if (retries < maxRetries) {
            retries++;
            setStatusMessage(`Synchronizing session (attempt ${retries} of ${maxRetries})…`);
            setTimeout(tryResolve, 800);
            return;
          }
          await createClient().auth.signOut({ scope: "local" });
          router.replace("/login");
          return;
        }

        // 403: Authenticated user has neither an organizer role nor an active team assignment
        if (reason instanceof ApiError && reason.status === 403) {
          setIsUnassigned(true);
          setError("This account is authenticated, but not assigned to an active competition team or organizer role. Please contact the event administrator.");
          return;
        }

        // 5xx or network errors: retry with exponential backoff
        const isRetryable =
          !(reason instanceof ApiError) ||
          [500, 502, 503, 504].includes(reason.status);

        if (isRetryable && retries < maxRetries) {
          retries++;
          const delay = Math.min(1000 * Math.pow(1.5, retries), 4000);
          setStatusMessage(`Connecting to authentication service (attempt ${retries} of ${maxRetries})…`);
          setTimeout(tryResolve, delay);
          return;
        }

        // Retries exhausted
        setError(
          reason instanceof Error && reason.message
            ? reason.message
            : "The authentication service is temporarily unavailable. Please try again."
        );
      }
    }

    void tryResolve();
    return () => {
      active = false;
    };
  }, [router]);

  async function handleSignOut() {
    try {
      await createClient().auth.signOut({ scope: "local" });
    } finally {
      router.replace("/login");
    }
  }

  return (
    <main className="state-screen" aria-busy={!error}>
      <div className="state-panel">
        <h1>Resolving account authority</h1>
        <p>{error || statusMessage}</p>
        {error ? (
          <div style={{ display: "flex", gap: "12px", justifyContent: "center", marginTop: "16px" }}>
            <button className="button button-outline" onClick={() => location.reload()}>
              Try again
            </button>
            {isUnassigned ? (
              <button className="button button-primary" onClick={handleSignOut}>
                Sign in with another account
              </button>
            ) : (
              <button className="button button-outline" onClick={handleSignOut}>
                Back to login
              </button>
            )}
          </div>
        ) : null}
      </div>
    </main>
  );
}
