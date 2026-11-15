/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  ASSETS,
  BORROWERS,
  IMAGES,
  type AssetRecord,
  type BorrowerRecord,
} from './constants';
import DashboardRedesignScreen from './components/DashboardRedesign';
import BorrowersDeskScreen from './components/BorrowersDeskScreen';
import BorrowerEpisodeScreen from './components/BorrowerEpisodeScreen';
import AuctionHallScreen from './components/AuctionHallScreen';
import AssetInvestigationRecordScreen from './components/AssetInvestigationRecordScreen';
import FinalTreasuryStatementScreen from './components/FinalTreasuryStatementScreen';
import { AUCTION_LOTS, getAssetRecordBySlug } from './data/auctionLots';

interface AssetInvestigationState {
  creditsRemaining: number;
  unsealedClues: [boolean, boolean, boolean];
}

interface BorrowerSelectionState {
  selectedResponseIndex: number | null;
  selectedQuestionIndices: number[];
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() => {
    const current = window.location.pathname;
    if (!current || current === '/' || !current.startsWith('/round-3')) {
      return '/round-3/dashboard';
    }
    return current;
  });

  // Per-asset investigation state (separate 4 credits per individual asset record across all 10 lots)
  const [assetStates, setAssetStates] = useState<Record<string, AssetInvestigationState>>(() => {
    const initial: Record<string, AssetInvestigationState> = {};
    for (const asset of ASSETS) {
      initial[asset.slug] = {
        creditsRemaining: 4,
        unsealedClues: [false, false, false],
      };
    }
    for (const lot of AUCTION_LOTS) {
      if (!initial[lot.slug]) {
        initial[lot.slug] = {
          creditsRemaining: 4,
          unsealedClues: [false, false, false],
        };
      }
    }
    return initial;
  });

  // Per-borrower visual selection state (static display with visual selection state only)
  const [borrowerSelections, setBorrowerSelections] = useState<
    Record<string, BorrowerSelectionState>
  >(() => {
    const initial: Record<string, BorrowerSelectionState> = {};
    for (const borrower of BORROWERS) {
      initial[borrower.slug] = {
        selectedResponseIndex: null,
        selectedQuestionIndices: [],
      };
    }
    return initial;
  });

  useEffect(() => {
    if (window.location.pathname === '/' || !window.location.pathname.startsWith('/round-3')) {
      window.history.replaceState({}, '', '/round-3/dashboard');
    }
    const handlePopState = () => {
      const next = window.location.pathname;
      setPathname(!next || next === '/' ? '/round-3/dashboard' : next);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = (to: string) => {
    if (to !== window.location.pathname) {
      window.history.pushState({}, '', to);
    }
    setPathname(to);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleUnsealRecord = (slug: string) => {
    setAssetStates((prev) => {
      const current = prev[slug] ?? {
        creditsRemaining: 4,
        unsealedClues: [false, false, false],
      };
      if (current.creditsRemaining <= 0) {
        return prev;
      }
      const nextUnsealed: [boolean, boolean, boolean] = [...current.unsealedClues] as [
        boolean,
        boolean,
        boolean,
      ];
      const firstSealedIdx = nextUnsealed.findIndex((u) => !u);
      if (firstSealedIdx !== -1) {
        nextUnsealed[firstSealedIdx] = true;
      }
      return {
        ...prev,
        [slug]: {
          creditsRemaining: Math.max(0, current.creditsRemaining - 1),
          unsealedClues: nextUnsealed,
        },
      };
    });
  };

  const handleSelectBorrowerResponse = (slug: string, idx: number) => {
    setBorrowerSelections((prev) => {
      const current = prev[slug] ?? { selectedResponseIndex: null, selectedQuestionIndices: [] };
      return {
        ...prev,
        [slug]: {
          ...current,
          selectedResponseIndex: current.selectedResponseIndex === idx ? null : idx,
        },
      };
    });
  };

  const handleSelectBorrowerQuestion = (slug: string, idx: number) => {
    setBorrowerSelections((prev) => {
      const current = prev[slug] ?? { selectedResponseIndex: null, selectedQuestionIndices: [] };
      const exists = current.selectedQuestionIndices.includes(idx);
      const nextIndices = exists
        ? current.selectedQuestionIndices.filter((i) => i !== idx)
        : [...current.selectedQuestionIndices, idx];
      return {
        ...prev,
        [slug]: {
          ...current,
          selectedQuestionIndices: nextIndices,
        },
      };
    });
  };

  // Route matching
  if (pathname === '/round-3/final') {
    return <FinalTreasuryStatementScreen navigate={navigate} />;
  }

  if (pathname === '/round-3/borrowers') {
    return <BorrowersListScreen navigate={navigate} />;
  }

  if (pathname.startsWith('/round-3/borrowers/')) {
    const slug = pathname.replace('/round-3/borrowers/', '').split('/')[0];
    return <BorrowerNegotiationScreen slug={slug} navigate={navigate} />;
  }

  if (pathname === '/round-3/assets') {
    return <AssetsStationScreen navigate={navigate} />;
  }

  if (pathname.startsWith('/round-3/assets/')) {
    const remainder = pathname.replace('/round-3/assets/', '');
    const parts = remainder.split('/');
    const slug = parts[0];
    const isDecisionRoute = parts[1] === 'decision';
    const asset = getAssetRecordBySlug(slug);

    if (isDecisionRoute) {
      return <AssetDecisionPlaceholderScreen asset={asset} navigate={navigate} />;
    }

    return <AssetInvestigationRecordScreen asset={asset} navigate={navigate} />;
  }

  return <DashboardScreen navigate={navigate} />;
}

/* ==========================================================================
   SCREEN 1: /round-3/dashboard (Scoped Redesign)
   ========================================================================== */
function DashboardScreen({ navigate }: { navigate: (to: string) => void }) {
  return <DashboardRedesignScreen navigate={navigate} />;
}

/* ==========================================================================
   SCREEN 2: /round-3/borrowers — "Letters on the Goblin's Desk" (Scoped Redesign)
   ========================================================================== */
function BorrowersListScreen({ navigate }: { navigate: (to: string) => void }) {
  return <BorrowersDeskScreen navigate={navigate} />;
}

/* ==========================================================================
   SCREEN 3: /round-3/borrowers/:slug — Interactive Story Episode (Scoped Redesign)
   ========================================================================== */
function BorrowerNegotiationScreen({
  slug,
  navigate,
}: {
  slug: string;
  navigate: (to: string) => void;
}) {
  return <BorrowerEpisodeScreen slug={slug} navigate={navigate} />;
}

/* ==========================================================================
   SCREEN 4: /round-3/assets — "The Auction Hall: Lots on Display" (Scoped Redesign)
   ========================================================================== */
function AssetsStationScreen({ navigate }: { navigate: (to: string) => void }) {
  return <AuctionHallScreen navigate={navigate} />;
}

/* ==========================================================================
   SCREEN 5: /round-3/assets/:slug — "ASSET INVESTIGATION RECORD" (Scoped Redesign)
   Rendered via AssetInvestigationRecordScreen imported from ./components/AssetInvestigationRecordScreen
   ========================================================================== */

/* ==========================================================================
   PLACEHOLDER ROUTE: /round-3/assets/:slug/decision
   ========================================================================== */
function AssetDecisionPlaceholderScreen({
  asset,
  navigate,
}: {
  asset: AssetRecord;
  navigate: (to: string) => void;
}) {
  return (
    <div className="min-h-screen bg-[#0e0b08] text-[#efe5d4] px-8 py-6">
      <div className="max-w-[665px] border border-[#c8a253]/40 bg-[#15100b] p-6 space-y-4">
        <div className="text-[10px] font-semibold tracking-[0.18em] uppercase text-[#c8a253]">
          GRINGOTTS ASSET DISPOSAL DIVISION · {asset.numberLabel}
        </div>
        <h1 className="font-cinzel text-xl font-bold tracking-[0.1em] uppercase text-[#f5ebd8]">
          Decision screen placeholder
        </h1>
        <p className="text-xs text-[#b9ab96]">
          Liquidation decision route for <span className="text-[#e4c274]">{asset.name}</span>.
        </p>
        <div className="flex items-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate(`/round-3/assets/${asset.slug}`)}
            className="px-4 py-2 border border-[#c8a253]/50 bg-[#1c150e] hover:bg-[#271d13] text-[11px] font-cinzel font-bold tracking-[0.14em] uppercase text-[#d8b467] transition cursor-pointer"
          >
            ← BACK TO INVESTIGATION RECORD
          </button>
          <button
            type="button"
            onClick={() => navigate('/round-3/assets')}
            className="px-4 py-2 border border-[#e0bc6b] bg-gradient-to-b from-[#d4ae5c] to-[#b38938] text-[#140e07] text-[11px] font-cinzel font-bold tracking-[0.14em] uppercase hover:brightness-110 transition cursor-pointer"
          >
            BACK TO ASSET CATALOGUE
          </button>
        </div>
      </div>
    </div>
  );
}
