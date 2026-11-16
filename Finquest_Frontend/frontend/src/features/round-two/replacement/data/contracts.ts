export type DossierTabName =
  | "Loan Petition"
  | "Supplier Contract"
  | "Financial Statement"
  | "Collateral Register"
  | "Bank Statement"
  | "Historical Transaction Extract"
  | "Monthly Records";
export const DOSSIER_TAB_ORDER: DossierTabName[] = [
  "Loan Petition", "Supplier Contract", "Financial Statement", "Collateral Register",
  "Bank Statement", "Historical Transaction Extract", "Monthly Records",
];

export interface DocumentFieldItem {
  id: string; label: string; value: string; refCode?: string;
  linkedTab?: DossierTabName; lensFinePrint?: string;
}
export interface MonthlyRecordRow { month: string; cashIn: number; cashOut: number; debtPayments: number; closingBalance: number }
export interface BorrowerDocument {
  id: string; tab: DossierTabName; title: string; referenceNumber: string; date: string;
  issuer: string; sealText: string; introText: string; fields: DocumentFieldItem[];
  monthlyRows?: MonthlyRecordRow[]; signature: string;
}
export type MapColumnIndex = 0 | 1 | 2 | 3 | 4;
export interface MapNode { id: string; name: string; shortId: string; aliases: string[]; column: MapColumnIndex; row: 0 | 1 | 2; initialRevealed?: boolean }
export type EdgeVerb = "PAYS →" | "OWNS" | "GUARANTEES" | "FAMILY OF" | "APPEARS IN";
export type EdgeFilterCategory = "Ownership" | "Supplier relationships" | "Transactions" | "Guarantees" | "Historical references";
export type EdgeVerificationStatus = "Verified" | "Unverified" | "Conflicting";
export interface MapEdge {
  id: string; fromNodeId: string; toNodeId: string; verb: EdgeVerb; paymentDetail?: string;
  category: EdgeFilterCategory; hoverSentence: string; sourceDocId: string; sourceTab: DossierTabName;
  referenceNumber: string; date: string; verificationStatus: EdgeVerificationStatus; thumbnailExcerpt: string;
}
export interface BorrowerScenario {
  id: string; borrowerId: string; name: string; fullName: string; enterpriseName: string; applicationRef: string;
  vaultRef: string; oneLinePurpose: string; sealMotif: "loom" | "pickaxe" | "leaf" | "astrolabe" | "horology" | "wheel";
  sealColor: string; folderTiltDeg: number;
  declaredPetition: { requestedLoan: number; monthlyIncome: number; monthlyExpenses: number; existingDebt: number; remainingIncome: number; creditScore: number; collateralValue: number; collateralItem: string };
  documents: BorrowerDocument[]; mapNodes: MapNode[]; mapEdges: MapEdge[];
}
export type InvestigationAnswerType = "numeric" | "single_select" | "multi_select" | "evidence_reference" | "short_text";
export interface InvestigationQuestion {
  id: string;
  borrower_id: string;
  prompt: string;
  answer_type: InvestigationAnswerType;
  validation: { minimum?: number; maximum?: number; maximum_length?: number; allowed_values?: string[] };
  evidence_document_ids: string[];
  calculation_required?: boolean;
}

export interface PolicyClause { id: string; clauseNumber: string; title: string; body: string }
export interface PublishedBorrower { id: string; key: string; name: string; requested_amount: string; context: BorrowerScenario }
export interface RoundTwoPublicContent {
  schema_version: "round2-scenario-v2"; treasury_amount: string; ruleset_version: string;
  dossier_tabs: DossierTabName[]; published_policy: PolicyClause[]; borrowers: PublishedBorrower[];
  investigation_question_bank?: InvestigationQuestion[];
  financial_rules: { round_duration_seconds: number; [key: string]: unknown };
}

export interface BackendDecision {
  borrower_id: string; rejected: boolean; allocation: string; annual_interest_rate: string | null;
  rate_confirmed: boolean; duration_months: 3 | 6 | 9 | null; compliance_assessment: string | null;
  manual_calculations: Record<string, string>; recheck_flags: Record<string, boolean>;
  evidence_citations: Array<{ document_id: string; why: string }>; evidence_pins: string[];
  attestation: string; saved: boolean;
}
export interface RoundTwoBackendDraft {
  id: string; revision: number; allocations: Record<string, string>; decisions: BackendDecision[];
  interface_state: { game_state?: unknown }; graph_progress: Record<string, string[]>; updated_at: string;
}
export interface RoundTwoReceipt {
  id: string; receipt_code: string | null; finalized_at: string; total_allocated: string;
  remaining_treasury: string; ruleset_version: string; lines: unknown[];
}
export interface RoundTwoBootstrap {
  schema_version: "round2-bootstrap-v1";
  scenario: { content_version: number; ruleset_version: string; public_content: RoundTwoPublicContent };
  session: { id: string; started_at: string; ends_at: string; status: "active" | "expired" | "finalized"; server_now: string };
  draft: RoundTwoBackendDraft;
  contract: RoundTwoReceipt | null;
  /** Server readiness flag: false when the published content cannot be sealed. */
  sealing?: { available: boolean; code: string | null; message: string | null } | null;
}

export const MAP_COLUMN_TITLES: Record<MapColumnIndex, string> = {
  0: "Borrower", 1: "Enterprise", 2: "Supplier & Kin", 3: "Payment Account", 4: "Historical Record",
};
