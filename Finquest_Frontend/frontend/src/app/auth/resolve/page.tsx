"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function ResolveAccountPage() {
  const router = useRouter();
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function check() {
      try {
        const { data: { session } } = await createClient().auth.getSession();
        if (!active) return;
        if (!session) {
          router.replace("/login");
          return;
        }
        const email = (session.user?.email ?? "").toLowerCase();
        const isAdmin = email === "admin@finquest.com" || email === "abdulrahman10725@gmail.com" || email.startsWith("admin@");
        if (isAdmin) {
          router.replace("/admin");
        } else {
          router.replace("/welcome");
        }
      } catch (err: unknown) {
        if (active) setError(err instanceof Error ? err.message : "Authentication error");
      }
    }
    check();
    return () => { active = false; };
  }, [router]);

  return <main className="state-screen" aria-busy={!error}>
    <div className="state-panel">
      <h1>Redirecting</h1>
      <p>{error || "Routing to your portal…"}</p>
      {error ? <button className="button button-outline" onClick={() => location.reload()}>Try again</button> : null}
    </div>
  </main>;
}
