"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowRightLeft, Clock3, FileCheck2, Gavel, LayoutDashboard, LogOut, Settings, Shield, Trophy, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { adminApi, type AdminIdentity, type CompetitionTimerState } from "@/lib/api/admin";
import { ApiError } from "@/lib/api/client";

const items = [
  ["Overview", "/admin", LayoutDashboard],
  ["2-Hour Timer & Rounds", "/admin/timer", Clock3],
  ["Leaderboard", "/admin/leaderboard", Trophy],
  ["Teams", "/admin/teams", Users],
  ["Submissions", "/admin/submissions", FileCheck2],
  ["Judging", "/admin/judging", Gavel],
  ["Settings", "/admin/settings", Settings],
] as const;

const ADMIN_IDENTITY_CACHE_KEY = "finquest-admin-identity-v1";

function formatMasterClock(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname(); const router = useRouter();
  const [identity, setIdentity] = useState<AdminIdentity | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = sessionStorage.getItem(ADMIN_IDENTITY_CACHE_KEY);
      return raw ? (JSON.parse(raw) as AdminIdentity) : null;
    } catch {
      return null;
    }
  });
  const [denied, setDenied] = useState(false);
  const [verificationError, setVerificationError] = useState("");
  const [timerState, setTimerState] = useState<CompetitionTimerState | null>(null);
  const [displaySeconds, setDisplaySeconds] = useState<number>(7200);
  const [switchingRound, setSwitchingRound] = useState<number | null>(null);

  useEffect(() => {
    adminApi.me().then((verified) => {
      setIdentity(verified);
      try { sessionStorage.setItem(ADMIN_IDENTITY_CACHE_KEY, JSON.stringify(verified)); } catch { /* ignore */ }
    }).catch((reason: unknown) => {
      if (reason instanceof ApiError && [401, 403].includes(reason.status)) {
        try { sessionStorage.removeItem(ADMIN_IDENTITY_CACHE_KEY); } catch { /* ignore */ }
        setIdentity(null);
        setDenied(true);
      }
      else setVerificationError(reason instanceof Error ? reason.message : "Administrative authority could not be verified.");
    });
  }, []);

  const refreshTimer = useCallback(() => {
    adminApi.competitionTimer().then((next) => {
      setTimerState(next);
      setDisplaySeconds(next.remaining_seconds);
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!identity) return;
    refreshTimer();
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") refreshTimer();
    }, 8_000);
    const onCustomSync = (event: Event) => {
      const custom = event as CustomEvent<CompetitionTimerState>;
      if (custom.detail) {
        setTimerState(custom.detail);
        setDisplaySeconds(custom.detail.remaining_seconds);
      } else {
        refreshTimer();
      }
    };
    window.addEventListener("finquest:timer-updated", onCustomSync);
    return () => {
      window.clearInterval(poll);
      window.removeEventListener("finquest:timer-updated", onCustomSync);
    };
  }, [identity, refreshTimer]);

  useEffect(() => {
    if (!timerState || timerState.state !== "open" || !timerState.effective_deadline) return;
    const serverOffset = new Date(timerState.server_time).getTime() - Date.now();
    const deadlineMs = new Date(timerState.effective_deadline).getTime();
    const tick = () => {
      const remaining = Math.max(0, Math.floor((deadlineMs - (Date.now() + serverOffset)) / 1000));
      setDisplaySeconds(remaining);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [timerState]);

  const quickSwitchRound = useCallback(async (seq: 1 | 2 | 3) => {
    if (!identity || !["super_admin", "organizer"].includes(identity.role)) return;
    setSwitchingRound(seq);
    try {
      const updated = await adminApi.switchRound(seq, `Quick switch to Round ${seq}`);
      setTimerState(updated);
      setDisplaySeconds(updated.remaining_seconds);
      window.dispatchEvent(new CustomEvent("finquest:timer-updated", { detail: updated }));
    } catch {
      /* handled in main console if open */
    } finally {
      setSwitchingRound(null);
    }
  }, [identity]);

  useEffect(() => {
    if (!identity || !["super_admin", "organizer"].includes(identity.role)) return;
    const handler = (event: KeyboardEvent) => {
      if (!event.altKey) return;
      if (event.key === "1") { event.preventDefault(); void quickSwitchRound(1); }
      else if (event.key === "2") { event.preventDefault(); void quickSwitchRound(2); }
      else if (event.key === "3") { event.preventDefault(); void quickSwitchRound(3); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [identity, quickSwitchRound]);

  async function logout() {
    sessionStorage.removeItem("finquest-welcome-deadline");
    sessionStorage.removeItem(ADMIN_IDENTITY_CACHE_KEY);
    await createClient().auth.signOut({ scope: "local" });
    router.replace("/login"); router.refresh();
  }
  if (verificationError) return <main className="admin-denied"><Shield /><h1>Authority verification interrupted</h1><p>{verificationError}</p><button type="button" className="button button-outline" onClick={() => location.reload()}>Try again</button><button type="button" className="button button-ghost" onClick={logout}><LogOut aria-hidden="true" /> Sign out</button></main>;
  if (denied) return <main className="admin-denied"><Shield /><h1>Administrative authority required</h1><p>This browser is signed in with an account that does not have an administrator role.</p><button type="button" className="button button-gold" onClick={logout}><LogOut aria-hidden="true" /> Sign out and use admin account</button><Link href="/dashboard" className="button button-outline">Return to participant dashboard</Link></main>;
  if (!identity) return <main className="admin-denied"><p>Verifying administrative authority…</p></main>;

  const canControlRounds = ["super_admin", "organizer"].includes(identity.role);
  const activeSeq = timerState?.active_round_sequence ?? 1;

  return <div className="admin-shell">
    <aside className="admin-sidebar">
      <div className="admin-brand"><Shield /><span><strong>FINQUEST</strong><small>THE HEADMASTER&apos;S CONTROL ROOM</small></span></div>
      <nav aria-label="Administration">
        {items.map(([label, href, Icon]) => {
          const isActive = pathname === href || (href === "/admin/timer" && pathname === "/admin/round-control") || (href === "/admin/leaderboard" && pathname === "/admin/results");
          return <Link key={href} href={href} className={isActive ? "active" : ""}><Icon />{label}</Link>;
        })}
      </nav>
      <div className="admin-identity"><span>{identity.email}</span><small>{identity.role.replace("_", " ")}</small><button onClick={logout}><LogOut />Sign out</button></div>
    </aside>
    <main className="admin-main">
      {timerState ? (
        <div className="admin-quick-command-bar" role="region" aria-label="Global 2-hour timer and quick round switcher">
          <div className="admin-quick-timer-pill">
            <Clock3 size={15} />
            <span className="admin-quick-timer-label">2H MASTER CLOCK:</span>
            <strong className="admin-quick-timer-digits">{formatMasterClock(displaySeconds)}</strong>
            <span className={`state state-${timerState.state}`}>{timerState.state.toUpperCase()}</span>
          </div>
          {canControlRounds ? (
            <div className="admin-quick-round-switcher">
              <span className="admin-quick-switch-kicker"><ArrowRightLeft size={13} /> QUICK ROUND SWITCH (ALT+1/2/3):</span>
              {([1, 2, 3] as const).map((seq) => (
                <button
                  key={seq}
                  type="button"
                  disabled={switchingRound !== null}
                  onClick={() => void quickSwitchRound(seq)}
                  className={activeSeq === seq && timerState.state !== "locked" ? "is-active-round" : ""}
                >
                  {switchingRound === seq ? `Switching R${seq}…` : `Round ${seq}`}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
      {children}
    </main>
  </div>;
}
