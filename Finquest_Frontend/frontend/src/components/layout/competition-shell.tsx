"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  ChevronRight,
  CircleUserRound,
} from "lucide-react";
import { useCompetition } from "@/features/competition/competition-provider";
import { formatPoints } from "@/features/round-three/score-session";
import { useRound3Score } from "@/features/round-three/use-round3-score";
import "@/styles/dashboard-redesign.css";

const sectionNames: Record<string, string> = {
  dashboard: "Vault overview",
  datasets: "Dataset explorer",
  submissions: "Submissions",
  "round-1": "Round I",
  "round-2": "Round II",
  "round-3": "Round III",
};

function Countdown({ end, serverTime }: { end: string | null | undefined; serverTime: string }) {
  const [offset] = useState(() => new Date(serverTime).getTime() - Date.now());
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now() + offset), 1000);
    return () => clearInterval(timer);
  }, [offset]);
  if (!end) return <span>No deadline scheduled</span>;
  const seconds = Math.max(0, Math.floor((new Date(end).getTime() - now) / 1000));
  const totalHours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return (
    <span aria-label={`${totalHours} hours ${minutes} minutes ${secs} seconds remaining`}>
      {String(totalHours).padStart(2, "0")}:{String(minutes).padStart(2, "0")}:
      {String(secs).padStart(2, "0")}
    </span>
  );
}

export function CompetitionShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { me, activeRound } = useCompetition();
  const showOverallPoints = path === "/dashboard" || path.startsWith("/team") || path.startsWith("/submissions");
  const { summary: scoreSummary, loading: scoreLoading } = useRound3Score(showOverallPoints);

  const immersiveWorkspace = path.startsWith("/round-3");
  const unframedWorkspace = path === "/round-1" || path === "/round-2" || path === "/round-3";
  const dashboard = path === "/dashboard";

  const segments = path.split("/").filter(Boolean);
  const section = sectionNames[segments[0] ?? "dashboard"] ?? "Competition record";

  if (
    path === "/welcome" ||
    path === "/story" ||
    path.startsWith("/round-3") ||
    path.endsWith("/cinematic")
  ) {
    return <>{children}</>;
  }

  return (
    <div className="competition-shell full-width-shell">
      {dashboard ? (
        <main id="main-content" className="competition-workspace">
          {children}
        </main>
      ) : (
        <div
          className={
            immersiveWorkspace
              ? "competition-workspace competition-workspace-immersive"
              : "competition-workspace"
          }
        >
          {!unframedWorkspace ? (
            <header className="competition-topbar">
              <div className="topbar-context">
                <nav className="shell-breadcrumb" aria-label="Breadcrumb">
                  <Link href="/dashboard">Vault</Link>
                  <ChevronRight aria-hidden="true" />
                  <span aria-current={segments.length === 1 ? "page" : undefined}>{section}</span>
                  {segments.length > 1 ? (
                    <>
                      <ChevronRight aria-hidden="true" />
                      <span aria-current="page">Dossier</span>
                    </>
                  ) : null}
                </nav>
                <strong>{activeRound?.title ?? "Awaiting release"}</strong>
              </div>
              <div className="competition-countdown">
                <span>Official time remaining</span>
                <strong>
                  <Countdown end={activeRound?.ends_at} serverTime={me.server_time} />
                </strong>
              </div>
              <div className="competition-countdown" aria-label="Overall competition points">
                <span>Overall Points</span>
                <strong>
                  {scoreLoading ? "…" : formatPoints(scoreSummary?.overall_competition_points)}
                  {scoreSummary && !scoreSummary.overall_complete ? "*" : ""}
                </strong>
              </div>
              <div className="topbar-actions">
                <div className="account-button" style={{ cursor: "default" }}>
                  <CircleUserRound aria-hidden="true" />
                  <span>
                    {me.profile.display_name}
                    <small>Investigator</small>
                  </span>
                </div>
              </div>
            </header>
          ) : null}

          <main
            id="main-content"
            className={
              immersiveWorkspace
                ? "competition-main competition-main-immersive"
                : unframedWorkspace
                ? "competition-main competition-main-treasury"
                : "competition-main"
            }
          >
            {children}
          </main>
        </div>
      )}
    </div>
  );
}
