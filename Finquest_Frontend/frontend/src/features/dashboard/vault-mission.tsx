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
  progressionEnforced = true,
  currentAllowedRound?: number,
  r1CompletedLocal = false,
): "locked" | "active" | "completed" {
  if (vaultSeq === 1 && r1CompletedLocal) {
    return "completed";
  }
  if (vaultSeq === 1 && roundData && roundData.ends_at && new Date(roundData.ends_at).getTime() <= Date.now()) {
    return "completed";
  }
  // Same rule as competition-shell: when ROUND_ACCESS_TEST_MODE turns progression off,
  // every round route is enterable (completed/closed still show as completed).
  if (!progressionEnforced) {
    if (roundData && ["completed", "closed"].includes(roundData.state)) return "completed";
    return "active";
  }
  // Team progression: a round this team has already completed (e.g. a sealed
  // Round 2 contract) shows as completed, and the next round becomes active.
  if (currentAllowedRound !== undefined) {
    if (vaultSeq < currentAllowedRound) return "completed";
    if (vaultSeq > currentAllowedRound) return "locked";
    if (roundData && ["completed", "closed"].includes(roundData.state)) return "completed";
    return "active";
  }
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
  progressionEnforced = true,
  currentAllowedRound,
}: {
  activeRound?: RoundSummary;
  rounds: RoundSummary[];
  progressionEnforced?: boolean;
  currentAllowedRound?: number;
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
  const r1State = getVaultState(1, r1RoundData, activeRound, progressionEnforced, currentAllowedRound, r1CompletedLocal);
  const isR1Completed = r1State === "completed";
  const isAwaiting = !activeRound || activeRound.state !== "active" || (roundNum === 1 && isR1Completed);
  const missionTitle = (roundNum === 1 && isR1Completed)
    ? "ROUND 1 AUDIT COMPLETED & SEALED"
    : isAwaiting
    ? "THE NEXT VAULT REMAINS SEALED"
    : (activeRound.title ? activeRound.title.toUpperCase() : `VAULT 0${roundNum}`);
  const missionDesc = (roundNum === 1 && isR1Completed)
    ? "Your Round 1 forensic findings have been permanently recorded and sealed in the Gringotts vaults."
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
            {roundNum === 1 && isR1Completed ? "COMPLETED ✓" : isAwaiting ? "Awaiting Release" : "ACTIVE"}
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
        ) : roundNum === 1 && isR1Completed ? (
          <div
            className="desk-mission-action"
            style={{ cursor: "default", opacity: 0.95, gap: "6px" }}
            aria-label="Round 1 Completed"
          >
            <CheckCircle2 size={15} aria-hidden="true" />
            <span>ROUND 1 COMPLETED</span>
          </div>
        ) : null}
      </div>

      {/* Right: The 3 Vault Medallions (Dynamic: Chained lock when locked, Bronze gear when unlocked) */}
      <div className="desk-vaults-grid" aria-label="Vault Progress Medallions">
        {defaultVaults.map((vault) => {
          const roundData = ordered.find((r) => r.sequence === vault.sequence);
          const state = getVaultState(vault.sequence, roundData, activeRound, progressionEnforced, currentAllowedRound, r1CompletedLocal);
          const isLocked = state === "locked";
          const isCompletedR1 = vault.sequence === 1 && state === "completed";
          const displayTitle = isLocked ? "Sealed Vault" : (roundData?.title ?? vault.title);
          const isInteractive = Boolean(vault.href) && !isLocked && !isCompletedR1;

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
              <div className={`desk-vault-medallion-wrap ${isLocked ? "chained-lock" : "unlocked"}`} style={{ position: "relative" }}>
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
                {isLocked ? "Sealed" : state === "completed" ? "✓ Completed" : state.charAt(0).toUpperCase() + state.slice(1)}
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
              className={`desk-vault-card ${isCompletedR1 ? "completed" : "locked"}`}
              title={
                isCompletedR1
                  ? "Vault 01 audit is completed and permanently sealed"
                  : `Vault 0${vault.sequence} is currently locked by the competition organizer`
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
