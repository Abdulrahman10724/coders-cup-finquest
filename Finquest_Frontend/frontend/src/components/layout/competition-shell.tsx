"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Bell, BookOpen, ChevronRight, CircleUserRound, Database, FileCheck2, LayoutDashboard, LogOut, ScrollText, Shield, UsersRound } from "lucide-react";
import { BankSeal, Wordmark } from "@/components/brand";
import { createClient } from "@/lib/supabase/client";
import { useCompetition } from "@/features/competition/competition-provider";

const nav = [
  ["/dashboard", "Vault overview", LayoutDashboard], ["/rounds", "Current mission", Shield],
  ["/challenges", "Challenges", BookOpen], ["/datasets", "Dataset explorer", Database],
  ["/submissions", "Submissions", FileCheck2], ["/messages", "Story messages", ScrollText],
  ["/team", "Team information", UsersRound],
] as const;

const sectionNames: Record<string, string> = {
  dashboard: "Vault overview", rounds: "Mission chronology", challenges: "Challenges",
  datasets: "Dataset explorer", submissions: "Submissions", messages: "Story messages",
  team: "Team information", "round-1": "Round I", "round-2": "Round II", "round-3": "Round III",
};

function Countdown({ end, serverTime }: { end: string | null | undefined; serverTime: string }) {
  const [offset] = useState(() => new Date(serverTime).getTime() - Date.now());
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now() + offset), 1000); return () => clearInterval(timer); }, [offset]);
  if (!end) return <span>No deadline scheduled</span>;
  const seconds = Math.max(0, Math.floor((new Date(end).getTime() - now) / 1000));
  const days = Math.floor(seconds / 86400); const hours = Math.floor(seconds % 86400 / 3600); const minutes = Math.floor(seconds % 3600 / 60); const secs = seconds % 60;
  return <span aria-label={`${days} days ${hours} hours ${minutes} minutes remaining`}>{days}d {String(hours).padStart(2,"0")}:{String(minutes).padStart(2,"0")}:{String(secs).padStart(2,"0")}</span>;
}

export function CompetitionShell({ children }: { children: ReactNode }) {
  const path = usePathname(); const router = useRouter();
  const { me, activeRound, messages } = useCompetition();
  const immersiveWorkspace = path === "/round-1";
  const unread = messages.filter(message => !message.read_at).length;
  const segments = path.split("/").filter(Boolean);
  const section = sectionNames[segments[0] ?? "dashboard"] ?? "Competition record";
  async function signOut() { await createClient().auth.signOut(); router.replace("/login"); router.refresh(); }
  if (path === "/welcome" || path === "/story" || path.endsWith("/cinematic")) return <>{children}</>;
  return <div className="competition-shell">
    <aside className="competition-sidebar">
      <Link className="shell-brand" href="/dashboard"><BankSeal /><Wordmark /></Link>
      <nav aria-label="Competition navigation">{nav.map(([href,label,Icon]) => {
        const active = path === href || (href !== "/dashboard" && path.startsWith(`${href}/`)) || (href === "/rounds" && /^\/round-[123]$/.test(path));
        return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={active ? "is-active" : ""}>
          <Icon aria-hidden="true" /><span>{label}</span>{href === "/messages" && unread ? <b aria-label={`${unread} unread messages`}>{unread}</b> : null}
        </Link>;
      })}</nav>
      <div className="investigator-credential"><span>Authorized unit</span><strong>{me.team.name}</strong><small>{me.profile.display_name} · {me.team.role}</small></div>
    </aside>
    <div className={immersiveWorkspace ? "competition-workspace competition-workspace-immersive" : "competition-workspace"}>
      {!immersiveWorkspace ? <header className="competition-topbar">
        <div className="topbar-context"><nav className="shell-breadcrumb" aria-label="Breadcrumb"><Link href="/dashboard">Vault</Link><ChevronRight aria-hidden="true"/><span aria-current={segments.length === 1 ? "page" : undefined}>{section}</span>{segments.length > 1 ? <><ChevronRight aria-hidden="true"/><span aria-current="page">Dossier</span></> : null}</nav><strong>{activeRound?.title ?? "Awaiting release"}</strong></div>
        <div className="competition-countdown"><span>Official time remaining</span><strong><Countdown end={activeRound?.ends_at} serverTime={me.server_time} /></strong></div>
        <div className="topbar-actions"><Link href="/messages" className="icon-button" aria-label={`Open messages${unread ? `, ${unread} unread` : ""}`}><Bell aria-hidden="true" />{unread ? <i /> : null}</Link>
          <button className="account-button" onClick={signOut}><CircleUserRound aria-hidden="true" /><span>{me.profile.display_name}<small>Sign out</small></span><LogOut aria-hidden="true" /></button></div>
      </header> : null}
      <main id="main-content" className={immersiveWorkspace ? "competition-main competition-main-immersive" : "competition-main"}>{children}</main>
    </div>
  </div>;
}
