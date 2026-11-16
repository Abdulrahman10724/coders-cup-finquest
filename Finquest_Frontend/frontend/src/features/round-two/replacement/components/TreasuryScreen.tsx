import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Stamp,
  Edit3,
  Lock,
  FileSpreadsheet,
  ArrowRight,
} from 'lucide-react';
import type { BorrowerScenario } from '../data/contracts';
import {
  GameState,
  getBorrowerReviewStatus,
} from '../types/gameState';
import { playTreasuryConfirm, playDocumentMove } from '../lib/soundEffects';
import {
  getComplianceContradictionWarning,
  getComplianceDecisionLabel,
} from '../lib/complianceDecision';
import {
  NEUTRAL_WAX_PALETTE,
  SealMotifIcon,
  TreasuryShrinkingCoinStack,
} from './CouncilTableScreen';

interface TreasuryScreenProps {
  gameState: GameState;
  borrowers: BorrowerScenario[];
  treasuryTotal: number;
  onEditBorrowerSlip: (borrowerId: string) => void;
  onJumpToCouncilFolder: (borrowerId: string) => void;
  onBackToCouncil?: () => void;
  onSealPortfolio: () => Promise<boolean>;
  sealError?: string;
  /** Set when the server reports the published content cannot be sealed yet. */
  sealBlockedMessage?: string | null;
  /** Human-readable step of the seal in progress (slow connections can take a while). */
  sealProgress?: string;
  round3Access?: { can_access: boolean } | null;
  round3AccessStatus?: 'idle' | 'checking' | 'granted' | 'locked' | 'error';
  onRetryRound3Access?: () => void;
}

/** Round 3 progression: link only when the server authorizes access. */
const Round3AccessNotice: React.FC<{
  canAccess: boolean;
  status: TreasuryScreenProps['round3AccessStatus'];
  onRetry?: () => void;
  tone: 'dark' | 'light';
  compact?: boolean;
}> = ({ canAccess, status, onRetry, tone, compact }) => {
  const text = tone === 'dark' ? 'text-[#D9B45F]' : 'text-[#1B1612]';
  if (canAccess) {
    return compact ? (
      <Link
        href="/round-3"
        className="px-5 py-2 rounded bg-gradient-to-b from-[#E5C883] to-[#B08D4A] text-[#1B1612] border border-[#7A5824] font-serif-cinzel text-[13px] uppercase tracking-wider font-extrabold flex items-center gap-2 shadow-md cursor-pointer hover:brightness-110"
      >
        <span>PROCEED TO ROUND 3</span>
        <ArrowRight className="w-4 h-4 text-[#1B1612]" />
      </Link>
    ) : (
      <Link
        href="/round-3"
        className="px-6 py-2.5 rounded-md bg-gradient-to-b from-[#E5C883] to-[#B08D4A] text-[#1B1612] border-2 border-[#D9B45F] font-serif-cinzel text-[14px] uppercase tracking-[0.14em] font-extrabold flex items-center gap-2 shadow-[0_0_20px_rgba(217,180,95,0.7)] cursor-pointer hover:brightness-110"
      >
        <span>PROCEED TO ROUND 3 // THE LIVING VAULT</span>
        <ArrowRight className="w-4 h-4 text-[#1B1612]" />
      </Link>
    );
  }
  if (status === 'checking') {
    return (
      <p className={`font-serif-cinzel text-[13px] font-bold uppercase tracking-wider ${text}`}>
        Checking Round 3 access…
      </p>
    );
  }
  if (status === 'error') {
    return (
      <div className="flex items-center gap-2 flex-wrap">
        <p className={`font-serif-cinzel text-[13px] font-bold uppercase tracking-wider ${text}`}>
          Round 2 sealed — Round 3 access could not be confirmed
        </p>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="btn-leather px-3 py-1.5 rounded font-serif-cinzel text-[12px] uppercase tracking-wider font-bold cursor-pointer"
          >
            Retry access check
          </button>
        ) : null}
      </div>
    );
  }
  return (
    <p className={`font-serif-cinzel text-[13px] font-bold uppercase tracking-wider ${text}`}>
      Round 2 completed — awaiting Round 3
    </p>
  );
};

/**
 * Small Gold Coin Icon (1 icon per 10 G allocated, purely for visual scale).
 */
const SmallGoldCoinSvg: React.FC = () => (
  <svg
    viewBox="0 0 16 16"
    className="w-3.5 h-3.5 shrink-0"
    aria-hidden="true"
  >
    <circle
      cx="8"
      cy="8"
      r="6.8"
      fill="#D9B45F"
      stroke="#6E4E16"
      strokeWidth="1.2"
    />
    <circle cx="8" cy="8" r="4.4" fill="#F7E396" />
  </svg>
);

export const TreasuryScreen: React.FC<TreasuryScreenProps> = ({
  gameState,
  borrowers,
  treasuryTotal,
  onEditBorrowerSlip,
  onJumpToCouncilFolder,
  onSealPortfolio,
  sealError = '',
  sealBlockedMessage = null,
  sealProgress = '',
  round3Access = null,
  round3AccessStatus = 'idle',
  onRetryRound3Access,
}) => {
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const [confirmSealOpen, setConfirmSealOpen] = useState(false);
  const [sealingAnim, setSealingAnim] = useState(false);
  const [sealBusy, setSealBusy] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);

  // Sum saved Approved allocations only (a borrower counts as Approved only when saved slip has allocation > 0, confirmed rate, and duration)
  const totalAllocated = borrowers.reduce((sum, b) => {
    const bState = gameState.borrowers[b.id];
    if (bState?.slipSaved && bState.savedDecision?.status === 'Approved') {
      return sum + bState.savedDecision.allocation;
    }
    return sum;
  }, 0);

  const isOverBudget = totalAllocated > treasuryTotal;
  const overBudgetAmount = Math.max(0, totalAllocated - treasuryTotal);
  // Remaining plaque never shows a negative number ("0 G" + "Over by X G" when over 400 G)
  const displayRemainingG = Math.max(0, treasuryTotal - totalAllocated);

  // Borrowers whose saved allocation exceeds their requested loan amount
  const borrowersAboveRequest = borrowers.filter((b) => {
    const bState = gameState.borrowers[b.id];
    const saved = bState?.savedDecision;
    return (
      bState?.slipSaved &&
      saved?.status === 'Approved' &&
      saved.allocation > b.declaredPetition.requestedLoan
    );
  });

  const complianceContradictions = borrowers.flatMap((borrower) => {
    const decision = gameState.borrowers[borrower.id]?.savedDecision;
    const warning = getComplianceContradictionWarning(
      decision?.complianceStamp,
      decision?.status === 'Approved' ? decision.allocation : 0,
    );
    return warning ? [{ borrower: borrower.fullName, warning }] : [];
  });

  // Borrowers that are not yet Approved or Rejected
  const unreviewedBorrowers = borrowers.filter((b) => {
    const status = getBorrowerReviewStatus(gameState.borrowers[b.id]);
    return status !== 'Approved' && status !== 'Rejected';
  });

  const decisionsReady =
    unreviewedBorrowers.length === 0 &&
    !isOverBudget &&
    borrowersAboveRequest.length === 0 &&
    !gameState.portfolioSealed;
  const canSealPortfolio = decisionsReady && !sealBlockedMessage;

  const handleConfirmFinalSeal = () => {
    if (sealBusy || gameState.portfolioSealed) return;
    setConfirmSealOpen(false);
    if (gameState.soundEnabled) playTreasuryConfirm();
    setSealingAnim(true);
    setSealBusy(true);
    window.setTimeout(() => {
      void (async () => {
        let ok = false;
        try {
          ok = await onSealPortfolio();
        } catch {
          ok = false;
        } finally {
          // Always leave the sealing state, whatever the outcome.
          if (mountedRef.current) {
            setSealingAnim(false);
            setSealBusy(false);
            if (ok) setShowReceiptModal(true);
          }
        }
      })();
    }, 420);
  };

  return (
    <div className="h-full min-h-0 w-full overflow-hidden flex flex-col justify-between px-4 py-2.5 gap-2 select-none font-sans-clean">
      {/* ====================================================================
          1. TOP: VAULT SCENE (~24% of height)
          Left: Same 400 G brass treasury disc & shrinking 3D coin stack as Council Table
          Right: Two large Ivory Marble plaques (#F3EEE2) — Allocated & Remaining
          ==================================================================== */}
      <section
        aria-label="Chamber Treasury Vault Summary"
        className="h-[23%] min-h-[142px] max-h-[188px] shrink-0 rounded-md bg-gradient-to-b from-[#2A1D17] to-[#1E1411] border-2 border-[#B08D4A]/85 px-5 py-2 shadow-xl flex items-center justify-between gap-5 relative overflow-hidden"
      >
        {/* Subtle Vault Chamber Arch Accent */}
        <div
          className="absolute inset-0 pointer-events-none opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(circle at 22% 50%, rgba(217, 180, 95, 0.35) 0%, transparent 55%)',
          }}
        />

        {/* LEFT: Same Brass Treasury Disc ("400 G") + Shrinking 3D Gold Coin Stack as on the Council Table */}
        <div className="flex items-center gap-4 z-10">
          <div className="relative w-32 h-32 xl:w-36 xl:h-36 shrink-0 rounded-full bg-gradient-to-b from-[#E5C883] via-[#B08D4A] to-[#6E501D] p-1.5 shadow-[0_10px_24px_rgba(10,6,4,0.85)] flex items-center justify-center">
            <div className="w-full h-full rounded-full bg-gradient-to-b from-[#2E2019] to-[#1D1410] border-2 border-[#D9B45F] flex flex-col items-center justify-between py-2 px-1.5 relative overflow-hidden">
              {/* Engraved Brass Ring */}
              <svg
                viewBox="0 0 140 140"
                className="absolute inset-1 w-[calc(100%-8px)] h-[calc(100%-8px)] pointer-events-none council-idle-ring"
                aria-hidden="true"
              >
                <circle
                  cx="70"
                  cy="70"
                  r="62"
                  fill="none"
                  stroke="#D9B45F"
                  strokeWidth="1.5"
                  strokeDasharray="8 6 2 6"
                  opacity="0.55"
                />
                <circle
                  cx="70"
                  cy="70"
                  r="54"
                  fill="none"
                  stroke="#B08D4A"
                  strokeWidth="1"
                  strokeDasharray="3 7"
                  opacity="0.4"
                />
              </svg>

              <span className="font-mono-tabular text-[10px] uppercase tracking-[0.18em] text-[#EADFC4]/90 z-10 leading-none">
                Chamber Treasury
              </span>

              {/* Exact Same Coin-Stack Component & Function Used on the Council Table */}
              <div className="scale-90 xl:scale-100 origin-center z-10">
                <TreasuryShrinkingCoinStack
                  totalSavedApprovedG={totalAllocated}
                  treasuryTotal={treasuryTotal}
                  animateDrop={!gameState.reducedMotion}
                />
              </div>

              {/* Engraved "400 G" Label */}
              <div className="z-10 px-2.5 py-0.5 rounded bg-gradient-to-b from-[#D9B45F] to-[#9E782F] border border-[#F3EEE2]/60 shadow">
                <span className="font-mono-tabular text-[15px] font-bold text-[#1B1612] tracking-wider leading-none block">
                  {treasuryTotal} G
                </span>
              </div>
            </div>
          </div>

          <div>
            <div className="font-serif-cinzel text-[13px] uppercase tracking-[0.18em] text-[#D9B45F] font-bold">
              Gringotts Credit Council
            </div>
            <h1 className="font-serif-cinzel text-xl xl:text-2xl font-bold text-[#F3EEE2] tracking-wide mt-0.5">
              Chamber Reserve &amp; Portfolio Ledger
            </h1>
            <p className="text-[15px] text-[#EADFC4]/90 mt-1">
              Total Chamber Reserve:{' '}
              <strong className="font-mono-tabular text-[#D9B45F]">
                {treasuryTotal} G
              </strong>
            </p>
          </div>
        </div>

        {/* RIGHT: Two Large Ivory Marble Plaques (#F3EEE2) — Allocated & Remaining */}
        <div className="flex items-stretch gap-4 z-10">
          {/* Plaque 1: Allocated */}
          <div className="ivory-marble-panel min-w-[200px] xl:min-w-[235px] px-5 py-3 rounded-md border-2 border-[#B08D4A] flex flex-col justify-between">
            <span className="font-serif-cinzel text-[13px] uppercase tracking-widest font-bold text-[#3A2A22]">
              Allocated
            </span>
            <div className="font-mono-tabular text-[28px] xl:text-[32px] font-bold text-[#1B1612] leading-tight mt-1">
              {totalAllocated} G
            </div>
          </div>

          {/* Plaque 2: Remaining (Shows "0 G" + "Over by X G" with a gold border if total > 400 G, never red or negative) */}
          <div
            className={`ivory-marble-panel min-w-[230px] xl:min-w-[265px] px-5 py-3 rounded-md flex flex-col justify-between ${
              isOverBudget
                ? 'border-2 border-[#D9B45F] ring-3 ring-[#D9B45F]/75'
                : 'border-2 border-[#B08D4A]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-serif-cinzel text-[13px] uppercase tracking-widest font-bold text-[#3A2A22]">
                Remaining
              </span>
              {isOverBudget && (
                <span className="px-2 py-0.5 rounded bg-[#2A1D17] text-[#D9B45F] border border-[#D9B45F] font-mono-tabular text-[13px] font-bold">
                  Over by {overBudgetAmount} G
                </span>
              )}
            </div>
            <div className="font-mono-tabular text-[28px] xl:text-[32px] font-bold text-[#1B1612] leading-tight mt-1">
              {displayRemainingG} G
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          2. MIDDLE: BRIGHT PARCHMENT LEDGER TABLE (~56% of height)
          Six fixed-order rows filling available height, dark ink (#1B1612) on bright parchment (#EADFC4)
          ==================================================================== */}
      <section
        aria-label="Six Borrower Petitions Ledger"
        className="flex-1 min-h-0 rounded-md parchment-sheet border-2 border-[#7A5824] flex flex-col overflow-hidden"
      >
        {/* Table Column Headers (Labels >= 13px, Dark Ink #1B1612) */}
        <div
          role="row"
          className="h-9 xl:h-10 shrink-0 bg-[#DFCFAA] border-b-2 border-[#7A5824] px-3 flex items-center font-serif-cinzel text-[13px] font-bold uppercase tracking-wider text-[#1B1612]"
        >
          <div className="w-[24%] pr-2">Borrower</div>
          <div className="w-[9%] text-right pr-3">Requested</div>
          <div className="w-[14%] text-center px-1">Status</div>
          <div className="w-[14%] px-2">Compliance</div>
          <div className="w-[15%] px-2">Allocated</div>
          <div className="w-[6%] text-center">Rate</div>
          <div className="w-[6%] text-center">Duration</div>
          <div className="w-[12%] text-right pl-2">Action</div>
        </div>

        {/* Six Equal-Height Ledger Rows Filling the Available Space */}
        <div className="flex-1 min-h-0 flex flex-col divide-y divide-[#7A5824]/40">
          {borrowers.map((borrower, idx) => {
            const bState = gameState.borrowers[borrower.id];
            const status = getBorrowerReviewStatus(bState);
            const saved = bState?.savedDecision;
            const wax =
              NEUTRAL_WAX_PALETTE[borrower.id] ?? NEUTRAL_WAX_PALETTE.elara;

            const isApproved = status === 'Approved';
            const isRejected = status === 'Rejected';
            const isInProgress = status === 'In progress';
            const isNotReviewed = status === 'Not reviewed';
            const isDimmedRow = isInProgress || isNotReviewed;

            const savedAllocation = isApproved && saved ? saved.allocation : 0;
            const rowExceedsRequest =
              isApproved &&
              savedAllocation > borrower.declaredPetition.requestedLoan;

            // 1 gold coin icon per 10 G allocated (visual size only)
            const visualCoinCount = isApproved
              ? Math.min(16, Math.max(1, Math.floor(savedAllocation / 10)))
              : 0;

            const shortCompliance =
              isApproved || isRejected
                ? getComplianceDecisionLabel(saved?.complianceStamp)
                : '—';
            const fullComplianceTooltip =
              isApproved || isRejected
                ? saved?.complianceStamp ?? undefined
                : undefined;

            const handleRowTrigger = () => {
              if (gameState.portfolioSealed) return;
              if (gameState.soundEnabled) playDocumentMove();
              if (isNotReviewed) {
                onJumpToCouncilFolder(borrower.id);
              } else {
                onEditBorrowerSlip(borrower.id);
              }
            };

            return (
              <div
                key={borrower.id}
                role="row"
                tabIndex={gameState.portfolioSealed ? -1 : 0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleRowTrigger();
                  }
                }}
                className={`flex-1 min-h-0 px-3 flex items-center transition-transform duration-150 hover:-translate-y-[1px] focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#7A5824] ${
                  isDimmedRow
                    ? 'bg-[#DFD2B5]/80 text-[#2B2118]'
                    : 'bg-transparent hover:bg-[#F3EEE2]/50 text-[#1B1612]'
                }`}
              >
                {/* 1. BORROWER: Wax Seal (same emblem & colour as Council Table) + Full Name (16px) + Business Name (13px) */}
                <div className="w-[24%] pr-2 flex items-center gap-2.5">
                  <div
                    className="w-8 h-8 xl:w-9 xl:h-9 rounded-full shrink-0 flex items-center justify-center shadow-sm"
                    style={{
                      backgroundColor: wax.waxFill,
                      border: `2px solid ${wax.waxRim}`,
                    }}
                    title={`${borrower.fullName} — ${wax.label}`}
                  >
                    <SealMotifIcon
                      motif={borrower.sealMotif}
                      strokeColor={wax.emblemStroke}
                    />
                  </div>
                  <div className="leading-tight">
                    <div className="text-[16px] font-bold text-[#1B1612]">
                      {borrower.fullName}
                    </div>
                    <div className="text-[13px] font-medium text-[#3A2A22]">
                      {borrower.enterpriseName}
                    </div>
                  </div>
                </div>

                {/* 2. REQUESTED */}
                <div className="w-[9%] text-right pr-3 font-mono-tabular text-[15px] font-bold text-[#1B1612]">
                  {borrower.declaredPetition.requestedLoan} G
                </div>

                {/* 3. STATUS: Ink Stamp (Presses in once on screen open) */}
                <div className="w-[14%] text-center px-1">
                  <span
                    style={{ animationDelay: `${idx * 35}ms` }}
                    className={`inline-block px-2.5 py-0.5 rounded-xs font-serif-cinzel text-[13px] font-bold uppercase tracking-wider animate-treasury-stamp-open ${
                      isApproved
                        ? 'stamp-approved'
                        : isRejected
                        ? 'stamp-rejected'
                        : isInProgress
                        ? 'text-[#3A2A22] border-2 border-[#594133] bg-[#EADFC4]'
                        : 'text-[#4A3B31] border border-dashed border-[#594133]/80 bg-[#F3EEE2]/60'
                    }`}
                  >
                    {isApproved
                      ? 'APPROVED'
                      : isRejected
                      ? 'REJECTED'
                      : isInProgress
                      ? 'IN PROGRESS'
                      : 'NOT REVIEWED'}
                  </span>
                </div>

                {/* 4. COMPLIANCE: Participant-facing label + full stored policy wording in tooltip */}
                <div className="w-[14%] px-2">
                  {shortCompliance !== '—' ? (
                    <span
                      title={fullComplianceTooltip}
                      className="text-[15px] font-semibold text-[#1B1612] border-b border-dotted border-[#594133] cursor-help leading-tight inline-block"
                    >
                      {shortCompliance}
                    </span>
                  ) : (
                    <span className="text-[15px] font-medium text-[#4A3B31]">
                      —
                    </span>
                  )}
                </div>

                {/* 5. ALLOCATED: Saved value in G + 1 gold coin icon per 10 G (or "0 G" for Rejected, "—" for Unsaved) */}
                <div className="w-[15%] px-2 flex flex-col justify-center">
                  {isApproved && saved ? (
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono-tabular text-[15px] font-bold text-[#1B1612]">
                        {saved.allocation} G
                      </span>
                      <div
                        className="flex items-center gap-0.5 flex-wrap max-w-[105px]"
                        title={`${visualCoinCount} coin icon${
                          visualCoinCount === 1 ? '' : 's'
                        } (1 per 10 G)`}
                      >
                        {Array.from({ length: visualCoinCount }).map((_, cIdx) => (
                          <SmallGoldCoinSvg key={cIdx} />
                        ))}
                      </div>
                    </div>
                  ) : isRejected ? (
                    <span className="font-mono-tabular text-[15px] font-bold text-[#1B1612]">
                      0 G
                    </span>
                  ) : (
                    <span className="font-mono-tabular text-[15px] font-medium text-[#4A3B31]">
                      —
                    </span>
                  )}

                  {/* Neutral warning note if single allocation is above that borrower's requested amount */}
                  {rowExceedsRequest && (
                    <span className="text-[13px] font-semibold text-[#3A2A22] bg-[#D9B45F]/35 border border-[#7A5824] rounded px-1.5 py-0.2 mt-0.5 inline-block w-fit leading-tight">
                      Above requested ({borrower.declaredPetition.requestedLoan} G)
                    </span>
                  )}
                </div>

                {/* 6. RATE */}
                <div className="w-[6%] text-center font-mono-tabular text-[15px] font-bold text-[#1B1612]">
                  {isApproved && saved && saved.ratePercent !== null ? (
                    <span>{saved.ratePercent}%</span>
                  ) : (
                    <span className="font-medium text-[#4A3B31]">—</span>
                  )}
                </div>

                {/* 7. DURATION */}
                <div className="w-[6%] text-center font-mono-tabular text-[15px] font-bold text-[#1B1612]">
                  {isApproved && saved && saved.durationMonths !== null ? (
                    <span>{saved.durationMonths} mo</span>
                  ) : (
                    <span className="font-medium text-[#4A3B31]">—</span>
                  )}
                </div>

                {/* 8. ACTION: Edit button (Approved/Rejected), "Continue in the Decision Slip" (In progress), or "Select from the Council Table" (Not reviewed) */}
                <div className="w-[12%] text-right pl-2 flex items-center justify-end">
                  {isApproved || isRejected ? (
                    <button
                      type="button"
                      disabled={gameState.portfolioSealed}
                      onClick={() => {
                        if (gameState.soundEnabled) playDocumentMove();
                        onEditBorrowerSlip(borrower.id);
                      }}
                      className={`px-3 py-1 rounded font-serif-cinzel text-[13px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 border transition-colors ${
                        gameState.portfolioSealed
                          ? 'bg-[#DFCFAA] text-[#594133]/60 border-[#7A5824]/40 cursor-not-allowed'
                          : 'btn-leather text-[#F3EEE2] cursor-pointer'
                      }`}
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[#D9B45F]" />
                      <span>Edit</span>
                    </button>
                  ) : isInProgress ? (
                    <button
                      type="button"
                      disabled={gameState.portfolioSealed}
                      onClick={() => {
                        if (gameState.soundEnabled) playDocumentMove();
                        onEditBorrowerSlip(borrower.id);
                      }}
                      className={`text-[13px] font-bold underline text-right leading-tight ${
                        gameState.portfolioSealed
                          ? 'text-[#594133]/60 cursor-not-allowed'
                          : 'text-[#1B1612] hover:text-[#7A5824] cursor-pointer'
                      }`}
                    >
                      Continue in the Decision Slip
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={gameState.portfolioSealed}
                      onClick={() => {
                        if (gameState.soundEnabled) playDocumentMove();
                        onJumpToCouncilFolder(borrower.id);
                      }}
                      className={`text-[13px] font-bold underline text-right leading-tight ${
                        gameState.portfolioSealed
                          ? 'text-[#594133]/60 cursor-not-allowed'
                          : 'text-[#1B1612] hover:text-[#7A5824] cursor-pointer'
                      }`}
                    >
                      Select from the Council Table
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ====================================================================
          3. BOTTOM: THE SEAL STATION (~20% of height)
          Large brass seal press with SEAL THE TREASURY PORTFOLIO, clickable unreviewed borrower links,
          short wax-drop & brass-stamp animation (<450ms), and disabled SEALED state + View receipt link
          ==================================================================== */}
      <section
        aria-label="Final Seal Station"
        className="h-[19%] min-h-[104px] max-h-[138px] shrink-0 rounded-md bg-gradient-to-b from-[#2A1D17] to-[#1E1411] border-2 border-[#B08D4A] px-5 py-2.5 shadow-xl flex items-center justify-between gap-5 relative"
      >
        {/* LEFT: Seal Readiness Message / Clickable Borrower Links / Sealed Verdict Status */}
        <div className="flex-1 min-w-0 flex flex-col justify-center">
          {gameState.portfolioSealed ? (
            <div className="space-y-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="px-2 py-0.5 rounded bg-[#D9B45F] text-[#1B1612] font-mono-tabular text-[13px] font-bold uppercase tracking-wider">
                  PORTFOLIO SEALED
                </span>
                <span className="font-serif-cinzel text-lg font-bold text-[#F3EEE2]">
                  Round 2 contract recorded. Proceed to Round 3.
                </span>
              </div>
              <div className="text-[15px] text-[#EADFC4] font-mono-tabular">
                Receipt:{' '}
                <strong className="text-[#D9B45F]">
                  {gameState.sealedReferenceCode}
                </strong>{' '}
                · Sealed at {gameState.sealedTimestamp}
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              {unreviewedBorrowers.length > 0 && (
                <div className="text-[15px] text-[#F3EEE2] flex items-center flex-wrap gap-x-1.5 gap-y-1">
                  <span className="font-semibold text-[#EADFC4]">
                    {unreviewedBorrowers.length}{' '}
                    {unreviewedBorrowers.length === 1
                      ? 'borrower not reviewed:'
                      : 'borrowers not reviewed:'}
                  </span>
                  {unreviewedBorrowers.map((b, idx) => (
                    <React.Fragment key={b.id}>
                      <button
                        type="button"
                        onClick={() => {
                          if (gameState.soundEnabled) playDocumentMove();
                          onJumpToCouncilFolder(b.id);
                        }}
                        className="text-[15px] font-bold text-[#D9B45F] hover:text-[#F3EEE2] underline cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#D9B45F] rounded px-1"
                        title={`Highlight ${b.fullName} on the Council Table`}
                      >
                        {b.fullName}
                      </button>
                      {idx < unreviewedBorrowers.length - 1 && (
                        <span className="text-[#EADFC4]">,</span>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              )}

              {isOverBudget && (
                <div className="text-[15px] font-bold text-[#D9B45F]">
                  Over by {overBudgetAmount} G
                </div>
              )}

              {borrowersAboveRequest.length > 0 && (
                <div className="text-[15px] text-[#EADFC4]">
                  Allocation above requested amount:{' '}
                  <strong className="text-[#D9B45F]">
                    {borrowersAboveRequest.map((b) => b.fullName).join(', ')}
                  </strong>
                </div>
              )}

              {canSealPortfolio && (
                <div className="text-[15px] font-semibold text-[#F3EEE2]">
                  All six borrower petitions have a saved decision within the {treasuryTotal} G reserve. Ready to seal the portfolio.
                </div>
              )}

              {sealBlockedMessage && !gameState.portfolioSealed ? (
                <div role="status" className="mt-2 rounded border border-[#D9B45F] bg-[#2A1D17] px-3 py-2 text-[14px] text-[#F3EEE2]">
                  <strong className="text-[#D9B45F]">Sealing unavailable:</strong> {sealBlockedMessage}
                </div>
              ) : null}

              {sealError && sealError !== sealBlockedMessage ? (
                <div role="alert" className="mt-2 rounded border border-[#D9B45F] bg-[#2A1D17] px-3 py-2 text-[14px] text-[#F3EEE2]">
                  <strong className="text-[#D9B45F]">Seal failed:</strong> {sealError}
                </div>
              ) : null}
            </div>
          )}
        </div>

        {/* RIGHT: Large Brass Seal Press Housing */}
        <div className="flex items-center gap-4 shrink-0">
          {/* Short <450ms Wax-Drop and Brass-Stamp Animation on Seal Confirmation */}
          {sealingAnim && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded bg-[#1E1411] border border-[#D9B45F]">
              <div className="w-8 h-8 rounded-full bg-[#B08D4A] border-2 border-[#F3EEE2] flex items-center justify-center animate-treasury-wax-drop">
                <Stamp className="w-4 h-4 text-[#1B1612] animate-treasury-brass-stamp" />
              </div>
              <span className="font-serif-cinzel text-[13px] font-bold uppercase tracking-wider text-[#D9B45F]">
                Sealing...
              </span>
              {sealProgress ? (
                <span role="status" aria-live="polite" className="max-w-[260px] text-[12px] text-[#F3EEE2]">
                  {sealProgress}
                </span>
              ) : null}
            </div>
          )}

          {gameState.portfolioSealed ? (
            <div className="flex items-center gap-3.5 flex-wrap">
              <button
                type="button"
                onClick={() => setShowReceiptModal(true)}
                className="text-[15px] font-bold text-[#D9B45F] hover:text-[#F3EEE2] underline inline-flex items-center gap-1.5 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#D9B45F] rounded px-2 py-1"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#D9B45F]" />
                <span>View receipt</span>
              </button>

              <button
                type="button"
                disabled
                className="px-5 py-2.5 rounded-md bg-gradient-to-b from-[#B08D4A] to-[#7A5824] text-[#1B1612] border-2 border-[#D9B45F] font-serif-cinzel text-[14px] uppercase tracking-[0.14em] font-bold flex items-center gap-2 shadow-md cursor-not-allowed opacity-90"
              >
                <Lock className="w-4 h-4 text-[#1B1612]" />
                <span>SEALED</span>
              </button>

              <Round3AccessNotice
                canAccess={Boolean(round3Access?.can_access)}
                status={round3AccessStatus}
                onRetry={onRetryRound3Access}
                tone="dark"
              />
            </div>
          ) : (
            <button
              type="button"
              disabled={!canSealPortfolio || sealBusy}
              onClick={() => setConfirmSealOpen(true)}
              className={`px-6 py-3.5 rounded-md font-serif-cinzel text-[15px] uppercase tracking-[0.12em] font-bold flex items-center gap-2.5 transition-transform duration-150 ${
                canSealPortfolio && !sealBusy
                  ? 'btn-gold-primary ring-3 ring-[#D9B45F]/80 shadow-[0_0_24px_rgba(217,180,95,0.55)] cursor-pointer hover:-translate-y-[1px]'
                  : 'bg-gradient-to-b from-[#C8A55F] to-[#967334] text-[#1B1612] border-2 border-[#E5C883] shadow-md cursor-not-allowed'
              }`}
            >
              {canSealPortfolio && !sealBusy ? (
                <Stamp className="w-5 h-5 text-[#1B1612]" />
              ) : (
                <Lock className="w-5 h-5 text-[#1B1612]" />
              )}
              <span>{sealBusy ? 'SEALING PORTFOLIO…' : 'SEAL THE TREASURY PORTFOLIO'}</span>
            </button>
          )}
        </div>
      </section>

      {/* ====================================================================
          CONFIRMATION DIALOG FOR FINAL SEAL
          ==================================================================== */}
      {confirmSealOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-seal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-lg rounded-md parchment-sheet border-4 border-[#7A5824] p-6 text-[#1B1612] shadow-2xl">
            <div className="flex items-center gap-2.5 pb-3 border-b-2 border-[#7A5824]">
              <Stamp className="w-6 h-6 text-[#7A5824]" />
              <h2
                id="confirm-seal-title"
                className="font-serif-cinzel text-lg uppercase tracking-wider font-bold text-[#1B1612]"
              >
                Seal the Treasury Portfolio?
              </h2>
            </div>

            <p className="text-[15px] text-[#1B1612] leading-relaxed mt-3">
              This decision is <strong>final for the round</strong>. Pressing the Grand Council Seal will lock all six borrower Decision Slips with{' '}
              <strong className="font-mono-tabular">{totalAllocated} G</strong> allocated and{' '}
              <strong className="font-mono-tabular">{displayRemainingG} G</strong> remaining in the chamber reserve.
            </p>

            {complianceContradictions.length > 0 ? (
              <div role="alert" className="mt-4 rounded border-2 border-[#8E6E34] bg-[#E5C883]/35 px-3 py-2 text-[#1B1612]">
                <strong className="font-serif-cinzel text-[13px] uppercase tracking-wide">
                  Review compliance decisions
                </strong>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-[13px] leading-snug">
                  {complianceContradictions.map((item) => (
                    <li key={item.borrower}>
                      <strong>{item.borrower}:</strong> {item.warning}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[12px] font-semibold">
                  You may still confirm and seal the portfolio without changing these choices.
                </p>
              </div>
            ) : null}

            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmSealOpen(false)}
                className="btn-leather px-4 py-2 rounded font-serif-cinzel text-[13px] uppercase tracking-wider font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sealBusy}
                onClick={handleConfirmFinalSeal}
                className="btn-gold-primary px-5 py-2 rounded font-serif-cinzel text-[13px] uppercase tracking-wider font-bold cursor-pointer disabled:opacity-60"
              >
                {sealBusy ? 'Sealing…' : 'Confirm & Seal Portfolio'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          OFFICIAL ROUND 2 RECEIPT MODAL
          ==================================================================== */}
      {showReceiptModal && gameState.portfolioSealed && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="official-receipt-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <div className="w-full max-w-2xl rounded-md parchment-sheet border-4 border-[#7A5824] p-6 text-[#1B1612] shadow-2xl max-h-[88vh] flex flex-col justify-between overflow-y-auto">
            <div>
              <div className="flex items-start justify-between gap-4 pb-3 border-b-2 border-[#7A5824]">
                <div>
                  <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded bg-[#2A1D17] text-[#D9B45F] border border-[#B08D4A] font-mono-tabular text-[13px] font-bold uppercase tracking-wider">
                    Official Round 2 Receipt
                  </div>
                  <h2
                    id="official-receipt-title"
                    className="font-serif-cinzel text-2xl font-bold text-[#1B1612] mt-1.5"
                  >
                    Portfolio sealed. Round 3 borrowers unlocked from this contract.
                  </h2>
                </div>
                <div className="text-right font-mono-tabular text-[13px] text-[#3A2A22]">
                  <div className="font-bold text-[15px] text-[#1B1612]">
                    {gameState.sealedReferenceCode}
                  </div>
                  <div>{gameState.sealedTimestamp}</div>
                </div>
              </div>

              <div className="my-3.5 flex items-center justify-between px-4 py-2.5 rounded ivory-marble-panel border border-[#7A5824] font-mono-tabular text-[15px] font-bold text-[#1B1612]">
                    <span>Chamber Reserve: {treasuryTotal} G</span>
                <span>Allocated: {totalAllocated} G</span>
                <span>Remaining: {displayRemainingG} G</span>
              </div>

              <table className="w-full text-left border-collapse text-[15px] border border-[#7A5824]">
                <thead>
                  <tr className="bg-[#DFCFAA] text-[#1B1612] font-serif-cinzel text-[13px] uppercase border-b border-[#7A5824]">
                    <th className="py-2 px-3">Borrower</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3">Compliance</th>
                    <th className="py-2 px-3 text-right">Allocated</th>
                    <th className="py-2 px-3 text-center">Rate</th>
                    <th className="py-2 px-3 text-center">Duration</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#7A5824]/40">
                  {borrowers.map((b) => {
                    const sd = gameState.borrowers[b.id]?.savedDecision;
                    const isApp = sd?.status === 'Approved';
                    return (
                      <tr key={b.id} className="bg-[#F3EEE2]/70">
                        <td className="py-2 px-3">
                          <div className="font-bold text-[#1B1612]">{b.fullName}</div>
                          <div className="text-[13px] text-[#3A2A22]">
                            {b.enterpriseName}
                          </div>
                        </td>
                        <td className="py-2 px-3 font-serif-cinzel text-[13px] font-bold">
                          {sd?.status ?? 'Not reviewed'}
                        </td>
                        <td
                          className="py-2 px-3 text-[14px]"
                          title={sd?.complianceStamp ?? undefined}
                        >
                          {getComplianceDecisionLabel(sd?.complianceStamp)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono-tabular font-bold">
                          {isApp && sd ? `${sd.allocation} G` : '0 G'}
                        </td>
                        <td className="py-2 px-3 text-center font-mono-tabular">
                          {isApp && sd?.ratePercent !== null
                            ? `${sd?.ratePercent}%`
                            : '—'}
                        </td>
                        <td className="py-2 px-3 text-center font-mono-tabular">
                          {isApp && sd?.durationMonths !== null
                            ? `${sd?.durationMonths} mo`
                            : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="pt-4 mt-4 border-t border-[#7A5824] flex items-center justify-between gap-4 flex-wrap">
              <span className="text-[13px] text-[#3A2A22] font-medium">
                Authoritative receipt generated by the FinQuest Round 2 service.
              </span>
              <div className="flex items-center gap-3">
                <Round3AccessNotice
                  canAccess={Boolean(round3Access?.can_access)}
                  status={round3AccessStatus}
                  onRetry={onRetryRound3Access}
                  tone="light"
                  compact
                />
                <button
                  type="button"
                  onClick={() => setShowReceiptModal(false)}
                  className="btn-leather px-4 py-2 rounded font-serif-cinzel text-[13px] uppercase tracking-wider font-bold cursor-pointer shrink-0"
                >
                  Close Receipt
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
