import React, { useEffect, useState, useRef } from 'react';
import {
  Settings,
  Volume2,
  VolumeX,
  Sparkles,
  RotateCcw,
  BookOpen,
  Landmark,
  FolderCheck,
  Clock,
  ChevronRight,
  ArrowLeft,
  X,
  AlertTriangle,
  FileText,
} from 'lucide-react';
import {
  BORROWER_SCENARIOS,
  GRINGOTTS_LENDING_POLICY,
  ROUND_DURATION_SECONDS,
  ORGANIZER_HIDDEN_ANSWERS,
  DossierTabName,
} from '../data/scenarioData';
import { BorrowerTab, GameState } from '../types/gameState';
import { playDocumentMove } from '../lib/soundEffects';

interface TopBarProps {
  gameState: GameState;
  onBackToCouncil: () => void;
  onSelectBorrowerTab: (tab: BorrowerTab) => void;
  onOpenTreasury: () => void;
  onToggleSound: () => void;
  onToggleReducedMotion: () => void;
  onResetDemo: () => void;
  onJumpToDossierTab?: (tab: DossierTabName) => void;
  devModeOpen: boolean;
  onCloseDevMode: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  gameState,
  onBackToCouncil,
  onSelectBorrowerTab,
  onOpenTreasury,
  onToggleSound,
  onToggleReducedMotion,
  onResetDemo,
  onJumpToDossierTab,
  devModeOpen,
  onCloseDevMode,
}) => {
  const [remainingSeconds, setRemainingSeconds] = useState<number>(ROUND_DURATION_SECONDS);
  const [timerExpiredDismissed, setTimerExpiredDismissed] = useState(false);
  const [gearOpen, setGearOpen] = useState(false);
  const [policyDrawerOpen, setPolicyDrawerOpen] = useState(false);
  const [trayPopoverOpen, setTrayPopoverOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const gearRef = useRef<HTMLDivElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const updateTimer = () => {
      const elapsedSec = Math.floor((Date.now() - gameState.roundStartTimestamp) / 1000);
      const left = Math.max(0, ROUND_DURATION_SECONDS - elapsedSec);
      setRemainingSeconds(left);
    };
    updateTimer();
    const interval = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(interval);
  }, [gameState.roundStartTimestamp]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (gearRef.current && !gearRef.current.contains(e.target as Node)) {
        setGearOpen(false);
      }
      if (trayRef.current && !trayRef.current.contains(e.target as Node)) {
        setTrayPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;
  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  const isTimeUp = remainingSeconds === 0;

  const activeBorrower = BORROWER_SCENARIOS.find((b) => b.id === gameState.activeBorrowerId);
  const activeBorrowerState = gameState.borrowers[gameState.activeBorrowerId];
  const pinnedDocs =
    activeBorrower && activeBorrowerState
      ? activeBorrower.documents.filter((doc) => activeBorrowerState.pinnedDocIds.includes(doc.id))
      : [];

  return (
    <>
      <header className="h-14 w-full bg-[#1C130E] border-b border-[#8C6D3F]/45 px-4 flex items-center justify-between select-none shrink-0 z-30 shadow-md">
        {/* LEFT: Small Crest + Gringotts Credit Council */}
        <div className="flex items-center gap-2.5 min-w-[230px]">
          <button
            type="button"
            onClick={() => {
              if (gameState.screen !== 'council_table') {
                if (gameState.soundEnabled) playDocumentMove();
                onBackToCouncil();
              }
            }}
            className="flex items-center gap-2.5 text-left group focus:outline-none"
            title="Return to Council Table"
          >
            <div className="w-8 h-8 rounded-full bg-gradient-to-b from-[#D4AF37] to-[#8C6D3F] p-0.5 flex items-center justify-center shadow-inner">
              <div className="w-full h-full rounded-full bg-[#1C130E] flex items-center justify-center">
                <svg className="w-4 h-4 text-[#D4AF37]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M12 2L3 7v6c0 5.5 3.8 10.7 9 12 5.2-1.3 9-6.5 9-12V7l-9-5z" />
                  <path d="M12 7v10M8 11h8" />
                </svg>
              </div>
            </div>
            <div>
              <span className="font-display text-sm tracking-wider text-[#F4EFE6] group-hover:text-[#D4AF37] transition-colors block leading-tight">
                Gringotts Credit Council
              </span>
              <span className="text-[11px] text-[#D7C9B1]/70 font-mono tracking-widest uppercase block leading-none mt-0.5">
                Chamber II · 400 G Reserve
              </span>
            </div>
          </button>
        </div>

        {/* CENTRE: Context-aware navigation */}
        <div className="flex items-center justify-center flex-1 px-2">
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
                className="flex items-center gap-1 text-xs text-[#D7C9B1] hover:text-[#D4AF37] transition-colors pr-2 border-r border-[#8C6D3F]/30"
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
            <div className="flex items-center gap-4">
              {/* Breadcrumb with Back to Council Table */}
              <div className="flex items-center gap-1.5 bg-[#2A1D17] border border-[#8C6D3F]/40 rounded px-2.5 py-1">
                <button
                  type="button"
                  onClick={() => {
                    if (gameState.soundEnabled) playDocumentMove();
                    onBackToCouncil();
                  }}
                  className="flex items-center gap-1 text-xs text-[#D7C9B1] hover:text-[#D4AF37] transition-colors font-medium"
                  title="Back to Council Table"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Council Table</span>
                </button>
                <ChevronRight className="w-3.5 h-3.5 text-[#8C6D3F]" />
                <span className="font-display text-xs tracking-wide text-[#F4EFE6] font-semibold">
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
                      className={`px-3.5 py-1 rounded-sm text-xs font-display tracking-wider uppercase transition-all ${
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

        {/* RIGHT: Round Timer, Evidence Tray (only inside a borrower), Treasury Button, Gear Menu */}
        <div className="flex items-center gap-2.5 justify-end min-w-[260px]">
          {/* 45:00 Countdown Timer */}
          <div
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded border font-mono text-xs ${
              isTimeUp
                ? 'bg-[#6B2327]/30 border-[#D4AF37] text-[#F4EFE6] animate-pulse'
                : 'bg-[#2A1D17] border-[#8C6D3F]/45 text-[#F4EFE6]'
            }`}
            title="45-minute Council Session Timer (display only; work remains saved at 00:00)"
          >
            <Clock className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span className="tracking-wider font-semibold">{formattedTime}</span>
          </div>

          {/* Documents Opened & Evidence Tray Counters (ONLY inside a borrower) */}
          {gameState.screen === 'borrower_workspace' && activeBorrowerState && (
            <>
              <div
                className="px-2.5 py-1 rounded bg-[#2A1D17] border border-[#8C6D3F]/45 text-xs text-[#D7C9B1] font-mono"
                title="Distinct dossier documents opened for this borrower"
              >
                Documents opened: <span className="text-[#D4AF37] font-semibold">{new Set(activeBorrowerState.openedTabs).size} / 7</span>
              </div>

              <div className="relative" ref={trayRef}>
                <button
                  type="button"
                  onClick={() => setTrayPopoverOpen((prev) => !prev)}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#2A1D17] hover:bg-[#38271F] border border-[#8C6D3F]/50 text-xs text-[#F4EFE6] transition-colors"
                  title="Pinned documents in this borrower's Evidence Tray"
                >
                  <FolderCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span className="hidden xl:inline text-[#D7C9B1]">Evidence Tray</span>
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
                              className="px-2 py-1 rounded bg-[#2A1D17] hover:bg-[#3A2820] border border-[#8C6D3F]/50 text-[11px] text-[#D4AF37] shrink-0"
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
            </>
          )}

          {/* Treasury Button */}
          <button
            type="button"
            onClick={() => {
              if (gameState.soundEnabled) playDocumentMove();
              onOpenTreasury();
            }}
            className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-display uppercase tracking-wider border transition-all ${
              gameState.screen === 'treasury'
                ? 'bg-gradient-to-b from-[#D4AF37] to-[#A67C2E] text-[#1C130E] border-[#F4EFE6]/40 font-bold shadow'
                : 'bg-[#2A1D17] hover:bg-[#38271F] text-[#F4EFE6] border-[#8C6D3F]/60'
            }`}
          >
            <Landmark className="w-3.5 h-3.5 text-current" />
            <span>Treasury</span>
          </button>

          {/* Gear Menu */}
          <div className="relative" ref={gearRef}>
            <button
              type="button"
              onClick={() => setGearOpen((prev) => !prev)}
              className="p-1.5 rounded bg-[#2A1D17] hover:bg-[#38271F] border border-[#8C6D3F]/50 text-[#D7C9B1] hover:text-[#D4AF37] transition-colors"
              aria-label="Council Options and Lending Policy"
              title="Settings & Lending Policy"
            >
              <Settings className="w-4 h-4" />
            </button>

            {gearOpen && (
              <div className="absolute right-0 mt-2 w-60 rounded-md bg-[#2A1D17] border border-[#D4AF37]/60 shadow-2xl py-1.5 z-50 text-xs text-[#F4EFE6]">
                <button
                  type="button"
                  onClick={() => {
                    setGearOpen(false);
                    setPolicyDrawerOpen(true);
                  }}
                  className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-[#38271F] transition-colors"
                >
                  <BookOpen className="w-4 h-4 text-[#D4AF37]" />
                  <div>
                    <div className="font-semibold text-[#F4EFE6]">Lending Policy</div>
                    <div className="text-[11px] text-[#D7C9B1]/75">Published Council Charter</div>
                  </div>
                </button>

                <div className="my-1 border-t border-[#8C6D3F]/30" />

                <button
                  type="button"
                  onClick={() => {
                    onToggleSound();
                  }}
                  className="w-full px-3.5 py-2 text-left flex items-center justify-between hover:bg-[#38271F] transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    {gameState.soundEnabled ? (
                      <Volume2 className="w-4 h-4 text-[#D4AF37]" />
                    ) : (
                      <VolumeX className="w-4 h-4 text-[#D7C9B1]/70" />
                    )}
                    <span>Sound Effects</span>
                  </span>
                  <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#1C130E] border border-[#8C6D3F]/40 text-[#D4AF37]">
                    {gameState.soundEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onToggleReducedMotion();
                  }}
                  className="w-full px-3.5 py-2 text-left flex items-center justify-between hover:bg-[#38271F] transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                    <span>Reduce Motion</span>
                  </span>
                  <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#1C130E] border border-[#8C6D3F]/40 text-[#D4AF37]">
                    {gameState.reducedMotion ? 'ON' : 'OFF'}
                  </span>
                </button>

                <div className="my-1 border-t border-[#8C6D3F]/30" />

                <button
                  type="button"
                  onClick={() => {
                    setGearOpen(false);
                    setResetConfirmOpen(true);
                  }}
                  className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-[#E5A9A9] hover:bg-[#6B2327]/30 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reset Demo…</span>
                </button>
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
            <strong>45:00 Round Timer Elapsed:</strong> The scheduled session time has reached 00:00. All of your entered calculations, evidence pins, and Decision Slips remain saved and editable.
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

      {/* Published Lending Policy Side Drawer */}
      {policyDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[1px]">
          <div className="w-full max-w-md bg-[#F3E7C9] text-[#231915] h-full shadow-2xl border-l-4 border-[#8C6D3F] flex flex-col justify-between p-6 overflow-y-auto">
            <div>
              <div className="flex items-start justify-between pb-4 border-b-2 border-[#8C6D3F]/40">
                <div>
                  <span className="font-mono text-xs uppercase tracking-widest text-[#6B2327] block">
                    Gringotts Wizarding Bank · Charter Extract
                  </span>
                  <h2 className="font-display text-lg font-bold text-[#1C130E] mt-0.5">
                    Published Lending Policy
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setPolicyDrawerOpen(false)}
                  className="p-1.5 rounded bg-[#E6D3A7] hover:bg-[#D6BF8C] text-[#231915] border border-[#8C6D3F]/50"
                  aria-label="Close Lending Policy"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-4 space-y-4">
                {GRINGOTTS_LENDING_POLICY.map((clause) => (
                  <div
                    key={clause.id}
                    className="p-3.5 rounded bg-[#FAF3E1] border border-[#8C6D3F]/40 shadow-sm"
                  >
                    <div className="font-mono text-xs font-bold text-[#6B2327] uppercase tracking-wider">
                      {clause.clauseNumber}
                    </div>
                    <h3 className="font-display text-sm font-bold text-[#1C130E] mt-0.5">
                      {clause.title}
                    </h3>
                    <p className="text-xs text-[#231915] leading-relaxed mt-1.5">
                      {clause.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 mt-6 border-t border-[#8C6D3F]/40 flex items-center justify-between text-xs text-[#594133]">
              <span className="font-mono">Ref: POL-GR-2026-R2</span>
              <button
                type="button"
                onClick={() => setPolicyDrawerOpen(false)}
                className="px-4 py-1.5 rounded bg-[#2A1D17] text-[#F4EFE6] font-display text-xs tracking-wider uppercase hover:bg-[#38271F]"
              >
                Close Charter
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
              This will clear all entered calculations, pinned Evidence Tray documents, revealed map nodes, saved Decision Slips, and reset the 45:00 timer and all six borrowers back to <strong>Not reviewed</strong>.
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

      {/* Developer Inspection Mode Modal (Strictly gated by ENABLE_DEVELOPER_INSPECTION_MODE && Ctrl+Shift+D) */}
      {devModeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6">
          <div className="w-full max-w-2xl rounded-md bg-[#1C130E] border-2 border-[#D4AF37] p-5 text-[#F4EFE6] shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-[#8C6D3F]/40">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#D4AF37]" />
                <h2 className="font-display text-sm uppercase tracking-wider text-[#D4AF37]">
                  Organizer Developer Inspection Mode (Ctrl+Shift+D)
                </h2>
              </div>
              <button
                type="button"
                onClick={onCloseDevMode}
                className="p-1 rounded bg-[#2A1D17] text-[#D7C9B1] hover:text-[#F4EFE6]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-3 overflow-y-auto space-y-2.5 pr-1 text-xs">
              {Object.values(ORGANIZER_HIDDEN_ANSWERS).map((item) => (
                <div
                  key={item.borrowerId}
                  className="p-3 rounded bg-[#2A1D17] border border-[#8C6D3F]/40"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display font-bold uppercase text-[#D4AF37]">
                      {item.borrowerId}
                    </span>
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#1C130E] text-[#D7C9B1]">
                      {item.category}
                    </span>
                  </div>
                  <p className="text-[#F4EFE6] mt-1 leading-relaxed">{item.summary}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
