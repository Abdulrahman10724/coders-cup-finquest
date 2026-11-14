"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle, ArrowLeft, ArrowRight, ArrowUpRight, Award, Banknote,
  BookOpenText, Boxes, CheckCircle2, ChevronRight, Clock3, Coins,
  FileCheck2, FileText, Flame, Info, Landmark, LayoutDashboard, Lock,
  RotateCcw, Scale, Send, ShieldAlert, ShieldCheck, Sparkles,
  Trash2, TrendingDown, X, Zap,
} from "lucide-react";
import type { CrisisAction, RoundThreeStationId } from "@/types/api";
import { SiegeIntro } from "./siege-intro";
import { StationPanel } from "./stations";
import { useLivingVault } from "./use-living-vault";
import { BorrowerMessagingApp } from "./borrower-messaging";
import { AssetCatalogWorkspace } from "./asset-catalog";
import { galleons } from "./borrower-session";
import { trackStatus, useRound3Desk } from "./use-round3-desk";
import { Round3ScoreOverview } from "./score-overview";
import { formatPoints } from "./score-session";
import { useRound3Score } from "./use-round3-score";

export type ScreenState =
  | { view: "alert" }
  | { view: "dashboard" }
  | { view: "borrowers" }
  | { view: "assets_intro" }
  | { view: "assets_workspace" }
  | { view: "outflows_intro" }
  | { view: "outflows_workspace" }
  | { view: "review" }
  | { view: "verdict" };

type GameState = ReturnType<typeof useLivingVault>;

const screenPaths: Record<ScreenState["view"], string> = {
  alert: "/round-3",
  dashboard: "/round-3/dashboard",
  borrowers: "/round-3/borrowers",
  assets_intro: "/round-3/assets/briefing",
  assets_workspace: "/round-3/assets",
  outflows_intro: "/round-3/outflows/briefing",
  outflows_workspace: "/round-3/outflows",
  review: "/round-3/review",
  verdict: "/round-3/verdict",
};

function screenForPath(pathname: string): ScreenState {
  if (pathname === "/round-3/dashboard") return { view: "dashboard" };
  if (pathname === "/round-3/borrowers") return { view: "borrowers" };
  if (pathname === "/round-3/assets/briefing") return { view: "assets_intro" };
  if (pathname.startsWith("/round-3/assets")) return { view: "assets_workspace" };
  if (pathname === "/round-3/outflows/briefing") return { view: "outflows_intro" };
  if (pathname.startsWith("/round-3/outflows")) return { view: "outflows_workspace" };
  if (pathname === "/round-3/review") return { view: "review" };
  if (pathname === "/round-3/verdict") return { view: "verdict" };
  return { view: "alert" };
}

const actionName = (action: CrisisAction) =>
  ({
    route_gold: "Route gold",
    pay_obligation: "Pay obligation",
    draw_financing: "Draw financing",
    recover_debt: "Recover debt",
    sell_asset: "Sell asset",
    deploy_defense: "Deploy defense",
  })[action.kind] ?? action.kind;

// ─── Single Round III navbar ─────────────────────────────────────────────────
function Round3TopNav({
  breadcrumbSub,
  timerText,
  overallPoints,
  pointsLoading,
  pointsIncomplete,
}: {
  breadcrumbSub?: string;
  timerText?: string;
  overallPoints?: string | null;
  pointsLoading?: boolean;
  pointsIncomplete?: boolean;
}) {
  const pointsLabel = pointsLoading
    ? "…"
    : overallPoints == null
      ? "—"
      : formatPoints(overallPoints);
  return (
    <header className="r3-topbar">
      {/* LEFT: Round title */}
      <div className="r3-topbar-left">
        <div className="r3-topbar-title-group">
          <span className="r3-topbar-title">ROUND III: LIQUIDITY CRISIS</span>
        </div>
      </div>

      {/* CENTRE: Dynamic location indicator */}
      {breadcrumbSub && (
        <div className="r3-topbar-location">
          <span className="r3-location-label">{breadcrumbSub}</span>
        </div>
      )}

      {/* RIGHT: Overall points + Timer + Dashboard */}
      <div className="r3-topbar-right">
        <div
          className="r3-topbar-timer r3-topbar-points"
          title={pointsIncomplete ? "Round 3 final score incomplete; placeholders included" : "Overall competition points"}
        >
          <Award />
          <span>Overall Points: {pointsLabel}{pointsIncomplete ? "*" : ""}</span>
        </div>
        {timerText && (
          <div className="r3-topbar-timer">
            <Clock3 />
            <span>{timerText}</span>
          </div>
        )}
        <Link href="/dashboard" className="r3-topbar-dash-btn">
          <LayoutDashboard />
          <span>DASHBOARD</span>
        </Link>
      </div>
    </header>
  );
}

// ─── Pipe-Style Liquidity Gauge ───────────────────────────────────────────────
function PipeLiquidityGauge({
  available,
  required,
}: {
  available: number;
  required: number | null;
}) {
  const gap = required == null ? 0 : available - required;
  const pct = required != null && required > 0 ? Math.min(1.2, Math.max(0, available / required)) : 0;
  const isRestored = required != null && gap >= 0;
  const fillPct = Math.min(100, Math.round(pct * 100));

  return (
    <div className="r3-pipe-gauge-wrap">
      {/* Three key financial figures */}
      <div className="r3-pipe-metrics">
        <div className="r3-pipe-metric">
          <span className="r3-pm-label">CURRENT BALANCE</span>
          <strong className={`r3-pm-value ${isRestored ? "is-safe" : "is-warning"}`}>
            {available.toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} G
          </strong>
          <small className="r3-pm-sub">Available Reserves</small>
        </div>
        <div className="r3-pm-sep" />
        <div className="r3-pipe-metric">
          <span className="r3-pm-label">REQUIRED LIQUIDITY</span>
          <strong className="r3-pm-value">
            {required == null ? "Not set" : `${required.toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} G`}
          </strong>
          <small className="r3-pm-sub">Statutory Minimum</small>
        </div>
        <div className="r3-pm-sep" />
        <div className="r3-pipe-metric">
          <span className="r3-pm-label">{required == null ? "TARGET" : isRestored ? "SURPLUS" : "SHORTFALL"}</span>
          <strong className={`r3-pm-value ${required == null ? "" : isRestored ? "is-safe" : "is-danger"}`}>
            {required == null ? "Unapproved" : isRestored ? `+${gap.toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} G` : `${Math.abs(gap).toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} G`}
          </strong>
          <small className="r3-pm-sub">{isRestored ? "Liquidity Restored" : "Needed to Restore"}</small>
        </div>
      </div>

      {/* Industrial mechanical pipe instrument */}
      <div className="r3-pipe-track-container">
        <div className="r3-pipe-frame">
          <div className="r3-pipe-endcap r3-pipe-endcap-left" />
          <div className="r3-pipe-track">
            <div
              className={`r3-pipe-fill ${isRestored ? "is-restored" : ""}`}
              style={{ width: `${Math.max(3, fillPct)}%` }}
            >
              <div className="r3-liquid-flow" />
            </div>
            {/* Target marker at 100% */}
            <div className="r3-pipe-target-marker" style={{ left: "100%" }}>
              <div className="r3-pipe-target-needle" />
              <div className="r3-pipe-target-flag">
                <span>1,000 G TARGET</span>
              </div>
            </div>
          </div>
          <div className="r3-pipe-endcap r3-pipe-endcap-right" />
        </div>
        <div className="r3-pipe-legend-row">
          <span>0.0 G (Critical Depletion)</span>
          <span className={isRestored ? "r3-restored-tag" : "r3-progress-tag"}>
            {isRestored ? "✓ STATUTORY RESERVE TARGET SATISFIED" : `${fillPct}% of statutory requirement met`}
          </span>
          <span>1,000.0 G (Statutory Target)</span>
        </div>
      </div>
    </div>
  );
}

// ─── SCREEN 01: Crisis Alert with Dynamic Red Siren Emergency Lighting ────────
function ScreenCrisisAlert({
  game,
  onEnter,
}: {
  game: GameState;
  onEnter: () => void;
}) {
  const [openingCash, setOpeningCash] = useState(1280);
  const sirenRef = useRef<HTMLDivElement>(null);
  const currentCash = parseFloat(game.state?.available_liquidity ?? "420");

  useEffect(() => {
    const timer = setInterval(() => {
      setOpeningCash((prev) => {
        if (prev <= currentCash + 10) {
          clearInterval(timer);
          return currentCash;
        }
        return prev - 85;
      });
    }, 70);
    return () => clearInterval(timer);
  }, [currentCash]);

  useEffect(() => {
    const effects = sirenRef.current?.querySelectorAll<HTMLElement>(".r3-siren-beam, .r3-emergency-lamp");
    effects?.forEach((effect, index) => {
      effect.style.animationDuration = `${0.65 + Math.random() * 1.8}s`;
      effect.style.animationDelay = `${-Math.random() * (index + 1)}s`;
    });
  }, []);

  return (
    <section className="r3-crisis-alert-view">
      {/* High-Alert Emergency Red Police Siren Lighting System */}
      <div ref={sirenRef} className="r3-siren-background" aria-hidden="true">
        {/* Independent vault beacons, each with its own irregular cadence */}
        <div className="r3-siren-beam r3-beacon-1" />
        <div className="r3-siren-beam r3-beacon-2" />
        <div className="r3-siren-beam r3-beacon-3" />
        <div className="r3-siren-beam r3-beacon-4" />
        {/* Localized wall reflections and low intensity perimeter wash */}
        <div className="r3-siren-strobe-fast" />
        <div className="r3-siren-strobe-irregular" />
        {[0, 1, 2, 3].map((lamp) => (
          <span key={lamp} className={`r3-emergency-lamp r3-emergency-lamp-${lamp + 1}`} />
        ))}
        {/* Ambient Red Alarm Pulse */}
        <div className="r3-siren-ambient-alarm" />
        {/* Contrast protection vignette */}
        <div className="r3-siren-vignette" />
      </div>

      <div className="r3-vault-silhouette" aria-hidden="true">
        <div className="r3-massive-vault-door">
          <div className="r3-vault-cogs" />
          <div className="r3-emergency-glow" />
        </div>
      </div>

      <div className="r3-alert-container">
        <div className="r3-alert-badge">
          <ShieldAlert />
          <span>IMMEDIATE EMERGENCY DECLARATION</span>
        </div>

        <h1 className="r3-alert-headline">A RUN ON GRINGOTTS</h1>

        <div className="r3-parchment-notice r3-alert-notice">
          <div className="r3-seal-stamp">EMERGENCY DIRECTIVE</div>
          <h3>EMERGENCY TREASURY DIRECTIVE</h3>
          <p>
            Rumours of an unprecedented breach in the lower vault tiers have triggered mass depositor panic across Diagon Alley.
            Unrestricted cash reserves have fallen beneath the legal operating margin.
          </p>
          <div className="r3-collapse-meter">
            <div className="r3-meter-row">
              <span>Opening Vault Liquidity:</span>
              <strong className="is-opening">1,280.0 G</strong>
            </div>
            <div className="r3-meter-arrow"><TrendingDown /> Severe Outflow Depletion</div>
            <div className="r3-meter-row">
              <span>Current Available Cash:</span>
              <strong className="is-danger">{openingCash.toFixed(1)} G</strong>
            </div>
            <div className="r3-meter-row">
              <span>Required Statutory Minimum:</span>
              <strong className="is-required">1,000.0 G</strong>
            </div>
          </div>
        </div>

        <button className="lv-primary r3-enter-crisis-btn" onClick={onEnter}>
          <Zap /> ENTER EMERGENCY TREASURY
        </button>
      </div>
    </section>
  );
}

// ─── SCREEN 02: Combined Emergency Briefing + Command Centre Dashboard ────────
function ScreenMainDashboard({
  game,
  onOpenStation,
  onOpenReview,
  onOpenHistory,
}: {
  game: GameState;
  onOpenStation: (station: "borrowers" | "assets") => void;
  onOpenReview: () => void;
  onOpenHistory: () => void;
}) {
  const state = game.state!;
  const { desk, error: deskError } = useRound3Desk(true);
  const { summary, loading: scoreLoading, error: scoreError, reload: reloadScore } = useRound3Score(true);
  const sharedLiquidity = desk ? Number(desk.liquidity.current_liquidity) : Number(state.available_liquidity ?? "0");
  const required = desk?.liquidity.liquidity_target != null ? Number(desk.liquidity.liquidity_target) : null;
  const borrowerCards = desk?.inbox.borrowers ?? [];
  const borrowerStarted = borrowerCards.some((card) => card.status !== "unopened");
  const borrowerDone = borrowerCards.length > 0 && borrowerCards.every((card) => card.closed);
  const assetStarted = (desk?.liquidity.assets_sold ?? 0) > 0 || (desk?.liquidity.assets_investigated ?? 0) > 0;
  const assetDone = Boolean(desk?.liquidity.completed);
  const borrowerStatus = trackStatus(borrowerStarted, borrowerDone);
  const assetStatus = trackStatus(assetStarted, assetDone);
  const collected = (desk?.scores?.borrowers ?? []).reduce((sum, row) => sum + Number(row.score?.collected_cash ?? 0), 0);
  const committed = (desk?.scores?.borrowers ?? []).reduce((sum, row) => sum + Number(row.score?.committed_recovery ?? 0), 0);
  const futureInstalments = Math.max(0, committed - collected);
  const assetRaised = Number(desk?.evaluation?.total_net_cash_raised ?? 0);
  const isSubmissionUnlocked = borrowerDone && assetDone;

  return (
    <div className="r3-combined-dashboard">
      {/* WELCOME SECTION */}
      <section className="r3-dashboard-welcome">
        <div className="r3-welcome-inner">
          <div className="r3-welcome-mission-badge">
            <ShieldAlert />
            <span>YOUR MISSION: RESTORE BANK LIQUIDITY.</span>
          </div>
          <h2 className="r3-welcome-heading">WELCOME TO GRINGOTTS EMERGENCY TREASURY</h2>
          <p className="r3-welcome-body">
            Gringotts is facing an unprecedented liquidity crisis. A sudden wave of withdrawals has left the bank struggling to maintain its required reserves. Your task is to restore liquidity through strategic financial decisions before time runs out.
          </p>
        </div>
      </section>

      {/* LARGE HORIZONTAL PIPE LIQUIDITY GAUGE */}
      <section className="r3-gauge-section" aria-label="Treasury Reserves Pipeline">
        <PipeLiquidityGauge available={sharedLiquidity} required={required} />
        <p className="r3-neg-note">Shared liquidity {galleons(sharedLiquidity)}. Borrower cash collected {galleons(collected)}. Future instalments still outstanding {galleons(futureInstalments)}. Asset sale proceeds {galleons(assetRaised)}.</p>
        {deskError ? <p className="r3-neg-note" role="alert">{deskError}</p> : null}
        {required == null ? <p className="r3-neg-note">No approved Round 3 liquidity target is configured, so this screen does not issue a combined pass or fail.</p> : null}
      </section>

      <Round3ScoreOverview summary={summary} loading={scoreLoading} error={scoreError} />
      <div className="r3-score-overview-actions">
        <button type="button" className="r3-mini-link" onClick={() => void reloadScore()}>
          Refresh scores
        </button>
      </div>

      {/* THREE INTERVENTION TRACK CARDS */}
      <section className="r3-stations-section" aria-label="Treasury Intervention Tracks">
        <div className="r3-section-title-strip">
          <h3>TREASURY INTERVENTION TRACKS</h3>
          <button className="r3-mini-link" onClick={onOpenHistory}>
            <BookOpenText /> Full Audit Ledger ({game.history.length})
          </button>
        </div>

        <div className="r3-stations-cards-grid">
          {/* CARD 1 — BORROWER RECOVERY */}
          <article className="r3-station-rich-card">
            <div className="r3-station-artwork">
              <Image
                src="/assets/records.jpg"
                alt="Borrower Recovery Records Office"
                fill
                sizes="(max-width: 1200px) 100vw, 33vw"
                className="r3-card-img"
              />
              <div className="r3-station-overlay" />
              <div className={`r3-station-badge ${borrowerDone ? "is-playable" : "is-playable"}`}>
                <CheckCircle2 />
                <span>{borrowerStatus.toUpperCase()}</span>
              </div>
              <div className="r3-quota-badge">
                <span>{borrowerCards.filter((card) => card.status === "accepted").length} AGREEMENTS</span>
              </div>
            </div>

            <div className="r3-station-content">
              <h4>Borrower Recovery</h4>
              <small className="r3-station-dept">Track 01 · Debt Recovery</small>
              <p>Negotiate early repayments with outstanding borrowers to restore immediate liquidity.</p>

              <dl className="r3-card-stats-grid">
                <div>
                  <dt>Files closed</dt>
                  <dd>{borrowerCards.filter((card) => card.closed).length}/{borrowerCards.length}</dd>
                </div>
                <div>
                  <dt>Collected now</dt>
                  <dd className="is-gold">{galleons(collected)}</dd>
                </div>
              </dl>

              <div className="r3-card-actions-row">
                <button className="lv-primary r3-station-enter-btn" onClick={() => onOpenStation("borrowers")}>
                  {borrowerDone ? "VIEW COVENANTS" : "ENTER STATION"} <ChevronRight />
                </button>
              </div>
            </div>
          </article>

          {/* CARD 2 — ASSET LIQUIDATION */}
          <article className="r3-station-rich-card">
            <div className="r3-station-artwork">
              <Image
                src="/assets/r3-vault.jpg"
                alt="Asset Liquidation Secured Vault"
                fill
                sizes="(max-width: 1200px) 100vw, 33vw"
                className="r3-card-img"
              />
              <div className="r3-station-overlay" />
              <div className="r3-station-badge is-playable">
                <CheckCircle2 />
                <span>{assetStatus.toUpperCase()}</span>
              </div>
              <div className="r3-quota-badge">
                <span>{desk?.liquidity.assets_sold ?? 0} / {desk?.liquidity.max_sales ?? 3} SALES</span>
              </div>
            </div>

            <div className="r3-station-content">
              <h4>Asset Liquidation</h4>
              <small className="r3-station-dept">Track 02 · Distressed Auctions</small>
              <p>Sell selected bank-owned assets to generate immediate cash for the treasury.</p>

              <dl className="r3-card-stats-grid">
                <div>
                  <dt>Assets Sold</dt>
                  <dd>{desk?.liquidity.assets_sold ?? 0}/{desk?.liquidity.max_sales ?? 3}</dd>
                </div>
                <div>
                  <dt>Proceeds credited</dt>
                  <dd className="is-gold">{galleons(assetRaised)}</dd>
                </div>
              </dl>

              <div className="r3-card-actions-row">
                <button className="lv-primary r3-station-enter-btn" onClick={() => onOpenStation("assets")}>
                  {assetDone ? "VIEW AUCTIONS" : "ENTER STATION"} <ChevronRight />
                </button>
              </div>
            </div>
          </article>

          {/* CARD 3 — FINAL TREASURY SUBMISSION */}
          <article className={`r3-station-rich-card r3-submission-card ${isSubmissionUnlocked ? "is-unlocked" : "is-locked"}`}>
            <div className="r3-station-artwork r3-submission-artwork">
              <Image
                src="/assets/ledger.jpg"
                alt="Gringotts Sealed Treasury Document"
                fill
                sizes="(max-width: 1200px) 100vw, 33vw"
                className="r3-card-img"
              />
              <div className="r3-station-overlay r3-submission-overlay" />
              <div className={`r3-station-badge ${isSubmissionUnlocked ? "is-unlocked" : "is-locked"}`}>
                {isSubmissionUnlocked ? <CheckCircle2 /> : <Lock />}
                <span>{isSubmissionUnlocked ? "AVAILABLE" : "LOCKED"}</span>
              </div>
              <div className="r3-seal-emblem">
                {isSubmissionUnlocked ? <FileCheck2 /> : <Lock />}
              </div>
            </div>

            <div className="r3-station-content">
              <h4>Final Treasury Submission</h4>
              <small className="r3-station-dept">Track 03 · Strategy Finalization</small>
              <p>Lock in your decisions across both intervention tracks to finalize your treasury strategy.</p>

              <div className="r3-submission-status-box">
                {isSubmissionUnlocked ? (
                  <span className="r3-unlocked-hint">
                    <CheckCircle2 /> Both tracks locked in · Ready for final review
                  </span>
                ) : (
                  <span className="r3-locked-hint">
                    <Lock /> {borrowerStatus !== "completed" && assetStatus !== "completed" ? "Finish both Borrower Recovery and Asset Liquidation before a final statement." : borrowerStatus !== "completed" ? "Borrower Recovery is still open." : "Asset Liquidation is still open."}
                  </span>
                )}
              </div>

              <div className="r3-card-actions-row">
                {isSubmissionUnlocked ? (
                  <button className="lv-primary r3-station-enter-btn is-unlocked-cta" onClick={onOpenReview}>
                    ENTER FINAL REVIEW <ArrowRight />
                  </button>
                ) : (
                  <button className="r3-station-enter-btn is-disabled-lock" disabled>
                    <Lock /> LOCKED
                  </button>
                )}
              </div>
            </div>
          </article>
        </div>
      </section>
    </div>
  );
}

// ─── STATION INTRO B: Asset Liquidation ────────────────────────────────────────
function StationIntroAssets({
  onProceed,
  onReturn,
}: {
  onProceed: () => void;
  onReturn: () => void;
}) {
  return (
    <section className="r3-screen-wrap r3-station-intro-view">
      <div className="r3-station-intro-card">
        <div className="r3-intro-header">
          <button className="r3-return-dash-btn" onClick={onReturn}><ArrowLeft /> RETURN TO TREASURY DASHBOARD</button>
          <span className="r3-dept-tag">TREASURY ASSET DISPOSAL VAULT</span>
        </div>

        <div className="r3-intro-body">
          <div className="r3-intro-icon-box"><Boxes /></div>
          <h2>Asset Liquidation Briefing</h2>
          <p className="r3-intro-lead">Chamber of Last Resorts</p>

          <div className="r3-parchment-notice r3-intro-notice">
            <h3>Liquidation Rules &amp; Valuation</h3>
            <ul>
              <li><strong>Distressed Fire-Sales:</strong> Bank-owned precious bullion, real estate deeds, and seized dark artifacts can be auctioned immediately.</li>
              <li><strong>Irreversibility:</strong> Liquidating bank assets is permanent. Once sold, assets cannot be repurchased during the emergency.</li>
              <li><strong>Book Value vs. Net Proceeds:</strong> Fire-sale discounts create realized balance sheet losses while raising instant unrestricted cash.</li>
              <li><strong>Strategic Loss:</strong> Certain assets (e.g. Diagon commercial property or time-ward licenses) provide critical long-term income sacrificed for short-term survival.</li>
            </ul>
          </div>

          <div className="r3-intro-actions">
            <button className="lv-primary r3-proceed-ws-btn" onClick={onProceed}>
              PROCEED TO ASSET VAULT <ArrowRight />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── STATION INTRO C: Outflow Management ───────────────────────────────────────
function StationIntroOutflows({
  onProceed,
  onReturn,
}: {
  onProceed: () => void;
  onReturn: () => void;
}) {
  return (
    <section className="r3-screen-wrap r3-station-intro-view">
      <div className="r3-station-intro-card">
        <div className="r3-intro-header">
          <button className="r3-return-dash-btn" onClick={onReturn}><ArrowLeft /> RETURN TO TREASURY DASHBOARD</button>
          <span className="r3-dept-tag">EXPENDITURE CONTROL &amp; SPECIAL CREDIT</span>
        </div>

        <div className="r3-intro-body">
          <div className="r3-intro-icon-box"><Banknote /></div>
          <h2>Outflow Management Briefing</h2>
          <p className="r3-intro-lead">Depositor Panic Hall</p>

          <div className="r3-parchment-notice r3-intro-notice">
            <h3>Expenditure Scheduling Rules</h3>
            <ul>
              <li><strong>Eligible Deferrals:</strong> Non-statutory commitments (e.g. Marble Hall dome renovations, goblin hazard bonuses) can be postponed to preserve cash.</li>
              <li><strong>Statutory Protections:</strong> Retail teller counter depositor claims (680 G) and Ministry regulatory fees cannot be blocked by decree.</li>
              <li><strong>Future Obligations:</strong> Postponed expenses carry future catch-up liabilities and potential operational friction.</li>
              <li><strong>Emergency Facility:</strong> The High Council Overnight Discount Window provides up to 300 G in standby liquidity at 4.5% interest.</li>
            </ul>
          </div>

          <div className="r3-intro-actions">
            <button className="lv-primary r3-proceed-ws-btn" onClick={onProceed}>
              PROCEED TO EXPENDITURE CONTROLS <ArrowRight />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}



// ─── WORKSPACE C: Outflow Management Workspace ────────────────────────────────
function WorkspaceOutflows({
  game,
  onReturn,
}: {
  game: GameState;
  onReturn: () => void;
}) {
  const [controls, setControls] = useState<Record<string, boolean>>({
    "renovation-dome": false,
    "goblin-bonus": false,
    "cart-track": false,
  });
  const [drawnFacility, setDrawnFacility] = useState<string | null>(null);

  const toggleControl = (key: string, cashPreserved: number) => {
    const nextVal = !controls[key];
    setControls((prev) => ({ ...prev, [key]: nextVal }));
    if (nextVal) {
      game.addAction({
        kind: "pay_obligation",
        resource_id: key,
        amount: String(cashPreserved),
      });
    }
  };

  const drawEmergencyWindow = () => {
    setDrawnFacility("overnight-line");
    game.addAction({
      kind: "draw_financing",
      resource_id: "goblins-overnight-window",
      amount: "250.0000",
    });
  };

  return (
    <section className="r3-screen-wrap">
      <header className="r3-screen-header">
        <button className="r3-return-dash-btn" onClick={onReturn}><ArrowLeft /> RETURN TO TREASURY DASHBOARD</button>
        <div>
          <span className="eyebrow">Station 03 · Expenditure Controls</span>
          <h2>DEPOSITOR PANIC HALL &amp; OUTFLOW CONTROL</h2>
        </div>
      </header>

      <div className="r3-outflow-workspace">
        <div className="r3-outflow-ledger-card">
          <div className="r3-ledger-title">
            <h3>Eligible Expenditure Deferrals</h3>
            <small>CASH PRESERVED NOW vs. FUTURE OBLIGATION</small>
          </div>

          <div className="r3-outflow-table">
            <div className="r3-table-header">
              <span>Control Measure</span>
              <span>Immediate Cash Saved</span>
              <span>Future Obligation</span>
              <span>Consequence</span>
              <span>Action</span>
            </div>

            <div className="r3-table-row">
              <div>
                <strong>Postpone Marble Hall Dome Renovation</strong>
                <small>Contract with Diagon Mason Guild</small>
              </div>
              <strong className="is-gold">+110.0 G</strong>
              <span>120.0 G next quarter</span>
              <small>Cosmetic scaffolding remains</small>
              <button
                className={`r3-toggle-btn ${controls["renovation-dome"] ? "is-active" : ""}`}
                onClick={() => toggleControl("renovation-dome", 110)}
              >
                {controls["renovation-dome"] ? "ACTIVATED" : "ACTIVATE"}
              </button>
            </div>

            <div className="r3-table-row">
              <div>
                <strong>Defer Goblin Staff Seasonal Hazard Bonus</strong>
                <small>Internal security guard payroll</small>
              </div>
              <strong className="is-gold">+65.0 G</strong>
              <span>75.0 G with guild interest</span>
              <small className="is-danger-text">Labor friction in lower vaults</small>
              <button
                className={`r3-toggle-btn ${controls["goblin-bonus"] ? "is-active" : ""}`}
                onClick={() => toggleControl("goblin-bonus", 65)}
              >
                {controls["goblin-bonus"] ? "ACTIVATED" : "ACTIVATE"}
              </button>
            </div>

            <div className="r3-table-row">
              <div>
                <strong>Delay Subterranean Cart Track Repair</strong>
                <small>Vault 700-series rail replacement</small>
              </div>
              <strong className="is-gold">+75.0 G</strong>
              <span>85.0 G due Turn 3</span>
              <small>Mine cart speed throttled</small>
              <button
                className={`r3-toggle-btn ${controls["cart-track"] ? "is-active" : ""}`}
                onClick={() => toggleControl("cart-track", 75)}
              >
                {controls["cart-track"] ? "ACTIVATED" : "ACTIVATE"}
              </button>
            </div>
          </div>

          <div className="r3-statutory-notice">
            <Info />
            <p>
              <strong>Statutory Protections:</strong> Legally mandated teller counter customer withdrawals (680 G) and Wizengamot duties cannot be suspended under any circumstance.
            </p>
          </div>
        </div>

        <div className="r3-facility-card">
          <div className="r3-facility-header">
            <Landmark />
            <h4>Goblin High Council Discount Window</h4>
          </div>
          <p>
            Emergency standby liquidity facility backed by the High Council. Immediate cash injection with 4.5% interest.
          </p>
          <div className="r3-facility-stats">
            <div><dt>Facility Limit</dt><dd>300.0 G</dd></div>
            <div><dt>Interest Rate</dt><dd>4.5% per turn</dd></div>
          </div>
          {drawnFacility ? (
            <div className="r3-facility-drawn">
              <CheckCircle2 /> +250.0 G Drawn into Action Plan
            </div>
          ) : (
            <button className="lv-primary r3-draw-btn" onClick={drawEmergencyWindow}>
              DRAW 250.0 G EMERGENCY LIQUIDITY
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

// ─── SCREEN 07: Final Treasury Review ─────────────────────────────────────────
function ScreenTreasuryReview({
  game,
  onReturn,
  onSubmitFinal,
}: {
  game: GameState;
  onReturn: () => void;
  onSubmitFinal: () => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [orderFiled, setOrderFiled] = useState(false);

  const { desk } = useRound3Desk(true);
  const available = desk ? Number(desk.liquidity.current_liquidity) : parseFloat(game.state?.available_liquidity ?? "0");
  const required = desk?.liquidity.liquidity_target != null ? Number(desk.liquidity.liquidity_target) : null;
  const tracksComplete = Boolean(desk && desk.inbox.borrowers.length > 0 && desk.inbox.borrowers.every((card) => card.closed) && desk.liquidity.completed);
  const isTargetMet = required != null && available >= required;

  const handleConfirmFinal = () => {
    setSubmitting(false);
    setOrderFiled(true);
    void game.closeChapter();
    setTimeout(() => {
      onSubmitFinal();
    }, 1200);
  };

  return (
    <section className="r3-screen-wrap">
      <header className="r3-screen-header">
        <button className="r3-return-dash-btn" onClick={onReturn}><ArrowLeft /> RETURN TO TREASURY DASHBOARD</button>
        <div>
          <span className="eyebrow">Round III · Audit Clearance</span>
          <h2>FINAL TREASURY AUDIT STATEMENT</h2>
        </div>
      </header>

      <div className="r3-review-workspace">
        <div className="r3-parchment-notice r3-audit-doc">
          <div className="r3-seal-stamp">AUDIT READY</div>
          <h3>OFFICIAL GRINGOTTS EMERGENCY STATEMENT</h3>
          <p>
            Review all confirmed decisions and staged actions before sealing the vault doors. Once submitted,
            the canonical ledger is permanently locked.
          </p>

          <div className="r3-review-metrics-summary">
            <div><span>Current Liquidity</span><strong>{available.toFixed(1)} G</strong></div>
            <div><span>Configured target</span><strong>{required == null ? "Not approved" : `${required.toFixed(1)} G`}</strong></div>
            <div>
              <span>Status</span>
              <strong className={tracksComplete ? "is-safe" : "is-danger"}>
                {tracksComplete ? "Both tracks closed" : "Evaluation incomplete"}
              </strong>
            </div>
          </div>

          <div className="r3-decision-sections">
            <div className="r3-dec-box">
              <h4>1. Borrower Recovery Settlements</h4>
              <p>Negotiated early buyouts reducing loan exposure while capturing immediate cash.</p>
              <small>Collected now {galleons((desk?.scores?.borrowers ?? []).reduce((sum, row) => sum + Number(row.score?.collected_cash ?? 0), 0))}. Future instalments are not collected cash. {isTargetMet ? "" : ""}</small>
            </div>

            <div className="r3-dec-box">
              <h4>2. Asset Liquidation Proceeds</h4>
              <p>Distressed auction orders raising immediate gold at sacrificed book value.</p>
              <small>Sale proceeds {galleons(desk?.evaluation?.total_net_cash_raised ?? 0)}. Assets sold {desk?.liquidity.assets_sold ?? 0}.</small>
            </div>

            <div className="r3-dec-box">
              <h4>3. Outflow Controls &amp; Facility Draws</h4>
              <p>Postponed non-essential capital maintenance and drew council standby facilities.</p>
              <small>Action count: {game.plan.filter((p) => p.kind === "pay_obligation" || p.kind === "draw_financing").length} staged</small>
            </div>
          </div>

          <div className="r3-submit-area">
            {orderFiled ? (
              <div className="r3-order-filed-stamp">
                <FileCheck2 />
                <span>ORDER FILED — LEDGER LOCKED</span>
              </div>
            ) : (
              <button className="lv-primary r3-final-submit-btn" onClick={() => setSubmitting(true)}>
                <ShieldCheck /> SUBMIT FINAL STRATEGY
              </button>
            )}
          </div>
        </div>
      </div>

      {submitting && (
        <div className="commit-dialog" role="dialog" aria-modal="true">
          <div>
            <ShieldCheck />
            <h3>Confirm Final Submission?</h3>
            <p>
              This will officially seal the Gringotts Emergency Treasury. No further decisions or transfers may be staged.
            </p>
            <div className="r3-dialog-btns">
              <button className="lv-primary" onClick={handleConfirmFinal}>CONFIRM OFFICIAL SUBMISSION</button>
              <button className="lv-secondary" onClick={() => setSubmitting(false)}>RETURN TO REVIEW</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

// ─── SCREEN 08: Outcome & Verdict ─────────────────────────────────────────────
function ScreenVerdict({
  game,
  onRestart,
}: {
  game: GameState;
  onRestart: () => void;
}) {
  const { desk } = useRound3Desk(true);
  const { summary, loading: scoreLoading, error: scoreError } = useRound3Score(true);
  const available = desk ? Number(desk.liquidity.current_liquidity) : parseFloat(game.state?.available_liquidity ?? "0");
  const tracksComplete = Boolean(desk && desk.inbox.borrowers.length > 0 && desk.inbox.borrowers.every((card) => card.closed) && desk.liquidity.completed);
  const target = desk?.liquidity.liquidity_target != null ? Number(desk.liquidity.liquidity_target) : null;
  const isRestored = tracksComplete && target != null && available >= target;
  const round3Complete = Boolean(summary?.round_3.complete);

  return (
    <section className="r3-screen-wrap r3-verdict-view">
      <div className="r3-verdict-card">
        <div className="r3-wax-seal" aria-hidden="true">G</div>

        <h1 className={`r3-verdict-banner ${tracksComplete ? "is-safe" : "is-danger"}`}>
          {tracksComplete ? "TRACKS CLOSED" : "EVALUATION INCOMPLETE"}
        </h1>

        <p className="r3-verdict-narrative">
          {round3Complete
            ? `Both desks are complete. Round 3 score ${formatPoints(summary?.round_3.round3_score)} / 100. Overall competition points ${formatPoints(summary?.overall_competition_points)} (includes Round 1/2 placeholders when marked).`
            : "A final Round 3 grade is withheld until every assigned borrower file is scored and asset liquidation is completed. Provisional component scores may still appear below."}
          {isRestored ? " The configured liquidity target is met." : ""}
        </p>

        <div className="r3-verdict-breakdown">
          <div><dt>Final Liquidity</dt><dd>{available.toFixed(1)} G</dd></div>
          <div><dt>Configured target</dt><dd>{target == null ? "Not set" : `${target.toFixed(1)} G`}</dd></div>
          <div><dt>Overall Points</dt><dd>{scoreLoading ? "…" : formatPoints(summary?.overall_competition_points)}</dd></div>
          <div><dt>Round 3</dt><dd>{round3Complete ? `${formatPoints(summary?.round_3.round3_score)} / 100` : "Incomplete"}</dd></div>
        </div>

        <Round3ScoreOverview summary={summary} loading={scoreLoading} error={scoreError} />

        <div className="r3-verdict-ctas">
          <button className="lv-secondary" onClick={onRestart}>
            <RotateCcw /> Review Simulation
          </button>
          <Link className="lv-primary" href="/dashboard">
            Return to Dashboard <ArrowUpRight />
          </Link>
        </div>
      </div>
    </section>
  );
}

// ─── MASTER CONTROLLER ────────────────────────────────────────────────────────
export function LivingVaultGame() {
  const game = useLivingVault();
  const pathname = usePathname();
  const router = useRouter();
  const screen = screenForPath(pathname);
  const { summary, loading: scoreLoading } = useRound3Score(true);
  const navigateScreen = (next: ScreenState) => {
    const path = screenPaths[next.view];
    if (pathname !== path) router.push(path, { scroll: false });
  };
  const [historyOpen, setHistoryOpen] = useState(false);

  // If chapter is finalized, direct to verdict
  useEffect(() => {
    if (game.state?.turn_status === "finalized" && pathname !== screenPaths.verdict) {
      router.replace(screenPaths.verdict, { scroll: false });
    }
  }, [game.state?.turn_status, pathname, router]);

  // Compute dynamic location label for the navbar
  const breadcrumbSub = (() => {
    switch (screen.view) {
      case "alert":       return undefined;
      case "dashboard":   return "TREASURY DASHBOARD";
      case "borrowers":   return "BORROWER RECOVERY";
      case "assets_intro":      return "ASSET LIQUIDATION · BRIEFING";
      case "assets_workspace":  return "ASSET LIQUIDATION";
      case "outflows_intro":    return "OUTFLOW MANAGEMENT · BRIEFING";
      case "outflows_workspace": return "OUTFLOW MANAGEMENT";
      case "review":      return "FINAL TREASURY REVIEW";
      case "verdict":     return "TREASURY VERDICT";
    }
  })();

  const timerText = game.state ? `Turn ${game.state.current_turn} of 3` : undefined;

  if (game.loading) {
    return (
      <div className="living-vault-state" aria-busy="true">
        <div className="vault-loader" aria-hidden="true" />
        <h1>Awakening the living vault</h1>
        <p>Reconciling Gringotts Emergency Treasury records…</p>
      </div>
    );
  }

  return (
    <div className="r3-master-container">
      {/* 1. Substantial, Premium Top Navigation Bar (76–90px) */}
      <Round3TopNav
        breadcrumbSub={breadcrumbSub}
        timerText={timerText}
        overallPoints={summary?.overall_competition_points}
        pointsLoading={scoreLoading}
        pointsIncomplete={summary != null && !summary.overall_complete}
      />

      {/* SCREEN 1: Crisis Alert */}
      {screen.view === "alert" && (
        <ScreenCrisisAlert
          game={game}
          onEnter={() => navigateScreen({ view: "dashboard" })}
        />
      )}

      {/* SCREEN 2: Combined Emergency Briefing + Command Centre */}
      {screen.view === "dashboard" && (
        <ScreenMainDashboard
          game={game}
          onOpenStation={(station) => {
            if (station === "borrowers") navigateScreen({ view: "borrowers" });
            else if (station === "assets") navigateScreen({ view: "assets_workspace" });
          }}
          onOpenReview={() => navigateScreen({ view: "review" })}
          onOpenHistory={() => setHistoryOpen(true)}
        />
      )}

      {/* SUB-ROUND A: Complete Interactive Borrower Messaging & Negotiation Application */}
      {screen.view === "borrowers" && (
        <BorrowerMessagingApp
          onReturnToDashboard={() => navigateScreen({ view: "dashboard" })}
        />
      )}

      {/* SUB-ROUND B: Asset Liquidation Flow (Intro -> Workspace) */}
      {screen.view === "assets_intro" && (
        <StationIntroAssets
          onProceed={() => navigateScreen({ view: "assets_workspace" })}
          onReturn={() => navigateScreen({ view: "dashboard" })}
        />
      )}
      {screen.view === "assets_workspace" && (
        <AssetCatalogWorkspace
          onReturnToDashboard={() => navigateScreen({ view: "dashboard" })}
        />
      )}

      {/* SUB-ROUND C: Outflow Management Flow (Intro -> Workspace) */}
      {screen.view === "outflows_intro" && (
        <StationIntroOutflows
          onProceed={() => navigateScreen({ view: "outflows_workspace" })}
          onReturn={() => navigateScreen({ view: "dashboard" })}
        />
      )}
      {screen.view === "outflows_workspace" && (
        <WorkspaceOutflows
          game={game}
          onReturn={() => navigateScreen({ view: "dashboard" })}
        />
      )}

      {/* SCREEN 7: Final Treasury Review */}
      {screen.view === "review" && (
        <ScreenTreasuryReview
          game={game}
          onReturn={() => navigateScreen({ view: "dashboard" })}
          onSubmitFinal={() => navigateScreen({ view: "verdict" })}
        />
      )}

      {/* SCREEN 8: Treasury Verdict */}
      {screen.view === "verdict" && (
        <ScreenVerdict
          game={game}
          onRestart={() => navigateScreen({ view: "alert" })}
        />
      )}

      {/* History Ledger Overlay */}
      {historyOpen && (
        <section className="recovery-ledger">
          <header>
            <div>
              <BookOpenText />
              <div>
                <small>Authoritative Audit</small>
                <h2>Gringotts Treasury History</h2>
              </div>
            </div>
            <button onClick={() => setHistoryOpen(false)}><X /> Close</button>
          </header>
          <div className="ledger-entries">
            {game.history.length ? (
              game.history.map((receipt) => (
                <article key={receipt.id}>
                  <div><span>REV {receipt.resulting_revision}</span> <time>{receipt.committed_at}</time></div>
                  <h3>{receipt.action_plan.map((p) => String(p.kind ?? "action")).join(" · ")}</h3>
                </article>
              ))
            ) : (
              <p className="station-empty">No commitments recorded yet.</p>
            )}
          </div>
        </section>
      )}

      {/* Action Plan Drawer */}
      {game.plan.length > 0 && screen.view !== "review" && screen.view !== "alert" && (
        <aside className="action-planner has-actions">
          <header>
            <Coins />
            <div>
              <h2>Action Plan ({game.plan.length})</h2>
              <small>Uncommitted staging queue</small>
            </div>
            <button onClick={game.clearPlan} title="Clear plan"><Trash2 /></button>
          </header>
          <ol>
            {game.plan.map((action, idx) => (
              <li key={action.action_id ?? idx}>
                <span>{idx + 1}</span>
                <p>
                  <strong>{actionName(action)}</strong>
                  <small>{action.amount ? `${action.amount} G · ` : ""}{action.borrower_id ?? action.asset_key ?? action.resource_id}</small>
                </p>
                <button onClick={() => action.action_id && game.removeAction(action.action_id)}><X /></button>
              </li>
            ))}
          </ol>
          {game.preview && (
            <div className="preview-delta">
              <strong><CheckCircle2 /> Preview valid</strong>
              <span>Liquidity delta:</span>
              <b>{game.state?.available_liquidity} → {game.preview.state.available_liquidity} G</b>
            </div>
          )}
          <footer>
            <button className="lv-secondary" onClick={game.previewPlan} disabled={Boolean(game.busy)}>
              Preview Delta
            </button>
            <button className="lv-primary" onClick={game.commitPlan} disabled={!game.preview || Boolean(game.busy)}>
              Commit Plan
            </button>
          </footer>
        </aside>
      )}
    </div>
  );
}
