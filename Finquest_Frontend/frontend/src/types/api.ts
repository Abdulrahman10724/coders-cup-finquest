export interface HealthResponse { status: "ok"; service: "finquest-api"; api_version: "v1"; scope: "process-only" }
export interface ApiErrorResponse { error: { code: string; message: string; request_id: string } }
export type RoundState = "upcoming" | "locked" | "active" | "completed" | "closed";
export interface TeamMember { user_id: string; display_name: string; role: "member" | "captain" }
export interface Team { id: string; name: string; status: string; role: string; members: TeamMember[] }
export interface MeResponse { profile: { user_id: string; email: string | null; display_name: string; intro_completed_at: string | null }; team: Team; server_time: string }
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
