'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import './round-two-replacement.css';
import {
  BORROWER_SCENARIOS,
  DossierTabName,
  ENABLE_DEVELOPER_INSPECTION_MODE,
} from './data/scenarioData';
import {
  BorrowerTab,
  ComplianceStampOption,
  createInitialGameState,
  createInitialRecheckFlags,
  GameState,
  ManualCalculations,
} from './types/gameState';
import { soundFX } from './lib/soundEffects';
import { TopBar } from './components/TopBar';
import { BriefingScreen } from './components/BriefingScreen';
import { CouncilTableScreen } from './components/CouncilTableScreen';
import { DossierScreen } from './components/DossierScreen';
import { MaraudersMapScreen } from './components/MaraudersMapScreen';
import { DecisionSlipScreen } from './components/DecisionSlipScreen';
import { TreasuryScreen } from './components/TreasuryScreen';

const STORAGE_KEY = 'gringotts_credit_council_r2_restructured_v1';
const subscribeToHydration = () => () => undefined;

function getCurrentHHMM(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function loadPersistedState(): GameState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialGameState();
    const parsed = JSON.parse(raw) as Partial<GameState>;
    const initial = createInitialGameState();

    // Ensure all 6 borrowers exist and merge persisted fields
    const mergedBorrowers = { ...initial.borrowers };
    if (parsed.borrowers) {
      for (const b of BORROWER_SCENARIOS) {
        if (parsed.borrowers[b.id]) {
          mergedBorrowers[b.id] = {
            ...initial.borrowers[b.id],
            ...parsed.borrowers[b.id],
            calculations: {
              ...initial.borrowers[b.id].calculations,
              ...(parsed.borrowers[b.id].calculations ?? {}),
            },
            recheckFlags: {
              ...createInitialRecheckFlags(),
              ...(parsed.borrowers[b.id].recheckFlags ?? {}),
            },
          };
        }
      }
    }

    return {
      ...initial,
      ...parsed,
      // Always start session flag false on fresh load so first save of session plays the 1.2s sequence
      hasPlayedFullSlipSealInSession: false,
      roundStartTimestamp:
        typeof parsed.roundStartTimestamp === 'number'
          ? parsed.roundStartTimestamp
          : initial.roundStartTimestamp,
      borrowers: mergedBorrowers,
    };
  } catch {
    return createInitialGameState();
  }
}

export default function App() {
  const hydrated = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const [gameState, setGameState] = useState<GameState>(() => loadPersistedState());
  const [devModeOpen, setDevModeOpen] = useState(false);

  // Persist gameState to localStorage (including roundStartTimestamp)
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(gameState));
    } catch {
      // Ignore storage quota errors
    }
  }, [gameState, hydrated]);

  // Sync acoustic engine state
  useEffect(() => {
    soundFX.setEnabled(gameState.soundEnabled);
  }, [gameState.soundEnabled]);

  // Developer Inspection Mode shortcut (Ctrl+Shift+D), strictly gated by ENABLE_DEVELOPER_INSPECTION_MODE
  useEffect(() => {
    if (!ENABLE_DEVELOPER_INSPECTION_MODE) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && (e.key === 'D' || e.key === 'd')) {
        e.preventDefault();
        setDevModeOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const activeBorrower =
    BORROWER_SCENARIOS.find((b) => b.id === gameState.activeBorrowerId) ??
    BORROWER_SCENARIOS[0];
  const activeBorrowerState = gameState.borrowers[activeBorrower.id];

  // Navigation Handlers
  const handleEnterCouncil = () => {
    setGameState((prev) => ({
      ...prev,
      screen: 'council_table',
      highlightedCouncilBorrowerId: null,
    }));
  };

  const handleBackToCouncil = () => {
    setGameState((prev) => ({
      ...prev,
      screen: 'council_table',
      highlightedCouncilBorrowerId: null,
    }));
  };

  const handleSelectBorrowerFromCouncil = (borrowerId: string) => {
    setGameState((prev) => {
      const bState = prev.borrowers[borrowerId];
      const openedTabs = bState.openedTabs.includes('Loan Petition')
        ? bState.openedTabs
        : [...bState.openedTabs, 'Loan Petition' as DossierTabName];

      return {
        ...prev,
        screen: 'borrower_workspace',
        activeBorrowerId: borrowerId,
        activeBorrowerTab: 'dossier',
        activeDossierTab: 'Loan Petition',
        highlightedCouncilBorrowerId: null,
        borrowers: {
          ...prev.borrowers,
          [borrowerId]: {
            ...bState,
            dossierOpened: true,
            openedTabs,
          },
        },
      };
    });
  };

  const handleSelectBorrowerTab = (tab: BorrowerTab) => {
    setGameState((prev) => ({
      ...prev,
      screen: 'borrower_workspace',
      activeBorrowerTab: tab,
    }));
  };

  const handleSelectDossierTab = (tab: DossierTabName) => {
    setGameState((prev) => {
      const bId = prev.activeBorrowerId;
      const bState = prev.borrowers[bId];
      const nextOpened = bState.openedTabs.includes(tab)
        ? bState.openedTabs
        : [...bState.openedTabs, tab];

      return {
        ...prev,
        screen: 'borrower_workspace',
        activeBorrowerTab: 'dossier',
        activeDossierTab: tab,
        borrowers: {
          ...prev.borrowers,
          [bId]: {
            ...bState,
            dossierOpened: true,
            openedTabs: nextOpened,
          },
        },
      };
    });
  };

  const handleMarkTabOpened = (tab: DossierTabName) => {
    setGameState((prev) => {
      const bId = prev.activeBorrowerId;
      const bState = prev.borrowers[bId];
      if (bState.openedTabs.includes(tab)) return prev;
      return {
        ...prev,
        borrowers: {
          ...prev.borrowers,
          [bId]: {
            ...bState,
            openedTabs: [...bState.openedTabs, tab],
          },
        },
      };
    });
  };

  const handleSetLeftCardCollapsed = (collapsed: boolean) => {
    setGameState((prev) => {
      const bId = prev.activeBorrowerId;
      const bState = prev.borrowers[bId];
      return {
        ...prev,
        borrowers: {
          ...prev.borrowers,
          [bId]: {
            ...bState,
            leftCardCollapsed: collapsed,
          },
        },
      };
    });
  };

  const handleTogglePinDoc = (docId: string) => {
    setGameState((prev) => {
      const bId = prev.activeBorrowerId;
      const bState = prev.borrowers[bId];
      const exists = bState.pinnedDocIds.includes(docId);
      const nextPinned = exists
        ? bState.pinnedDocIds.filter((id) => id !== docId)
        : [...bState.pinnedDocIds, docId];

      // If unpinned from Evidence Tray, also detach from citedDocs so top-bar and shelf stay synced
      const nextCitedDocs = { ...bState.citedDocs };
      if (exists && nextCitedDocs[docId]?.cited) {
        nextCitedDocs[docId] = {
          ...nextCitedDocs[docId],
          cited: false,
        };
      }

      return {
        ...prev,
        borrowers: {
          ...prev.borrowers,
          [bId]: {
            ...bState,
            pinnedDocIds: nextPinned,
            citedDocs: nextCitedDocs,
          },
        },
      };
    });
  };

  const handleRevealMapNodes = (nodeIds: string[]) => {
    setGameState((prev) => {
      const bId = prev.activeBorrowerId;
      const bState = prev.borrowers[bId];
      const combined = Array.from(new Set([...bState.revealedMapNodeIds, ...nodeIds]));
      return {
        ...prev,
        borrowers: {
          ...prev.borrowers,
          [bId]: {
            ...bState,
            revealedMapNodeIds: combined,
          },
        },
      };
    });
  };

  const handleCiteDocFromMap = (docId: string) => {
    const nowHHMM = getCurrentHHMM();
    setGameState((prev) => {
      const bId = prev.activeBorrowerId;
      const bState = prev.borrowers[bId];
      const nextPinned = bState.pinnedDocIds.includes(docId)
        ? bState.pinnedDocIds
        : [...bState.pinnedDocIds, docId];
      const currentCite = bState.citedDocs[docId];

      return {
        ...prev,
        borrowers: {
          ...prev.borrowers,
          [bId]: {
            ...bState,
            pinnedDocIds: nextPinned,
            citedDocs: {
              ...bState.citedDocs,
              [docId]: {
                cited: true,
                why: currentCite?.why ?? '',
              },
            },
            lastDraftSavedAt: nowHHMM,
            hasUnsavedChanges: bState.slipSaved ? true : false,
          },
        },
      };
    });
  };

  // Decision Slip State Updaters (Autosave draft + update HH:MM + track unsaved changes)
  const handleUpdateCalculation = (field: keyof ManualCalculations, value: string) => {
    const nowHHMM = getCurrentHHMM();
    setGameState((prev) => {
      const bId = prev.activeBorrowerId;
      const bState = prev.borrowers[bId];
      return {
        ...prev,
        borrowers: {
          ...prev.borrowers,
          [bId]: {
            ...bState,
            calculations: {
              ...bState.calculations,
              [field]: value,
            },
            lastDraftSavedAt: nowHHMM,
            hasUnsavedChanges: bState.slipSaved ? true : false,
          },
        },
      };
    });
  };

  const handleToggleRecheckFlag = (field: keyof ManualCalculations) => {
    const nowHHMM = getCurrentHHMM();
    setGameState((prev) => {
      const bId = prev.activeBorrowerId;
      const bState = prev.borrowers[bId];
      const currentFlags = bState.recheckFlags ?? createInitialRecheckFlags();
      return {
        ...prev,
        borrowers: {
          ...prev.borrowers,
          [bId]: {
            ...bState,
            recheckFlags: {
              ...currentFlags,
              [field]: !currentFlags[field],
            },
            lastDraftSavedAt: nowHHMM,
            hasUnsavedChanges: bState.slipSaved ? true : false,
          },
        },
      };
    });
  };

  const handleSelectComplianceStamp = (stamp: ComplianceStampOption) => {
    const nowHHMM = getCurrentHHMM();
    setGameState((prev) => {
      const bId = prev.activeBorrowerId;
      const bState = prev.borrowers[bId];
      return {
        ...prev,
        borrowers: {
          ...prev.borrowers,
          [bId]: {
            ...bState,
            complianceStamp: stamp,
            lastDraftSavedAt: nowHHMM,
            hasUnsavedChanges: bState.slipSaved ? true : false,
          },
        },
      };
    });
  };

  const handleToggleCiteDoc = (docId: string) => {
    const nowHHMM = getCurrentHHMM();
    setGameState((prev) => {
      const bId = prev.activeBorrowerId;
      const bState = prev.borrowers[bId];
      const existing = bState.citedDocs[docId];
      const nextCited = !existing?.cited;
      // Ensure attached documents are also present in pinnedDocIds so TopBar Evidence Tray stays in sync
      const nextPinned =
        nextCited && !bState.pinnedDocIds.includes(docId)
          ? [...bState.pinnedDocIds, docId]
          : bState.pinnedDocIds;

      return {
        ...prev,
        borrowers: {
          ...prev.borrowers,
          [bId]: {
            ...bState,
            pinnedDocIds: nextPinned,
            citedDocs: {
              ...bState.citedDocs,
              [docId]: {
                cited: nextCited,
                why: existing?.why ?? '',
              },
            },
            lastDraftSavedAt: nowHHMM,
            hasUnsavedChanges: bState.slipSaved ? true : false,
          },
        },
      };
    });
  };

  const handleUpdateCiteWhy = (docId: string, why: string) => {
    const nowHHMM = getCurrentHHMM();
    const clampedWhy = why.slice(0, 80);
    setGameState((prev) => {
      const bId = prev.activeBorrowerId;
      const bState = prev.borrowers[bId];
      return {
        ...prev,
        borrowers: {
          ...prev.borrowers,
          [bId]: {
            ...bState,
            citedDocs: {
              ...bState.citedDocs,
              [docId]: {
                cited: true,
                why: clampedWhy,
              },
            },
            lastDraftSavedAt: nowHHMM,
            hasUnsavedChanges: bState.slipSaved ? true : false,
          },
        },
      };
    });
  };

  const handleSelectRate = (rate: number) => {
    const nowHHMM = getCurrentHHMM();
    setGameState((prev) => {
      const bId = prev.activeBorrowerId;
      const bState = prev.borrowers[bId];
      return {
        ...prev,
        borrowers: {
          ...prev.borrowers,
          [bId]: {
            ...bState,
            ratePercent: rate,
            lastDraftSavedAt: nowHHMM,
            hasUnsavedChanges: bState.slipSaved ? true : false,
          },
        },
      };
    });
  };

  const handleToggleRateLock = (locked: boolean) => {
    const nowHHMM = getCurrentHHMM();
    setGameState((prev) => {
      const bId = prev.activeBorrowerId;
      const bState = prev.borrowers[bId];
      return {
        ...prev,
        borrowers: {
          ...prev.borrowers,
          [bId]: {
            ...bState,
            rateLocked: locked,
            lastDraftSavedAt: nowHHMM,
            hasUnsavedChanges: bState.slipSaved ? true : false,
          },
        },
      };
    });
  };

  const handleSelectDuration = (months: 3 | 6 | 9) => {
    const nowHHMM = getCurrentHHMM();
    setGameState((prev) => {
      const bId = prev.activeBorrowerId;
      const bState = prev.borrowers[bId];
      return {
        ...prev,
        borrowers: {
          ...prev.borrowers,
          [bId]: {
            ...bState,
            durationMonths: months,
            lastDraftSavedAt: nowHHMM,
            hasUnsavedChanges: bState.slipSaved ? true : false,
          },
        },
      };
    });
  };

  const handleUpdateAllocation = (value: string) => {
    const nowHHMM = getCurrentHHMM();
    setGameState((prev) => {
      const bId = prev.activeBorrowerId;
      const bState = prev.borrowers[bId];
      return {
        ...prev,
        borrowers: {
          ...prev.borrowers,
          [bId]: {
            ...bState,
            allocationInput: value,
            lastDraftSavedAt: nowHHMM,
            hasUnsavedChanges: bState.slipSaved ? true : false,
          },
        },
      };
    });
  };

  // Non-destructive Reject toggle: preserves allocationInput, ratePercent, rateLocked, and durationMonths
  const handleToggleReject = (rejected: boolean) => {
    const nowHHMM = getCurrentHHMM();
    setGameState((prev) => {
      const bId = prev.activeBorrowerId;
      const bState = prev.borrowers[bId];
      return {
        ...prev,
        borrowers: {
          ...prev.borrowers,
          [bId]: {
            ...bState,
            isRejected: rejected,
            lastDraftSavedAt: nowHHMM,
            hasUnsavedChanges: bState.slipSaved ? true : false,
          },
        },
      };
    });
  };

  const handleUpdateSignature = (sig: string) => {
    const nowHHMM = getCurrentHHMM();
    setGameState((prev) => {
      const bId = prev.activeBorrowerId;
      const bState = prev.borrowers[bId];
      return {
        ...prev,
        borrowers: {
          ...prev.borrowers,
          [bId]: {
            ...bState,
            signature: sig,
            lastDraftSavedAt: nowHHMM,
            hasUnsavedChanges: bState.slipSaved ? true : false,
          },
        },
      };
    });
  };

  const handleSaveSlip = () => {
    const nowHHMM = getCurrentHHMM();
    setGameState((prev) => {
      const bId = prev.activeBorrowerId;
      const bState = prev.borrowers[bId];
      const scenario = BORROWER_SCENARIOS.find((b) => b.id === bId);
      const allocNum = bState.isRejected ? 0 : Math.max(0, Number(bState.allocationInput) || 0);

      const attachedEvidence = (scenario?.documents ?? [])
        .filter((doc) => bState.citedDocs[doc.id]?.cited)
        .map((doc) => ({
          docId: doc.id,
          title: doc.tab,
          referenceNumber: doc.referenceNumber,
          why: bState.citedDocs[doc.id]?.why ?? '',
        }));

      return {
        ...prev,
        hasPlayedFullSlipSealInSession: true,
        borrowers: {
          ...prev.borrowers,
          [bId]: {
            ...bState,
            slipSaved: true,
            hasUnsavedChanges: false,
            lastDraftSavedAt: nowHHMM,
            savedDecision: {
              status: bState.isRejected ? 'Rejected' : 'Approved',
              allocation: allocNum,
              ratePercent: bState.isRejected ? null : bState.ratePercent,
              durationMonths: bState.isRejected ? null : bState.durationMonths,
              complianceStamp: bState.complianceStamp,
              savedAt: nowHHMM,
            },
            savedSlipRecord: {
              borrower: scenario?.fullName ?? bId,
              fields: { ...bState.calculations },
              recheckFlags: { ...(bState.recheckFlags ?? createInitialRecheckFlags()) },
              complianceStamp: bState.complianceStamp,
              attachedEvidence,
              rate: bState.isRejected ? null : bState.ratePercent,
              rateConfirmed: bState.isRejected ? false : bState.rateLocked,
              duration: bState.isRejected ? null : bState.durationMonths,
              allocation: allocNum,
              rejected: bState.isRejected,
              signature: bState.signature,
              savedAt: nowHHMM,
            },
          },
        },
      };
    });
  };

  // Treasury Screen Handlers
  const handleEditBorrowerSlipFromTreasury = (borrowerId: string) => {
    setGameState((prev) => ({
      ...prev,
      screen: 'borrower_workspace',
      activeBorrowerId: borrowerId,
      activeBorrowerTab: 'decision_slip',
      borrowers: {
        ...prev.borrowers,
        [borrowerId]: {
          ...prev.borrowers[borrowerId],
          dossierOpened: true,
        },
      },
    }));
  };

  const handleJumpToCouncilFolderFromTreasury = (borrowerId: string) => {
    setGameState((prev) => ({
      ...prev,
      screen: 'council_table',
      highlightedCouncilBorrowerId: borrowerId,
    }));
  };

  const handleSealPortfolio = () => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    const refCode = `LOCAL-DEMO-R2-${hh}${mm}${ss}`;
    const formattedTimestamp = `${now.toLocaleDateString()} · ${hh}:${mm}:${ss}`;
    setGameState((prev) => ({
      ...prev,
      portfolioSealed: true,
      sealedTimestamp: formattedTimestamp,
      sealedReferenceCode: refCode,
    }));
  };

  const handleResetDemo = () => {
    const fresh = createInitialGameState();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    setGameState(fresh);
  };

  if (!hydrated) {
    return <div className="round-two-replacement h-[100svh] w-full overflow-hidden bg-[#1C130E]" aria-busy="true" />;
  }

  return (
    <div
      className={`round-two-replacement h-[100svh] w-full min-w-0 overflow-hidden flex flex-col bg-[#1C130E] text-[#F4EFE6] ${
        gameState.reducedMotion ? 'reduce-motion' : ''
      }`}
    >
      {/* Slim 56px Top Navigation Bar */}
      <TopBar
        gameState={gameState}
        onBackToCouncil={handleBackToCouncil}
        onSelectBorrowerTab={handleSelectBorrowerTab}
        onOpenTreasury={() =>
          setGameState((prev) => ({ ...prev, screen: 'treasury' }))
        }
        onToggleSound={() =>
          setGameState((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
        }
        onToggleReducedMotion={() =>
          setGameState((prev) => ({ ...prev, reducedMotion: !prev.reducedMotion }))
        }
        onResetDemo={handleResetDemo}
        onJumpToDossierTab={handleSelectDossierTab}
        devModeOpen={devModeOpen}
        onCloseDevMode={() => setDevModeOpen(false)}
      />

      {/* Active Screen Viewport (Fits 1366x768 without scrolling the page) */}
      <main className="flex-1 w-full overflow-hidden">
        {gameState.screen === 'briefing' && (
          <BriefingScreen
            onEnterCouncil={handleEnterCouncil}
            soundEnabled={gameState.soundEnabled}
          />
        )}

        {gameState.screen === 'council_table' && (
          <CouncilTableScreen
            gameState={gameState}
            onSelectBorrower={handleSelectBorrowerFromCouncil}
            onOpenTreasury={() =>
              setGameState((prev) => ({ ...prev, screen: 'treasury' }))
            }
          />
        )}

        {gameState.screen === 'borrower_workspace' &&
          gameState.activeBorrowerTab === 'dossier' && (
            <DossierScreen
              key={activeBorrower.id}
              borrower={activeBorrower}
              borrowerState={activeBorrowerState}
              activeTab={gameState.activeDossierTab}
              onSelectTab={handleSelectDossierTab}
              onMarkTabOpened={handleMarkTabOpened}
              onTogglePinDoc={handleTogglePinDoc}
              onSetLeftCardCollapsed={handleSetLeftCardCollapsed}
              onOpenMap={() => handleSelectBorrowerTab('map')}
              onOpenDecisionSlip={() => handleSelectBorrowerTab('decision_slip')}
              soundEnabled={gameState.soundEnabled}
            />
          )}

        {gameState.screen === 'borrower_workspace' &&
          gameState.activeBorrowerTab === 'map' && (
            <MaraudersMapScreen
              key={activeBorrower.id}
              borrower={activeBorrower}
              borrowerState={activeBorrowerState}
              onRevealNodeIds={handleRevealMapNodes}
              onOpenDossierDocument={handleSelectDossierTab}
              onTogglePinDoc={handleTogglePinDoc}
              onCiteDocInSlip={handleCiteDocFromMap}
              onOpenDecisionSlip={() => handleSelectBorrowerTab('decision_slip')}
              soundEnabled={gameState.soundEnabled}
            />
          )}

        {gameState.screen === 'borrower_workspace' &&
          gameState.activeBorrowerTab === 'decision_slip' && (
            <DecisionSlipScreen
              key={activeBorrower.id}
              borrower={activeBorrower}
              borrowerState={activeBorrowerState}
              allBorrowers={gameState.borrowers}
              portfolioSealed={gameState.portfolioSealed}
              hasPlayedFullSlipSealInSession={Boolean(gameState.hasPlayedFullSlipSealInSession)}
              reducedMotion={gameState.reducedMotion}
              onUpdateCalculation={handleUpdateCalculation}
              onToggleRecheckFlag={handleToggleRecheckFlag}
              onSelectComplianceStamp={handleSelectComplianceStamp}
              onToggleCiteDoc={handleToggleCiteDoc}
              onUpdateCiteWhy={handleUpdateCiteWhy}
              onSelectRate={handleSelectRate}
              onToggleRateLock={handleToggleRateLock}
              onSelectDuration={handleSelectDuration}
              onUpdateAllocation={handleUpdateAllocation}
              onToggleReject={handleToggleReject}
              onUpdateSignature={handleUpdateSignature}
              onSaveSlip={handleSaveSlip}
              onBackToCouncil={handleBackToCouncil}
              soundEnabled={gameState.soundEnabled}
            />
          )}

        {gameState.screen === 'treasury' && (
          <TreasuryScreen
            gameState={gameState}
            onEditBorrowerSlip={handleEditBorrowerSlipFromTreasury}
            onJumpToCouncilFolder={handleJumpToCouncilFolderFromTreasury}
            onBackToCouncil={handleBackToCouncil}
            onSealPortfolio={handleSealPortfolio}
          />
        )}
      </main>
    </div>
  );
}
