import type { BorrowerScenario, DossierTabName } from '../data/contracts';

export type ScreenMode =
  | 'briefing'
  | 'council_table'
  | 'borrower_workspace'
  | 'treasury';

export type BorrowerTab = 'dossier' | 'map' | 'decision_slip';

/** The only borrower views in Round 2 (the investigation-questions module was retired). */
export const BORROWER_TABS: readonly BorrowerTab[] = ['dossier', 'map', 'decision_slip'];

export type ComplianceStampOption =
  | 'Eligible under the published policy'
  | 'Restricted under the published policy'
  | 'Insufficient evidence for a definitive conclusion';

export interface ManualCalculations {
  fcf: string;
  maxPayment: string;
  paymentBurden: string;
  pd: string;
  lgd: string;
  ltv: string;
  ecl: string;
  expectedNetProfit: string;
}

export type RecheckFlags = Record<keyof ManualCalculations, boolean>;

export interface CitedDocumentEntry {
  cited: boolean;
  why: string;
}

export interface AttachedEvidenceRecord {
  docId: string;
  title: string;
  referenceNumber: string;
  why: string;
}

/**
 * Exact per-borrower saved slip structure requested by specification:
 * {borrower, 8 fields, recheck flags, compliance stamp, attached evidence with why-lines,
 *  rate, rateConfirmed, duration, allocation, rejected, signature, savedAt}
 */
export interface SavedSlipRecord {
  borrower: string;
  fields: ManualCalculations;
  recheckFlags: RecheckFlags;
  complianceStamp: ComplianceStampOption | null;
  attachedEvidence: AttachedEvidenceRecord[];
  rate: number | null;
  rateConfirmed: boolean;
  duration: 3 | 6 | 9 | null;
  allocation: number;
  rejected: boolean;
  signature: string;
  /** Written basis for the decision, as sealed. */
  justification?: string;
  savedAt: string;
}

export interface SavedDecisionSnapshot {
  status: 'Approved' | 'Rejected';
  allocation: number;
  ratePercent: number | null;
  durationMonths: 3 | 6 | 9 | null;
  complianceStamp: ComplianceStampOption | null;
  savedAt: string;
}

export interface BorrowerWorkspaceState {
  borrowerId: string;
  /** Whether the folder has been opened from the Council Table at least once */
  dossierOpened: boolean;
  /** Whether the Dossier left card ("Declared in petition") is collapsed for this borrower */
  leftCardCollapsed?: boolean;
  /** Which of the 7 Dossier tabs have been viewed ("Documents opened: X / 7") */
  openedTabs: DossierTabName[];
  /** Document IDs pinned to the Evidence Tray */
  pinnedDocIds: string[];
  /** Document IDs placed in "Supports my decision" on the Decision Slip with a 1-line Why note */
  citedDocs: Record<string, CitedDocumentEntry>;
  /** Revealed node IDs on the Marauder's Map (starts with only the borrower node) */
  revealedMapNodeIds: string[];
  /** Left Page: 8 manual calculation fields (string so empty is distinct from 0) */
  calculations: ManualCalculations;
  /** Left Page: Per-line "Recheck later" flags toggled by the team */
  recheckFlags: RecheckFlags;
  /** Top Strip: Compliance Assessment stamp */
  complianceStamp: ComplianceStampOption | null;
  /** Right Page: Annual interest rate (5..20), starts null (empty) until player chooses one */
  ratePercent: number | null;
  /** Whether the chosen rate has been confirmed via "Confirm Rate" */
  rateLocked: boolean;
  /** Loan duration in months (3, 6, or 9), starts null */
  durationMonths: 3 | 6 | 9 | null;
  /** Allocation input string (starts empty) */
  allocationInput: string;
  /** Whether "Reject this loan" is confirmed */
  isRejected: boolean;
  /** Legacy: compliance choice restored on Undo Reject. Compliance is now chosen freely when rejecting. */
  complianceBeforeReject?: ComplianceStampOption | null;
  /** Required written justification: the evidence behind the amount (or the rejection). */
  justification: string;
  /** Team investigator signature on the Decision Slip */
  signature: string;
  /** HH:MM timestamp of the most recent draft autosave for this borrower */
  lastDraftSavedAt?: string | null;
  /** Whether the draft has been edited since the slip was last sealed & saved */
  hasUnsavedChanges?: boolean;
  /** Whether the Decision Slip has been sealed & saved */
  slipSaved: boolean;
  /** Snapshot of the saved decision for Council Table & Treasury display */
  savedDecision: SavedDecisionSnapshot | null;
  /** Complete structured saved slip record */
  savedSlipRecord?: SavedSlipRecord | null;
}

export interface GameState {
  screen: ScreenMode;
  activeBorrowerId: string;
  activeBorrowerTab: BorrowerTab;
  activeDossierTab: DossierTabName;
  /** Optional borrower folder highlighted on the Council Table (e.g. when clicked from Treasury) */
  highlightedCouncilBorrowerId: string | null;
  /** Epoch timestamp (ms) when the 45-minute round started, persisted across refreshes */
  roundStartTimestamp: number;
  /** Sound effects toggle (muted by default) */
  soundEnabled: boolean;
  /** Reduced motion toggle */
  reducedMotion: boolean;
  /** Whether the full 1.2s wax seal sequence has already played once in this session */
  hasPlayedFullSlipSealInSession?: boolean;
  /** Whether the final portfolio has been sealed in the Treasury screen */
  portfolioSealed: boolean;
  sealedTimestamp: string | null;
  sealedReferenceCode: string | null;
  borrowers: Record<string, BorrowerWorkspaceState>;
}

export function createInitialCalculations(): ManualCalculations {
  return {
    fcf: '',
    maxPayment: '',
    paymentBurden: '',
    pd: '',
    lgd: '',
    ltv: '',
    ecl: '',
    expectedNetProfit: '',
  };
}

export function createInitialRecheckFlags(): RecheckFlags {
  return {
    fcf: false,
    maxPayment: false,
    paymentBurden: false,
    pd: false,
    lgd: false,
    ltv: false,
    ecl: false,
    expectedNetProfit: false,
  };
}

export function createInitialBorrowerState(
  borrowerId: string,
  scenarios: BorrowerScenario[],
): BorrowerWorkspaceState {
  const scenario = scenarios.find((b) => b.id === borrowerId);
  const firstNodeId = scenario?.mapNodes[0]?.id ?? `${borrowerId}-n1`;

  return {
    borrowerId,
    dossierOpened: false,
    leftCardCollapsed: false,
    openedTabs: ['Loan Petition'],
    pinnedDocIds: [],
    citedDocs: {},
    revealedMapNodeIds: [firstNodeId],
    calculations: createInitialCalculations(),
    recheckFlags: createInitialRecheckFlags(),
    complianceStamp: null,
    ratePercent: null,
    rateLocked: false,
    durationMonths: null,
    allocationInput: '',
    isRejected: false,
    justification: '',
    signature: '',
    lastDraftSavedAt: null,
    hasUnsavedChanges: false,
    slipSaved: false,
    savedDecision: null,
    savedSlipRecord: null,
  };
}

export function createInitialGameState(scenarios: BorrowerScenario[]): GameState {
  if (scenarios.length === 0) throw new Error('Round 2 scenario has no borrowers');
  const borrowers: Record<string, BorrowerWorkspaceState> = {};
  for (const b of scenarios) {
    borrowers[b.id] = createInitialBorrowerState(b.id, scenarios);
  }

  return {
    screen: 'briefing',
    activeBorrowerId: scenarios[0].id,
    activeBorrowerTab: 'dossier',
    activeDossierTab: 'Loan Petition',
    highlightedCouncilBorrowerId: null,
    roundStartTimestamp: Date.now(),
    soundEnabled: false,
    reducedMotion: false,
    hasPlayedFullSlipSealInSession: false,
    portfolioSealed: false,
    sealedTimestamp: null,
    sealedReferenceCode: null,
    borrowers,
  };
}

export type TreasuryRowStatus = 'Not reviewed' | 'In progress' | 'Approved' | 'Rejected';

/**
 * Determines the status of a borrower for the Council Table and Treasury screen:
 * - If slipSaved && savedDecision exists -> 'Approved' or 'Rejected'
 * - Else if dossierOpened or any calculation/stamp/pin/input touched -> 'In progress'
 * - Else -> 'Not reviewed'
 */
export function getBorrowerReviewStatus(bState: BorrowerWorkspaceState): TreasuryRowStatus {
  if (bState.slipSaved && bState.savedDecision) {
    return bState.savedDecision.status;
  }
  const hasCalc = Object.values(bState.calculations).some((val) => val.trim() !== '');
  const hasFlag = Object.values(bState.recheckFlags ?? {}).some(Boolean);
  const hasWork =
    bState.dossierOpened ||
    hasCalc ||
    hasFlag ||
    bState.pinnedDocIds.length > 0 ||
    bState.complianceStamp !== null ||
    bState.ratePercent !== null ||
    bState.durationMonths !== null ||
    bState.allocationInput.trim() !== '' ||
    bState.isRejected;

  return hasWork ? 'In progress' : 'Not reviewed';
}
