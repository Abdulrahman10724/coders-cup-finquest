"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ArrowRight, Building2, ShieldCheck } from "lucide-react";
import { useCompetition } from "@/features/competition/competition-provider";
import "@/styles/welcome-redesign.css";

const WELCOME_DURATION_MS = 3_500;
const DEADLINE_KEY = "finquest-welcome-deadline";

export function WelcomeTransition() {
  const router = useRouter();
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

    const savedDeadline = Number(stored);
    const deadline =
      Number.isFinite(savedDeadline) && savedDeadline > Date.now()
        ? savedDeadline
        : Date.now() + WELCOME_DURATION_MS;
    sessionStorage.setItem(DEADLINE_KEY, String(deadline));
    const timer = window.setTimeout(finish, Math.max(0, deadline - Date.now()));
    return () => window.clearTimeout(timer);
  }, [finish, router]);

  const teamName = me?.team?.name ? me.team.name.toUpperCase() : "INVESTIGATION UNIT";

  return (
    <main id="main-content" className="welcome-transition-redesign">
      {/* Real vault background */}
      <div
        className="welcome-vault-bg"
        style={{
          backgroundImage: `
            radial-gradient(circle at 50% 40%, rgba(9, 13, 20, 0.45) 0%, rgba(7, 10, 16, 0.88) 75%, #05080e 100%),
            url('/assets/login-vault-bg.jpg')
          `,
        }}
        aria-hidden="true"
      />

      {/* Top Header */}
      <header className="welcome-topbar">
        <div className="welcome-topbar-brand">
          <Building2 className="welcome-topbar-icon" aria-hidden="true" />
          <span>GRINGOTTS SPECIAL INVESTIGATIONS</span>
        </div>
      </header>

      {/* Central Announcement Card */}
      <section className="welcome-announcement-card" aria-label="Investigation Welcome">
        <div className="welcome-seal-container">
          <Image
            src="/assets/gringotts-lion-crest-hd.png"
            alt="Gringotts Bank Lion Crest"
            width={72}
            height={76}
            priority
            className="welcome-seal-img"
            style={{ objectFit: "contain", filter: "drop-shadow(0 4px 10px rgba(0,0,0,0.5))" }}
          />
        </div>

        <div className="welcome-badge">
          <ShieldCheck className="welcome-badge-icon" aria-hidden="true" />
          <span>APPOINTMENT CONFIRMED FOR {teamName}</span>
        </div>

        <h1 className="welcome-title">Welcome to Gringotts Bank</h1>

        <p className="welcome-lead">
          Your credentials have been verified in the central ledger. Your unit is authorized
          to access the inner vaults and investigate financial discrepancies.
        </p>

        <p className="welcome-subtext">
          The vaults hold their secrets. Your investigation begins now.
        </p>

        {/* Immediate touchable button to enter Investigation Desk */}
        <div className="welcome-actions">
          <button
            type="button"
            className="welcome-enter-btn"
            onClick={finish}
            aria-label="Skip introduction"
            autoFocus
          >
            <span>Proceed to Investigation Desk</span>
            <ArrowRight className="welcome-btn-arrow" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Bottom auto-progress bar */}
      <div className="welcome-progress-track" aria-hidden="true">
        <div className="welcome-progress-fill" />
      </div>
    </main>
  );
}
