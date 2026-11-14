import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  ROUND3_DEADLINE_DURATION_MS,
  ROUND3_DEADLINE_TIMESTAMP,
  type AssetRecord,
} from '../constants';
import {
  ASSET_INVESTIGATIONS,
  GENERIC_FOLDER_TEASERS,
  type Investigation,
  type InvestigationFolderId,
} from '../data/assetInvestigations';
import {
  useInvestigationState,
  MAX_INVESTIGATION_CREDITS,
} from '../state/investigationStore';
import {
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
      if (!Number.isNaN(parsed) && parsed > Date.now() - 86_400_000) {
        return parsed;
      }
    }
    const next = Date.now() + ROUND3_DEADLINE_DURATION_MS;
    window.sessionStorage.setItem(DEADLINE_STORAGE_KEY, String(next));
    return next;
  } catch {
    return ROUND3_DEADLINE_TIMESTAMP;
  }
}

function formatGalleons(amount: number): string {
  return `${amount.toLocaleString('en-US')} G`;
}

interface FolderMeta {
  id: InvestigationFolderId;
  number: string;
  title: string;
  teaser: string;
  refSuffix: string;
}

const FOLDER_META_LIST: FolderMeta[] = [
  {
    id: 'ownership',
    number: '01',
    title: 'OWNERSHIP & LEGAL',
    teaser: GENERIC_FOLDER_TEASERS.ownership,
    refSuffix: 'OWN',
  },
  {
    id: 'market',
    number: '02',
    title: 'MARKET INTELLIGENCE',
    teaser: GENERIC_FOLDER_TEASERS.market,
    refSuffix: 'MKT',
  },
  {
    id: 'financial',
    number: '03',
    title: 'FINANCIAL HISTORY',
    teaser: GENERIC_FOLDER_TEASERS.financial,
    refSuffix: 'FIN',
  },
];

const MONTHS_6M = ['M-5', 'M-4', 'M-3', 'M-2', 'M-1', 'Now'];

interface AssetInvestigationRecordScreenProps {
  asset: AssetRecord;
  navigate: (to: string) => void;
}

function IntactWaxSealSvg() {
  return (
    <svg
      width="34"
      height="34"
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle
        cx="18"
        cy="18"
        r="15"
        fill="#6b2323"
        stroke="#431212"
        strokeWidth="1.5"
      />
      <circle
        cx="18"
        cy="18"
        r="11.5"
        fill="none"
        stroke="#c9a45c"
        strokeWidth="0.9"
        strokeDasharray="2 1.5"
      />
      <path
        d="M18 11L20.2 15.6L25 16.3L21.5 19.7L22.3 24.5L18 22.2L13.7 24.5L14.5 19.7L11 16.3L15.8 15.6L18 11Z"
        fill="#c9a45c"
        fillOpacity="0.88"
      />
    </svg>
  );
}

function BrokenWaxSealSvg() {
  return (
    <svg
      width="34"
      height="34"
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M16.5 3.2 A15 15 0 0 0 15.5 32.8 L14.2 24.5 L17.2 19.2 L13.8 13.4 Z"
        fill="#5a1e1e"
        stroke="#3b1010"
        strokeWidth="1.3"
      />
      <path
        d="M19.8 3.2 L16.8 12.8 L20.4 18.5 L17.4 24.2 L19.2 32.8 A15 15 0 0 0 19.8 3.2 Z"
        fill="#5a1e1e"
        stroke="#3b1010"
        strokeWidth="1.3"
      />
      <path
        d="M15.5 6.8 A11.5 11.5 0 0 0 14.8 29.2"
        stroke="#c9a45c"
        strokeWidth="0.85"
        strokeDasharray="2 1.5"
      />
      <path
        d="M20.5 6.8 A11.5 11.5 0 0 1 20.2 29.2"
        stroke="#c9a45c"
        strokeWidth="0.85"
        strokeDasharray="2 1.5"
      />
    </svg>
  );
}

function CrackingWaxSealSvg() {
  return (
    <div className="relative w-[34px] h-[34px] flex items-center justify-center shrink-0">
      <svg
        width="34"
        height="34"
        viewBox="0 0 36 36"
        fill="none"
        aria-hidden="true"
        className="absolute inset-0 r3-seal-half-left"
      >
        <path
          d="M18 3 A15 15 0 0 0 18 33 L16 23 L19 18 L15 12 Z"
          fill="#6b2323"
          stroke="#431212"
          strokeWidth="1.4"
        />
      </svg>
      <svg
        width="34"
        height="34"
        viewBox="0 0 36 36"
        fill="none"
        aria-hidden="true"
        className="absolute inset-0 r3-seal-half-right"
      >
        <path
          d="M18 3 L15 12 L19 18 L16 23 L18 33 A15 15 0 0 0 18 3 Z"
          fill="#6b2323"
          stroke="#431212"
          strokeWidth="1.4"
        />
      </svg>
    </div>
  );
}

/* ==========================================================================
   FOLDER 01: OWNERSHIP & LEGAL — SINGLE MOUNTED PAGE (1 or 2)
   ========================================================================== */
function OwnershipModalContent({
  data,
  page,
}: {
  data: Investigation['ownership'];
  page: 1 | 2;
}) {
  if (page === 1) {
    return (
      <div
        key="ownership-page-1"
        className="r3-modal-single-page h-full flex flex-col justify-between overflow-hidden"
      >
        {/* 1) Visual Area (~46% of body height): Large horizontal chain-of-custody timeline */}
        <div className="h-[46%] min-h-0 border border-[#b69246] bg-[#eee2ca] px-5 py-3 flex flex-col justify-center overflow-hidden">
          <div className="font-cinzel text-[11px] tracking-[0.18em] uppercase text-[#6e5d4b] mb-2.5 shrink-0">
            Chain-of-Custody Timeline
          </div>
          <div
            className="grid gap-4 items-start"
            style={{
              gridTemplateColumns: `repeat(${data.timeline.length}, minmax(0, 1fr))`,
            }}
          >
            {data.timeline.map((node, idx) => (
              <div
                key={`${node.year}-${idx}`}
                className="r3-timeline-node-anim flex flex-col min-w-0"
                style={{ animationDelay: `${idx * 90}ms` }}
              >
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="w-3 h-3 rounded-full bg-[#b69246] border border-[#1d1610] shrink-0" />
                  <span className="font-cinzel text-[15px] font-bold text-[#1d1610] tabular-nums tracking-[0.05em]">
                    {node.year}
                  </span>
                  {idx < data.timeline.length - 1 && (
                    <div className="flex-1 h-[1px] bg-[#b69246]" />
                  )}
                </div>
                <p className="font-garamond text-[15px] text-[#1d1610] leading-snug line-clamp-3">
                  {node.text}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* 2) Slim single row of key figures */}
        <div className="shrink-0 border-y border-[#b69246] py-2 px-3 grid grid-cols-3 gap-4 bg-[#eee2ca]">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="font-cinzel text-[11px] tracking-[0.14em] uppercase text-[#6e5d4b] shrink-0">
              Liens:
            </span>
            <span className="font-garamond text-[16px] font-semibold text-[#1d1610] truncate">
              {data.liens}
            </span>
          </div>
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="font-cinzel text-[11px] tracking-[0.14em] uppercase text-[#6e5d4b] shrink-0">
              Co-owners:
            </span>
            <span className="font-garamond text-[16px] font-semibold text-[#1d1610] truncate">
              {data.coOwners}
            </span>
          </div>
          <div className="flex items-baseline justify-end gap-2 min-w-0">
            <span className="font-cinzel text-[11px] tracking-[0.14em] uppercase text-[#6e5d4b] shrink-0">
              Effective proceeds if sold:
            </span>
            <span className="font-cinzel text-[16px] font-bold text-[#1d1610] tabular-nums shrink-0">
              {formatGalleons(data.effectiveProceeds)}
            </span>
          </div>
        </div>

        {/* 3) Two short paragraphs of factual clerk analysis notes (EB Garamond 16px, 2-3 lines each) */}
        <div className="shrink-0 space-y-2 pt-1 overflow-hidden">
          <p className="font-garamond text-[16px] text-[#1d1610] leading-snug line-clamp-3">
            {data.notes[0]}
          </p>
          <p className="font-garamond text-[16px] text-[#1d1610] leading-snug line-clamp-3">
            {data.notes[1]}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      key="ownership-page-2"
      className="r3-modal-single-page h-full flex flex-col justify-between overflow-hidden"
    >
      <div>
        <div className="font-cinzel text-[11px] tracking-[0.18em] uppercase text-[#6e5d4b] pb-2 mb-3 border-b border-[#b69246]">
          Supporting Registry &amp; Custody Records
        </div>
        <div className="grid grid-cols-2 gap-3.5">
          {data.extra.map((row, idx) => (
            <div
              key={idx}
              className="border border-[#b69246] bg-[#eee2ca] px-4 py-3 flex flex-col justify-between"
            >
              <span className="font-cinzel text-[11px] tracking-[0.15em] uppercase text-[#6e5d4b] mb-1">
                {row.label}
              </span>
              <span className="font-garamond text-[17px] font-semibold text-[#1d1610] tabular-nums leading-snug">
                {row.value}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="pt-3 border-t border-[#b69246]">
        <p className="font-garamond italic text-[15px] text-[#6e5d4b] leading-snug">
          {data.irrelevant}
        </p>
      </div>
    </div>
  );
}

/* ==========================================================================
   FOLDER 02: MARKET INTELLIGENCE — SINGLE MOUNTED PAGE (1 or 2)
   ========================================================================== */
function MarketModalContent({
  data,
  page,
}: {
  data: Investigation['market'];
  page: 1 | 2;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (page === 1) {
    const values = data.demand;
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const range = Math.max(maxVal - minVal, 4);

    const width = 680;
    const height = 140;
    const padX = 52;
    const padY = 26;

    const points = values.map((val, idx) => {
      const x =
        padX + (idx / Math.max(values.length - 1, 1)) * (width - padX * 2);
      const y =
        height - padY - ((val - minVal) / range) * (height - padY * 2);
      return {
        x,
        y,
        month: MONTHS_6M[idx] ?? `M-${idx + 1}`,
        value: val,
      };
    });

    const pathD = points
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`
      )
      .join(' ');

    return (
      <div
        key="market-page-1"
        className="r3-modal-single-page h-full flex flex-col justify-between overflow-hidden"
      >
        {/* 1) Visual Area (~46% of body height): 6-month demand line chart with faint grid & point labels */}
        <div className="h-[46%] min-h-0 border border-[#b69246] bg-[#eee2ca] px-4 py-2.5 flex flex-col justify-between overflow-hidden">
          <div className="flex items-center justify-between shrink-0">
            <span className="font-cinzel text-[11px] tracking-[0.18em] uppercase text-[#6e5d4b]">
              Six-Month Recorded Enquiries
            </span>
            <span className="font-cinzel text-[11px] text-[#6e5d4b] tabular-nums">
              {hoveredIdx !== null && points[hoveredIdx]
                ? `${points[hoveredIdx].month}: ${points[hoveredIdx].value}`
                : '6-month inquiry log'}
            </span>
          </div>

          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full flex-1 min-h-0 overflow-visible"
            role="img"
            aria-label="6-month demand line chart"
          >
            {/* Light faint grid */}
            <line
              x1={padX}
              y1={padY}
              x2={width - padX}
              y2={padY}
              stroke="#b69246"
              strokeOpacity="0.35"
              strokeDasharray="3 3"
            />
            <line
              x1={padX}
              y1={height / 2}
              x2={width - padX}
              y2={height / 2}
              stroke="#b69246"
              strokeOpacity="0.35"
              strokeDasharray="3 3"
            />
            <line
              x1={padX}
              y1={height - padY}
              x2={width - padX}
              y2={height - padY}
              stroke="#b69246"
              strokeOpacity="0.6"
            />

            {/* Demand line (700ms draw animation) */}
            <path
              d={pathD}
              fill="none"
              stroke="#1d1610"
              strokeWidth="2.2"
              className="r3-demand-line-path"
            />

            {/* Points with value label above and month label below */}
            {points.map((pt, idx) => {
              const isActive = hoveredIdx === idx;
              return (
                <g key={pt.month}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isActive ? 6.5 : 4.2}
                    fill={isActive ? '#1d1610' : '#b69246'}
                    stroke="#1d1610"
                    strokeWidth="1.4"
                    tabIndex={0}
                    role="button"
                    aria-label={`${pt.month}: ${pt.value}`}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onFocus={() => setHoveredIdx(idx)}
                    onBlur={() => setHoveredIdx(null)}
                    className="cursor-pointer focus:outline-none"
                  />
                  <text
                    x={pt.x}
                    y={pt.y - 9}
                    textAnchor="middle"
                    fill="#1d1610"
                    fontSize="12"
                    fontFamily="Cinzel, serif"
                    fontWeight="700"
                  >
                    {pt.value}
                  </text>
                  <text
                    x={pt.x}
                    y={height - 5}
                    textAnchor="middle"
                    fill="#6e5d4b"
                    fontSize="11"
                    fontFamily="Cinzel, serif"
                    fontWeight="600"
                  >
                    {pt.month}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* 2) Slim single row of key figures: Interested buyers | Bid-ask spread | Price trend */}
        <div className="shrink-0 border-y border-[#b69246] py-2 px-3 grid grid-cols-3 gap-4 bg-[#eee2ca]">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="font-cinzel text-[11px] tracking-[0.14em] uppercase text-[#6e5d4b] shrink-0">
              Interested buyers:
            </span>
            <span className="font-cinzel text-[16px] font-bold text-[#1d1610] tabular-nums">
              {data.buyers}
            </span>
          </div>
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="font-cinzel text-[11px] tracking-[0.14em] uppercase text-[#6e5d4b] shrink-0">
              Bid-ask spread:
            </span>
            <span className="font-cinzel text-[16px] font-bold text-[#1d1610] tabular-nums">
              {data.spreadPct}%
            </span>
          </div>
          <div className="flex items-baseline justify-end gap-2 min-w-0">
            <span className="font-cinzel text-[11px] tracking-[0.14em] uppercase text-[#6e5d4b] shrink-0">
              Price trend:
            </span>
            <span className="font-garamond text-[16px] font-semibold text-[#1d1610] truncate">
              {data.trend}
            </span>
          </div>
        </div>

        {/* 3) Two short paragraphs of factual clerk analysis notes (EB Garamond 16px, 2-3 lines each) */}
        <div className="shrink-0 space-y-2 pt-1 overflow-hidden">
          <p className="font-garamond text-[16px] text-[#1d1610] leading-snug line-clamp-3">
            {data.notes[0]}
          </p>
          <p className="font-garamond text-[16px] text-[#1d1610] leading-snug line-clamp-3">
            {data.notes[1]}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      key="market-page-2"
      className="r3-modal-single-page h-full flex flex-col justify-between overflow-hidden"
    >
      <div>
        <div className="font-cinzel text-[11px] tracking-[0.18em] uppercase text-[#6e5d4b] pb-2 mb-3 border-b border-[#b69246]">
          Recent Broker &amp; Counterparty Enquiries
        </div>
        <div className="grid grid-cols-2 gap-3.5">
          {data.enquiries.map((enq, idx) => (
            <div
              key={idx}
              className="border border-[#b69246] bg-[#eee2ca] px-4 py-3 flex flex-col justify-between"
            >
              <span className="font-cinzel text-[11px] tracking-[0.15em] uppercase text-[#6e5d4b] mb-1">
                {enq.month} · {enq.qty}
              </span>
              <span className="font-garamond text-[17px] font-semibold text-[#1d1610] leading-snug">
                {enq.who}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="pt-3 border-t border-[#b69246]">
        <p className="font-garamond italic text-[15px] text-[#6e5d4b] leading-snug">
          {data.irrelevant}
        </p>
      </div>
    </div>
  );
}

/* ==========================================================================
   FOLDER 03: FINANCIAL HISTORY — SINGLE MOUNTED PAGE (1 or 2)
   ========================================================================== */
function FinancialModalContent({
  data,
  page,
}: {
  data: Investigation['financial'];
  page: 1 | 2;
}) {
  if (page === 1) {
    const maxVal = Math.max(data.annualIncome, data.annualUpkeep, 20);
    const incomeHeightPct =
      data.annualIncome === 0
        ? 4
        : Math.max(12, Math.round((data.annualIncome / maxVal) * 100));
    const upkeepHeightPct =
      data.annualUpkeep === 0
        ? 4
        : Math.max(12, Math.round((data.annualUpkeep / maxVal) * 100));

    return (
      <div
        key="financial-page-1"
        className="r3-modal-single-page h-full flex flex-col justify-between overflow-hidden"
      >
        {/* 1) Visual Area (~46% of body height): Two vertical bars (Annual income vs Annual upkeep) with exact value above each bar */}
        <div className="h-[46%] min-h-0 border border-[#b69246] bg-[#eee2ca] px-6 py-3 flex flex-col justify-between overflow-hidden">
          <div className="font-cinzel text-[11px] tracking-[0.18em] uppercase text-[#6e5d4b] shrink-0">
            Annual Ledger Comparison (Income vs. Upkeep)
          </div>

          <div className="flex-1 min-h-0 flex items-end justify-center gap-24 pt-2 pb-1">
            {/* Vertical Bar 1: Annual Income */}
            <div className="h-full flex flex-col items-center justify-end w-36">
              <span className="font-cinzel text-[15px] font-bold text-[#1d1610] tabular-nums mb-1 shrink-0">
                {formatGalleons(data.annualIncome)}
              </span>
              <div className="w-20 flex-1 min-h-0 flex items-end border-b border-[#1d1610] pb-[1px]">
                <div
                  className="w-full bg-[#b69246] border border-[#1d1610] r3-vertical-bar-fill"
                  style={{ height: `${incomeHeightPct}%` }}
                />
              </div>
              <span className="font-cinzel text-[11px] tracking-[0.14em] uppercase text-[#6e5d4b] mt-1.5 shrink-0">
                Annual Income
              </span>
            </div>

            {/* Vertical Bar 2: Annual Upkeep */}
            <div className="h-full flex flex-col items-center justify-end w-36">
              <span className="font-cinzel text-[15px] font-bold text-[#1d1610] tabular-nums mb-1 shrink-0">
                {formatGalleons(data.annualUpkeep)}
              </span>
              <div className="w-20 flex-1 min-h-0 flex items-end border-b border-[#1d1610] pb-[1px]">
                <div
                  className="w-full bg-[#6e5d4b] border border-[#1d1610] r3-vertical-bar-fill"
                  style={{ height: `${upkeepHeightPct}%` }}
                />
              </div>
              <span className="font-cinzel text-[11px] tracking-[0.14em] uppercase text-[#6e5d4b] mt-1.5 shrink-0">
                Annual Upkeep
              </span>
            </div>
          </div>
        </div>

        {/* 2) Slim single row of key figures: Operational role | Operational impact if removed */}
        <div className="shrink-0 border-y border-[#b69246] py-2 px-3 flex items-baseline justify-between gap-6 bg-[#eee2ca]">
          <div className="flex items-baseline gap-2 min-w-0 flex-1">
            <span className="font-cinzel text-[11px] tracking-[0.14em] uppercase text-[#6e5d4b] shrink-0">
              Operational role:
            </span>
            <span className="font-garamond text-[16px] font-semibold text-[#1d1610] truncate">
              {data.operationalRole}
            </span>
          </div>
          <div className="flex items-baseline gap-2 shrink-0">
            <span className="font-cinzel text-[11px] tracking-[0.14em] uppercase text-[#6e5d4b]">
              Operational impact if removed:
            </span>
            <span className="font-cinzel text-[16px] font-bold text-[#1d1610] tabular-nums">
              {formatGalleons(data.operationalImpact)}
            </span>
          </div>
        </div>

        {/* 3) Two short paragraphs of factual clerk analysis notes (EB Garamond 16px, 2-3 lines each) */}
        <div className="shrink-0 space-y-2 pt-1 overflow-hidden">
          <p className="font-garamond text-[16px] text-[#1d1610] leading-snug line-clamp-3">
            {data.notes[0]}
          </p>
          <p className="font-garamond text-[16px] text-[#1d1610] leading-snug line-clamp-3">
            {data.notes[1]}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      key="financial-page-2"
      className="r3-modal-single-page h-full flex flex-col justify-between overflow-hidden"
    >
      <div>
        <div className="font-cinzel text-[11px] tracking-[0.18em] uppercase text-[#6e5d4b] pb-2 mb-3 border-b border-[#b69246]">
          Vault Cost &amp; Maintenance Schedules
        </div>
        <div className="grid grid-cols-2 gap-3.5">
          {data.extra.map((row, idx) => (
            <div
              key={idx}
              className="border border-[#b69246] bg-[#eee2ca] px-4 py-3 flex flex-col justify-between"
            >
              <span className="font-cinzel text-[11px] tracking-[0.15em] uppercase text-[#6e5d4b] mb-1">
                {row.label}
              </span>
              <span className="font-garamond text-[17px] font-semibold text-[#1d1610] tabular-nums leading-snug">
                {row.value}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="pt-3 border-t border-[#b69246]">
        <p className="font-garamond italic text-[15px] text-[#6e5d4b] leading-snug">
          {data.irrelevant}
        </p>
      </div>
    </div>
  );
}

/* ==========================================================================
   MAIN COMPONENT: ASSET INVESTIGATION RECORD (/round-3/assets/:slug)
   ========================================================================== */
export default function AssetInvestigationRecordScreen({
  asset,
  navigate,
}: AssetInvestigationRecordScreenProps) {
  const investigation = useMemo<Investigation>(() => {
    return (
      ASSET_INVESTIGATIONS.find((item) => item.slug === asset.slug) ??
      ASSET_INVESTIGATIONS[0]
    );
  }, [asset.slug]);

  const {
    creditsRemaining,
    unsealedMap,
    notesMap,
    unsealFolder,
    updateNote,
  } = useInvestigationState();

  const [auctionState, setAuctionState] = useState(() => readAuctionState());

  useEffect(() => {
    const handleStorage = () => {
      setAuctionState(readAuctionState());
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Timestamp-based countdown
  const deadlineRef = useRef<number>(readSharedDeadline());
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() =>
    Math.max(0, Math.floor((deadlineRef.current - Date.now()) / 1000))
  );

  useEffect(() => {
    const tick = () => {
      setRemainingSeconds(
        Math.max(0, Math.floor((deadlineRef.current - Date.now()) / 1000))
      );
    };
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, []);

  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;
  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(
    seconds
  ).padStart(2, '0')}`;
  const isCriticalTime = remainingSeconds <= 120;

  // Screen exit transition state
  const [isLeaving, setIsLeaving] = useState(false);

  // Two-step unseal confirmation state
  const [confirmingFolder, setConfirmingFolder] =
    useState<InvestigationFolderId | null>(null);
  const confirmTimeoutRef = useRef<number | null>(null);

  // Unseal animation sequence state
  const [crackingFolder, setCrackingFolder] =
    useState<InvestigationFolderId | null>(null);
  const [isSequenceLocked, setIsSequenceLocked] = useState(false);
  const [creditsPulse, setCreditsPulse] = useState(false);

  // Folder Record Modal state
  const [openModalFolder, setOpenModalFolder] =
    useState<InvestigationFolderId | null>(null);
  const [modalPage, setModalPage] = useState<1 | 2>(1);
  const modalRef = useRef<HTMLDivElement | null>(null);

  // Image Magnifier Hotspot Click-to-Zoom + Solid Cream Text Modal state
  const [activeHotspotIndex, setActiveHotspotIndex] = useState<number | null>(
    null
  );
  const [zoomOrigin, setZoomOrigin] = useState<{ x: number; y: number }>({
    x: 50,
    y: 50,
  });
  const [imageZoomPhase, setImageZoomPhase] = useState<
    'idle' | 'zooming-in' | 'modal-open' | 'closing-modal' | 'zooming-out'
  >('idle');

  const sequenceTimersRef = useRef<number[]>([]);

  const clearSequenceTimers = () => {
    sequenceTimersRef.current.forEach((id) => window.clearTimeout(id));
    sequenceTimersRef.current = [];
  };

  useEffect(() => {
    return () => {
      if (confirmTimeoutRef.current) {
        window.clearTimeout(confirmTimeoutRef.current);
      }
      clearSequenceTimers();
    };
  }, []);

  // Reset modal & zoom state if asset slug changes
  useEffect(() => {
    setConfirmingFolder(null);
    setCrackingFolder(null);
    setIsSequenceLocked(false);
    setOpenModalFolder(null);
    setModalPage(1);
    setActiveHotspotIndex(null);
    setImageZoomPhase('idle');
    clearSequenceTimers();
  }, [asset.slug]);

  // Hotspot open sequence:
  // 1) Zoom image toward hotspot (scale 1 -> 1.18, 450ms ease-out)
  // 2) At 250ms whole screen dims/blurs and solid cream observation modal appears
  const handleOpenHotspot = (index: number) => {
    if (isSequenceLocked || openModalFolder) return;
    if (imageZoomPhase !== 'idle') return;
    const spot = investigation.hotspots[index];
    if (!spot) return;

    clearSequenceTimers();
    setActiveHotspotIndex(index);
    setZoomOrigin({ x: spot.x, y: spot.y });
    setImageZoomPhase('zooming-in');

    const t1 = window.setTimeout(() => {
      setImageZoomPhase('modal-open');
    }, 250);
    sequenceTimersRef.current.push(t1);
  };

  // Hotspot close sequence:
  // 1) Modal fades out (200ms)
  // 2) Image zooms back to 1.0 (350ms)
  const handleCloseHotspot = () => {
    if (imageZoomPhase !== 'modal-open' && imageZoomPhase !== 'zooming-in') {
      return;
    }
    clearSequenceTimers();
    setImageZoomPhase('closing-modal');

    const t1 = window.setTimeout(() => {
      setImageZoomPhase('zooming-out');
      const t2 = window.setTimeout(() => {
        setImageZoomPhase('idle');
        setActiveHotspotIndex(null);
      }, 350);
      sequenceTimersRef.current.push(t2);
    }, 200);
    sequenceTimersRef.current.push(t1);
  };

  // Focus trap & keyboard handling for Folder Record Modal, Hotspot Modal, and Confirm state
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (openModalFolder) {
          e.preventDefault();
          setOpenModalFolder(null);
          return;
        }
        if (
          imageZoomPhase === 'modal-open' ||
          imageZoomPhase === 'zooming-in'
        ) {
          e.preventDefault();
          handleCloseHotspot();
          return;
        }
        if (confirmingFolder) {
          setConfirmingFolder(null);
          if (confirmTimeoutRef.current) {
            window.clearTimeout(confirmTimeoutRef.current);
            confirmTimeoutRef.current = null;
          }
        }
      }

      if (openModalFolder) {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          setModalPage(2);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setModalPage(1);
        } else if (e.key === 'Tab' && modalRef.current) {
          const focusables = modalRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [tabindex="0"]'
          );
          if (focusables.length > 0) {
            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            if (e.shiftKey && document.activeElement === first) {
              e.preventDefault();
              last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first.focus();
            }
          }
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [openModalFolder, imageZoomPhase, confirmingFolder]);

  // Focus modal close button when Folder Record Modal opens
  useEffect(() => {
    if (openModalFolder && modalRef.current) {
      const closeBtn = modalRef.current.querySelector<HTMLElement>(
        '[data-modal-close="true"]'
      );
      closeBtn?.focus();
    }
  }, [openModalFolder]);

  const unsealedForLot = unsealedMap[asset.slug] || [];
  const unsealedCount = unsealedForLot.length;

  const statusLabel =
    unsealedCount === 0
      ? 'SEALED'
      : unsealedCount === 3
      ? 'FULLY UNSEALED'
      : 'PARTIALLY UNSEALED';

  const handleUnsealButtonClick = (folderId: InvestigationFolderId) => {
    if (isSequenceLocked) return;
    if (unsealedForLot.includes(folderId)) {
      setModalPage(1);
      setOpenModalFolder(folderId);
      return;
    }
    if (creditsRemaining <= 0) return;

    // Step 1: Enter 3-second confirmation state
    if (confirmingFolder !== folderId) {
      setConfirmingFolder(folderId);
      if (confirmTimeoutRef.current) {
        window.clearTimeout(confirmTimeoutRef.current);
      }
      confirmTimeoutRef.current = window.setTimeout(() => {
        setConfirmingFolder((prev) => (prev === folderId ? null : prev));
      }, 3000);
      return;
    }

    // Step 2: Confirmed! Lock repeated clicks and run sequence:
    // 1. Seal cracks apart on tile (650ms)
    // 2. Credit counter pulses (400ms) & folder marks unsealed
    // 3. Folder Record Modal opens (350ms)
    if (confirmTimeoutRef.current) {
      window.clearTimeout(confirmTimeoutRef.current);
      confirmTimeoutRef.current = null;
    }
    setConfirmingFolder(null);
    setIsSequenceLocked(true);
    setCrackingFolder(folderId);

    const tCrackDone = window.setTimeout(() => {
      const success = unsealFolder(asset.slug, folderId);
      setCrackingFolder(null);
      if (success) {
        setCreditsPulse(true);
        const tPulseDone = window.setTimeout(() => {
          setCreditsPulse(false);
          setModalPage(1);
          setOpenModalFolder(folderId);
          setIsSequenceLocked(false);
        }, 400);
        sequenceTimersRef.current.push(tPulseDone);
      } else {
        setIsSequenceLocked(false);
      }
    }, 650);

    sequenceTimersRef.current.push(tCrackDone);
  };

  const handleOpenExistingRecord = (folderId: InvestigationFolderId) => {
    if (isSequenceLocked) return;
    setModalPage(1);
    setOpenModalFolder(folderId);
  };

  // Mark for Sale / Remove from Sale (synced with r3_auction_state)
  const isAuctionSold = auctionState.status === 'sold';
  const isMarkedForSale = auctionState.selectedSlugs.includes(asset.slug);
  const isSelectionFull =
    !isMarkedForSale && auctionState.selectedSlugs.length >= MAX_AUCTION_SLOTS;

  const handleToggleSale = () => {
    if (isAuctionSold) return;
    const current = readAuctionState();
    const alreadyIn = current.selectedSlugs.includes(asset.slug);
    let nextSelected: string[];
    if (alreadyIn) {
      nextSelected = current.selectedSlugs.filter((s) => s !== asset.slug);
    } else {
      if (current.selectedSlugs.length >= MAX_AUCTION_SLOTS) return;
      nextSelected = [...current.selectedSlugs, asset.slug];
    }
    const nextState = { ...current, selectedSlugs: nextSelected };
    setAuctionState(nextState);
    writeAuctionState(nextState);
  };

  const handleReturnToCatalogue = () => {
    if (isLeaving) return;
    setIsLeaving(true);
    window.setTimeout(() => {
      navigate('/round-3/assets');
    }, 300);
  };

  const noteText = notesMap[asset.slug] ?? '';
  const handleNoteChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const raw = e.target.value;
    const lines = raw.split(/\r?\n/).slice(0, 2);
    updateNote(asset.slug, lines.join('\n').slice(0, 140));
  };

  const activeModalMeta = openModalFolder
    ? FOLDER_META_LIST.find((m) => m.id === openModalFolder) ?? null
    : null;

  const activeHotspot =
    activeHotspotIndex !== null
      ? investigation.hotspots[activeHotspotIndex] ?? null
      : null;

  const isImageZoomed =
    imageZoomPhase === 'zooming-in' ||
    imageZoomPhase === 'modal-open' ||
    imageZoomPhase === 'closing-modal';

  return (
    <div className="r3-record-scope h-screen w-screen overflow-hidden flex flex-col items-center justify-between select-none">
      {/* 1) Top Bar: 44px fixed height */}
      <header className="h-[44px] w-full shrink-0 px-6 border-b border-[#c9a45c]/30 bg-[#0e0a08] flex items-center justify-between z-20">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={handleReturnToCatalogue}
            className="font-cinzel text-[11px] tracking-[0.2em] uppercase text-[#c9a45c] hover:text-[#f1e4c3] transition-colors cursor-pointer focus:outline-none focus-visible:underline"
          >
            ← RETURN TO CATALOGUE
          </button>
          <span className="text-[#c9a45c]/35">|</span>
          <span className="font-cinzel text-[11px] tracking-[0.22em] uppercase text-[#c9a45c]/80 hidden sm:inline">
            GRINGOTTS BANKING CORPORATION · ASSET ARCHIVE
          </span>
        </div>

        <div className="flex items-center gap-6">
          {/* Shared Credit Pool Counter */}
          <div
            className={`px-3 py-0.5 border border-[#c9a45c]/50 bg-[#17110c] flex items-center gap-2 ${
              creditsPulse ? 'r3-credit-pulse' : ''
            }`}
          >
            <span className="font-cinzel text-[11px] tracking-[0.18em] uppercase text-[#c9a45c]">
              Credits
            </span>
            <span className="font-cinzel text-[13px] font-bold text-[#f1e4c3] tabular-nums">
              {creditsRemaining} / {MAX_INVESTIGATION_CREDITS}
            </span>
          </div>

          {/* Countdown */}
          <div className="flex items-center gap-2">
            <span className="font-cinzel text-[10px] tracking-[0.2em] uppercase text-[#c9a45c]/75 hidden md:inline">
              Session
            </span>
            <span
              className={`font-cinzel text-[14px] font-bold tracking-[0.14em] tabular-nums ${
                isCriticalTime
                  ? 'text-[#dc2626] animate-pulse'
                  : 'text-[#f1e4c3]'
              }`}
            >
              {formattedTime}
            </span>
          </div>
        </div>
      </header>

      {/* 2) Centered Solid Cream Parchment Dossier:
          width min(1240px, 96vw), height calc(100vh - 44px - 20px)
          CSS Grid rows: header 76px | body 1fr | bottom bar 60px */}
      <main className="flex-1 w-full min-h-0 flex items-center justify-center overflow-hidden">
        <div
          data-leaving={isLeaving ? 'true' : 'false'}
          className="r3-dossier-sheet r3-cream-double-border px-6 py-2"
        >
          {/* ROW 1: HEADER (76px) */}
          <div className="relative flex items-center justify-between border-b border-[#b69246] pr-36">
            <div className="min-w-0">
              <div className="font-cinzel text-[10px] tracking-[0.24em] uppercase text-[#6e5d4b]">
                GRINGOTTS BANKING CORPORATION
              </div>
              <div className="font-cinzel text-[clamp(16px,2vh,20px)] font-bold tracking-[0.12em] uppercase text-[#1d1610] leading-tight">
                ASSET INVESTIGATION RECORD
              </div>
              <div className="font-garamond text-[14px] text-[#6e5d4b] tabular-nums truncate">
                Ref. {investigation.ref} · Status:{' '}
                <span className="font-cinzel text-[12px] font-bold text-[#1d1610]">
                  {statusLabel}
                </span>{' '}
                · File copy — vault audit
              </div>
            </div>

            {/* Rotated Red Outlined CONFIDENTIAL Stamp */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 border-2 border-[#8b2626] px-2.5 py-0.5 text-[#8b2626] font-cinzel text-[11px] font-bold tracking-[0.26em] uppercase -rotate-6 select-none"
            >
              CONFIDENTIAL
            </div>
          </div>

          {/* ROW 2: BODY (1fr — two columns 42% / 58% with 20px gap, both min-height: 0) */}
          <div
            className="grid gap-[20px] py-3 min-h-0 overflow-hidden"
            style={{ gridTemplateColumns: 'calc(42% - 10px) calc(58% - 10px)' }}
          >
            {/* LEFT COLUMN: grid rows: image 1fr | title+description auto | flat-details strip auto */}
            <div
              className="grid gap-2.5 min-h-0 overflow-hidden"
              style={{ gridTemplateRows: 'minmax(0, 1fr) auto auto' }}
            >
              {/* Photo in a thin gold frame (fills remaining 1fr height, clipped overflow-hidden) */}
              <div
                onClick={() => {
                  if (investigation.hotspots.length > 0) {
                    handleOpenHotspot(0);
                  }
                }}
                className="relative w-full h-full min-h-0 border border-[#b69246] overflow-hidden cursor-zoom-in bg-[#eee2ca]"
              >
                <img
                  src={asset.imageUrl}
                  alt={asset.name}
                  data-zoomed={isImageZoomed ? 'true' : 'false'}
                  style={{
                    transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                  }}
                  className="r3-zoomable-image w-full h-full object-cover block"
                />

                {/* 2 to 3 Magnifier Hotspot Buttons (30px, circle lens + handle, gold stroke, dark soft backing) */}
                {investigation.hotspots.map((spot, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenHotspot(idx);
                    }}
                    style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
                    aria-label={`Inspect physical detail ${idx + 1}`}
                    className="r3-magnifier-btn absolute -translate-x-1/2 -translate-y-1/2"
                  >
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="#c9a45c"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <circle cx="11" cy="11" r="7" />
                      <line x1="21" y1="21" x2="16.65" y2="16.65" />
                    </svg>
                  </button>
                ))}
              </div>

              {/* Asset Title (Cinzel ~24px, single line, truncated) + Description (clamped to 2 lines) */}
              <div className="min-w-0 overflow-hidden">
                <h1 className="font-cinzel text-[clamp(18px,2.2vh,24px)] font-bold text-[#1d1610] tracking-[0.04em] leading-tight truncate">
                  {asset.name}
                </h1>
                <p className="font-garamond text-[clamp(14px,1.5vh,16px)] text-[#1d1610] leading-snug line-clamp-2 mt-0.5">
                  {asset.description}
                </p>
              </div>

              {/* Flat-Details Strip: Category, Tag, Vault location, Origin, Book value, Offer in a compact 3x2 grid */}
              <div className="grid grid-cols-3 gap-x-3 gap-y-1.5 pt-2 border-t border-[#b69246] overflow-hidden">
                <div className="min-w-0">
                  <span className="block font-cinzel text-[11px] tracking-[0.12em] uppercase text-[#6e5d4b] leading-none">
                    Category
                  </span>
                  <span className="font-garamond text-[15px] font-semibold text-[#1d1610] leading-tight block truncate mt-0.5">
                    {asset.category}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="block font-cinzel text-[11px] tracking-[0.12em] uppercase text-[#6e5d4b] leading-none">
                    Tag
                  </span>
                  <span className="font-cinzel text-[14px] font-bold text-[#1d1610] tabular-nums leading-tight block truncate mt-0.5">
                    {asset.tag}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="block font-cinzel text-[11px] tracking-[0.12em] uppercase text-[#6e5d4b] leading-none">
                    Vault location
                  </span>
                  <span className="font-garamond text-[15px] font-semibold text-[#1d1610] leading-tight block truncate mt-0.5">
                    {asset.vaultLocation}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="block font-cinzel text-[11px] tracking-[0.12em] uppercase text-[#6e5d4b] leading-none">
                    Origin
                  </span>
                  <span className="font-garamond text-[15px] font-semibold text-[#1d1610] leading-tight block truncate mt-0.5">
                    {asset.origin}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="block font-cinzel text-[11px] tracking-[0.12em] uppercase text-[#6e5d4b] leading-none">
                    Book value
                  </span>
                  <span className="font-cinzel text-[15px] font-bold text-[#1d1610] tabular-nums leading-tight block truncate mt-0.5">
                    {asset.bookValue}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="block font-cinzel text-[11px] tracking-[0.12em] uppercase text-[#6e5d4b] leading-none">
                    Offer
                  </span>
                  <span className="font-cinzel text-[15px] font-bold text-[#1d1610] tabular-nums leading-tight block truncate mt-0.5">
                    {asset.offer}
                  </span>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: three equal-height folder tiles, grid-template-rows: repeat(3, minmax(0, 1fr)), gap 12px */}
            <div
              className="grid gap-[12px] min-h-0 h-full overflow-hidden"
              style={{ gridTemplateRows: 'repeat(3, minmax(0, 1fr))' }}
            >
              {FOLDER_META_LIST.map((meta) => {
                const isUnsealed = unsealedForLot.includes(meta.id);
                const isConfirming = confirmingFolder === meta.id;
                const isCracking = crackingFolder === meta.id;
                const noCredits = creditsRemaining <= 0;

                return (
                  <div
                    key={meta.id}
                    className="border border-[#b69246] bg-[#eee2ca] px-4 py-2.5 flex items-center justify-between gap-4 min-h-0 overflow-hidden"
                  >
                    {/* Left: Wax Seal + Number, Title, and One-Line Teaser */}
                    <div className="flex items-center gap-3.5 min-w-0">
                      {isCracking ? (
                        <CrackingWaxSealSvg />
                      ) : isUnsealed ? (
                        <BrokenWaxSealSvg />
                      ) : (
                        <IntactWaxSealSvg />
                      )}

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-cinzel text-[12px] font-bold tracking-[0.16em] text-[#6e5d4b] tabular-nums">
                            {meta.number}
                          </span>
                          <span className="text-[#b69246]">·</span>
                          <h2 className="font-cinzel text-[clamp(14px,1.7vh,17px)] font-bold tracking-[0.08em] uppercase text-[#1d1610] truncate">
                            {meta.title}
                          </h2>
                          {isUnsealed && (
                            <span className="font-cinzel text-[10px] tracking-[0.16em] uppercase px-1.5 py-0.5 border border-[#b69246] bg-[#f4ebd9] text-[#6e5d4b] font-bold">
                              UNSEALED
                            </span>
                          )}
                        </div>

                        <p className="font-garamond italic text-[clamp(14px,1.5vh,16px)] text-[#6e5d4b] mt-0.5 truncate">
                          {isUnsealed ? 'Records on file.' : meta.teaser}
                        </p>
                      </div>
                    </div>

                    {/* Right: State Button */}
                    <div className="shrink-0 flex items-center">
                      {isUnsealed ? (
                        <button
                          type="button"
                          disabled={isSequenceLocked}
                          onClick={() => handleOpenExistingRecord(meta.id)}
                          className="px-3.5 py-1.5 font-cinzel text-[11px] font-bold tracking-[0.15em] uppercase border border-[#1d1610] bg-[#f4ebd9] text-[#1d1610] hover:bg-[#e5d6b8] transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#1d1610]"
                        >
                          OPEN RECORD
                        </button>
                      ) : (
                        <div className="flex flex-col items-end">
                          <button
                            type="button"
                            disabled={noCredits || isSequenceLocked}
                            onClick={() => handleUnsealButtonClick(meta.id)}
                            className={`px-3.5 py-1.5 font-cinzel text-[11px] font-bold tracking-[0.14em] uppercase border transition-colors ${
                              noCredits
                                ? 'border-[#b69246] bg-[#f4ebd9] text-[#6e5d4b] opacity-60 cursor-not-allowed'
                                : isConfirming
                                ? 'border-[#6b2323] bg-[#6b2323] text-[#f4ebd9] cursor-pointer'
                                : 'border-[#b69246] bg-[#f4ebd9] text-[#1d1610] hover:bg-[#e5d6b8] cursor-pointer'
                            }`}
                          >
                            {isConfirming
                              ? 'CONFIRM −1 CREDIT'
                              : 'UNSEAL (−1 CREDIT)'}
                          </button>
                          {noCredits && (
                            <span className="font-garamond italic text-[13px] text-[#6e5d4b] mt-0.5">
                              No credits remaining
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ROW 3: BOTTOM BAR (60px) */}
          <div className="flex items-center justify-between gap-4 border-t border-[#b69246]">
            {/* Left: My notes (single row, 140 chars, 2 lines max) */}
            <div className="flex-1 flex items-center gap-3 min-w-0">
              <label
                htmlFor="dossier-lot-notes"
                className="font-cinzel text-[11px] font-bold tracking-[0.15em] uppercase text-[#6e5d4b] shrink-0"
              >
                My notes
                <span className="block font-garamond italic font-normal text-[13px] tracking-normal text-[#6e5d4b] tabular-nums">
                  {noteText.length}/140
                </span>
              </label>
              <textarea
                id="dossier-lot-notes"
                rows={2}
                maxLength={140}
                value={noteText}
                onChange={handleNoteChange}
                placeholder="Write analytical notes for this lot..."
                className="flex-1 h-[42px] resize-none bg-[#eee2ca] border border-[#b69246] px-2.5 py-1 font-garamond text-[15px] text-[#1d1610] placeholder-[#6e5d4b] leading-tight focus:outline-none focus:border-[#1d1610]"
              />
            </div>

            {/* Right: RETURN TO CATALOGUE and MARK FOR SALE */}
            <div className="shrink-0 flex items-center gap-3">
              <button
                type="button"
                onClick={handleReturnToCatalogue}
                className="px-3.5 py-2 border border-[#b69246] bg-[#eee2ca] hover:bg-[#e5d6b8] font-cinzel text-[11px] font-bold tracking-[0.15em] uppercase text-[#1d1610] transition-colors cursor-pointer"
              >
                RETURN TO CATALOGUE
              </button>

              {isAuctionSold ? (
                <div className="px-3.5 py-2 border border-[#b69246] bg-[#eee2ca] font-cinzel text-[11px] font-bold tracking-[0.15em] uppercase text-[#6e5d4b]">
                  {isMarkedForSale ? 'LOT SOLD (LOCKED)' : 'AUCTION CLOSED'}
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isSelectionFull}
                  onClick={handleToggleSale}
                  className={`px-3.5 py-2 font-cinzel text-[11px] font-bold tracking-[0.15em] uppercase border transition-colors ${
                    isMarkedForSale
                      ? 'border-[#10b981] bg-[#1f4d38] text-[#f4ebd9] hover:bg-[#183d2c] cursor-pointer'
                      : isSelectionFull
                      ? 'border-[#b69246] bg-[#eee2ca] text-[#6e5d4b] opacity-60 cursor-not-allowed'
                      : 'border-[#1d1610] bg-[#1d1610] text-[#f4ebd9] hover:bg-[#33271d] cursor-pointer'
                  }`}
                >
                  {isMarkedForSale
                    ? 'REMOVE FROM SALE'
                    : isSelectionFull
                    ? 'SALE LIMIT (5/5)'
                    : 'MARK FOR SALE'}
                </button>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* ====================================================================
          3) MAGNIFIER HOTSPOT MODAL (Solid Cream #f4ebd9, thin gold double border,
             max-width 440px, padding 24px, ONLY "OBSERVATION", sentence, "CLOSE")
          ==================================================================== */}
      {(imageZoomPhase === 'modal-open' ||
        imageZoomPhase === 'closing-modal') &&
        activeHotspot && (
          <div
            onClick={handleCloseHotspot}
            role="dialog"
            aria-modal="true"
            aria-label="Observation"
            data-state={imageZoomPhase === 'closing-modal' ? 'closing' : 'open'}
            className="r3-hotspot-modal-backdrop fixed inset-0 z-40 flex items-center justify-center p-4 cursor-pointer"
          >
            <div
              onClick={handleCloseHotspot}
              data-state={
                imageZoomPhase === 'closing-modal' ? 'closing' : 'open'
              }
              className="r3-hotspot-modal-card r3-cream-double-border text-center cursor-pointer"
            >
              <div className="font-cinzel text-[11px] font-bold tracking-[0.22em] uppercase text-[#6e5d4b] mb-2">
                OBSERVATION
              </div>
              <p className="font-garamond text-[18px] text-[#1d1610] leading-relaxed my-2">
                {activeHotspot.text}
              </p>
              <div className="mt-4 pt-2 border-t border-[#b69246]">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCloseHotspot();
                  }}
                  className="font-cinzel text-[11px] font-bold tracking-[0.22em] uppercase text-[#6e5d4b] hover:text-[#1d1610] cursor-pointer"
                >
                  CLOSE
                </button>
              </div>
            </div>
          </div>
        )}

      {/* ====================================================================
          4) FOLDER RECORD MODAL (Solid Cream #f4ebd9, thin gold double border,
             width min(980px, 92vw), height min(580px, 88vh),
             grid rows: header 60px | body 1fr | pager 48px,
             conditional single-page rendering)
          ==================================================================== */}
      {openModalFolder && activeModalMeta && (
        <div
          onClick={() => setOpenModalFolder(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="r3-folder-modal-title"
          className="r3-record-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            ref={modalRef}
            onClick={(e) => e.stopPropagation()}
            className="r3-record-modal-panel r3-cream-double-border px-7 py-2"
          >
            {/* Modal Row 1: Header (60px) */}
            <div className="flex items-center justify-between border-b border-[#b69246]">
              <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                  <span className="font-cinzel text-[13px] font-bold tracking-[0.18em] text-[#6e5d4b] tabular-nums">
                    {activeModalMeta.number}
                  </span>
                  <span className="text-[#b69246]">·</span>
                  <h2
                    id="r3-folder-modal-title"
                    className="font-cinzel text-[18px] font-bold tracking-[0.1em] uppercase text-[#1d1610] truncate"
                  >
                    {activeModalMeta.title}
                  </h2>
                </div>
                <div className="font-garamond text-[14px] text-[#6e5d4b] tabular-nums">
                  Ref. {investigation.ref}-{activeModalMeta.refSuffix}
                </div>
              </div>

              <button
                type="button"
                data-modal-close="true"
                onClick={() => setOpenModalFolder(null)}
                aria-label="Close modal"
                className="w-8 h-8 border border-[#b69246] bg-[#eee2ca] hover:bg-[#e5d6b8] flex items-center justify-center font-cinzel text-[13px] font-bold text-[#1d1610] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1d1610]"
              >
                X
              </button>
            </div>

            {/* Modal Row 2: Body (1fr, min-height: 0, overflow: hidden — ONLY current page mounted) */}
            <div className="py-3 min-h-0 overflow-hidden">
              {openModalFolder === 'ownership' && (
                <OwnershipModalContent
                  data={investigation.ownership}
                  page={modalPage}
                />
              )}
              {openModalFolder === 'market' && (
                <MarketModalContent
                  data={investigation.market}
                  page={modalPage}
                />
              )}
              {openModalFolder === 'financial' && (
                <FinancialModalContent
                  data={investigation.financial}
                  page={modalPage}
                />
              )}
            </div>

            {/* Modal Row 3: Pager (48px) */}
            <div className="flex items-center justify-between border-t border-[#b69246]">
              <button
                type="button"
                disabled={modalPage === 1}
                onClick={() => setModalPage(1)}
                className={`px-3.5 py-1 font-cinzel text-[11px] font-bold tracking-[0.16em] uppercase border transition-colors ${
                  modalPage === 1
                    ? 'border-[#b69246] bg-[#f4ebd9] text-[#6e5d4b] opacity-50 cursor-not-allowed'
                    : 'border-[#b69246] bg-[#eee2ca] text-[#1d1610] hover:bg-[#e5d6b8] cursor-pointer'
                }`}
              >
                Previous
              </button>

              <span className="font-cinzel text-[13px] font-bold tracking-[0.18em] text-[#1d1610] tabular-nums">
                {modalPage} / 2
              </span>

              <button
                type="button"
                disabled={modalPage === 2}
                onClick={() => setModalPage(2)}
                className={`px-3.5 py-1 font-cinzel text-[11px] font-bold tracking-[0.16em] uppercase border transition-colors ${
                  modalPage === 2
                    ? 'border-[#b69246] bg-[#f4ebd9] text-[#6e5d4b] opacity-50 cursor-not-allowed'
                    : 'border-[#b69246] bg-[#eee2ca] text-[#1d1610] hover:bg-[#e5d6b8] cursor-pointer'
                }`}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
