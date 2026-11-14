"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import type { RoundSummary } from "@/types/api";

function vaultState(round: RoundSummary) {
  if (["locked", "upcoming"].includes(round.state)) return "locked";
  if (["completed", "closed"].includes(round.state)) return "completed";
  return "active";
}

export function VaultMission({
  activeRound,
  rounds,
}: {
  activeRound?: RoundSummary;
  rounds: RoundSummary[];
}) {
  const ordered = [...rounds].sort((a, b) => a.sequence - b.sequence).slice(0, 3);

  // Fallback defaults matching the reference image exactly with ultra 4K HD assets
  const defaultVaults = [
    {
      sequence: 1,
      title: "The Cursed Ledger",
      status: "completed",
      href: "/round-1",
      img: "/assets/vault-medallion-01-ultra.png",
      alt: "Vault 01 Bronze Gear Medallion",
    },
    {
      sequence: 2,
      title: "The Dark Lord's Treasury (TEST)",
      status: "completed",
      href: "/round-2",
      img: "/assets/vault-medallion-02-ultra.png",
      alt: "Vault 02 Bronze Gear Medallion",
    },
    {
      sequence: 3,
      title: "Sealed",
      status: "locked",
      href: undefined,
      img: "/assets/vault-medallion-03-ultra.png",
      alt: "Vault 03 Chained Iron Medallion",
    },
  ];

  const roundNum = activeRound?.sequence ?? 1;
  const isAwaiting = !activeRound || activeRound.state !== "active";
  const missionTitle = isAwaiting ? "THE NEXT VAULT REMAINS SEALED" : (activeRound.title ? activeRound.title.toUpperCase() : `VAULT 0${roundNum}`);
  const missionDesc = isAwaiting
    ? "*Competition organizers have not released another investigation."
    : (activeRound.objective ?? "Analyze the ledger and file your findings.");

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
            {isAwaiting ? "Awaiting Release" : "ACTIVE"}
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
            href={`/rounds/${activeRound?.id}/cinematic`}
            aria-label={`Enter Round ${roundNum}`}
          >
            <span>ENTER ROUND {roundNum}</span>
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        ) : null}
      </div>

      {/* Right: The 3 Vault Medallions (Touchable!) */}
      <div className="desk-vaults-grid" aria-label="Vault Progress Medallions">
        {defaultVaults.map((vault) => {
          const roundData = ordered.find((r) => r.sequence === vault.sequence);
          const state = roundData ? vaultState(roundData) : vault.status;
          const displayTitle = state === "locked" ? "Sealed" : (roundData?.title ?? vault.title);
          const isInteractive = Boolean(vault.href) && state !== "locked";

          const content = (
            <>
              <div className="desk-vault-medallion-wrap">
                <Image
                  src={vault.img}
                  alt={vault.alt}
                  width={96}
                  height={96}
                  priority
                  className="desk-vault-medallion-img"
                />
              </div>
              <strong className="desk-vault-number">
                Vault {String(vault.sequence).padStart(2, "0")}
              </strong>
              <span className="desk-vault-name">{displayTitle}</span>
              <span className={`desk-vault-status ${state}`}>
                {state.charAt(0).toUpperCase() + state.slice(1)}
              </span>
            </>
          );

          if (isInteractive && vault.href) {
            return (
              <Link
                key={vault.sequence}
                href={vault.href}
                className="desk-vault-card interactive"
                title={`Enter Vault ${vault.sequence}: ${displayTitle}`}
              >
                {content}
              </Link>
            );
          }

          return (
            <div key={vault.sequence} className="desk-vault-card">
              {content}
            </div>
          );
        })}
      </div>
    </section>
  );
}
