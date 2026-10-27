"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Annoyed, Bell, BookOpenCheck, Boxes, Clock3, FileCheck2, Gavel, LayoutDashboard, LogOut, ScrollText, Settings, Shield, TimerReset, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { adminApi, type AdminIdentity } from "@/lib/api/admin";

const items = [
  ["Overview", "/admin", LayoutDashboard], ["Teams", "/admin/teams", Users],
  ["Credentials", "/admin/credentials", Shield], ["Round Control", "/admin/round-control", TimerReset],
  ["Competition Timer", "/admin/timer", Clock3], ["Live Monitoring", "/admin/monitoring", Annoyed],
  ["Competition Content", "/admin/content", Boxes],
  ["Submissions", "/admin/submissions", FileCheck2], ["Judging", "/admin/judging", Gavel],
  ["Results", "/admin/results", BookOpenCheck], ["Announcements", "/admin/announcements", Bell],
  ["Audit Logs", "/admin/audit", ScrollText], ["Settings", "/admin/settings", Settings],
] as const;

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname(); const router = useRouter();
  const [identity, setIdentity] = useState<AdminIdentity | null>(null);
  const [denied, setDenied] = useState(false);
  useEffect(() => { adminApi.me().then(setIdentity).catch(() => setDenied(true)); }, []);
  async function logout() { await createClient().auth.signOut({ scope: "local" }); router.replace("/login?next=/admin"); router.refresh(); }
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
