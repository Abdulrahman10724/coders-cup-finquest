"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ArrowRight, Building2, ShieldCheck } from "lucide-react";
import { useCompetition } from "@/features/competition/competition-provider";
import { CandleLight } from "@/components/entry/CandleLight";
import { GoldDust } from "@/components/entry/GoldDust";
import { VaultDoor } from "@/components/entry/VaultDoor";
import { useLowMotion } from "@/components/entry/useLowMotion";
import "@/styles/welcome-redesign.css";

const WELCOME_DURATION_MS = 3_500;
const DEADLINE_KEY = "finquest-welcome-deadline";
/** The medallion "clicks" and the screen fades just before finish() runs. */
const CLOSING_LEAD_MS = 320;
const RING_TICKS = 48;

export function WelcomeTransition() {
  const router = useRouter();
  const completed = useRef(false);
  const rootRef = useRef<HTMLElement | null>(null);
  const { me } = useCompetition();
  const low = useLowMotion();
  const [door, setDoor] = useState<"closed" | "opening" | "gone">("closed");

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
    const remaining = Math.max(0, deadline - Date.now());
    // The lock-dial ring / progress bar fills over exactly the remaining time.
    rootRef.current?.style.setProperty("--welcome-remaining", `${remaining}ms`);
    const closing = window.setTimeout(() => {
      if (rootRef.current) rootRef.current.dataset.closing = "true";
    }, Math.max(0, remaining - CLOSING_LEAD_MS));
    const timer = window.setTimeout(finish, remaining);
    return () => {
      window.clearTimeout(closing);
      window.clearTimeout(timer);
    };
  }, [finish, router]);

  // Arrive inside the vault: the door starts closed and swings open.
  useEffect(() => {
    const start = window.setTimeout(() => setDoor("opening"), 30);
    return () => window.clearTimeout(start);
  }, []);

  // Enter or Space anywhere skips (the focused button already handles its own keys).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Enter" || event.key === " ") finish();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [finish]);

  const teamName = me?.team?.name ? me.team.name.toUpperCase() : "INVESTIGATION UNIT";

  return (
    <main
      id="main-content"
      ref={rootRef}
      className="welcome-transition-redesign"
      data-low={low ? "true" : "false"}
      onClick={finish}
    >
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
      <GoldDust count={10} />
      <CandleLight intensity={0.55} />

      {/* Top Header */}
      <header className="welcome-topbar">
        <div className="welcome-topbar-brand">
          <Building2 className="welcome-topbar-icon" aria-hidden="true" />
          <span>GRINGOTTS SPECIAL INVESTIGATIONS</span>
        </div>
      </header>

      {/* Central Announcement Card */}
      <section className="welcome-announcement-card" aria-label="Investigation Welcome">
        <div className="welcome-seal-container" aria-hidden="true">
          {/* Lock-dial ring: ticks light up around the medallion over the remaining time */}
          {!low ? (
            <span className="welcome-dial-ring">
              {Array.from({ length: RING_TICKS }, (_, index) => (
                <span
                  key={index}
                  className="welcome-dial-tick"
                  style={{
                    transform: `rotate(${(index * 360) / RING_TICKS}deg)`,
                    animationDelay: `calc(var(--welcome-remaining, 3500ms) * ${(index / RING_TICKS).toFixed(4)})`,
                  }}
                />
              ))}
            </span>
          ) : null}
          <span className="welcome-medallion">
            <Image
              src="/assets/vault-medallion-01-ultra.png"
              alt="Gringotts Bank Lion Medallion"
              width={96}
              height={96}
              priority
              className="welcome-seal-img"
            />
            <span className="welcome-medallion-flash" />
          </span>
        </div>

        <div className="welcome-badge">
          <ShieldCheck className="welcome-badge-icon" aria-hidden="true" />
          <span className="sr-only">APPOINTMENT CONFIRMED FOR {teamName}</span>
          <span aria-hidden="true">
            APPOINTMENT CONFIRMED FOR{" "}
            <span className="welcome-team-name">
              {teamName.split("").map((char, index) => (
                <span key={index} className="welcome-team-char" style={{ animationDelay: `${1150 + index * 45}ms` }}>
                  {char}
                </span>
              ))}
            </span>
          </span>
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
            onClick={(event) => {
              event.stopPropagation();
              finish();
            }}
            aria-label="Skip introduction"
            autoFocus
          >
            <span>Proceed to Investigation Desk</span>
            <ArrowRight className="welcome-btn-arrow" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Low-motion: simple progress bar over the same remaining time */}
      {low ? (
        <div className="welcome-progress-track" aria-hidden="true">
          <div className="welcome-progress-fill" />
        </div>
      ) : null}

      {door !== "gone" ? (
        <VaultDoor open={door === "opening"} onDone={() => setDoor("gone")} />
      ) : null}
    </main>
  );
}
