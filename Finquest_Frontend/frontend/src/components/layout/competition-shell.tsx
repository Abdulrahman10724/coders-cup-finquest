"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  ChevronRight,
  CircleUserRound,
  Database,
  FileCheck2,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Shield,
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

const NAV_STORAGE_KEY = "finquest-desk-nav-open";

export function CompetitionShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { me, activeRound, roundAccess } = useCompetition();
  const showOverallPoints = path === "/dashboard" || path.startsWith("/team") || path.startsWith("/submissions");
  const { summary: scoreSummary, loading: scoreLoading } = useRound3Score(showOverallPoints);
  const [navOpen, setNavOpen] = useState(true);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(NAV_STORAGE_KEY);
      if (stored === "0") setNavOpen(false);
      if (stored === "1") setNavOpen(true);
    } catch {
      /* ignore */
    }
  }, []);

  function toggleNav() {
    setNavOpen((current) => {
      const next = !current;
      try {
        window.localStorage.setItem(NAV_STORAGE_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  const immersiveWorkspace = path === "/round-1" || path === "/round-3";
  const unframedWorkspace = path === "/round-1" || path === "/round-2" || path === "/round-3";
  const dashboard = path === "/dashboard";
  const progressionEnforced = roundAccess?.progression_enforced ?? true;
  const roundSequence = progressionEnforced
    ? (roundAccess?.current_allowed_round ?? 1)
    : activeRound?.sequence && [1, 2, 3].includes(activeRound.sequence)
      ? activeRound.sequence
      : 1;

  const roundNav = progressionEnforced
    ? [[`/round-${roundSequence}`, `Round ${roundSequence}`, Shield] as const]
    : ([1, 2, 3].map((sequence) =>
        [`/round-${sequence}`, `Round ${sequence}`, Shield] as const));
  const nav = [
    ...roundNav,
    ["/datasets", "Dataset Explorer", Database] as const,
    ["/submissions", "Submissions", FileCheck2] as const,
  ];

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
    <div className={`competition-shell${navOpen ? "" : " is-nav-collapsed"}`}>
      <aside
        className={`desk-sidebar-bolted${navOpen ? "" : " is-collapsed"}`}
        aria-hidden={!navOpen}
        {...(!navOpen ? { inert: true } : {})}
      >
        <div>
          <div className="desk-sidebar-head">
            <Link className="desk-sidebar-brand" href="/dashboard" aria-label="Return to dashboard">
              <span className="desk-sidebar-title">FINQUEST:</span>
              <span className="desk-sidebar-subtitle">THE GRINGOTTS CHRONICLES</span>
            </Link>
            <button
              type="button"
              className="desk-sidebar-toggle"
              onClick={toggleNav}
              aria-expanded={navOpen}
              aria-controls="competition-desk-nav"
              title="Hide rounds navigation"
            >
              <PanelLeftClose size={16} aria-hidden="true" />
              <span className="sr-only">Hide navigation</span>
            </button>
          </div>

          <nav id="competition-desk-nav" className="desk-sidebar-nav" aria-label="Competition navigation">
            {nav.map(([href, label, Icon]) => {
              const active = path === href || path.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`desk-sidebar-link ${active ? "active" : ""}`}
                >
                  {active ? (
                    <span className="desk-sidebar-dot" aria-hidden="true" />
                  ) : (
                    <Icon size={16} aria-hidden="true" />
                  )}
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="desk-sidebar-footer">
          <Image
            src="/assets/gringotts-lion-crest-hd.png"
            alt="Gringotts Lion Crest"
            width={38}
            height={42}
            className="desk-sidebar-crest-img"
          />
          <button
            type="button"
            className="desk-sidebar-compass-btn"
            title="Sign out of investigation unit"
            onClick={signOut}
            aria-label="Sign out"
          >
            N
          </button>
        </div>
      </aside>

      {!navOpen ? (
        <button
          type="button"
          className="desk-nav-reopen"
          onClick={toggleNav}
          aria-expanded={false}
          aria-controls="competition-desk-nav"
          title="Show rounds navigation"
        >
          <PanelLeftOpen size={18} aria-hidden="true" />
          <span>Rounds</span>
        </button>
      ) : null}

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
                <button className="account-button" onClick={signOut}>
                  <CircleUserRound aria-hidden="true" />
                  <span>
                    {me.profile.display_name}
                    <small>Sign out</small>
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
    </div>
  );
}
