import React, { useState, useEffect } from 'react';
import {
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  Columns,
  Search,
  ArrowLeft,
  ArrowRight,
  Network,
  FileCheck2,
} from 'lucide-react';
import {
  BorrowerDocument,
  BorrowerScenario,
  DOSSIER_TAB_ORDER,
  DossierTabName,
  DocumentFieldItem,
} from '../data/scenarioData';
import { BorrowerWorkspaceState } from '../types/gameState';
import { playDocumentMove } from '../lib/soundEffects';

interface DossierScreenProps {
  borrower: BorrowerScenario;
  borrowerState: BorrowerWorkspaceState;
  activeTab: DossierTabName;
  onSelectTab: (tab: DossierTabName) => void;
  onMarkTabOpened: (tab: DossierTabName) => void;
  onTogglePinDoc: (docId: string) => void;
  onSetLeftCardCollapsed: (collapsed: boolean) => void;
  onOpenMap: () => void;
  onOpenDecisionSlip: () => void;
  soundEnabled: boolean;
}

/**
 * Normalizes field labels into a canonical comparison key so hovering a field in
 * Compare Two Documents highlights the corresponding field in the second document
 * without judging whether they match or conflict.
 */
function getFieldComparisonGroup(label: string): string | null {
  const l = label.toLowerCase();
  if (l.includes('income') || l.includes('revenue') || l.includes('receipts')) return 'income';
  if (l.includes('expense') || l.includes('operating') || l.includes('outflow')) return 'expenses';
  if (l.includes('debt')) return 'debt';
  if (l.includes('account') || l.includes('routing') || l.includes('beneficiary')) return 'account';
  if (l.includes('supplier') || l.includes('counterparty') || l.includes('entity')) return 'supplier';
  if (l.includes('collateral') || l.includes('appraised') || l.includes('pledged') || l.includes('lien'))
    return 'collateral';
  if (l.includes('requested') || l.includes('facility') || l.includes('invoice')) return 'amount';
  return null;
}

/**
 * Converts ALL-CAPS or Title Case labels into clean sentence case
 * (preserving acronyms like G, ID, Ref) as required by Rule 7.
 */
function toSentenceCaseLabel(label: string): string {
  if (!label) return label;
  const trimmed = label.trim();
  const words = trimmed.split(' ');
  return words
    .map((word, idx) => {
      if (/^(I|II|III|IV|G|ID|LTV|PD|LGD|FCF|AC|ORG|CTR|BNK|FIN|COL|ARC|PET)$/.test(word)) {
        return word;
      }
      if (idx === 0) {
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      }
      return word.toLowerCase();
    })
    .join(' ');
}

/**
 * Renders a single bevelled 3D SVG Gold Coin (full or half coin).
 */
const BevelledGoldCoinSvg: React.FC<{
  isHalf?: boolean;
  animateDrop: boolean;
  delayMs: number;
}> = ({ isHalf = false, animateDrop, delayMs }) => {
  return (
    <svg
      viewBox="0 0 68 14"
      className={`w-16 h-3.5 shrink-0 block overflow-visible ${
        animateDrop ? 'animate-dossier-coin-drop' : ''
      }`}
      style={animateDrop ? { animationDelay: `${delayMs}ms` } : undefined}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="coinRimGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#9A7228" />
          <stop offset="24%" stopColor="#DFB953" />
          <stop offset="48%" stopColor="#FFF0B8" />
          <stop offset="72%" stopColor="#D4AF37" />
          <stop offset="100%" stopColor="#85601E" />
        </linearGradient>
        <linearGradient id="coinTopGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#B88E35" />
          <stop offset="45%" stopColor="#F5DC84" />
          <stop offset="55%" stopColor="#FFF6CE" />
          <stop offset="100%" stopColor="#A67D2B" />
        </linearGradient>
        <clipPath id="halfCoinClip">
          <rect x="0" y="0" width="36" height="14" />
        </clipPath>
      </defs>
      <g clipPath={isHalf ? 'url(#halfCoinClip)' : undefined}>
        {/* Coin Bevel Cylinder Side */}
        <path
          d="M 4 5 L 4 9.5 A 30 4 0 0 0 64 9.5 L 64 5 Z"
          fill="url(#coinRimGrad)"
          stroke="#6E4E16"
          strokeWidth="0.7"
        />
        {/* Coin Top Face */}
        <ellipse
          cx="34"
          cy="5"
          rx="30"
          ry="4"
          fill="url(#coinTopGrad)"
          stroke="#7A5824"
          strokeWidth="0.75"
        />
        {/* Inner Bevel Ring & Shine */}
        <ellipse
          cx="34"
          cy="5"
          rx="24"
          ry="2.6"
          fill="none"
          stroke="#FFF7D6"
          strokeWidth="0.6"
          opacity="0.8"
        />
        {/* Vertical Reeding Marks */}
        <line x1="16" y1="6.8" x2="16" y2="11.2" stroke="#6E4E16" strokeWidth="0.6" opacity="0.55" />
        <line x1="25" y1="7.8" x2="25" y2="12.2" stroke="#6E4E16" strokeWidth="0.6" opacity="0.55" />
        <line x1="34" y1="8.2" x2="34" y2="12.6" stroke="#FFF6CE" strokeWidth="0.8" opacity="0.8" />
        <line x1="43" y1="7.8" x2="43" y2="12.2" stroke="#6E4E16" strokeWidth="0.6" opacity="0.55" />
        <line x1="52" y1="6.8" x2="52" y2="11.2" stroke="#6E4E16" strokeWidth="0.6" opacity="0.55" />
      </g>
    </svg>
  );
};

// Track which borrowers have already played their one-time coin drop in this session
const coinDropPlayedForBorrower = new Set<string>();

export const DossierScreen: React.FC<DossierScreenProps> = ({
  borrower,
  borrowerState,
  activeTab,
  onSelectTab,
  onMarkTabOpened,
  onTogglePinDoc,
  onSetLeftCardCollapsed,
  onOpenMap,
  onOpenDecisionSlip,
  soundEnabled,
}) => {
  const [compareMode, setCompareMode] = useState(false);
  const [compareTab, setCompareTab] = useState<DossierTabName>('Bank Statement');
  const [lensActive, setLensActive] = useState(false);
  const [hoveredStack, setHoveredStack] = useState<'expenses' | 'debt' | 'remaining' | null>(null);
  const [hoveredCompareGroup, setHoveredCompareGroup] = useState<string | null>(null);
  const [hoveredMonthRow, setHoveredMonthRow] = useState<string | null>(null);
  const [previousTabHistory, setPreviousTabHistory] = useState<DossierTabName[]>([]);

  // Examination Lens hover/focus and click/Enter pin state
  const [hoveredFinePrintId, setHoveredFinePrintId] = useState<string | null>(null);
  const [pinnedFinePrintIds, setPinnedFinePrintIds] = useState<string[]>([]);

  // One-time coin drop animation per borrower
  const [shouldAnimateCoins, setShouldAnimateCoins] = useState<boolean>(
    () => !coinDropPlayedForBorrower.has(borrower.id)
  );

  useEffect(() => {
    if (!coinDropPlayedForBorrower.has(borrower.id)) {
      const timer = window.setTimeout(() => {
        coinDropPlayedForBorrower.add(borrower.id);
        setShouldAnimateCoins(false);
      }, 650);
      return () => window.clearTimeout(timer);
    }
  }, [borrower.id]);

  const handleToggleLens = () => {
    if (lensActive) {
      setHoveredFinePrintId(null);
      setPinnedFinePrintIds([]);
    }
    setLensActive(!lensActive);
  };

  const leftCollapsed = Boolean(borrowerState.leftCardCollapsed);

  const primaryDoc =
    borrower.documents.find((d) => d.tab === activeTab) ?? borrower.documents[0];
  const secondaryDoc =
    borrower.documents.find((d) => d.tab === compareTab) ?? borrower.documents[4];

  const {
    requestedLoan,
    monthlyIncome,
    monthlyExpenses,
    existingDebt,
    remainingIncome,
    creditScore,
    collateralValue,
  } = borrower.declaredPetition;

  // Coin stack scaling rule (Addition 5):
  // Cap each coin stack at 12 coins; if any of the 3 values would exceed 12 coins at 2 G/coin (> 24 G),
  // switch the key to "1 coin = 4 G" for that borrower.
  const maxStackGalleons = Math.max(monthlyExpenses, existingDebt, remainingIncome);
  const coinValueG = maxStackGalleons > 24 ? 4 : 2;

  const computeCoinStack = (amountG: number): { fullCoins: number; hasHalfCoin: boolean } => {
    const rawFull = Math.floor(amountG / coinValueG);
    const remainder = amountG % coinValueG;
    if (rawFull >= 12) {
      return { fullCoins: 12, hasHalfCoin: false };
    }
    return {
      fullCoins: rawFull,
      hasHalfCoin: remainder > 0,
    };
  };

  const expensesStack = computeCoinStack(monthlyExpenses);
  const debtStack = computeCoinStack(existingDebt);
  const remainingStack = computeCoinStack(remainingIncome);

  // Balance scale tilt based purely on raw Galleons (Requested Loan vs Collateral Value)
  const scaleTiltDeg = Math.max(
    -9,
    Math.min(9, ((collateralValue - requestedLoan) / Math.max(1, requestedLoan)) * 11)
  );

  // Credit score needle angle (-75deg at 500 to +75deg at 850)
  const clampedScore = Math.max(500, Math.min(850, creditScore));
  const scoreAngleDeg = -75 + ((clampedScore - 500) / 350) * 150;

  const handleCrossRefClick = (targetTab: DossierTabName) => {
    if (soundEnabled) playDocumentMove();
    setPreviousTabHistory((prev) => [...prev, activeTab]);
    onSelectTab(targetTab);
  };

  const handleBackFromCrossRef = () => {
    if (previousTabHistory.length === 0) return;
    if (soundEnabled) playDocumentMove();
    const lastTab = previousTabHistory[previousTabHistory.length - 1];
    setPreviousTabHistory((prev) => prev.slice(0, -1));
    onSelectTab(lastTab);
  };

  const handleToggleCompare = () => {
    const nextCompare = !compareMode;
    setCompareMode(nextCompare);
    if (nextCompare) {
      // Addition 2: Auto-collapse left card when Compare Two Documents starts
      onSetLeftCardCollapsed(true);
      // Addition 6: Count the compared document in "Documents opened"
      onMarkTabOpened(compareTab);
    }
  };

  const handleSelectCompareTab = (nextTab: DossierTabName) => {
    setCompareTab(nextTab);
    onMarkTabOpened(nextTab);
  };

  const togglePinFinePrint = (clauseId: string) => {
    setPinnedFinePrintIds((prev) =>
      prev.includes(clauseId) ? prev.filter((id) => id !== clauseId) : [...prev, clauseId]
    );
  };

  /**
   * Renders an inline clickable Ref: link in #7A5824, always underlined (Addition 4).
   */
  const renderRefLink = (refCode?: string, linkedTab?: DossierTabName) => {
    if (!refCode || !linkedTab) return null;
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          handleCrossRefClick(linkedTab);
        }}
        className="ml-2 inline-flex items-center font-mono text-[14px] font-semibold text-[#7A5824] underline decoration-[#7A5824] decoration-1 underline-offset-4 hover:-translate-y-0.5 transition-transform duration-150 cursor-pointer"
        title={`Open referenced document: ${linkedTab}`}
      >
        Ref: {refCode}
      </button>
    );
  };

  /**
   * Wraps any document clause/field so when Examination Lens is ON:
   * - Clauses with lensFinePrint show a subtle dotted underline
   * - Hovering or Tab-focusing reveals its fine-print note in a small tooltip beside it
   * - Clicking or pressing Enter pins the note open until clicked/pressed again
   */
  const renderClauseWithLens = (
    field: DocumentFieldItem,
    panePrefix: string,
    content: React.ReactNode
  ) => {
    const clauseKey = `${panePrefix}-${field.id}`;
    const hasFinePrint = Boolean(field.lensFinePrint);
    const isLensInteractive = lensActive && hasFinePrint;
    const isPinned = pinnedFinePrintIds.includes(clauseKey);
    const isTooltipVisible =
      isLensInteractive && (hoveredFinePrintId === clauseKey || isPinned);

    const compareGroup = getFieldComparisonGroup(field.label);
    const isCompareHighlighted =
      compareMode && compareGroup !== null && hoveredCompareGroup === compareGroup;

    return (
      <div
        key={clauseKey}
        tabIndex={isLensInteractive ? 0 : undefined}
        role={isLensInteractive ? 'button' : undefined}
        aria-expanded={isLensInteractive ? isTooltipVisible : undefined}
        onMouseEnter={() => {
          if (isLensInteractive) setHoveredFinePrintId(clauseKey);
          if (compareMode && compareGroup) setHoveredCompareGroup(compareGroup);
        }}
        onMouseLeave={() => {
          if (isLensInteractive) setHoveredFinePrintId(null);
          if (compareMode) setHoveredCompareGroup(null);
        }}
        onFocus={() => {
          if (isLensInteractive) setHoveredFinePrintId(clauseKey);
        }}
        onBlur={() => {
          if (isLensInteractive) setHoveredFinePrintId(null);
        }}
        onClick={() => {
          if (isLensInteractive) togglePinFinePrint(clauseKey);
        }}
        onKeyDown={(e) => {
          if (isLensInteractive && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            togglePinFinePrint(clauseKey);
          }
        }}
        className={`relative py-2.5 transition-colors rounded-xs focus:outline-none focus:ring-2 focus:ring-[#7A5824] ${
          isCompareHighlighted ? 'bg-[#D9C69E]/60 px-2 -mx-2' : ''
        } ${isLensInteractive ? 'cursor-pointer' : ''}`}
      >
        <div
          className={
            isLensInteractive
              ? 'border-b border-dotted border-[#5A4634] pb-0.5'
              : undefined
          }
        >
          {content}
        </div>

        {/* Floating Tooltip next to the clause when Examination Lens is active */}
        {isTooltipVisible && field.lensFinePrint && (
          <div
            onClick={(e) => {
              e.stopPropagation();
              togglePinFinePrint(clauseKey);
            }}
            className="mt-1.5 md:mt-0 md:absolute md:right-2 md:top-1/2 md:-translate-y-1/2 md:max-w-[360px] z-30 rounded bg-[#F8F2E4] text-[#1B1612] px-3.5 py-2 text-[13.5px] leading-snug shadow-[0_6px_20px_rgba(27,22,18,0.28)] border border-[#B08D4A]"
          >
            <div className="flex items-center justify-between gap-3 mb-0.5 text-[12px] font-mono text-[#5A4634]">
              <span>Clerical fine-print note</span>
              <span>{isPinned ? 'Pinned (click or Enter to unpin)' : 'Click or Enter to pin'}</span>
            </div>
            <p className="font-serif text-[#1B1612]">{field.lensFinePrint}</p>
          </div>
        )}
      </div>
    );
  };

  /**
   * Renders the full-page bright parchment paper (#EADFC4) with dark ink (#1B1612),
   * 15-16px body text, letterhead, full document content, and inline top-right tool buttons.
   */
  const renderParchmentDocument = (doc: BorrowerDocument, isComparisonPane = false) => {
    const paneKey = isComparisonPane ? `compare-${doc.id}` : `main-${doc.id}`;
    const isPinned = borrowerState.pinnedDocIds.includes(doc.id);
    const isPetition = doc.tab === 'Loan Petition';

    return (
      <article
        key={paneKey}
        className="flex-1 flex flex-col h-full rounded-b-md rounded-tr-md dossier-parchment-hero overflow-hidden relative animate-dossier-doc-fade"
      >
        {/* Top Header of the Parchment Sheet: Formal Letterhead + Top-Right Paper Tool Buttons */}
        <div className="px-7 pt-5 pb-3.5 border-b border-[#1B1612]/15 flex items-start justify-between gap-4 shrink-0">
          <div>
            <div className="text-[13px] font-mono text-[#5A4634] tracking-wide">
              {borrower.enterpriseName} · {doc.issuer}
            </div>
            <h1 className="font-display text-xl font-bold text-[#1B1612] tracking-wide mt-0.5 uppercase">
              {doc.title}
            </h1>
            <div className="text-[13.5px] font-mono text-[#433528] mt-0.5">
              Document reference: <strong className="text-[#1B1612]">{doc.referenceNumber}</strong> · Filed {doc.date} · Vault {borrower.vaultRef}
            </div>
          </div>

          {/* Top-Right Corner of the Paper: Small Icon Buttons with Labels */}
          <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
            {!isComparisonPane && previousTabHistory.length > 0 && (
              <button
                type="button"
                onClick={handleBackFromCrossRef}
                className="px-2.5 py-1.5 rounded bg-[#DFCFAF] hover:bg-[#D4C19B] text-[#1B1612] text-[13px] font-medium flex items-center gap-1.5 shadow-xs hover:-translate-y-0.5 transition-transform duration-150 cursor-pointer"
                title={`Return to ${previousTabHistory[previousTabHistory.length - 1]}`}
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#7A5824]" />
                <span>Back</span>
              </button>
            )}

            {isComparisonPane && (
              <select
                value={compareTab}
                onChange={(e) => handleSelectCompareTab(e.target.value as DossierTabName)}
                className="px-2.5 py-1.5 rounded bg-[#F6EFE0] border border-[#8C6D3F]/60 text-[13px] font-medium text-[#1B1612] focus:outline-none"
                aria-label="Select second document to compare"
              >
                {DOSSIER_TAB_ORDER.map((tabName) => (
                  <option key={tabName} value={tabName}>
                    {tabName}
                  </option>
                ))}
              </select>
            )}

            {/* 1. Pin to Evidence Tray */}
            <button
              type="button"
              onClick={() => {
                if (soundEnabled) playDocumentMove();
                onTogglePinDoc(doc.id);
              }}
              className={`px-2.5 py-1.5 rounded text-[13px] font-medium flex items-center gap-1.5 shadow-xs hover:-translate-y-0.5 transition-transform duration-150 cursor-pointer ${
                isPinned
                  ? 'bg-[#2A1D17] text-[#F4EFE6]'
                  : 'bg-[#DFCFAF] hover:bg-[#D4C19B] text-[#1B1612]'
              }`}
              title="Pin this document to the borrower's Evidence Tray"
            >
              <Pin className={`w-3.5 h-3.5 ${isPinned ? 'fill-current text-[#D4AF37]' : 'text-[#7A5824]'}`} />
              <span>{isPinned ? 'Pinned' : 'Pin to Evidence Tray'}</span>
            </button>

            {/* 2. Compare Two Documents (shown on primary paper header) */}
            {!isComparisonPane && (
              <button
                type="button"
                onClick={handleToggleCompare}
                className={`px-2.5 py-1.5 rounded text-[13px] font-medium flex items-center gap-1.5 shadow-xs hover:-translate-y-0.5 transition-transform duration-150 cursor-pointer ${
                  compareMode
                    ? 'bg-[#2A1D17] text-[#F4EFE6]'
                    : 'bg-[#DFCFAF] hover:bg-[#D4C19B] text-[#1B1612]'
                }`}
                title="Compare two documents side by side"
              >
                <Columns className={`w-3.5 h-3.5 ${compareMode ? 'text-[#D4AF37]' : 'text-[#7A5824]'}`} />
                <span>Compare Two Documents</span>
              </button>
            )}

            {/* 3. Examination Lens (shown on primary paper header) */}
            {!isComparisonPane && (
              <button
                type="button"
                onClick={handleToggleLens}
                className={`px-2.5 py-1.5 rounded text-[13px] font-medium flex items-center gap-1.5 shadow-xs hover:-translate-y-0.5 transition-transform duration-150 cursor-pointer ${
                  lensActive
                    ? 'bg-[#2A1D17] text-[#F4EFE6]'
                    : 'bg-[#DFCFAF] hover:bg-[#D4C19B] text-[#1B1612]'
                }`}
                title="Toggle Examination Lens to inspect fine-print notes via hover, click, or Tab/Enter"
              >
                <Search className={`w-3.5 h-3.5 ${lensActive ? 'text-[#D4AF37]' : 'text-[#7A5824]'}`} />
                <span>Examination Lens</span>
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Full-Page Document Body on Light #EADFC4 Parchment */}
        <div className="flex-1 overflow-y-auto px-7 py-5 space-y-4 text-[#1B1612] text-[15.5px] leading-relaxed">
          {/* Document Preamble / Intro Paragraph */}
          <p className="font-serif text-[16px] text-[#1B1612] leading-relaxed">
            {doc.introText}
          </p>

          {/* Special Structured Layout for Loan Petition (Requirement 1) */}
          {isPetition && doc.fields.length >= 5 ? (
            <div className="space-y-4 pt-1">
              {/* Requested Facility & Purpose */}
              <div className="space-y-1 divide-y divide-[#1B1612]/12">
                {doc.fields.slice(0, 2).map((field) =>
                  renderClauseWithLens(
                    field,
                    paneKey,
                    <div className="flex flex-wrap items-baseline justify-between gap-4">
                      <span className="text-[14px] font-semibold text-[#433528]">
                        {toSentenceCaseLabel(field.label)}
                      </span>
                      <div className="font-serif text-[16px] font-semibold text-[#1B1612] text-right">
                        {field.value}
                        {renderRefLink(field.refCode, field.linkedTab)}
                      </div>
                    </div>
                  )
                )}
              </div>

              {/* Clean Table of Declared Monthly Figures (Income, Operating Expenses, Existing Debt Service) */}
              {renderClauseWithLens(
                doc.fields[2],
                paneKey,
                <div className="my-1">
                  <div className="flex items-baseline justify-between mb-2">
                    <span className="text-[14px] font-semibold text-[#433528]">
                      Declared monthly figures
                    </span>
                    <div>
                      {renderRefLink(doc.fields[2].refCode, doc.fields[2].linkedTab)}
                    </div>
                  </div>
                  <table className="w-full text-left border-collapse text-[15px]">
                    <thead>
                      <tr className="border-b border-[#1B1612]/25 text-[13.5px] text-[#433528]">
                        <th className="py-2 pr-4 font-semibold">Declared monthly item</th>
                        <th className="py-2 pl-4 text-right font-semibold">Petition figure</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1B1612]/10 font-serif">
                      <tr>
                        <td className="py-2 pr-4 text-[#1B1612]">Declared monthly income</td>
                        <td className="py-2 pl-4 text-right font-mono text-[16px] font-bold text-[#1B1612]">
                          {borrower.declaredPetition.monthlyIncome} G / month
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-4 text-[#1B1612]">Declared operating expenses</td>
                        <td className="py-2 pl-4 text-right font-mono text-[16px] font-bold text-[#1B1612]">
                          {borrower.declaredPetition.monthlyExpenses} G / month
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-4 text-[#1B1612]">Existing monthly debt service</td>
                        <td className="py-2 pl-4 text-right font-mono text-[16px] font-bold text-[#1B1612]">
                          {borrower.declaredPetition.existingDebt} G / month
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {/* Pledged Collateral & Disbursement Beneficiary */}
              <div className="space-y-1 divide-y divide-[#1B1612]/12">
                {doc.fields.slice(3).map((field) =>
                  renderClauseWithLens(
                    field,
                    paneKey,
                    <div className="flex flex-wrap items-baseline justify-between gap-4">
                      <span className="text-[14px] font-semibold text-[#433528]">
                        {toSentenceCaseLabel(field.label)}
                      </span>
                      <div className="font-serif text-[16px] font-semibold text-[#1B1612] text-right">
                        {field.value}
                        {renderRefLink(field.refCode, field.linkedTab)}
                      </div>
                    </div>
                  )
                )}
              </div>
            </div>
          ) : (
            /* Full Document Content for Supplier Contract, Financial Statement, Collateral Register, Bank Statement, Historical Extract, and Monthly Records */
            doc.fields.length > 0 && (
              <div className="divide-y divide-[#1B1612]/12 border-t border-[#1B1612]/15">
                {doc.fields.map((field) =>
                  renderClauseWithLens(
                    field,
                    paneKey,
                    <div className="flex flex-wrap items-baseline justify-between gap-6">
                      <span className="text-[14px] font-semibold text-[#433528]">
                        {toSentenceCaseLabel(field.label)}
                      </span>
                      <div className="font-serif text-[16px] font-semibold text-[#1B1612] text-right max-w-2xl">
                        <span>{field.value}</span>
                        {renderRefLink(field.refCode, field.linkedTab)}
                      </div>
                    </div>
                  )
                )}
              </div>
            )
          )}

          {/* Monthly Records Table (No averages, no totals, no commentary) */}
          {doc.monthlyRows && doc.monthlyRows.length > 0 && (
            <div className="pt-1">
              <table className="w-full text-left border-collapse text-[15px]">
                <thead>
                  <tr className="border-b-2 border-[#1B1612]/25 text-[13.5px] text-[#433528]">
                    <th className="py-2 px-3 font-semibold">Month</th>
                    <th className="py-2 px-3 text-right font-semibold">Cash in</th>
                    <th className="py-2 px-3 text-right font-semibold">Cash out</th>
                    <th className="py-2 px-3 text-right font-semibold">Debt payments</th>
                    <th className="py-2 px-3 text-right font-semibold">Closing balance</th>
                    <th className="py-2 px-3 w-32 font-semibold">Ledger bar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1B1612]/12 font-mono text-[15px]">
                  {doc.monthlyRows.map((row) => {
                    const isRowHovered = hoveredMonthRow === row.month;
                    const maxCash = Math.max(
                      ...doc.monthlyRows!.map((r) => Math.max(r.cashIn, r.closingBalance, 1))
                    );
                    const inWidth = Math.round((row.cashIn / maxCash) * 100);
                    const outWidth = Math.round(
                      ((row.cashOut + row.debtPayments) / maxCash) * 100
                    );

                    return (
                      <tr
                        key={row.month}
                        onMouseEnter={() => setHoveredMonthRow(row.month)}
                        onMouseLeave={() => setHoveredMonthRow(null)}
                        className={`transition-colors ${
                          isRowHovered ? 'bg-[#D9C69E]/55 font-bold' : ''
                        }`}
                      >
                        <td className="py-2 px-3 text-[#1B1612]">{row.month}</td>
                        <td className="py-2 px-3 text-right text-[#1B1612]">{row.cashIn} G</td>
                        <td className="py-2 px-3 text-right text-[#433528]">{row.cashOut} G</td>
                        <td className="py-2 px-3 text-right text-[#433528]">
                          {row.debtPayments} G
                        </td>
                        <td className="py-2 px-3 text-right font-bold text-[#1B1612]">
                          {row.closingBalance} G
                        </td>
                        <td className="py-2 px-3">
                          <div className="space-y-1">
                            <div
                              className="h-2 rounded-xs bg-[#8C6D3F]"
                              style={{ width: `${Math.min(100, inWidth)}%` }}
                              title={`Cash in: ${row.cashIn} G`}
                            />
                            <div
                              className="h-2 rounded-xs bg-[#5A4634]/60"
                              style={{ width: `${Math.min(100, outWidth)}%` }}
                              title={`Outflows: ${row.cashOut + row.debtPayments} G`}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Attested Signature & Small Stamp at the bottom of the paper */}
          <div className="pt-4 mt-4 border-t border-[#1B1612]/20 flex items-end justify-between gap-4">
            <div>
              <span className="text-[13px] text-[#5A4634] block">Attested signature</span>
              <span className="font-signature text-[20px] font-semibold text-[#1B1612]">
                {doc.signature}
              </span>
            </div>

            <div className="px-3.5 py-1 rounded border-2 border-[#7A5824] text-[#433528] font-mono text-[12px] font-bold tracking-wider uppercase rotate-[-1.5deg]">
              {doc.sealText}
            </div>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="h-[calc(100vh-56px)] w-full overflow-hidden flex flex-col justify-between px-5 py-3 select-none">
      {/* Main Split Workspace */}
      <div className="flex-1 flex gap-4 min-h-0 overflow-hidden">
        {/* ====================================================================
            LEFT PANEL: Single Ivory Marble Card (#F3EEE2) with NO inner boxes
            ==================================================================== */}
        {leftCollapsed ? (
          <div className="w-11 shrink-0 rounded-md dossier-marble-card flex flex-col items-center py-3 justify-between">
            <button
              type="button"
              onClick={() => onSetLeftCardCollapsed(false)}
              className="p-1.5 rounded bg-[#E5DEC9] hover:bg-[#D8CEB4] text-[#1B1612] hover:-translate-y-0.5 transition-transform duration-150 cursor-pointer"
              title="Expand Declared in petition card"
              aria-label="Expand Declared in petition card"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
            <div
              className="font-display text-[13px] font-bold tracking-wider text-[#1B1612] whitespace-nowrap"
              style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
            >
              Declared in petition · {requestedLoan} G
            </div>
            <div />
          </div>
        ) : (
          <aside className="w-[31%] min-w-[330px] max-w-[410px] shrink-0 rounded-md dossier-marble-card px-5 py-4 flex flex-col justify-between overflow-hidden">
            {/* Top Header: Small Title "Declared in petition" + Collapse Button + Requested Amount */}
            <div>
              <div className="flex items-center justify-between">
                <h2 className="font-display text-[14px] font-bold uppercase tracking-wider text-[#433528]">
                  Declared in petition
                </h2>
                <button
                  type="button"
                  onClick={() => onSetLeftCardCollapsed(true)}
                  className="p-1.5 rounded hover:bg-[#E2DAC7] text-[#433528] hover:text-[#1B1612] transition-colors cursor-pointer"
                  title="Collapse panel"
                  aria-label="Collapse Declared in petition card"
                >
                  <PanelLeftClose className="w-4 h-4" />
                </button>
              </div>

              {/* 1. Requested Amount as a Large Number */}
              <div className="mt-1 flex items-baseline justify-between border-b border-[#1B1612]/12 pb-3">
                <span className="text-[14px] font-medium text-[#433528]">
                  Requested amount
                </span>
                <span className="font-mono text-[28px] font-bold text-[#1B1612] leading-none">
                  {requestedLoan} G
                </span>
              </div>
            </div>

            {/* 2. Three Side-by-Side Stacks of Real SVG Gold Coins (Expenses, Existing Debt, Remaining) */}
            <div className="my-auto py-2 border-b border-[#1B1612]/12">
              <div className="flex items-baseline justify-between mb-2">
                <span className="text-[13.5px] font-semibold text-[#1B1612]">
                  Declared monthly income ({monthlyIncome} G)
                </span>
                <span className="text-[13px] font-mono font-semibold text-[#5A4634]">
                  1 coin = {coinValueG} G
                </span>
              </div>

              {/* Three Coin Stack Columns */}
              <div className="grid grid-cols-3 gap-3 items-end pt-1">
                {(
                  [
                    {
                      id: 'expenses' as const,
                      label: 'Expenses',
                      amount: monthlyExpenses,
                      stack: expensesStack,
                    },
                    {
                      id: 'debt' as const,
                      label: 'Existing Debt',
                      amount: existingDebt,
                      stack: debtStack,
                    },
                    {
                      id: 'remaining' as const,
                      label: 'Remaining',
                      amount: remainingIncome,
                      stack: remainingStack,
                    },
                  ]
                ).map((col) => {
                  const isHovered = hoveredStack === col.id;
                  const coinsArray = Array.from({ length: col.stack.fullCoins });

                  return (
                    <div
                      key={col.id}
                      onMouseEnter={() => setHoveredStack(col.id)}
                      onMouseLeave={() => setHoveredStack(null)}
                      className="flex flex-col items-center text-center relative group"
                      title={`${col.label}: ${col.amount} G`}
                    >
                      {/* Hover Pill showing exact Galleon amount */}
                      {isHovered && (
                        <div className=" -top-7 absolute px-2 py-0.5 rounded bg-[#1B1612] text-[#F3EEE2] font-mono text-[12px] font-bold shadow whitespace-nowrap z-20">
                          {col.label}: {col.amount} G
                        </div>
                      )}

                      {/* Stack of Bevelled SVG Gold Coins (fixed height area so all 3 align cleanly) */}
                      <div className="h-[138px] flex flex-col justify-end items-center w-full pb-1">
                        {col.stack.hasHalfCoin && (
                          <div className="-mb-1.5 z-10">
                            <BevelledGoldCoinSvg
                              isHalf
                              animateDrop={shouldAnimateCoins}
                              delayMs={col.stack.fullCoins * 22}
                            />
                          </div>
                        )}
                        {coinsArray.map((_, idx) => {
                          const reverseIdx = col.stack.fullCoins - 1 - idx;
                          return (
                            <div
                              key={idx}
                              className={idx === 0 ? '' : '-mt-1.5'}
                              style={{ zIndex: col.stack.fullCoins - idx }}
                            >
                              <BevelledGoldCoinSvg
                                animateDrop={shouldAnimateCoins}
                                delayMs={reverseIdx * 22}
                              />
                            </div>
                          );
                        })}
                      </div>

                      {/* Large Number Under Each Stack (>= 20px) + Sentence-case Label */}
                      <div className="font-mono text-[22px] font-bold text-[#1B1612] leading-tight mt-1">
                        {col.amount} G
                      </div>
                      <div className="text-[13px] font-medium text-[#433528] leading-snug">
                        {col.label}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 3. Bottom Row: Larger Credit Score Dial & Collateral Balance Scale (No Overlapping Labels) */}
            <div className="grid grid-cols-2 gap-4 items-end pt-2">
              {/* Larger Credit Score Dial */}
              <div className="flex flex-col items-center text-center">
                <div className="text-[13.5px] font-semibold text-[#433528] mb-1">
                  Credit score
                </div>

                <svg viewBox="0 0 140 82" className="w-36 h-20 overflow-visible">
                  {/* Outer Brass Arc */}
                  <path
                    d="M 14 72 A 56 56 0 0 1 126 72"
                    fill="none"
                    stroke="#C5A871"
                    strokeWidth="9"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 14 72 A 56 56 0 0 1 126 72"
                    fill="none"
                    stroke="#7A5824"
                    strokeWidth="2"
                    strokeDasharray="4 6"
                  />
                  {/* Scale Ticks */}
                  <text x="8" y="81" fontSize="10" fill="#5A4634" fontFamily="JetBrains Mono">
                    500
                  </text>
                  <text x="114" y="81" fontSize="10" fill="#5A4634" fontFamily="JetBrains Mono">
                    850
                  </text>
                  {/* Needle */}
                  <g transform={`translate(70, 70) rotate(${scoreAngleDeg})`}>
                    <polygon points="-2.5,0 0,-50 2.5,0" fill="#1B1612" />
                  </g>
                  <circle cx="70" cy="70" r="5.5" fill="#7A5824" stroke="#1B1612" strokeWidth="1.5" />
                </svg>

                <div className="font-mono text-[24px] font-bold text-[#1B1612] leading-none mt-0.5">
                  {creditScore}
                </div>
              </div>

              {/* Larger Balance Scale with Labels and Amounts Outside the Beam */}
              <div className="flex flex-col items-center text-center">
                <div className="text-[13.5px] font-semibold text-[#433528] mb-1">
                  Loan vs collateral
                </div>

                {/* SVG Two-Pan Brass Balance Scale (No text inside beam or pans) */}
                <svg viewBox="0 0 150 82" className="w-36 h-20 overflow-visible">
                  {/* Pillar & Base */}
                  <line x1="75" y1="16" x2="75" y2="74" stroke="#7A5824" strokeWidth="4" />
                  <path d="M 52 76 L 98 76 L 92 71 L 58 71 Z" fill="#7A5824" />
                  {/* Tilted Beam & Pans */}
                  <g transform={`translate(75, 22) rotate(${scaleTiltDeg})`}>
                    <line x1="-50" y1="0" x2="50" y2="0" stroke="#1B1612" strokeWidth="3" strokeLinecap="round" />
                    {/* Left Pan Hanger */}
                    <line x1="-48" y1="0" x2="-56" y2="26" stroke="#7A5824" strokeWidth="1.3" />
                    <line x1="-48" y1="0" x2="-40" y2="26" stroke="#7A5824" strokeWidth="1.3" />
                    <path d="M -60 26 Q -48 33 -36 26 Z" fill="#B08D4A" stroke="#1B1612" strokeWidth="1.2" />
                    {/* Right Pan Hanger */}
                    <line x1="48" y1="0" x2="40" y2="26" stroke="#7A5824" strokeWidth="1.3" />
                    <line x1="48" y1="0" x2="56" y2="26" stroke="#7A5824" strokeWidth="1.3" />
                    <path d="M 36 26 Q 48 33 60 26 Z" fill="#D4AF37" stroke="#1B1612" strokeWidth="1.2" />
                  </g>
                  <circle cx="75" cy="22" r="4" fill="#D4AF37" stroke="#1B1612" strokeWidth="1.5" />
                </svg>

                {/* Labels and >=20px Amounts Placed Cleanly Outside the Beam */}
                <div className="w-full flex items-baseline justify-between px-1 mt-0.5">
                  <div className="text-left">
                    <div className="font-mono text-[20px] font-bold text-[#1B1612] leading-none">
                      {requestedLoan} G
                    </div>
                    <div className="text-[13px] text-[#433528] mt-0.5">Loan</div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-[20px] font-bold text-[#1B1612] leading-none">
                      {collateralValue} G
                    </div>
                    <div className="text-[13px] text-[#433528] mt-0.5">Collateral</div>
                  </div>
                </div>
              </div>
            </div>
          </aside>
        )}

        {/* ====================================================================
            RIGHT PANEL: Folder Index Tabs Directly on Top of the Bright Parchment Paper
            ==================================================================== */}
        <section className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
          {/* Seven Folder Tabs Sitting Directly on Top of the Paper */}
          <div className="grid grid-cols-7 items-end gap-1 shrink-0 pr-1">
            {DOSSIER_TAB_ORDER.map((tabName) => {
              const isSelected = activeTab === tabName;
              const tabDoc = borrower.documents.find((d) => d.tab === tabName);
              const isTabPinned = tabDoc
                ? borrowerState.pinnedDocIds.includes(tabDoc.id)
                : false;

              return (
                <button
                  key={tabName}
                  type="button"
                  onClick={() => {
                    if (soundEnabled) playDocumentMove();
                    onSelectTab(tabName);
                  }}
                  className={`min-w-0 min-h-11 px-1.5 py-1.5 rounded-t-md text-[10px] xl:text-[11px] 2xl:text-[12px] leading-tight text-center font-medium transition-transform duration-150 flex items-center justify-center gap-1 cursor-pointer ${
                    isSelected
                      ? 'bg-[#EADFC4] text-[#1B1612] font-bold shadow-[0_-2px_8px_rgba(0,0,0,0.25)] z-10'
                      : 'bg-[#C9BA9B] hover:bg-[#D8C9AA] text-[#2A211B] hover:-translate-y-0.5'
                  }`}
                >
                  <span className="min-w-0 whitespace-normal text-balance">{tabName}</span>
                  {isTabPinned && (
                    <Pin className="w-3.5 h-3.5 text-[#7A5824] fill-current shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Document Viewport (Single Hero Paper or Side-by-Side Comparison) */}
          <div className="flex-1 flex gap-3 min-h-0 overflow-hidden">
            {renderParchmentDocument(primaryDoc, false)}
            {compareMode && renderParchmentDocument(secondaryDoc, true)}
          </div>
        </section>
      </div>

      {/* BOTTOM BAR: Both Clearly Active Buttons (No long instruction text) */}
      <div className="pt-2.5 flex items-center justify-end gap-3 shrink-0">
        {/* Secondary Active Button: Brass Outline with Light Text */}
        <button
          type="button"
          onClick={() => {
            if (soundEnabled) playDocumentMove();
            onOpenMap();
          }}
          className="px-5 py-2 rounded bg-[#2A1D17] hover:bg-[#38271F] border-2 border-[#D4AF37] text-[#F4EFE6] font-display text-[13px] uppercase tracking-wider font-semibold flex items-center gap-2 shadow-md hover:-translate-y-0.5 transition-transform duration-150 cursor-pointer"
        >
          <Network className="w-4 h-4 text-[#D4AF37]" />
          <span>View Connections</span>
          <ArrowRight className="w-4 h-4 text-[#D4AF37]" />
        </button>

        {/* Primary Active Button: Polished Gold Fill */}
        <button
          type="button"
          onClick={() => {
            if (soundEnabled) playDocumentMove();
            onOpenDecisionSlip();
          }}
          className="btn-gold-primary px-5 py-2 rounded font-display text-[13px] uppercase tracking-wider font-bold flex items-center gap-2 shadow-lg hover:-translate-y-0.5 transition-transform duration-150 cursor-pointer"
        >
          <FileCheck2 className="w-4 h-4" />
          <span>Open Decision Slip</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
