"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BookOpenCheck, Clock3, FileCheck2, Gavel, LayoutDashboard, LogOut, Settings, Shield, TimerReset, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { adminApi, type AdminIdentity } from "@/lib/api/admin";
import { ApiError } from "@/lib/api/client";

const items = [
  ["Overview", "/admin", LayoutDashboard], ["Teams", "/admin/teams", Users],
  ["Round Control", "/admin/round-control", TimerReset], ["Competition Timer", "/admin/timer", Clock3],
  ["Submissions", "/admin/submissions", FileCheck2], ["Judging", "/admin/judging", Gavel],
  ["Results", "/admin/results", BookOpenCheck], ["Settings", "/admin/settings", Settings],
] as const;

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname(); const router = useRouter();
  const [identity, setIdentity] = useState<AdminIdentity | null>(null);
  const [denied, setDenied] = useState(false);
  const [verificationError, setVerificationError] = useState("");
  useEffect(() => {
    adminApi.me().then(setIdentity).catch((reason: unknown) => {
      if (reason instanceof ApiError && [401, 403].includes(reason.status)) setDenied(true);
      else setVerificationError(reason instanceof Error ? reason.message : "Administrative authority could not be verified.");
    });
  }, []);
  async function logout() {
    sessionStorage.removeItem("finquest-welcome-deadline");
    await createClient().auth.signOut({ scope: "local" });
    router.replace("/login"); router.refresh();
  }
  if (verificationError) return <main className="admin-denied"><Shield /><h1>Authority verification interrupted</h1><p>{verificationError}</p><button type="button" className="button button-outline" onClick={() => location.reload()}>Try again</button><button type="button" className="button button-ghost" onClick={logout}><LogOut aria-hidden="true" /> Sign out</button></main>;
  if (denied) return <main className="admin-denied"><Shield /><h1>Administrative authority required</h1><p>This browser is signed in with an account that does not have an administrator role.</p><button type="button" className="button button-gold" onClick={logout}><LogOut aria-hidden="true" /> Sign out and use admin account</button><Link href="/dashboard" className="button button-outline">Return to participant dashboard</Link></main>;
  if (!identity) return <main className="admin-denied"><p>Verifying administrative authority…</p></main>;
  return <div className="admin-shell">
    <aside className="admin-sidebar">
      <div className="admin-brand"><Shield /><span><strong>FINQUEST</strong><small>THE HEADMASTER&apos;S CONTROL ROOM</small></span></div>
      <nav aria-label="Administration">
        {items.map(([label, href, Icon]) => <Link key={href} href={href} className={pathname === href ? "active" : ""}><Icon />{label}</Link>)}
      </nav>
      <div className="admin-identity"><span>{identity.email}</span><small>{identity.role.replace("_", " ")}</small><button onClick={logout}><LogOut />Sign out</button></div>
    </aside>
    <main className="admin-main">{children}</main>
  </div>;
}
