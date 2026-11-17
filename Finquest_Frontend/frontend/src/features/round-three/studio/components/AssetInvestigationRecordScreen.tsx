import React, { useEffect, useRef, useState } from 'react';
import { assetLiquidationApi } from '@/lib/api/client';
import type { AssetDetail } from '../../asset-session';
import {
  ROUND3_DEADLINE_DURATION_MS,
  ROUND3_DEADLINE_TIMESTAMP,
  type AssetRecord,
} from '../constants';
import { applyMarketplaceToLots, AUCTION_LOTS } from '../data/auctionLots';
import {
  MAX_INVESTIGATION_CREDITS,
  useInvestigationState,
} from '../state/investigationStore';
import {
  hydrateAuctionFromBackend,
  MAX_AUCTION_SLOTS,
  readAuctionState,
  writeAuctionState,
} from '../state/auctionStore';

const DEADLINE_STORAGE_KEY = 'gringotts_r3_game_menu_deadline_v2';

function readSharedDeadline(): number {
  if (typeof window === 'undefined') return ROUND3_DEADLINE_TIMESTAMP;
  try {
    const saved = window.sessionStorage.getItem(DEADLINE_STORAGE_KEY);
    if (saved) {
      const parsed = Number(saved);
      if (!Number.isNaN(parsed) && parsed > Date.now() - 86_400_000) return parsed;
    }
    const next = Date.now() + ROUND3_DEADLINE_DURATION_MS;
    window.sessionStorage.setItem(DEADLINE_STORAGE_KEY, String(next));
    return next;
  } catch {
    return ROUND3_DEADLINE_TIMESTAMP;
  }
}

function g(value: number): string {
  return `${value} G`;
}

function signedG(value: number): string {
  if (value > 0) return `+${value} G`;
  return `${value} G`;
}

interface AssetInvestigationRecordScreenProps {
  asset: AssetRecord;
  navigate: (path: string) => void;
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div
      className="py-2.5 flex items-start justify-between gap-4"
      style={{ borderBottom: '1px solid rgba(182, 146, 70, 0.45)' }}
    >
      <div
        className="font-cinzel shrink-0"
        style={{
          fontSize: 11,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: '#6e5d4b',
          width: '48%',
        }}
      >
        {label}
      </div>
      <div
        className="font-garamond text-right"
        style={{ fontSize: 16, color: '#1d1610', width: '52%' }}
      >
        {value}
      </div>
    </div>
  );
}

export default function AssetInvestigationRecordScreen({
  asset,
  navigate,
}: AssetInvestigationRecordScreenProps) {
  const [lot, setLot] = useState(
    () => AUCTION_LOTS.find((item) => item.slug === asset.slug) ?? AUCTION_LOTS[0],
  );
  const [detail, setDetail] = useState<AssetDetail | null>(null);
  const [loadError, setLoadError] = useState('');
  const [serverHint, setServerHint] = useState('');

  const { creditsRemaining, unlockedHints, unlockHint } = useInvestigationState();
  const hintUnlocked = unlockedHints.includes(asset.slug);

  const [auctionState, setAuctionState] = useState(() => readAuctionState());
  useEffect(() => {
    const sync = () => setAuctionState(readAuctionState());
    window.addEventListener('storage', sync);
    window.addEventListener('r3_auction_state_changed', sync);
    void hydrateAuctionFromBackend().then((next) => setAuctionState(next));
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('r3_auction_state_changed', sync);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const record = await assetLiquidationApi.detail(asset.slug);
        if (cancelled) return;
        setDetail(record);
        setLot(
          applyMarketplaceToLots(AUCTION_LOTS, [record]).find((item) => item.slug === asset.slug) ??
            lot,
        );
        const report = record.investigation_report;
        if (report?.confidential_hint) {
          setServerHint(
            report.strategic_twist
              ? `${report.confidential_hint} ${report.strategic_twist}`
              : report.confidential_hint,
          );
        }
        setLoadError('');
      } catch (reason) {
        if (cancelled) return;
        setLoadError(
          reason instanceof Error
            ? reason.message
            : 'This asset record could not be loaded from the server.',
        );
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asset.slug]);

  const deadlineRef = useRef(readSharedDeadline());
  const [remainingSeconds, setRemainingSeconds] = useState(() =>
    Math.max(0, Math.floor((deadlineRef.current - Date.now()) / 1000))
  );
  useEffect(() => {
    const tick = () =>
      setRemainingSeconds(Math.max(0, Math.floor((deadlineRef.current - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  const formattedTime = `${String(Math.floor(remainingSeconds / 60)).padStart(2, '0')}:${String(
    remainingSeconds % 60
  ).padStart(2, '0')}`;

  const [isLeaving, setIsLeaving] = useState(false);
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [unlockError, setUnlockError] = useState('');

  const isAuctionSold = auctionState.status === 'sold';
  const isMarkedForSale = auctionState.selectedSlugs.includes(asset.slug);
  const isSelectionFull =
    !isMarkedForSale && auctionState.selectedSlugs.length >= MAX_AUCTION_SLOTS;

  const handleReturn = () => {
    if (isLeaving) return;
    setIsLeaving(true);
    window.setTimeout(() => navigate('/round-3/assets'), 200);
  };

  const handleToggleSale = () => {
    if (isAuctionSold) return;
    const current = readAuctionState();
    const already = current.selectedSlugs.includes(asset.slug);
    if (!already && current.selectedSlugs.length >= MAX_AUCTION_SLOTS) return;
    const selectedSlugs = already
      ? current.selectedSlugs.filter((slug) => slug !== asset.slug)
      : [...current.selectedSlugs, asset.slug];
    const next = { ...current, selectedSlugs };
    setAuctionState(next);
    writeAuctionState(next);
  };

  const handleUnlockHint = async () => {
    setUnlockError('');
    if (hintUnlocked || unlockBusy) return;
    setUnlockBusy(true);
    try {
      const result = await unlockHint(asset.slug);
      if (!result.ok) {
        setUnlockError(result.message || 'Could not unlock this hint.');
        return;
      }
      // unlockHint already called POST /investigate once — reload detail for the report text.
      try {
        const record = await assetLiquidationApi.detail(asset.slug);
        setDetail(record);
        const report = record.investigation_report;
        if (report?.confidential_hint) {
          setServerHint(
            report.strategic_twist
              ? `${report.confidential_hint} ${report.strategic_twist}`
              : report.confidential_hint,
          );
        }
      } catch {
        // Keep catalog hint as fallback
      }
    } finally {
      setUnlockBusy(false);
    }
  };

  return (
    <div className="r3-record-scope h-screen w-screen overflow-hidden flex flex-col bg-[#0e0a08] select-none">
      <header className="h-[44px] w-full shrink-0 px-6 border-b border-[#c9a45c]/30 flex items-center justify-between">
        <button
          type="button"
          onClick={handleReturn}
          className="font-cinzel text-[11px] tracking-[0.2em] uppercase text-[#c9a45c] hover:text-[#f1e4c3]"
        >
          ← RETURN TO CATALOGUE
        </button>
        <div className="flex items-center gap-5">
          <div className="font-cinzel text-[11px] tracking-[0.16em] uppercase text-[#c9a45c]">
            Hints left{' '}
            <span className="text-[#f1e4c3] font-bold tabular-nums">
              {creditsRemaining}/{MAX_INVESTIGATION_CREDITS}
            </span>
          </div>
          <div className="font-cinzel text-[13px] font-bold text-[#f1e4c3] tabular-nums">
            {formattedTime}
          </div>
        </div>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
        <div
          data-leaving={isLeaving ? 'true' : 'false'}
          className="r3-cream-double-border mx-auto w-full max-w-[920px] px-6 py-5"
          style={{
            // Bypass old .r3-dossier-sheet 3-row grid + overflow:hidden that clipped fields.
            display: 'block',
            height: 'auto',
            minHeight: 'auto',
            opacity: isLeaving ? 0 : 1,
            transition: 'opacity 200ms ease',
          }}
        >
          <div className="flex gap-5 border-b border-[#b69246] pb-4 mb-4">
            <img
              src={lot.image}
              alt={lot.name}
              className="w-[120px] h-[120px] object-cover border border-[#b69246] shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="font-cinzel text-[10px] tracking-[0.2em] uppercase text-[#6e5d4b]">
                {lot.code} · {lot.category}
              </div>
              <h1 className="font-cinzel text-[22px] font-bold tracking-[0.08em] uppercase text-[#1d1610] leading-tight mt-1">
                {lot.name}
              </h1>
              <p className="font-garamond text-[15px] leading-relaxed text-[#1d1610] mt-2">
                {lot.description}
              </p>
            </div>
          </div>

          <h2 className="font-cinzel text-[12px] tracking-[0.2em] uppercase text-[#1d1610] mb-2">
            Public information
          </h2>
          {loadError ? (
            <p className="font-cinzel text-[11px] text-[#8b1e1e] mb-3" role="alert">
              {loadError}
            </p>
          ) : null}
          <div className="mb-5">
            <Field label={lot.acquiredLabel} value={String(lot.acquiredYear)} />
            <Field label="Gringotts ownership" value={`${lot.ownershipPct}%`} />
            <Field
              label="Co-owner"
              value={
                lot.coOwnerName
                  ? `${lot.coOwnerName} (${lot.coOwnerPct}%)`
                  : 'No co-owner'
              }
            />
            {lot.coOwnerRole ? <Field label="Co-owner role" value={lot.coOwnerRole} /> : null}
            <Field label="Book value" value={g(lot.bookValue)} />
            <Field label="Buyer offer" value={g(lot.buyerOffer)} />
            <Field label="Annual facility revenue" value={g(lot.annualRevenue)} />
            <Field label="Annual facility expenses" value={g(lot.annualExpenses)} />
            <Field label="Facility operating result" value={signedG(lot.facilityResult)} />
            <Field
              label="Gringotts annual operating share"
              value={signedG(lot.gringottsShare)}
            />
            <Field label="Disposal deduction" value={g(lot.disposalDeduction)} />
            <Field label="Net sale proceeds for Gringotts" value={g(lot.offer)} />
            {detail?.sale_status === 'sold' ? (
              <Field label="Sale status" value="SOLD (server)" />
            ) : null}
          </div>

          <div className="border border-[#b69246] bg-[#eee2ca] p-4 mb-4">
            <div className="flex items-center justify-between gap-3 mb-2">
              <h2 className="font-cinzel text-[12px] tracking-[0.18em] uppercase text-[#1d1610]">
                Confidential hint
              </h2>
              {!hintUnlocked && (
                <button
                  type="button"
                  disabled={unlockBusy || creditsRemaining <= 0}
                  onClick={() => void handleUnlockHint()}
                  className="font-cinzel text-[11px] font-bold tracking-[0.14em] uppercase px-3 py-2 bg-[#1d1610] text-[#f1e4c3] disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {unlockBusy ? 'Unlocking…' : 'Unlock hint (−1)'}
                </button>
              )}
            </div>

            {hintUnlocked ? (
              <p className="font-garamond text-[15px] leading-relaxed text-[#1d1610]">
                {serverHint || 'Hint record is loading from the vault…'}
              </p>
            ) : (
              <p className="font-garamond text-[14px] italic text-[#6e5d4b]">
                Hidden until unlocked. Your team can unlock at most {MAX_INVESTIGATION_CREDITS}{' '}
                hints. Once unlocked for this team, this hint stays open.
              </p>
            )}
            {unlockError ? (
              <p className="font-cinzel text-[11px] text-[#8b1e1e] mt-2">{unlockError}</p>
            ) : null}
          </div>

          <button
            type="button"
            disabled={isAuctionSold || (!isMarkedForSale && isSelectionFull)}
            onClick={handleToggleSale}
            className={`w-full font-cinzel text-[12px] font-bold tracking-[0.16em] uppercase px-4 py-3 border ${
              isMarkedForSale
                ? 'bg-[#1d1610] text-[#f1e4c3] border-[#1d1610]'
                : 'bg-[#c9a45c] text-[#0e0a08] border-[#c9a45c]'
            } disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            {isMarkedForSale ? 'REMOVE FROM SALE' : 'MARK FOR SALE'}
          </button>
        </div>
      </main>
    </div>
  );
}
