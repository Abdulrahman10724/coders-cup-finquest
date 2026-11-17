import React, { useState, useEffect, useRef } from 'react';
import {
  Pin,
  Columns,
  Search,
  ChevronDown,
  X,
} from 'lucide-react';
import {
  BorrowerDocument,
  BorrowerScenario,
  DossierTabName,
  DocumentFieldItem,
} from '../data/contracts';
import { BorrowerWorkspaceState } from '../types/gameState';
import { playDocumentMove } from '../lib/soundEffects';
import { getBorrowerStory } from '../lib/borrowerStories';
import { fieldsWithCreditStanding } from '../lib/creditStanding';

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

type DossierTabGroup = 'claimed' | 'bank_records';

const CLAIMED_TABS: DossierTabName[] = [
  'Loan Petition',
  'Supplier Contract',
  'Financial Statement',
  'Collateral Register',
];

const BANK_RECORDS_TABS: DossierTabName[] = [
  'Bank Statement',
  'Historical Transaction Extract',
  'Monthly Records',
];

function getGroupForTab(tab: DossierTabName): DossierTabGroup {
  return CLAIMED_TABS.includes(tab) ? 'claimed' : 'bank_records';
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

export const DossierScreen: React.FC<DossierScreenProps> = ({
  borrower,
  borrowerState,
  activeTab,
  onSelectTab,
  onMarkTabOpened,
  onTogglePinDoc,
  onSetLeftCardCollapsed,
  soundEnabled,
}) => {
  const activeGroup = getGroupForTab(activeTab);
  const [lastClaimedTab, setLastClaimedTab] = useState<DossierTabName>(() =>
    CLAIMED_TABS.includes(activeTab) ? activeTab : 'Loan Petition'
  );
  const [lastBankRecordsTab, setLastBankRecordsTab] = useState<DossierTabName>(() =>
    BANK_RECORDS_TABS.includes(activeTab) ? activeTab : 'Bank Statement'
  );

  const [compareMode, setCompareMode] = useState(false);
  const [compareTab, setCompareTab] = useState<DossierTabName>('Bank Statement');
  const [compareDropdownOpen, setCompareDropdownOpen] = useState(false);
  const [lensActive, setLensActive] = useState(false);
  const [hoveredCompareGroup, setHoveredCompareGroup] = useState<string | null>(null);
  const [hoveredMonthRow, setHoveredMonthRow] = useState<string | null>(null);

  // Examination Lens hover/focus and click/Enter pin state
  const [hoveredFinePrintId, setHoveredFinePrintId] = useState<string | null>(null);
  const [pinnedFinePrintIds, setPinnedFinePrintIds] = useState<string[]>([]);

  const compareDropdownRef = useRef<HTMLDivElement>(null);

  // If the user switches the left activeTab to the same document currently open on the right in Compare mode,
  // ensure compareTab points to a distinct document if needed when Compare is freshly toggled
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        compareDropdownRef.current &&
        !compareDropdownRef.current.contains(e.target as Node)
      ) {
        setCompareDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && compareDropdownOpen) {
        setCompareDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [compareDropdownOpen]);

  const primaryDoc =
    borrower.documents.find((d) => d.tab === activeTab) ?? borrower.documents[0];
  const secondaryDoc =
    borrower.documents.find((d) => d.tab === compareTab) ?? borrower.documents[4];

  /**
   * Switching between [ CLAIMED | Bank Records ] groups in the tab bar.
   */
  const handleSwitchGroup = (nextGroup: DossierTabGroup) => {
    if (nextGroup === activeGroup) return;
    if (soundEnabled) playDocumentMove();
    const targetTab = nextGroup === 'claimed' ? lastClaimedTab : lastBankRecordsTab;
    onSelectTab(targetTab);
  };

  const handleToggleLens = () => {
    const next = !lensActive;
    setLensActive(next);
    if (!next) {
      setHoveredFinePrintId(null);
      setPinnedFinePrintIds([]);
    }
  };

  /**
   * Every "Ref:" link in every document (same group or other group) opens Compare mode:
   * - Current document stays as the LEFT document (never switches group or activeTab)
   * - Linked document opens as the RIGHT document (replaces RIGHT document if Compare is already open)
   * - If the linked target is the same as the LEFT document (activeTab), do nothing
   * - Linked document counts as opened in openedTabs
   */
  const handleRefLinkClick = (targetTab: DossierTabName) => {
    if (targetTab === activeTab) {
      return;
    }
    if (soundEnabled) playDocumentMove();
    setCompareTab(targetTab);
    setCompareMode(true);
    onSetLeftCardCollapsed(true);
    setCompareDropdownOpen(false);
    onMarkTabOpened(targetTab);
  };

  const handleToggleCompare = () => {
    const nextCompare = !compareMode;
    if (soundEnabled) playDocumentMove();
    if (nextCompare) {
      const validRightTab: DossierTabName =
        compareTab !== activeTab
          ? compareTab
          : activeTab === 'Bank Statement'
            ? 'Loan Petition'
            : 'Bank Statement';
      setCompareTab(validRightTab);
      setCompareMode(true);
      onSetLeftCardCollapsed(true);
      onMarkTabOpened(validRightTab);
    } else {
      setCompareMode(false);
      onSetLeftCardCollapsed(false);
      setCompareDropdownOpen(false);
    }
  };

  const handleCloseCompare = () => {
    if (soundEnabled) playDocumentMove();
    setCompareMode(false);
    onSetLeftCardCollapsed(false);
    setCompareDropdownOpen(false);
  };

  const handleSelectCompareTab = (nextTab: DossierTabName) => {
    if (nextTab === activeTab) return;
    if (soundEnabled) playDocumentMove();
    setCompareTab(nextTab);
    setCompareDropdownOpen(false);
    onMarkTabOpened(nextTab);
  };

  const togglePinFinePrint = (clauseId: string) => {
    setPinnedFinePrintIds((prev) =>
      prev.includes(clauseId) ? prev.filter((id) => id !== clauseId) : [...prev, clauseId]
    );
  };

  /**
   * Renders a smaller, lighter, non-bold clickable Ref: link with small underline on hover
   * and tooltip "Open in Compare".
   */
  const renderRefLink = (refCode?: string, linkedTab?: DossierTabName) => {
    if (!refCode || !linkedTab) return null;
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          handleRefLinkClick(linkedTab);
        }}
        className="ml-2 inline-flex items-center font-mono text-[13px] font-normal text-[#7A5824]/85 hover:text-[#1B1612] no-underline hover:underline decoration-[#7A5824] decoration-1 underline-offset-2 transition-opacity duration-150 cursor-pointer"
        title="Open in Compare"
        aria-label={`Ref: ${refCode} — Open in Compare`}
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
        className={`relative py-3.5 transition-opacity duration-150 rounded-xs focus:outline-none focus:ring-2 focus:ring-[#7A5824] ${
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
   * Renders a single tab button with an open-status dot (filled gold = opened, hollow = not opened).
   */
  const renderTabButton = (tabName: DossierTabName) => {
    const isSelected = activeTab === tabName;
    const isOpened = borrowerState.openedTabs.includes(tabName);
    const tabDoc = borrower.documents.find((d) => d.tab === tabName);
    const isTabPinned = tabDoc ? borrowerState.pinnedDocIds.includes(tabDoc.id) : false;

    return (
      <button
        key={tabName}
        type="button"
        onClick={() => {
          if (soundEnabled) playDocumentMove();
          if (getGroupForTab(tabName) === 'claimed') {
            setLastClaimedTab(tabName);
          } else {
            setLastBankRecordsTab(tabName);
          }
          onSelectTab(tabName);
        }}
        className={`px-3.5 py-2 rounded-t-md text-[13.5px] font-medium transition-transform duration-150 flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap ${
          isSelected
            ? 'bg-[#EADFC4] text-[#1B1612] font-bold shadow-[0_-2px_8px_rgba(0,0,0,0.25)] z-10'
            : 'bg-[#C9BA9B] hover:bg-[#D8C9AA] text-[#2A211B] hover:-translate-y-0.5'
        }`}
        title={`${tabName} (${isOpened ? 'Opened' : 'Not opened yet'})`}
      >
        <span
          aria-label={isOpened ? 'Opened' : 'Not opened'}
          className={`w-2 h-2 rounded-full shrink-0 ${
            isOpened
              ? 'bg-[#D4AF37] border border-[#7A5824]'
              : 'bg-transparent border border-[#5A4634]/80'
          }`}
        />
        <span>{tabName}</span>
        {isTabPinned && (
          <Pin className="w-3 h-3 text-[#7A5824] fill-current shrink-0" />
        )}
      </button>
    );
  };

  /**
   * Renders the grouped "Compare with:" dropdown menu with CLAIMED and Bank Records headings,
   * marking the active LEFT document as "Current" (dimmed and not selectable).
   */
  const renderCompareSelector = () => {
    const renderGroupOptions = (groupLabel: string, tabs: DossierTabName[]) => (
      <div key={groupLabel} className="py-1">
        <div className="px-3 py-1 text-[10.5px] font-mono uppercase tracking-[0.14em] text-[#5A4634] font-semibold select-none">
          {groupLabel}
        </div>
        {tabs.map((tabName) => {
          const isLeftCurrent = tabName === activeTab;
          const isRightSelected = tabName === compareTab;
          const isOpened = borrowerState.openedTabs.includes(tabName);

          return (
            <button
              key={tabName}
              type="button"
              role="menuitem"
              disabled={isLeftCurrent}
              aria-disabled={isLeftCurrent}
              onClick={() => handleSelectCompareTab(tabName)}
              className={`w-full px-3 py-1.5 text-left text-[13px] flex items-center justify-between gap-3 transition-opacity duration-150 ${
                isLeftCurrent
                  ? 'opacity-45 cursor-not-allowed text-[#5A4634]'
                  : isRightSelected
                    ? 'bg-[#DFCFAF] text-[#1B1612] font-semibold cursor-pointer'
                    : 'text-[#1B1612] hover:bg-[#E8DEC4] cursor-pointer'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span
                  aria-hidden="true"
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isOpened
                      ? 'bg-[#D4AF37] border border-[#7A5824]'
                      : 'bg-transparent border border-[#5A4634]/80'
                  }`}
                />
                <span className="truncate">{tabName}</span>
              </span>
              {isLeftCurrent && (
                <span className="text-[11px] font-mono text-[#5A4634] shrink-0">
                  Current
                </span>
              )}
            </button>
          );
        })}
      </div>
    );

    return (
      <div className="relative" ref={compareDropdownRef}>
        <div className="flex items-center gap-1.5">
          <span className="text-[12px] font-mono text-[#433528] whitespace-nowrap">
            Compare with:
          </span>
          <button
            type="button"
            onClick={() => setCompareDropdownOpen((prev) => !prev)}
            aria-label="Compare with document selector"
            aria-haspopup="menu"
            aria-expanded={compareDropdownOpen}
            className="px-2.5 py-1 rounded bg-[#F6EFE0] hover:bg-[#EDE2CA] border border-[#8C6D3F]/60 text-[13px] font-medium text-[#1B1612] flex items-center gap-1.5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7A5824]"
          >
            <span className="truncate max-w-[180px]">{compareTab}</span>
            <ChevronDown className="w-3.5 h-3.5 text-[#7A5824] shrink-0" />
          </button>
        </div>

        {compareDropdownOpen && (
          <div
            role="menu"
            aria-label="Compare with document groups: CLAIMED and Bank Records"
            className="absolute right-0 mt-1.5 w-64 rounded-md bg-[#F6EFE0] border border-[#8C6D3F] shadow-xl py-1 z-40 divide-y divide-[#1B1612]/12"
          >
            {renderGroupOptions('CLAIMED', CLAIMED_TABS)}
            {renderGroupOptions('Bank Records', BANK_RECORDS_TABS)}
          </div>
        )}
      </div>
    );
  };

  /**
   * Renders the full-page bright parchment paper (#EADFC4) with dark ink (#1B1612),
   * 16px minimum body text, single merged metadata line, and quiet top-right icon buttons.
   */
  const renderParchmentDocument = (doc: BorrowerDocument, isComparisonPane = false) => {
    const paneKey = isComparisonPane ? `compare-${doc.id}` : `main-${doc.id}`;
    const isPinned = borrowerState.pinnedDocIds.includes(doc.id);
    const isPetition = doc.tab === 'Loan Petition';
    const story = getBorrowerStory(borrower.id);

    return (
      <article
        key={paneKey}
        className="flex-1 flex flex-col h-full rounded-b-md rounded-tr-md dossier-parchment-hero overflow-hidden relative animate-dossier-doc-fade"
      >
        {/* Top Header of the Parchment Sheet: Title + Single Merged Meta Line + Quiet Corner Icon Buttons */}
        <div className="px-7 pt-4 pb-3 border-b border-[#1B1612]/15 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h1 className="font-display text-xl font-bold text-[#1B1612] tracking-wide uppercase">
              {doc.title}
            </h1>
            <div className="text-[13px] font-mono text-[#433528] mt-1 leading-snug">
              <span>{doc.issuer}</span>
              <span aria-hidden="true"> · </span>
              <span>{borrower.enterpriseName}</span>
              <span aria-hidden="true"> · </span>
              <span>
                Document reference: <strong className="text-[#1B1612] font-semibold">{doc.referenceNumber}</strong>
              </span>
              <span aria-hidden="true"> · </span>
              <span>Filed {doc.date}</span>
              <span aria-hidden="true"> · </span>
              <span>Vault {borrower.vaultRef}</span>
            </div>
          </div>

          {/* Top-Right Corner of the Paper: Quiet Small Icon Buttons with Tooltips */}
          <div className="flex items-center gap-1.5 shrink-0">
            {isComparisonPane && renderCompareSelector()}

            {/* 1. Pin to Evidence Tray (Small Icon Button, Light Style) */}
            <button
              type="button"
              onClick={() => {
                if (soundEnabled) playDocumentMove();
                onTogglePinDoc(doc.id);
              }}
              aria-label={isPinned ? 'Unpin from Evidence Tray' : 'Pin to Evidence Tray'}
              aria-pressed={isPinned}
              title={isPinned ? 'Pinned to Evidence Tray (click to unpin)' : 'Pin to Evidence Tray'}
              className={`w-8 h-8 rounded flex items-center justify-center border shadow-xs hover:-translate-y-0.5 transition-transform duration-150 cursor-pointer ${
                isPinned
                  ? 'bg-[#D4C19B] border-[#7A5824] text-[#1B1612] ring-1 ring-[#7A5824]/50'
                  : 'bg-[#DFCFAF] hover:bg-[#D4C19B] border-[#8C6D3F]/40 text-[#1B1612]'
              }`}
            >
              <Pin className={`w-4 h-4 ${isPinned ? 'fill-current text-[#7A5824]' : 'text-[#7A5824]'}`} />
            </button>

            {/* 2. Compare Two Documents (Small Icon Button, Light Style) */}
            {!isComparisonPane && (
              <button
                type="button"
                onClick={handleToggleCompare}
                aria-label="Compare Two Documents"
                aria-pressed={compareMode}
                title="Compare Two Documents"
                className={`w-8 h-8 rounded flex items-center justify-center border shadow-xs hover:-translate-y-0.5 transition-transform duration-150 cursor-pointer ${
                  compareMode
                    ? 'bg-[#D4C19B] border-[#7A5824] text-[#1B1612] ring-1 ring-[#7A5824]/50'
                    : 'bg-[#DFCFAF] hover:bg-[#D4C19B] border-[#8C6D3F]/40 text-[#1B1612]'
                }`}
              >
                <Columns className="w-4 h-4 text-[#7A5824]" />
              </button>
            )}

            {/* 3. Examination Lens (Small Icon Button, Same Light Style) */}
            {!isComparisonPane && (
              <button
                type="button"
                onClick={handleToggleLens}
                aria-label="Examination Lens"
                aria-pressed={lensActive}
                title="Examination Lens"
                className={`w-8 h-8 rounded flex items-center justify-center border shadow-xs hover:-translate-y-0.5 transition-transform duration-150 cursor-pointer ${
                  lensActive
                    ? 'bg-[#D4C19B] border-[#7A5824] text-[#1B1612] ring-1 ring-[#7A5824]/50'
                    : 'bg-[#DFCFAF] hover:bg-[#D4C19B] border-[#8C6D3F]/40 text-[#1B1612]'
                }`}
              >
                <Search className="w-4 h-4 text-[#7A5824]" />
              </button>
            )}

            {/* Close Compare Button on Right Comparison Document */}
            {isComparisonPane && (
              <button
                type="button"
                onClick={handleCloseCompare}
                aria-label="Close Compare"
                title="Close Compare"
                className="w-8 h-8 rounded bg-[#DFCFAF] hover:bg-[#D4C19B] border border-[#8C6D3F]/40 text-[#1B1612] flex items-center justify-center shadow-xs hover:-translate-y-0.5 transition-transform duration-150 cursor-pointer"
              >
                <X className="w-4 h-4 text-[#7A5824]" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Full-Page Document Body on Light #EADFC4 Parchment (16px minimum body text) */}
        <div className="flex-1 overflow-y-auto px-7 py-5 space-y-5 text-[#1B1612] text-[16px] leading-relaxed">
          {/* Borrower background story (Loan Petition only, so it is the first thing read) */}
          {isPetition && !isComparisonPane && story ? (
            <section
              aria-label={`Background: ${borrower.fullName}`}
              className="rounded border border-[#7A5824]/35 bg-[#DFCFAF]/70 px-4 py-3"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <h2 className="font-display text-sm font-bold uppercase tracking-[0.14em] text-[#6B2327]">Background</h2>
                <span className="text-[13px] font-mono text-[#433528]">
                  Organization: <strong className="text-[#1B1612]">{story.organization}</strong>
                </span>
              </div>
              <p className="mt-1.5 font-serif text-[15px] leading-relaxed text-[#1B1612]">{story.story}</p>
            </section>
          ) : null}

          {/* Document Preamble / Intro Paragraph */}
          <p className="font-serif text-[16px] text-[#1B1612] leading-relaxed">
            {doc.introText}
          </p>

          {/* Special Structured Layout for Loan Petition */}
          {isPetition && doc.fields.length >= 5 ? (
            <div className="space-y-4 pt-1">
              {/* Requested Facility & Purpose */}
              <div className="space-y-1 divide-y divide-[#1B1612]/12">
                {doc.fields.slice(0, 2).map((field) =>
                  renderClauseWithLens(
                    field,
                    paneKey,
                    <div className="flex flex-wrap items-baseline justify-between gap-4">
                      <span className="text-[16px] font-semibold text-[#433528]">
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
                    <span className="text-[16px] font-semibold text-[#433528]">
                      Declared monthly figures
                    </span>
                    <div>
                      {renderRefLink(doc.fields[2].refCode, doc.fields[2].linkedTab)}
                    </div>
                  </div>
                  <table className="w-full text-left border-collapse text-[16px]">
                    <thead>
                      <tr className="border-b border-[#1B1612]/25 text-[14px] text-[#433528]">
                        <th className="py-2.5 pr-4 font-semibold">Declared monthly item</th>
                        <th className="py-2.5 pl-4 text-right font-semibold">Petition figure</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1B1612]/10 font-serif text-[16px]">
                      <tr>
                        <td className="py-2.5 pr-4 text-[#1B1612]">Declared monthly income</td>
                        <td className="py-2.5 pl-4 text-right font-mono text-[16px] font-bold text-[#1B1612]">
                          {borrower.declaredPetition.monthlyIncome} G / month
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 pr-4 text-[#1B1612]">Declared operating expenses</td>
                        <td className="py-2.5 pl-4 text-right font-mono text-[16px] font-bold text-[#1B1612]">
                          {borrower.declaredPetition.monthlyExpenses} G / month
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 pr-4 text-[#1B1612]">Existing monthly debt service</td>
                        <td className="py-2.5 pl-4 text-right font-mono text-[16px] font-bold text-[#1B1612]">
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
                      <span className="text-[16px] font-semibold text-[#433528]">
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
                {fieldsWithCreditStanding(doc, borrower).map((field) =>
                  renderClauseWithLens(
                    field,
                    paneKey,
                    <div className="flex flex-wrap items-baseline justify-between gap-6">
                      <span className="text-[16px] font-semibold text-[#433528]">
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
              <table className="w-full text-left border-collapse text-[16px]">
                <thead>
                  <tr className="border-b-2 border-[#1B1612]/25 text-[14px] text-[#433528]">
                    <th className="py-2.5 px-3 font-semibold">Month</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Cash in</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Cash out</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Debt payments</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Closing balance</th>
                    <th className="py-2.5 px-3 w-32 font-semibold">Ledger bar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1B1612]/12 font-mono text-[16px]">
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
                        className={`transition-opacity duration-150 ${
                          isRowHovered ? 'bg-[#D9C69E]/55 font-bold' : ''
                        }`}
                      >
                        <td className="py-2.5 px-3 text-[#1B1612]">{row.month}</td>
                        <td className="py-2.5 px-3 text-right text-[#1B1612]">{row.cashIn} G</td>
                        <td className="py-2.5 px-3 text-right text-[#433528]">{row.cashOut} G</td>
                        <td className="py-2.5 px-3 text-right text-[#433528]">
                          {row.debtPayments} G
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-[#1B1612]">
                          {row.closingBalance} G
                        </td>
                        <td className="py-2.5 px-3">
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

  const visibleTabs = activeGroup === 'claimed' ? CLAIMED_TABS : BANK_RECORDS_TABS;

  return (
    <div className="h-full min-h-0 w-full overflow-hidden flex flex-col px-4 py-3 select-none">
      {/* Main Full-Width Document Workspace */}
      <section className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Tab Bar: [ CLAIMED | Bank Records ] Group Switch + Active Group Tabs */}
        <div className="flex items-end gap-3 overflow-x-auto shrink-0 pr-1">
          {/* Group Switch: [ CLAIMED | Bank Records ] */}
          <div
            role="group"
            aria-label="Document group switch: CLAIMED or Bank Records"
            className="flex items-center bg-[#140D09] p-0.5 rounded border border-[#8C6D3F]/50 mb-1 shrink-0"
          >
            <button
              type="button"
              onClick={() => handleSwitchGroup('claimed')}
              aria-pressed={activeGroup === 'claimed'}
              title="Show CLAIMED documents"
              className={`px-3 py-1 rounded-xs text-[11.5px] font-mono uppercase tracking-[0.14em] transition-opacity duration-150 cursor-pointer whitespace-nowrap ${
                activeGroup === 'claimed'
                  ? 'bg-[#D4AF37] text-[#1C130E] font-bold'
                  : 'text-[#D7C9B1] hover:text-[#F4EFE6]'
              }`}
            >
              CLAIMED
            </button>
            <button
              type="button"
              onClick={() => handleSwitchGroup('bank_records')}
              aria-pressed={activeGroup === 'bank_records'}
              title="Show Bank Records documents"
              className={`px-3 py-1 rounded-xs text-[11.5px] font-mono tracking-wider transition-opacity duration-150 cursor-pointer whitespace-nowrap ${
                activeGroup === 'bank_records'
                  ? 'bg-[#D4AF37] text-[#1C130E] font-bold'
                  : 'text-[#D7C9B1] hover:text-[#F4EFE6]'
              }`}
            >
              Bank Records
            </button>
          </div>

          {/* Thin Vertical Divider Between Group Switch and Active Tabs */}
          <div
            className="w-px h-7 bg-[#8C6D3F]/45 self-end mb-1 shrink-0"
            aria-hidden="true"
          />

          {/* Active Group Folder Tabs Sitting Directly on Top of the Paper */}
          <div className="flex items-end gap-1 shrink-0">
            {visibleTabs.map((tabName) => renderTabButton(tabName))}
          </div>
        </div>

        {/* Document Viewport (Single Hero Paper or Side-by-Side Comparison) */}
        <div className="flex-1 flex gap-3 min-h-0 overflow-hidden">
          {renderParchmentDocument(primaryDoc, false)}
          {compareMode && renderParchmentDocument(secondaryDoc, true)}
        </div>
      </section>
    </div>
  );
};
