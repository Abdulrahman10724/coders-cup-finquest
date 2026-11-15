"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  ChevronRight,
  CircleUserRound,
  LogOut,
} from "lucide-react";
import { useCompetition } from "@/features/competition/competition-provider";
import { formatPoints } from "@/features/round-three/score-session";
import { useRound3Score } from "@/features/round-three/use-round3-score";
import { createClient } from "@/lib/supabase/client";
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
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return (
    <span aria-label={`${days} days ${hours} hours ${minutes} minutes remaining`}>
      {days}d {String(hours).padStart(2, "0")}:{String(minutes).padStart(2, "0")}:
      {String(secs).padStart(2, "0")}
    </span>
  );
}

export function CompetitionShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { me, activeRound } = useCompetition();
  const showOverallPoints = path === "/dashboard" || path.startsWith("/team") || path.startsWith("/submissions");
  const { summary: scoreSummary, loading: scoreLoading } = useRound3Score(showOverallPoints);
  const [profileOpen, setProfileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const immersiveWorkspace = path.startsWith("/round-3");
  const unframedWorkspace = path === "/round-1" || path === "/round-2" || path === "/round-3";
  const dashboard = path === "/dashboard";

  const segments = path.split("/").filter(Boolean);
  const section = sectionNames[segments[0] ?? "dashboard"] ?? "Competition record";

  async function signOut() {
    await createClient().auth.signOut({ scope: "local" });
    router.replace("/login");
    router.refresh();
  }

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
                <button className="account-button" onClick={() => setProfileOpen(true)}>
                  <CircleUserRound aria-hidden="true" />
                  <span>
                    {me.profile.display_name}
                    <small>Investigator</small>
                  </span>
                  <LogOut aria-hidden="true" />
                </button>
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

      {/* Permanent Fixed Bottom-Left Investigator Unit Badge */}
      <aside className="desk-corner-team-badge" aria-label="Investigator Unit Badge">
        <button
          type="button"
          className="desk-corner-team-btn"
          onClick={() => setProfileOpen(true)}
          title={`Investigator Unit: ${me?.team?.name || "Participant"} — Click to view dossier & sign out`}
          aria-label={`Investigator Unit: ${me?.team?.name || "Participant"}`}
        >
          <span className="desk-corner-crest-badge" aria-hidden="true">
            <Image
              src="/assets/gringotts-welcome-shield.svg"
              alt=""
              width={16}
              height={18}
              className="desk-corner-crest-img"
            />
          </span>
          <span className="desk-corner-team-name">{me?.team?.name || "Investigator Unit"}</span>
        </button>
      </aside>

      {/* Investigator Unit Dossier Modal (Authentic Parchment matching questions) */}
      {profileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="dossier-modal-title"
          className="desk-dossier-overlay"
          onClick={() => setProfileOpen(false)}
        >
          <div
            className="desk-dossier-parchment"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="desk-dossier-close-btn"
              onClick={() => setProfileOpen(false)}
              title="Close Dossier"
            >
              ✕
            </button>

            <div className="desk-dossier-crest-wrap">
              <Image
                src="/assets/gringotts-welcome-shield.svg"
                alt="Gringotts Lion Shield"
                width={70}
                height={80}
                priority
                className="desk-dossier-crest-img"
              />
            </div>

            <p className="desk-dossier-kicker">GRINGOTTS SPECIAL INVESTIGATIONS</p>
            <h2 id="dossier-modal-title" className="desk-dossier-title">
              INVESTIGATOR UNIT DOSSIER
            </h2>

            <div className="desk-dossier-team-box">
              <span className="desk-dossier-team-label">REGISTERED UNIT</span>
              <span className="desk-dossier-team-name">{me?.team?.name || "UNIT UNASSIGNED"}</span>
              <span className="desk-dossier-status-pill">✓ ACTIVE CLEARANCE</span>
            </div>

            <div className="desk-dossier-meta-grid">
              <div className="desk-dossier-meta-item">
                <span className="desk-dossier-meta-label">INVESTIGATOR</span>
                <span className="desk-dossier-meta-val">{me?.profile?.display_name || "Investigator"}</span>
              </div>
              <div className="desk-dossier-meta-item">
                <span className="desk-dossier-meta-label">ROLE</span>
                <span className="desk-dossier-meta-val">Auditor</span>
              </div>
            </div>

            <div className="desk-dossier-actions">
              <button
                type="button"
                className="desk-dossier-signout-btn"
                disabled={signingOut}
                onClick={async () => {
                  setSigningOut(true);
                  await signOut();
                }}
              >
                <LogOut size={14} aria-hidden="true" />
                <span>{signingOut ? "SIGNING OUT..." : "SIGN OUT OF UNIT"}</span>
              </button>
              <button
                type="button"
                className="desk-dossier-return-btn"
                onClick={() => setProfileOpen(false)}
              >
                RETURN TO INVESTIGATION
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
