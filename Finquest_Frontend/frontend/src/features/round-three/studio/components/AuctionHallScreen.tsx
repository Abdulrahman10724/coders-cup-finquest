import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MAX_ASSET_SALES,
  REQUIRED_ASSET_SALES,
  ROUND3_DEADLINE_DURATION_MS,
  ROUND3_DEADLINE_TIMESTAMP,
  ROUND3_MENU_BACKGROUNDS,
} from '../constants';
import { assetLiquidationApi } from '@/lib/api/client';
import { applyMarketplaceToLots, AUCTION_LOTS, type Lot } from '../data/auctionLots';
import {
  confirmSalesOnBackend,
  hydrateAuctionFromBackend,
  MAX_AUCTION_SLOTS,
  readAuctionState,
  writeAuctionState,
} from '../state/auctionStore';
import {
  hydrateHintsFromBackend,
  MAX_INVESTIGATION_CREDITS,
  useInvestigationState,
} from '../state/investigationStore';

const DEADLINE_STORAGE_KEY = 'gringotts_r3_game_menu_deadline_v2';
/** Display-only liquidity goal for the auction HUD — not an API sale cap. */
const TARGET_RESERVES_GALLEONS = 800;

interface AuctionHallScreenProps {
  navigate: (to: string) => void;
}

type LotMotionState = 'idle' | 'flying-out' | 'returning';

/**
 * Clean gold line-icon silhouette of a coin stack with the 2-digit lot number inside the case.
 * Used whenever /images/round3/assets/{slug}.webp is not yet uploaded.
 */
function CoinStackFallbackIcon({
  lotNumber,
  compact = false,
}: {
  lotNumber: string;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <svg
        viewBox="0 0 44 44"
        className="w-7 h-7 shrink-0"
        fill="none"
        aria-hidden="true"
      >
        <ellipse
          cx="22"
          cy="13"
          rx="13"
          ry="4.5"
          stroke="#c9a45c"
          strokeWidth="1.2"
          fill="rgba(201, 164, 92, 0.08)"
        />
        <path
          d="M9 13v6c0 2.5 5.8 4.5 13 4.5s13-2 13-4.5v-6"
          stroke="#c9a45c"
          strokeWidth="1.2"
        />
        <path
          d="M9 19v6c0 2.5 5.8 4.5 13 4.5s13-2 13-4.5v-6"
          stroke="#c9a45c"
          strokeWidth="1.2"
        />
        <path
          d="M9 25v6c0 2.5 5.8 4.5 13 4.5s13-2 13-4.5v-6"
          stroke="#c9a45c"
          strokeWidth="1.2"
        />
        <text
          x="22"
          y="25"
          textAnchor="middle"
          fill="#f1e4c3"
          className="font-cinzel r3-tabular"
          fontSize="10"
          fontWeight="700"
        >
          {lotNumber}
        </text>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 88 80"
      className="w-[68px] h-[62px] xl:w-[76px] xl:h-[70px] select-none"
      fill="none"
      aria-hidden="true"
    >
      {/* Subtle inner coin stack silhouette */}
      <ellipse
        cx="44"
        cy="22"
        rx="24"
        ry="7.5"
        stroke="#c9a45c"
        strokeWidth="1.25"
        fill="rgba(201, 164, 92, 0.07)"
      />
      <path
        d="M20 22v10c0 4.1 10.7 7.5 24 7.5s24-3.4 24-7.5V22"
        stroke="#c9a45c"
        strokeWidth="1.25"
        fill="rgba(14, 10, 8, 0.55)"
      />
      <path
        d="M20 32v10c0 4.1 10.7 7.5 24 7.5s24-3.4 24-7.5V32"
        stroke="#c9a45c"
        strokeWidth="1.25"
        fill="rgba(14, 10, 8, 0.55)"
      />
      <path
        d="M20 42v10c0 4.1 10.7 7.5 24 7.5s24-3.4 24-7.5V42"
        stroke="#c9a45c"
        strokeWidth="1.25"
        fill="rgba(14, 10, 8, 0.55)"
      />
      <path
        d="M20 52v9c0 4.1 10.7 7.5 24 7.5s24-3.4 24-7.5v-9"
        stroke="#c9a45c"
        strokeWidth="1.25"
        fill="rgba(14, 10, 8, 0.55)"
      />
      {/* Vertical coin edge serrations */}
      <line x1="30" y1="28" x2="30" y2="66" stroke="rgba(201, 164, 92, 0.35)" strokeWidth="1" />
      <line x1="58" y1="28" x2="58" y2="66" stroke="rgba(201, 164, 92, 0.35)" strokeWidth="1" />
      {/* Center medallion badge with lot number */}
      <circle
        cx="44"
        cy="42"
        r="13.5"
        fill="#0e0a08"
        stroke="#c9a45c"
        strokeWidth="1.2"
      />
      <text
        x="44"
        y="46.5"
        textAnchor="middle"
        fill="#f1e4c3"
        className="font-cinzel r3-tabular"
        fontSize="13"
        fontWeight="700"
        letterSpacing="0.06em"
      >
        {lotNumber}
      </text>
    </svg>
  );
}

/**
 * Renders the asset WebP image if available in /public/images/round3/assets/{slug}.webp,
 * or falls back cleanly to CoinStackFallbackIcon.
 */
function LotObjectVisual({
  lot,
  loadedImages,
  compact = false,
}: {
  lot: Lot;
  loadedImages: Record<string, boolean>;
  compact?: boolean;
}) {
  const lotDigits = lot.code.replace(/[^0-9]/g, '') || '01';
  const hasRealImage = loadedImages[lot.slug] === true;

  if (hasRealImage) {
    return (
      <img
        src={lot.image}
        alt={lot.name}
        className={
          compact
            ? 'w-8 h-8 object-cover rounded-sm select-none pointer-events-none'
            : 'w-[78px] h-[72px] xl:w-[92px] xl:h-[84px] object-cover rounded-md border border-[#c9a45c]/35 select-none pointer-events-none shadow-[0_4px_12px_rgba(0,0,0,0.45)]'
        }
      />
    );
  }

  return <CoinStackFallbackIcon lotNumber={lotDigits} compact={compact} />;
}

export default function AuctionHallScreen({ navigate }: AuctionHallScreenProps) {
  // Cache-first paint; authoritative restore comes from Supabase-backed APIs below.
  const initialPersisted = useMemo(() => readAuctionState(), []);
  const { creditsRemaining } = useInvestigationState();

  const [status, setStatus] = useState<'selecting' | 'sold'>(initialPersisted.status);
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>(initialPersisted.selectedSlugs);
  const [appraisedSlugs] = useState<string[]>(initialPersisted.appraisedSlugs);
  const [saleError, setSaleError] = useState<string | null>(null);
  const [salePersisting, setSalePersisting] = useState(false);
  const [serverHydrated, setServerHydrated] = useState(initialPersisted.serverSynced === true);
  const [lots, setLots] = useState<Lot[]>(AUCTION_LOTS);
  const [soldOnServer, setSoldOnServer] = useState<Set<string>>(new Set());
  const [existingReservesGalleons, setExistingReservesGalleons] = useState(0);
  const [catalogError, setCatalogError] = useState('');

  // Focus & touch-first-tap tracking
  const [focusedIndex, setFocusedIndex] = useState<number>(0);
  const [touchPreviewSlug, setTouchPreviewSlug] = useState<string | null>(null);

  // Confirmation modal & gavel ceremony states
  const [confirmDialogOpen, setConfirmDialogOpen] = useState<boolean>(false);
  const [gavelStriking, setGavelStriking] = useState<boolean>(false);

  // Authoritative hydrate: marketplace prices + sold lots + liquidity from backend.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await hydrateHintsFromBackend().catch(() => undefined);
      try {
        const [market, liquidity, next] = await Promise.all([
          assetLiquidationApi.marketplace(),
          assetLiquidationApi.liquidity().catch(() => null),
          hydrateAuctionFromBackend(),
        ]);
        if (cancelled) return;
        setLots(applyMarketplaceToLots(AUCTION_LOTS, market.assets));
        setSoldOnServer(
          new Set(
            market.assets
              .filter((card) => card.sale_status === 'sold')
              .map((card) => card.asset_id),
          ),
        );
        if (liquidity) {
          const cash = Number(liquidity.current_liquidity);
          setExistingReservesGalleons(Number.isFinite(cash) ? cash : 0);
        }
        setStatus(next.status);
        setSelectedSlugs(next.selectedSlugs);
        setServerHydrated(true);
        setCatalogError('');
      } catch (reason) {
        if (cancelled) return;
        setCatalogError(
          reason instanceof Error
            ? reason.message
            : 'The asset catalogue could not be loaded from the server.',
        );
        const next = await hydrateAuctionFromBackend();
        if (cancelled) return;
        setStatus(next.status);
        setSelectedSlugs(next.selectedSlugs);
        setServerHydrated(next.serverSynced === true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Animated fly-out / return states per slug
  const [lotMotions, setLotMotions] = useState<Record<string, LotMotionState>>({});
  const [lotFlyVectors, setLotFlyVectors] = useState<Record<string, { x: number; y: number }>>({});

  // Preloaded background & object images
  const [bgLoaded, setBgLoaded] = useState<boolean>(false);
  const [loadedLotImages, setLoadedLotImages] = useState<Record<string, boolean>>({});

  // Refs for computing fly vectors from pedestal to slot
  const pedestalRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const slotRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Preload /images/round3/auction.webp and probe lot images cleanly
  useEffect(() => {
    let active = true;
    const bgImg = new Image();
    bgImg.onload = () => {
      if (active) setBgLoaded(true);
    };
    bgImg.onerror = () => {
      if (active) setBgLoaded(false);
    };
    bgImg.src = ROUND3_MENU_BACKGROUNDS.auction;

    lots.forEach((lot) => {
      const img = new Image();
      img.onload = () => {
        if (active) {
          setLoadedLotImages((prev) => ({ ...prev, [lot.slug]: true }));
        }
      };
      img.onerror = () => {
        if (active) {
          setLoadedLotImages((prev) => ({ ...prev, [lot.slug]: false }));
        }
      };
      img.src = lot.image;
    });

    return () => {
      active = false;
    };
  }, [lots]);

  // Shared timestamp-based countdown (identical deadline key across all Round 3 screens)
  const [deadlineTimestamp] = useState<number>(() => {
    try {
      const saved = window.sessionStorage.getItem(DEADLINE_STORAGE_KEY);
      if (saved) {
        const parsed = Number(saved);
        if (!Number.isNaN(parsed) && parsed > Date.now()) {
          return parsed;
        }
      }
      const nextDeadline = Date.now() + ROUND3_DEADLINE_DURATION_MS;
      window.sessionStorage.setItem(DEADLINE_STORAGE_KEY, String(nextDeadline));
      return nextDeadline;
    } catch {
      return ROUND3_DEADLINE_TIMESTAMP;
    }
  });

  const [remainingSeconds, setRemainingSeconds] = useState<number>(() =>
    Math.max(0, Math.floor((deadlineTimestamp - Date.now()) / 1000))
  );

  useEffect(() => {
    const updateRemaining = () => {
      const secs = Math.max(0, Math.floor((deadlineTimestamp - Date.now()) / 1000));
      setRemainingSeconds(secs);
    };
    updateRemaining();
    const interval = window.setInterval(updateRemaining, 250);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        updateRemaining();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [deadlineTimestamp]);

  const formattedCountdown = useMemo(() => {
    const mins = Math.floor(remainingSeconds / 60);
    const secs = remainingSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }, [remainingSeconds]);

  const isUrgentCountdown = remainingSeconds <= 120;

  // Compute total offer value of currently selected lots
  const selectedOfferSum = useMemo(() => {
    return selectedSlugs.reduce((sum, slug) => {
      const lot = lots.find((l) => l.slug === slug);
      return sum + (lot ? lot.offer : 0);
    }, 0);
  }, [lots, selectedSlugs]);

  // Smooth count-up for "Cash raised {sum} G"
  const [displayedCashRaised, setDisplayedCashRaised] = useState<number>(() =>
    initialPersisted.status === 'sold' ? initialPersisted.cashRaised : selectedOfferSum
  );
  const displayedCashRef = useRef<number>(displayedCashRaised);

  useEffect(() => {
    const targetValue = selectedOfferSum;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      displayedCashRef.current = targetValue;
      setDisplayedCashRaised(targetValue);
      return;
    }

    const startValue = displayedCashRef.current;
    if (startValue === targetValue) return;

    const duration = status === 'sold' ? 850 : 380;
    const startTime = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(startValue + (targetValue - startValue) * eased);
      displayedCashRef.current = current;
      setDisplayedCashRaised(current);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [selectedOfferSum, status]);

  // Cache draft selection locally for UX; sold status is only authoritative after backend confirm.
  useEffect(() => {
    if (status === 'sold') return;
    writeAuctionState({
      status: 'selecting',
      selectedSlugs,
      soldSlugs: [],
      cashRaised: 0,
      appraisedSlugs,
      serverSynced: serverHydrated,
    });
  }, [status, selectedSlugs, appraisedSlugs, serverHydrated]);

  const isBlockFull = selectedSlugs.length >= MAX_AUCTION_SLOTS;
  const isReadOnly = status === 'sold' || salePersisting;

  const stillNeededGalleons = Math.max(
    0,
    TARGET_RESERVES_GALLEONS - existingReservesGalleons - displayedCashRaised
  );

  // Calculate approximate fly vector between a pedestal index and a slot index (0..4)
  const computeFlyVector = useCallback((lotIdx: number, slotIdx: number) => {
    const pedEl = pedestalRefs.current[lotIdx];
    const slotEl = slotRefs.current[slotIdx];
    if (!pedEl || !slotEl) {
      return { x: 0, y: 150 };
    }
    const pedRect = pedEl.getBoundingClientRect();
    const slotRect = slotEl.getBoundingClientRect();
    const dx = slotRect.left + slotRect.width / 2 - (pedRect.left + pedRect.width / 2);
    const dy = slotRect.top + slotRect.height / 2 - (pedRect.top + pedRect.height / 2);
    return { x: Math.round(dx * 0.55), y: Math.round(dy * 0.55) };
  }, []);

  // Return a selected lot from the Auction Block back to its velvet pedestal
  const handleReturnLot = useCallback(
    (slug: string) => {
      if (isReadOnly) return;
      const slotIdx = selectedSlugs.indexOf(slug);
      if (slotIdx === -1) return;

      const lotIdx = lots.findIndex((l) => l.slug === slug);
      if (lotIdx !== -1) {
        const vec = computeFlyVector(lotIdx, slotIdx);
        setLotFlyVectors((prev) => ({ ...prev, [slug]: vec }));
      }

      setSelectedSlugs((prev) => prev.filter((s) => s !== slug));
      setLotMotions((prev) => ({ ...prev, [slug]: 'returning' }));

      window.setTimeout(() => {
        setLotMotions((prev) => {
          if (prev[slug] !== 'returning') return prev;
          return { ...prev, [slug]: 'idle' };
        });
      }, 500);
    },
    [computeFlyVector, isReadOnly, lots, selectedSlugs]
  );

  // Select or return a lot when its pedestal is activated
  const handleActivateLot = useCallback(
    (lot: Lot, index: number) => {
      if (isReadOnly) return;
      setFocusedIndex(index);
      if (soldOnServer.has(lot.slug)) {
        setSaleError('This asset is already sold on the server.');
        return;
      }

      const isAlreadySelected = selectedSlugs.includes(lot.slug);
      if (isAlreadySelected) {
        handleReturnLot(lot.slug);
        return;
      }

      if (selectedSlugs.length >= MAX_AUCTION_SLOTS) {
        return;
      }

      const targetSlotIdx = selectedSlugs.length;
      const vec = computeFlyVector(index, targetSlotIdx);
      setLotFlyVectors((prev) => ({ ...prev, [lot.slug]: vec }));
      setLotMotions((prev) => ({ ...prev, [lot.slug]: 'flying-out' }));
      setSelectedSlugs((prev) => [...prev, lot.slug]);

      window.setTimeout(() => {
        setLotMotions((prev) => {
          if (prev[lot.slug] !== 'flying-out') return prev;
          return { ...prev, [lot.slug]: 'idle' };
        });
      }, 500);
    },
    [computeFlyVector, handleReturnLot, isReadOnly, selectedSlugs, soldOnServer]
  );

  // Confirm sale: persist to Supabase first, then run gavel ceremony on success.
  const handleConfirmSale = useCallback(() => {
    if (
      isReadOnly ||
      salePersisting ||
      selectedSlugs.length < REQUIRED_ASSET_SALES ||
      selectedSlugs.length > MAX_ASSET_SALES
    ) {
      return;
    }
    setConfirmDialogOpen(false);
    setSaleError(null);
    setSalePersisting(true);
    setGavelStriking(true);

    void (async () => {
      const result = await confirmSalesOnBackend(selectedSlugs);
      if (!result.ok) {
        setGavelStriking(false);
        setSalePersisting(false);
        setSaleError(result.message ?? 'Sale could not be saved. Try again.');
        return;
      }
      setStatus(result.state.status);
      setSelectedSlugs(result.state.selectedSlugs);
      setSoldOnServer(new Set(result.state.soldSlugs));
      setSalePersisting(false);
      try {
        const liquidity = await assetLiquidationApi.liquidity();
        const cash = Number(liquidity.current_liquidity);
        if (Number.isFinite(cash)) setExistingReservesGalleons(cash);
      } catch {
        // desk reload via auction state event still runs
      }
      window.setTimeout(() => {
        setGavelStriking(false);
      }, 850);
    })();
  }, [isReadOnly, salePersisting, selectedSlugs]);

  // Clear local unsold selection only. Server sales cannot be undone from the UI.
  const handleResetAuction = useCallback(() => {
    if (status === 'sold' || soldOnServer.size > 0) {
      setSaleError('Sold assets are recorded on the server and cannot be reset locally.');
      return;
    }
    setConfirmDialogOpen(false);
    setGavelStriking(false);
    setStatus('selecting');
    setSelectedSlugs([]);
    setLotMotions({});
    writeAuctionState({
      ...readAuctionState(),
      status: 'selecting',
      selectedSlugs: [],
      soldSlugs: [],
      cashRaised: 0,
    });
  }, [soldOnServer.size, status]);

  // Keyboard navigation across the 5x2 pedestal grid + R (view record) + Escape (cancel)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (confirmDialogOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setConfirmDialogOpen(false);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          handleConfirmSale();
        }
        return;
      }

      if (e.key === 'r' || e.key === 'R') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          e.preventDefault();
          const targetLot = lots[focusedIndex];
          if (targetLot) {
            navigate(`/round-3/assets/${targetLot.slug}`);
          }
          return;
        }
      }

      if (
        e.key === 'ArrowRight' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowUp'
      ) {
        e.preventDefault();
        setFocusedIndex((prev) => {
          let next = prev;
          if (e.key === 'ArrowRight') next = (prev + 1) % lots.length;
          if (e.key === 'ArrowLeft') next = (prev - 1 + lots.length) % lots.length;
          if (e.key === 'ArrowDown') next = (prev + 5) % lots.length;
          if (e.key === 'ArrowUp') next = (prev - 5 + lots.length) % lots.length;
          pedestalRefs.current[next]?.focus();
          return next;
        });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [confirmDialogOpen, focusedIndex, handleConfirmSale, lots, navigate]);

  return (
    <div
      className="r3-auction-scope relative w-screen h-screen overflow-hidden flex flex-col justify-between select-none"
      onPointerDown={(e) => {
        if (e.pointerType === 'touch') {
          const target = e.target as HTMLElement | null;
          if (!target?.closest('.r3-pedestal-cell')) {
            setTouchPreviewSlug(null);
          }
        }
      }}
    >
      {/* FULL-VIEWPORT BACKGROUND (/images/round3/auction.webp + warm dark vignette fallback) */}
      <div
        className="fixed inset-0 pointer-events-none z-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 35%, #231911 0%, #130d09 58%, #0e0a08 100%)',
        }}
      >
        {bgLoaded && (
          <img
            src={ROUND3_MENU_BACKGROUNDS.auction}
            alt=""
            aria-hidden="true"
            className="w-full h-full object-cover object-center opacity-50"
          />
        )}
        {/* Dark atmospheric gradient overlay for readable typography */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(14,10,8,0.92) 0%, rgba(14,10,8,0.68) 22%, rgba(14,10,8,0.74) 76%, rgba(14,10,8,0.96) 100%)',
          }}
        />
      </div>

      {/* =====================================================================
          THIN TOP BAR
          ===================================================================== */}
      <header
        className="relative z-20 shrink-0 px-6 xl:px-10 py-2.5 border-b"
        style={{
          borderColor: 'var(--r3-gold-hairline)',
          backgroundColor: 'rgba(14, 10, 8, 0.78)',
        }}
      >
        <div className="flex items-center justify-between gap-4">
          {/* Left: Return link + Station 02 label + compact title */}
          <div className="flex items-center gap-5 min-w-0">
            <div>
              <button
                type="button"
                onClick={() => navigate('/round-3/dashboard')}
                className="font-cinzel text-[11px] tracking-[0.16em] uppercase text-[#c9a45c] hover:text-[#f1e4c3] transition-opacity cursor-pointer block text-left focus-visible:outline-1 focus-visible:outline-[#c9a45c]"
              >
                ← RETURN TO TREASURY DASHBOARD
              </button>
              <div className="font-cinzel text-[10px] tracking-[0.2em] uppercase text-[#f1e4c3]/65 mt-0.5">
                GRINGOTTS ASSET DISPOSAL DIVISION · STATION 02
              </div>
            </div>

            <div
              className="hidden sm:block h-7 w-px shrink-0"
              style={{ backgroundColor: 'var(--r3-gold-hairline)' }}
            />

            <div className="min-w-0">
              <h1 className="font-cinzel text-base xl:text-lg font-bold tracking-[0.14em] uppercase text-[#f1e4c3] leading-tight truncate">
                DISTRESSED AUCTIONS
              </h1>
              <p className="text-[16px] leading-tight text-[#f1e4c3]/75 truncate">
                Select the assets you wish to sell.
              </p>
            </div>
          </div>

          {/* Center: Lots 10 · Selected {n} / 5 · Cash raised {sum} G + Still needed */}
          <div className="flex flex-col items-center text-center shrink-0">
            <div className="font-cinzel r3-tabular text-sm xl:text-base tracking-[0.1em] text-[#f1e4c3]">
              <span>Lots 10</span>
              <span className="mx-2.5 text-[#c9a45c]/60">·</span>
              <span>
                Selected <strong className="text-[#c9a45c]">{selectedSlugs.length}</strong> /{' '}
                {MAX_AUCTION_SLOTS}
              </span>
              <span className="mx-2.5 text-[#c9a45c]/60">·</span>
              <span>
                Cash raised{' '}
                <strong
                  className={
                    isReadOnly ? 'text-[#10b981]' : 'text-[#c9a45c]'
                  }
                >
                  {displayedCashRaised.toLocaleString()} G
                </strong>
              </span>
            </div>
            <div className="font-cinzel r3-tabular text-[11px] tracking-[0.14em] uppercase text-[#f1e4c3]/65 mt-0.5">
              Still needed: {stillNeededGalleons.toLocaleString()} G
            </div>
          </div>

          {/* Right: Read-only Credits {n} / 10 chip + Shared timestamp countdown */}
          <div className="flex items-center gap-4 shrink-0">
            <div
              className="font-cinzel r3-tabular text-xs tracking-[0.14em] uppercase px-3 py-1"
              style={{
                border: '1px solid var(--r3-gold-hairline)',
                backgroundColor: 'rgba(201, 164, 92, 0.08)',
              }}
            >
              <span className="text-[#f1e4c3]/80">Credits </span>
              <strong className="text-[#c9a45c]">{creditsRemaining}</strong>
              <span className="text-[#f1e4c3]/60"> / {MAX_INVESTIGATION_CREDITS}</span>
            </div>

            <div className="text-right">
              <div
                className={`font-cinzel r3-tabular text-base xl:text-lg font-bold tracking-[0.12em] ${
                  isUrgentCountdown
                    ? 'text-[#dc2626] r3-countdown-urgent'
                    : 'text-[#f1e4c3]'
                }`}
              >
                {formattedCountdown}
              </div>
              <div className="font-cinzel text-[10px] tracking-[0.18em] uppercase text-[#f1e4c3]/60">
                until vault default
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* =====================================================================
          MIDDLE STAGE: 10 LOTS IN TWO ROWS OF 5 (VELVET PEDESTALS & GLASS CASES)
          ===================================================================== */}
      <main className="relative z-10 flex-1 min-h-0 flex flex-col justify-between px-6 xl:px-12 py-2">
        {/* Status / Full-Block Notice Bar (Fixed height so zero layout shift occurs) */}
        <div className="h-7 flex items-center justify-center text-center shrink-0">
          {isReadOnly ? (
            <p className="font-cinzel text-xs xl:text-sm tracking-[0.18em] uppercase text-[#10b981]">
              Sale complete. Proceeds credited.
            </p>
          ) : isBlockFull ? (
            <p className="text-[16px] italic text-[#c9a45c]">
              5 of 5 lots selected. Ready to confirm sale, or return a lot to make room.
            </p>
          ) : (
            <p className="text-[16px] text-[#f1e4c3]/65">
              Hover or focus a glass case to inspect its valuation (press R to view record). Click or press Enter to move a lot to the Auction Block.
            </p>
          )}
        </div>

        {/* 5x2 Display Cases Grid */}
        <div
          className="flex-1 min-h-0 grid grid-cols-5 grid-rows-2 gap-x-4 xl:gap-x-7 gap-y-2 items-center"
          role="grid"
          aria-label="Distressed Auction Display Cases"
        >
          {lots.map((lot, idx) => {
            const isSelected = selectedSlugs.includes(lot.slug);
            const motionState: LotMotionState = lotMotions[lot.slug] ?? 'idle';
            const flyVec = lotFlyVectors[lot.slug] ?? { x: 0, y: 140 };
            const isBottomRow = idx >= 5;

            // Lock unselected lots when all 5 slots are full
            const isLockedByFullBlock = !isSelected && isBlockFull;
            const isDisabled = isReadOnly || isLockedByFullBlock;
            const isTouchPreviewed = touchPreviewSlug === lot.slug;

            return (
              <div
                key={lot.slug}
                role="gridcell"
                data-active={isTouchPreviewed ? 'true' : 'false'}
                className="r3-pedestal-cell relative flex flex-col items-center justify-center h-full"
              >
                <button
                  ref={(el) => {
                    pedestalRefs.current[idx] = el;
                  }}
                  type="button"
                  aria-disabled={isDisabled}
                  onFocus={() => setFocusedIndex(idx)}
                  onPointerDown={(e) => {
                    if (e.pointerType === 'touch') {
                      if (touchPreviewSlug !== lot.slug) {
                        e.preventDefault();
                        setTouchPreviewSlug(lot.slug);
                        setFocusedIndex(idx);
                      }
                    }
                  }}
                  onClick={() => {
                    if (!isDisabled) {
                      handleActivateLot(lot, idx);
                    }
                  }}
                  aria-label={`${lot.code}: ${lot.name}. Book value ${lot.bookValue} Galleons, Offer ${lot.offer} Galleons.${
                    isSelected ? ' Reserved in Auction Block. Click to return.' : ''
                  } Press R to view record.`}
                  className={`r3-pedestal-btn group relative flex flex-col items-center justify-end w-full max-w-[210px] py-1 ${
                    isDisabled && !isSelected
                      ? 'opacity-40 cursor-not-allowed'
                      : 'cursor-pointer'
                  }`}
                >
                  {/* Ambient radial case glow */}
                  <div
                    className="r3-cloche-glow absolute inset-x-4 top-2 bottom-7 rounded-t-full pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle at 50% 60%, rgba(201, 164, 92, 0.26) 0%, rgba(201, 164, 92, 0) 72%)',
                    }}
                  />

                  {/* Glass Display Cloche Dome */}
                  <div
                    className="r3-cloche-dome relative w-[124px] h-[102px] xl:w-[142px] xl:h-[118px] rounded-t-full flex items-center justify-center"
                    style={{
                      borderTop: '1px solid rgba(201, 164, 92, 0.38)',
                      borderLeft: '1px solid rgba(201, 164, 92, 0.24)',
                      borderRight: '1px solid rgba(201, 164, 92, 0.24)',
                      background:
                        'linear-gradient(180deg, rgba(241, 228, 195, 0.06) 0%, rgba(14, 10, 8, 0.18) 100%)',
                    }}
                  >
                    {/* Top brass finial knob on the glass dome */}
                    <span
                      className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-2.5 h-1.5 rounded-t-full"
                      style={{
                        border: '1px solid rgba(201, 164, 92, 0.5)',
                        backgroundColor: '#1b130d',
                      }}
                    />

                    {/* Subtle curved specular glass highlight */}
                    <span
                      className="absolute top-3 left-3.5 w-2 h-14 rounded-full opacity-25 pointer-events-none"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(241, 228, 195, 0.65) 0%, transparent 100%)',
                      }}
                    />

                    {/* Object inside the glass case OR "Reserved for sale" empty state */}
                    {isSelected && motionState !== 'flying-out' ? (
                      <div className="flex flex-col items-center justify-center px-2 text-center">
                        <span className="font-cinzel text-[10px] tracking-[0.16em] uppercase text-[#c9a45c]/75">
                          {isReadOnly ? 'Sold at Auction' : 'Reserved for sale'}
                        </span>
                        {!isReadOnly && (
                          <span className="text-[13px] italic text-[#f1e4c3]/50 mt-0.5">
                            Click to return
                          </span>
                        )}
                      </div>
                    ) : (
                      <div
                        data-motion={motionState}
                        style={
                          {
                            '--fly-x': `${flyVec.x}px`,
                            '--fly-y': `${flyVec.y}px`,
                          } as React.CSSProperties
                        }
                        className="r3-pedestal-object flex items-center justify-center"
                      >
                        <LotObjectVisual lot={lot} loadedImages={loadedLotImages} />
                      </div>
                    )}
                  </div>

                  {/* Velvet Cushion & Brass Pedestal Plinth */}
                  <div className="w-[140px] xl:w-[158px] flex flex-col items-center">
                    {/* Velvet cushion rim */}
                    <div
                      className="w-[128px] xl:w-[146px] h-2 rounded-t-sm"
                      style={{
                        background:
                          'linear-gradient(90deg, #1b0f0e 0%, #381816 50%, #1b0f0e 100%)',
                        borderTop: '1px solid rgba(201, 164, 92, 0.48)',
                      }}
                    />
                    {/* Stepped dark wood/brass plinth base */}
                    <div
                      className="w-full h-2.5"
                      style={{
                        background:
                          'linear-gradient(180deg, #1d150e 0%, #0e0a08 100%)',
                        borderTop: '1px solid rgba(201, 164, 92, 0.32)',
                        borderBottom: '1px solid rgba(201, 164, 92, 0.38)',
                      }}
                    />
                  </div>

                  {/* Pedestal Caption: ONLY "Lot 01".."Lot 10" and the asset name (Cinzel, truncated) */}
                  <div className="mt-1.5 w-full max-w-[175px] xl:max-w-[195px] text-center">
                    <div className="font-cinzel r3-tabular text-[10px] tracking-[0.2em] uppercase text-[#c9a45c]">
                      {lot.code}
                    </div>
                    <div
                      className={`font-cinzel text-xs xl:text-[13px] tracking-[0.06em] uppercase truncate mt-0.5 ${
                        isSelected ? 'text-[#f1e4c3]/45' : 'text-[#f1e4c3]'
                      }`}
                    >
                      {lot.name}
                    </div>
                  </div>
                </button>

                {/* Hover / Focus / Tap Valuation Note with invisible bridge padding so pointer moves onto VIEW RECORD > without flicker */}
                <div
                  className={`r3-lot-note absolute left-1/2 -translate-x-1/2 z-30 w-[238px] xl:w-[258px] ${
                    isBottomRow ? 'bottom-[78%] pb-3' : 'top-[78%] pt-3'
                  }`}
                >
                  <div
                    className="px-3.5 py-2.5 text-left"
                    style={{
                      backgroundColor: 'rgba(14, 10, 8, 0.96)',
                      border: '1px solid var(--r3-gold-hairline)',
                    }}
                  >
                    <div className="font-cinzel text-xs font-bold tracking-[0.08em] uppercase text-[#f1e4c3] truncate">
                      {lot.name}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-1 text-[16px] leading-snug r3-tabular">
                      <span className="text-[#f1e4c3]/80">Book value {lot.bookValue} G</span>
                      <span className="text-[#c9a45c] font-semibold">Offer {lot.offer} G</span>
                    </div>
                    <div
                      className="mt-1.5 pt-1.5 flex items-center justify-end border-t"
                      style={{ borderColor: 'var(--r3-gold-hairline)' }}
                    >
                      <a
                        href={`/round-3/assets/${lot.slug}`}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                        }}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          navigate(`/round-3/assets/${lot.slug}`);
                        }}
                        className="font-cinzel text-[11px] font-bold tracking-[0.16em] uppercase text-[#c9a45c] hover:text-[#f1e4c3] transition-opacity cursor-pointer focus-visible:outline-1 focus-visible:outline-[#c9a45c]"
                      >
                        VIEW RECORD &gt;
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {/* =====================================================================
          BOTTOM STRIP: "AUCTION BLOCK" (5 Slots | Confirm Sale)
          ===================================================================== */}
      <footer
        className="relative z-20 shrink-0 px-6 xl:px-10 py-2.5 border-t"
        style={{
          borderColor: 'var(--r3-gold-hairline)',
          backgroundColor: 'rgba(14, 10, 8, 0.9)',
        }}
      >
        <div className="flex items-center justify-between gap-4 xl:gap-8">
          {/* Left spacer for balanced centered Auction Block */}
          <div className="hidden sm:block w-[150px] shrink-0" aria-hidden="true" />

          {/* Center: 5 Auction Block Slots */}
          <div className="flex-1 flex flex-col items-center min-w-0">
            <div className="font-cinzel text-[10px] tracking-[0.24em] uppercase text-[#c9a45c]/80 mb-1">
              AUCTION BLOCK
            </div>
            <div className="w-full max-w-[780px] grid grid-cols-5 gap-2.5 xl:gap-3.5">
              {Array.from({ length: MAX_AUCTION_SLOTS }).map((_, slotIdx) => {
                const slug = selectedSlugs[slotIdx];
                const lot = slug ? lots.find((l) => l.slug === slug) : undefined;

                return (
                  <button
                    key={slotIdx}
                    ref={(el) => {
                      slotRefs.current[slotIdx] = el;
                    }}
                    type="button"
                    disabled={!lot || isReadOnly}
                    onClick={() => {
                      if (lot && !isReadOnly) {
                        handleReturnLot(lot.slug);
                      }
                    }}
                    title={
                      lot
                        ? isReadOnly
                          ? `${lot.code}: ${lot.name} (SOLD)`
                          : `${lot.code}: ${lot.name} — Click to return to pedestal`
                        : `Empty Auction Block Slot ${slotIdx + 1}`
                    }
                    className={`relative h-[52px] xl:h-[56px] px-2.5 flex items-center justify-center transition-opacity ${
                      lot && !isReadOnly
                        ? 'cursor-pointer hover:opacity-85'
                        : 'cursor-default'
                    }`}
                    style={{
                      border: lot
                        ? isReadOnly
                          ? '1px solid rgba(16, 185, 129, 0.55)'
                          : '1px solid rgba(201, 164, 92, 0.55)'
                        : '1px solid var(--r3-gold-hairline)',
                      backgroundColor: lot
                        ? 'rgba(22, 16, 12, 0.92)'
                        : 'rgba(14, 10, 8, 0.55)',
                    }}
                  >
                    {!lot ? (
                      <span className="font-cinzel r3-tabular text-xs tracking-[0.14em] text-[#c9a45c]/45">
                        {slotIdx + 1}
                      </span>
                    ) : (
                      <div className="r3-slot-filled-item w-full flex items-center gap-2 min-w-0">
                        <LotObjectVisual
                          lot={lot}
                          loadedImages={loadedLotImages}
                          compact
                        />
                        <div className="min-w-0 flex-1 text-left">
                          <div className="font-cinzel r3-tabular text-[9px] tracking-[0.16em] uppercase text-[#c9a45c]">
                            {lot.code} · {lot.offer} G
                          </div>
                          <div className="font-cinzel text-[11px] tracking-[0.05em] uppercase text-[#f1e4c3] truncate">
                            {lot.name}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Emerald SOLD stamp on confirmed slots */}
                    {lot && isReadOnly && (
                      <span
                        className="r3-sold-stamp absolute inset-x-2 top-1/2 -translate-y-1/2 py-0.5 text-center font-cinzel text-[10px] font-bold tracking-[0.22em] uppercase pointer-events-none"
                        style={{
                          color: '#10b981',
                          border: '1px solid #10b981',
                          backgroundColor: 'rgba(14, 10, 8, 0.92)',
                        }}
                      >
                        SOLD
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Gold CONFIRM SALE button + Reset/Reopen option */}
          <div className="shrink-0 flex flex-col items-end gap-1">
            {catalogError ? (
              <p className="max-w-[220px] text-right text-[11px] text-[#f87171] mb-1" role="alert">
                {catalogError}
              </p>
            ) : null}
            {saleError ? (
              <p className="max-w-[220px] text-right text-[11px] text-[#f87171] mb-1">{saleError}</p>
            ) : null}
            {isReadOnly ? (
              <>
                <div
                  className="font-cinzel text-xs font-bold tracking-[0.18em] uppercase px-5 py-2 text-[#10b981]"
                  style={{
                    border: '1px solid rgba(16, 185, 129, 0.5)',
                    backgroundColor: 'rgba(16, 185, 129, 0.08)',
                  }}
                >
                  SALE CONFIRMED
                </div>
                <button
                  type="button"
                  onClick={handleResetAuction}
                  className="font-cinzel text-[10px] tracking-[0.16em] uppercase text-[#c9a45c] hover:text-[#f1e4c3] transition-opacity cursor-pointer"
                >
                  RESET / REOPEN LOTS
                </button>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2.5">
                  {selectedSlugs.length > 0 && (
                    <button
                      type="button"
                      onClick={handleResetAuction}
                      className="font-cinzel text-[10px] tracking-[0.16em] uppercase px-3 py-2.5 text-[#c9a45c] hover:text-[#f1e4c3] transition-opacity cursor-pointer"
                      style={{ border: '1px solid var(--r3-gold-hairline)' }}
                    >
                      RESET
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={
                      selectedSlugs.length < REQUIRED_ASSET_SALES ||
                      selectedSlugs.length > MAX_ASSET_SALES
                    }
                    onClick={() => setConfirmDialogOpen(true)}
                    className={`font-cinzel text-xs font-bold tracking-[0.18em] uppercase px-5 py-2.5 transition-opacity ${
                      selectedSlugs.length < REQUIRED_ASSET_SALES ||
                      selectedSlugs.length > MAX_ASSET_SALES
                        ? 'opacity-35 cursor-not-allowed text-[#c9a45c]'
                        : 'bg-[#c9a45c] text-[#0e0a08] hover:opacity-90 cursor-pointer'
                    }`}
                    style={{
                      border: '1px solid #c9a45c',
                    }}
                  >
                    CONFIRM SALE
                  </button>
                </div>
                <span className="text-[13px] italic text-[#f1e4c3]/70">
                  Select exactly 5 lots to confirm.
                </span>
              </>
            )}
          </div>
        </div>
      </footer>

      {/* =====================================================================
          GAVEL STRIKE CEREMONY OVERLAY (Compositor-only transform + opacity)
          ===================================================================== */}
      {gavelStriking && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center pointer-events-none"
          aria-hidden="true"
        >
          <div className="r3-gavel-anim flex flex-col items-center">
            <svg
              viewBox="0 0 120 120"
              className="w-28 h-28"
              fill="none"
            >
              {/* Ceremonial Auctioneer Gavel in aged gold */}
              <rect
                x="28"
                y="22"
                width="44"
                height="20"
                rx="3"
                fill="#1d140d"
                stroke="#c9a45c"
                strokeWidth="2"
              />
              <line x1="34" y1="22" x2="34" y2="42" stroke="#c9a45c" strokeWidth="1.5" />
              <line x1="66" y1="22" x2="66" y2="42" stroke="#c9a45c" strokeWidth="1.5" />
              <path
                d="M50 42 L88 88"
                stroke="#c9a45c"
                strokeWidth="4"
                strokeLinecap="round"
              />
              {/* Sound block base */}
              <path
                d="M16 96 H72 L66 86 H22 Z"
                fill="#1d140d"
                stroke="#c9a45c"
                strokeWidth="1.8"
              />
            </svg>
          </div>
        </div>
      )}

      {/* =====================================================================
          CONFIRMATION DIALOG ("Once sold, no changes can be made.")
          ===================================================================== */}
      {confirmDialogOpen && !isReadOnly && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-4"
          style={{ backgroundColor: 'rgba(14, 10, 8, 0.82)' }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="r3-auction-confirm-title"
        >
          <div
            className="w-full max-w-[440px] px-7 py-6 text-center"
            style={{
              backgroundColor: '#0e0a08',
              border: '1px solid #c9a45c',
            }}
          >
            <div className="font-cinzel text-xs tracking-[0.22em] uppercase text-[#c9a45c]">
              AUCTION BLOCK · FINAL EXECUTION
            </div>
            <h2
              id="r3-auction-confirm-title"
              className="font-cinzel text-lg font-bold tracking-[0.1em] uppercase text-[#f1e4c3] mt-2"
            >
              Confirm Sale of {selectedSlugs.length}{' '}
              {selectedSlugs.length === 1 ? 'Lot' : 'Lots'}
            </h2>
            <p className="text-[18px] text-[#f1e4c3] mt-3">
              Once sold, no changes can be made.
            </p>
            <p className="font-cinzel r3-tabular text-sm tracking-[0.12em] text-[#c9a45c] mt-2">
              Proceeds to be credited: {selectedOfferSum.toLocaleString()} G
            </p>
            {salePersisting ? (
              <p className="text-xs text-[#c9a45c]/80 mt-3">Saving sales to the vault ledger…</p>
            ) : null}

            <div className="mt-6 flex items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => setConfirmDialogOpen(false)}
                className="font-cinzel text-xs tracking-[0.18em] uppercase px-5 py-2.5 text-[#f1e4c3] hover:text-[#c9a45c] cursor-pointer"
                style={{ border: '1px solid var(--r3-gold-hairline)' }}
              >
                CANCEL
              </button>
              <button
                type="button"
                onClick={handleConfirmSale}
                disabled={salePersisting}
                className="font-cinzel text-xs font-bold tracking-[0.18em] uppercase px-6 py-2.5 bg-[#c9a45c] text-[#0e0a08] hover:opacity-90 cursor-pointer disabled:opacity-60"
                style={{ border: '1px solid #c9a45c' }}
              >
                CONFIRM
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
