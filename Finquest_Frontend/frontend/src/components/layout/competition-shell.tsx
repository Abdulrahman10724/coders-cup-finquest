"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ChevronRight, CircleUserRound, Database, FileCheck2, LayoutDashboard, LogOut, Shield } from "lucide-react";
import { BankSeal, Wordmark } from "@/components/brand";
import { createClient } from "@/lib/supabase/client";
import { useCompetition } from "@/features/competition/competition-provider";
import { formatPoints } from "@/features/round-three/score-session";
import { useRound3Score } from "@/features/round-three/use-round3-score";

const sectionNames: Record<string, string> = {
  dashboard: "Vault overview", datasets: "Dataset explorer", submissions: "Submissions",
  "round-1": "Round I", "round-2": "Round II", "round-3": "Round III",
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
  const { me, activeRound } = useCompetition();
  const showOverallPoints = path === "/dashboard" || path.startsWith("/team") || path.startsWith("/submissions");
  const { summary: scoreSummary, loading: scoreLoading } = useRound3Score(showOverallPoints);
  // Round 1 is an IDE with its own scroll regions. Round 2 is a document-like
  // investigation desk and needs normal page scrolling.
  const immersiveWorkspace = path === "/round-1" || path === "/round-3";
  const unframedWorkspace = path === "/round-1" || path === "/round-2" || path === "/round-3";
  const dashboard = path === "/dashboard";
  const roundSequence = activeRound?.sequence && [1, 2, 3].includes(activeRound.sequence) ? activeRound.sequence : 1;
  const nav = [
    [`/round-${roundSequence}`, `Round ${roundSequence}`, Shield],
    ["/datasets", "Dataset Explorer", Database],
    ["/submissions", "Submissions", FileCheck2],
  ] as const;
  const segments = path.split("/").filter(Boolean);
  const section = sectionNames[segments[0] ?? "dashboard"] ?? "Competition record";
  async function signOut() { await createClient().auth.signOut({ scope: "local" }); router.replace("/login"); router.refresh(); }
  if (path === "/welcome" || path === "/story" || path.endsWith("/cinematic") || path.startsWith("/round-3")) return <>{children}</>;
  return <div className="competition-shell">
    <aside className="competition-sidebar">
      <Link className="shell-brand" href="/dashboard"><BankSeal /><Wordmark /></Link>
      <nav aria-label="Competition navigation">{nav.map(([href,label,Icon]) => {
        const active = path === href || path.startsWith(`${href}/`);
        return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={active ? "is-active" : ""}>
          <Icon aria-hidden="true" /><span>{label}</span>
        </Link>;
      })}</nav>
      <div className="shell-utilities"><Link href="/dashboard" className="icon-button" aria-label="Return to dashboard"><LayoutDashboard aria-hidden="true" /></Link><button className="icon-button" aria-label="Sign out" onClick={signOut}><LogOut aria-hidden="true" /></button></div>
    </aside>
    <div className={immersiveWorkspace ? "competition-workspace competition-workspace-immersive" : "competition-workspace"}>
      {!unframedWorkspace && !dashboard ? <header className="competition-topbar">
        <div className="topbar-context"><nav className="shell-breadcrumb" aria-label="Breadcrumb"><Link href="/dashboard">Vault</Link><ChevronRight aria-hidden="true"/><span aria-current={segments.length === 1 ? "page" : undefined}>{section}</span>{segments.length > 1 ? <><ChevronRight aria-hidden="true"/><span aria-current="page">Dossier</span></> : null}</nav><strong>{activeRound?.title ?? "Awaiting release"}</strong></div>
        <div className="competition-countdown"><span>Official time remaining</span><strong><Countdown end={activeRound?.ends_at} serverTime={me.server_time} /></strong></div>
        <div className="competition-countdown" aria-label="Overall competition points">
          <span>Overall Points</span>
          <strong>
            {scoreLoading ? "…" : formatPoints(scoreSummary?.overall_competition_points)}
            {scoreSummary && !scoreSummary.overall_complete ? "*" : ""}
          </strong>
        </div>
        <div className="topbar-actions"><button className="account-button" onClick={signOut}><CircleUserRound aria-hidden="true" /><span>{me.profile.display_name}<small>Sign out</small></span><LogOut aria-hidden="true" /></button></div>
      </header> : null}
      <main id="main-content" className={immersiveWorkspace ? "competition-main competition-main-immersive" : unframedWorkspace ? "competition-main competition-main-treasury" : "competition-main"}>{children}</main>
    </div>
  </div>;
}
