import { useFitToViewport } from '../hooks/useFitToViewport';
import { useRound3Countdown } from '../hooks/useRound3Countdown';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BORROWERS,
  ROUND3_MENU_BACKGROUNDS,
  ROUND3_OPENING_RESERVES,
  ROUND3_TARGET_RESERVES,
} from '../constants';
import { AUCTION_LOTS } from '../data/auctionLots';
import { ASSET_INVESTIGATIONS } from '../data/assetInvestigations';
import { readBorrowerResults, type BorrowerResultType } from '../state/borrowerResults';
import { readAuctionState } from '../state/auctionStore';
import {
  hydrateFinalSubmissionFromBackend,
  isFinalUnlocked,
  readFinalSubmission,
  submitFinalOnBackend,
  type FinalSubmissionRecord,
} from '../state/finalSubmission';
import { hydrateAuctionFromBackend } from '../state/auctionStore';
import { useRouter } from 'next/navigation';
import { ROUND_ACCESS_CHANGED_EVENT } from '@/lib/api/client';
import { useOptionalCompetition } from '@/features/competition/competition-provider';


interface FinalTreasuryStatementScreenProps {
  navigate: (to: string) => void;
  borrowers?: typeof BORROWERS;
  requiredBorrowers?: number;
  openingReserves?: number;
}

type SealCeremonyPhase =
  | 'open'
  | 'confirming'
  | 'closing-book'
  | 'pressing-seal'
  | 'stamping-secured'
  | 'sealed-readonly';

function getEndingStampStyle(type: BorrowerResultType | undefined): {
  color: string;
  borderColor: string;
} {
  if (type === 'good') {
    return {
      color: '#10b981',
      borderColor: '#10b981',
    };
  }
  if (type === 'bad') {
    return {
      color: '#8b2626',
      borderColor: '#8b2626',
    };
  }
  return {
    color: '#b69246',
    borderColor: '#b69246',
  };
}

/**
 * Large Wax Seal SVG for the closed ledger book cover
 */
function LedgerCoverWaxSealSvg() {
  return (
    <svg
      width="86"
      height="86"
      viewBox="0 0 86 86"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle
        cx="43"
        cy="43"
        r="38"
        fill="#6b2323"
        stroke="#3e1212"
        strokeWidth="2.5"
      />
      <circle
        cx="43"
        cy="43"
        r="30"
        fill="none"
        stroke="#c9a45c"
        strokeWidth="1.2"
        strokeDasharray="3 2"
      />
      <circle
        cx="43"
        cy="43"
        r="24"
        fill="none"
        stroke="#c9a45c"
        strokeWidth="0.9"
      />
      <path
        d="M43 24L47.8 34.4L59 36L50.8 43.9L52.8 55L43 49.7L33.2 55L35.2 43.9L27 36L38.2 34.4L43 24Z"
        fill="#c9a45c"
      />
    </svg>
  );
}

export default function FinalTreasuryStatementScreen({
  navigate,
  borrowers: borrowersProp,
  requiredBorrowers,
  openingReserves,
}: FinalTreasuryStatementScreenProps) {
  // Exactly the height left under the Round 3 navigation bar: the page never scrolls.
  const fitToViewport = useFitToViewport<HTMLDivElement>();
  // Never fall back to the static catalog; empty means no positively funded borrowers.
  const visibleBorrowers = borrowersProp ?? [];
  const openingCash =
    typeof openingReserves === 'number' && Number.isFinite(openingReserves)
      ? openingReserves
      : ROUND3_OPENING_RESERVES;
  const initialExistingSubmission = useMemo(() => readFinalSubmission(), []);
  const unlockedOnMount = useMemo(
    () =>
      isFinalUnlocked(
        requiredBorrowers,
        visibleBorrowers.map((b) => b.slug),
      ),
    [requiredBorrowers, visibleBorrowers],
  );

  // Access guard: if !isFinalUnlocked() and no submission exists, redirect to /round-3/dashboard
  useEffect(() => {
    if (!unlockedOnMount && !initialExistingSubmission) {
      navigate('/round-3/dashboard');
    }
  }, [initialExistingSubmission, navigate, unlockedOnMount]);

  const [submission, setSubmission] = useState<FinalSubmissionRecord | null>(
    initialExistingSubmission
  );

  const router = useRouter();
  const competition = useOptionalCompetition();
  const [submitError, setSubmitError] = useState('');
  const [leaving, setLeaving] = useState(false);

  /** After the sealed statement: refresh this team's progress, then open the main dashboard. */
  const proceedToDashboard = async () => {
    if (leaving) return;
    setLeaving(true);
    try {
      await competition?.refreshRoundAccess();
    } catch {
      // The dashboard loads progress from the server again anyway.
    }
    window.dispatchEvent(new Event(ROUND_ACCESS_CHANGED_EVENT));
    router.push('/dashboard');
  };

  const [ceremonyPhase, setCeremonyPhase] = useState<SealCeremonyPhase>(() =>
    initialExistingSubmission ? 'sealed-readonly' : 'open'
  );
  const [goldFlashActive, setGoldFlashActive] = useState<boolean>(false);
  const ceremonyTimersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      ceremonyTimersRef.current.forEach((id) => window.clearTimeout(id));
      ceremonyTimersRef.current = [];
    };
  }, []);

  // Preload optional /images/round3/vault.webp background
  const [vaultBgLoaded, setVaultBgLoaded] = useState<boolean>(false);
  useEffect(() => {
    const img = new Image();
    img.onload = () => setVaultBgLoaded(true);
    img.onerror = () => setVaultBgLoaded(false);
    img.src = ROUND3_MENU_BACKGROUNDS.vault;
  }, []);

  // The single competition clock (admin timer), shared with every round.
  const { remainingSeconds, formatted: formattedCountdown } = useRound3Countdown();
  const isCriticalTime = remainingSeconds <= 120;

  // Read borrower and auction results (auction hydrated from backend below)
  const borrowerResultsMap = useMemo(() => readBorrowerResults(), []);
  const [auctionState, setAuctionState] = useState(() => readAuctionState());

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const next = await hydrateAuctionFromBackend();
      const hydrated = await hydrateFinalSubmissionFromBackend({
        borrowerCash: Object.values(readBorrowerResults()).reduce((sum, entry) => {
          if (entry?.status === 'finished' && typeof entry.immediateCash === 'number') {
            return sum + entry.immediateCash;
          }
          return sum;
        }, 0),
        assetProceeds: next.cashRaised,
        soldSlugs: next.soldSlugs,
      });
      if (cancelled) return;
      setAuctionState(next);
      if (hydrated) setSubmission(hydrated);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Build borrower rows for Round-2-funded borrowers only
  const borrowerRows = useMemo(() => {
    return visibleBorrowers.map((b) => {
      const entry = borrowerResultsMap[b.slug];
      const immediate =
        entry && typeof entry.immediateCash === 'number'
          ? entry.immediateCash
          : 0;
      const future =
        entry && typeof entry.futureCommitted === 'number'
          ? entry.futureCommitted
          : 0;
      const endingType: BorrowerResultType = entry?.type ?? 'middle';
      // Clean amount display (avoid duplicate G if amount string already ends with G)
      const cleanOutstanding = b.amount.replace(/\s*G$/i, '');

      return {
        slug: b.slug,
        name: b.name,
        company: b.company,
        outstanding: `${cleanOutstanding} G`,
        immediate,
        future,
        endingType,
      };
    });
  }, [borrowerResultsMap, visibleBorrowers]);

  const sumImmediate = useMemo(() => {
    if (submission) return submission.borrowerCash;
    return borrowerRows.reduce((acc, r) => acc + r.immediate, 0);
  }, [borrowerRows, submission]);

  const sumFuture = useMemo(() => {
    if (submission) return submission.futureInstalments;
    return borrowerRows.reduce((acc, r) => acc + r.future, 0);
  }, [borrowerRows, submission]);

  // Sold slugs (5 rows) and retained assets (5 unsold)
  const activeSoldSlugs = useMemo(() => {
    if (submission && submission.soldSlugs.length > 0) {
      return submission.soldSlugs;
    }
    return auctionState.soldSlugs;
  }, [auctionState.soldSlugs, submission]);

  const soldLotRows = useMemo(() => {
    const serverTotal =
      submission?.assetProceeds ??
      (auctionState.serverSynced ? auctionState.cashRaised : null);
    const catalogRows = activeSoldSlugs.map((slug) => {
      const lot = AUCTION_LOTS.find((l) => l.slug === slug);
      const inv = ASSET_INVESTIGATIONS.find((i) => i.slug === slug);
      const proceeds =
        inv && typeof inv.ownership.effectiveProceeds === 'number'
          ? inv.ownership.effectiveProceeds
          : lot
            ? lot.offer
            : 0;
      return {
        slug,
        code: lot?.code ?? 'Lot',
        name: lot?.name ?? slug,
        proceeds,
      };
    });
    // When server evaluation cash is available, scale row displays to match credited total.
    if (serverTotal == null || catalogRows.length === 0) return catalogRows;
    const catalogSum = catalogRows.reduce((sum, row) => sum + row.proceeds, 0);
    if (catalogSum <= 0) {
      const share = serverTotal / catalogRows.length;
      return catalogRows.map((row) => ({ ...row, proceeds: share }));
    }
    const scale = serverTotal / catalogSum;
    return catalogRows.map((row) => ({
      ...row,
      proceeds: Math.round(row.proceeds * scale * 100) / 100,
    }));
  }, [activeSoldSlugs, auctionState.cashRaised, auctionState.serverSynced, submission?.assetProceeds]);

  const retainedLotNames = useMemo(() => {
    const soldSet = new Set(activeSoldSlugs);
    return AUCTION_LOTS.filter((l) => !soldSet.has(l.slug))
      .map((l) => l.name)
      .join(', ');
  }, [activeSoldSlugs]);

  const sumAssetProceeds = useMemo(() => {
    if (submission) return submission.assetProceeds;
    if (
      typeof auctionState.cashRaised === 'number' &&
      auctionState.cashRaised > 0
    ) {
      return auctionState.cashRaised;
    }
    return soldLotRows.reduce((acc, r) => acc + r.proceeds, 0);
  }, [auctionState.cashRaised, soldLotRows, submission]);

  const totalReserves = useMemo(() => {
    if (submission) return submission.total;
    return openingCash + sumImmediate + sumAssetProceeds;
  }, [openingCash, submission, sumAssetProceeds, sumImmediate]);

  // Escape key cancels confirmation modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && ceremonyPhase === 'confirming') {
        e.preventDefault();
        setCeremonyPhase('open');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [ceremonyPhase]);

  // Submit Ceremony (~1.6s total):
  // 1) Book cover closes (two pages fold together, 600ms, transform + opacity)
  // 2) Wax seal presses down on cover (500ms, scale 1.4 -> 1 with opacity)
  // 3) "TREASURY SECURED" stamp lands (300ms) with a short gold flash (200ms opacity)
  // 4) Persist r3_final_submission and enter read-only state
  const handleConfirmSealAndSubmit = () => {
    if (ceremonyPhase !== 'confirming') return;

    const recordToSave: FinalSubmissionRecord = {
      submittedAt: new Date().toISOString(),
      borrowerCash: sumImmediate,
      futureInstalments: sumFuture,
      assetProceeds: sumAssetProceeds,
      soldSlugs: activeSoldSlugs,
      total: openingCash + sumImmediate + sumAssetProceeds,
    };

    // Step 1: Close book cover (600ms)
    setCeremonyPhase('closing-book');

    // Step 2: At 600ms, press wax seal onto closed cover (500ms)
    const tSeal = window.setTimeout(() => {
      setCeremonyPhase('pressing-seal');
    }, 600);

    // Step 3: At 1100ms, stamp "TREASURY SECURED" (300ms) + gold flash (200ms)
    const tStamp = window.setTimeout(() => {
      setCeremonyPhase('stamping-secured');
      setGoldFlashActive(true);

      const tFlashOff = window.setTimeout(() => {
        setGoldFlashActive(false);
      }, 200);
      ceremonyTimersRef.current.push(tFlashOff);
    }, 1100);

    // Step 4: Persist evaluation via backend, then settle read-only.
    const tDone = window.setTimeout(() => {
      void (async () => {
        const result = await submitFinalOnBackend(recordToSave);
        setSubmission(result.record);
        // Only a statement the server accepted counts as submitted.
        setSubmitError(result.ok ? '' : result.message || 'The vault did not confirm the submission.');
        setCeremonyPhase('sealed-readonly');
      })();
    }, 1600);

    ceremonyTimersRef.current.push(tSeal, tStamp, tDone);
  };

  if (!unlockedOnMount && !initialExistingSubmission) {
    return null;
  }

  const isClosedBookView =
    ceremonyPhase === 'pressing-seal' ||
    ceremonyPhase === 'stamping-secured' ||
    ceremonyPhase === 'sealed-readonly';

  return (
    <div ref={fitToViewport} className="r3-final-scope relative w-full overflow-hidden flex flex-col justify-between select-none">
      {/* Dark warm background with optional /images/round3/vault.webp and heavy dark overlay */}
      <div
        className="pointer-events-none fixed inset-0 z-0"
        aria-hidden="true"
        style={{
          background:
            'radial-gradient(ellipse at 50% 40%, #1c130d 0%, #110c08 60%, #0e0a08 100%)',
        }}
      >
        {vaultBgLoaded && (
          <img
            src={ROUND3_MENU_BACKGROUNDS.vault}
            alt=""
            className="w-full h-full object-cover object-center opacity-35"
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(14,10,8,0.92) 0%, rgba(14,10,8,0.78) 30%, rgba(14,10,8,0.82) 75%, rgba(14,10,8,0.96) 100%)',
          }}
        />
      </div>

      {/* 1) Thin Top Bar (44px) */}
      <header className="relative z-20 h-[44px] w-full shrink-0 px-6 border-b border-[#c9a45c]/30 bg-[#0e0a08]/95 grid grid-cols-3 items-center">
        {/* Left: ← TREASURY DASHBOARD */}
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => navigate('/round-3/dashboard')}
            className="font-cinzel text-[11px] tracking-[0.2em] uppercase text-[#c9a45c] hover:text-[#f1e4c3] transition-opacity cursor-pointer focus:outline-none focus-visible:underline"
          >
            ← TREASURY DASHBOARD
          </button>
        </div>

        {/* Center: FINAL TREASURY STATEMENT */}
        <div className="text-center">
          <h1 className="font-cinzel text-[13px] sm:text-[14px] font-bold tracking-[0.22em] uppercase text-[#f1e4c3] truncate">
            FINAL TREASURY STATEMENT
          </h1>
        </div>

        {/* Right: Same countdown as dashboard */}
        <div className="flex items-center justify-end gap-2">
          <span className="font-cinzel text-[10px] tracking-[0.18em] uppercase text-[#c9a45c]/75 hidden sm:inline">
            Until vault default
          </span>
          <span
            className={`font-cinzel r3-tabular text-[14px] font-bold tracking-[0.14em] ${
              isCriticalTime
                ? 'text-[#dc2626] animate-pulse'
                : 'text-[#f1e4c3]'
            }`}
          >
            {formattedCountdown}
          </span>
        </div>
      </header>

      {/* 2) Main Stage: Reserves Line Above Book + Open Ledger Book (or Closed Sealed Book) */}
      <main className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center px-3">
        {/* Small line above the book:
            "Total reserves: {openingReserves + borrowerImmediateCash + assetProceeds} G / {target} G" */}
        <div className="h-[28px] shrink-0 flex items-center justify-center mb-1.5">
          <p className="font-cinzel r3-tabular text-[13px] tracking-[0.16em] uppercase text-[#f1e4c3]">
            Total reserves: {totalReserves.toLocaleString()} G /{' '}
            {ROUND3_TARGET_RESERVES.toLocaleString()} G
          </p>
        </div>

        {/* OPEN LEDGER BOOK VIEW (shown during 'open', 'confirming', and folding in 'closing-book') */}
        {!isClosedBookView ? (
          <div className="relative flex flex-col items-center justify-center flex-1 min-h-0 w-full pb-1">
            {/* Outer Leather Cover Edge around the Two Facing Cream Pages */}
            <div
              data-closing={ceremonyPhase === 'closing-book' ? 'true' : 'false'}
              className="r3-ledger-book-shell relative p-[10px] bg-[#1a120c] border border-[#c9a45c]/55 shadow-2xl grid grid-cols-2"
            >
              {/* LEFT PAGE: "DEBTS SETTLED" */}
              <section
                aria-label="Debts Settled"
                className="r3-ledger-page r3-ledger-page-left relative px-6 py-4"
              >
                {/* Heading (auto) */}
                <div className="pb-2.5 border-b border-[#b69246] flex items-baseline justify-between">
                  <div>
                    <span className="block font-cinzel text-[10px] tracking-[0.22em] uppercase text-[#6e5d4b]">
                      FOLIO I · BORROWER RECOVERY
                    </span>
                    <h2 className="font-cinzel text-[18px] font-bold tracking-[0.12em] uppercase text-[#1d1610] mt-0.5">
                      DEBTS SETTLED
                    </h2>
                  </div>
                  <span className="font-cinzel r3-tabular text-[11px] tracking-[0.16em] uppercase text-[#6e5d4b]">
                    {borrowerRows.length} {borrowerRows.length === 1 ? 'Account' : 'Accounts'}
                  </span>
                </div>

                {/* List (1fr, min-height 0, overflow hidden): 6 rows in standard order */}
                <div className="py-2 grid grid-rows-6 gap-1.5 min-h-0 overflow-hidden">
                  {borrowerRows.map((row, idx) => {
                    const stampStyle = getEndingStampStyle(row.endingType);
                    return (
                      <div
                        key={row.slug}
                        style={{
                          animationDelay: `${300 + idx * 90}ms`,
                        }}
                        className="r3-ledger-ink-row px-3 py-1.5 border-b border-[#b69246]/45 flex items-center justify-between gap-3 min-h-0 overflow-hidden"
                      >
                        {/* Left: Name (Cinzel) + Company small + Outstanding */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline gap-2 min-w-0">
                            <span className="font-cinzel text-[14px] font-bold text-[#1d1610] truncate">
                              {row.name}
                            </span>
                            <span className="text-[#b69246]">·</span>
                            <span className="font-garamond italic text-[14px] text-[#6e5d4b] truncate">
                              {row.company}
                            </span>
                          </div>
                          <div className="font-garamond r3-tabular text-[14px] text-[#6e5d4b] leading-tight">
                            Outstanding {row.outstanding}
                          </div>
                        </div>

                        {/* Right: Immediate · Future + Colored SETTLED Stamp */}
                        <div className="shrink-0 flex items-center gap-3">
                          <div className="text-right font-garamond r3-tabular text-[15px] font-semibold text-[#1d1610] whitespace-nowrap">
                            Immediate {row.immediate.toLocaleString()} G ·
                            Future {row.future.toLocaleString()} G
                          </div>
                          <span
                            style={{
                              color: stampStyle.color,
                              borderColor: stampStyle.borderColor,
                            }}
                            className="font-cinzel text-[10px] font-bold tracking-[0.16em] uppercase px-2 py-0.5 border shrink-0"
                          >
                            SETTLED
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Page Footer Totals (auto) */}
                <div className="pt-2.5 border-t border-[#b69246] flex items-center justify-between gap-4">
                  <div className="font-cinzel r3-tabular text-[13px] font-bold tracking-[0.08em] text-[#1d1610]">
                    Collected now {sumImmediate.toLocaleString()} G
                  </div>
                  <div className="font-cinzel r3-tabular text-[13px] font-semibold tracking-[0.08em] text-[#6e5d4b]">
                    Future instalments {sumFuture.toLocaleString()} G
                  </div>
                </div>
              </section>

              {/* RIGHT PAGE: "ASSETS SOLD" */}
              <section
                aria-label="Assets Sold"
                className="r3-ledger-page r3-ledger-page-right relative px-6 py-4"
              >
                {/* Heading (auto) */}
                <div className="pb-2.5 border-b border-[#b69246] flex items-baseline justify-between">
                  <div>
                    <span className="block font-cinzel text-[10px] tracking-[0.22em] uppercase text-[#6e5d4b]">
                      FOLIO II · CHAMBER AUCTION
                    </span>
                    <h2 className="font-cinzel text-[18px] font-bold tracking-[0.12em] uppercase text-[#1d1610] mt-0.5">
                      ASSETS SOLD
                    </h2>
                  </div>
                  <span className="font-cinzel r3-tabular text-[11px] tracking-[0.16em] uppercase text-[#6e5d4b]">
                    {soldLotRows.length} {soldLotRows.length === 1 ? 'Lot' : 'Lots'} Liquidated
                  </span>
                </div>

                {/* List (1fr, min-height 0, overflow hidden): 5 sold rows + Assets retained line */}
                <div className="py-2 flex flex-col justify-between min-h-0 overflow-hidden">
                  <div className="grid grid-rows-5 gap-2 flex-1 min-h-0 overflow-hidden">
                    {soldLotRows.map((lotRow, idx) => (
                      <div
                        key={lotRow.slug}
                        style={{
                          animationDelay: `${300 + (idx + 6) * 90}ms`,
                        }}
                        className="r3-ledger-ink-row px-3 py-2 border-b border-[#b69246]/45 flex items-center justify-between gap-4 min-h-0 overflow-hidden"
                      >
                        <div className="min-w-0 flex items-baseline gap-2.5">
                          <span className="font-cinzel r3-tabular text-[12px] font-bold tracking-[0.14em] uppercase text-[#6e5d4b] shrink-0">
                            {lotRow.code}
                          </span>
                          <span className="text-[#b69246]">·</span>
                          <span className="font-cinzel text-[14px] font-bold text-[#1d1610] truncate">
                            {lotRow.name}
                          </span>
                        </div>

                        <div className="shrink-0 font-cinzel r3-tabular text-[14px] font-bold text-[#1d1610] whitespace-nowrap">
                          Proceeds {lotRow.proceeds.toLocaleString()} G
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Small line below the 5 rows: "Assets retained: {names, comma-separated}" */}
                  <div
                    style={{
                      animationDelay: `${300 + 11 * 90}ms`,
                    }}
                    className="r3-ledger-ink-row pt-2 px-1 shrink-0"
                  >
                    <p className="font-garamond italic text-[15px] text-[#6e5d4b] truncate">
                      Assets retained: {retainedLotNames}
                    </p>
                  </div>
                </div>

                {/* Page Footer Total (auto) */}
                <div className="pt-2.5 border-t border-[#b69246] flex items-center justify-end">
                  <div className="font-cinzel r3-tabular text-[14px] font-bold tracking-[0.08em] text-[#1d1610]">
                    Raised from assets {sumAssetProceeds.toLocaleString()} G
                  </div>
                </div>
              </section>

              {/* Center Spine Crease & Binding Shadow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-[10px] bottom-[10px] left-1/2 -translate-x-1/2 w-6 z-20"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(29,22,16,0) 0%, rgba(29,22,16,0.22) 42%, rgba(29,22,16,0.45) 50%, rgba(29,22,16,0.22) 58%, rgba(29,22,16,0) 100%)',
                }}
              />
            </div>

            {/* Gold Ribbon Bookmark Button ("SEAL & SUBMIT", hangs below center spine) */}
            <div className="h-[44px] shrink-0 flex items-start justify-center">
              <button
                type="button"
                disabled={ceremonyPhase !== 'open'}
                onClick={() => setCeremonyPhase('confirming')}
                className="r3-ribbon-bookmark px-8 pt-2 pb-3.5 font-cinzel text-[12px] font-bold tracking-[0.2em] uppercase text-[#1d1610] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f1e4c3]"
              >
                SEAL &amp; SUBMIT
              </button>
            </div>
          </div>
        ) : (
          /* CLOSED & SEALED LEDGER BOOK VIEW (shown during seal press, stamp, and read-only post-submit state) */
          <div className="flex flex-col items-center justify-center gap-5">
            <div className="r3-closed-ledger-cover relative w-[min(520px,90vw)] h-[min(430px,66vh)] bg-[#19110c] border-2 border-[#c9a45c] p-8 flex flex-col items-center justify-between text-center shadow-2xl">
              {/* Inner gold double-border frame on leather cover */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-2.5 border border-[#c9a45c]/55"
              />

              {/* Top Cover Engraving */}
              <div className="pt-2">
                <div className="font-cinzel text-[11px] tracking-[0.26em] uppercase text-[#c9a45c]/80">
                  GRINGOTTS BANKING CORPORATION
                </div>
                <h2 className="font-cinzel text-[22px] font-bold tracking-[0.14em] uppercase text-[#f1e4c3] mt-1.5">
                  HIGH VAULT RESERVE LEDGER
                </h2>
              </div>

              {/* Center Wax Seal (500ms press animation) + TREASURY SECURED Stamp (300ms slam) */}
              <div className="relative flex flex-col items-center justify-center my-2">
                <div
                  className={
                    ceremonyPhase === 'pressing-seal'
                      ? 'r3-cover-wax-seal-press'
                      : ''
                  }
                >
                  <LedgerCoverWaxSealSvg />
                </div>

                {(ceremonyPhase === 'stamping-secured' ||
                  ceremonyPhase === 'sealed-readonly') && (
                  <div
                    className={`mt-4 px-5 py-1.5 border-2 border-[#10b981] bg-[#0e0a08] font-cinzel text-[15px] font-bold tracking-[0.24em] uppercase text-[#10b981] ${
                      ceremonyPhase === 'stamping-secured'
                        ? 'r3-treasury-secured-stamp'
                        : ''
                    }`}
                  >
                    TREASURY SECURED
                  </div>
                )}
              </div>

              {/* Recorded Summary Figures on Closed Cover */}
              <div className="w-full pt-3 border-t border-[#c9a45c]/30 grid grid-cols-3 gap-2 font-cinzel r3-tabular text-[12px] text-[#f1e4c3]/90">
                <div>
                  <span className="block text-[10px] tracking-[0.14em] uppercase text-[#c9a45c]/75">
                    Collected Now
                  </span>
                  <span className="font-bold">
                    {sumImmediate.toLocaleString()} G
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] tracking-[0.14em] uppercase text-[#c9a45c]/75">
                    Asset Proceeds
                  </span>
                  <span className="font-bold">
                    {sumAssetProceeds.toLocaleString()} G
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] tracking-[0.14em] uppercase text-[#c9a45c]/75">
                    Future Instalments
                  </span>
                  <span className="font-bold">
                    {sumFuture.toLocaleString()} G
                  </span>
                </div>
              </div>
            </div>

            {/* Read-Only Footer: "Statement submitted" + "RETURN TO DASHBOARD" */}
            {ceremonyPhase === 'sealed-readonly' && (
              <div className="flex flex-col items-center gap-2.5">
                {submitError ? (
                  <>
                    <p role="alert" className="font-garamond italic text-[16px] text-[#f1b9a8] text-center max-w-md">
                      The statement was not confirmed by the vault: {submitError}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        if (!submission) return;
                        void (async () => {
                          const result = await submitFinalOnBackend(submission);
                          if (result.ok) setSubmission(result.record);
                          setSubmitError(result.ok ? '' : result.message || 'The vault did not confirm the submission.');
                        })();
                      }}
                      className="px-6 py-2.5 border border-[#c9a45c] text-[#f1e4c3] hover:bg-[#c9a45c]/15 font-cinzel text-[12px] font-bold tracking-[0.18em] uppercase cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f1e4c3]"
                    >
                      RETRY SUBMISSION
                    </button>
                  </>
                ) : (
                  <>
                    <p className="font-garamond italic text-[17px] text-[#f1e4c3]/85">
                      Statement submitted · Round 3 complete
                    </p>
                    <button
                      type="button"
                      data-testid="r3-proceed-to-dashboard"
                      disabled={leaving}
                      onClick={() => void proceedToDashboard()}
                      className="px-6 py-2.5 bg-[#c9a45c] text-[#0e0a08] hover:opacity-90 disabled:opacity-60 font-cinzel text-[12px] font-bold tracking-[0.18em] uppercase transition-opacity cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f1e4c3]"
                    >
                      {leaving ? 'OPENING DASHBOARD…' : 'PROCEED TO DASHBOARD'}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* 3) Small Centered Solid-Cream Confirmation Panel on Dimmed/Blurred Backdrop */}
      {ceremonyPhase === 'confirming' && (
        <div
          onClick={() => setCeremonyPhase('open')}
          role="dialog"
          aria-modal="true"
          aria-labelledby="r3-final-confirm-heading"
          className="r3-final-confirm-backdrop fixed inset-0 z-40 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="r3-final-confirm-card r3-cream-double-border w-full max-w-[420px] p-6 text-center"
          >
            <h2
              id="r3-final-confirm-heading"
              className="font-cinzel text-[14px] font-bold tracking-[0.2em] uppercase text-[#1d1610]"
            >
              Seal Treasury Ledger
            </h2>
            <p className="font-garamond text-[18px] text-[#1d1610] my-4">
              Once sealed, no changes can be made.
            </p>
            <div className="flex items-center justify-center gap-4 pt-2 border-t border-[#b69246]">
              <button
                type="button"
                onClick={() => setCeremonyPhase('open')}
                className="px-4 py-2 border border-[#b69246] bg-[#eee2ca] hover:bg-[#e5d6b8] font-cinzel text-[11px] font-bold tracking-[0.16em] uppercase text-[#1d1610] cursor-pointer"
              >
                CANCEL
              </button>
              <button
                type="button"
                onClick={handleConfirmSealAndSubmit}
                className="px-5 py-2 border border-[#1d1610] bg-[#1d1610] hover:bg-[#33271d] font-cinzel text-[11px] font-bold tracking-[0.16em] uppercase text-[#f4ebd9] cursor-pointer"
              >
                CONFIRM
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4) Short Gold Flash Overlay (200ms opacity) when TREASURY SECURED stamp lands */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-50 bg-[#c9a45c] transition-opacity duration-200"
        style={{ opacity: goldFlashActive ? 0.32 : 0 }}
      />
    </div>
  );
}
