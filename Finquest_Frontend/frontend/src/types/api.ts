export interface HealthResponse { status: "ok"; service: "finquest-api"; api_version: "v1"; scope: "process-only" }
export interface ApiErrorResponse { error: { code: string; message: string; request_id: string } }
export type RoundState = "upcoming" | "locked" | "active" | "completed" | "closed";
export interface TeamMember { user_id: string; display_name: string; role: "member" | "captain" }
export interface Team { id: string; name: string; status: string; role: string; members: TeamMember[] }
export interface MeResponse { profile: { user_id: string; email: string | null; display_name: string; intro_completed_at: string | null }; team: Team; server_time: string }
export interface RoundAccessState {
  requested_round: number;
  current_allowed_round: 1 | 2 | 3;
  can_access: boolean;
  progression_enforced: boolean;
  redirect_path: "/round-1" | "/round-2" | "/round-3";
  /** The team sealed Round 3 (final treasury statement or time-up auto-submit). */
  round3_complete?: boolean;
}
export interface RoundSummary {
  id: string; slug: string; title: string; sequence: number; state: RoundState;
  starts_at: string | null; ends_at: string | null; story_summary: string; objective: string;
  challenge_count: number; submitted_count: number;
}
export interface Challenge {
  id: string; slug: string; round_id: string; title: string; description: string; provider: string;
  briefing: string; deliverables: string[]; evaluation_criteria: string[]; configuration: {
    answer_schema?: Record<string, "integer" | "string" | "string[]">; accepted_files?: string[];
  }; dataset_id: string | null; deadline: string | null; submission_status: string | null;
}
export interface RoundDetail extends RoundSummary { challenges: Challenge[] }
export interface Dataset {
  id: string; name: string; round_id: string; round_title: string; challenge_id: string | null;
  description: string; original_filename: string; media_type: string; size_bytes: number | null;
  row_count: number | null; column_count: number | null;
}
export interface DatasetPreview {
  dataset: Dataset; columns: string[]; rows: Record<string, string | null>[];
  offset: number; limit: number; returned: number; total_rows: number | null;
}
export interface EvidenceFile { id: string; original_filename: string; media_type: string; size_bytes: number; created_at: string }
export interface SubmissionDraft {
  id: string; challenge_id: string; challenge_title: string; structured_answer: Record<string, unknown>;
  code: string | null; revision: number; updated_at: string; files: EvidenceFile[];
}
export interface SubmissionRecord {
  id: string; challenge_id: string; challenge_title: string; version: number; status: string;
  structured_answer: Record<string, unknown>; submitted_at: string; files: EvidenceFile[];
}
export interface SubmissionsResponse { drafts: SubmissionDraft[]; submissions: SubmissionRecord[] }
export interface StoryEvent {
  id: string; round_id: string | null; event_type: string; title: string; content: string;
  speaker: string; visibility: string; published_at: string; read_at: string | null;
}

export type ExecutionStatus =
  | "queued"
  | "preparing"
  | "running"
  | "succeeded"
  | "failed"
  | "timed_out"
  | "cancelled"
  | "infrastructure_error";

export interface ExecutionDataset {
  id: string;
  alias: string;
  path: string;
}

export interface ExecutionRecord {
  execution_id: string;
  challenge_id: string;
  round_id: string;
  status: ExecutionStatus;
  runtime: "python";
  runtime_identifier: string;
  created_at: string;
  claimed_at: string | null;
  started_at: string | null;
  finished_at: string | null;
  cancel_requested: boolean;
  error_category: string | null;
  datasets: ExecutionDataset[];
}

export interface ExecutionArtifact {
  id: string;
  filename: string;
  media_type: string;
  size_bytes: number;
  sha256: string;
}

export interface ExecutionResult {
  execution_id: string;
  status: ExecutionStatus;
  stdout: string;
  stderr: string;
  exit_code: number | null;
  duration_ms: number;
  runtime_identifier: string;
  output_truncated: boolean;
  resource_usage: Record<string, unknown>;
  error_category: string | null;
  artifacts: ExecutionArtifact[];
}

export interface ExecutionHistory {
  items: ExecutionRecord[];
  limit: number;
  offset: number;
  total: number;
}

export interface ExecutionReadiness {
  available: boolean;
  runtime_identifier: string;
  ready_workers: number;
  last_heartbeat_at: string | null;
}

export interface ExecutionCreate {
  challenge_id: string;
  language: "python";
  source_code: string;
  dataset_ids: string[];
}

export interface SignedArtifactDownload {
  url: string;
  expires_in: number;
  filename: string;
}

export interface WorkbenchExportedFile {
  filename: string;
  media_type: string;
  size_bytes: number;
  sha256: string;
  row_count: number;
  content: string;
}

export interface WorkbenchRunResponse {
  execution_id: string;
  status: ExecutionStatus;
  stdout: string;
  stderr: string;
  exit_code: number | null;
  duration_ms: number;
  runtime_identifier: string;
  output_truncated: boolean;
  error_category: string | null;
  exported_files: WorkbenchExportedFile[];
}

export interface OfficialTimersResponse {
  server_time: string;
  active_round_sequence?: number | null;
  effective_deadline?: string | null;
  remaining_seconds?: number | null;
  state?: string;
  /** The single competition clock (admin timer) shared by all rounds. */
  clock?: { state: "locked" | "open" | "paused" | "closed"; deadline: string | null; remaining_seconds: number; revision: number };
  rounds: Array<{
    round_id: string;
    sequence: number;
    title: string;
    state: string;
    effective_deadline: string | null;
    remaining_seconds: number | null;
  }>;
}

export interface RoundTwoBorrower {
  id: string; key: string; name: string; requested_amount: string;
  minimum_loan: string; maximum_loan: string | null; dataset_id: string | null;
  context: Record<string, unknown>;
}

export interface RoundTwoScenario {
  id: string; content_version_id: string; content_key: string; content_version: number;
  ruleset_version: string; round_id: string; challenge_id: string; currency_unit: string;
  treasury_amount: string; amount_policy: "integer" | "fractional"; allow_partial: boolean;
  minimum_loan: string; maximum_loan: string | null; reserve_requirement: string;
  interest_policy: Record<string, unknown>; required_submission_fields: string[];
  borrowers: RoundTwoBorrower[];
}

export interface FinancialCalculation {
  total_allocated: string; remaining_treasury: string; treasury_utilization: string;
  borrower_shortfalls: Record<string, string>;
}

export interface RoundTwoDraft {
  id: string; team_id: string; scenario_id: string; content_version_id: string;
  allocations: Record<string, string>; justification: string; evidence_references: string[];
  revision: number; updated_at: string; calculations: FinancialCalculation;
}

export interface LoanLine {
  borrower_id: string; borrower_key: string; requested_amount: string;
  approved_amount: string; shortfall: string;
}

export interface RoundTwoContract {
  id: string; team_id: string; scenario_id: string; content_version_id: string;
  draft_revision: number; currency_unit: string; treasury_amount: string;
  total_allocated: string; remaining_treasury: string; treasury_utilization: string;
  justification: string; evidence_references: string[]; evaluation_status: "pending";
  finalized_at: string; lines: LoanLine[]; baseline_id: string;
}

export type TreasuryToolStatus = "available" | "locked" | "unreleased";
export interface TreasuryToolSummary {
  id: string; key: string; title: string; status: TreasuryToolStatus;
  interaction_type: string | null; description: string | null; icon_key: string | null;
  content_version: number | null; capabilities: string[]; available_actions: string[];
}
export interface TreasuryToolRegistry {
  scenario_id: string; content_version_id: string; content_version: number;
  tools: TreasuryToolSummary[];
}
export interface TreasuryToolData {
  tool_id: string; tool_key: string; scenario_id: string; content_version_id: string;
  content_version: number; subject_id: string | null; data: Record<string, unknown>;
  evidence_references: string[]; warnings: string[];
}
export interface TreasuryEvidence {
  id: string; title: string; type: string; subject_key: string | null;
  provenance: string; verification_status: string; source_kind: string;
  metadata: Record<string, unknown>;
}
export interface InvestigationNote {
  id: string; team_id: string; scenario_id: string; content_version_id: string;
  tool_key: string; subject_key: string | null; observation: string;
  evidence_references: string[]; author_user_id: string; revision: number;
  created_at: string; updated_at: string;
}
export interface StrategyRecord {
  id: string; team_id: string; scenario_id: string; content_version_id: string;
  name: string; allocations: Record<string, string>; assumptions: Record<string, unknown>;
  calculations: FinancialCalculation; revision: number; created_at: string; updated_at: string;
}
export interface SignedTreasuryDownload { url: string; expires_in: number }

export type RoundThreeStationId = "gold-flow" | "bank-run" | "debt-recovery" | "emergency-auction" | "vault-defense";
export type CrisisActionKind = "route_gold" | "pay_obligation" | "draw_financing" | "recover_debt" | "sell_asset" | "deploy_defense";
export interface CrisisAction {
  action_id?: string; kind: CrisisActionKind; amount?: string; borrower_id?: string;
  asset_key?: string; source_id?: string; target_id?: string; resource_id?: string;
  option_id?: string; depends_on?: string[];
}
export interface RoundThreeChapter {
  key: string; title?: string; objective?: string; stations?: RoundThreeStationId[];
  objectives?: Array<{ key: string; metric: string; comparator: "gte" | "lte"; threshold: string }>;
}
export interface RoundThreeScenario {
  id: string; content_version: number; ruleset_version: string;
  current_chapter: RoundThreeChapter | null; allowed_action_categories: CrisisActionKind[];
  released_events: Array<Record<string, unknown>>;
}
export interface CrisisState {
  session_id: string; scenario_id: string; state_revision: number; current_chapter_key: string;
  current_turn: number; turn_status: string; source_contract_id: string;
  source_round2_content_version_id: string; source_round2_ruleset_version: string;
  round3_ruleset_version: string; state: Record<string, unknown>; available_liquidity: string;
  public_scenario: RoundThreeScenario;
}
export interface StationContract {
  scenario_id: string; content_version: number; chapter_id: string; turn_id: number;
  state_revision: number; station_id: RoundThreeStationId; objects: Record<string, unknown>;
  available_actions: CrisisActionKind[]; constraints: string[];
  objectives: Array<Record<string, unknown>>; known_events: Array<Record<string, unknown>>;
  warnings: string[]; financial_summary: Record<string, string>;
}
export interface CrisisPreviewResponse { state: CrisisState; ledger_preview: Array<Record<string, unknown>> }
export interface CrisisReceipt { receipt_id: string; state: CrisisState; idempotent_replay: boolean }
export interface CrisisHistoryEntry {
  id: string; expected_revision: number; resulting_revision: number; action_plan: Array<Record<string, unknown>>;
  before_state: Record<string, unknown>; after_state: Record<string, unknown>; actor_user_id: string;
  committed_at: string; ledger: Array<Record<string, unknown>>;
}
