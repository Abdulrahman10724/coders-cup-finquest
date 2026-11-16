"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./round-two-replacement.css";
import type {
  BorrowerScenario,
  DossierTabName,
  RoundTwoBootstrap,
  RoundTwoReceipt,
} from "./data/contracts";
import {
  BORROWER_TABS,
  BorrowerTab,
  ComplianceStampOption,
  createInitialGameState,
  createInitialRecheckFlags,
  GameState,
  ManualCalculations,
} from "./types/gameState";
import { soundFX } from "./lib/soundEffects";
import { TopBar } from "./components/TopBar";
import { BriefingScreen } from "./components/BriefingScreen";
import { CouncilTableScreen } from "./components/CouncilTableScreen";
import { DossierScreen } from "./components/DossierScreen";
import { MaraudersMapScreen } from "./components/MaraudersMapScreen";
import { DecisionSlipScreen } from "./components/DecisionSlipScreen";
import { TreasuryScreen } from "./components/TreasuryScreen";
import { roundTwoApi } from "./round-two-api";
import {
  clearDraftBackup,
  readDraftBackup,
  shouldRestoreBackup,
  writeDraftBackup,
} from "./lib/draftBackup";
import {
  ApiError,
  ROUND_ACCESS_CHANGED_EVENT,
  apiRequest,
  isUncertainApiFailure,
} from "@/lib/api/client";
import type { RoundAccessState } from "@/types/api";
import { useOptionalCompetition } from "@/features/competition/competition-provider";

/** A rejected loan is always recorded with the participant classification Restricted. */
const REJECTED_COMPLIANCE: ComplianceStampOption = "Restricted under the published policy";

function getCurrentHHMM(): string {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function restoreServerState(
  scenarios: BorrowerScenario[],
  bootstrap: RoundTwoBootstrap,
): GameState {
  const initial = createInitialGameState(scenarios);
  const saved = bootstrap.draft.interface_state?.game_state as
    | Partial<GameState>
    | undefined;
  const mergedBorrowers = { ...initial.borrowers };
  for (const borrower of scenarios) {
    const saved_value = saved?.borrowers?.[borrower.id];
    if (!saved_value) continue;
    // Legacy drafts may carry answers from the retired question module: drop them.
    const { investigationAnswers: _legacyAnswers, ...value } = saved_value as typeof saved_value & {
      investigationAnswers?: unknown;
    };
    void _legacyAnswers;
    mergedBorrowers[borrower.id] = {
      ...initial.borrowers[borrower.id],
      ...value,
      calculations: {
        ...initial.borrowers[borrower.id].calculations,
        ...(value.calculations ?? {}),
      },
      recheckFlags: {
        ...createInitialRecheckFlags(),
        ...(value.recheckFlags ?? {}),
      },
      citedDocs: value.citedDocs ?? initial.borrowers[borrower.id].citedDocs,
      pinnedDocIds: value.pinnedDocIds ?? initial.borrowers[borrower.id].pinnedDocIds,
    };
  }
  const savedActive = saved?.activeBorrowerId;
  const activeBorrowerId = scenarios.some((item) => item.id === savedActive)
    ? savedActive
    : initial.activeBorrowerId;
  return {
    ...initial,
    ...saved,
    activeBorrowerId: activeBorrowerId ?? initial.activeBorrowerId,
    // A draft saved on the retired "Questions" tab reopens on the dossier.
    activeBorrowerTab: BORROWER_TABS.includes(saved?.activeBorrowerTab as BorrowerTab)
      ? (saved?.activeBorrowerTab as BorrowerTab)
      : initial.activeBorrowerTab,
    borrowers: mergedBorrowers,
    roundStartTimestamp: Date.parse(bootstrap.session.started_at),
    hasPlayedFullSlipSealInSession: false,
    portfolioSealed: Boolean(bootstrap.contract),
    sealedReferenceCode: bootstrap.contract?.receipt_code ?? null,
    sealedTimestamp: bootstrap.contract?.finalized_at
      ? new Date(bootstrap.contract.finalized_at).toLocaleString()
      : null,
  };
}
export type Round3AccessStatus = "idle" | "checking" | "granted" | "locked" | "error";

/** Authoritative read that bypasses the short GET cache. */
function freshBootstrap() {
  return roundTwoApi.bootstrap(new AbortController().signal);
}

export default function App() {
  const [bootstrap, setBootstrap] = useState<RoundTwoBootstrap | null>(null);
  // Authoritative team identity for the default signature (never typed by hand).
  const teamName = useOptionalCompetition()?.me.team?.name?.trim() ?? "";
  const [gameState, setGameState] = useState<GameState>(
    null as unknown as GameState,
  );
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [round3Access, setRound3Access] = useState<RoundAccessState | null>(null);
  const [round3AccessStatus, setRound3AccessStatus] =
    useState<Round3AccessStatus>("idle");
  const mountedRef = useRef(true);
  const revisionRef = useRef(0);
  const skipAutosaveRef = useRef(true);
  const hydratedRef = useRef(false);
  const sealingRef = useRef(false);
  const autosaveTimerRef = useRef<number | null>(null);
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());
  const finalizeKeyRef = useRef<string | null>(null);
  /** Latest on-screen state, and the exact state object last confirmed by the server. */
  const latestStateRef = useRef<GameState | null>(null);
  const lastSavedStateRef = useRef<GameState | null>(null);
  /** Set after sealing a slip so it is persisted without the autosave debounce. */
  const immediateSaveRef = useRef(false);
  const draftIdRef = useRef<string | null>(null);
  const [sealStage, setSealStage] = useState("");
  const borrowers = useMemo(
    () =>
      bootstrap?.scenario.public_content.borrowers.map(
        (item) => item.context,
      ) ?? [],
    [bootstrap],
  );
  const treasuryTotal = Number(
    bootstrap?.scenario.public_content.treasury_amount ?? 400,
  );
  const soundEnabled = gameState?.soundEnabled;

  useEffect(() => {
    const controller = new AbortController();
    roundTwoApi
      .bootstrap(controller.signal)
      .then((data) => {
        const scenarios = data.scenario.public_content.borrowers.map(
          (item) => item.context,
        );
        revisionRef.current = data.draft.revision;
        draftIdRef.current = data.draft.id;
        hydratedRef.current = true;
        // Reload safety: edits that never reached the server (e.g. the page was
        // reloaded during a slow save) are restored from this device and re-saved.
        const backup = data.contract ? null : readDraftBackup(data.draft.id);
        if (data.contract) clearDraftBackup(data.draft.id);
        if (shouldRestoreBackup(backup, data.draft.revision)) {
          skipAutosaveRef.current = false;
          immediateSaveRef.current = true;
          setBootstrap(data);
          setGameState(
            restoreServerState(scenarios, {
              ...data,
              draft: { ...data.draft, interface_state: { game_state: backup.state } },
            }),
          );
          return;
        }
        skipAutosaveRef.current = true;
        setBootstrap(data);
        // lastSavedStateRef stays empty: only a save confirmed in this session
        // may let the seal skip its final save (the server draft's decisions
        // must exactly match what is on screen).
        setGameState(restoreServerState(scenarios, data));
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted)
          setLoadError(
            reason instanceof Error
              ? reason.message
              : "Round 2 could not be loaded.",
          );
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Round 3 access is verified independently of sealing: it never blocks the seal.
  const requestRound3Access = useCallback(
    () =>
      apiRequest<RoundAccessState>("/round-access?requested_round=3", {
        signal: new AbortController().signal,
      }),
    [],
  );
  const applyRound3Access = useCallback((access: RoundAccessState | null) => {
    if (!mountedRef.current) return;
    setRound3Access(access);
    setRound3AccessStatus(
      access === null ? "error" : access.can_access ? "granted" : "locked",
    );
  }, []);

  const refreshRound3Access = useCallback(() => {
    setRound3AccessStatus("checking");
    requestRound3Access().then(applyRound3Access, () => applyRound3Access(null));
  }, [applyRound3Access, requestRound3Access]);

  const contractSealed = Boolean(bootstrap?.contract);
  useEffect(() => {
    // Status reads as "checking" until this resolves (see the TreasuryScreen prop).
    if (!contractSealed) return;
    // Dashboard and navigation pick up the new progression without a reload.
    window.dispatchEvent(new Event(ROUND_ACCESS_CHANGED_EVENT));
    requestRound3Access().then(applyRound3Access, () => applyRound3Access(null));
  }, [applyRound3Access, contractSealed, requestRound3Access]);

  // Sync acoustic engine state
  useEffect(() => {
    if (soundEnabled === undefined) return;
    soundFX.setEnabled(soundEnabled);
  }, [soundEnabled]);

  /**
   * Single serialized write queue for draft saves and finalization. Every API
   * call has a deadline, so each queued write always settles before the next.
   */
  const enqueueWrite = useCallback(<T,>(task: () => Promise<T>): Promise<T> => {
    const operation = saveChainRef.current.catch(() => undefined).then(task);
    saveChainRef.current = operation.then(
      () => undefined,
      () => undefined,
    );
    return operation;
  }, []);

  /** Save exactly `state` using the current authoritative revision. Must run inside the queue. */
  const saveSnapshot = useCallback(
    async (state: GameState) => {
          // Prefer sealed slip snapshots so finalize matches what the team locked in.
          const decisions = borrowers.map((borrower) => {
            const value = state.borrowers[borrower.id];
            const sealed =
              value.slipSaved && value.savedDecision
                ? value.savedDecision
                : null;
            const rejected = sealed
              ? sealed.status === "Rejected"
              : value.isRejected;
            const allocation = rejected
              ? 0
              : sealed
                ? Math.max(0, Number(sealed.allocation) || 0)
                : Math.max(0, Number(value.allocationInput) || 0);
            const ratePercent = rejected
              ? null
              : sealed
                ? sealed.ratePercent
                : value.ratePercent;
            const durationMonths = rejected
              ? null
              : sealed
                ? sealed.durationMonths
                : value.durationMonths;
            const compliance = rejected
              ? REJECTED_COMPLIANCE
              : (sealed?.complianceStamp ?? value.complianceStamp);
            const rateConfirmed = rejected
              ? false
              : Boolean(
                  value.savedSlipRecord?.rateConfirmed ?? value.rateLocked,
                );
            // Custom signature if the team typed one, otherwise the team name.
            // Empty only when no team name is known; the server then signs with
            // the authenticated team's own name.
            const attestation =
              String(
                value.savedSlipRecord?.signature ?? value.signature ?? "",
              ).trim() || teamName;
            return {
              borrower_id: borrower.id,
              rejected,
              allocation: String(allocation),
              annual_interest_rate:
                ratePercent === null ? null : String(ratePercent),
              rate_confirmed: rateConfirmed,
              duration_months: durationMonths,
              compliance_assessment: compliance,
              manual_calculations: value.calculations,
              recheck_flags: value.recheckFlags,
              evidence_citations: borrower.documents
                .filter((doc) => value.citedDocs[doc.id]?.cited)
                .map((doc) => ({
                  document_id: doc.id,
                  why: value.citedDocs[doc.id]?.why ?? "",
                })),
              evidence_pins: value.pinnedDocIds,
              attestation,
              saved: value.slipSaved,
            };
          });
          const saved = await roundTwoApi.saveDraft({
            allocations: Object.fromEntries(
              decisions.map((item) => [item.borrower_id, item.allocation]),
            ),
            justification: "",
            evidence_references: [],
            expected_revision: revisionRef.current,
            decisions,
            interface_state: { game_state: state },
            graph_progress: Object.fromEntries(
              borrowers.map((item) => [
                item.id,
                state.borrowers[item.id].revealedMapNodeIds,
              ]),
            ),
            scenario_version: bootstrap?.scenario.content_version,
          });
          revisionRef.current = saved.revision;
          lastSavedStateRef.current = state;
          const draftId = draftIdRef.current;
          if (draftId) {
            const latest = latestStateRef.current;
            // Keep the local copy only while newer edits are still unsaved.
            writeDraftBackup(draftId, {
              baseRevision: saved.revision,
              dirty: Boolean(latest && latest !== state),
              state: latest ?? state,
            });
          }
          if (mountedRef.current) setSaveError("");
          return saved;
    },
    [borrowers, bootstrap?.scenario.content_version, teamName],
  );

  /**
   * Autosave one snapshot. A stale revision (DRAFT_CONFLICT) or an uncertain
   * failure (timeout / network / 5xx — the write may have committed) is
   * reconciled against the server's current revision and retried once, so a
   * single slow save can never block every later save.
   */
  const autosave = useCallback(
    (snapshot: GameState) =>
      enqueueWrite(async () => {
        if (latestStateRef.current !== snapshot) return; // a newer snapshot will save
        try {
          await saveSnapshot(snapshot);
          return;
        } catch (reason) {
          const recoverable =
            (reason instanceof ApiError && reason.code === "DRAFT_CONFLICT") ||
            isUncertainApiFailure(reason);
          if (!recoverable) throw reason;
        }
        const server = await freshBootstrap();
        if (server.contract) {
          if (mountedRef.current) window.location.reload();
          return;
        }
        revisionRef.current = server.draft.revision;
        await saveSnapshot(latestStateRef.current ?? snapshot);
      }),
    [enqueueWrite, saveSnapshot],
  );

  useEffect(() => {
    if (gameState) latestStateRef.current = gameState;
    if (!hydratedRef.current || !gameState || !bootstrap || gameState.portfolioSealed) return;
    if (sealingRef.current) return;
    if (skipAutosaveRef.current) {
      skipAutosaveRef.current = false;
      return;
    }
    // Local safety copy first: survives a reload even if the network save is slow.
    writeDraftBackup(bootstrap.draft.id, {
      baseRevision: revisionRef.current,
      dirty: true,
      state: gameState,
    });
    const snapshot = gameState;
    const delay = immediateSaveRef.current ? 0 : 800;
    immediateSaveRef.current = false;
    autosaveTimerRef.current = window.setTimeout(() => {
      if (sealingRef.current) return;
      void autosave(snapshot).catch((reason: unknown) => {
        if (!mountedRef.current) return;
        setSaveError(
          reason instanceof ApiError
            ? `Draft not saved: ${reason.message}`
            : reason instanceof Error
              ? `Draft not saved: ${reason.message}`
              : "Draft save failed. Your changes are kept on this device; they will be saved when the connection recovers.",
        );
      });
    }, delay);
    return () => {
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
    };
  }, [autosave, bootstrap, gameState]);

  if (!gameState || !bootstrap) {
    return (
      <div className="round-two-replacement h-[100svh] w-full grid place-items-center bg-[#1C130E] text-[#F4EFE6]">
        <div className="text-center">
          <div className="font-display text-xl text-[#D4AF37]">
            Credit Council records
          </div>
          <p className="mt-2 text-sm">
            {loadError || "Opening the official Round 2 ledger…"}
          </p>
          {loadError ? (
            <button
              className="mt-4 btn-gold-primary px-4 py-2"
              onClick={() => window.location.reload()}
            >
              Try again
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  const activeBorrower =
    borrowers.find((b) => b.id === gameState.activeBorrowerId) ?? borrowers[0];
  const activeBorrowerState = gameState.borrowers[activeBorrower.id];

  // Navigation Handlers
  const handleEnterCouncil = () => {
    setGameState((prev) => ({
      ...prev,
      screen: "council_table",
      highlightedCouncilBorrowerId: null,
    }));
  };

  const handleBackToCouncil = () => {
    setGameState((prev) => ({
      ...prev,
      screen: "council_table",
      highlightedCouncilBorrowerId: null,
    }));
  };

  const handleSelectBorrowerFromCouncil = (borrowerId: string) => {
    setGameState((prev) => {
      const bState = prev.borrowers[borrowerId];
      const openedTabs = bState.openedTabs.includes("Loan Petition")
        ? bState.openedTabs
        : [...bState.openedTabs, "Loan Petition" as DossierTabName];

      return {
        ...prev,
        screen: "borrower_workspace",
        activeBorrowerId: borrowerId,
        activeBorrowerTab: "dossier",
        activeDossierTab: "Loan Petition",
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
      screen: "borrower_workspace",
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
        screen: "borrower_workspace",
        activeBorrowerTab: "dossier",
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
      const combined = Array.from(
        new Set([...bState.revealedMapNodeIds, ...nodeIds]),
      );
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
                why: currentCite?.why ?? "",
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
  const handleUpdateCalculation = (
    field: keyof ManualCalculations,
    value: string,
  ) => {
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
                why: existing?.why ?? "",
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
      // Rejecting needs no other input: the classification becomes Restricted
      // and the earlier choice is kept so Undo Reject restores it.
      const compliance = rejected
        ? REJECTED_COMPLIANCE
        : bState.isRejected
          ? (bState.complianceBeforeReject ?? null)
          : bState.complianceStamp;
      return {
        ...prev,
        borrowers: {
          ...prev.borrowers,
          [bId]: {
            ...bState,
            isRejected: rejected,
            complianceStamp: compliance,
            complianceBeforeReject:
              rejected && !bState.isRejected ? bState.complianceStamp : null,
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

  const handleSaveSlip = (borrowerId?: string) => {
    const nowHHMM = getCurrentHHMM();
    // A sealed slip is persisted right away rather than after the autosave debounce.
    immediateSaveRef.current = true;
    setGameState((prev) => {
      const bId = borrowerId ?? prev.activeBorrowerId;
      const bState = prev.borrowers[bId];
      const scenario = borrowers.find((b) => b.id === bId);
      const allocNum = bState.isRejected
        ? 0
        : Math.max(0, Number(bState.allocationInput) || 0);

      const attachedEvidence = (scenario?.documents ?? [])
        .filter((doc) => bState.citedDocs[doc.id]?.cited)
        .map((doc) => ({
          docId: doc.id,
          title: doc.tab,
          referenceNumber: doc.referenceNumber,
          why: bState.citedDocs[doc.id]?.why ?? "",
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
              status: bState.isRejected ? "Rejected" : "Approved",
              allocation: allocNum,
              ratePercent: bState.isRejected ? null : bState.ratePercent,
              durationMonths: bState.isRejected ? null : bState.durationMonths,
              complianceStamp: bState.isRejected ? REJECTED_COMPLIANCE : bState.complianceStamp,
              savedAt: nowHHMM,
            },
            savedSlipRecord: {
              borrower: scenario?.fullName ?? bId,
              fields: { ...bState.calculations },
              recheckFlags: {
                ...(bState.recheckFlags ?? createInitialRecheckFlags()),
              },
              complianceStamp: bState.isRejected ? REJECTED_COMPLIANCE : bState.complianceStamp,
              attachedEvidence,
              rate: bState.isRejected ? null : bState.ratePercent,
              rateConfirmed: bState.isRejected ? false : bState.rateLocked,
              duration: bState.isRejected ? null : bState.durationMonths,
              allocation: allocNum,
              rejected: bState.isRejected,
              signature: bState.signature.trim() || teamName,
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
      screen: "borrower_workspace",
      activeBorrowerId: borrowerId,
      activeBorrowerTab: "decision_slip",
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
      screen: "council_table",
      highlightedCouncilBorrowerId: borrowerId,
    }));
  };

  const handleSealPortfolio = async () => {
    if (sealingRef.current || gameState.portfolioSealed) return false;
    sealingRef.current = true;
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    try {
      // Mirror backend final validation so the UI surfaces the same blockers before POST.
      const preflight: string[] = [];
      for (const borrower of borrowers) {
        const value = gameState.borrowers[borrower.id];
        const sealed =
          value.slipSaved && value.savedDecision ? value.savedDecision : null;
        if (!value.slipSaved || !sealed) {
          preflight.push(
            `${borrower.fullName}: decision has not been sealed and saved.`,
          );
          continue;
        }
        const rejected = sealed.status === "Rejected";
        const compliance = sealed.complianceStamp ?? value.complianceStamp;
        const rateConfirmed = rejected
          ? true
          : Boolean(value.savedSlipRecord?.rateConfirmed ?? value.rateLocked);
        if (!rejected && !compliance) {
          preflight.push(
            `${borrower.fullName}: compliance assessment is required.`,
          );
        }
        if (!rejected && !rateConfirmed) {
          preflight.push(
            `${borrower.fullName}: interest rate must be confirmed.`,
          );
        }
        if (!rejected && !(Number(sealed.allocation) > 0)) {
          preflight.push(
            `${borrower.fullName}: approved allocation must be positive.`,
          );
        }
      }
      if (preflight.length > 0) {
        setSaveError(preflight[0]);
        return false;
      }

      const sealedState = gameState;

      /** Adopt an authoritative sealed contract from the server. */
      const applySealedContract = (receipt: RoundTwoReceipt) => {
        setGameState((prev) => ({
          ...prev,
          portfolioSealed: true,
          sealedTimestamp: new Date(receipt.finalized_at).toLocaleString(),
          sealedReferenceCode: receipt.receipt_code ?? receipt.id,
        }));
        setBootstrap((prev) =>
          prev
            ? {
                ...prev,
                contract: receipt,
                session: { ...prev.session, status: "finalized" },
              }
            : prev,
        );
        setSaveError("");
        if (draftIdRef.current) clearDraftBackup(draftIdRef.current);
        // Round 3 access refreshes via the contract effect, independently of sealing.
      };

      /** Restore a server-sealed contract (e.g. after an uncertain finalize). */
      const restoreFromServer = (data: RoundTwoBootstrap) => {
        revisionRef.current = data.draft.revision;
        skipAutosaveRef.current = true;
        setBootstrap(data);
        setGameState(
          restoreServerState(
            data.scenario.public_content.borrowers.map((item) => item.context),
            data,
          ),
        );
        setSaveError("");
        if (data.contract) clearDraftBackup(data.draft.id);
        // Round 3 access refreshes via the contract effect, independently of sealing.
      };

      /** After an uncertain finalize the server may still be committing: ask a few times. */
      const findSealedContract = async (): Promise<RoundTwoBootstrap | null> => {
        for (let attempt = 0; attempt < 4; attempt += 1) {
          if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 3_000));
          try {
            const data = await freshBootstrap();
            if (data.contract) return data;
          } catch {
            /* keep checking */
          }
        }
        return null;
      };

      type SealOutcome =
        | { kind: "sealed"; receipt: RoundTwoReceipt }
        | { kind: "restored"; data: RoundTwoBootstrap }
        | { kind: "failed"; message: string };

      // The final save and finalize run as ONE task on the serialized write queue:
      // no autosave can interleave, and any earlier in-flight write settles first.
      const outcome = await enqueueWrite(async (): Promise<SealOutcome> => {
        // 1. Persist exactly the decisions on screen and obtain a confirmed revision.
        let confirmedRevision: number | null = null;
        try {
          if (lastSavedStateRef.current === sealedState && revisionRef.current >= 1) {
            // Exactly these decisions are already saved: skip a redundant round trip.
            confirmedRevision = revisionRef.current;
          } else {
            setSealStage("Saving your final decisions…");
            confirmedRevision = (await saveSnapshot(sealedState)).revision;
          }
        } catch (saveReason) {
          const conflict =
            saveReason instanceof ApiError && saveReason.code === "DRAFT_CONFLICT";
          if (saveReason instanceof ApiError && saveReason.code === "ALREADY_FINALIZED") {
            const data = await freshBootstrap();
            if (data.contract) return { kind: "restored", data };
          }
          if (!conflict && !isUncertainApiFailure(saveReason)) throw saveReason;
          // Uncertain or stale write: reconcile against the authoritative draft.
          let server: RoundTwoBootstrap;
          try {
            server = await freshBootstrap();
          } catch {
            return {
              kind: "failed",
              message:
                "Your latest decisions could not be confirmed as saved. Check your connection and select Seal again.",
            };
          }
          if (server.contract) return { kind: "restored", data: server };
          revisionRef.current = server.draft.revision;
          try {
            confirmedRevision = (await saveSnapshot(sealedState)).revision;
          } catch (retryReason) {
            return {
              kind: "failed",
              message:
                retryReason instanceof ApiError && retryReason.code === "DRAFT_CONFLICT"
                  ? "The team draft is being changed elsewhere. Reload, review the decisions and seal again."
                  : "Your latest decisions could not be confirmed as saved. Check your connection and select Seal again.",
            };
          }
        }
        if (!Number.isInteger(confirmedRevision) || (confirmedRevision ?? 0) < 1) {
          return {
            kind: "failed",
            message:
              "The saved draft revision is missing. Wait for the draft to save, then seal again.",
          };
        }

        // 2. Finalize with the confirmed revision. The idempotency key is reused
        //    across retries so a replay can never create a second contract.
        if (finalizeKeyRef.current === null) {
          finalizeKeyRef.current = crypto.randomUUID();
        }
        setSealStage("Sealing the contract and recording your Round 2 submission…");
        try {
          const receipt = await roundTwoApi.finalize({
            idempotency_key: finalizeKeyRef.current,
            expected_revision: confirmedRevision as number,
          });
          return { kind: "sealed", receipt };
        } catch (finalizeReason) {
          if (
            finalizeReason instanceof ApiError &&
            finalizeReason.code === "ALREADY_FINALIZED"
          ) {
            try {
              const data = await freshBootstrap();
              if (data.contract) return { kind: "restored", data };
            } catch {
              /* fall through to the error below */
            }
            return {
              kind: "failed",
              message:
                "Portfolio was already sealed, but the receipt could not be reloaded. Refresh the page.",
            };
          }
          if (isUncertainApiFailure(finalizeReason)) {
            // The request may have committed: ask the server before any retry.
            setSealStage("Confirming the seal with the server…");
            const data = await findSealedContract();
            if (data) return { kind: "restored", data };
            return {
              kind: "failed",
              message:
                (finalizeReason instanceof ApiError && finalizeReason.status >= 500
                  ? finalizeReason.message
                  : "The seal request did not complete.") +
                " Your decisions are saved — select Seal again to retry.",
            };
          }
          // Definitive refusal: nothing was created, so a fresh key is safe next time.
          finalizeKeyRef.current = null;
          throw finalizeReason;
        }
      });

      if (outcome.kind === "sealed") {
        applySealedContract(outcome.receipt);
        return true;
      }
      if (outcome.kind === "restored") {
        restoreFromServer(outcome.data);
        return Boolean(outcome.data.contract);
      }
      setSaveError(outcome.message);
      return false;
    } catch (reason) {
      setSealStage("");
      const message =
        reason instanceof ApiError
          ? reason.code === "DRAFT_CONFLICT"
            ? "The saved draft is outdated. Refresh your data and retry."
            : reason.message
          : reason instanceof Error
            ? reason.message
            : "The portfolio could not be finalized.";
      setSaveError(message);
      return false;
    } finally {
      setSealStage("");
      sealingRef.current = false;
    }
  };

  const handleResetDemo = () => {
    window.location.reload();
  };

  return (
    <div
      className={`round-two-replacement h-[100svh] w-full min-w-0 overflow-hidden flex flex-col bg-[#1C130E] text-[#F4EFE6] ${
        gameState.reducedMotion ? "reduce-motion" : ""
      }`}
    >
      {/* Slim 56px Top Navigation Bar */}
      <TopBar
        gameState={gameState}
        borrowers={borrowers}
        publishedPolicy={bootstrap.scenario.public_content.published_policy}
        sessionEndsAt={bootstrap.session.ends_at}
        serverNow={bootstrap.session.server_now}
        onBackToCouncil={handleBackToCouncil}
        onSelectBorrowerTab={handleSelectBorrowerTab}
        onOpenTreasury={() =>
          setGameState((prev) => ({ ...prev, screen: "treasury" }))
        }
        onToggleSound={() =>
          setGameState((prev) => ({
            ...prev,
            soundEnabled: !prev.soundEnabled,
          }))
        }
        onToggleReducedMotion={() =>
          setGameState((prev) => ({
            ...prev,
            reducedMotion: !prev.reducedMotion,
          }))
        }
        onResetDemo={handleResetDemo}
        onJumpToDossierTab={handleSelectDossierTab}
      />

      {saveError ? (
        <div
          role="alert"
          className="absolute top-16 right-4 z-50 max-w-md border border-[#D4AF37] bg-[#2A1D17] px-4 py-2 text-sm text-[#F4EFE6] shadow-xl"
        >
          {saveError}
        </div>
      ) : null}

      {/* Active Screen Viewport (Fits 1366x768 without scrolling the page) */}
      <main className="flex-1 min-h-0 w-full overflow-hidden relative">
        {" "}
        {gameState.screen === "briefing" && (
          <BriefingScreen
            onEnterCouncil={handleEnterCouncil}
            soundEnabled={gameState.soundEnabled}
          />
        )}
        {gameState.screen === "council_table" && (
          <CouncilTableScreen
            gameState={gameState}
            borrowers={borrowers}
            treasuryTotal={treasuryTotal}
            onSelectBorrower={handleSelectBorrowerFromCouncil}
            onOpenTreasury={() =>
              setGameState((prev) => ({ ...prev, screen: "treasury" }))
            }
          />
        )}
        {gameState.screen === "borrower_workspace" &&
          gameState.activeBorrowerTab === "dossier" && (
            <DossierScreen
              key={activeBorrower.id}
              borrower={activeBorrower}
              borrowerState={activeBorrowerState}
              activeTab={gameState.activeDossierTab}
              onSelectTab={handleSelectDossierTab}
              onMarkTabOpened={handleMarkTabOpened}
              onTogglePinDoc={handleTogglePinDoc}
              onSetLeftCardCollapsed={handleSetLeftCardCollapsed}
              onOpenMap={() => handleSelectBorrowerTab("map")}
              onOpenDecisionSlip={() =>
                handleSelectBorrowerTab("decision_slip")
              }
              soundEnabled={gameState.soundEnabled}
            />
          )}
        {gameState.screen === "borrower_workspace" &&
          gameState.activeBorrowerTab === "map" && (
            <MaraudersMapScreen
              key={activeBorrower.id}
              borrower={activeBorrower}
              borrowers={borrowers}
              borrowerState={activeBorrowerState}
              onRevealNodeIds={handleRevealMapNodes}
              onOpenDossierDocument={handleSelectDossierTab}
              onTogglePinDoc={handleTogglePinDoc}
              onCiteDocInSlip={handleCiteDocFromMap}
              onOpenDecisionSlip={() =>
                handleSelectBorrowerTab("decision_slip")
              }
              soundEnabled={gameState.soundEnabled}
            />
          )}
        {gameState.screen === "borrower_workspace" &&
          gameState.activeBorrowerTab === "decision_slip" && (
            <DecisionSlipScreen
              defaultSignature={teamName}
              key={activeBorrower.id}
              borrower={activeBorrower}
              borrowers={borrowers}
              treasuryTotal={treasuryTotal}
              borrowerState={activeBorrowerState}
              allBorrowers={gameState.borrowers}
              portfolioSealed={gameState.portfolioSealed}
              hasPlayedFullSlipSealInSession={Boolean(
                gameState.hasPlayedFullSlipSealInSession,
              )}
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
        {gameState.screen === "treasury" && (
          <TreasuryScreen
            gameState={gameState}
            borrowers={borrowers}
            treasuryTotal={treasuryTotal}
            onEditBorrowerSlip={handleEditBorrowerSlipFromTreasury}
            onJumpToCouncilFolder={handleJumpToCouncilFolderFromTreasury}
            onBackToCouncil={handleBackToCouncil}
            onSealPortfolio={handleSealPortfolio}
            sealError={saveError}
            sealProgress={sealStage}
            sealBlockedMessage={
              bootstrap.sealing && !bootstrap.sealing.available
                ? bootstrap.sealing.message ??
                  "Round 2 content is not ready for sealing. Ask the organizer to publish the current scenario."
                : null
            }
            round3Access={round3Access}
            round3AccessStatus={
              round3AccessStatus === "idle" && gameState.portfolioSealed
                ? "checking"
                : round3AccessStatus
            }
            onRetryRound3Access={refreshRound3Access}
          />
        )}
      </main>
    </div>
  );
}
