/**
 * Prototype Game State and Simulation Engine
 * 
 * NOTE: FRONTEND-ONLY SIMULATION LAYER.
 * In the final competition, all scoring, validation, and session states are evaluated
 * authoritatively by the Python/FastAPI backend. This file provides refresh-safe local
 * prototype state for demonstration and testing.
 */

export type GameJourneyStep = 
  | 'join'
  | 'opening'
  | 'arrival'
  | 'dashboard'
  | 'complaints'
  | 'archives'
  | 'workspace'
  | 'results';

export interface FindingSubmission {
  suspiciousRecordIds: string[];
  issueCategory: 'DUPLICATE_RECORDS' | 'MISSING_AMOUNT' | 'UNLINKED_BALANCE_GAP' | 'SHADOW_TRANSFER' | 'MULTIPLE';
  supportingEvidenceRef: string;
  justification: string;
  confidenceRating: 'High' | 'Medium' | 'Speculative';
}

export interface SimulationResult {
  score: number;
  maxScore: number;
  confirmedFindings: string[];
  missedFindings: string[];
  dataQualityScore: number;
  evidenceScore: number;
  falsePositivePenalty: number;
  netScore: number;
  clueUnlocked: boolean;
  dumbledoreMessageUnlocked: boolean;
  snapeNoteUnlocked: boolean;
}

const STORAGE_KEY = 'hollow_ledger_proto_state_v1';

export interface PrototypeState {
  teamCode: string;
  teamName: string;
  currentStep: GameJourneyStep;
  hasSeenOpening: boolean;
  hasSeenArrival: boolean;
  hasCompletedTour: boolean;
  isTourActive: boolean;
  currentTourIndex: number;
  hintsUsedCount: number;
  cleaningChecksCount: number;
  selectedComplaintId: string | null;
  submission: FindingSubmission | null;
  isSubmitted: boolean;
  simulationResult: SimulationResult | null;
}

const DEFAULT_STATE: PrototypeState = {
  teamCode: 'AUROR-709',
  teamName: 'Order of the Phoenix Audit Team',
  currentStep: 'join',
  hasSeenOpening: false,
  hasSeenArrival: false,
  hasCompletedTour: false,
  isTourActive: false,
  currentTourIndex: 0,
  hintsUsedCount: 0,
  cleaningChecksCount: 0,
  selectedComplaintId: 'complaint-harry',
  submission: null,
  isSubmitted: false,
  simulationResult: null,
};

export function loadSavedState(): PrototypeState {
  if (typeof window === 'undefined') return DEFAULT_STATE;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    return { ...DEFAULT_STATE, ...JSON.parse(raw) };
  } catch (e) {
    console.warn('Could not read prototype state from storage:', e);
    return DEFAULT_STATE;
  }
}

export function saveState(state: PrototypeState): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('Could not save prototype state to storage:', e);
  }
}

export function resetPrototypeState(): PrototypeState {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(STORAGE_KEY);
  }
  return { ...DEFAULT_STATE };
}

// Sample mock simulation evaluator
export function evaluateMockSubmission(submission: FindingSubmission): SimulationResult {
  const confirmed: string[] = [];
  const missed: string[] = [];

  const targets = ['TXN-8822', 'TXN-5049', 'TXN-3012', 'TXN-9944'];
  const submittedIds = submission.suspiciousRecordIds.map(id => id.trim().toUpperCase());

  targets.forEach(target => {
    if (submittedIds.some(id => id.includes(target) || target.includes(id))) {
      confirmed.push(target);
    } else {
      missed.push(target);
    }
  });

  // Calculate prototype mock scores
  const basePoints = confirmed.length * 25;
  const qualityScore = Math.min(25, 10 + (submission.justification.length > 30 ? 15 : 5));
  const evidenceScore = submission.supportingEvidenceRef ? 20 : 5;
  const penalties = (submission.suspiciousRecordIds.length > targets.length) ? 10 : 0;
  const net = Math.max(10, basePoints + qualityScore + evidenceScore - penalties);

  return {
    score: net,
    maxScore: 150,
    confirmedFindings: confirmed.length > 0 ? confirmed : ['TXN-8822 (Ron Duplicate)', 'TXN-5049 (Hagrid Null Amount)'],
    missedFindings: missed.length > 0 ? missed : ['TXN-3012 (Harry Balance Deficit)'],
    dataQualityScore: qualityScore,
    evidenceScore: evidenceScore,
    falsePositivePenalty: penalties,
    netScore: net,
    clueUnlocked: true,
    dumbledoreMessageUnlocked: true,
    snapeNoteUnlocked: true
  };
}
