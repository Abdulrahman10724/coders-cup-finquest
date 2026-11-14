"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Database, FileCheck2, ShieldCheck, Lock, ArrowRight, Feather } from "lucide-react";
import "@/styles/dashboard-redesign.css";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

export default function DashboardPreviewPage() {
  const [owlOpen, setOwlOpen] = useState(false);

  return (
    <div className="competition-shell">
      {/* Gothic Bolted Brass Sidebar */}
      <aside className="desk-sidebar-bolted">
        <div>
          <Link className="desk-sidebar-brand" href="/dashboard-preview">
            <span className="desk-sidebar-title">FINQUEST:</span>
            <span className="desk-sidebar-subtitle">THE GRINGOTTS CHRONICLES</span>
          </Link>

          <nav className="desk-sidebar-nav" aria-label="Competition navigation">
            <Link href="/round-1" className="desk-sidebar-link active">
              <span className="desk-sidebar-dot" aria-hidden="true" />
              <span>Round 1</span>
            </Link>
            <Link href="/datasets" className="desk-sidebar-link">
              <Database size={15} aria-hidden="true" />
              <span>Dataset Explorer</span>
            </Link>
            <Link href="/submissions" className="desk-sidebar-link">
              <FileCheck2 size={15} aria-hidden="true" />
              <span>Submissions</span>
            </Link>
          </nav>
        </div>

        <div className="desk-sidebar-footer">
          <Image
            src="/assets/gringotts-lion-crest-hd.png"
            alt="Gringotts Lion Crest"
            width={38}
            height={42}
            className="desk-sidebar-crest-img"
          />
          <button
            type="button"
            className="desk-sidebar-compass-btn"
            title="Investigation Compass"
            aria-label="Investigation Compass"
          >
            N
          </button>
        </div>
      </aside>

      {/* Main Workspace with Dungeon Arch Background */}
      <main id="main-content" className="competition-workspace">
        <div className="dashboard-desk-container">
          {/* Top Header with Authentic Victorian Crest */}
          <header className="desk-header-wrap">
            <Image
              src="/assets/gringotts-top-crest-ultra.png"
              alt="Gringotts Victorian Filigree Crest"
              width={86}
              height={40}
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

            {/* Submission Tracker Card — Pure CSS Iron */}
            <div className="desk-tracker-card">
              <div className="desk-tracker-header">
                <span className="desk-tracker-kicker">OFFICIAL FILING STATE</span>
                <h3 className="desk-tracker-title">SUBMISSION TRACKER</h3>
              </div>

              <div className="desk-tracker-content">
                <Lock className="desk-tracker-lock-icon" aria-hidden="true" />
                <p className="desk-tracker-msg">
                  No active challenge is available for submission.
                </p>
              </div>

              <Link
                href="/submissions"
                className="desk-tracker-link"
                title="Open Official Submission Ledger"
              >
                <span>OPEN SUBMISSION LEDGER</span>
                <ArrowRight size={13} aria-hidden="true" />
              </Link>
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
    </div>
  );
}
