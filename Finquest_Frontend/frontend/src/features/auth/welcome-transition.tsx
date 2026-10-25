"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { domAnimation, LazyMotion, m, useReducedMotion } from "motion/react";
import { BankSeal, Wordmark } from "@/components/brand";
import { useCompetition } from "@/features/competition/competition-provider";

const WELCOME_DURATION_MS = 4_600;
const REDUCED_WELCOME_DURATION_MS = 900;
const DEADLINE_KEY = "finquest-welcome-deadline";

export function WelcomeTransition() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const completed = useRef(false);
  const { me } = useCompetition();

  const finish = useCallback(() => {
    if (completed.current) return;
    completed.current = true;
    sessionStorage.setItem(DEADLINE_KEY, "complete");
    router.replace("/dashboard");
    router.refresh();
  }, [router]);

  useEffect(() => {
    router.prefetch("/dashboard");
    const stored = sessionStorage.getItem(DEADLINE_KEY);
    if (stored === "complete") {
      finish();
      return;
    }

    const duration = reduceMotion ? REDUCED_WELCOME_DURATION_MS : WELCOME_DURATION_MS;
    const savedDeadline = Number(stored);
    const deadline = Number.isFinite(savedDeadline) && savedDeadline > Date.now()
      ? savedDeadline
      : Date.now() + duration;
    sessionStorage.setItem(DEADLINE_KEY, String(deadline));
    const timer = window.setTimeout(finish, Math.max(0, deadline - Date.now()));
    return () => window.clearTimeout(timer);
  }, [finish, reduceMotion, router]);

  const initial = reduceMotion ? false : { opacity: 0, transform: "translateY(14px)" };
  return <LazyMotion features={domAnimation}>
    <main id="main-content" className="welcome-transition">
      <div className="welcome-architecture" aria-hidden="true" />
      <div className="welcome-vignette" aria-hidden="true" />
      <header className="welcome-brand"><Wordmark /></header>
      <m.section className="welcome-copy" initial={initial} animate={{ opacity: 1, transform: "translateY(0)" }} transition={{ duration: reduceMotion ? 0 : 0.9, ease: [0.215, 0.61, 0.355, 1] }}>
        <m.div className="welcome-seal" aria-hidden="true" initial={reduceMotion ? false : { opacity: 0, transform: "scale(.96)" }} animate={{ opacity: 1, transform: "scale(1)" }} transition={{ duration: reduceMotion ? 0 : 1.1, delay: 0.15, ease: [0.215, 0.61, 0.355, 1] }}><BankSeal /></m.div>
        <p className="welcome-authority">Appointment confirmed for {me.team.name}</p>
        <h1>Welcome to Gringotts Bank</h1>
        <p className="welcome-lead">Your appointment as a Gringotts Financial Investigator has been confirmed.</p>
        <p className="welcome-secondary">The vaults hold their secrets. Your investigation begins now.</p>
      </m.section>
      <button className="welcome-skip" onClick={finish}>Skip introduction</button>
      <div className="welcome-progress" aria-hidden="true"><span /></div>
    </main>
  </LazyMotion>;
}
