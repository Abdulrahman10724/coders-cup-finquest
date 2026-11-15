"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { LogOut, ShieldCheck, User } from "lucide-react";
import { useCompetition } from "@/features/competition/competition-provider";
import { createClient } from "@/lib/supabase/client";
import { VaultMission } from "./vault-mission";
import { OwlDispatch } from "./owl-dispatch";
import { SubmissionTracker } from "./submission-tracker";
import { IntelligenceBulletin } from "./intelligence-bulletin";
import { OfficialCountdown } from "./official-countdown";

export function DashboardOverview() {
  const router = useRouter();
  const { me, activeRound, rounds, messages, refreshMessages, roundAccess } = useCompetition();
  const [profileOpen, setProfileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const displayMessage = messages[0];

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await createClient().auth.signOut({ scope: "local" });
    } catch {
      // ignore
    }
    router.replace("/login");
    router.refresh();
  };

  return (
    <div className="dashboard-desk-container">
      {/* Top Header with Authentic Victorian Crest */}
      <header className="desk-header-wrap">
        <Image
          src="/assets/gringotts-lion-crest-hd.png"
          alt="Gringotts Bank Lion Crest"
          width={54}
          height={58}
          priority
          className="desk-header-crest-top"
          style={{ objectFit: "contain", filter: "drop-shadow(0 4px 10px rgba(0, 0, 0, 0.75))" }}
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
        <button
          type="button"
          className="desk-plaque-card"
          onClick={() => setProfileOpen(true)}
          title={`Click to view investigator dossier: ${me.team.name}`}
          style={{ cursor: "pointer", textAlign: "left" }}
        >
          <span className="desk-plaque-prefix">INVESTIGATOR UNIT //</span>
          <span className="desk-plaque-name">{me.team.name}</span>
        </button>
        <OfficialCountdown end={activeRound?.ends_at} serverTime={me.server_time} />
      </section>

      {/* Row 2: Grand Mission & Vaults Panel — BOLTED BRONZE FRAME */}
      <VaultMission
        activeRound={activeRound}
        rounds={rounds}
        progressionEnforced={roundAccess?.progression_enforced ?? true}
      />

      {/* Row 3: Owl Dispatch + Submission Tracker */}
      <div className="desk-lower-grid">
        <OwlDispatch message={displayMessage} refresh={refreshMessages} />
        <SubmissionTracker activeRound={activeRound} />
      </div>

      {/* Row 4: Intelligence Bulletin Scroll — Pure CSS */}
      <IntelligenceBulletin message={displayMessage} />

      {/* Investigator Unit Dossier Modal (Parchment background matching questions) */}
      {profileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(3, 5, 8, 0.85)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: "1rem",
          }}
          onClick={() => setProfileOpen(false)}
        >
          <div
            style={{
              width: "100%",
              maxWidth: "460px",
              textAlign: "center",
              padding: "2.2rem 2.4rem",
              background: "linear-gradient(180deg, #f7ecd5 0%, #ecd9b7 100%)",
              border: "3px solid #8b6538",
              borderRadius: "4px",
              boxShadow: "0 24px 60px rgba(0,0,0,0.9), inset 0 0 30px rgba(139, 101, 56, 0.22)",
              position: "relative",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setProfileOpen(false)}
              style={{
                position: "absolute",
                top: "14px",
                right: "16px",
                background: "transparent",
                border: "none",
                color: "#5c3d18",
                cursor: "pointer",
                fontSize: "1.2rem",
                fontWeight: 700,
              }}
              title="Close"
            >
              ✕
            </button>

            <div style={{ display: "flex", justifyContent: "center", marginBottom: "0.75rem" }}>
              <Image
                src="/assets/gringotts-lion-crest-hd.png"
                alt="Gringotts Lion Crest"
                width={64}
                height={68}
                priority
                style={{ objectFit: "contain", filter: "drop-shadow(0 3px 6px rgba(0,0,0,0.4))" }}
              />
            </div>

            <div
              style={{
                fontFamily: "var(--font-mono, monospace)",
                fontSize: "0.74rem",
                color: "#6b4920",
                fontWeight: 700,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
              }}
            >
              Gringotts Special Investigations
            </div>

            <h3
              style={{
                fontFamily: "var(--font-display, 'Cinzel', serif)",
                fontSize: "1.55rem",
                fontWeight: 700,
                color: "#24180c",
                margin: "0.35rem 0 0.5rem",
              }}
            >
              INVESTIGATOR UNIT
            </h3>

            <div
              style={{
                fontFamily: "var(--font-display, 'Cinzel', serif)",
                fontSize: "1.25rem",
                fontWeight: 700,
                color: "#7e5318",
                background: "rgba(255, 255, 255, 0.55)",
                border: "1.5px solid #b8862a",
                borderRadius: "4px",
                padding: "0.6rem 1rem",
                margin: "0.75rem 0 1rem",
                letterSpacing: "0.06em",
                textTransform: "uppercase",
              }}
            >
              {me.team.name}
            </div>

            <p
              style={{
                fontFamily: "var(--font-serif, Georgia, serif)",
                fontStyle: "italic",
                fontSize: "0.95rem",
                color: "#4a3520",
                lineHeight: 1.45,
                margin: "0 0 1.5rem",
              }}
            >
              Active forensic unit authenticated in the Gringotts Central Ledger.
              Evidence, dossier drafts, and telemetry are isolated to this unit.
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  width: "100%",
                  padding: "10px 18px",
                  background: "linear-gradient(180deg, #8a2424 0%, #5e1414 100%)",
                  border: "1px solid #b93b3b",
                  borderRadius: "4px",
                  color: "#fff3f3",
                  fontFamily: "var(--font-display, 'Cinzel', serif)",
                  fontSize: "0.88rem",
                  fontWeight: 700,
                  letterSpacing: "0.08em",
                  cursor: "pointer",
                  boxShadow: "0 3px 10px rgba(0,0,0,0.35)",
                }}
              >
                <LogOut size={15} />
                <span>{signingOut ? "SIGNING OUT..." : "SIGN OUT OF UNIT"}</span>
              </button>

              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                style={{
                  width: "100%",
                  padding: "8px 16px",
                  fontSize: "0.85rem",
                  textAlign: "center",
                  background: "rgba(0,0,0,0.06)",
                  border: "1px solid #a88457",
                  borderRadius: "4px",
                  color: "#3a2612",
                  cursor: "pointer",
                  fontFamily: "var(--font-display, 'Cinzel', serif)",
                  fontWeight: 600,
                }}
              >
                Return to Desk
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
