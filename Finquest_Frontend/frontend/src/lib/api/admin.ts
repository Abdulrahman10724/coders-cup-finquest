import { apiRequest } from "@/lib/api/client";

export type AdminRole = "super_admin" | "organizer" | "judge" | "support";
export interface AdminIdentity { user_id: string; email: string | null; role: AdminRole }
export interface AdminTeam {
  id: string; name: string; status: string; login_id: string | null; login_status: string | null;
  team_password?: string | null;
  captain: string | null; captain_email?: string | null; member_count: number; created_at?: string; round_1_status: string; round_2_status: string;
  round_3_status: string; round_1_score?: number | null; last_activity_at: string | null;
}
export interface CredentialIssue { team_id: string; team_name: string; login_id: string; temporary_password: string; login_url: string }
export interface RoundControl {
  round_id: string; sequence: number; slug: string; title: string; state: string; revision: number;
  allocated_minutes: number | null; started_at: string | null; paused_at: string | null;
  effective_deadline: string | null; extension_seconds: number;
}

export interface CompetitionTimerState {
  state: "locked" | "open" | "paused" | "closed";
  total_duration_minutes: number;
  started_at: string | null;
  paused_at: string | null;
  accumulated_pause_seconds: number;
  extension_seconds: number;
  effective_deadline: string | null;
  remaining_seconds: number;
  active_round_sequence: number;
  active_round_id: string | null;
  active_round_title: string;
  revision: number;
  server_time: string;
  rounds: Array<{
    round_id: string;
    sequence: number;
    slug: string;
    title: string;
    state: string;
    is_active: boolean;
    revision: number;
    effective_deadline: string | null;
  }>;
}

export interface LeaderboardEntry {
  rank: number;
  team_id: string;
  team_name: string;
  login_id: string | null;
  status: string;
  round_1_score: number | null;
  round_2_score: number | null;
  round_3_score: number | null;
  round_1_status: string;
  round_2_status: string;
  round_3_status: string;
  total_score: number;
  completed_rounds: number;
}

export interface LeaderboardResponse {
  leaderboard: LeaderboardEntry[];
  latest_publication: Record<string, unknown> | null;
  server_time: string;
}

export const adminApi = {
  me: () => apiRequest<AdminIdentity>("/admin/me"),
  dashboard: () => apiRequest<Record<string, unknown>>("/admin/dashboard"),
  teams: (search = "") => {
    const params = new URLSearchParams({ limit: "500" });
    if (search) params.set("search", search);
    return apiRequest<AdminTeam[]>(`/admin/teams?${params.toString()}`);
  },
  team: (teamId: string) => apiRequest<Record<string, unknown>>(`/admin/teams/${teamId}`),
  setTeamStatus: (teamId: string, status: "active" | "suspended", reason: string) =>
    apiRequest<Record<string, unknown>>(`/admin/teams/${teamId}/status`, { method: "POST", body: JSON.stringify({ status, reason }) }),
  createTeam: (payload: { name: string; login_id: string; password?: string; members: { display_name: string; designation: "captain" | "member"; contact_email?: string }[] }) =>
    apiRequest<CredentialIssue>("/admin/teams", { method: "POST", body: JSON.stringify(payload) }),
  resetCredentials: (teamId: string, password?: string) =>
    apiRequest<CredentialIssue>(`/admin/teams/${teamId}/credentials/reset`, {
      method: "POST",
      ...(password && password.trim() ? { body: JSON.stringify({ password: password.trim() }) } : {}),
    }),
  deleteTeam: async (teamId: string) => {
    try {
      return await apiRequest<{ deleted: boolean; team_id: string; team_name: string; message: string }>(`/admin/teams/${teamId}`, { method: "DELETE" });
    } catch (err) {
      return await apiRequest<{ deleted: boolean; team_id: string; team_name: string; message: string }>(`/admin/teams/${teamId}/delete`, { method: "POST" });
    }
  },
  flushTeamSubmissions: (teamId: string) =>
    apiRequest<{ flushed: boolean; team_id: string; team_name: string; message: string }>(`/admin/teams/${teamId}/flush`, { method: "POST" }),
  flushAllTeams: () =>
    apiRequest<{ flushed_count: number; message: string }>("/admin/teams/flush-all", { method: "POST" }),
  schedule: () => apiRequest<Record<string, unknown>>("/admin/schedule"),
  saveSchedule: (rounds: { round_id: string; allocated_minutes: number }[], expected_revision: number | null) =>
    apiRequest<Record<string, unknown>>("/admin/schedule", { method: "PUT", body: JSON.stringify({ rounds, expected_revision }) }),
  publishSchedule: (id: string, revision: number) => apiRequest<Record<string, unknown>>(`/admin/schedule/${id}/publish?expected_revision=${revision}`, { method: "POST" }),
  controls: () => apiRequest<RoundControl[]>("/admin/round-control"),
  competitionTimer: () => apiRequest<CompetitionTimerState>("/admin/competition-timer"),
  controlCompetitionTimer: (payload: {
    action: "start" | "pause" | "resume" | "lock" | "unlock" | "close" | "extend" | "reset";
    expected_revision?: number;
    reason?: string;
    extension_minutes?: number;
  }) => apiRequest<CompetitionTimerState>("/admin/competition-timer", { method: "POST", body: JSON.stringify(payload) }),
  switchRound: (roundSequence: 1 | 2 | 3, reason = "Quick round switch by administrator") =>
    apiRequest<CompetitionTimerState>("/admin/round-switch", {
      method: "POST",
      body: JSON.stringify({ round_sequence: roundSequence, reason }),
    }),
  leaderboard: () =>
    apiRequest<LeaderboardResponse>(`/admin/leaderboard?_t=${Date.now()}`, { cache: "no-store" }),
  content: () => apiRequest<{ source: { key: string; version: number; type: string; state: string; action: string }[]; database: Record<string, unknown>[] }>("/admin/content"),
  publishApprovedContent: () => apiRequest<{ published: { key: string; version: number }[] }>("/admin/content/publish-approved", { method: "POST" }),
  control: (roundId: string, payload: { action: string; expected_revision: number; reason: string; extension_minutes?: number }) =>
    apiRequest<RoundControl>(`/admin/round-control/${roundId}`, { method: "POST", body: JSON.stringify(payload) }),
  review: (teamId: string) => apiRequest<Record<string, unknown>>(`/admin/teams/${teamId}/submissions`),
  submissionFileDownloadUrl: (fileId: string) =>
    apiRequest<{ url: string; filename: string }>(`/admin/submissions/files/${fileId}/download-url`),
  judging: (teamId: string, roundId: string) => apiRequest<Record<string, unknown>>(`/admin/judging?team_id=${encodeURIComponent(teamId)}&round_id=${encodeURIComponent(roundId)}`),
  saveEvaluation: (assignmentId: string, payload: { scores: Record<string, string>; comments: string; expected_revision: number | null; submit: boolean }) =>
    apiRequest<Record<string, unknown>>(`/admin/judging/${assignmentId}`, { method: "PUT", body: JSON.stringify(payload) }),
  results: () => apiRequest<{ rows: Record<string, unknown>[]; latest_publication: Record<string, unknown> | null }>("/admin/results"),
  settings: () => apiRequest<Record<string, unknown>>("/admin/settings"),
  announce: (payload: { title: string; content: string; round_id: string | null }) =>
    apiRequest<Record<string, unknown>>("/admin/announcements", { method: "POST", body: JSON.stringify(payload) }),
  audit: () => apiRequest<Record<string, unknown>[]>("/admin/audit-logs"),
};
