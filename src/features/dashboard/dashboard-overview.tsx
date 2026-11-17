"use client";

import Image from "next/image";
import { ShieldCheck } from "lucide-react";
import { useCompetition } from "@/features/competition/competition-provider";
import { VaultMission } from "./vault-mission";
import { OwlDispatch } from "./owl-dispatch";
import { IntelligenceBulletin } from "./intelligence-bulletin";
import { OfficialCountdown } from "./official-countdown";

export function DashboardOverview() {
  const { me, activeRound, rounds, messages, refreshMessages, roundAccess } = useCompetition();

  const displayMessage = messages[0];

  return (
    <div className="dashboard-desk-container">
      {/* Top Header with Authentic Victorian Crest */}
      <header className="desk-header-wrap">
        <Image
          src="/assets/vault-medallion-01-ultra.png"
          alt="Gringotts Bank Emblem"
          width={44}
          height={44}
          priority
          className="desk-header-crest-top"
        />
        <span className="desk-header-kicker">GRINGOTTS SPECIAL INVESTIGATIONS</span>
        <div className="desk-header-main-row">
          <div className="desk-header-title-wrap">
            <ShieldCheck className="desk-header-crest-icon" aria-hidden="true" />
            <h1 className="desk-header-title">INVESTIGATION DESK</h1>
          </div>
          <span className="desk-header-subtitle">
            Authoritative competition status from the Gringotts ledger
          </span>
        </div>
      </header>

      {/* Row 1: Upper Widgets — PURE CSS Bolted Plaque + 4K Pocket Watch */}
      <section className="desk-upper-row" aria-label="Investigation Status Widgets">
        <div
          className="desk-plaque-card"
          title={`Investigator Unit: ${me.team.name}`}
          style={{ cursor: "default", textAlign: "left" }}
        >
          <span className="desk-plaque-prefix">INVESTIGATOR UNIT //</span>
          <span className="desk-plaque-name">{me.team.name}</span>
        </div>
        <OfficialCountdown end={activeRound?.ends_at} serverTime={me.server_time} />
      </section>

      {/* Row 2: Grand Mission & Vaults Panel — BOLTED BRONZE FRAME */}
      <VaultMission
        activeRound={activeRound}
        rounds={rounds}
        progressionEnforced={roundAccess?.progression_enforced ?? true}
        currentAllowedRound={roundAccess?.current_allowed_round}
        round3Complete={roundAccess?.round3_complete ?? false}
      />

      {/* Row 3: Owl Dispatch */}
      <div className="desk-lower-grid">
        <OwlDispatch message={displayMessage} refresh={refreshMessages} />
      </div>

      {/* Row 4: Intelligence Bulletin Scroll — Pure CSS */}
      <IntelligenceBulletin message={displayMessage} />
    </div>
  );
}
