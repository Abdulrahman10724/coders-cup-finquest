import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFitToViewport } from '../hooks/useFitToViewport';
import {
  BORROWERS,
  MAX_ASSET_SALES,
  REQUIRED_ASSET_SALES,
  REQUIRED_BORROWERS,
  ROUND3_DEADLINE_DURATION_MS,
  ROUND3_DEADLINE_TIMESTAMP,
  ROUND3_MENU_BACKGROUNDS,
  ROUND3_OPENING_RESERVES,
  ROUND3_STATION_DESCRIPTIONS,
  ROUND3_TARGET_RESERVES,
  TEAM_NAME,
} from '../constants';
import { AUCTION_LOTS } from '../data/auctionLots';
import {
  readBorrowerResults,
  writeBorrowerResultsMap,
  type BorrowerResultsMap,
} from '../state/borrowerResults';
import {
  hydrateAuctionFromBackend,
  readAuctionState,
  writeAssetResults,
  writeAuctionState,
  type PersistedAuctionState,
} from '../state/auctionStore';
import {
  FINAL_SUBMISSION_STORAGE_KEY,
  VAULT3_UNLOCK_SEEN_KEY,
  hasSeenVault3Unlock,
  hydrateFinalSubmissionFromBackend,
  isFinalUnlocked,
  markVault3UnlockSeen,
  readFinalSubmission,
  type FinalSubmissionRecord,
} from '../state/finalSubmission';

const DEADLINE_STORAGE_KEY = 'gringotts_r3_game_menu_deadline_v2';

type BackdropKey = 'hub' | 'borrowers' | 'auction' | 'vault';

export interface GringottsMainHallProps {
  navigate: (to: string) => void;
  reserves?: number;
  required?: number;
  agreements?: number;
  sales?: number;
  borrowerLockedIn?: boolean;
  assetLockedIn?: boolean;
  onAuditLedgerClick?: () => void;
  onFinalSubmissionClick?: () => void;
  /** Round-2-funded borrowers only; empty when none are unlocked. */
  borrowers?: typeof BORROWERS;
  requiredBorrowers?: number;
}

interface MenuEntrySpec {
  index: 0 | 1 | 2;
  numberLabel: '01' | '02' | '03';
  title: string;
  backdropKey: 'borrowers' | 'auction' | 'vault';
  description: string;
  statusLine: string;
  isComplete: boolean;
  isLocked: boolean;
  isSecured?: boolean;
}

/**
 * Heavy crossed chains + central padlock SVG drawn across Entry 03 when locked
 * or breaking link-by-link during the one-time unlock animation.
 */
function Vault03ChainsOverlay({ isBreaking }: { isBreaking: boolean }) {
  // 10 chain links across two crossed diagonals (staggered 60ms each)
  const links: Array<{
    x: number;
    y: number;
    angle: number;
    fallX: number;
    fallY: number;
    fallRot: number;
  }> = [
    // Diagonal 1 (top-left to bottom-right)
    { x: 58, y: 18, angle: 14, fallX: -18, fallY: 36, fallRot: -34 },
    { x: 118, y: 31, angle: 14, fallX: -10, fallY: 42, fallRot: 28 },
    { x: 178, y: 44, angle: 14, fallX: 8, fallY: 44, fallRot: -26 },
    { x: 292, y: 69, angle: 14, fallX: 14, fallY: 40, fallRot: 32 },
    { x: 352, y: 82, angle: 14, fallX: 22, fallY: 38, fallRot: -28 },
    // Diagonal 2 (bottom-left to top-right)
    { x: 58, y: 82, angle: -14, fallX: -20, fallY: 38, fallRot: 30 },
    { x: 118, y: 69, angle: -14, fallX: -12, fallY: 42, fallRot: -32 },
    { x: 178, y: 56, angle: -14, fallX: -4, fallY: 45, fallRot: 24 },
    { x: 292, y: 31, angle: -14, fallX: 16, fallY: 40, fallRot: -30 },
    { x: 352, y: 18, angle: -14, fallX: 24, fallY: 36, fallRot: 36 },
  ];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
    >
      <svg
        viewBox="0 0 430 100"
        preserveAspectRatio="none"
        className="w-full h-full"
        fill="none"
      >
        {/* Subtle crossed chain guide lines when intact */}
        {!isBreaking && (
          <>
            <line
              x1="16"
              y1="10"
              x2="414"
              y2="90"
              stroke="rgba(201, 164, 92, 0.25)"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
            <line
              x1="16"
              y1="90"
              x2="414"
              y2="10"
              stroke="rgba(201, 164, 92, 0.25)"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
          </>
        )}

        {/* Individual Chain Links */}
        {links.map((link, idx) => (
          <g
            key={idx}
            className={isBreaking ? 'r3-chain-link-break' : ''}
            style={
              {
                '--link-delay': `${idx * 60}ms`,
                '--fall-x': `${link.fallX}px`,
                '--fall-y': `${link.fallY}px`,
                '--fall-rot': `${link.fallRot}deg`,
              } as React.CSSProperties
            }
          >
            <g transform={`translate(${link.x}, ${link.y}) rotate(${link.angle})`}>
              <rect
                x="-22"
                y="-6.5"
                width="44"
                height="13"
                rx="6.5"
                fill="rgba(14, 10, 8, 0.72)"
                stroke="#c9a45c"
                strokeWidth="1.35"
              />
              <line
                x1="-11"
                y1="-6.5"
                x2="-11"
                y2="6.5"
                stroke="rgba(201, 164, 92, 0.45)"
                strokeWidth="1"
              />
              <line
                x1="11"
                y1="-6.5"
                x2="11"
                y2="6.5"
                stroke="rgba(201, 164, 92, 0.45)"
                strokeWidth="1"
              />
            </g>
          </g>
        ))}

        {/* Central Padlock at the chain intersection (x=235, y=50) */}
        <g
          className={isBreaking ? 'r3-padlock-pop' : ''}
          transform="translate(235, 50)"
        >
          {/* Padlock Shackle */}
          <path
            d={
              isBreaking
                ? 'M-7 -6 V-16 A7 7 0 0 1 7 -16 V-12'
                : 'M-7 -5 V-13 A7 7 0 0 1 7 -13 V-5'
            }
            stroke="#c9a45c"
            strokeWidth="1.6"
            fill="none"
          />
          {/* Padlock Body */}
          <rect
            x="-11"
            y="-5"
            width="22"
            height="18"
            rx="2"
            fill="#0e0a08"
            stroke="#c9a45c"
            strokeWidth="1.5"
          />
          {/* Keyhole */}
          <circle cx="0" cy="2.5" r="2" fill="#c9a45c" />
          <path d="M0 4.5 V9" stroke="#c9a45c" strokeWidth="1.4" />
        </g>
      </svg>
    </div>
  );
}

export default function DashboardRedesignScreen({
  navigate,
  reserves: propReserves,
  required: propRequired,
  agreements: agreementsProp,
  borrowerLockedIn,
  assetLockedIn,
  onAuditLedgerClick,
  borrowers: borrowersProp,
  requiredBorrowers: requiredBorrowersProp,
}: GringottsMainHallProps) {
  const fitToViewport = useFitToViewport<HTMLDivElement>();
  // Never fall back to the full six-borrower catalog when Round 2 handoff is absent.
  const visibleBorrowers = borrowersProp ?? [];
  const requiredBorrowerFiles =
    typeof requiredBorrowersProp === 'number'
      ? requiredBorrowersProp
      : REQUIRED_BORROWERS;
  const requiredReserves =
    typeof propRequired === 'number' && propRequired > 0
      ? propRequired
      : ROUND3_TARGET_RESERVES;
  const hasApiBorrowerDesk =
    typeof agreementsProp === 'number' || typeof borrowerLockedIn === 'boolean';

  // Live persisted state from localStorage (auction) + optional API desk overrides (borrowers)
  const [borrowerResults, setBorrowerResults] = useState<BorrowerResultsMap>(() =>
    readBorrowerResults()
  );
  const [auctionState, setAuctionState] = useState<PersistedAuctionState>(() =>
    readAuctionState()
  );
  const [unlocked, setUnlocked] = useState<boolean>(() =>
    isFinalUnlocked(requiredBorrowerFiles, visibleBorrowers.map((b) => b.slug), {
      borrowerTrackComplete:
        requiredBorrowerFiles === 0 || borrowerLockedIn === true,
    }),
  );
  const [finalSubmission, setFinalSubmission] =
    useState<FinalSubmissionRecord | null>(() => readFinalSubmission());

  // Re-evaluate all persisted tracks & unlock condition on storage events and screen focus
  const unlockedSlugList = useMemo(
    () => visibleBorrowers.map((b) => b.slug),
    [visibleBorrowers],
  );

  const syncAllStorage = useCallback(() => {
    setBorrowerResults(readBorrowerResults());
    setAuctionState(readAuctionState());
    const apiComplete =
      requiredBorrowerFiles === 0 || borrowerLockedIn === true;
    setUnlocked(
      isFinalUnlocked(requiredBorrowerFiles, unlockedSlugList, {
        borrowerTrackComplete: hasApiBorrowerDesk ? apiComplete : undefined,
      }),
    );
    setFinalSubmission(readFinalSubmission());
  }, [
    borrowerLockedIn,
    hasApiBorrowerDesk,
    requiredBorrowerFiles,
    unlockedSlugList,
  ]);

  useEffect(() => {
    syncAllStorage();

    const handleStorage = () => {
      syncAllStorage();
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener('focus', syncAllStorage);
    window.addEventListener('r3_borrower_results_changed', syncAllStorage);
    window.addEventListener('r3_auction_state_changed', syncAllStorage);
    window.addEventListener('r3_final_submission_changed', syncAllStorage);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', syncAllStorage);
      window.removeEventListener('r3_borrower_results_changed', syncAllStorage);
      window.removeEventListener('r3_auction_state_changed', syncAllStorage);
      window.removeEventListener('r3_final_submission_changed', syncAllStorage);
    };
  }, [syncAllStorage]);

  // Authoritative restore of sold assets + completion from Supabase-backed APIs.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await hydrateAuctionFromBackend();
      await hydrateFinalSubmissionFromBackend();
      if (!cancelled) syncAllStorage();
    })();
    return () => {
      cancelled = true;
    };
  }, [syncAllStorage]);

  // Compute live Track 01 (Borrowers) & Track 02 (Assets) counts and Galleons
  const validBorrowerSlugs = new Set(visibleBorrowers.map((b) => b.slug));
  let localFinishedBorrowers = 0;
  let borrowerImmediateCash = 0;

  for (const [slug, entry] of Object.entries(borrowerResults)) {
    if (validBorrowerSlugs.has(slug) && entry && entry.status === 'finished') {
      localFinishedBorrowers += 1;
      borrowerImmediateCash +=
        typeof entry.immediateCash === 'number' ? entry.immediateCash : 0;
    }
  }

  // Prefer negotiation-desk closed count when the host wired the API inbox.
  const finishedBorrowersCount = hasApiBorrowerDesk
    ? typeof agreementsProp === 'number'
      ? agreementsProp
      : borrowerLockedIn
        ? requiredBorrowerFiles
        : 0
    : localFinishedBorrowers;

  const soldAssetsCount =
    auctionState.status === 'sold' ? auctionState.soldSlugs.length : 0;
  const assetProceedsGold =
    auctionState.status === 'sold' ? auctionState.cashRaised : 0;

  // Zero funded borrowers completes the recovery track immediately.
  const isTrack1Complete =
    requiredBorrowerFiles === 0 ||
    borrowerLockedIn === true ||
    finishedBorrowersCount >= requiredBorrowerFiles;
  const isTrack2Complete =
    assetLockedIn === true ||
    (auctionState.status === 'sold' &&
      soldAssetsCount >= REQUIRED_ASSET_SALES &&
      soldAssetsCount <= MAX_ASSET_SALES);

  // Dev-only ?demo=1 timer helper
  const [demoUrgentTimer, setDemoUrgentTimer] = useState<boolean>(false);

  const targetReserves =
    propReserves !== undefined
      ? propReserves
      : ROUND3_OPENING_RESERVES + borrowerImmediateCash + assetProceedsGold;

  // One-time Vault 03 Unlock Animation state
  // Plays ONCE when the dashboard is shown and isFinalUnlocked() is true and
  // localStorage "r3_vault3_unlock_seen" is not set.
  const [isPlayingUnlockAnim, setIsPlayingUnlockAnim] = useState<boolean>(false);
  const unlockTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (unlocked && !hasSeenVault3Unlock() && !isPlayingUnlockAnim) {
      setIsPlayingUnlockAnim(true);
      setSelectedIndex(2);
      setActiveBackdrop('vault');

      if (unlockTimerRef.current) {
        window.clearTimeout(unlockTimerRef.current);
      }

      unlockTimerRef.current = window.setTimeout(() => {
        markVault3UnlockSeen();
        setIsPlayingUnlockAnim(false);
      }, 1050);
    }
  }, [unlocked, isPlayingUnlockAnim]);

  useEffect(() => {
    return () => {
      if (unlockTimerRef.current) {
        window.clearTimeout(unlockTimerRef.current);
      }
    };
  }, []);

  // Smooth count-up animation for RESERVES whenever value increases (tabular-nums)
  const [displayedReserves, setDisplayedReserves] =
    useState<number>(targetReserves);
  const prevReservesRef = useRef<number>(targetReserves);

  useEffect(() => {
    const startValue = prevReservesRef.current;
    const endValue = targetReserves;
    prevReservesRef.current = endValue;

    if (startValue === endValue) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || endValue < startValue) {
      setDisplayedReserves(endValue);
      return;
    }

    let rafId = 0;
    const durationMs = 650;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(startValue + (endValue - startValue) * eased);
      setDisplayedReserves(current);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [targetReserves]);

  // Timestamp-based countdown computed from single deadline constant (18:18 default)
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
    const updateRemaining = () => {
      setRemainingMs(Math.max(0, deadlineTimestamp - Date.now()));
    };
    updateRemaining();
    const intervalId = window.setInterval(updateRemaining, 250);
    const handleVisibility = () => updateRemaining();
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [deadlineTimestamp]);

  const effectiveRemainingMs = demoUrgentTimer ? 95 * 1000 : remainingMs;
  const totalSecondsRemaining = Math.ceil(effectiveRemainingMs / 1000);
  const countdownMinutes = Math.floor(totalSecondsRemaining / 60);
  const countdownSeconds = totalSecondsRemaining % 60;
  const formattedCountdown = `${String(countdownMinutes).padStart(
    2,
    '0'
  )}:${String(countdownSeconds).padStart(2, '0')}`;

  // Pressure effect: dark edge vignette slowly intensifies; last 2 minutes countdown turns crimson with subtle pulse
  const isLastTwoMinutes = effectiveRemainingMs <= 2 * 60 * 1000;
  const elapsedFraction = Math.min(
    1,
    Math.max(0, 1 - effectiveRemainingMs / ROUND3_DEADLINE_DURATION_MS)
  );
  const vignetteOpacity = Number((0.18 + elapsedFraction * 0.72).toFixed(3));

  // Preload all 4 background WebP images from /images/round3/*.webp and track load success
  const [loadedImages, setLoadedImages] = useState<Record<BackdropKey, boolean>>({
    hub: false,
    borrowers: false,
    auction: false,
    vault: false,
  });

  useEffect(() => {
    const entries: Array<[BackdropKey, string]> = [
      ['hub', ROUND3_MENU_BACKGROUNDS.hub],
      ['borrowers', ROUND3_MENU_BACKGROUNDS.borrowers],
      ['auction', ROUND3_MENU_BACKGROUNDS.auction],
      ['vault', ROUND3_MENU_BACKGROUNDS.vault],
    ];

    entries.forEach(([key, src]) => {
      const img = new Image();
      img.onload = () => {
        setLoadedImages((prev) =>
          prev[key] ? prev : { ...prev, [key]: true }
        );
      };
      img.onerror = () => {
        setLoadedImages((prev) =>
          !prev[key] ? prev : { ...prev, [key]: false }
        );
      };
      img.src = src;
    });
  }, []);

  // Menu selection, background crossfade, keyboard, and touch handling
  const [selectedIndex, setSelectedIndex] = useState<0 | 1 | 2>(0);
  const [activeBackdrop, setActiveBackdrop] = useState<BackdropKey>('hub');
  const [shakeEntry03, setShakeEntry03] = useState<boolean>(false);
  const [lockedMessageVisible, setLockedMessageVisible] =
    useState<boolean>(false);
  const [ledgerNoticeOpen, setLedgerNoticeOpen] = useState<boolean>(false);

  const entryButtonRefs = useRef<Array<HTMLButtonElement | null>>([
    null,
    null,
    null,
  ]);
  const shakeTimerRef = useRef<number | null>(null);

  const hasSubmission = finalSubmission !== null;
  const isVault3Accessible = unlocked || hasSubmission;

  useEffect(() => {
    if (isVault3Accessible) {
      setLockedMessageVisible(false);
    }
  }, [isVault3Accessible]);

  const menuEntries: MenuEntrySpec[] = [
    {
      index: 0,
      numberLabel: '01',
      title: 'BORROWER RECOVERY',
      backdropKey: 'borrowers',
      description: ROUND3_STATION_DESCRIPTIONS.borrowers,
      statusLine: `${finishedBorrowersCount} / ${requiredBorrowerFiles} files closed · ${borrowerImmediateCash.toLocaleString()} G collected`,
      isComplete: isTrack1Complete,
      isLocked: false,
    },
    {
      index: 1,
      numberLabel: '02',
      title: 'ASSET LIQUIDATION',
      backdropKey: 'auction',
      description: ROUND3_STATION_DESCRIPTIONS.auction,
      statusLine: `${soldAssetsCount} / ${MAX_ASSET_SALES} sold · ${assetProceedsGold.toLocaleString()} G proceeds`,
      isComplete: isTrack2Complete,
      isLocked: false,
    },
    {
      index: 2,
      numberLabel: '03',
      title: 'FINAL TREASURY SUBMISSION',
      backdropKey: 'vault',
      description: ROUND3_STATION_DESCRIPTIONS.vault,
      statusLine: hasSubmission
        ? 'Secured'
        : isPlayingUnlockAnim
        ? 'Unlocking vault chains…'
        : unlocked
        ? 'Ready to submit'
        : 'Locked',
      isComplete: hasSubmission,
      isLocked: !isVault3Accessible,
      isSecured: hasSubmission,
    },
  ];

  const activeEntry = menuEntries[selectedIndex];

  const triggerLockedEntry03Feedback = () => {
    setLockedMessageVisible(true);
    setShakeEntry03(false);
    if (shakeTimerRef.current) {
      window.clearTimeout(shakeTimerRef.current);
    }
    window.requestAnimationFrame(() => {
      setShakeEntry03(true);
      shakeTimerRef.current = window.setTimeout(() => {
        setShakeEntry03(false);
      }, 420);
    });
  };

  const executeEntryAction = (index: 0 | 1 | 2) => {
    if (isPlayingUnlockAnim) return;

    if (index === 0) {
      navigate('/round-3/borrowers');
      return;
    }
    if (index === 1) {
      navigate('/round-3/assets');
      return;
    }
    // Entry 03
    if (!isVault3Accessible) {
      triggerLockedEntry03Feedback();
      return;
    }
    navigate('/round-3/final');
  };

  const handleEntryClick = (index: 0 | 1 | 2) => {
    if (isPlayingUnlockAnim) return;

    const isTouchNoHover =
      typeof window !== 'undefined' &&
      window.matchMedia('(hover: none)').matches;

    if (isTouchNoHover && selectedIndex !== index) {
      setSelectedIndex(index);
      setActiveBackdrop(menuEntries[index].backdropKey);
      return;
    }

    setSelectedIndex(index);
    setActiveBackdrop(menuEntries[index].backdropKey);
    executeEntryAction(index);
  };

  const handleMenuKeyDown = (e: React.KeyboardEvent, index: 0 | 1 | 2) => {
    if (isPlayingUnlockAnim) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIndex = ((index + 1) % 3) as 0 | 1 | 2;
      setSelectedIndex(nextIndex);
      setActiveBackdrop(menuEntries[nextIndex].backdropKey);
      entryButtonRefs.current[nextIndex]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevIndex = ((index + 2) % 3) as 0 | 1 | 2;
      setSelectedIndex(prevIndex);
      setActiveBackdrop(menuEntries[prevIndex].backdropKey);
      entryButtonRefs.current[prevIndex]?.focus();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      executeEntryAction(index);
    }
  };

  const handleAuditLedger = () => {
    if (onAuditLedgerClick) {
      onAuditLedgerClick();
    } else {
      setLedgerNoticeOpen((prev) => !prev);
    }
  };

  const isDemoMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('demo') === '1';

  // ?demo=1 helpers: toggle real localStorage unlock conditions to preview Vault 03 unlock & Ledger Book
  const handleDemoToggleTrack1 = () => {
    if (isTrack1Complete) {
      writeBorrowerResultsMap({});
    } else {
      const demoMap: BorrowerResultsMap = {};
      const sampleEndings: Array<{
        type: 'good' | 'middle' | 'bad';
        immediateCash: number;
        futureCommitted: number;
      }> = [
        { type: 'good', immediateCash: 80, futureCommitted: 0 },
        { type: 'good', immediateCash: 150, futureCommitted: 50 },
        { type: 'middle', immediateCash: 45, futureCommitted: 35 },
        { type: 'good', immediateCash: 120, futureCommitted: 40 },
        { type: 'middle', immediateCash: 60, futureCommitted: 30 },
        { type: 'bad', immediateCash: 25, futureCommitted: 0 },
      ];
      visibleBorrowers.forEach((b, idx) => {
        const sample = sampleEndings[idx % sampleEndings.length];
        demoMap[b.slug] = {
          status: 'finished',
          type: sample.type,
          immediateCash: sample.immediateCash,
          futureCommitted: sample.futureCommitted,
        };
      });
      writeBorrowerResultsMap(demoMap);
    }
    window.localStorage.removeItem(VAULT3_UNLOCK_SEEN_KEY);
    syncAllStorage();
  };

  const handleDemoToggleTrack2 = () => {
    if (isTrack2Complete) {
      writeAuctionState({
        status: 'selecting',
        selectedSlugs: [],
        soldSlugs: [],
        cashRaised: 0,
        appraisedSlugs: [],
      });
    } else {
      const picked = AUCTION_LOTS.slice(0, REQUIRED_ASSET_SALES);
      const slugs = picked.map((l) => l.slug);
      const cash = picked.reduce((s, l) => s + l.offer, 0);
      writeAuctionState({
        status: 'sold',
        selectedSlugs: slugs,
        soldSlugs: slugs,
        cashRaised: cash,
        appraisedSlugs: [],
      });
      writeAssetResults({
        sold: REQUIRED_ASSET_SALES,
        cashRaised: cash,
        soldSlugs: slugs,
      });
    }
    window.localStorage.removeItem(VAULT3_UNLOCK_SEEN_KEY);
    syncAllStorage();
  };

  const handleDemoResetSubmission = () => {
    window.localStorage.removeItem(FINAL_SUBMISSION_STORAGE_KEY);
    window.localStorage.removeItem(VAULT3_UNLOCK_SEEN_KEY);
    syncAllStorage();
  };

  return (
    <div ref={fitToViewport} className="r3-game-menu-scope relative w-full overflow-hidden select-none flex flex-col justify-between">
      {/* ====================================================================
          1. FULL-VIEWPORT BACKGROUND CROSSFADER (500ms opacity only)
          Loads /images/round3/hub.webp, borrowers.webp, auction.webp, vault.webp
          with distinct dark gradient fallback per entry.
          ==================================================================== */}
      <div
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
        aria-hidden="true"
      >
        {/* Default Hub Layer */}
        <div
          className="r3-backdrop-layer r3-bg-fallback-hub absolute inset-0"
          style={{ opacity: activeBackdrop === 'hub' ? 1 : 0 }}
        >
          {loadedImages.hub && (
            <img
              src={ROUND3_MENU_BACKGROUNDS.hub}
              alt=""
              className="h-full w-full object-cover object-center"
            />
          )}
        </div>

        {/* 01 Borrowers Layer */}
        <div
          className="r3-backdrop-layer r3-bg-fallback-borrowers absolute inset-0"
          style={{ opacity: activeBackdrop === 'borrowers' ? 1 : 0 }}
        >
          {loadedImages.borrowers && (
            <img
              src={ROUND3_MENU_BACKGROUNDS.borrowers}
              alt=""
              className="h-full w-full object-cover object-center"
            />
          )}
        </div>

        {/* 02 Auction Layer */}
        <div
          className="r3-backdrop-layer r3-bg-fallback-auction absolute inset-0"
          style={{ opacity: activeBackdrop === 'auction' ? 1 : 0 }}
        >
          {loadedImages.auction && (
            <img
              src={ROUND3_MENU_BACKGROUNDS.auction}
              alt=""
              className="h-full w-full object-cover object-center"
            />
          )}
        </div>

        {/* 03 Vault Layer */}
        <div
          className="r3-backdrop-layer r3-bg-fallback-vault absolute inset-0"
          style={{ opacity: activeBackdrop === 'vault' ? 1 : 0 }}
        >
          {loadedImages.vault && (
            <img
              src={ROUND3_MENU_BACKGROUNDS.vault}
              alt=""
              className="h-full w-full object-cover object-center"
            />
          )}
        </div>

        {/* Dark gradient overlay */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(14, 10, 8, 0.95) 0%, rgba(14, 10, 8, 0.82) 36%, rgba(14, 10, 8, 0.38) 66%, rgba(14, 10, 8, 0.78) 100%), linear-gradient(180deg, rgba(14, 10, 8, 0.78) 0%, rgba(14, 10, 8, 0.12) 22%, rgba(14, 10, 8, 0.25) 68%, rgba(14, 10, 8, 0.90) 100%)',
          }}
        />

        {/* Single Pressure Effect: Dark peripheral vignette */}
        <div
          className="absolute inset-0 transition-opacity duration-700"
          style={{
            opacity: vignetteOpacity,
            background:
              'radial-gradient(circle at 50% 50%, rgba(14, 10, 8, 0) 42%, rgba(14, 10, 8, 0.96) 100%)',
          }}
        />
      </div>

      {/* ====================================================================
          2. THIN TOP BAR
          ==================================================================== */}
      <header className="relative z-10 w-full border-b border-[#c9a45c]/30 px-10 py-4 flex items-center justify-between gap-6">
        {/* Left: Brand & Team Name */}
        <div className="flex items-baseline gap-4 min-w-0">
          <span className="r3-cinzel text-[16px] font-semibold tracking-[0.22em] text-[#c9a45c] uppercase whitespace-nowrap">
            GRINGOTTS EMERGENCY TREASURY
          </span>
          <span className="text-[#c9a45c]/40" aria-hidden="true">
            ·
          </span>
          <span className="r3-garamond text-[17px] text-[#f1e4c3]/80 truncate">
            {TEAM_NAME}
          </span>
        </div>

        {/* Right: Reserves, Countdown, Audit Ledger Link (& ?demo=1 helper when enabled) */}
        <div className="flex items-center gap-8 shrink-0">
          {isDemoMode && (
            <div className="flex items-center gap-2 border-r border-[#c9a45c]/30 pr-6">
              <button
                type="button"
                onClick={handleDemoToggleTrack1}
                className="r3-garamond text-[16px] text-[#f1e4c3] hover:text-[#c9a45c] underline decoration-[#c9a45c]/50 cursor-pointer px-1.5"
              >
                T1 ({finishedBorrowersCount}/{requiredBorrowerFiles})
              </button>
              <button
                type="button"
                onClick={handleDemoToggleTrack2}
                className="r3-garamond text-[16px] text-[#f1e4c3] hover:text-[#c9a45c] underline decoration-[#c9a45c]/50 cursor-pointer px-1.5"
              >
                T2 ({soldAssetsCount}/5)
              </button>
              {hasSubmission && (
                <button
                  type="button"
                  onClick={handleDemoResetSubmission}
                  className="r3-garamond text-[16px] text-[#c9a45c] hover:text-[#f1e4c3] underline decoration-[#c9a45c]/50 cursor-pointer px-1.5"
                >
                  Unseal
                </button>
              )}
              <button
                type="button"
                onClick={() => setDemoUrgentTimer((prev) => !prev)}
                className="r3-garamond text-[16px] text-[#f1e4c3]/80 hover:text-[#c9a45c] underline decoration-[#c9a45c]/50 cursor-pointer px-1.5"
              >
                {demoUrgentTimer ? 'Normal Timer' : '<2m Timer'}
              </button>
            </div>
          )}

          {/* RESERVES (large number, smooth count-up, tabular-nums) */}
          <div className="flex items-baseline gap-3">
            <span className="r3-cinzel text-[16px] tracking-[0.16em] text-[#c9a45c] uppercase">
              RESERVES
            </span>
            <span className="r3-cinzel r3-tabular text-[26px] font-bold tracking-[0.04em] text-[#f1e4c3] whitespace-nowrap">
              {displayedReserves.toLocaleString()} /{' '}
              {requiredReserves.toLocaleString()} G
            </span>
          </div>

          <span className="h-5 w-px bg-[#c9a45c]/30" aria-hidden="true" />

          {/* Timestamp-based Countdown */}
          <div
            className={`r3-garamond r3-tabular text-[18px] whitespace-nowrap ${
              isLastTwoMinutes
                ? 'r3-countdown-urgent font-semibold'
                : 'text-[#f1e4c3]'
            }`}
          >
            {formattedCountdown} until vault default
          </div>

          <span className="h-5 w-px bg-[#c9a45c]/30" aria-hidden="true" />

          {/* Audit Ledger (0) small text link */}
          <div className="relative">
            <button
              type="button"
              onClick={handleAuditLedger}
              className="r3-garamond text-[16px] text-[#f1e4c3]/80 hover:text-[#c9a45c] underline decoration-[#c9a45c]/40 hover:decoration-[#c9a45c] underline-offset-4 transition-opacity cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#c9a45c]"
            >
              Audit Ledger ({hasSubmission ? 1 : 0})
            </button>
            {ledgerNoticeOpen && (
              <div className="absolute right-0 top-full mt-2 border-t border-[#c9a45c]/50 bg-[#0e0a08]/95 px-4 py-2 text-[16px] text-[#f1e4c3] whitespace-nowrap">
                {hasSubmission
                  ? 'Final Treasury Statement sealed and recorded.'
                  : 'No sealed audit dispatches recorded yet.'}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ====================================================================
          3. MAIN GAME MENU STAGE (Left Vertical Menu ~35% + Right Bottom Panel ~30%)
          ==================================================================== */}
      <main className="relative z-10 flex-1 min-h-0 w-full px-12 py-8 flex items-stretch justify-between">
        {/* LEFT MENU (vertical, ~35% width) */}
        <nav
          aria-label="Treasury Recovery Stations"
          className="w-[36%] max-w-[500px] flex flex-col justify-center"
          onMouseLeave={() => {
            if (!isPlayingUnlockAnim) {
              setActiveBackdrop('hub');
            }
          }}
        >
          <div className="flex flex-col divide-y divide-[#c9a45c]/25">
            {menuEntries.map((entry) => {
              const isSelected = selectedIndex === entry.index;
              const isShaking = entry.index === 2 && shakeEntry03;
              const showChainsOverlay =
                entry.index === 2 &&
                (entry.isLocked || isPlayingUnlockAnim) &&
                !entry.isSecured;

              return (
                <button
                  key={entry.numberLabel}
                  ref={(el) => {
                    entryButtonRefs.current[entry.index] = el;
                  }}
                  type="button"
                  data-active={isSelected ? 'true' : 'false'}
                  onClick={() => handleEntryClick(entry.index)}
                  onMouseEnter={() => {
                    if (!isPlayingUnlockAnim) {
                      setSelectedIndex(entry.index);
                      setActiveBackdrop(entry.backdropKey);
                    }
                  }}
                  onFocus={() => {
                    if (!isPlayingUnlockAnim) {
                      setSelectedIndex(entry.index);
                      setActiveBackdrop(entry.backdropKey);
                    }
                  }}
                  onKeyDown={(e) => handleMenuKeyDown(e, entry.index)}
                  className={`r3-menu-entry group relative text-left py-6 pl-6 pr-4 cursor-pointer flex items-start gap-5 overflow-hidden ${
                    isSelected ? 'opacity-100' : 'opacity-55 hover:opacity-95'
                  } ${isShaking ? 'r3-shake' : ''}`}
                >
                  {/* Gold Left Bar for active entry */}
                  <span
                    className="r3-menu-left-bar absolute left-0 top-4 bottom-4 w-[3px] bg-[#c9a45c]"
                    aria-hidden="true"
                  />

                  {/* Heavy crossed chains + padlock across Entry 03 when locked or breaking */}
                  {showChainsOverlay && (
                    <Vault03ChainsOverlay isBreaking={isPlayingUnlockAnim} />
                  )}

                  {/* Big Number 01 / 02 / 03 */}
                  <span
                    className={`r3-cinzel r3-tabular text-[38px] leading-none font-bold tracking-[0.06em] shrink-0 ${
                      entry.index === 2 && entry.isLocked
                        ? 'text-[#c9a45c]/45'
                        : isSelected
                        ? 'text-[#c9a45c]'
                        : 'text-[#c9a45c]/70'
                    }`}
                  >
                    {entry.numberLabel}
                  </span>

                  {/* Title + Small Status Line */}
                  <div
                    className={`min-w-0 flex flex-col gap-1.5 ${
                      entry.index === 2 && entry.isLocked ? 'opacity-65' : ''
                    }`}
                  >
                    <span
                      className={`r3-cinzel text-[22px] leading-snug font-semibold tracking-[0.08em] uppercase ${
                        isSelected ? 'text-[#f1e4c3]' : 'text-[#f1e4c3]/85'
                      }`}
                    >
                      {entry.title}
                    </span>

                    <div className="flex items-center gap-2">
                      {/* Open-door / vault-secured icon when Entry 03 is Secured */}
                      {entry.index === 2 && entry.isSecured && (
                        <svg
                          width="15"
                          height="15"
                          viewBox="0 0 16 16"
                          fill="none"
                          aria-hidden="true"
                          className="shrink-0 text-[#10b981]"
                        >
                          <rect
                            x="2.5"
                            y="2"
                            width="11"
                            height="12"
                            stroke="currentColor"
                            strokeWidth="1.3"
                          />
                          <path
                            d="M2.5 2L9.5 4V14L2.5 14V2Z"
                            fill="rgba(16, 185, 129, 0.2)"
                            stroke="currentColor"
                            strokeWidth="1.2"
                          />
                        </svg>
                      )}

                      <span
                        className={`r3-garamond r3-tabular text-[17px] ${
                          entry.isComplete
                            ? 'text-[#10b981] font-semibold'
                            : 'text-[#f1e4c3]/75'
                        }`}
                      >
                        {entry.isComplete && entry.index !== 2
                          ? `Complete · ${entry.statusLine}`
                          : entry.statusLine}
                      </span>
                    </div>

                    {/* Locked feedback message when Entry 03 is clicked while locked */}
                    {entry.index === 2 &&
                      entry.isLocked &&
                      lockedMessageVisible && (
                        <span
                          role="status"
                          aria-live="polite"
                          className="r3-garamond text-[16px] italic text-[#c9a45c] pt-0.5"
                        >
                          Complete both tracks first
                        </span>
                      )}
                  </div>
                </button>
              );
            })}
          </div>
        </nav>

        {/* RIGHT PANEL (bottom-right, ~30% width) */}
        <aside
          aria-label="Selected Station Briefing"
          className="w-[31%] max-w-[430px] self-end pb-4 flex flex-col items-start gap-4 border-t border-[#c9a45c]/35 pt-6"
        >
          {/* Mission Line */}
          <p className="r3-garamond text-[16px] italic tracking-[0.03em] text-[#c9a45c]">
            Your mission: restore bank liquidity.
          </p>

          {/* Selected Entry Title */}
          <h2 className="r3-cinzel text-[24px] leading-snug font-bold tracking-[0.08em] text-[#f1e4c3] uppercase">
            {activeEntry.title}
          </h2>

          {/* One-line description of hovered/selected entry */}
          <p className="r3-garamond text-[18px] leading-relaxed text-[#f1e4c3]/90">
            {activeEntry.description}
          </p>

          {/* Gold CTA Button: "LOCKED", "ENTER STATION >", or "VIEW STATEMENT >" */}
          <div className="pt-2 w-full flex flex-col items-start gap-2">
            {activeEntry.isLocked || isPlayingUnlockAnim ? (
              <button
                type="button"
                disabled
                aria-disabled="true"
                className="r3-cinzel text-[16px] font-semibold tracking-[0.16em] uppercase px-7 py-3 border border-[#c9a45c]/35 text-[#f1e4c3]/45 bg-[#0e0a08]/60 cursor-not-allowed whitespace-nowrap"
              >
                LOCKED
              </button>
            ) : activeEntry.index === 2 && hasSubmission ? (
              <button
                type="button"
                onClick={() => executeEntryAction(2)}
                className="r3-cinzel text-[16px] font-bold tracking-[0.16em] uppercase px-7 py-3 bg-[#c9a45c] text-[#0e0a08] hover:opacity-90 focus-visible:outline-2 focus-visible:outline-[#f1e4c3] focus-visible:outline-offset-4 transition-opacity cursor-pointer whitespace-nowrap"
              >
                VIEW STATEMENT &gt;
              </button>
            ) : (
              <button
                type="button"
                onClick={() => executeEntryAction(activeEntry.index)}
                className="r3-cinzel text-[16px] font-bold tracking-[0.16em] uppercase px-7 py-3 bg-[#c9a45c] text-[#0e0a08] hover:opacity-90 focus-visible:outline-2 focus-visible:outline-[#f1e4c3] focus-visible:outline-offset-4 transition-opacity cursor-pointer whitespace-nowrap"
              >
                ENTER STATION &gt;
              </button>
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}
