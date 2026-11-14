import React, { useState, useRef, useMemo } from 'react';
import {
  Check,
  Flag,
  Lock,
  Unlock,
  Plus,
  Minus,
  Feather,
  ArrowLeft,
  Paperclip,
  Stamp,
  Ban,
} from 'lucide-react';
import type { BorrowerScenario } from '../data/contracts';
import {
  BorrowerWorkspaceState,
  ComplianceStampOption,
  ManualCalculations,
} from '../types/gameState';
import {
  playContractSeal,
  playDialDetent,
  playDocumentMove,
} from '../lib/soundEffects';
import {
  getComplianceContradictionWarning,
  getComplianceDecisionLabel,
} from '../lib/complianceDecision';

interface DecisionSlipScreenProps {
  borrower: BorrowerScenario;
  borrowers: BorrowerScenario[];
  treasuryTotal: number;
  borrowerState: BorrowerWorkspaceState;
  allBorrowers: Record<string, BorrowerWorkspaceState>;
  portfolioSealed: boolean;
  hasPlayedFullSlipSealInSession: boolean;
  reducedMotion: boolean;
  onUpdateCalculation: (field: keyof ManualCalculations, value: string) => void;
  onToggleRecheckFlag: (field: keyof ManualCalculations) => void;
  onSelectComplianceStamp: (stamp: ComplianceStampOption) => void;
  onToggleCiteDoc: (docId: string) => void;
  onUpdateCiteWhy: (docId: string, why: string) => void;
  onSelectRate: (rate: number) => void;
  onToggleRateLock: (locked: boolean) => void;
  onSelectDuration: (months: 3 | 6 | 9) => void;
  onUpdateAllocation: (value: string) => void;
  onToggleReject: (rejected: boolean) => void;
  onUpdateSignature: (sig: string) => void;
  onSaveSlip: () => void;
  onBackToCouncil: () => void;
  soundEnabled: boolean;
}

const CALCULATION_FIELDS: {
  key: keyof ManualCalculations;
  label: string;
  unit: 'G' | '%';
}[] = [
  { key: 'fcf', label: 'FCF', unit: 'G' },
  { key: 'maxPayment', label: 'Max Payment', unit: 'G' },
  { key: 'paymentBurden', label: 'Payment Burden', unit: '%' },
  { key: 'pd', label: 'PD', unit: '%' },
  { key: 'lgd', label: 'LGD', unit: '%' },
  { key: 'ltv', label: 'LTV', unit: '%' },
  { key: 'ecl', label: 'ECL', unit: 'G' },
  { key: 'expectedNetProfit', label: 'Expected Net Profit', unit: 'G' },
];

const COMPLIANCE_STAMP_OPTIONS: ComplianceStampOption[] = [
  'Eligible under the published policy',
  'Restricted under the published policy',
  'Insufficient evidence for a definitive conclusion',
];

const RATE_TICKS = Array.from({ length: 16 }, (_, i) => i + 5); // 5% to 20% in 1% steps

/**
 * Ornate Aged-Brass Book Corner Bracket SVG
 */
const BrassBookCorner: React.FC<{ position: 'tl' | 'tr' | 'bl' | 'br' }> = ({
  position,
}) => {
  const rotation =
    position === 'tl'
      ? 'rotate(0)'
      : position === 'tr'
      ? 'rotate(90)'
      : position === 'br'
      ? 'rotate(180)'
      : 'rotate(270)';
  const posClass =
    position === 'tl'
      ? 'top-0 left-0'
      : position === 'tr'
      ? 'top-0 right-0'
      : position === 'br'
      ? 'bottom-0 right-0'
      : 'bottom-0 left-0';

  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      className={`absolute ${posClass} pointer-events-none z-20`}
      style={{ transform: rotation }}
      aria-hidden="true"
    >
      <path
        d="M0 0 L22 0 L18 4 L4 4 L4 18 L0 22 Z"
        fill="#B08D4A"
        stroke="#1E1411"
        strokeWidth="0.8"
      />
      <circle cx="6.5" cy="6.5" r="1.4" fill="#1E1411" />
    </svg>
  );
};

export const DecisionSlipScreen: React.FC<DecisionSlipScreenProps> = ({
  borrower,
  borrowers,
  treasuryTotal,
  borrowerState,
  allBorrowers,
  portfolioSealed,
  hasPlayedFullSlipSealInSession,
  reducedMotion,
  onUpdateCalculation,
  onToggleRecheckFlag,
  onSelectComplianceStamp,
  onToggleCiteDoc,
  onUpdateCiteWhy,
  onSelectRate,
  onToggleRateLock,
  onSelectDuration,
  onUpdateAllocation,
  onToggleReject,
  onUpdateSignature,
  onSaveSlip,
  onBackToCouncil,
  soundEnabled,
}) => {
  // Animation states (only triggered by user action, NEVER on mount or reopen)
  const [stampAnimTrigger, setStampAnimTrigger] = useState(0);
  const [activePressedStamp, setActivePressedStamp] =
    useState<ComplianceStampOption | null>(null);
  const [confirmRejectPrompt, setConfirmRejectPrompt] = useState(false);
  const [rejectedStampJustPressed, setRejectedStampJustPressed] = useState(false);
  const [sealAnimMode, setSealAnimMode] = useState<'none' | 'full' | 'short'>('none');
  const [isSealingInProgress, setIsSealingInProgress] = useState(false);

  // Refs for keyboard Enter-to-next and Missing Checklist jump links
  const calcInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const firstStampRef = useRef<HTMLButtonElement | null>(null);
  const rateDialRef = useRef<HTMLDivElement | null>(null);
  const confirmRateBtnRef = useRef<HTMLButtonElement | null>(null);
  const firstDurationBtnRef = useRef<HTMLButtonElement | null>(null);
  const allocationInputRef = useRef<HTMLInputElement | null>(null);
  const signatureInputRef = useRef<HTMLInputElement | null>(null);

  const maxRequest = borrower.declaredPetition.requestedLoan;

  // =========================================================================
  // STEP 1 LOGIC: 8 Decimal Ledger Lines, Recheck Flags & Evidence Shelf
  // =========================================================================
  const handleDecimalCalcInput = (key: keyof ManualCalculations, raw: string) => {
    if (portfolioSealed) return;
    // Allow digits, at most one decimal point, and optional leading minus; never round, clamp, or auto-correct
    if (raw === '' || /^-?\d*\.?\d*$/.test(raw)) {
      onUpdateCalculation(key, raw);
    }
  };

  const filledCalcCount = CALCULATION_FIELDS.filter(
    (f) => borrowerState.calculations[f.key].trim() !== ''
  ).length;
  const allEightCalcsFilled = filledCalcCount === 8;

  const pinnedDocs = useMemo(
    () =>
      borrower.documents.filter((d) => borrowerState.pinnedDocIds.includes(d.id)),
    [borrower.documents, borrowerState.pinnedDocIds]
  );

  const attachedDocsList = useMemo(
    () =>
      borrower.documents.filter((d) => borrowerState.citedDocs[d.id]?.cited),
    [borrower.documents, borrowerState.citedDocs]
  );

  // =========================================================================
  // STEP 2 LOGIC: Compliance Stamps, Rate Dial, Duration, Allocation, Reject
  // =========================================================================
  const handlePickComplianceStamp = (stamp: ComplianceStampOption) => {
    if (portfolioSealed) return;
    if (soundEnabled) playContractSeal();
    setActivePressedStamp(stamp);
    setStampAnimTrigger((prev) => prev + 1);
    onSelectComplianceStamp(stamp);
  };

  const isRejected = borrowerState.isRejected;

  const handleSetRate = (rate: number) => {
    if (portfolioSealed || isRejected || borrowerState.rateLocked) return;
    const clamped = Math.max(5, Math.min(20, rate));
    if (soundEnabled) playDialDetent();
    onSelectRate(clamped);
  };

  const handleStepRate = (delta: number) => {
    if (portfolioSealed || isRejected || borrowerState.rateLocked) return;
    const base = borrowerState.ratePercent ?? (delta > 0 ? 4 : 21);
    const next = Math.max(5, Math.min(20, base + delta));
    handleSetRate(next);
  };

  const handleDialKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (portfolioSealed || isRejected || borrowerState.rateLocked) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      handleStepRate(1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      handleStepRate(-1);
    }
  };

  // Allocation parsing & rule-based limits (whole number 0..maxRequest; gold border if outside)
  const rawAllocTrimmed = borrowerState.allocationInput.trim();
  const parsedAllocation =
    rawAllocTrimmed === '' || !/^-?\d+$/.test(rawAllocTrimmed)
      ? NaN
      : Number(rawAllocTrimmed);

  const isAllocationOutOfBounds =
    rawAllocTrimmed !== '' &&
    (Number.isNaN(parsedAllocation) ||
      parsedAllocation < 0 ||
      parsedAllocation > maxRequest);

  const complianceContradictionWarning = getComplianceContradictionWarning(
    borrowerState.complianceStamp,
    isRejected || Number.isNaN(parsedAllocation) ? 0 : parsedAllocation,
  );

  const handleStepAllocation = (delta: number) => {
    if (portfolioSealed || isRejected) return;
    const current = Number.isNaN(parsedAllocation) ? 0 : parsedAllocation;
    const next = Math.max(0, Math.min(maxRequest, current + delta));
    if (soundEnabled) playDialDetent();
    onUpdateAllocation(String(next));
  };

  const handleQuickChipAllocation = (target: number) => {
    if (portfolioSealed || isRejected) return;
    if (soundEnabled) playDialDetent();
    onUpdateAllocation(String(target));
  };

  // Coin heap math: 1 coin = 2 G (capped at 12 coins); if maxRequest > 24 G, 1 coin = 4 G (capped at 12 coins)
  const coinScale = maxRequest > 24 ? 4 : 2;
  const validAllocForCoins =
    !Number.isNaN(parsedAllocation) && parsedAllocation > 0
      ? Math.min(maxRequest, parsedAllocation)
      : 0;
  const coinCount =
    validAllocForCoins > 0
      ? Math.min(12, Math.max(1, Math.round(validAllocForCoins / coinScale)))
      : 0;

  // "Treasury remaining: N G" = 400 minus saved allocations of OTHER borrowers only
  const otherBorrowersAllocated = useMemo(() => {
    return borrowers.reduce((sum, b) => {
      if (b.id === borrower.id) return sum;
      const otherState = allBorrowers[b.id];
      if (
        otherState?.slipSaved &&
        otherState.savedDecision?.status === 'Approved'
      ) {
        return sum + otherState.savedDecision.allocation;
      }
      return sum;
    }, 0);
  }, [allBorrowers, borrower.id, borrowers]);

  const treasuryRemainingOtherBorrowers =
    treasuryTotal - otherBorrowersAllocated;

  // =========================================================================
  // STEP 3 LOGIC: Missing Checklist, Seal & Save Slip & Wax Seal Animation
  // =========================================================================
  interface MissingChecklistItem {
    id: string;
    label: string;
    focusTarget: 'compliance' | 'rate' | 'duration' | 'allocation' | 'signature';
  }

  const missingChecklist = useMemo<MissingChecklistItem[]>(() => {
    const list: MissingChecklistItem[] = [];

    if (!borrowerState.complianceStamp) {
      list.push({
        id: 'compliance',
        label: 'Compliance stamp missing',
        focusTarget: 'compliance',
      });
    }

    if (!isRejected) {
      if (borrowerState.ratePercent === null || !borrowerState.rateLocked) {
        list.push({
          id: 'rate',
          label: 'Rate not confirmed',
          focusTarget: 'rate',
        });
      }

      if (borrowerState.durationMonths === null) {
        list.push({
          id: 'duration',
          label: 'Duration not chosen',
          focusTarget: 'duration',
        });
      }

      if (rawAllocTrimmed === '') {
        list.push({
          id: 'alloc-empty',
          label: 'Allocation not entered',
          focusTarget: 'allocation',
        });
      } else if (Number.isNaN(parsedAllocation) || parsedAllocation <= 0) {
        list.push({
          id: 'alloc-zero',
          label: 'Allocation above 0 needed (or use Reject)',
          focusTarget: 'allocation',
        });
      } else if (parsedAllocation > maxRequest) {
        list.push({
          id: 'alloc-max',
          label: `Allocation exceeds ${maxRequest} G requested`,
          focusTarget: 'allocation',
        });
      }
    }

    if (!borrowerState.signature.trim()) {
      list.push({
        id: 'signature',
        label: 'Signature missing',
        focusTarget: 'signature',
      });
    }

    return list;
  }, [
    borrowerState.complianceStamp,
    borrowerState.ratePercent,
    borrowerState.rateLocked,
    borrowerState.durationMonths,
    borrowerState.signature,
    isRejected,
    rawAllocTrimmed,
    parsedAllocation,
    maxRequest,
  ]);

  const canSealAndSave =
    !portfolioSealed && !isSealingInProgress && missingChecklist.length === 0;

  const focusMissingField = (target: MissingChecklistItem['focusTarget']) => {
    if (target === 'compliance') firstStampRef.current?.focus();
    else if (target === 'rate') {
      if (borrowerState.ratePercent === null) rateDialRef.current?.focus();
      else confirmRateBtnRef.current?.focus();
    } else if (target === 'duration') firstDurationBtnRef.current?.focus();
    else if (target === 'allocation') allocationInputRef.current?.focus();
    else signatureInputRef.current?.focus();
  };

  const handleSealAndSaveClick = () => {
    if (!canSealAndSave) return;
    if (
      complianceContradictionWarning &&
      !window.confirm(`${complianceContradictionWarning}\n\nSave this slip with these choices?`)
    ) {
      return;
    }
    if (soundEnabled) playContractSeal();

    const isFirstInSession = !hasPlayedFullSlipSealInSession;
    const durationMs = reducedMotion ? 200 : isFirstInSession ? 1150 : 300;

    setSealAnimMode(isFirstInSession ? 'full' : 'short');
    setIsSealingInProgress(true);
    onSaveSlip();

    window.setTimeout(() => {
      setIsSealingInProgress(false);
    }, durationMs);
  };

  // Ribbon status chip: Saved status (Approved / Rejected) stays as it was until Seal & Save is pressed again
  const savedStatus = borrowerState.slipSaved
    ? borrowerState.savedDecision?.status ?? null
    : null;

  return (
    <div className="h-[calc(100vh-56px)] w-full overflow-hidden flex flex-col justify-between px-4 py-1.5 select-none bg-[#1E1411]">
      {/* ====================================================================
          1. TOP RIBBON BAR ABOVE THE BOOK
          ==================================================================== */}
      <div className="h-8 px-3.5 rounded bg-[#3A2A22] border border-[#B08D4A]/70 flex items-center justify-between gap-4 shrink-0 shadow-sm">
        <div className="flex items-center gap-4 min-w-0">
          <h1 className="font-serif-cinzel text-[18px] font-bold text-[#F3EEE2] tracking-wide truncate">
            {borrower.fullName}
          </h1>
          <span className="text-[#B08D4A]" aria-hidden="true">
            ·
          </span>
          <span className="font-mono-tabular text-[14px] font-bold text-[#D9B45F] shrink-0">
            Requested: {maxRequest} G
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {/* Status Chip: Draft / Approved / Rejected */}
          {savedStatus === 'Approved' ? (
            <span className="px-2.5 py-0.5 rounded bg-[#2F5D50] text-[#F3EEE2] border border-[#D9B45F] font-serif-cinzel text-[14px] font-bold uppercase tracking-wider">
              Approved
            </span>
          ) : savedStatus === 'Rejected' ? (
            <span className="px-2.5 py-0.5 rounded bg-[#6B2327] text-[#F3EEE2] border border-[#D9B45F] font-serif-cinzel text-[14px] font-bold uppercase tracking-wider">
              Rejected
            </span>
          ) : (
            <span className="px-2.5 py-0.5 rounded bg-[#1E1411] text-[#EADFC4] border border-[#B08D4A] font-serif-cinzel text-[14px] font-semibold uppercase tracking-wider">
              Draft
            </span>
          )}

          {/* Small "Unsaved changes" note if edited after saving */}
          {borrowerState.slipSaved && borrowerState.hasUnsavedChanges && (
            <span className="text-[14px] text-[#D9B45F] italic font-medium">
              Unsaved changes
            </span>
          )}

          {/* Autosave Timestamp */}
          <span className="font-mono-tabular text-[14px] text-[#EADFC4]/85">
            Draft saved {borrowerState.lastDraftSavedAt ?? '--:--'}
          </span>
        </div>
      </div>

      {/* ====================================================================
          2. SECTION A — COMPLIANCE STRIP ACROSS THE TOP OF THE BOOK
          ==================================================================== */}
      <div className="mt-1 px-3 py-1.5 rounded bg-[#3A2A22] border border-[#B08D4A]/80 flex items-center justify-between gap-3 shrink-0 shadow-md">
        {/* Three Equal-Sized Neutral Brass-Handled Rubber Stamps */}
        <div className="flex-1 grid grid-cols-3 gap-2.5">
          {COMPLIANCE_STAMP_OPTIONS.map((stampText, idx) => {
            const isSelected = borrowerState.complianceStamp === stampText;
            const isAnimatingHandle =
              activePressedStamp === stampText && stampAnimTrigger > 0;

            return (
              <button
                key={stampText}
                ref={idx === 0 ? firstStampRef : undefined}
                type="button"
                disabled={portfolioSealed}
                onClick={() => handlePickComplianceStamp(stampText)}
                className={`h-10 px-2.5 rounded border text-left flex items-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B45F] ${
                  isSelected
                    ? 'bg-[#1E1411] text-[#F3EEE2] border-[#D9B45F] shadow-inner'
                    : 'bg-[#2A1D17] hover:bg-[#1E1411]/80 text-[#EADFC4] border-[#B08D4A]/70'
                }`}
              >
                {/* Brass-Handled Rubber Stamp SVG Icon (identical neutral brass/slate/umber/ink look) */}
                <div
                  key={`${stampText}-${isAnimatingHandle ? stampAnimTrigger : 0}`}
                  className={`w-6 h-7 shrink-0 flex items-center justify-center ${
                    isAnimatingHandle ? 'animate-ledger-stamp-handle' : ''
                  }`}
                >
                  <svg
                    width="22"
                    height="26"
                    viewBox="0 0 22 26"
                    aria-hidden="true"
                  >
                    {/* Brass Handle Knob */}
                    <ellipse
                      cx="11"
                      cy="5"
                      rx="4.5"
                      ry="3.5"
                      fill="#D9B45F"
                      stroke="#1B1612"
                      strokeWidth="1"
                    />
                    <rect
                      x="9"
                      y="8"
                      width="4"
                      height="6"
                      rx="1"
                      fill="#B08D4A"
                      stroke="#1B1612"
                      strokeWidth="0.9"
                    />
                    {/* Slate & Umber Stamp Base */}
                    <rect
                      x="3"
                      y="14"
                      width="16"
                      height="4.5"
                      rx="1.2"
                      fill="#5B6B73"
                      stroke="#1B1612"
                      strokeWidth="1"
                    />
                    {/* Dark Ink Rubber Pad */}
                    <rect
                      x="2"
                      y="18.5"
                      width="18"
                      height="3"
                      rx="0.8"
                      fill="#1B1612"
                    />
                  </svg>
                </div>

                <span className="text-[14px] leading-[1.12] font-medium text-[#F3EEE2] line-clamp-2">
                  {getComplianceDecisionLabel(stampText)}
                </span>
              </button>
            );
          })}
        </div>

        {/* Compliance Ink Impression Box on Parchment Strip */}
        <div className="w-72 h-10 rounded bg-[#EADFC4] border-2 border-[#B08D4A] px-2.5 flex items-center justify-center shrink-0 relative overflow-hidden shadow-inner">
          {borrowerState.complianceStamp ? (
            <div
              key={`${borrowerState.complianceStamp}-${stampAnimTrigger}`}
              style={{
                backgroundImage:
                  'linear-gradient(135deg, rgba(27,22,18,0.12) 0%, rgba(58,42,34,0.04) 50%, rgba(27,22,18,0.14) 100%)',
              }}
              className={`px-2 py-0.5 rounded border-2 border-[#1B1612] text-[#1B1612] text-center w-full ${
                stampAnimTrigger > 0
                  ? 'animate-ledger-ink-impression'
                  : '-rotate-1'
              }`}
            >
              <span className="block text-[14px] leading-tight font-bold tracking-tight truncate">
                {getComplianceDecisionLabel(borrowerState.complianceStamp)}
              </span>
            </div>
          ) : (
            <span className="text-[14px] italic text-[#3A2A22]/80">
              No compliance stamp impressed
            </span>
          )}
        </div>
      </div>

      {complianceContradictionWarning ? (
        <div
          role="alert"
          className="mt-1 rounded border border-[#D9B45F]/80 bg-[#2A1D17] px-3 py-1 text-[13px] leading-snug text-[#F3EEE2] shadow-sm"
        >
          {complianceContradictionWarning}
        </div>
      ) : null}

      {/* ====================================================================
          3. THE OPEN LEDGER BOOK (Two Parchment Pages, Centre Spine, Brass Corners)
          ==================================================================== */}
      <div
        className={`flex-1 min-h-0 my-1 rounded-lg ledger-book-shell p-2 relative flex flex-col overflow-hidden ${
          sealAnimMode === 'full' ? 'animate-book-settle-full' : ''
        }`}
      >
        {/* Four Aged-Brass Corner Brackets */}
        <BrassBookCorner position="tl" />
        <BrassBookCorner position="tr" />
        <BrassBookCorner position="bl" />
        <BrassBookCorner position="br" />

        {/* Large Diagonal Oxblood "REJECTED" Stamp Across the Whole Book when Confirmed */}
        {isRejected && (
          <div
            className={`absolute left-1/2 top-1/2 z-30 pointer-events-none select-none px-10 py-3 rounded border-4 border-[#6B2327] bg-[#EADFC4]/90 shadow-2xl ${
              rejectedStampJustPressed
                ? 'animate-ledger-rejected-stamp'
                : '-translate-x-1/2 -translate-y-1/2 -rotate-15 opacity-92'
            }`}
          >
            <span className="font-serif-cinzel text-3xl font-bold uppercase tracking-[0.22em] text-[#6B2327] block">
              REJECTED
            </span>
          </div>
        )}

        {/* Two Parchment Pages + Centre Leather/Brass Spine */}
        <div className="flex-1 min-h-0 grid grid-cols-[1fr_14px_1fr] rounded overflow-hidden border border-[#B08D4A]/70">
          {/* ================================================================
              LEFT PAGE: "My Working" (8 Ruled Ledger Lines + Supports My Decision)
              ================================================================ */}
          <section
            aria-label="My Working Ledger Page"
            className="ledger-page-left px-4 py-2 flex flex-col justify-between min-h-0 overflow-hidden"
          >
            {/* Left Page Header with Corner Wax Dot & "x / 8 filled" */}
            <div className="flex items-center justify-between pb-1.5 border-b-2 border-[#1B1612]/25 shrink-0">
              <div className="flex items-center gap-2">
                {/* Small wax dot on page corner that lights up when all 8 are filled */}
                <span
                  title={
                    allEightCalcsFilled
                      ? 'All 8 working lines filled'
                      : `${filledCalcCount} of 8 working lines filled`
                  }
                  className={`w-3.5 h-3.5 rounded-full border transition-colors ${
                    allEightCalcsFilled
                      ? 'bg-[#D9B45F] border-[#1B1612] shadow-sm'
                      : 'bg-[#3A2A22]/20 border-[#3A2A22]/50'
                  }`}
                />
                <h2 className="font-serif-cinzel text-[16px] font-bold text-[#1B1612] tracking-wide">
                  My Working
                </h2>
              </div>

              <span className="font-mono-tabular text-[14px] text-[#3A2A22]">
                {filledCalcCount} / 8 filled
              </span>
            </div>

            {/* 8 Ruled Ledger Lines with Dotted Leaders */}
            <div className="divide-y divide-[#1B1612]/15 shrink-0">
              {CALCULATION_FIELDS.map((field, idx) => {
                const val = borrowerState.calculations[field.key];
                const isFilled = val.trim() !== '';
                const isFlagged = Boolean(borrowerState.recheckFlags?.[field.key]);

                return (
                  <div
                    key={field.key}
                    className="h-[31px] min-[1600px]:h-[38px] flex items-center justify-between gap-1.5"
                  >
                    <label
                      htmlFor={`ledger-calc-${field.key}`}
                      className="text-[14px] font-semibold text-[#1B1612] shrink-0 cursor-pointer"
                    >
                      {field.label}
                    </label>

                    {/* Dotted Leader */}
                    <div
                      className="flex-1 border-b border-dotted border-[#1B1612]/40 mx-1.5 translate-y-1"
                      aria-hidden="true"
                    />

                    {/* Decimal Numeric Input with Unit (G or %) Inside */}
                    <div className="relative flex items-center shrink-0">
                      <input
                        ref={(el) => {
                          calcInputRefs.current[idx] = el;
                        }}
                        id={`ledger-calc-${field.key}`}
                        type="text"
                        inputMode="decimal"
                        disabled={portfolioSealed}
                        value={val}
                        onChange={(e) =>
                          handleDecimalCalcInput(field.key, e.target.value)
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const nextInput = calcInputRefs.current[idx + 1];
                            if (nextInput) {
                              nextInput.focus();
                            }
                          }
                        }}
                        placeholder="—"
                        className="w-28 pr-6 pl-2 py-0.5 rounded bg-[#F3EEE2] border border-[#3A2A22]/55 font-mono-tabular text-[18px] leading-none font-bold text-[#1B1612] text-right focus:outline-none focus:ring-2 focus:ring-[#B08D4A]"
                      />
                      <span className="absolute right-2 font-mono-tabular text-[14px] font-semibold text-[#3A2A22] pointer-events-none">
                        {field.unit}
                      </span>
                    </div>

                    {/* Small Dark-Ink Tick When Filled (never red/green) */}
                    <div
                      className="w-5 h-5 flex items-center justify-center shrink-0"
                      title={isFilled ? 'Value entered' : 'Empty'}
                    >
                      {isFilled && (
                        <Check
                          className="w-4 h-4 text-[#1B1612] stroke-[2.5]"
                          aria-label="Entered"
                        />
                      )}
                    </div>

                    {/* "Recheck later" Flag Toggle for the Team */}
                    <button
                      type="button"
                      disabled={portfolioSealed}
                      onClick={() => {
                        if (soundEnabled) playDocumentMove();
                        onToggleRecheckFlag(field.key);
                      }}
                      aria-pressed={isFlagged}
                      title="Toggle 'Recheck later' flag (also shown on the Treasury row)"
                      className={`px-1.5 py-0.5 rounded border text-[14px] leading-none flex items-center gap-1 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B08D4A] shrink-0 ${
                        isFlagged
                          ? 'bg-[#3A2A22] text-[#D9B45F] border-[#B08D4A] font-semibold'
                          : 'bg-transparent hover:bg-[#3A2A22]/10 text-[#3A2A22]/75 border-[#3A2A22]/30'
                      }`}
                    >
                      <Flag className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden xl:inline">Recheck</span>
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Under the 8 Lines: "Supports my decision" Box (Internal Scroll Only) */}
            <div className="mt-1.5 pt-1.5 border-t-2 border-[#1B1612]/25 flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="flex items-center justify-between mb-1 shrink-0">
                <h3 className="font-serif-cinzel text-[14px] font-bold text-[#1B1612] flex items-center gap-1.5">
                  <Paperclip className="w-4 h-4 text-[#7A5824]" />
                  <span>Supports my decision ({attachedDocsList.length})</span>
                </h3>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-1.5">
                {attachedDocsList.length === 0 ? (
                  <p className="text-[14px] italic text-[#3A2A22]/80 py-1">
                    Use &ldquo;Attach&rdquo; on any card in the Evidence Shelf below to clip supporting records here.
                  </p>
                ) : (
                  attachedDocsList.map((doc) => {
                    const entry = borrowerState.citedDocs[doc.id] ?? {
                      cited: true,
                      why: '',
                    };
                    return (
                      <div
                        key={doc.id}
                        className="p-1.5 rounded bg-[#F3EEE2] border border-[#B08D4A] space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Paperclip
                              className="w-3.5 h-3.5 text-[#B08D4A] shrink-0"
                              aria-hidden="true"
                            />
                            <span className="text-[14px] font-bold text-[#1B1612] truncate">
                              {doc.tab}
                            </span>
                            <span className="font-mono-tabular text-[14px] text-[#3A2A22] shrink-0">
                              {doc.referenceNumber}
                            </span>
                          </div>

                          {!portfolioSealed && (
                            <button
                              type="button"
                              onClick={() => {
                                if (soundEnabled) playDocumentMove();
                                onToggleCiteDoc(doc.id);
                              }}
                              className="px-2 py-0.5 rounded bg-[#3A2A22] hover:bg-[#1E1411] text-[#F3EEE2] text-[14px] leading-none font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B45F] shrink-0"
                            >
                              Detach
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={80}
                            disabled={portfolioSealed}
                            value={entry.why}
                            onChange={(e) =>
                              onUpdateCiteWhy(doc.id, e.target.value)
                            }
                            placeholder="Why? (One-line note)"
                            aria-label={`Why does ${doc.tab} support your decision?`}
                            className="flex-1 px-2 py-0.5 rounded bg-[#EADFC4]/60 border border-[#3A2A22]/40 text-[14px] text-[#1B1612] placeholder-[#3A2A22]/60 focus:outline-none focus:ring-2 focus:ring-[#B08D4A]"
                          />
                          <span className="font-mono-tabular text-[14px] text-[#3A2A22] shrink-0">
                            {entry.why.length}/80
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </section>

          {/* ================================================================
              CENTRE SPINE OF THE OPEN LEDGER BOOK
              ================================================================ */}
          <div className="ledger-spine relative flex flex-col items-center justify-around py-4" aria-hidden="true">
            <div className="w-full h-1.5 bg-[#B08D4A]/80" />
            <div className="w-full h-1.5 bg-[#B08D4A]/80" />
            <div className="w-full h-1.5 bg-[#B08D4A]/80" />
            <div className="w-full h-1.5 bg-[#B08D4A]/80" />
          </div>

          {/* ================================================================
              RIGHT PAGE: "My Decision" (Rate Dial, Duration, Allocation, Reject)
              ================================================================ */}
          <section
            aria-label="My Decision Ledger Page"
            className="ledger-page-right px-4 py-2 flex flex-col justify-between min-h-0 overflow-hidden"
          >
            {/* Right Page Header */}
            <div className="flex items-center justify-between pb-1.5 border-b-2 border-[#1B1612]/25 shrink-0">
              <h2 className="font-serif-cinzel text-[16px] font-bold text-[#1B1612] tracking-wide">
                My Decision
              </h2>
              <span className="font-mono-tabular text-[14px] font-semibold text-[#3A2A22]">
                Treasury remaining: {treasuryRemainingOtherBorrowers} G
              </span>
            </div>

            {/* 1. HERO BRASS RATE DIAL (175px at 768p, 220px at 1080p; Engraved 5%–20% in 1% Steps) */}
            <div
              className={`flex items-center justify-between gap-3 py-1 transition-opacity shrink-0 ${
                isRejected ? 'opacity-35 pointer-events-none' : ''
              }`}
            >
              {/* Engraved Circular Brass Dial */}
              <div
                ref={rateDialRef}
                tabIndex={portfolioSealed || isRejected || borrowerState.rateLocked ? -1 : 0}
                role="slider"
                aria-label="Annual Interest Rate Dial (5% to 20%)"
                aria-valuemin={5}
                aria-valuemax={20}
                aria-valuenow={borrowerState.ratePercent ?? undefined}
                onKeyDown={handleDialKeyDown}
                className="relative w-[174px] h-[174px] min-[1600px]:w-[216px] min-[1600px]:h-[216px] shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#1B1612]"
              >
                <svg viewBox="0 0 220 220" className="w-full h-full overflow-visible">
                  <defs>
                    <radialGradient id="brassDialBezel" cx="50%" cy="40%" r="55%">
                      <stop offset="0%" stopColor="#E8C97A" />
                      <stop offset="65%" stopColor="#B08D4A" />
                      <stop offset="100%" stopColor="#6E5223" />
                    </radialGradient>
                  </defs>

                  {/* Outer Brass Bezel */}
                  <circle
                    cx="110"
                    cy="110"
                    r="104"
                    fill="url(#brassDialBezel)"
                    stroke="#1E1411"
                    strokeWidth="2.5"
                  />
                  {/* Inner Dark Walnut Dial Face */}
                  <circle
                    cx="110"
                    cy="110"
                    r="74"
                    fill="#1E1411"
                    stroke="#D9B45F"
                    strokeWidth="1.5"
                  />

                  {/* 16 Engraved Clickable Tick Marks (5% to 20% in 1% steps) */}
                  {RATE_TICKS.map((r) => {
                    // Angle from -135 deg (5%) to +135 deg (20%)
                    const angleDeg = -135 + ((r - 5) / 15) * 270;
                    const rad = ((angleDeg - 90) * Math.PI) / 180;
                    const isActiveTick = borrowerState.ratePercent === r;

                    const innerR = 76;
                    const outerR = isActiveTick ? 87 : 84;
                    const labelR = 95;

                    const x1 = 110 + innerR * Math.cos(rad);
                    const y1 = 110 + innerR * Math.sin(rad);
                    const x2 = 110 + outerR * Math.cos(rad);
                    const y2 = 110 + outerR * Math.sin(rad);
                    const lx = 110 + labelR * Math.cos(rad);
                    const ly = 110 + labelR * Math.sin(rad);

                    return (
                      <g
                        key={r}
                        onClick={() => handleSetRate(r)}
                        className={
                          borrowerState.rateLocked
                            ? 'cursor-not-allowed'
                            : 'cursor-pointer'
                        }
                      >
                        <title>{`Select ${r}% interest rate`}</title>
                        {/* Invisible hit circle for easy clicking on each tick */}
                        <circle cx={lx} cy={ly} r="10" fill="transparent" />
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke={isActiveTick ? '#1E1411' : '#3A2A22'}
                          strokeWidth={isActiveTick ? '3' : '1.8'}
                          strokeLinecap="round"
                        />
                        <text
                          x={lx}
                          y={ly + 4}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight={isActiveTick ? '800' : '700'}
                          fontFamily="JetBrains Mono, monospace"
                          fill="#1B1612"
                        >
                          {r}
                        </text>
                      </g>
                    );
                  })}

                  {/* Rotating Brass Pointer Needle (when a rate is chosen) */}
                  {borrowerState.ratePercent !== null && (
                    <g
                      style={{
                        transform: `rotate(${
                          -135 + ((borrowerState.ratePercent - 5) / 15) * 270
                        }deg)`,
                        transformOrigin: '110px 110px',
                        transition: reducedMotion ? 'none' : 'transform 160ms ease-out',
                      }}
                    >
                      <polygon
                        points="110,38 105,68 115,68"
                        fill="#D9B45F"
                        stroke="#1E1411"
                        strokeWidth="1"
                      />
                    </g>
                  )}
                </svg>

                {/* Centre Readout Overlay */}
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-6 text-center">
                  {borrowerState.ratePercent !== null ? (
                    <>
                      <span className="font-mono-tabular text-[22px] font-bold text-[#D9B45F] leading-none">
                        {borrowerState.ratePercent}%
                      </span>
                      <span className="text-[14px] text-[#F3EEE2]/85 mt-1 leading-tight">
                        {borrowerState.rateLocked ? 'Locked' : 'Unconfirmed'}
                      </span>
                    </>
                  ) : (
                    <span className="text-[14px] font-semibold text-[#EADFC4] leading-tight">
                      No rate chosen
                    </span>
                  )}
                </div>
              </div>

              {/* Right of Dial: Step Buttons (- / +) + Confirm Rate Lever / Unlock */}
              <div className="flex-1 flex flex-col justify-center gap-2">
                <div className="text-[14px] font-serif-cinzel font-bold text-[#1B1612]">
                  Interest Rate (5%–20%)
                </div>

                {/* Small - / + Buttons */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={
                      portfolioSealed || isRejected || borrowerState.rateLocked
                    }
                    onClick={() => handleStepRate(-1)}
                    aria-label="Decrease rate by 1%"
                    className="btn-brass px-3 py-1 rounded font-mono-tabular text-[14px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B1612]"
                  >
                    <Minus className="w-4 h-4" />
                    <span>1%</span>
                  </button>
                  <button
                    type="button"
                    disabled={
                      portfolioSealed || isRejected || borrowerState.rateLocked
                    }
                    onClick={() => handleStepRate(1)}
                    aria-label="Increase rate by 1%"
                    className="btn-brass px-3 py-1 rounded font-mono-tabular text-[14px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B1612]"
                  >
                    <Plus className="w-4 h-4" />
                    <span>1%</span>
                  </button>
                </div>

                {/* Confirm Rate Brass Lever / Padlock + Unlock right beside it */}
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    ref={confirmRateBtnRef}
                    type="button"
                    disabled={
                      portfolioSealed ||
                      isRejected ||
                      borrowerState.ratePercent === null ||
                      borrowerState.rateLocked
                    }
                    onClick={() => {
                      if (borrowerState.ratePercent === null) return;
                      if (soundEnabled) playContractSeal();
                      onToggleRateLock(true);
                    }}
                    className={`px-3 py-1.5 rounded font-serif-cinzel text-[14px] font-bold flex items-center gap-1.5 border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B1612] ${
                      borrowerState.rateLocked
                        ? 'bg-[#1E1411] text-[#D9B45F] border-[#B08D4A] shadow-inner'
                        : borrowerState.ratePercent !== null
                        ? 'btn-gold-primary cursor-pointer'
                        : 'bg-[#3A2A22]/20 text-[#3A2A22]/60 border-[#3A2A22]/30 cursor-not-allowed'
                    }`}
                  >
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>
                      {borrowerState.rateLocked ? 'Confirmed' : 'Confirm Rate'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={
                      portfolioSealed || isRejected || !borrowerState.rateLocked
                    }
                    onClick={() => {
                      if (soundEnabled) playDialDetent();
                      onToggleRateLock(false);
                    }}
                    className={`px-2.5 py-1.5 rounded font-serif-cinzel text-[14px] font-semibold flex items-center gap-1 border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B1612] ${
                      borrowerState.rateLocked
                        ? 'bg-[#3A2A22] hover:bg-[#1E1411] text-[#F3EEE2] border-[#B08D4A] cursor-pointer'
                        : 'bg-transparent text-[#3A2A22]/45 border-[#3A2A22]/25 cursor-not-allowed'
                    }`}
                  >
                    <Unlock className="w-4 h-4 shrink-0" />
                    <span>Unlock</span>
                  </button>
                </div>
              </div>
            </div>

            {/* 2. DURATION: Three Large Brass Plates ("3 months", "6 months", "9 months") */}
            <div
              className={`py-1.5 border-t border-[#1B1612]/20 transition-opacity shrink-0 ${
                isRejected ? 'opacity-35 pointer-events-none' : ''
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-serif-cinzel text-[14px] font-bold text-[#1B1612]">
                  Duration
                </span>
                <span className="font-mono-tabular text-[14px] text-[#3A2A22]">
                  {borrowerState.durationMonths !== null
                    ? `${borrowerState.durationMonths} months selected`
                    : 'None selected'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {([3, 6, 9] as const).map((months, idx) => {
                  const isSelected = borrowerState.durationMonths === months;
                  return (
                    <button
                      key={months}
                      ref={idx === 0 ? firstDurationBtnRef : undefined}
                      type="button"
                      disabled={portfolioSealed || isRejected}
                      onClick={() => {
                        if (soundEnabled) playDialDetent();
                        onSelectDuration(months);
                      }}
                      aria-pressed={isSelected}
                      className={`py-1.5 px-2 rounded font-serif-cinzel text-[14px] font-bold border-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B1612] ${
                        isSelected
                          ? 'translate-y-[1.5px] bg-[#1E1411] text-[#D9B45F] border-[#B08D4A] shadow-inner'
                          : 'btn-brass text-[#1B1612]'
                      }`}
                    >
                      {months} months
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. ALLOCATION: Numeric Input (G), -/+, Quick Chips ("0", "Half", "Requested"), Coin Heap */}
            <div
              className={`py-1.5 border-t border-[#1B1612]/20 transition-opacity shrink-0 ${
                isRejected ? 'opacity-35 pointer-events-none' : ''
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="ledger-allocation-input"
                  className="font-serif-cinzel text-[14px] font-bold text-[#1B1612]"
                >
                  Allocation
                </label>
                <span className="font-mono-tabular text-[14px] font-bold text-[#1B1612]">
                  {Number.isNaN(parsedAllocation) ? 0 : parsedAllocation} of{' '}
                  {maxRequest} G requested
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                {/* Input + -/+ Step Buttons */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={portfolioSealed || isRejected}
                    onClick={() => handleStepAllocation(-5)}
                    aria-label="Decrease allocation by 5 G"
                    className="btn-brass p-1.5 rounded text-[#1B1612] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B1612]"
                  >
                    <Minus className="w-4 h-4" />
                  </button>

                  <div className="relative">
                    <input
                      ref={allocationInputRef}
                      id="ledger-allocation-input"
                      type="text"
                      inputMode="numeric"
                      disabled={portfolioSealed || isRejected}
                      value={borrowerState.allocationInput}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw === '' || /^-?\d*$/.test(raw)) {
                          onUpdateAllocation(raw);
                        }
                      }}
                      placeholder="—"
                      className={`w-28 pr-6 pl-2.5 py-1 rounded bg-[#F3EEE2] font-mono-tabular text-[18px] leading-none font-bold text-[#1B1612] text-right focus:outline-none ${
                        isAllocationOutOfBounds
                          ? 'border-2 border-[#D9B45F] ring-2 ring-[#D9B45F]'
                          : 'border border-[#3A2A22]/70 focus:ring-2 focus:ring-[#B08D4A]'
                      }`}
                    />
                    <span className="absolute right-2 top-1/2 -translate-y-1/2 font-mono-tabular text-[14px] font-bold text-[#3A2A22] pointer-events-none">
                      G
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={portfolioSealed || isRejected}
                    onClick={() => handleStepAllocation(5)}
                    aria-label="Increase allocation by 5 G"
                    className="btn-brass p-1.5 rounded text-[#1B1612] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B1612]"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                {/* Quick Chips: "0", "Half", "Requested" */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={portfolioSealed || isRejected}
                    onClick={() => handleQuickChipAllocation(0)}
                    className="px-2 py-1 rounded bg-[#3A2A22] hover:bg-[#1E1411] text-[#F3EEE2] border border-[#B08D4A] font-mono-tabular text-[14px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B45F]"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    disabled={portfolioSealed || isRejected}
                    onClick={() =>
                      handleQuickChipAllocation(Math.round(maxRequest / 2))
                    }
                    className="px-2 py-1 rounded bg-[#3A2A22] hover:bg-[#1E1411] text-[#F3EEE2] border border-[#B08D4A] font-serif-cinzel text-[14px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B45F]"
                  >
                    Half
                  </button>
                  <button
                    type="button"
                    disabled={portfolioSealed || isRejected}
                    onClick={() => handleQuickChipAllocation(maxRequest)}
                    className="px-2 py-1 rounded bg-[#3A2A22] hover:bg-[#1E1411] text-[#F3EEE2] border border-[#B08D4A] font-serif-cinzel text-[14px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B45F]"
                  >
                    Requested
                  </button>
                </div>

                {/* Dynamic Gold Coin Heap */}
                <div
                  className="flex flex-col items-end shrink-0 min-w-[78px]"
                  title={`1 coin = ${coinScale} G (capped at 12 coins)`}
                >
                  <div className="h-7 flex items-end justify-end gap-0.5">
                    {coinCount === 0 ? (
                      <span className="font-mono-tabular text-[14px] text-[#3A2A22]/60">
                        0 coins
                      </span>
                    ) : (
                      Array.from({ length: coinCount }).map((_, idx) => (
                        <span
                          key={idx}
                          className="w-2.5 rounded-t-xs bg-gradient-to-t from-[#B08D4A] to-[#D9B45F] border border-[#1B1612]"
                          style={{
                            height: `${Math.min(26, 8 + (idx % 4) * 4)}px`,
                          }}
                        />
                      ))
                    )}
                  </div>
                  <span className="font-mono-tabular text-[14px] leading-none text-[#3A2A22] mt-0.5">
                    1c={coinScale}G
                  </span>
                </div>
              </div>
            </div>

            {/* 4. REJECT THIS LOAN (With Small Inline Confirmation & Undo Reject) */}
            <div className="pt-1.5 border-t border-[#1B1612]/20 shrink-0">
              {isRejected ? (
                <button
                  type="button"
                  disabled={portfolioSealed}
                  onClick={() => {
                    if (soundEnabled) playDocumentMove();
                    setRejectedStampJustPressed(false);
                    onToggleReject(false);
                  }}
                  className="w-full py-1.5 px-3 rounded bg-[#3A2A22] hover:bg-[#1E1411] text-[#F3EEE2] border-2 border-[#B08D4A] font-serif-cinzel text-[14px] font-bold flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B45F]"
                >
                  <Ban className="w-4 h-4 text-[#D9B45F]" />
                  <span>Undo reject (restore draft terms)</span>
                </button>
              ) : confirmRejectPrompt ? (
                <div className="flex items-center justify-between gap-2 px-3 py-1 rounded bg-[#3A2A22] text-[#F3EEE2] border border-[#B08D4A]">
                  <span className="text-[14px] font-semibold">
                    Stamp this loan REJECTED?
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (soundEnabled) playContractSeal();
                        setConfirmRejectPrompt(false);
                        setRejectedStampJustPressed(true);
                        onToggleReject(true);
                      }}
                      className="px-3 py-0.5 rounded bg-[#6B2327] text-[#F3EEE2] border border-[#D9B45F] font-serif-cinzel text-[14px] font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B45F]"
                    >
                      Confirm Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRejectPrompt(false)}
                      className="px-2.5 py-0.5 rounded bg-[#1E1411] text-[#EADFC4] border border-[#B08D4A] text-[14px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B45F]"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={portfolioSealed}
                  onClick={() => setConfirmRejectPrompt(true)}
                  className="w-full py-1.5 px-3 rounded bg-[#F3EEE2] hover:bg-[#3A2A22] text-[#1B1612] hover:text-[#F3EEE2] border border-[#3A2A22] font-serif-cinzel text-[14px] font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B1612]"
                >
                  <Ban className="w-4 h-4" />
                  <span>Reject this loan</span>
                </button>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* ====================================================================
          4. SECTION C — SLIM LEATHER EVIDENCE SHELF UNDER THE BOOK
          ==================================================================== */}
      <div className="h-10 px-3 rounded bg-[#2A1D17] border border-[#B08D4A]/80 flex items-center gap-3 shrink-0 overflow-x-auto shadow-md">
        <span className="font-serif-cinzel text-[14px] font-bold text-[#D9B45F] shrink-0">
          Evidence Shelf:
        </span>

        {pinnedDocs.length === 0 ? (
          <span className="text-[14px] italic text-[#EADFC4]/85">
            Pin documents from the Dossier or Map.
          </span>
        ) : (
          <div className="flex items-center gap-2 overflow-x-auto py-0.5">
            {pinnedDocs.map((doc) => {
              const isAttached = Boolean(borrowerState.citedDocs[doc.id]?.cited);
              return (
                <div
                  key={doc.id}
                  className="px-2.5 py-0.5 rounded bg-[#1E1411] border border-[#B08D4A]/70 flex items-center gap-2 shrink-0"
                >
                  <span className="text-[14px] font-medium text-[#F3EEE2]">
                    {doc.tab}
                  </span>
                  <span className="font-mono-tabular text-[14px] text-[#D9B45F]">
                    {doc.referenceNumber}
                  </span>
                  {!portfolioSealed && (
                    <button
                      type="button"
                      onClick={() => {
                        if (soundEnabled) playDocumentMove();
                        onToggleCiteDoc(doc.id);
                      }}
                      className={`px-2 py-0.5 rounded text-[14px] leading-none font-serif-cinzel font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B45F] ${
                        isAttached
                          ? 'bg-[#3A2A22] text-[#EADFC4] border border-[#B08D4A]'
                          : 'btn-brass text-[#1B1612]'
                      }`}
                    >
                      {isAttached ? 'Detach' : 'Attach'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ====================================================================
          5. SECTION E — FOOTER ROW: SIGNATURE, CHECKLIST, SEAL & SAVE, RETURN
          ==================================================================== */}
      <div className="mt-1 h-11 px-3.5 rounded bg-[#3A2A22] border border-[#B08D4A] flex items-center justify-between gap-3 shrink-0 shadow-lg">
        {/* Left: Investigator Signature in Handwriting Font + Quick Sign */}
        <div className="flex items-center gap-2 shrink-0">
          <label
            htmlFor="investigator-signature-input"
            className="font-serif-cinzel text-[14px] font-bold text-[#F3EEE2] flex items-center gap-1.5"
          >
            <Feather className="w-4 h-4 text-[#D9B45F]" />
            <span>Signature:</span>
          </label>
          <input
            ref={signatureInputRef}
            id="investigator-signature-input"
            type="text"
            disabled={portfolioSealed}
            value={borrowerState.signature}
            onChange={(e) => onUpdateSignature(e.target.value)}
            placeholder="Sign team name…"
            className="w-44 px-2.5 py-0.5 rounded bg-[#EADFC4] border border-[#B08D4A] font-signature text-[18px] leading-tight font-bold text-[#1B1612] placeholder-[#3A2A22]/60 focus:outline-none focus:ring-2 focus:ring-[#D9B45F]"
          />
          {!portfolioSealed && (
            <button
              type="button"
              onClick={() => onUpdateSignature('Council Underwriting Team')}
              className="px-2.5 py-1 rounded bg-[#1E1411] hover:bg-[#2A1D17] border border-[#B08D4A] text-[14px] text-[#EADFC4] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B45F]"
            >
              Quick Sign
            </button>
          )}
        </div>

        {/* Centre: Interactive Checklist of What Is Still Missing */}
        <div className="flex-1 flex items-center justify-center gap-1.5 overflow-x-auto px-2">
          {missingChecklist.length > 0 ? (
            missingChecklist.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => focusMissingField(item.focusTarget)}
                className="px-2 py-0.5 rounded bg-[#1E1411] hover:bg-[#2A1D17] text-[#D9B45F] border border-[#B08D4A]/80 text-[14px] underline cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B45F]"
              >
                {item.label}
              </button>
            ))
          ) : (
            <span className="text-[14px] text-[#EADFC4] font-medium">
              All required items complete — ready to seal.
            </span>
          )}
        </div>

        {/* Right: Wax Seal Impression + Saved Label + Seal & Save Slip + Return to Council Table */}
        <div className="flex items-center gap-2.5 shrink-0 relative">
          {/* Embossed Wax Seal Impression + "Saved" Badge */}
          {borrowerState.slipSaved && (
            <div className="flex items-center gap-2 relative">
              {/* Falling Wax Drop (only during full 1.2s first-save sequence) */}
              {sealAnimMode === 'full' && (
                <span
                  aria-hidden="true"
                  className="w-4 h-4 rounded-full bg-[#B08D4A] absolute left-1.5 -top-1 pointer-events-none animate-wax-drop-full"
                />
              )}

              {/* Embossed Brass/Wax Seal Impression */}
              <div
                className={`w-7 h-7 rounded-full bg-gradient-to-b from-[#D9B45F] to-[#8E6E34] border-2 border-[#1E1411] shadow flex items-center justify-center ${
                  sealAnimMode === 'full'
                    ? 'animate-seal-press-full'
                    : sealAnimMode === 'short'
                    ? 'animate-seal-press-short'
                    : ''
                }`}
                title="Official Gringotts Council Seal Impression"
              >
                <Stamp className="w-4 h-4 text-[#1B1612]" />
              </div>

              {/* "Saved" Label (verdigris #2F5D50 for Approved, oxblood #6B2327 for Rejected) */}
              <span
                className={`px-2.5 py-0.5 rounded font-serif-cinzel text-[14px] font-bold uppercase tracking-wider border ${
                  savedStatus === 'Rejected'
                    ? 'bg-[#6B2327] text-[#F3EEE2] border-[#D9B45F]'
                    : 'bg-[#2F5D50] text-[#F3EEE2] border-[#D9B45F]'
                } ${
                  sealAnimMode === 'full'
                    ? 'animate-saved-fade-full'
                    : sealAnimMode === 'short'
                    ? 'animate-saved-fade-short'
                    : ''
                }`}
              >
                Saved
              </span>
            </div>
          )}

          {/* Seal & Save Slip Button */}
          <button
            type="button"
            disabled={!canSealAndSave}
            onClick={handleSealAndSaveClick}
            className={`px-4 py-1.5 rounded font-serif-cinzel text-[14px] font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B45F] ${
              canSealAndSave
                ? 'btn-gold-primary cursor-pointer'
                : 'bg-[#1E1411] text-[#EADFC4]/40 border border-[#B08D4A]/35 cursor-not-allowed'
            }`}
          >
            <Stamp className="w-4 h-4 shrink-0" />
            <span>Seal &amp; Save Slip</span>
          </button>

          {/* "Return to Council Table" Button (ONLY appears after saving) */}
          {borrowerState.slipSaved && !isSealingInProgress && (
            <button
              type="button"
              onClick={() => {
                if (soundEnabled) playDocumentMove();
                onBackToCouncil();
              }}
              className="btn-brass px-3 py-1.5 rounded font-serif-cinzel text-[14px] font-bold flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B45F]"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Return to Council Table</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
