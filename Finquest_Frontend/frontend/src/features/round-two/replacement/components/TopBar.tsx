import React, { useEffect, useState, useRef } from 'react';
import {
  Settings,
  Volume2,
  VolumeX,
  Sparkles,
  RotateCcw,
  Landmark,
  FolderCheck,
  Clock,
  ChevronRight,
  ArrowLeft,
  X,
  AlertTriangle,
  MoreHorizontal,
  FileDown,
  ScrollText,
} from 'lucide-react';
import {
  BorrowerScenario,
  DossierTabName,
  PolicyClause,
} from '../data/contracts';
import { BorrowerTab, GameState } from '../types/gameState';
import { playDocumentMove } from '../lib/soundEffects';
import { COUNCIL_RULE_GROUPS, downloadFormulaSheet } from '../lib/councilRules';

interface TopBarProps {
  gameState: GameState;
  borrowers: BorrowerScenario[];
  publishedPolicy: PolicyClause[];
  sessionEndsAt: string;
  serverNow: string;
  onBackToCouncil: () => void;
  onSelectBorrowerTab: (tab: BorrowerTab) => void;
  onOpenTreasury: () => void;
  onToggleSound: () => void;
  onToggleReducedMotion: () => void;
  onResetDemo: () => void;
  onJumpToDossierTab?: (tab: DossierTabName) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  gameState,
  borrowers,
  publishedPolicy,
  sessionEndsAt,
  serverNow,
  onBackToCouncil,
  onSelectBorrowerTab,
  onOpenTreasury,
  onToggleSound,
  onToggleReducedMotion,
  onResetDemo,
  onJumpToDossierTab,
}) => {
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [timerExpiredDismissed, setTimerExpiredDismissed] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [settingsExpanded, setSettingsExpanded] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [sheetNotice, setSheetNotice] = useState('');
  const [sheetBusy, setSheetBusy] = useState(false);
  const [trayPopoverOpen, setTrayPopoverOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!rulesOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setRulesOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rulesOpen]);

  useEffect(() => {
    if (!sheetNotice) return;
    const timer = window.setTimeout(() => setSheetNotice(''), 4000);
    return () => window.clearTimeout(timer);
  }, [sheetNotice]);

  const handleFormulaSheet = async () => {
    if (sheetBusy) return;
    setSheetBusy(true);
    const result = await downloadFormulaSheet();
    setSheetBusy(false);
    setSheetNotice(result === 'downloaded' ? 'Formula sheet downloaded.' : 'The formula sheet will be available soon.');
  };
  const trayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const serverOffset = Date.parse(serverNow) - Date.now();
    const deadline = Date.parse(sessionEndsAt);
    const updateTimer = () => {
      const left = Math.max(0, Math.ceil((deadline - (Date.now() + serverOffset)) / 1000));
      setRemainingSeconds(left);
    };
    updateTimer();
    const interval = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(interval);
  }, [serverNow, sessionEndsAt]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
        setSettingsExpanded(false);
      }
      if (trayRef.current && !trayRef.current.contains(e.target as Node)) {
        setTrayPopoverOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (moreMenuOpen) {
          setMoreMenuOpen(false);
          setSettingsExpanded(false);
        }
        if (trayPopoverOpen) {
          setTrayPopoverOpen(false);
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [moreMenuOpen, trayPopoverOpen]);

  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;
  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  const isTimeUp = remainingSeconds === 0;

  const activeBorrower = borrowers.find((b) => b.id === gameState.activeBorrowerId);
  const activeBorrowerState = gameState.borrowers[gameState.activeBorrowerId];
  // Inside a borrower the tabs need the room: rule/sheet buttons go icon-only below 1440px.
  const toolLabelClass = gameState.screen === 'borrower_workspace' ? 'hidden min-[1440px]:inline whitespace-nowrap' : 'whitespace-nowrap';
  const pinnedDocs =
    activeBorrower && activeBorrowerState
      ? activeBorrower.documents.filter((doc) => activeBorrowerState.pinnedDocIds.includes(doc.id))
      : [];

  return (
    <>
      <header className="h-14 w-full bg-[#1C130E] border-b border-[#8C6D3F]/45 px-4 flex items-center justify-between select-none shrink-0 z-30 shadow-md">
        {/* LEFT: Compact Crest + Gringotts Credit Council · Chamber II · 400 G Reserve */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (gameState.screen !== 'council_table') {
                if (gameState.soundEnabled) playDocumentMove();
                onBackToCouncil();
              }
            }}
            className="flex items-center gap-2 text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] rounded px-1 py-0.5"
            title="Return to Council Table"
          >
            <div className="w-6 h-6 rounded-full bg-gradient-to-b from-[#D4AF37] to-[#8C6D3F] p-[1.5px] flex items-center justify-center shadow-inner shrink-0">
              <div className="w-full h-full rounded-full bg-[#1C130E] flex items-center justify-center">
                <svg className="w-3.5 h-3.5 text-[#D4AF37]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M12 2L3 7v6c0 5.5 3.8 10.7 9 12 5.2-1.3 9-6.5 9-12V7l-9-5z" />
                  <path d="M12 7v10M8 11h8" />
                </svg>
              </div>
            </div>
            <div className="leading-tight">
              <span className="font-display text-xs tracking-wider text-[#F4EFE6] group-hover:text-[#D4AF37] transition-colors duration-150 block leading-tight whitespace-nowrap">
                Gringotts Credit Council
              </span>
              <span className="text-[10px] text-[#D7C9B1]/70 font-mono tracking-wider uppercase block leading-none mt-0.5 whitespace-nowrap">
                Chamber II · 400 G Reserve
              </span>
            </div>
          </button>
        </div>

        {/* CENTRE: Context-aware navigation */}
        <div className="flex items-center justify-center flex-1 px-2 min-w-0 overflow-hidden">
          {gameState.screen === 'council_table' && (
            <div className="flex items-center gap-2 px-4 py-1 rounded border border-[#8C6D3F]/30 bg-[#2A1D17]/80">
              <span className="font-display text-xs uppercase tracking-[0.16em] text-[#D4AF37]">
                Council Table
              </span>
            </div>
          )}

          {gameState.screen === 'treasury' && (
            <div className="flex items-center gap-2 px-4 py-1 rounded border border-[#8C6D3F]/40 bg-[#2A1D17]/90">
              <button
                type="button"
                onClick={() => {
                  if (gameState.soundEnabled) playDocumentMove();
                  onBackToCouncil();
                }}
                className="flex items-center gap-1 text-xs text-[#D7C9B1] hover:text-[#D4AF37] transition-colors duration-150 pr-2 border-r border-[#8C6D3F]/30"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Council Table</span>
              </button>
              <span className="font-display text-xs uppercase tracking-[0.15em] text-[#D4AF37] pl-1">
                Treasury &amp; Final Seal
              </span>
            </div>
          )}

          {gameState.screen === 'borrower_workspace' && activeBorrower && (
            <div className="flex items-center gap-3">
              {/* Breadcrumb with Back to Council Table + Borrower Name */}
              <div className="flex items-center gap-1.5 bg-[#2A1D17] border border-[#8C6D3F]/40 rounded px-2.5 py-1">
                <button
                  type="button"
                  onClick={() => {
                    if (gameState.soundEnabled) playDocumentMove();
                    onBackToCouncil();
                  }}
                  className="flex items-center gap-1 text-xs text-[#D7C9B1] hover:text-[#D4AF37] transition-colors duration-150 font-medium cursor-pointer"
                  title="Back to Council Table"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Council Table</span>
                </button>
                <ChevronRight className="w-3.5 h-3.5 text-[#8C6D3F]" />
                <span className="font-display text-xs tracking-wide text-[#F4EFE6] font-semibold whitespace-nowrap">
                  {activeBorrower.fullName}
                </span>
              </div>

              {/* Three Borrower Tabs: Dossier | Map | Decision Slip */}
              <nav className="flex items-center bg-[#140D09] p-0.5 rounded border border-[#8C6D3F]/45" aria-label="Borrower investigation views">
                {(
                  [
                    { id: 'dossier', label: 'Dossier' },
                    { id: 'map', label: 'Map' },
                    { id: 'decision_slip', label: 'Decision Slip' },
                  ] as { id: BorrowerTab; label: string }[]
                ).map((tab) => {
                  const isActive = gameState.activeBorrowerTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        if (gameState.soundEnabled) playDocumentMove();
                        onSelectBorrowerTab(tab.id);
                      }}
                      className={`px-3.5 py-1 rounded-sm text-xs font-display tracking-wider uppercase transition-opacity duration-150 cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'bg-gradient-to-b from-[#D4AF37] to-[#A67C2E] text-[#1C130E] font-bold shadow-sm'
                          : 'text-[#D7C9B1] hover:text-[#F4EFE6] hover:bg-[#2A1D17]/60'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </nav>
            </div>
          )}
        </div>

        {/* RIGHT: Timer, Evidence Tray (inside borrower workspace), and "⋯" Menu (Treasury & Settings) */}
        <div className="flex items-center gap-2 justify-end shrink-0">
          {/* Council Rules (popup) and Formula Sheet (PDF download): always visible */}
          <button
            type="button"
            onClick={() => {
              if (gameState.soundEnabled) playDocumentMove();
              setRulesOpen(true);
            }}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#2A1D17] hover:bg-[#38271F] border border-[#D4AF37]/55 text-xs text-[#F4EFE6] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
            aria-haspopup="dialog"
            aria-label="Council Rules"
            title="Council Rules"
          >
            <ScrollText className="w-3.5 h-3.5 text-[#D4AF37]" aria-hidden="true" />
            <span className={toolLabelClass}>Council Rules</span>
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => void handleFormulaSheet()}
              disabled={sheetBusy}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#2A1D17] hover:bg-[#38271F] border border-[#D4AF37]/55 text-xs text-[#F4EFE6] cursor-pointer disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
              aria-label="Formula Sheet"
              title="Download the Round 2 formula sheet (PDF)"
            >
              <FileDown className="w-3.5 h-3.5 text-[#D4AF37]" aria-hidden="true" />
              <span className={toolLabelClass}>Formula Sheet</span>
            </button>
            {sheetNotice ? (
              <div role="status" className="absolute right-0 mt-2 w-60 rounded border border-[#D4AF37]/60 bg-[#2A1D17] px-3 py-2 text-xs text-[#F4EFE6] shadow-2xl z-50">
                {sheetNotice}
              </div>
            ) : null}
          </div>

          {/* 45:00 Countdown Timer */}
          <div
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded border font-mono text-xs ${
              isTimeUp
                ? 'bg-[#6B2327]/30 border-[#D4AF37] text-[#F4EFE6] animate-pulse'
                : 'bg-[#2A1D17] border-[#8C6D3F]/45 text-[#F4EFE6]'
            }`}
            title="Official Council Session Timer"
          >
            <Clock className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span className="tracking-wider font-semibold">{formattedTime}</span>
          </div>

          {/* Evidence Tray Button (ONLY inside a borrower; "Documents opened: n / 7" chip removed) */}
          {gameState.screen === 'borrower_workspace' && activeBorrowerState && (
            <div className="relative" ref={trayRef}>
              <button
                type="button"
                onClick={() => setTrayPopoverOpen((prev) => !prev)}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#2A1D17] hover:bg-[#38271F] border border-[#8C6D3F]/50 text-xs text-[#F4EFE6] transition-opacity duration-150 cursor-pointer"
                title="Pinned documents in this borrower's Evidence Tray"
                aria-expanded={trayPopoverOpen}
              >
                <FolderCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span className="text-[#D7C9B1] whitespace-nowrap">Evidence Tray</span>
                <span className="px-1.5 py-0.2 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/50 text-[#D4AF37] font-mono text-[11px] font-semibold">
                  {pinnedDocs.length}
                </span>
              </button>

              {trayPopoverOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-md bg-[#2A1D17] border border-[#D4AF37]/60 shadow-2xl p-3 z-50 text-[#F4EFE6]">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#8C6D3F]/30">
                    <span className="font-display text-xs uppercase tracking-wider text-[#D4AF37]">
                      Evidence Tray · {activeBorrower?.name} ({pinnedDocs.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setTrayPopoverOpen(false)}
                      className="text-[#D7C9B1] hover:text-[#F4EFE6]"
                      aria-label="Close Evidence Tray"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {pinnedDocs.length === 0 ? (
                    <p className="text-xs text-[#D7C9B1]/80 py-2 leading-relaxed">
                      No documents pinned for {activeBorrower?.fullName} yet. Use <strong>Pin to Evidence Tray</strong> in the Dossier or Map to collect supporting records for the Decision Slip.
                    </p>
                  ) : (
                    <ul className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {pinnedDocs.map((doc) => (
                        <li
                          key={doc.id}
                          className="p-2 rounded bg-[#1C130E] border border-[#8C6D3F]/35 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#F4EFE6] truncate">{doc.tab}</p>
                            <p className="text-[11px] font-mono text-[#D4AF37] truncate">
                              Ref: {doc.referenceNumber} · {doc.date}
                            </p>
                          </div>
                          {onJumpToDossierTab && (
                            <button
                              type="button"
                              onClick={() => {
                                onJumpToDossierTab(doc.tab);
                                setTrayPopoverOpen(false);
                              }}
                              className="px-2 py-1 rounded bg-[#2A1D17] hover:bg-[#3A2820] border border-[#8C6D3F]/50 text-[11px] text-[#D4AF37] shrink-0 cursor-pointer"
                            >
                              Open
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Single "⋯" Menu Button on the right containing Treasury and Settings */}
          <div className="relative" ref={moreMenuRef}>
            <button
              type="button"
              onClick={() => {
                setMoreMenuOpen((prev) => {
                  const next = !prev;
                  if (!next) setSettingsExpanded(false);
                  return next;
                });
              }}
              className="px-2.5 py-1 rounded bg-[#2A1D17] hover:bg-[#38271F] border border-[#8C6D3F]/50 text-[#D7C9B1] hover:text-[#D4AF37] transition-opacity duration-150 flex items-center justify-center font-mono text-sm leading-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
              aria-label="More options: Treasury and Settings"
              aria-haspopup="menu"
              aria-expanded={moreMenuOpen}
              title="Treasury & Settings (⋯)"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {moreMenuOpen && (
              <div
                role="menu"
                aria-label="Treasury and Settings menu"
                className="absolute right-0 mt-2 w-60 rounded-md bg-[#2A1D17] border border-[#D4AF37]/60 shadow-2xl py-1.5 z-50 text-xs text-[#F4EFE6]"
              >
                {/* Item 1: Treasury */}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    if (gameState.soundEnabled) playDocumentMove();
                    setMoreMenuOpen(false);
                    setSettingsExpanded(false);
                    onOpenTreasury();
                  }}
                  className={`w-full px-3.5 py-2 text-left flex items-center justify-between hover:bg-[#38271F] transition-opacity duration-150 cursor-pointer ${
                    gameState.screen === 'treasury' ? 'text-[#D4AF37] font-semibold' : 'text-[#F4EFE6]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Landmark className="w-4 h-4 text-[#D4AF37]" />
                    <span>Treasury</span>
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-[#8C6D3F]" />
                </button>

                <div className="my-1 border-t border-[#8C6D3F]/30" />

                {/* Item 2: Settings */}
                <button
                  type="button"
                  role="menuitem"
                  aria-expanded={settingsExpanded}
                  onClick={() => setSettingsExpanded((prev) => !prev)}
                  className="w-full px-3.5 py-2 text-left flex items-center justify-between hover:bg-[#38271F] transition-opacity duration-150 cursor-pointer text-[#F4EFE6]"
                >
                  <span className="flex items-center gap-2.5">
                    <Settings className="w-4 h-4 text-[#D4AF37]" />
                    <span>Settings</span>
                  </span>
                  <ChevronRight
                    className={`w-3.5 h-3.5 text-[#8C6D3F] transition-transform duration-150 ${
                      settingsExpanded ? 'rotate-90' : ''
                    }`}
                  />
                </button>

                {settingsExpanded && (
                  <div className="mt-1 pt-1 border-t border-[#8C6D3F]/25 bg-[#1C130E]/60">

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onToggleSound();
                      }}
                      className="w-full px-4 py-2 text-left flex items-center justify-between hover:bg-[#38271F] transition-opacity duration-150 cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        {gameState.soundEnabled ? (
                          <Volume2 className="w-3.5 h-3.5 text-[#D4AF37]" />
                        ) : (
                          <VolumeX className="w-3.5 h-3.5 text-[#D7C9B1]/70" />
                        )}
                        <span>Sound Effects</span>
                      </span>
                      <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#1C130E] border border-[#8C6D3F]/40 text-[#D4AF37]">
                        {gameState.soundEnabled ? 'ON' : 'OFF'}
                      </span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onToggleReducedMotion();
                      }}
                      className="w-full px-4 py-2 text-left flex items-center justify-between hover:bg-[#38271F] transition-opacity duration-150 cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                        <span>Reduce Motion</span>
                      </span>
                      <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#1C130E] border border-[#8C6D3F]/40 text-[#D4AF37]">
                        {gameState.reducedMotion ? 'ON' : 'OFF'}
                      </span>
                    </button>

                    <div className="my-1 border-t border-[#8C6D3F]/25" />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        setSettingsExpanded(false);
                        setResetConfirmOpen(true);
                      }}
                      className="w-full px-4 py-2 text-left flex items-center gap-2.5 text-[#E5A9A9] hover:bg-[#6B2327]/30 transition-opacity duration-150 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Demo…</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* 00:00 Timer Notice Banner (keeps all saved work intact) */}
      {isTimeUp && !timerExpiredDismissed && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-40 bg-[#2A1D17] border-2 border-[#D4AF37] rounded-md shadow-2xl px-4 py-2.5 flex items-center gap-3 text-xs text-[#F4EFE6]">
          <AlertTriangle className="w-4 h-4 text-[#D4AF37] shrink-0" />
          <span>
            <strong>Round Timer Elapsed:</strong> The scheduled session time has reached 00:00. Server-saved work remains preserved, but new edits and finalization are no longer accepted.
          </span>
          <button
            type="button"
            onClick={() => setTimerExpiredDismissed(true)}
            className="px-2 py-0.5 rounded bg-[#1C130E] border border-[#8C6D3F] text-[#D4AF37] hover:bg-[#38271F] shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Council Rules popup: short participant rules, then the published charter clauses */}
      {rulesOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setRulesOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="council-rules-title"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-2xl max-h-[86vh] overflow-y-auto rounded-md bg-[#F3E7C9] text-[#231915] border-2 border-[#8C6D3F] shadow-2xl p-6"
          >
            <div className="flex items-start justify-between pb-3 border-b border-[#8C6D3F]/40">
              <div>
                <span className="font-mono text-xs uppercase tracking-widest text-[#6B2327] block">
                  Gringotts Credit Council
                </span>
                <h2 id="council-rules-title" className="font-display text-lg font-bold text-[#1C130E] mt-0.5">
                  Council Rules
                </h2>
              </div>
              <button
                type="button"
                autoFocus
                onClick={() => setRulesOpen(false)}
                className="p-1.5 rounded bg-[#E6D3A7] hover:bg-[#D6BF8C] text-[#231915] border border-[#8C6D3F]/50"
                aria-label="Close Council Rules"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {COUNCIL_RULE_GROUPS.map((group) => (
                <section key={group.title} className="p-3.5 rounded bg-[#FAF3E1] border border-[#8C6D3F]/40 shadow-sm">
                  <h3 className="font-display text-sm font-bold text-[#1C130E]">{group.title}</h3>
                  <ul className="mt-1.5 space-y-1.5 list-disc pl-4 text-xs leading-relaxed text-[#231915]">
                    {group.rules.map((rule) => (
                      <li key={rule}>{rule}</li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>

            <h3 className="mt-5 font-mono text-xs font-bold uppercase tracking-wider text-[#6B2327]">
              Published charter clauses
            </h3>
            <div className="mt-2 space-y-3">
              {publishedPolicy.map((clause) => (
                <div key={clause.id} className="p-3.5 rounded bg-[#FAF3E1] border border-[#8C6D3F]/40 shadow-sm">
                  <div className="font-mono text-xs font-bold text-[#6B2327] uppercase tracking-wider">
                    {clause.clauseNumber}
                  </div>
                  <h4 className="font-display text-sm font-bold text-[#1C130E] mt-0.5">{clause.title}</h4>
                  <p className="text-xs text-[#231915] leading-relaxed mt-1.5">{clause.body}</p>
                </div>
              ))}
            </div>

            <div className="pt-4 mt-5 border-t border-[#8C6D3F]/40 flex items-center justify-between text-xs text-[#594133]">
              <span className="font-mono">Ref: POL-GR-2026-R2</span>
              <button
                type="button"
                onClick={() => setRulesOpen(false)}
                className="px-4 py-1.5 rounded bg-[#2A1D17] text-[#F4EFE6] font-display text-xs tracking-wider uppercase hover:bg-[#38271F]"
              >
                Close Rules
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Demo Confirmation Modal */}
      {resetConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-md bg-[#2A1D17] border-2 border-[#D4AF37] p-5 text-[#F4EFE6] shadow-2xl">
            <div className="flex items-center gap-2.5 text-[#D4AF37] pb-3 border-b border-[#8C6D3F]/40">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="font-display text-base uppercase tracking-wider">
                Reset Credit Council Demo?
              </h2>
            </div>
            <p className="text-xs text-[#D7C9B1] leading-relaxed mt-3">
              This reloads the latest authoritative Round 2 state from the server. Saved work remains preserved.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setResetConfirmOpen(false)}
                className="px-3.5 py-1.5 rounded bg-[#1C130E] hover:bg-[#38271F] border border-[#8C6D3F]/60 text-xs text-[#D7C9B1]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setResetConfirmOpen(false);
                  onResetDemo();
                }}
                className="px-4 py-1.5 rounded bg-[#6B2327] hover:bg-[#822B30] border border-[#D4AF37]/60 text-xs font-display uppercase tracking-wider text-[#F4EFE6] font-semibold"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        </div>
      )}

    </>
  );
};
