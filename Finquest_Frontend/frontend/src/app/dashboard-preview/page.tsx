"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Database, FileCheck2, ShieldCheck, Lock, ArrowRight, Feather } from "lucide-react";
import "@/styles/dashboard-redesign.css";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

export default function DashboardPreviewPage() {
  const [owlOpen, setOwlOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  return (
    <div className="competition-shell full-width-shell">
      {/* Main Workspace with Dungeon Arch Background */}
      <main id="main-content" className="competition-workspace">
        <div className="dashboard-desk-container">
          {/* Top Header with Authentic Victorian Crest */}
          <header className="desk-header-wrap">
            <Image
              src="/assets/gringotts-welcome-shield.svg"
              alt="Gringotts Bank Lion Shield"
              width={44}
              height={50}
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

          {/* Row 1: Upper Widgets (Pure CSS Bolted Plaque + 4K Pocket Watch) */}
          <section className="desk-upper-row" aria-label="Investigation Status Widgets">
            <div className="desk-plaque-card" title="Investigator Unit: RI TEAM2">
              <span className="desk-plaque-prefix">INVESTIGATOR UNIT //</span>
              <span className="desk-plaque-name">RI TEAM2</span>
            </div>

            <div className="desk-watch-card" title="Official Competition Timer">
              <div className="desk-watch-dial-wrap">
                <Image
                  src="/assets/pocket-watch-ultra-4k.png"
                  alt="Pocket Watch Dial"
                  width={52}
                  height={52}
                  priority
                  className="desk-watch-dial-img"
                />
              </div>
              <div className="desk-watch-timer-text">
                NO ACTIVE DEADLINE
              </div>
            </div>
          </section>

          {/* Row 2: Grand Mission & Vaults Panel — BOLTED BRONZE FRAME */}
          <section className="desk-mission-frame" aria-label="Grand Bolted Mission Panel">
            {/* Active Mission Interactive Subpanel */}
            <div className="desk-mission-info">
              <div className="desk-mission-header">
                <span className="desk-mission-kicker">ACTIVE MISSION</span>
                <span className="desk-mission-badge badge-awaiting">
                  Awaiting Release
                </span>
              </div>

              <h2 className="desk-mission-title">
                THE NEXT VAULT REMAINS SEALED
              </h2>

              <p className="desk-mission-desc">
                *Competition organizers have not released another investigation.
              </p>
            </div>

            {/* Vault Medallions Grid — Ultra 4K HD Medallions */}
            <div className="desk-vaults-grid" aria-label="Vault Progress Medallions">
              <Link
                href="/round-1"
                className="desk-vault-card interactive"
                title="Vault 01: The Cursed Ledger (Completed)"
              >
                <div className="desk-vault-medallion-wrap">
                  <Image
                    src="/assets/vault-medallion-01-ultra.png"
                    alt="Vault 01 Bronze Gear Medallion"
                    width={96}
                    height={96}
                    priority
                    className="desk-vault-medallion-img"
                  />
                </div>
                <strong className="desk-vault-number">Vault 01</strong>
                <span className="desk-vault-name">The Cursed Ledger</span>
                <span className="desk-vault-status completed">Completed</span>
              </Link>

              <Link
                href="/round-2"
                className="desk-vault-card interactive"
                title="Vault 02: The Dark Lord's Treasury (TEST) (Completed)"
              >
                <div className="desk-vault-medallion-wrap">
                  <Image
                    src="/assets/vault-medallion-02-ultra.png"
                    alt="Vault 02 Bronze Gear Medallion"
                    width={96}
                    height={96}
                    priority
                    className="desk-vault-medallion-img"
                  />
                </div>
                <strong className="desk-vault-number">Vault 02</strong>
                <span className="desk-vault-name">The Dark Lord&apos;s Treasury (TEST)</span>
                <span className="desk-vault-status completed">Completed</span>
              </Link>

              <div
                className="desk-vault-card"
                title="Vault 03: Sealed (Locked)"
              >
                <div className="desk-vault-medallion-wrap">
                  <Image
                    src="/assets/vault-medallion-03-ultra.png"
                    alt="Vault 03 Chained Iron Medallion"
                    width={96}
                    height={96}
                    priority
                    className="desk-vault-medallion-img"
                  />
                </div>
                <strong className="desk-vault-number">Vault 03</strong>
                <span className="desk-vault-name">Sealed</span>
                <span className="desk-vault-status locked">Locked</span>
              </div>
            </div>
          </section>

          {/* Row 3: Owl Dispatch + Submission Tracker */}
          <div className="desk-lower-grid">
            {/* Owl Dispatch Card — Pure CSS Parchment */}
            <div
              className="desk-owl-dispatch"
              onClick={() => setOwlOpen(true)}
              role="button"
              tabIndex={0}
              title="Read Owl Dispatch from Snape"
              aria-label="Read Owl Dispatch from Snape"
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setOwlOpen(true);
                }
              }}
            >
              <div className="desk-owl-seal" aria-hidden="true">
                <Image
                  src="/assets/gringotts-red-seal-4k.png"
                  alt="Gringotts Red Wax Seal"
                  width={56}
                  height={56}
                  priority
                  className="desk-owl-seal-img"
                />
              </div>

              <div>
                <div className="desk-owl-header">
                  <Feather className="desk-owl-feather-icon" aria-hidden="true" />
                  <span className="desk-owl-kicker">LATEST OFFICIAL MESSAGE</span>
                </div>
                <h3 className="desk-owl-title">OWL DISPATCH</h3>
                <div className="desk-owl-meta">
                  <span>Snape</span>
                  <span className="desk-owl-confidential">&bull; Confidential</span>
                </div>
                <h4 style={{ fontFamily: "Cinzel, Georgia, serif", fontSize: "13px", fontWeight: 700, color: "#241a0e", margin: "4px 0 2px" }}>
                  A PATTERN BENEATH THE TOTALS
                </h4>
                <p className="desk-owl-body">
                  Do not assume that every repeated transaction is accidental. Trace the parties and timing before drawing a conclusion.
                </p>
              </div>

              <span className="desk-owl-time">1 Oct 2026, 15:45</span>
            </div>
          </div>

          {/* Row 4: Intelligence Bulletin Scroll — Pure CSS */}
          <section className="desk-bulletin-scroll" aria-label="Official Intelligence Bulletin Scroll">
            <div className="desk-bulletin-top">
              <div className="desk-bulletin-brand">
                <span>GRINGOTTS</span>
              </div>
              <h3 className="desk-bulletin-title">INTELLIGENCE BULLETIN</h3>
              <span className="desk-bulletin-edition">Special investigation edition</span>
            </div>

            <div className="desk-bulletin-content">
              <div className="desk-bulletin-seal" aria-hidden="true">
                G
              </div>
              <div className="desk-bulletin-text">
                <strong className="desk-bulletin-headline">A PATTERN BENEATH THE TOTALS</strong>
                <span className="desk-bulletin-author">Snape &bull; 1 Nov 2008, 19:00</span>
                <p className="desk-bulletin-body">
                  Do not assume that every repeated transaction is accidental. Trace the parties and timing before drawing a conclusion.
                </p>
              </div>
            </div>
          </section>

          {/* Owl Dispatch Modal Dialog */}
          <Dialog open={owlOpen} onOpenChange={setOwlOpen}>
            <DialogContent className="dispatch-dialog">
              <span className="dispatch-dialog-meta">
                Snape &bull; 1 Oct 2026, 15:45
              </span>
              <DialogTitle>A PATTERN BENEATH THE TOTALS</DialogTitle>
              <DialogDescription>
                Do not assume that every repeated transaction is accidental. Trace the parties and timing before drawing a conclusion.
              </DialogDescription>
              <footer>Entered in the official Gringotts dispatch ledger</footer>
            </DialogContent>
          </Dialog>
        </div>
      </main>

      {/* Permanent Fixed Bottom-Left Investigator Unit Badge */}
      <aside className="desk-corner-team-badge" aria-label="Investigator Unit Badge">
        <button
          type="button"
          className="desk-corner-team-btn"
          onClick={() => setProfileOpen(true)}
          title="Investigator Unit: RI TEAM2"
          aria-label="Investigator Unit: RI TEAM2"
        >
          <span className="desk-corner-n-logo" aria-hidden="true">N</span>
          <span className="desk-corner-team-name">RI TEAM2</span>
        </button>
      </aside>

      {/* Investigator Unit Dossier Modal */}
      {profileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="desk-dossier-overlay"
          onClick={() => setProfileOpen(false)}
        >
          <div
            className="desk-dossier-parchment"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="desk-dossier-close-btn"
              onClick={() => setProfileOpen(false)}
              title="Close Dossier"
            >
              ✕
            </button>

            <div className="desk-dossier-crest-wrap">
              <Image
                src="/assets/gringotts-welcome-shield.svg"
                alt="Gringotts Lion Shield"
                width={70}
                height={80}
                priority
                className="desk-dossier-crest-img"
              />
            </div>

            <p className="desk-dossier-kicker">GRINGOTTS SPECIAL INVESTIGATIONS</p>
            <h2 className="desk-dossier-title">INVESTIGATOR UNIT DOSSIER</h2>

            <div className="desk-dossier-team-box">
              <span className="desk-dossier-team-label">REGISTERED UNIT</span>
              <span className="desk-dossier-team-name">RI TEAM2</span>
              <span className="desk-dossier-status-pill">✓ ACTIVE CLEARANCE</span>
            </div>

            <div className="desk-dossier-actions">
              <Link
                href="/login"
                className="desk-dossier-signout-btn"
                style={{ textDecoration: "none" }}
              >
                SIGN OUT OF UNIT
              </Link>
              <button
                type="button"
                className="desk-dossier-return-btn"
                onClick={() => setProfileOpen(false)}
              >
                RETURN TO INVESTIGATION
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
