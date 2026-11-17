"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import type { RoundSummary } from "@/types/api";

function getVaultState(
  vaultSeq: number,
  roundData?: RoundSummary,
  activeRound?: RoundSummary,
  currentAllowedRound?: number,
  r1CompletedLocal = false,
  round3Complete = false,
): "locked" | "active" | "completed" {
  // A team plays only its current round: earlier rounds are completed and sealed,
  // later rounds stay locked. The server enforces the same rule on every route.
  if (currentAllowedRound !== undefined) {
    if (vaultSeq < currentAllowedRound) return "completed";
    if (vaultSeq > currentAllowedRound) return "locked";
    // Round 3 has no next round: it is completed once its treasury statement is sealed.
    if (vaultSeq === 3 && currentAllowedRound === 3 && round3Complete) return "completed";
    // The current round is always enterable, even when the clock has run out: the
    // round page shows the time-up state. It is "completed" only once the server
    // moves the team to the next round.
    return "active";
  }
  // Without the server's answer, fall back to local hints (never used when it is known).
  if (vaultSeq === 1 && r1CompletedLocal) return "completed";
  if (vaultSeq === 1 && roundData?.ends_at && new Date(roundData.ends_at).getTime() <= Date.now()) return "completed";
  if (roundData) {
    if (["locked", "upcoming"].includes(roundData.state)) return "locked";
    if (["completed", "closed"].includes(roundData.state)) return "completed";
    return "active";
  }
  if (!activeRound) return "locked";
  const activeSeq = activeRound.sequence ?? 1;
  if (vaultSeq < activeSeq) return "completed";
  if (vaultSeq === activeSeq) return "active";
  return "locked";
}

export function VaultMission({
  activeRound,
  rounds,
  currentAllowedRound,
  round3Complete = false,
}: {
  activeRound?: RoundSummary;
  rounds: RoundSummary[];
  /** Kept for callers; the server always enforces the round order now. */
  progressionEnforced?: boolean;
  currentAllowedRound?: number;
  /** From the server: the team sealed Round 3 (final statement or time-up). */
  round3Complete?: boolean;
}) {
  const [r1CompletedLocal, setR1CompletedLocal] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem("finquest_r1_completed_badge") === "true") {
        setR1CompletedLocal(true);
      }
    } catch {
      // ignore
    }
  }, []);

  const ordered = [...rounds].sort((a, b) => a.sequence - b.sequence).slice(0, 3);

  // Dynamic vault medallion configuration:
  // - When locked: shows chained iron padlock medallion (/assets/vault-medallion-03-ultra.png)
  // - When active or completed: shows bronze gear medallion with emerald wax seal
  const defaultVaults = [
    {
      sequence: 1,
      title: "The Cursed Ledger",
      href: "/round-1",
      unlockedImg: "/assets/vault-medallion-01-ultra.png",
      unlockedAlt: "Vault 01 Bronze Gear Medallion",
    },
    {
      sequence: 2,
      title: "Lending Challenge",
      href: "/round-2",
      unlockedImg: "/assets/vault-medallion-02-ultra.png",
      unlockedAlt: "Vault 02 Bronze Gear Medallion",
    },
    {
      sequence: 3,
      title: "The Living Vault",
      href: "/round-3",
      unlockedImg: "/assets/vault-medallion-01-ultra.png",
      unlockedAlt: "Vault 03 Bronze Gear Medallion",
    },
  ];

  const roundNum = activeRound?.sequence ?? 1;
  const r1RoundData = ordered.find((r) => r.sequence === 1);
  const r1State = getVaultState(1, r1RoundData, activeRound, currentAllowedRound, r1CompletedLocal, round3Complete);
  const isR1Completed = r1State === "completed";
  const isCompetitionComplete = currentAllowedRound === 3 && round3Complete;
  // The current round's own "completed" state: Round 1 sealed, or Round 3 sealed.
  const completedRound = roundNum === 1 && isR1Completed ? 1 : isCompetitionComplete ? 3 : null;
  // Awaiting only when the organizers have not released the round. A round whose clock
  // ran out stays enterable: the round page shows the time-up state.
  const isAwaiting =
    !activeRound || ["locked", "upcoming"].includes(activeRound.state) || completedRound !== null;
  const missionTitle = completedRound === 1
    ? "ROUND 1 AUDIT COMPLETED & SEALED"
    : completedRound === 3
    ? "ROUND 3 COMPLETED & SEALED"
    : isAwaiting
    ? "THE NEXT VAULT REMAINS SEALED"
    : (activeRound.title ? activeRound.title.toUpperCase() : `VAULT 0${roundNum}`);
  const missionDesc = completedRound === 1
    ? "Your Round 1 forensic findings have been permanently recorded and sealed in the Gringotts vaults."
    : completedRound === 3
    ? "Your final treasury statement is sealed. All three vaults are complete."
    : isAwaiting
    ? "*Competition organizers have not released another investigation."
    : (activeRound.objective ?? "Analyze the ledger and file your findings.");
  const missionHref = roundNum === 1 ? "/round-1" : roundNum === 2 ? "/round-2" : "/round-3";

  const handleEnterRound = (seq: number) => {
    try {
      if (seq === 1) {
        sessionStorage.removeItem("finquest_r1_cinematic_seen_r1");
        if (activeRound?.id) {
          sessionStorage.removeItem(`finquest_r1_cinematic_seen_${activeRound.id}`);
        }
      }
    } catch {
      // ignore
    }
  };

  return (
    <section className="desk-mission-frame" aria-labelledby="active-mission-title">
      {/* Left: Active Mission Summary */}
      <div className="desk-mission-info">
        <div className="desk-mission-header">
          <span className="desk-mission-kicker">ACTIVE MISSION</span>
          <span
            className={`desk-mission-badge ${
              !isAwaiting ? "badge-active" : "badge-awaiting"
            }`}
          >
            {completedRound !== null ? "COMPLETED ✓" : isAwaiting ? "Awaiting Release" : "ACTIVE"}
          </span>
        </div>

        <h2
          id="active-mission-title"
          className="desk-mission-title"
          aria-label={activeRound?.title ?? missionTitle}
        >
          {missionTitle}
        </h2>

        <p className="desk-mission-desc">
          {missionDesc}
        </p>

        {!isAwaiting ? (
          <Link
            className="desk-mission-action"
            href={missionHref}
            onClick={() => handleEnterRound(roundNum)}
            aria-label={`Enter Round ${roundNum}`}
          >
            <span>ENTER ROUND {roundNum}</span>
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        ) : completedRound !== null ? (
          <div
            className="desk-mission-action"
            style={{ cursor: "default", opacity: 0.95, gap: "6px" }}
            aria-label={`Round ${completedRound} Completed`}
          >
            <CheckCircle2 size={15} aria-hidden="true" />
            <span>ROUND {completedRound} COMPLETED</span>
          </div>
        ) : null}
      </div>

      {/* Right: The 3 Vault Medallions (Dynamic: Chained lock when locked, Bronze gear when unlocked) */}
      <div className="desk-vaults-grid" aria-label="Vault Progress Medallions">
        {defaultVaults.map((vault) => {
          const roundData = ordered.find((r) => r.sequence === vault.sequence);
          const state = getVaultState(vault.sequence, roundData, activeRound, currentAllowedRound, r1CompletedLocal, round3Complete);
          const isCompleted = state === "completed";
          // Only the current round can be entered; every other vault is chained shut.
          const isLocked = state !== "active";
          const displayTitle = state === "locked" ? "Sealed Vault" : (roundData?.title ?? vault.title);
          const isInteractive = Boolean(vault.href) && !isLocked;

          // DYNAMIC MEDALLION:
          // When locked: shows chained iron padlock medallion (/assets/vault-medallion-03-ultra.png)
          // When unlocked (active or completed): shows the bronze gear medallion with emerald wax seal like Round 1
          const medallionSrc = isLocked
            ? "/assets/vault-medallion-03-ultra.png"
            : vault.unlockedImg;
          const medallionAlt = isLocked
            ? `Vault 0${vault.sequence} Sealed Under Heavy Chained Lock`
            : vault.unlockedAlt;

          const content = (
            <>
              <div className={`desk-vault-medallion-wrap ${isLocked ? "chained-lock" : "unlocked"}`} style={{ position: "relative" }} data-testid={`vault-medallion-${vault.sequence}`}>
                <Image
                  src={medallionSrc}
                  alt={medallionAlt}
                  width={96}
                  height={96}
                  priority
                  className={`desk-vault-medallion-img ${isLocked ? "medallion-chained" : "medallion-unlocked"}`}
                />
                {state === "completed" ? (
                  <span
                    title="Completed & Sealed"
                    style={{
                      position: "absolute",
                      bottom: "2px",
                      right: "2px",
                      background: "linear-gradient(135deg, #10b981, #047857)",
                      color: "#ffffff",
                      borderRadius: "999px",
                      width: "26px",
                      height: "26px",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      border: "2px solid #f8cf6a",
                      boxShadow: "0 2px 8px rgba(0,0,0,0.65)",
                    }}
                  >
                    <CheckCircle2 size={15} />
                  </span>
                ) : null}
              </div>
              <strong className="desk-vault-number">
                Vault {String(vault.sequence).padStart(2, "0")}
              </strong>
              <span className="desk-vault-name">{displayTitle}</span>
              <span className={`desk-vault-status ${state}`}>
                {isCompleted ? "✓ Completed · Sealed" : isLocked ? "Sealed" : "Active"}
              </span>
            </>
          );

          if (isInteractive && vault.href) {
            return (
              <Link
                key={vault.sequence}
                href={vault.href}
                onClick={() => handleEnterRound(vault.sequence)}
                className="desk-vault-card interactive"
                title={`Enter Vault ${vault.sequence}: ${displayTitle}`}
              >
                {content}
              </Link>
            );
          }

          return (
            <div
              key={vault.sequence}
              className={`desk-vault-card locked${isCompleted ? " completed" : ""}`}
              aria-disabled="true"
              title={
                isCompleted
                  ? `Vault 0${vault.sequence} is completed and permanently sealed`
                  : `Vault 0${vault.sequence} opens after you complete your current round`
              }
            >
              {content}
            </div>
          );
        })}
      </div>
    </section>
  );
}
