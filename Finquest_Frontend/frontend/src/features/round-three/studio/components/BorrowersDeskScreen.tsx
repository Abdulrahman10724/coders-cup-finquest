import React, { useEffect, useRef, useState } from 'react';
import { useFitToViewport } from '../hooks/useFitToViewport';
import {
  ROUND3_DEADLINE_DURATION_MS,
  ROUND3_DEADLINE_TIMESTAMP,
  ROUND3_MENU_BACKGROUNDS,
  type BorrowerRecord,
} from '../constants';
import {
  clearBorrowerResults,
  useBorrowerResults,
  writeBorrowerResultsMap,
  type BorrowerResultEntry,
} from '../state/borrowerResults';

const DEADLINE_STORAGE_KEY = 'gringotts_r3_game_menu_deadline_v2';

export interface BorrowersDeskScreenProps {
  navigate: (to: string) => void;
  /** When provided, only these Round-2-funded borrowers appear. */
  borrowers?: BorrowerRecord[];
  contracts?: import('../round2-bridge').BorrowerContract[];
}

interface EnvelopeVisualConfig {
  rotationDeg: number;
  sealFill: string;
  sealRim: string;
}

// Muted antique wax colors (no bright blue or orange) + natural desk rotation (-1.8° to +1.8°)
const ENVELOPE_CONFIG_BY_SLUG: Record<string, EnvelopeVisualConfig> = {
  'elara-vance': {
    rotationDeg: -1.5,
    sealFill: '#5e2323', // muted antique burgundy
    sealRim: '#8c3f3f',
  },
  'rowan-thorne': {
    rotationDeg: 1.3,
    sealFill: '#294231', // muted forest moss
    sealRim: '#4a7056',
  },
  'mira-selwyn': {
    rotationDeg: -1.1,
    sealFill: '#452b4a', // muted damson plum
    sealRim: '#6e4975',
  },
  'cassian-vane': {
    rotationDeg: 1.7,
    sealFill: '#3d372e', // muted dark pewter-sepia
    sealRim: '#6b6051',
  },
  'lyra-pendelton': {
    rotationDeg: -1.4,
    sealFill: '#522933', // muted claret-garnet
    sealRim: '#7d4352',
  },
  'dorian-blackwood': {
    rotationDeg: 1.2,
    sealFill: '#38342c', // muted obsidian-bronze
    sealRim: '#635b4c',
  },
};

function parseGalleonAmount(amountStr: string): number {
  const digits = amountStr.replace(/[^0-9]/g, '');
  const parsed = Number(digits);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Draws a simple heraldic SVG monogram crest (EV, RT, MS, CV, LP, DB) inside each wax seal.
 */
function MonogramCrestSvg({ initials }: { initials: string }) {
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none select-none"
    >
      {/* Outer engraved crest ring */}
      <circle
        cx="18"
        cy="18"
        r="14.5"
        stroke="#f1e4c3"
        strokeOpacity="0.55"
        strokeWidth="0.9"
        strokeDasharray="2 1.5"
      />
      {/* Inner heraldic shield/diamond frame */}
      <path
        d="M18 5.5 L29 12 V22.5 L18 30.5 L7 22.5 V12 Z"
        stroke="#c9a45c"
        strokeOpacity="0.7"
        strokeWidth="0.9"
        fill="rgba(14, 10, 8, 0.22)"
      />
      {/* Monogram letters */}
      <text
        x="18"
        y="21.5"
        textAnchor="middle"
        fill="#f1e4c3"
        fontSize="11"
        fontWeight="700"
        fontFamily="Cinzel, Georgia, serif"
        letterSpacing="0.06em"
      >
        {initials}
      </text>
    </svg>
  );
}

export default function BorrowersDeskScreen({
  navigate,
  borrowers: borrowersProp,
}: BorrowersDeskScreenProps) {
  const fitToViewport = useFitToViewport<HTMLDivElement>();
  const resultsMap = useBorrowerResults();
  // Never fall back to the static six-borrower catalog — unlock comes from Round 2 only.
  const visibleBorrowers = borrowersProp ?? [];

  // Preload /images/round3/borrowers.webp
  const [bgLoaded, setBgLoaded] = useState<boolean>(false);
  useEffect(() => {
    const img = new Image();
    img.onload = () => setBgLoaded(true);
    img.onerror = () => setBgLoaded(false);
    img.src = ROUND3_MENU_BACKGROUNDS.borrowers;
  }, []);

  // Shared timestamp-based countdown (same deadline constant & sessionStorage key as dashboard)
  const [deadlineTimestamp] = useState<number>(() => {
    try {
      const saved = window.sessionStorage.getItem(DEADLINE_STORAGE_KEY);
      if (saved) {
        const parsed = Number(saved);
        if (!Number.isNaN(parsed) && parsed > Date.now()) {
          return parsed;
        }
      }
      const initial = Date.now() + ROUND3_DEADLINE_DURATION_MS;
      window.sessionStorage.setItem(DEADLINE_STORAGE_KEY, String(initial));
      return initial;
    } catch {
      return ROUND3_DEADLINE_TIMESTAMP;
    }
  });

  const [remainingMs, setRemainingMs] = useState<number>(() =>
    Math.max(0, deadlineTimestamp - Date.now())
  );

  useEffect(() => {
    const updateTimer = () => {
      setRemainingMs(Math.max(0, deadlineTimestamp - Date.now()));
    };
    updateTimer();
    const id = window.setInterval(updateTimer, 250);
    const onVisibility = () => updateTimer();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [deadlineTimestamp]);

  const totalSecondsRemaining = Math.ceil(remainingMs / 1000);
  const countdownMinutes = Math.floor(totalSecondsRemaining / 60);
  const countdownSeconds = totalSecondsRemaining % 60;
  const formattedCountdown = `${String(countdownMinutes).padStart(2, '0')}:${String(
    countdownSeconds
  ).padStart(2, '0')}`;
  const isLastTwoMinutes = remainingMs <= 2 * 60 * 1000;

  // Outstanding totals and settled count from the unlocked (funded) borrower set
  const amountsBySlug = visibleBorrowers.map((b) => parseGalleonAmount(b.amount));
  const minAmount = amountsBySlug.length ? Math.min(...amountsBySlug) : 0;
  const maxAmount = amountsBySlug.length ? Math.max(...amountsBySlug) : 0;
  const totalOutstandingGalleons = amountsBySlug.reduce((sum, val) => sum + val, 0);

  const settledCount = visibleBorrowers.reduce((count, b) => {
    const entry = resultsMap[b.slug];
    return entry?.status === 'finished' ? count + 1 : count;
  }, 0);

  // Selection, hover/focus note, touch (hover: none), and 1.2s opening sequence state
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [touchSelectedSlug, setTouchSelectedSlug] = useState<string | null>(null);
  const [openingSlug, setOpeningSlug] = useState<string | null>(null);
  const [openingStep, setOpeningStep] = useState<'seal' | 'flap' | 'letter' | null>(null);

  const envelopeRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const startOpeningSequence = (borrower: BorrowerRecord, result?: BorrowerResultEntry) => {
    // Ignore repeated clicks while the opening sequence is already running
    if (openingSlug !== null) return;

    // Settled envelopes do not replay the seal-breaking; navigate directly
    if (result?.status === 'finished') {
      navigate(`/round-3/borrowers/${borrower.slug}`);
      return;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    setOpeningSlug(borrower.slug);

    if (prefersReducedMotion) {
      // Quick fade under prefers-reduced-motion
      setOpeningStep('letter');
      const t = window.setTimeout(() => {
        navigate(`/round-3/borrowers/${borrower.slug}`);
      }, 220);
      timersRef.current.push(t);
      return;
    }

    // Beat a (0ms - 600ms): Wax seal splits into two halves that crack apart and fall
    setOpeningStep('seal');

    // Beat b (~480ms): Envelope flap opens
    const tFlap = window.setTimeout(() => {
      setOpeningStep('flap');
    }, 480);

    // Beat c (~680ms - 1180ms): Letter slides up and fills the screen (500ms)
    const tLetter = window.setTimeout(() => {
      setOpeningStep('letter');
    }, 680);

    // Beat d (~1200ms): Navigate to /round-3/borrowers/:slug
    const tNav = window.setTimeout(() => {
      navigate(`/round-3/borrowers/${borrower.slug}`);
    }, 1200);

    timersRef.current.push(tFlap, tLetter, tNav);
  };

  const handleEnvelopeClick = (borrower: BorrowerRecord, index: number) => {
    if (openingSlug !== null) return;

    const isTouchNoHover =
      typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches;

    if (isTouchNoHover && touchSelectedSlug !== borrower.slug) {
      setTouchSelectedSlug(borrower.slug);
      setActiveIndex(index);
      return;
    }

    setActiveIndex(index);
    startOpeningSequence(borrower, resultsMap[borrower.slug]);
  };

  const handleEnvelopeKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    borrower: BorrowerRecord,
    index: number
  ) => {
    if (openingSlug !== null) return;

    const total = visibleBorrowers.length;
    if (total === 0) return;
    let nextIndex: number | null = null;

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      nextIndex = (index + 1) % total;
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      nextIndex = (index - 1 + total) % total;
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      nextIndex = (index + 3) % total;
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      nextIndex = (index - 3 + total) % total;
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      startOpeningSequence(borrower, resultsMap[borrower.slug]);
      return;
    }

    if (nextIndex !== null) {
      setActiveIndex(nextIndex);
      setTouchSelectedSlug(visibleBorrowers[nextIndex].slug);
      envelopeRefs.current[nextIndex]?.focus();
    }
  };

  // Dev-only ?demo=1 helper to preview stamps (one good, one middle, one bad, one in progress) and reset
  const isDemoMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('demo') === '1';

  const handleSeedDemoResults = () => {
    writeBorrowerResultsMap({
      'elara-vance': {
        status: 'finished',
        type: 'good',
        immediateCash: 68000,
        futureCommitted: 12000,
      },
      'rowan-thorne': {
        status: 'finished',
        type: 'middle',
        immediateCash: 38000,
        futureCommitted: 10000,
      },
      'mira-selwyn': {
        status: 'finished',
        type: 'bad',
        immediateCash: 22000,
        futureCommitted: 0,
      },
      'cassian-vane': {
        status: 'in_progress',
      },
    });
  };

  const openingBorrower =
    openingSlug !== null ? visibleBorrowers.find((b) => b.slug === openingSlug) ?? null : null;

  return (
    <div ref={fitToViewport} className="r3-borrowers-scope relative w-full overflow-hidden select-none flex flex-col justify-between">
      {/* ====================================================================
          1. BACKGROUND (/images/round3/borrowers.webp + dark warm gradient fallback)
          ==================================================================== */}
      <div
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden r3-borrowers-desk-fallback"
        aria-hidden="true"
      >
        {bgLoaded && (
          <img
            src={ROUND3_MENU_BACKGROUNDS.borrowers}
            alt=""
            className="h-full w-full object-cover object-center"
          />
        )}
        {/* Dark warm gradient overlay so desk envelopes and parchment text have crisp contrast */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 52%, rgba(14, 10, 8, 0.58) 0%, rgba(14, 10, 8, 0.92) 100%), linear-gradient(180deg, rgba(14, 10, 8, 0.88) 0%, rgba(14, 10, 8, 0.62) 18%, rgba(14, 10, 8, 0.68) 82%, rgba(14, 10, 8, 0.94) 100%)',
          }}
        />
      </div>

      {/* ====================================================================
          2. THIN TOP BAR
          Left: "← RETURN TO TREASURY DASHBOARD" + "GRINGOTTS CREDIT RECOVERY DIVISION · STATION 01"
          Center-right: "6 letters · {settled} settled · {totalOutstanding} G at stake"
          Right: Shared timestamp countdown (crimson pulse in last 2 minutes)
          ==================================================================== */}
      <header className="relative z-10 w-full border-b border-[#c9a45c]/30 bg-[#0e0a08]/75 px-8 py-3.5 flex items-center justify-between gap-6 shrink-0">
        {/* Left */}
        <div className="flex items-center gap-5 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/round-3/dashboard')}
            className="r3-cinzel text-[16px] font-semibold tracking-[0.12em] text-[#c9a45c] hover:text-[#f1e4c3] transition-opacity cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#c9a45c] focus-visible:outline-offset-4"
          >
            ← RETURN TO TREASURY DASHBOARD
          </button>

          <span className="h-4 w-px bg-[#c9a45c]/30 shrink-0" aria-hidden="true" />

          <span className="r3-cinzel text-[16px] tracking-[0.16em] text-[#f1e4c3]/80 uppercase truncate">
            GRINGOTTS CREDIT RECOVERY DIVISION · STATION 01
          </span>
        </div>

        {/* Center-Right & Right */}
        <div className="flex items-center gap-7 shrink-0">
          {/* Dev-only ?demo=1 helper */}
          {isDemoMode && (
            <div className="flex items-center gap-3 border-r border-[#c9a45c]/30 pr-5">
              <button
                type="button"
                onClick={handleSeedDemoResults}
                className="r3-garamond text-[16px] text-[#c9a45c] hover:text-[#f1e4c3] underline decoration-[#c9a45c]/50 cursor-pointer whitespace-nowrap"
              >
                Demo: Sample Stamps
              </button>
              <button
                type="button"
                onClick={() => clearBorrowerResults()}
                className="r3-garamond text-[16px] text-[#f1e4c3]/80 hover:text-[#c9a45c] underline decoration-[#c9a45c]/50 cursor-pointer whitespace-nowrap"
              >
                Reset
              </button>
            </div>
          )}

          {/* Center-Right Summary */}
          <div className="r3-garamond r3-tabular text-[18px] text-[#f1e4c3] whitespace-nowrap">
            <span>{visibleBorrowers.length} letters</span>
            <span className="mx-2 text-[#c9a45c]/60" aria-hidden="true">
              ·
            </span>
            <span className={settledCount > 0 ? 'text-[#10b981] font-semibold' : ''}>
              {settledCount} settled
            </span>
            <span className="mx-2 text-[#c9a45c]/60" aria-hidden="true">
              ·
            </span>
            <span className="text-[#c9a45c] font-semibold">
              {totalOutstandingGalleons.toLocaleString()} G Day-15 balance at stake
            </span>
          </div>

          <span className="h-4 w-px bg-[#c9a45c]/30 shrink-0" aria-hidden="true" />

          {/* Right: Shared Countdown */}
          <div
            className={`r3-garamond r3-tabular text-[18px] whitespace-nowrap ${
              isLastTwoMinutes ? 'r3-countdown-urgent font-semibold' : 'text-[#f1e4c3]'
            }`}
          >
            {formattedCountdown} until vault default
          </div>
        </div>
      </header>

      {/* ====================================================================
          3. CENTER DESK: 6 SEALED ENVELOPES IN A 3x2 ARRANGEMENT
          Fits 1366x768 and 1920x1080 with zero scroll
          ==================================================================== */}
      <main
        aria-label="Letters on the Goblin's Desk"
        className="relative z-10 flex-1 min-h-0 w-full max-w-[1320px] mx-auto px-8 py-4 flex flex-col justify-center"
      >
        {visibleBorrowers.length === 0 ? (
          <div className="mx-auto max-w-xl rounded-[2px] border border-[#c9a45c]/35 bg-[#1a1410]/70 px-8 py-10 text-center">
            <p className="r3-cinzel text-[20px] tracking-[0.08em] text-[#e5c378]">
              No funded correspondents
            </p>
            <p className="r3-garamond mt-3 text-[16px] leading-relaxed text-[#f1e4c3]/85">
              Round 2 left every petition at 0 G. There are no borrower
              conversations to open in Round 3 for this team.
            </p>
          </div>
        ) : null}
        <div className="grid grid-cols-3 gap-x-10 gap-y-6 items-center justify-items-center w-full">
          {visibleBorrowers.map((borrower, index) => {
            const numericAmount = parseGalleonAmount(borrower.amount);
            // Scale envelope subtly with amount (max ~14% difference between 64,000 G and 120,000 G)
            const amountRatio =
              maxAmount > minAmount
                ? (numericAmount - minAmount) / (maxAmount - minAmount)
                : 0.5;
            const scaleFactor = Number((0.93 + amountRatio * 0.13).toFixed(3)); // 0.93 to 1.06

            const visual = ENVELOPE_CONFIG_BY_SLUG[borrower.slug] ?? {
              rotationDeg: 0,
              sealFill: '#5e2323',
              sealRim: '#8c3f3f',
            };

            const savedResult = resultsMap[borrower.slug];
            const isFinished = savedResult?.status === 'finished';
            const isInProgress = savedResult?.status === 'in_progress';

            const collectedGalleons =
              (savedResult?.immediateCash ?? 0) + (savedResult?.futureCommitted ?? 0);

            const isThisOpening = openingSlug === borrower.slug;
            const isFlapOpen =
              isFinished ||
              (isThisOpening && (openingStep === 'flap' || openingStep === 'letter'));
            const isSealBreaking = isThisOpening && openingStep !== null;

            const isSelectedOrFocused =
              activeIndex === index || touchSelectedSlug === borrower.slug;

            // Stamp color: Emerald for good, aged gold for middle, muted crimson for bad
            const stampColorHex =
              savedResult?.type === 'good'
                ? '#10b981'
                : savedResult?.type === 'bad'
                ? '#dc2626'
                : '#c9a45c';

            return (
              <div
                key={borrower.slug}
                className="w-full max-w-[380px] flex flex-col items-center"
              >
                <button
                  ref={(el) => {
                    envelopeRefs.current[index] = el;
                  }}
                  type="button"
                  data-selected={isSelectedOrFocused ? 'true' : 'false'}
                  onClick={() => handleEnvelopeClick(borrower, index)}
                  onMouseEnter={() => setActiveIndex(index)}
                  onMouseLeave={() =>
                    setActiveIndex((prev) => (prev === index ? null : prev))
                  }
                  onFocus={() => setActiveIndex(index)}
                  onBlur={() =>
                    setActiveIndex((prev) => (prev === index ? null : prev))
                  }
                  onKeyDown={(e) => handleEnvelopeKeyDown(e, borrower, index)}
                  aria-label={`${borrower.name}, ${borrower.amount}, ${
                    isFinished
                      ? `Settled ${collectedGalleons.toLocaleString()} G of ${borrower.amount}`
                      : isInProgress
                      ? 'In progress'
                      : 'Unopened'
                  }. ${borrower.company}, ${borrower.tone}`}
                  className="r3-envelope-button group relative w-full flex flex-col items-center cursor-pointer text-center"
                >
                  {/* Lift wrapper (-8px translateY on hover/focus) */}
                  <div className="r3-envelope-lift w-full flex flex-col items-center">
                    {/* Rotation & subtle amount-proportional scale wrapper */}
                    <div
                      className="r3-envelope-surface relative w-[320px] h-[168px] transition-transform duration-300"
                      style={{
                        transform: `rotate(${visual.rotationDeg}deg) scale(${scaleFactor})`,
                      }}
                    >
                      {/* Envelope Parchment Body (Thin 1px gold/parchment hairlines) */}
                      <div
                        className="absolute inset-0 overflow-hidden"
                        style={{
                          background: isFinished
                            ? 'linear-gradient(165deg, #211811 0%, #17110c 100%)'
                            : 'linear-gradient(165deg, #2b2016 0%, #1c140e 65%, #150f0a 100%)',
                          border: '1px solid rgba(201, 164, 92, 0.55)',
                        }}
                      >
                        {/* Subtle interior parchment sheet visible when opened/settled */}
                        {isFlapOpen && (
                          <div
                            className="absolute left-4 right-4 top-2 h-16 border-t border-x border-[#c9a45c]/40"
                            style={{
                              background:
                                'linear-gradient(180deg, rgba(241, 228, 195, 0.16) 0%, rgba(241, 228, 195, 0.03) 100%)',
                            }}
                          />
                        )}

                        {/* Diagonal Bottom & Side Fold Crease Lines (1px SVG hairlines) */}
                        <svg
                          viewBox="0 0 320 168"
                          width="100%"
                          height="100%"
                          className="pointer-events-none absolute inset-0"
                          aria-hidden="true"
                        >
                          {/* Left & Right side fold lines */}
                          <line
                            x1="0"
                            y1="0"
                            x2="122"
                            y2="96"
                            stroke="#c9a45c"
                            strokeOpacity="0.28"
                            strokeWidth="1"
                          />
                          <line
                            x1="320"
                            y1="0"
                            x2="198"
                            y2="96"
                            stroke="#c9a45c"
                            strokeOpacity="0.28"
                            strokeWidth="1"
                          />
                          {/* Bottom pocket trapezoid fold */}
                          <path
                            d="M 0 168 L 118 86 L 202 86 L 320 168"
                            fill="rgba(14, 10, 8, 0.25)"
                            stroke="#c9a45c"
                            strokeOpacity="0.38"
                            strokeWidth="1"
                          />
                        </svg>

                        {/* Top Triangular Envelope Flap */}
                        <svg
                          viewBox="0 0 320 104"
                          width="100%"
                          height="104"
                          aria-hidden="true"
                          className={`pointer-events-none absolute top-0 left-0 right-0 ${
                            isFlapOpen ? 'r3-envelope-flap-open' : 'r3-envelope-flap'
                          }`}
                        >
                          <polygon
                            points="0,0 320,0 160,98"
                            fill={isFinished ? '#1b130d' : '#261b12'}
                            stroke="#c9a45c"
                            strokeOpacity="0.6"
                            strokeWidth="1"
                          />
                        </svg>

                        {/* ============================================================
                            WAX SEAL & MONOGRAM CREST (When Unsettled)
                            Splits into two falling halves during the 600ms break phase
                            ============================================================ */}
                        {!isFinished && (
                          <div className="pointer-events-none absolute left-1/2 top-[88px] -translate-x-1/2 -translate-y-1/2 h-[54px] w-[54px] flex items-center justify-center">
                            {!isSealBreaking ? (
                              <div
                                className="relative h-[52px] w-[52px] rounded-full flex items-center justify-center overflow-hidden"
                                style={{
                                  backgroundColor: visual.sealFill,
                                  border: `1px solid ${visual.sealRim}`,
                                  boxShadow: '0 4px 12px rgba(0, 0, 0, 0.65)',
                                }}
                              >
                                <MonogramCrestSvg initials={borrower.initials} />

                                {/* Specular Glint Sweep on Hover/Focus */}
                                <div
                                  className="r3-seal-glint pointer-events-none absolute inset-y-0 w-7"
                                  style={{
                                    background:
                                      'linear-gradient(90deg, rgba(241,228,195,0) 0%, rgba(241,228,195,0.65) 50%, rgba(241,228,195,0) 100%)',
                                  }}
                                />
                              </div>
                            ) : (
                              /* Cracking & Falling Two-Half Wax Seal (600ms transform + opacity) */
                              <div className="relative h-[54px] w-[54px]" aria-hidden="true">
                                {/* Left Half */}
                                <div
                                  className="r3-wax-falling-left absolute inset-0 flex items-center justify-center overflow-hidden rounded-full"
                                  style={{
                                    clipPath: 'polygon(0 0, 52% 0, 44% 36%, 56% 68%, 46% 100%, 0 100%)',
                                    backgroundColor: visual.sealFill,
                                    border: `1px solid ${visual.sealRim}`,
                                  }}
                                >
                                  <MonogramCrestSvg initials={borrower.initials} />
                                </div>
                                {/* Right Half */}
                                <div
                                  className="r3-wax-falling-right absolute inset-0 flex items-center justify-center overflow-hidden rounded-full"
                                  style={{
                                    clipPath:
                                      'polygon(52% 0, 100% 0, 100% 100%, 46% 100%, 56% 68%, 44% 36%)',
                                    backgroundColor: visual.sealFill,
                                    border: `1px solid ${visual.sealRim}`,
                                  }}
                                >
                                  <MonogramCrestSvg initials={borrower.initials} />
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* ============================================================
                            SETTLED STAMP ACROSS ENVELOPE (When Finished)
                            "SETTLED · {collected} G of {outstanding} G"
                            Emerald for good, Gold for middle, Muted Crimson for bad
                            ============================================================ */}
                        {isFinished && (
                          <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-3">
                            <div
                              className="r3-cinzel r3-tabular px-3 py-1.5 text-[16px] font-bold tracking-[0.08em] uppercase text-center leading-tight"
                              style={{
                                color: stampColorHex,
                                border: `1px solid ${stampColorHex}`,
                                backgroundColor: 'rgba(14, 10, 8, 0.90)',
                                transform: 'rotate(-6deg)',
                              }}
                            >
                              SETTLED · {collectedGalleons.toLocaleString()} G of {borrower.amount}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* ============================================================
                      CAPTION UNDER ENVELOPE ( stays aligned & readable )
                      Borrower's Name (Cinzel) + Amount (tabular-nums) + Status Line
                      ============================================================ */}
                  <div className="mt-3.5 flex flex-col items-center gap-0.5">
                    <div className="flex items-baseline justify-center gap-2.5">
                      <span className="r3-cinzel text-[19px] font-bold tracking-[0.06em] text-[#f1e4c3]">
                        {borrower.name}
                      </span>
                      <span className="text-[#c9a45c]/50" aria-hidden="true">
                        ·
                      </span>
                      <span className="r3-cinzel r3-tabular text-[18px] font-semibold text-[#c9a45c]">
                        {borrower.amount}
                      </span>
                    </div>

                    {/* Small Status Line (>= 16px body size): "Unopened" or "In progress" */}
                    <div
                      className={`r3-garamond text-[16px] ${
                        isFinished
                          ? 'text-[#10b981]'
                          : isInProgress
                          ? 'text-[#c9a45c] italic'
                          : 'text-[#f1e4c3]/65'
                      }`}
                    >
                      {isFinished ? 'Settled' : isInProgress ? 'In progress' : 'Unopened'}
                    </div>

                    {/* Hover / Focus / Touch Player Hint Note: Company & Tone */}
                    <div
                      className={`r3-garamond text-[16px] text-[#c9a45c] transition-opacity duration-200 min-h-[24px] ${
                        isSelectedOrFocused ? 'opacity-100' : 'opacity-0'
                      }`}
                    >
                      {borrower.company} · <span className="italic text-[#f1e4c3]/90">{borrower.tone}</span>
                    </div>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      </main>

      {/* ====================================================================
          4. LETTER SLIDING UP & FILLING SCREEN OVERLAY (Beat c -> Navigate)
          ==================================================================== */}
      {openingBorrower && openingStep === 'letter' && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#0e0a08]/80 px-8 py-8"
        >
          <div className="r3-letter-expanding w-full max-w-[980px] h-full max-h-[640px] border border-[#c9a45c] bg-[#16100b] p-12 flex flex-col justify-between">
            <div className="border-b border-[#c9a45c]/35 pb-4 flex items-baseline justify-between">
              <span className="r3-cinzel text-[16px] tracking-[0.18em] text-[#c9a45c] uppercase">
                GRINGOTTS CREDIT RECOVERY DISPATCH · {openingBorrower.initials}
              </span>
              <span className="r3-cinzel r3-tabular text-[18px] text-[#f1e4c3]">
                {openingBorrower.amount}
              </span>
            </div>

            <div className="my-auto space-y-4 max-w-[760px] mx-auto text-left">
              <div className="r3-cinzel text-[24px] font-bold tracking-[0.08em] text-[#f1e4c3]">
                {openingBorrower.name} — {openingBorrower.company}
              </div>
              <p className="r3-garamond text-[20px] leading-relaxed text-[#f1e4c3]/90 italic">
                {openingBorrower.letter[0]}
              </p>
              <p className="r3-garamond text-[18px] leading-relaxed text-[#f1e4c3]/80">
                {openingBorrower.letter[1]}
              </p>
            </div>

            <div className="border-t border-[#c9a45c]/35 pt-4 flex items-center justify-between text-[16px] text-[#c9a45c]">
              <span>Unsealing borrower dossier…</span>
              <span>{openingBorrower.tone}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
