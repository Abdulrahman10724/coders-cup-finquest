import React, { useState, useRef, useEffect, useMemo } from 'react';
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
  ChevronDown,
  ChevronRight,
  Info,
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
  onUpdateJustification: (text: string) => void;
  onSaveSlip: (borrowerId: string) => void;
  /** Authenticated team name used as the default signature (never required to type). */
  defaultSignature?: string;
  onBackToCouncil: () => void;
  soundEnabled: boolean;
}

const REQUIRED_WORKING_FIELDS: {
  key: keyof ManualCalculations;
  label: string;
  unit: 'G';
}[] = [
  { key: 'ecl', label: 'ECL', unit: 'G' },
  { key: 'expectedNetProfit', label: 'Expected Net Profit', unit: 'G' },
];

const SCRATCHPAD_FIELDS: {
  key: keyof ManualCalculations;
  label: string;
  unit: 'G' | '%';
  meaning: string;
}[] = [
  { key: 'fcf', label: 'FCF', unit: 'G', meaning: 'FCF: free cash flow' },
  {
    key: 'maxPayment',
    label: 'Max Payment',
    unit: 'G',
    meaning: 'Max Payment: maximum affordable debt payment',
  },
  {
    key: 'paymentBurden',
    label: 'Payment Burden',
    unit: '%',
    meaning: 'Payment Burden: share of income or cash flow used for debt payments',
  },
  { key: 'pd', label: 'PD', unit: '%', meaning: 'PD: probability of default' },
  { key: 'lgd', label: 'LGD', unit: '%', meaning: 'LGD: loss given default' },
  { key: 'ltv', label: 'LTV', unit: '%', meaning: 'LTV: loan-to-value ratio' },
];

/** Minimum written justification for sealing a slip (matches the server rule). */
export const MIN_JUSTIFICATION_CHARS = 20;
const MAX_JUSTIFICATION_CHARS = 600;

const COMPLIANCE_STAMP_OPTIONS: ComplianceStampOption[] = [
  'Eligible under the published policy',
  'Restricted under the published policy',
  'Insufficient evidence for a definitive conclusion',
];

const RATE_TICKS = Array.from({ length: 16 }, (_, i) => i + 5); // 5% to 20% in 1% steps

const SCRATCHPAD_STORAGE_KEY = 'gringotts_slip_scratchpad_open';

function getUnsealedStorageKey(borrowerId: string): string {
  return `gringotts_slip_unsealed_${borrowerId}`;
}

function getShortComplianceLabel(
  stamp: ComplianceStampOption | null | undefined
): string {
  switch (stamp) {
    case 'Eligible under the published policy':
      return 'ELIGIBLE';
    case 'Restricted under the published policy':
      return 'RESTRICTED';
    case 'Insufficient evidence for a definitive conclusion':
      return 'INSUFFICIENT EVIDENCE';
    default:
      return 'UNSPECIFIED';
  }
}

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
  onUpdateJustification,
  onSaveSlip,
  defaultSignature = '',
  onBackToCouncil,
  soundEnabled,
}) => {
  // Scratchpad collapse state (collapsed by default, persisted in sessionStorage)
  const [scratchpadOpen, setScratchpadOpen] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(SCRATCHPAD_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  // Per-borrower unseal state so clicking "Unseal" unlocks only this borrower's slip
  const [isUnsealedForEdit, setIsUnsealedForEdit] = useState<boolean>(() => {
    try {
      return (
        sessionStorage.getItem(getUnsealedStorageKey(borrower.id)) === 'true' ||
        Boolean(borrowerState.hasUnsavedChanges)
      );
    } catch {
      return Boolean(borrowerState.hasUnsavedChanges);
    }
  });

  // Tooltip state for Scratchpad "i" icons
  const [activeInfoKey, setActiveInfoKey] = useState<string | null>(null);
  // Tooltip state for disabled "SEAL & SAVE SLIP" button
  // A loan can only be rejected once its allocation has been cleared.
  // Remembers the amount for which Reject was refused, so the notice clears with it.
  const [rejectBlockedFor, setRejectBlockedFor] = useState<string | null>(null);
  const [showSealMissingTooltip, setShowSealMissingTooltip] =
    useState<boolean>(false);

  // Seal stamp animation state (only plays when clicking "SEAL & SAVE SLIP", never on reopen)
  const [isSealingInProgress, setIsSealingInProgress] = useState<boolean>(false);
  const [justSealedAnimationActive, setJustSealedAnimationActive] =
    useState<boolean>(false);

  const sealTimeoutRef = useRef<number | null>(null);

  // Refs for keyboard focus navigation
  const requiredInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const scratchpadInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const firstStampRef = useRef<HTMLButtonElement | null>(null);
  const rateDialRef = useRef<HTMLDivElement | null>(null);
  const confirmRateBtnRef = useRef<HTMLButtonElement | null>(null);
  const firstDurationBtnRef = useRef<HTMLButtonElement | null>(null);
  const allocationInputRef = useRef<HTMLInputElement | null>(null);
  const signatureInputRef = useRef<HTMLInputElement | null>(null);
  const justificationRef = useRef<HTMLTextAreaElement | null>(null);

  // The slip being sealed is tracked explicitly: the save must apply to THIS
  // borrower even if the participant switches borrower or screen during the
  // seal animation, and it must never be dropped on unmount.
  const pendingSealBorrowerRef = useRef<string | null>(null);
  const onSaveSlipRef = useRef(onSaveSlip);
  useEffect(() => {
    onSaveSlipRef.current = onSaveSlip;
  }, [onSaveSlip]);

  useEffect(() => {
    return () => {
      if (sealTimeoutRef.current !== null) {
        window.clearTimeout(sealTimeoutRef.current);
        sealTimeoutRef.current = null;
      }
      const pending = pendingSealBorrowerRef.current;
      pendingSealBorrowerRef.current = null;
      if (pending) onSaveSlipRef.current(pending);
    };
  }, []);

  const handleToggleScratchpad = () => {
    setScratchpadOpen((prev) => {
      const next = !prev;
      try {
        sessionStorage.setItem(SCRATCHPAD_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const maxRequest = borrower.declaredPetition.requestedLoan;
  const isRejected = borrowerState.isRejected;
  const justificationText = borrowerState.justification ?? '';

  // A borrower's slip is locked in sealed state when slipSaved is true and not currently unsealed for editing
  const isSlipSealedAndLocked = borrowerState.slipSaved && !isUnsealedForEdit;
  const isReadOnly =
    portfolioSealed || isSlipSealedAndLocked || isSealingInProgress;

  // Unseal handler: unlocks only the currently open borrower's slip so it can be edited again
  const handleUnsealSlip = () => {
    if (portfolioSealed || isSealingInProgress) return;
    if (soundEnabled) playDocumentMove();
    setJustSealedAnimationActive(false);
    setIsUnsealedForEdit(true);
    try {
      sessionStorage.setItem(getUnsealedStorageKey(borrower.id), 'true');
    } catch {
      // Ignore storage errors
    }
  };

  // =========================================================================
  // MY WORKING: Required (ECL, Net Profit) & Optional Scratchpad (6 fields)
  // =========================================================================
  const handleDecimalCalcInput = (
    key: keyof ManualCalculations,
    raw: string
  ) => {
    if (isReadOnly) return;
    // Allow digits, at most one decimal point, and optional leading minus; never round, clamp, or auto-correct
    if (raw === '' || /^-?\d*\.?\d*$/.test(raw)) {
      onUpdateCalculation(key, raw);
    }
  };

  const filledRequiredCount = REQUIRED_WORKING_FIELDS.filter(
    (f) => borrowerState.calculations[f.key].trim() !== ''
  ).length;

  const pinnedDocs = useMemo(
    () =>
      borrower.documents.filter((d) =>
        borrowerState.pinnedDocIds.includes(d.id)
      ),
    [borrower.documents, borrowerState.pinnedDocIds]
  );

  const attachedDocsList = useMemo(
    () =>
      borrower.documents.filter((d) => borrowerState.citedDocs[d.id]?.cited),
    [borrower.documents, borrowerState.citedDocs]
  );

  // =========================================================================
  // MY DECISION: Compliance Row, Rate Dial, Duration, Allocation, Reject
  // =========================================================================
  const handlePickComplianceStamp = (stamp: ComplianceStampOption) => {
    // Compliance stays selectable after Reject: a loan can be rejected on
    // affordability alone (Eligible) or because of a restricted route (Restricted).
    if (isReadOnly) return;
    if (soundEnabled) playContractSeal();
    onSelectComplianceStamp(stamp);
  };

  const handleSetRate = (rate: number) => {
    if (isReadOnly || isRejected || borrowerState.rateLocked) return;
    const clamped = Math.max(5, Math.min(20, rate));
    if (soundEnabled) playDialDetent();
    onSelectRate(clamped);
  };

  const handleStepRate = (delta: number) => {
    if (isReadOnly || isRejected || borrowerState.rateLocked) return;
    const base = borrowerState.ratePercent ?? (delta > 0 ? 4 : 21);
    const next = Math.max(5, Math.min(20, base + delta));
    handleSetRate(next);
  };

  const handleDialKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (isReadOnly || isRejected || borrowerState.rateLocked) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      handleStepRate(1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      handleStepRate(-1);
    }
  };

  // Allocation parsing & limits (whole number > 0 and <= maxRequest)
  const rawAllocTrimmed = borrowerState.allocationInput.trim();
  const parsedAllocation =
    rawAllocTrimmed === '' || !/^-?\d+$/.test(rawAllocTrimmed)
      ? NaN
      : Number(rawAllocTrimmed);

  const hasAllocatedAmount =
    rawAllocTrimmed !== '' && !Number.isNaN(parsedAllocation) && parsedAllocation > 0;
  const rejectBlockedNotice = hasAllocatedAmount && rejectBlockedFor === rawAllocTrimmed;

  const isAllocationOutOfBounds =
    rawAllocTrimmed !== '' &&
    (Number.isNaN(parsedAllocation) ||
      parsedAllocation < 0 ||
      parsedAllocation > maxRequest);

  const handleStepAllocation = (delta: number) => {
    if (isReadOnly || isRejected) return;
    const current = Number.isNaN(parsedAllocation) ? 0 : parsedAllocation;
    const next = Math.max(0, Math.min(maxRequest, current + delta));
    if (soundEnabled) playDialDetent();
    onUpdateAllocation(String(next));
  };

  const handleQuickChipAllocation = (target: number) => {
    if (isReadOnly || isRejected) return;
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

  // Authoritative treasury minus saved allocations of OTHER borrowers only.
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
  // FOOTER: 7-ITEM "TO SEAL" CHECKLIST & SEAL ANIMATION
  // =========================================================================
  interface ToSealItem {
    id: string;
    label: string;
    state: 'filled' | 'missing' | 'not_needed';
    focusTarget: 'compliance' | 'justification' | 'rate' | 'duration' | 'allocation' | 'ecl' | 'netProfit';
  }

  const toSealChecklist = useMemo<ToSealItem[]>(() => {
    const hasCompliance = Boolean(borrowerState.complianceStamp);
    const hasJustification = justificationText.trim().length >= MIN_JUSTIFICATION_CHARS;
    const hasRate =
      borrowerState.ratePercent !== null && borrowerState.rateLocked;
    const hasDuration = borrowerState.durationMonths !== null;
    const hasAllocation =
      rawAllocTrimmed !== '' &&
      !Number.isNaN(parsedAllocation) &&
      parsedAllocation > 0 &&
      parsedAllocation <= maxRequest;
    const hasEcl = borrowerState.calculations.ecl.trim() !== '';
    const hasNetProfit =
      borrowerState.calculations.expectedNetProfit.trim() !== '';

    return [
      {
        id: 'compliance',
        label: 'Compliance',
        state: hasCompliance ? 'filled' : 'missing',
        focusTarget: 'compliance',
      },
      {
        id: 'justification',
        label: 'Justification',
        state: hasJustification ? 'filled' : 'missing',
        focusTarget: 'justification',
      },
      {
        id: 'rate',
        label: 'Rate',
        state: isRejected ? 'not_needed' : hasRate ? 'filled' : 'missing',
        focusTarget: 'rate',
      },
      {
        id: 'duration',
        label: 'Duration',
        state: isRejected ? 'not_needed' : hasDuration ? 'filled' : 'missing',
        focusTarget: 'duration',
      },
      {
        id: 'allocation',
        label: 'Allocation',
        state: isRejected ? 'not_needed' : hasAllocation ? 'filled' : 'missing',
        focusTarget: 'allocation',
      },
      {
        id: 'ecl',
        label: 'ECL',
        state: isRejected ? 'not_needed' : hasEcl ? 'filled' : 'missing',
        focusTarget: 'ecl',
      },
      {
        id: 'netProfit',
        label: 'Net Profit',
        state: isRejected ? 'not_needed' : hasNetProfit ? 'filled' : 'missing',
        focusTarget: 'netProfit',
      },
    ];
  }, [
    borrowerState.complianceStamp,
    justificationText,
    borrowerState.ratePercent,
    borrowerState.rateLocked,
    borrowerState.durationMonths,
    borrowerState.calculations.ecl,
    borrowerState.calculations.expectedNetProfit,
    isRejected,
    rawAllocTrimmed,
    parsedAllocation,
    maxRequest,
  ]);

  const focusSealItem = (target: ToSealItem['focusTarget']) => {
    switch (target) {
      case 'compliance':
        firstStampRef.current?.focus();
        break;
      case 'justification':
        justificationRef.current?.focus();
        break;
      case 'rate':
        if (borrowerState.ratePercent === null) rateDialRef.current?.focus();
        else confirmRateBtnRef.current?.focus();
        break;
      case 'duration':
        firstDurationBtnRef.current?.focus();
        break;
      case 'allocation':
        allocationInputRef.current?.focus();
        break;
      case 'ecl':
        requiredInputRefs.current[0]?.focus();
        break;
      case 'netProfit':
        requiredInputRefs.current[1]?.focus();
        break;
    }
  };

  // In reject mode, only Compliance and Justification can ever be 'missing'
  const missingItemLabels = useMemo(
    () =>
      toSealChecklist
        .filter((item) => item.state === 'missing')
        .map((item) => item.label),
    [toSealChecklist]
  );

  const canSealAndSave =
    !portfolioSealed &&
    !isSlipSealedAndLocked &&
    !isSealingInProgress &&
    missingItemLabels.length === 0;

  const stillNeededTooltipText =
    missingItemLabels.length > 0
      ? `Still needed: ${missingItemLabels.join(', ')}`
      : '';

  const handleSealAndSaveClick = () => {
    if (!canSealAndSave) return;
    if (soundEnabled) playContractSeal();

    const prefersReduced =
      reducedMotion ||
      (typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    const totalDurationMs = prefersReduced ? 200 : 1200;

    setIsSealingInProgress(true);
    setJustSealedAnimationActive(true);
    setShowSealMissingTooltip(false);
    setIsUnsealedForEdit(false);
    try {
      sessionStorage.removeItem(getUnsealedStorageKey(borrower.id));
    } catch {
      // Ignore storage errors
    }

    if (sealTimeoutRef.current !== null) {
      window.clearTimeout(sealTimeoutRef.current);
      const previous = pendingSealBorrowerRef.current;
      if (previous && previous !== borrower.id) onSaveSlipRef.current(previous);
    }

    const sealingBorrowerId = borrower.id;
    pendingSealBorrowerRef.current = sealingBorrowerId;
    sealTimeoutRef.current = window.setTimeout(() => {
      pendingSealBorrowerRef.current = null;
      sealTimeoutRef.current = null;
      onSaveSlipRef.current(sealingBorrowerId);
      setIsSealingInProgress(false);
    }, totalDurationMs);
  };

  // Neutral status text in top ribbon
  const savedStatus = borrowerState.slipSaved
    ? borrowerState.savedDecision?.status ?? null
    : null;

  const showSealedOverlay = isSealingInProgress || isSlipSealedAndLocked;
  const activeComplianceStamp = isSlipSealedAndLocked
    ? borrowerState.savedDecision?.complianceStamp ??
      borrowerState.complianceStamp
    : borrowerState.complianceStamp;
  const shortComplianceText = getShortComplianceLabel(activeComplianceStamp);
  const borrowerUpperName = borrower.fullName.toUpperCase();
  const sealedIsRejected = isSlipSealedAndLocked
    ? borrowerState.savedDecision?.status === 'Rejected'
    : isRejected;

  return (
    <div className="h-full min-h-0 w-full overflow-hidden flex flex-col justify-between px-4 py-1.5 select-none bg-[#1E1411] font-sans-clean">
      {/* Scoped Keyframes for Seal Stamp (same diagonal -15deg center stamp trajectory as Reject, ~1.2s total; 200ms fade under reduced motion) */}
      <style>{`
        @keyframes ledgerSealStampThudFull {
          0% {
            opacity: 0;
            transform: translate(-50%, -50%) rotate(-15deg) scale(1.32);
          }
          28% {
            opacity: 0.98;
            transform: translate(-50%, -50%) rotate(-15deg) scale(0.97);
          }
          42% {
            opacity: 0.95;
            transform: translate(-50%, -50%) rotate(-15deg) scale(1);
          }
          100% {
            opacity: 0.95;
            transform: translate(-50%, -50%) rotate(-15deg) scale(1);
          }
        }

        @keyframes ledgerCenterStampFade {
          0% {
            opacity: 0;
            transform: translate(-50%, -50%) rotate(-15deg) scale(1);
          }
          100% {
            opacity: 0.95;
            transform: translate(-50%, -50%) rotate(-15deg) scale(1);
          }
        }

        .animate-ledger-seal-stamp-full {
          animation: ledgerSealStampThudFull 1200ms cubic-bezier(0.2, 0.9, 0.3, 1) forwards;
        }

        .reduce-motion .animate-ledger-seal-stamp-full,
        .reduce-motion .animate-ledger-rejected-stamp {
          animation: ledgerCenterStampFade 200ms ease-out forwards !important;
        }

        @media (prefers-reduced-motion: reduce) {
          .animate-ledger-seal-stamp-full,
          .animate-ledger-rejected-stamp {
            animation: ledgerCenterStampFade 200ms ease-out forwards !important;
          }
        }
      `}</style>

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
          <span className="font-mono-tabular text-[16px] font-bold text-[#D9B45F] shrink-0">
            Requested: {maxRequest} G
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {isSlipSealedAndLocked && savedStatus ? (
            <span className="px-2.5 py-0.5 rounded bg-[#2A1D17] text-[#D9B45F] border border-[#D9B45F] font-serif-cinzel text-[14px] font-bold uppercase tracking-wider">
              Sealed ({savedStatus})
            </span>
          ) : (
            <span className="px-2.5 py-0.5 rounded bg-[#1E1411] text-[#EADFC4] border border-[#B08D4A] font-serif-cinzel text-[14px] font-semibold uppercase tracking-wider">
              Draft
            </span>
          )}

          {borrowerState.slipSaved &&
            (borrowerState.hasUnsavedChanges || isUnsealedForEdit) && (
              <span className="text-[14px] text-[#D9B45F] italic font-medium">
                Unsealed for editing
              </span>
            )}

          <span className="font-mono-tabular text-[14px] text-[#EADFC4]/85">
            Draft saved {borrowerState.lastDraftSavedAt ?? '--:--'}
          </span>
        </div>
      </div>

      {/* ====================================================================
          2. COMPLIANCE ROW (TOP) — Three Options Only, Gold Highlight + Check
          ==================================================================== */}
      <div className="mt-1 px-3 py-1.5 rounded bg-[#3A2A22] border border-[#B08D4A]/80 flex items-center gap-3 shrink-0 shadow-md">
        <div className="flex-1 grid grid-cols-3 gap-2.5">
          {COMPLIANCE_STAMP_OPTIONS.map((stampText, idx) => {
            const isSelected = borrowerState.complianceStamp === stampText;

            return (
              <button
                key={stampText}
                ref={idx === 0 ? firstStampRef : undefined}
                type="button"
                disabled={isReadOnly}
                aria-label={getComplianceDecisionLabel(stampText)}
                aria-pressed={isSelected}
                onClick={() => handlePickComplianceStamp(stampText)}
                className={`h-11 px-3 rounded text-left flex items-center justify-between gap-2.5 transition-opacity cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B45F] ${
                  isSelected
                    ? 'bg-[#1E1411] text-[#F3EEE2] border-2 border-[#D9B45F] shadow-inner'
                    : 'bg-[#2A1D17] hover:bg-[#1E1411]/80 text-[#EADFC4] border border-[#B08D4A]/70'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {/* Neutral Brass-Handled Rubber Stamp SVG Icon */}
                  <div className="w-6 h-7 shrink-0 flex items-center justify-center">
                    <svg
                      width="20"
                      height="24"
                      viewBox="0 0 22 26"
                      aria-hidden="true"
                    >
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
                      <rect
                        x="3"
                        y="14"
                        width="16"
                        height="4.5"
                        rx="1.2"
                        fill="#594133"
                        stroke="#1B1612"
                        strokeWidth="1"
                      />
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

                  <span
                    className={`text-[16px] leading-[1.15] ${
                      isSelected
                        ? 'font-semibold text-[#F3EEE2]'
                        : 'font-medium text-[#EADFC4]'
                    }`}
                  >
                    {stampText}
                  </span>
                </div>

                {/* Small Gold Check on Selected Option */}
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border ${
                    isSelected
                      ? 'bg-[#D9B45F] border-[#1E1411] text-[#1B1612]'
                      : 'border-[#B08D4A]/45 bg-transparent'
                  }`}
                  aria-hidden="true"
                >
                  {isSelected && <Check className="w-4 h-4 stroke-[3]" />}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ====================================================================
          3. THE OPEN LEDGER BOOK (Two Parchment Pages, Centre Spine, Diagonal Stamps)
          ==================================================================== */}
      <div className="flex-1 min-h-0 my-1 rounded-lg ledger-book-shell p-2 relative flex flex-col overflow-hidden">
        {/* Four Aged-Brass Corner Brackets */}
        <BrassBookCorner position="tl" />
        <BrassBookCorner position="tr" />
        <BrassBookCorner position="bl" />
        <BrassBookCorner position="br" />

        {/* The only rejection animation is the final sealed stamp below (after Save & Seal). */}

        {/* B) DIAGONAL SEAL STAMP IN CENTER OF BOOK (Same original stamp animation style & neutral ink/parchment palette) */}
        {showSealedOverlay && (
          <div
            aria-live="polite"
            className={`absolute left-1/2 top-1/2 z-30 pointer-events-none select-none px-10 py-3.5 rounded border-4 border-[#1B1612] bg-[#EADFC4]/95 text-[#1B1612] shadow-2xl text-center max-w-xl ${
              justSealedAnimationActive
                ? 'animate-ledger-seal-stamp-full'
                : '-translate-x-1/2 -translate-y-1/2 -rotate-15 opacity-95'
            }`}
          >
            {sealedIsRejected ? (
              <>
                <span className="font-serif-cinzel text-2xl font-bold uppercase tracking-[0.14em] text-[#1B1612] block whitespace-nowrap">
                  {borrowerUpperName} · LOAN REJECTED
                </span>
                <span className="font-serif-cinzel text-[16px] font-bold uppercase tracking-[0.16em] text-[#1B1612] block mt-1">
                  {shortComplianceText}
                </span>
              </>
            ) : (
              <span className="font-serif-cinzel text-2xl font-bold uppercase tracking-[0.14em] text-[#1B1612] block whitespace-nowrap">
                {borrowerUpperName} · {shortComplianceText}
              </span>
            )}
          </div>
        )}

        {/* Two Parchment Pages + Centre Leather/Brass Spine */}
        <div className="flex-1 min-h-0 grid grid-cols-[1fr_14px_1fr] rounded overflow-hidden border border-[#B08D4A]/70">
          {/* ================================================================
              LEFT PAGE: "My Working" (Required 0/2 + Collapsible Scratchpad + Supports My Decision)
              ================================================================ */}
          <section
            aria-label="My Working Ledger Page"
            className="ledger-page-left px-4 py-2 flex flex-col justify-between min-h-0 overflow-y-auto"
          >
            {/* PART 2a: REQUIRED (TOP, LARGE) — Only ECL and Expected Net Profit */}
            <div className="shrink-0">
              <div className="flex items-center justify-between pb-1.5 border-b-2 border-[#1B1612]/25">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-3.5 h-3.5 rounded-full border ${
                      filledRequiredCount === 2
                        ? 'bg-[#D9B45F] border-[#1B1612]'
                        : 'bg-[#3A2A22]/20 border-[#3A2A22]/50'
                    }`}
                    aria-hidden="true"
                  />
                  <h2 className="font-serif-cinzel text-[16px] font-bold text-[#1B1612] tracking-wide">
                    My Working
                  </h2>
                  <span className="px-2 py-0.5 rounded bg-[#EADFC4] border border-[#7A5824] text-[13px] font-semibold text-[#1B1612]">
                    {isRejected ? 'Not needed' : 'Required for seal'}
                  </span>
                </div>

                <span className="font-mono-tabular text-[16px] font-bold text-[#1B1612]">
                  {filledRequiredCount} / 2
                </span>
              </div>

              {/* Two Large Required Inputs (ECL & Expected Net Profit) with Gold Border */}
              <div className="mt-2 space-y-2">
                {REQUIRED_WORKING_FIELDS.map((field, idx) => {
                  const val = borrowerState.calculations[field.key];
                  const isFlagged = Boolean(
                    borrowerState.recheckFlags?.[field.key]
                  );

                  return (
                    <div
                      key={field.key}
                      className="px-3 py-2 rounded-md bg-[#F3EEE2] border-2 border-[#B08D4A] flex items-center justify-between gap-3 shadow-xs"
                    >
                      <div className="min-w-0">
                        <label
                          htmlFor={`ledger-req-${field.key}`}
                          className="text-[16px] font-bold text-[#1B1612] block cursor-pointer leading-tight"
                        >
                          {field.label}
                        </label>
                        <span className="text-[13px] font-medium text-[#594133] block">
                          {isRejected ? 'Not needed' : 'Required for seal'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="relative flex items-center">
                          <input
                            ref={(el) => {
                              requiredInputRefs.current[idx] = el;
                            }}
                            id={`ledger-req-${field.key}`}
                            type="text"
                            inputMode="decimal"
                            disabled={isReadOnly}
                            value={val}
                            onChange={(e) =>
                              handleDecimalCalcInput(field.key, e.target.value)
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                const nextInput =
                                  requiredInputRefs.current[idx + 1];
                                if (nextInput) {
                                  nextInput.focus();
                                }
                              }
                            }}
                            placeholder="—"
                            className="w-36 h-10 pr-7 pl-3 rounded bg-[#F8F4EA] border-2 border-[#B08D4A] focus:border-[#D9B45F] font-mono-tabular text-[18px] font-bold text-[#1B1612] text-right focus:outline-none focus:ring-2 focus:ring-[#D9B45F] disabled:opacity-75"
                          />
                          <span className="absolute right-2.5 font-mono-tabular text-[16px] font-bold text-[#3A2A22] pointer-events-none">
                            {field.unit}
                          </span>
                        </div>

                        <button
                          type="button"
                          disabled={isReadOnly}
                          onClick={() => {
                            if (soundEnabled) playDocumentMove();
                            onToggleRecheckFlag(field.key);
                          }}
                          aria-pressed={isFlagged}
                          title="Toggle 'Recheck later' flag"
                          className={`px-2 py-1.5 rounded border text-[13px] leading-none flex items-center gap-1 cursor-pointer transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B08D4A] shrink-0 disabled:cursor-default ${
                            isFlagged
                              ? 'bg-[#3A2A22] text-[#D9B45F] border-[#B08D4A] font-semibold'
                              : 'bg-[#EADFC4]/70 hover:bg-[#3A2A22]/15 text-[#3A2A22] border-[#3A2A22]/35'
                          }`}
                        >
                          <Flag className="w-3.5 h-3.5 shrink-0" />
                          <span>Recheck</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* PART 2b: SCRATCHPAD (OPTIONAL) — Collapsed by Default */}
            <div className="mt-2.5 pt-2 border-t border-[#1B1612]/20 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-serif-cinzel text-[13px] font-bold uppercase tracking-wider text-[#3A2A22]/85">
                    SCRATCHPAD (OPTIONAL)
                  </div>
                  <div className="text-[14px] text-[#3A2A22]/75 leading-tight">
                    For your own working. Not needed to seal.
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleToggleScratchpad}
                  aria-expanded={scratchpadOpen}
                  className="px-2.5 py-1 rounded bg-[#EADFC4]/80 hover:bg-[#DFCFAA] border border-[#3A2A22]/35 text-[14px] font-semibold text-[#3A2A22] flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B08D4A] shrink-0"
                >
                  {scratchpadOpen ? (
                    <>
                      <ChevronDown className="w-4 h-4" />
                      <span>Hide scratchpad</span>
                    </>
                  ) : (
                    <>
                      <ChevronRight className="w-4 h-4" />
                      <span>Show scratchpad (6)</span>
                    </>
                  )}
                </button>
              </div>

              {scratchpadOpen && (
                <div className="mt-1.5 px-2.5 py-1.5 rounded bg-[#EADFC4]/45 border border-[#3A2A22]/25 divide-y divide-[#3A2A22]/15">
                  {SCRATCHPAD_FIELDS.map((field, idx) => {
                    const val = borrowerState.calculations[field.key];
                    const isFlagged = Boolean(
                      borrowerState.recheckFlags?.[field.key]
                    );
                    const isInfoOpen = activeInfoKey === field.key;

                    return (
                      <div
                        key={field.key}
                        className="py-1 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-1.5 min-w-0 relative">
                          <label
                            htmlFor={`ledger-scratch-${field.key}`}
                            className="text-[16px] font-medium text-[#3A2A22]/85 cursor-pointer"
                          >
                            {field.label}
                          </label>

                          {/* Small "i" icon showing ONLY the term's meaning on hover/focus */}
                          <div className="relative flex items-center">
                            <button
                              type="button"
                              aria-label={field.meaning}
                              onMouseEnter={() => setActiveInfoKey(field.key)}
                              onMouseLeave={() =>
                                setActiveInfoKey((prev) =>
                                  prev === field.key ? null : prev
                                )
                              }
                              onFocus={() => setActiveInfoKey(field.key)}
                              onBlur={() =>
                                setActiveInfoKey((prev) =>
                                  prev === field.key ? null : prev
                                )
                              }
                              className="w-4 h-4 rounded-full border border-[#3A2A22]/45 text-[#3A2A22]/80 hover:text-[#1B1612] hover:border-[#1B1612] flex items-center justify-center cursor-help focus:outline-none focus:ring-1 focus:ring-[#B08D4A]"
                            >
                              <Info className="w-3 h-3" />
                            </button>

                            {isInfoOpen && (
                              <div
                                role="tooltip"
                                className="absolute left-6 top-1/2 -translate-y-1/2 z-30 w-60 px-2.5 py-1.5 rounded bg-[#2A1D17] text-[#F3EEE2] border border-[#B08D4A] shadow-lg text-[13px] leading-snug pointer-events-none"
                              >
                                {field.meaning}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <div className="relative flex items-center">
                            <input
                              ref={(el) => {
                                scratchpadInputRefs.current[idx] = el;
                              }}
                              id={`ledger-scratch-${field.key}`}
                              type="text"
                              inputMode="decimal"
                              disabled={isReadOnly}
                              value={val}
                              onChange={(e) =>
                                handleDecimalCalcInput(field.key, e.target.value)
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  const nextInput =
                                    scratchpadInputRefs.current[idx + 1];
                                  if (nextInput) {
                                    nextInput.focus();
                                  }
                                }
                              }}
                              placeholder="—"
                              className="w-24 pr-6 pl-2 py-0.5 rounded bg-[#F3EEE2]/80 border border-[#3A2A22]/30 font-mono-tabular text-[16px] leading-none text-[#3A2A22] text-right focus:outline-none focus:ring-1 focus:ring-[#B08D4A] disabled:opacity-75"
                            />
                            <span className="absolute right-1.5 font-mono-tabular text-[13px] text-[#3A2A22]/75 pointer-events-none">
                              {field.unit}
                            </span>
                          </div>

                          {/* Smaller Muted "Recheck" Button */}
                          <button
                            type="button"
                            disabled={isReadOnly}
                            onClick={() => {
                              if (soundEnabled) playDocumentMove();
                              onToggleRecheckFlag(field.key);
                            }}
                            aria-pressed={isFlagged}
                            title="Toggle 'Recheck later' flag"
                            className={`px-1.5 py-0.5 rounded border text-[12px] leading-none flex items-center gap-1 cursor-pointer transition-opacity focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#B08D4A] shrink-0 disabled:cursor-default ${
                              isFlagged
                                ? 'bg-[#3A2A22] text-[#D9B45F] border-[#B08D4A] font-semibold'
                                : 'bg-transparent hover:bg-[#3A2A22]/10 text-[#3A2A22]/70 border-[#3A2A22]/25'
                            }`}
                          >
                            <Flag className="w-3 h-3 shrink-0" />
                            <span>Recheck</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="mt-1 text-[13px] italic text-[#3A2A22]/75">
                Formula sheet is provided separately.
              </div>
            </div>

            {/* Justification (required): the written basis for this decision */}
            <div className="mt-2 pt-1.5 border-t-2 border-[#1B1612]/25 flex-1 min-h-[96px] flex flex-col overflow-hidden">
              <div className="flex items-center justify-between gap-2 mb-1 shrink-0">
                <label
                  htmlFor="decision-justification"
                  className="font-serif-cinzel text-[15px] font-bold text-[#1B1612] flex items-center gap-1.5"
                >
                  <Paperclip className="w-4 h-4 text-[#7A5824]" aria-hidden="true" />
                  <span>Justification</span>
                  <span className="text-[12px] font-mono font-semibold uppercase tracking-wider text-[#6B2327]">Required</span>
                </label>
                <span
                  className={`font-mono-tabular text-[13px] shrink-0 ${
                    justificationText.trim().length >= MIN_JUSTIFICATION_CHARS ? 'text-[#3A2A22]' : 'text-[#6B2327]'
                  }`}
                >
                  {justificationText.length}/{MAX_JUSTIFICATION_CHARS}
                </span>
              </div>
              <textarea
                id="decision-justification"
                ref={justificationRef}
                required
                aria-required="true"
                aria-describedby="decision-justification-hint"
                maxLength={MAX_JUSTIFICATION_CHARS}
                rows={3}
                disabled={isReadOnly}
                value={justificationText}
                onChange={(e) => onUpdateJustification(e.target.value)}
                placeholder={
                  isRejected
                    ? 'Why are you rejecting this loan? Cite the evidence, e.g. FCF, payment burden, a restricted money route.'
                    : 'Why this amount? Cite the evidence, e.g. FCF, 40% burden limit, collateral, documents checked.'
                }
                className="w-full min-h-[64px] flex-1 resize-none px-2 py-1 rounded bg-[#F3EEE2] border border-[#3A2A22]/40 text-[15px] leading-snug text-[#1B1612] placeholder-[#3A2A22]/60 focus:outline-none focus:ring-2 focus:ring-[#B08D4A] disabled:opacity-80"
              />
              <p id="decision-justification-hint" className="mt-0.5 text-[13px] italic text-[#3A2A22]/80 shrink-0">
                At least {MIN_JUSTIFICATION_CHARS} characters. Pinned documents can be attached from the Evidence Shelf below.
              </p>

              {attachedDocsList.length > 0 ? (
                <div className="mt-1 max-h-[96px] overflow-y-auto pr-1 space-y-1.5 shrink-0" aria-label={`Attached evidence (${attachedDocsList.length})`}>
                  {attachedDocsList.map((doc) => {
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
                            <span className="text-[15px] font-bold text-[#1B1612] truncate">
                              {doc.tab}
                            </span>
                            <span className="font-mono-tabular text-[14px] text-[#3A2A22] shrink-0">
                              {doc.referenceNumber}
                            </span>
                          </div>

                          {!isReadOnly && (
                            <button
                              type="button"
                              onClick={() => {
                                if (soundEnabled) playDocumentMove();
                                onToggleCiteDoc(doc.id);
                              }}
                              className="px-2 py-0.5 rounded bg-[#3A2A22] hover:bg-[#1E1411] text-[#F3EEE2] text-[13px] leading-none font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B45F] shrink-0"
                            >
                              Detach
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={80}
                            disabled={isReadOnly}
                            value={entry.why}
                            onChange={(e) =>
                              onUpdateCiteWhy(doc.id, e.target.value)
                            }
                            placeholder="Why? (One-line note)"
                            aria-label={`Why does ${doc.tab} support your decision?`}
                            className="flex-1 px-2 py-0.5 rounded bg-[#EADFC4]/60 border border-[#3A2A22]/40 text-[15px] text-[#1B1612] placeholder-[#3A2A22]/60 focus:outline-none focus:ring-2 focus:ring-[#B08D4A]"
                          />
                          <span className="font-mono-tabular text-[13px] text-[#3A2A22] shrink-0">
                            {entry.why.length}/80
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </section>

          {/* ================================================================
              CENTRE SPINE OF THE OPEN LEDGER BOOK
              ================================================================ */}
          <div
            className="ledger-spine relative flex flex-col items-center justify-around py-4"
            aria-hidden="true"
          >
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
            className="ledger-page-right px-4 py-2 flex flex-col justify-between min-h-0 overflow-y-auto"
          >
            {/* Right Page Header */}
            <div className="flex items-center justify-between pb-1.5 border-b-2 border-[#1B1612]/25 shrink-0">
              <h2 className="font-serif-cinzel text-[16px] font-bold text-[#1B1612] tracking-wide">
                My Decision
              </h2>
              <span className="font-mono-tabular text-[15px] font-semibold text-[#3A2A22]">
                Treasury remaining: {treasuryRemainingOtherBorrowers} G
              </span>
            </div>

            {/* 1. HERO BRASS RATE DIAL (5%–20% in 1% Steps) + "Required" Label */}
            <div
              className={`flex items-center justify-between gap-3 py-1 transition-opacity shrink-0 ${
                isRejected ? 'opacity-35 pointer-events-none' : ''
              }`}
            >
              {/* Engraved Circular Brass Dial */}
              <div
                ref={rateDialRef}
                tabIndex={
                  isReadOnly || isRejected || borrowerState.rateLocked ? -1 : 0
                }
                role="slider"
                aria-label="Annual Interest Rate Dial (5% to 20%)"
                aria-valuemin={5}
                aria-valuemax={20}
                aria-valuenow={borrowerState.ratePercent ?? undefined}
                onKeyDown={handleDialKeyDown}
                className="relative w-[132px] h-[132px] min-[1400px]:w-[150px] min-[1400px]:h-[150px] min-[1600px]:w-[208px] min-[1600px]:h-[208px] [@media(min-height:820px)]:w-[166px] [@media(min-height:820px)]:h-[166px] shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#1B1612]"
              >
                <svg
                  viewBox="0 0 220 220"
                  className="w-full h-full overflow-visible"
                >
                  <defs>
                    <radialGradient
                      id="brassDialBezel"
                      cx="50%"
                      cy="40%"
                      r="55%"
                    >
                      <stop offset="0%" stopColor="#E8C97A" />
                      <stop offset="65%" stopColor="#B08D4A" />
                      <stop offset="100%" stopColor="#6E5223" />
                    </radialGradient>
                  </defs>

                  <circle
                    cx="110"
                    cy="110"
                    r="104"
                    fill="url(#brassDialBezel)"
                    stroke="#1E1411"
                    strokeWidth="2.5"
                  />
                  <circle
                    cx="110"
                    cy="110"
                    r="74"
                    fill="#1E1411"
                    stroke="#D9B45F"
                    strokeWidth="1.5"
                  />

                  {RATE_TICKS.map((r) => {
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
                          isReadOnly || borrowerState.rateLocked
                            ? 'cursor-not-allowed'
                            : 'cursor-pointer'
                        }
                      >
                        <title>{`Select ${r}% interest rate`}</title>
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

                  {borrowerState.ratePercent !== null && (
                    <g
                      style={{
                        transform: `rotate(${
                          -135 + ((borrowerState.ratePercent - 5) / 15) * 270
                        }deg)`,
                        transformOrigin: '110px 110px',
                        transition: reducedMotion
                          ? 'none'
                          : 'transform 160ms ease-out',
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
                        {borrowerState.rateLocked ? 'Confirmed' : 'Unconfirmed'}
                      </span>
                    </>
                  ) : (
                    <span className="text-[14px] font-semibold text-[#EADFC4] leading-tight">
                      No rate chosen
                    </span>
                  )}
                </div>
              </div>

              {/* Right of Dial: Heading + "Required" Badge + Step Buttons + Confirm/Unlock */}
              <div className="flex-1 flex flex-col justify-center gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[16px] font-serif-cinzel font-bold text-[#1B1612]">
                    Interest rate (5%–20%)
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-[#EADFC4] border border-[#7A5824] text-[12px] font-semibold text-[#1B1612]">
                    {isRejected ? 'Not needed' : 'Required'}
                  </span>
                </div>

                {/* Small - / + Buttons */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={
                      isReadOnly || isRejected || borrowerState.rateLocked
                    }
                    onClick={() => handleStepRate(-1)}
                    aria-label="Decrease rate by 1%"
                    className="btn-brass px-3 py-1 rounded font-mono-tabular text-[15px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B1612]"
                  >
                    <Minus className="w-4 h-4" />
                    <span>1%</span>
                  </button>
                  <button
                    type="button"
                    disabled={
                      isReadOnly || isRejected || borrowerState.rateLocked
                    }
                    onClick={() => handleStepRate(1)}
                    aria-label="Increase rate by 1%"
                    className="btn-brass px-3 py-1 rounded font-mono-tabular text-[15px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B1612]"
                  >
                    <Plus className="w-4 h-4" />
                    <span>1%</span>
                  </button>
                </div>

                {/* Confirm Rate + Unlock */}
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    ref={confirmRateBtnRef}
                    type="button"
                    disabled={
                      isReadOnly ||
                      isRejected ||
                      borrowerState.ratePercent === null ||
                      borrowerState.rateLocked
                    }
                    onClick={() => {
                      if (borrowerState.ratePercent === null) return;
                      if (soundEnabled) playContractSeal();
                      onToggleRateLock(true);
                    }}
                    className={`px-3 py-1.5 rounded font-serif-cinzel text-[14px] font-bold flex items-center gap-1.5 border transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B1612] ${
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
                      isReadOnly || isRejected || !borrowerState.rateLocked
                    }
                    onClick={() => {
                      if (soundEnabled) playDialDetent();
                      onToggleRateLock(false);
                    }}
                    className={`px-2.5 py-1.5 rounded font-serif-cinzel text-[14px] font-semibold flex items-center gap-1 border transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B1612] ${
                      borrowerState.rateLocked && !isReadOnly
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

            {/* 2. DURATION: Three Brass Plates ("3 months", "6 months", "9 months") + "Required" Label */}
            <div
              className={`py-1.5 border-t border-[#1B1612]/20 transition-opacity shrink-0 ${
                isRejected ? 'opacity-35 pointer-events-none' : ''
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <span className="font-serif-cinzel text-[16px] font-bold text-[#1B1612]">
                    Duration
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-[#EADFC4] border border-[#7A5824] text-[12px] font-semibold text-[#1B1612]">
                    {isRejected ? 'Not needed' : 'Required'}
                  </span>
                </div>
                <span className="font-mono-tabular text-[15px] text-[#3A2A22]">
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
                      disabled={isReadOnly || isRejected}
                      onClick={() => {
                        if (soundEnabled) playDialDetent();
                        onSelectDuration(months);
                      }}
                      aria-pressed={isSelected}
                      className={`py-1.5 px-2 rounded font-serif-cinzel text-[15px] font-bold border-2 transition-opacity cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B1612] ${
                        isSelected
                          ? 'bg-[#1E1411] text-[#D9B45F] border-[#B08D4A] shadow-inner'
                          : 'btn-brass text-[#1B1612]'
                      }`}
                    >
                      {months} months
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. ALLOCATION: Numeric Input (G), -/+, Quick Chips, Coin Heap + "Required" Label */}
            <div
              className={`py-1.5 border-t border-[#1B1612]/20 transition-opacity shrink-0 ${
                isRejected ? 'opacity-35 pointer-events-none' : ''
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="ledger-allocation-input"
                    className="font-serif-cinzel text-[16px] font-bold text-[#1B1612]"
                  >
                    Allocation
                  </label>
                  <span className="px-1.5 py-0.5 rounded bg-[#EADFC4] border border-[#7A5824] text-[12px] font-semibold text-[#1B1612]">
                    {isRejected ? 'Not needed' : 'Required'}
                  </span>
                </div>
                <span className="font-mono-tabular text-[15px] font-bold text-[#1B1612]">
                  {Number.isNaN(parsedAllocation) ? 0 : parsedAllocation} of{' '}
                  {maxRequest} G requested
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isReadOnly || isRejected}
                    onClick={() => handleStepAllocation(-5)}
                    aria-label="Decrease allocation by 5 G"
                    className="btn-brass p-1.5 rounded text-[#1B1612] cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B1612]"
                  >
                    <Minus className="w-4 h-4" />
                  </button>

                  <div className="relative">
                    <input
                      ref={allocationInputRef}
                      id="ledger-allocation-input"
                      type="text"
                      inputMode="numeric"
                      disabled={isReadOnly || isRejected}
                      value={borrowerState.allocationInput}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw === '' || /^-?\d*$/.test(raw)) {
                          onUpdateAllocation(raw);
                        }
                      }}
                      placeholder="—"
                      className={`w-28 pr-6 pl-2.5 py-1 rounded bg-[#F3EEE2] font-mono-tabular text-[18px] leading-none font-bold text-[#1B1612] text-right focus:outline-none disabled:opacity-75 ${
                        isAllocationOutOfBounds
                          ? 'border-2 border-[#D9B45F] ring-2 ring-[#D9B45F]'
                          : 'border border-[#3A2A22]/70 focus:ring-2 focus:ring-[#B08D4A]'
                      }`}
                    />
                    <span className="absolute right-2 top-1/2 -translate-y-1/2 font-mono-tabular text-[15px] font-bold text-[#3A2A22] pointer-events-none">
                      G
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={isReadOnly || isRejected}
                    onClick={() => handleStepAllocation(5)}
                    aria-label="Increase allocation by 5 G"
                    className="btn-brass p-1.5 rounded text-[#1B1612] cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B1612]"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                {/* Quick Chips: "0", "Half", "Requested" */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={isReadOnly || isRejected}
                    onClick={() => handleQuickChipAllocation(0)}
                    className="px-2 py-1 rounded bg-[#3A2A22] hover:bg-[#1E1411] text-[#F3EEE2] border border-[#B08D4A] font-mono-tabular text-[14px] cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B45F]"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    disabled={isReadOnly || isRejected}
                    onClick={() =>
                      handleQuickChipAllocation(Math.round(maxRequest / 2))
                    }
                    className="px-2 py-1 rounded bg-[#3A2A22] hover:bg-[#1E1411] text-[#F3EEE2] border border-[#B08D4A] font-serif-cinzel text-[14px] cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B45F]"
                  >
                    Half
                  </button>
                  <button
                    type="button"
                    disabled={isReadOnly || isRejected}
                    onClick={() => handleQuickChipAllocation(maxRequest)}
                    className="px-2 py-1 rounded bg-[#3A2A22] hover:bg-[#1E1411] text-[#F3EEE2] border border-[#B08D4A] font-serif-cinzel text-[14px] cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B45F]"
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
                      <span className="font-mono-tabular text-[13px] text-[#3A2A22]/60">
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
                  <span className="font-mono-tabular text-[12px] leading-none text-[#3A2A22] mt-0.5">
                    1c={coinScale}G
                  </span>
                </div>
              </div>
            </div>

            {/* 4. REJECT THIS LOAN (Immediate action + original center diagonal stamp animation) */}
            <div className="pt-1.5 border-t border-[#1B1612]/20 shrink-0">
              {isRejected ? (
                <button
                  type="button"
                  disabled={isReadOnly}
                  onClick={() => {
                    if (soundEnabled) playDocumentMove();
                    onToggleReject(false);
                  }}
                  className="w-full py-1.5 px-3 rounded bg-[#3A2A22] hover:bg-[#1E1411] text-[#F3EEE2] border-2 border-[#B08D4A] font-serif-cinzel text-[15px] font-bold flex items-center justify-center gap-2 cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B45F]"
                >
                  <Ban className="w-4 h-4 text-[#D9B45F]" />
                  <span>Undo reject (restore draft terms)</span>
                </button>
              ) : (
                <>
                  {/* aria-disabled (not disabled) so a click can explain why rejecting is blocked. */}
                  <button
                    type="button"
                    disabled={isReadOnly}
                    aria-disabled={hasAllocatedAmount ? "true" : undefined}
                    aria-describedby={rejectBlockedNotice ? "reject-blocked-notice" : undefined}
                    onClick={() => {
                      if (hasAllocatedAmount) {
                        setRejectBlockedFor(rawAllocTrimmed);
                        return;
                      }
                      setRejectBlockedFor(null);
                      if (soundEnabled) playDocumentMove();
                      onToggleReject(true);
                    }}
                    className={`w-full py-1.5 px-3 rounded border font-serif-cinzel text-[15px] font-bold flex items-center justify-center gap-2 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B1612] disabled:cursor-default ${
                      hasAllocatedAmount
                        ? 'bg-[#E6DCC6] text-[#1B1612]/45 border-[#3A2A22]/30 cursor-not-allowed'
                        : 'bg-[#F3EEE2] hover:bg-[#3A2A22] text-[#1B1612] hover:text-[#F3EEE2] border-[#3A2A22] cursor-pointer'
                    }`}
                  >
                    <Ban className="w-4 h-4" />
                    <span>Reject this loan</span>
                  </button>
                  {rejectBlockedNotice ? (
                    <p id="reject-blocked-notice" role="alert" className="mt-1 text-[13px] font-semibold text-[#6B2327]">
                      Clear the allocated amount before rejecting this loan.
                    </p>
                  ) : null}
                </>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* ====================================================================
          4. EVIDENCE SHELF UNDER THE BOOK (Preserved)
          ==================================================================== */}
      <div className="h-10 px-3 rounded bg-[#2A1D17] border border-[#B08D4A]/80 flex items-center gap-3 shrink-0 overflow-x-auto shadow-md">
        <span className="font-serif-cinzel text-[15px] font-bold text-[#D9B45F] shrink-0">
          Evidence Shelf:
        </span>

        {pinnedDocs.length === 0 ? (
          <span className="text-[16px] italic text-[#EADFC4]/85">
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
                  <span className="text-[15px] font-medium text-[#F3EEE2]">
                    {doc.tab}
                  </span>
                  <span className="font-mono-tabular text-[14px] text-[#D9B45F]">
                    {doc.referenceNumber}
                  </span>
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() => {
                        if (soundEnabled) playDocumentMove();
                        onToggleCiteDoc(doc.id);
                      }}
                      className={`px-2 py-0.5 rounded text-[13px] leading-none font-serif-cinzel font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B45F] ${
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
          5. FOOTER ROW: SIGNATURE, 7-ITEM "TO SEAL" CHECKLIST, SEAL & SAVE, UNSEAL, BACK TO COUNCIL TABLE
          ==================================================================== */}
      <div className="mt-1 min-h-12 py-1 px-3 rounded bg-[#3A2A22] border border-[#B08D4A] flex items-center justify-between gap-2.5 shrink-0 shadow-lg">
        {/* Left: Investigator Signature + Quick Sign */}
        <div className="flex items-center gap-2 shrink-0">
          <label
            htmlFor="investigator-signature-input"
            className="font-serif-cinzel text-[15px] font-bold text-[#F3EEE2] flex items-center gap-1.5"
          >
            <Feather className="w-4 h-4 text-[#D9B45F]" />
            <span>Signature:</span>
          </label>
          <input
            ref={signatureInputRef}
            id="investigator-signature-input"
            type="text"
            disabled={isReadOnly}
            value={borrowerState.signature !== '' ? borrowerState.signature : defaultSignature}
            onFocus={() => {
              // Turn the pre-filled team name into an editable value on first edit.
              if (borrowerState.signature === '' && defaultSignature) onUpdateSignature(defaultSignature);
            }}
            onChange={(e) => onUpdateSignature(e.target.value)}
            placeholder="Team signature (optional)"
            aria-describedby="investigator-signature-hint"
            className="w-36 px-2.5 py-0.5 rounded bg-[#EADFC4] border border-[#B08D4A] font-signature text-[18px] leading-tight font-bold text-[#1B1612] placeholder-[#3A2A22]/60 focus:outline-none focus:ring-2 focus:ring-[#D9B45F] disabled:opacity-75"
          />
          <span id="investigator-signature-hint" className="sr-only">
            Optional. Defaults to your team name.
          </span>
          {!isReadOnly && defaultSignature && (
            <button
              type="button"
              onClick={() => onUpdateSignature(defaultSignature)}
              title="Reset the signature to your team name"
              className="px-2 py-1 rounded bg-[#1E1411] hover:bg-[#2A1D17] border border-[#B08D4A] text-[14px] text-[#EADFC4] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B45F]"
            >
              Quick Sign
            </button>
          )}
        </div>

        {/* Centre: Compact 7-Item "To Seal" Checklist (Empty circle vs Gold tick vs "Not needed"; no orange/red) */}
        <div
          aria-label="To seal checklist"
         className="flex-1 min-w-0 flex items-center justify-center gap-1.5 overflow-x-auto px-1"
        >
          <span className="font-serif-cinzel text-[13px] font-bold uppercase tracking-wider text-[#D9B45F] shrink-0 mr-0.5">
            To seal:
          </span>

          {toSealChecklist.map((item) => {
            if (item.state === 'not_needed') {
              return (
                <div
                  key={item.id}
                  className="px-2 py-0.5 rounded bg-[#2A1D17]/80 border border-[#B08D4A]/35 flex items-center gap-1 text-[13px] text-[#EADFC4]/65 shrink-0"
                >
                  <span>{item.label}:</span>
                  <span className="italic">Not needed</span>
                </div>
              );
            }

            const isFilled = item.state === 'filled';

            return (
              <button
                key={item.id}
                type="button"
                disabled={isReadOnly}
                onClick={() => focusSealItem(item.focusTarget)}
                className={`px-2 py-0.5 rounded border flex items-center gap-1.5 text-[14px] shrink-0 cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B45F] ${
                  isFilled
                    ? 'bg-[#1E1411] border-[#D9B45F] text-[#F3EEE2]'
                    : 'bg-[#2A1D17] border-[#B08D4A]/45 text-[#EADFC4]/80 hover:border-[#B08D4A]'
                }`}
              >
                {isFilled ? (
                  <span
                    className="w-4 h-4 rounded-full bg-[#D9B45F] text-[#1B1612] flex items-center justify-center shrink-0"
                    aria-hidden="true"
                  >
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                ) : (
                  <span
                    className="w-4 h-4 rounded-full border border-[#EADFC4]/65 shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span className="font-medium">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right: SEAL & SAVE SLIP (with "Still needed: …" tooltip), UNSEAL (when sealed & !portfolioSealed), and Back to Council Table */}
        <div className="flex items-center gap-2 shrink-0 relative">
          <div
            className="relative"
            onMouseEnter={() => {
              if (
                !canSealAndSave &&
                missingItemLabels.length > 0 &&
                !isSlipSealedAndLocked
              ) {
                setShowSealMissingTooltip(true);
              }
            }}
            onMouseLeave={() => setShowSealMissingTooltip(false)}
            onFocus={() => {
              if (
                !canSealAndSave &&
                missingItemLabels.length > 0 &&
                !isSlipSealedAndLocked
              ) {
                setShowSealMissingTooltip(true);
              }
            }}
            onBlur={() => setShowSealMissingTooltip(false)}
            tabIndex={!canSealAndSave && !isSlipSealedAndLocked ? 0 : -1}
          >
            {showSealMissingTooltip &&
              stillNeededTooltipText &&
              !isSlipSealedAndLocked && (
                <div
                  role="tooltip"
                  className="absolute bottom-full right-0 mb-2 z-40 px-3 py-1.5 rounded bg-[#1E1411] text-[#F3EEE2] border border-[#D9B45F] shadow-xl text-[14px] whitespace-nowrap pointer-events-none"
                >
                  {stillNeededTooltipText}
                </div>
              )}

            <button
              type="button"
              disabled={!canSealAndSave}
              aria-label={
                !canSealAndSave &&
                stillNeededTooltipText &&
                !isSlipSealedAndLocked
                  ? `SEAL & SAVE SLIP (${stillNeededTooltipText})`
                  : 'SEAL & SAVE SLIP'
              }
              title={
                !canSealAndSave &&
                stillNeededTooltipText &&
                !isSlipSealedAndLocked
                  ? stillNeededTooltipText
                  : undefined
              }
              onClick={handleSealAndSaveClick}
              className={`px-3.5 py-1.5 rounded font-serif-cinzel text-[14px] font-bold uppercase tracking-wider flex items-center gap-1.5 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B45F] ${
                canSealAndSave
                  ? 'btn-gold-primary cursor-pointer'
                  : 'bg-[#1E1411] text-[#EADFC4]/45 border border-[#B08D4A]/35 cursor-not-allowed'
              }`}
            >
              <Stamp className="w-4 h-4 shrink-0" />
              <span>SEAL &amp; SAVE SLIP</span>
            </button>
          </div>

          {/* "Unseal" Button (available when this borrower's slip is sealed & portfolio is not sealed) */}
          {isSlipSealedAndLocked && !isSealingInProgress && !portfolioSealed && (
            <button
              type="button"
              onClick={handleUnsealSlip}
              className="px-3 py-1.5 rounded bg-[#2A1D17] hover:bg-[#1E1411] text-[#F3EEE2] border border-[#B08D4A] font-serif-cinzel text-[14px] font-semibold flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B45F]"
            >
              <Unlock className="w-4 h-4 text-[#D9B45F] shrink-0" />
              <span>Unseal</span>
            </button>
          )}

          {/* "Back to Council Table" Button (appears once the slip has been sealed) */}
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
              <span>Back to Council Table</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
