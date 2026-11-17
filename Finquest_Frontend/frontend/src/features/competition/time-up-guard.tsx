"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useOfficialClock } from "@/features/competition/official-clock";
import { useOptionalCompetition } from "@/features/competition/competition-provider";

/** Round pages announce this when their own automatic time-up submission has finished. */
export const ROUND_SEALED_EVENT = "finquest:round-sealed";

// Round 1 answers live on the laptop until its seal, so give that seal time to reach the
// server (it is accepted for 60 s after time-up). Other rounds are already on the server.
const ROUND1_SEAL_WAIT_MS = 20_000;
const OTHER_ROUND_WAIT_MS = 2_500;
const MESSAGE_BEFORE_REDIRECT_MS = 2_500;
// The server's own time-up submission runs ~60 s after time-up; refresh progress after it.
const PROGRESS_REFRESH_DELAYS_MS = [65_000, 120_000];

/**
 * When the competition clock ends (time runs out, or the admin ends the window), every team
 * screen locks at once: a message covers the round, editing stops, the current round's
 * work is submitted, and the team is taken to the dashboard. If the admin reopens the
 * clock with an extension, the lock lifts by itself.
 */
export function TimeUpGuard() {
  const clock = useOfficialClock();
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const competition = useOptionalCompetition();
  const refreshRoundAccess = competition?.refreshRoundAccess;
  const [phase, setPhase] = useState<"idle" | "submitting" | "done">("idle");
  const sealedRef = useRef(false);
  // Held in refs so a new router/context object can never cancel a pending redirect.
  const routerRef = useRef(router);
  const refreshRef = useRef(refreshRoundAccess);
  useEffect(() => {
    routerRef.current = router;
    refreshRef.current = refreshRoundAccess;
  }, [router, refreshRoundAccess]);

  const onRoundPage = /^\/round-[123](\/|$)/.test(pathname) || pathname.startsWith("/rounds/");
  const over = clock.isOver;

  // Lock the round page: blur the field being edited and swallow keystrokes.
  useEffect(() => {
    if (!over || !onRoundPage) return;
    (document.activeElement as HTMLElement | null)?.blur?.();
    const block = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("keydown", block, true);
    return () => window.removeEventListener("keydown", block, true);
  }, [over, onRoundPage]);

  // Wait for the round's own submission, then show "done" and go to the dashboard.
  useEffect(() => {
    if (!over || !onRoundPage) {
      sealedRef.current = false;
      return;
    }
    let cancelled = false;
    const timers: number[] = [];
    const finish = () => {
      if (cancelled || sealedRef.current) return;
      sealedRef.current = true;
      setPhase("done");
      timers.push(window.setTimeout(() => {
        void refreshRef.current?.().catch(() => undefined);
        routerRef.current.replace("/dashboard");
      }, MESSAGE_BEFORE_REDIRECT_MS));
    };
    queueMicrotask(() => {
      if (!cancelled && !sealedRef.current) setPhase("submitting");
    });
    window.addEventListener(ROUND_SEALED_EVENT, finish);
    const isRoundOne = pathname.startsWith("/round-1");
    timers.push(window.setTimeout(finish, isRoundOne ? ROUND1_SEAL_WAIT_MS : OTHER_ROUND_WAIT_MS));
    return () => {
      cancelled = true;
      window.removeEventListener(ROUND_SEALED_EVENT, finish);
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [over, onRoundPage, pathname]);

  // After the server's own time-up submission, refresh the team's progress on the dashboard.
  useEffect(() => {
    if (!over) return;
    const timers = PROGRESS_REFRESH_DELAYS_MS.map((delay) =>
      window.setTimeout(() => void refreshRef.current?.().catch(() => undefined), delay),
    );
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [over]);

  if (!over) return null;

  if (!onRoundPage) {
    return (
      <div role="status" data-testid="time-up-banner" className="time-up-banner">
        <strong>Time is up.</strong> The competition clock has ended and your work has been submitted.
      </div>
    );
  }

  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="time-up-title" data-testid="time-up-overlay" className="time-up-overlay">
      <div className="time-up-card">
        <span className="time-up-eyebrow">Competition clock · 00:00</span>
        <h2 id="time-up-title">Time is up</h2>
        {phase === "done" ? (
          <p>All submissions are complete. Taking you to your dashboard…</p>
        ) : (
          <p>Editing is closed. Submitting your work for this round — please keep this page open.</p>
        )}
        <div className={`time-up-progress ${phase === "done" ? "is-done" : ""}`} aria-hidden="true" />
      </div>
    </div>
  );
}
