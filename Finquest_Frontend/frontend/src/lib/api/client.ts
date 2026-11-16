"use client";

import { getPublicConfig } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";

export class ApiError extends Error {
  constructor(message: string, public status: number, public code = "request_failed") { super(message); }
}

const inFlightReads = new Map<string, Promise<unknown>>();
const shortReadCache = new Map<string, { value: unknown; expiresAt: number }>();
const READ_CACHE_TTL_MS = 2_000;

let cachedAuth: { accessToken: string; userId: string; expiresAt: number } | null = null;
let authListenerBound = false;

async function resolveSessionFast(): Promise<{ accessToken: string; userId: string }> {
  const now = Date.now();
  if (cachedAuth && now < cachedAuth.expiresAt) {
    return cachedAuth;
  }
  const supabase = createClient();
  if (!authListenerBound && supabase?.auth && "onAuthStateChange" in supabase.auth) {
    authListenerBound = true;
    supabase.auth.onAuthStateChange((_event: unknown, session: any) => {
      if (session?.access_token && session.user?.id) {
        const jwtExpMs = session.expires_at ? session.expires_at * 1000 - 5_000 : Date.now() + 15_000;
        cachedAuth = {
          accessToken: session.access_token,
          userId: session.user.id,
          expiresAt: Math.min(Date.now() + 15_000, jwtExpMs),
        };
      } else {
        cachedAuth = null;
        shortReadCache.clear();
      }
    });
  }
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) {
    cachedAuth = null;
    throw new ApiError("Your session has expired. Sign in again.", 401, "session_expired");
  }
  const jwtExpMs = session.expires_at ? session.expires_at * 1000 - 5_000 : now + 15_000;
  cachedAuth = {
    accessToken: session.access_token,
    userId: session.user.id,
    expiresAt: Math.min(now + 15_000, jwtExpMs),
  };
  return cachedAuth;
}

export function invalidateApiCache() {
  shortReadCache.clear();
}

/** Every API call settles within this window unless the caller overrides it. */
export const DEFAULT_API_TIMEOUT_MS = 20_000;

export type ApiRequestInit = RequestInit & { timeoutMs?: number };

export function isUncertainApiFailure(reason: unknown): boolean {
  if (reason instanceof ApiError) {
    return reason.status === 0 || reason.status === 408 || reason.status >= 500;
  }
  return !(reason instanceof DOMException && reason.name === "AbortError");
}

export async function apiRequest<T>(path: string, options: ApiRequestInit = {}): Promise<T> {
  const { timeoutMs = DEFAULT_API_TIMEOUT_MS, ...init } = options;
  const callerSignal = init.signal ?? undefined;
  const controller = new AbortController();
  let timedOut = false;
  const forwardAbort = () => controller.abort(callerSignal?.reason);
  if (callerSignal?.aborted) forwardAbort();
  else callerSignal?.addEventListener("abort", forwardAbort, { once: true });
  let timer: ReturnType<typeof setTimeout> | null = null;
  const deadline = new Promise<never>((_resolve, reject) => {
    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
        reject(new ApiError("The server did not respond in time. Check your connection and retry.", 408, "timeout"));
      }, timeoutMs);
    }
  });
  deadline.catch(() => undefined);
  try {
    return await Promise.race([performRequest<T>(path, init, controller.signal), deadline]);
  } catch (reason) {
    if (reason instanceof ApiError) throw reason;
    if (timedOut) {
      throw new ApiError("The server did not respond in time. Check your connection and retry.", 408, "timeout");
    }
    if (callerSignal?.aborted) throw reason;
    throw new ApiError(
      "The server could not be reached. Check your connection and retry.",
      0,
      "network_error",
    );
  } finally {
    if (timer !== null) clearTimeout(timer);
    callerSignal?.removeEventListener("abort", forwardAbort);
  }
}

async function performRequest<T>(path: string, init: RequestInit, signal: AbortSignal): Promise<T> {
  const { accessToken, userId } = await resolveSessionFast();
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${accessToken}`);
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const method = (init.method ?? "GET").toUpperCase();
  if (method !== "GET") {
    shortReadCache.clear();
  }
  const key = method === "GET" && !init.signal ? `${userId}:${path}` : "";
  if (key) {
    const hit = shortReadCache.get(key);
    if (hit && Date.now() < hit.expiresAt) {
      return hit.value as T;
    }
  }
  const execute = async () => {
    const response = await fetch(`${getPublicConfig().apiBaseUrl}${path}`, { ...init, headers, cache: "no-store", signal });
    if (!response.ok) {
      if (response.status === 401) {
        cachedAuth = null;
        shortReadCache.clear();
      }
      let message = "The request could not be completed.";
      let code = "request_failed";
      try {
        const payload = (await response.json()) as Record<string, unknown>;
        if (typeof payload?.detail === "string") {
          message = payload.detail;
        } else if (
          typeof payload?.error === "object" &&
          payload.error !== null &&
          "message" in payload.error &&
          typeof (payload.error as { message: unknown }).message === "string"
        ) {
          message = (payload.error as { message: string }).message;
          if ("code" in payload.error && typeof (payload.error as { code: unknown }).code === "string") {
            code = (payload.error as { code: string }).code;
          }
        } else if (typeof payload?.message === "string") {
          message = payload.message;
        }
      } catch {
        /* non-JSON upstream */
      }
      throw new ApiError(message, response.status, code);
    }
    const parsed = (await response.json()) as T;
    if (key && !path.startsWith("/executions/")) {
      shortReadCache.set(key, { value: parsed, expiresAt: Date.now() + READ_CACHE_TTL_MS });
    }
    return parsed;
  };
  if (!key) return execute();
  const existing = inFlightReads.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const request = execute().finally(() => inFlightReads.delete(key));
  inFlightReads.set(key, request);
  return request;
}

export const competitionApi = {
  me: () => apiRequest<import("@/types/api").MeResponse>("/me"),
  bootstrap: () => apiRequest<{ me: import("@/types/api").MeResponse; rounds: import("@/types/api").RoundSummary[]; story_events: import("@/types/api").StoryEvent[]; round_access: import("@/types/api").RoundAccessState }>("/bootstrap"),
  rounds: () => apiRequest<import("@/types/api").RoundSummary[]>("/rounds"),
  officialTimers: () => apiRequest<import("@/types/api").OfficialTimersResponse>("/rounds/official-timers"),
  round: (id: string) => apiRequest<import("@/types/api").RoundDetail>(`/rounds/${id}`),
  challenges: () => apiRequest<import("@/types/api").Challenge[]>("/challenges"),
  challenge: (id: string) => apiRequest<import("@/types/api").Challenge>(`/challenges/${id}`),
  datasets: () => apiRequest<import("@/types/api").Dataset[]>("/datasets"),
  preview: (id: string, offset = 0, limit = 25) => apiRequest<import("@/types/api").DatasetPreview>(`/datasets/${id}/preview?offset=${offset}&limit=${limit}`),
  submissions: () => apiRequest<import("@/types/api").SubmissionsResponse>("/submissions"),
  story: () => apiRequest<import("@/types/api").StoryEvent[]>("/story-events"),
  roundAccess: (requestedRound: 1 | 2 | 3) =>
    apiRequest<import("@/types/api").RoundAccessState>(`/round-access?requested_round=${requestedRound}`, {
      signal: new AbortController().signal,
    }),
};

/** Fired after a round is completed so progression-dependent UI refreshes without a reload. */
export const ROUND_ACCESS_CHANGED_EVENT = "finquest:round-access-changed";

export interface AccountAuthority {
  account_type: "admin" | "participant";
  destination: "/admin" | "/welcome";
  admin_role: string | null;
}

export const authorityApi = {
  resolve: (signal?: AbortSignal) => apiRequest<AccountAuthority>("/auth/authority", { signal }),
};

export const executionApi = {
  create: (payload: import("@/types/api").ExecutionCreate, signal?: AbortSignal) =>
    apiRequest<import("@/types/api").ExecutionRecord>("/executions", {
      method: "POST", body: JSON.stringify(payload), signal,
    }),
  workbenchRun: (payload: { challenge_id?: string; source_code: string; dataset_ids?: string[] }, signal?: AbortSignal) =>
    apiRequest<import("@/types/api").WorkbenchRunResponse>("/executions/workbench-run", {
      method: "POST",
      body: JSON.stringify({ language: "python", ...payload }),
      signal,
    }),
  history: (challengeId: string, limit = 20, offset = 0, signal?: AbortSignal) => {
    const query = new URLSearchParams({ challenge_id: challengeId, limit: String(limit), offset: String(offset) });
    return apiRequest<import("@/types/api").ExecutionHistory>(`/executions?${query}`, { signal });
  },
  readiness: (signal?: AbortSignal) =>
    apiRequest<import("@/types/api").ExecutionReadiness>("/executions/readiness", { signal }),
  status: (executionId: string, signal?: AbortSignal) =>
    apiRequest<import("@/types/api").ExecutionRecord>(`/executions/${encodeURIComponent(executionId)}`, { signal }),
  result: (executionId: string, signal?: AbortSignal) =>
    apiRequest<import("@/types/api").ExecutionResult>(`/executions/${encodeURIComponent(executionId)}/result`, { signal }),
  cancel: (executionId: string) =>
    apiRequest<import("@/types/api").ExecutionRecord>(`/executions/${encodeURIComponent(executionId)}/cancel`, { method: "POST" }),
  artifactDownload: (executionId: string, artifactId: string) =>
    apiRequest<import("@/types/api").SignedArtifactDownload>(
      `/executions/${encodeURIComponent(executionId)}/artifacts/${encodeURIComponent(artifactId)}/download-url`,
      { method: "POST" },
    ),
};

export const financeApi = {
  scenario: (signal?: AbortSignal) => apiRequest<import("@/types/api").RoundTwoScenario>("/round-2/scenario", { signal }),
  draft: (signal?: AbortSignal) => apiRequest<import("@/types/api").RoundTwoDraft>("/round-2/draft", { signal }),
  saveDraft: (payload: { allocations: Record<string, string>; justification: string; evidence_references: string[]; expected_revision: number | null }) =>
    apiRequest<import("@/types/api").RoundTwoDraft>("/round-2/draft", { method: "PUT", body: JSON.stringify(payload) }),
  finalize: (payload: { idempotency_key: string; expected_revision: number }) =>
    apiRequest<import("@/types/api").RoundTwoContract>("/round-2/finalize", { method: "POST", body: JSON.stringify(payload) }),
  contract: (signal?: AbortSignal) => apiRequest<import("@/types/api").RoundTwoContract>("/round-2/contract", { signal }),
  handoff: (signal?: AbortSignal) =>
    apiRequest<import("@/features/round-three/studio/round2-bridge").Round2Handoff>("/round-2/handoff", { signal }),
};

const treasuryQuery = (values: Record<string, string | undefined>) => {
  const query = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => { if (value) query.set(key, value); });
  const encoded = query.toString();
  return encoded ? `?${encoded}` : "";
};

export const treasuryApi = {
  tools: (signal?: AbortSignal) => apiRequest<import("@/types/api").TreasuryToolRegistry>("/treasury/tools", { signal }),
  evidence: (signal?: AbortSignal) => apiRequest<import("@/types/api").TreasuryEvidence[]>("/treasury/evidence", { signal }),
  receipt: (toolKey: string, action: "opened" | "viewed" | "reviewed", subjectKey = "") =>
    apiRequest<Record<string, unknown>>(`/treasury/tools/${encodeURIComponent(toolKey)}/receipts`, { method: "POST", body: JSON.stringify({ action, subject_key: subjectKey }) }),
  comparisons: (borrowerKey: string, signal?: AbortSignal) => apiRequest<import("@/types/api").TreasuryToolData>(`/treasury/borrowers/${encodeURIComponent(borrowerKey)}/comparisons`, { signal }),
  history: (borrowerKey: string, signal?: AbortSignal) => apiRequest<import("@/types/api").TreasuryToolData>(`/treasury/borrowers/${encodeURIComponent(borrowerKey)}/history`, { signal }),
  documents: (borrowerKey: string, signal?: AbortSignal) => apiRequest<import("@/types/api").TreasuryToolData>(`/treasury/borrowers/${encodeURIComponent(borrowerKey)}/documents`, { signal }),
  documentDownload: (documentKey: string) => apiRequest<import("@/types/api").SignedTreasuryDownload>(`/treasury/documents/${encodeURIComponent(documentKey)}/download-url`, { method: "POST" }),
  relationships: (borrowerKey?: string, relationshipType?: string, signal?: AbortSignal) => apiRequest<import("@/types/api").TreasuryToolData>(`/treasury/relationships${treasuryQuery({ borrower_key: borrowerKey, relationship_type: relationshipType })}`, { signal }),
  analyze: (borrowerKey: string, inputs: Record<string, string>) => apiRequest<import("@/types/api").TreasuryToolData>("/treasury/analysis/calculate", { method: "POST", body: JSON.stringify({ borrower_key: borrowerKey, inputs }) }),
  strategies: (signal?: AbortSignal) => apiRequest<import("@/types/api").StrategyRecord[]>("/treasury/strategies", { signal }),
  createStrategy: (payload: { name: string; allocations: Record<string, string>; assumptions: Record<string, unknown> }) => apiRequest<import("@/types/api").StrategyRecord>("/treasury/strategies", { method: "POST", body: JSON.stringify(payload) }),
  updateStrategy: (id: string, payload: { name: string; allocations: Record<string, string>; assumptions: Record<string, unknown>; expected_revision: number }) => apiRequest<import("@/types/api").StrategyRecord>(`/treasury/strategies/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(payload) }),
  compareStrategies: (strategyIds: string[]) => apiRequest<Record<string, unknown>>("/treasury/strategies/compare", { method: "POST", body: JSON.stringify({ strategy_ids: strategyIds }) }),
  restoreStrategy: (id: string, payload: { expected_strategy_revision: number; expected_draft_revision: number | null }) => apiRequest<import("@/types/api").RoundTwoDraft>(`/treasury/strategies/${encodeURIComponent(id)}/restore`, { method: "POST", body: JSON.stringify(payload) }),
  hearings: (signal?: AbortSignal) => apiRequest<import("@/types/api").TreasuryToolData>("/treasury/hearings", { signal }),
  ask: (questionKey: string, idempotencyKey: string) => apiRequest<Record<string, unknown>>(`/treasury/hearings/${encodeURIComponent(questionKey)}/ask`, { method: "POST", body: JSON.stringify({ idempotency_key: idempotencyKey }) }),
  audits: (signal?: AbortSignal) => apiRequest<import("@/types/api").TreasuryToolData>("/treasury/audits", { signal }),
  saveAudit: (itemKey: string, payload: { response: string; finding: string; evidence_references: string[]; expected_revision: number | null }) => apiRequest<Record<string, unknown>>(`/treasury/audits/${encodeURIComponent(itemKey)}/progress`, { method: "PUT", body: JSON.stringify(payload) }),
  clues: (signal?: AbortSignal) => apiRequest<import("@/types/api").TreasuryToolData>("/treasury/clues", { signal }),
  readClue: (clueKey: string, idempotencyKey: string) => apiRequest<Record<string, unknown>>(`/treasury/clues/${encodeURIComponent(clueKey)}/read`, { method: "POST", body: JSON.stringify({ idempotency_key: idempotencyKey }) }),
  notes: (toolKey?: string, borrowerKey?: string, signal?: AbortSignal) => apiRequest<import("@/types/api").InvestigationNote[]>(`/treasury/notes${treasuryQuery({ tool_key: toolKey, borrower_key: borrowerKey })}`, { signal }),
  createNote: (payload: { tool_key: string; subject_key: string | null; observation: string; evidence_references: string[] }) => apiRequest<import("@/types/api").InvestigationNote>("/treasury/notes", { method: "POST", body: JSON.stringify(payload) }),
  updateNote: (id: string, payload: { observation: string; evidence_references: string[]; expected_revision: number }) => apiRequest<import("@/types/api").InvestigationNote>(`/treasury/notes/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(payload) }),
};

export const livingVaultApi = {
  scenario: (signal?: AbortSignal) => apiRequest<import("@/types/api").RoundThreeScenario>("/round-3/scenario", { signal }),
  initialize: (scenarioId: string, signal?: AbortSignal) => apiRequest<import("@/types/api").CrisisState>(`/round-3/sessions/${encodeURIComponent(scenarioId)}/initialize`, { method: "POST", signal }),
  state: (scenarioId: string, signal?: AbortSignal) => apiRequest<import("@/types/api").CrisisState>(`/round-3/sessions/${encodeURIComponent(scenarioId)}/state`, { signal }),
  station: (scenarioId: string, stationId: import("@/types/api").RoundThreeStationId, signal?: AbortSignal) => apiRequest<import("@/types/api").StationContract>(`/round-3/sessions/${encodeURIComponent(scenarioId)}/stations/${encodeURIComponent(stationId)}`, { signal }),
  preview: (payload: { scenario_id: string; expected_revision: number; actions: import("@/types/api").CrisisAction[] }) => apiRequest<import("@/types/api").CrisisPreviewResponse>("/round-3/actions/preview", { method: "POST", body: JSON.stringify(payload) }),
  commit: (payload: { scenario_id: string; expected_revision: number; actions: import("@/types/api").CrisisAction[]; idempotency_key: string }) => apiRequest<import("@/types/api").CrisisReceipt>("/round-3/actions/commit", { method: "POST", body: JSON.stringify(payload) }),
  advanceTurn: (payload: { scenario_id: string; expected_revision: number; idempotency_key: string }) => apiRequest<import("@/types/api").CrisisReceipt>("/round-3/turns/advance", { method: "POST", body: JSON.stringify(payload) }),
  closeChapter: (payload: { scenario_id: string; expected_revision: number; idempotency_key: string }) => apiRequest<import("@/types/api").CrisisReceipt>("/round-3/chapters/close", { method: "POST", body: JSON.stringify(payload) }),
  history: (scenarioId: string, signal?: AbortSignal) => apiRequest<import("@/types/api").CrisisHistoryEntry[]>(`/round-3/sessions/${encodeURIComponent(scenarioId)}/history`, { signal }),
};

export const assetLiquidationApi = {
  marketplace: (signal?: AbortSignal) => apiRequest<import("@/features/round-three/asset-session").AssetMarketplace>("/round-3/assets", { signal }),
  detail: (assetId: string, signal?: AbortSignal) => apiRequest<import("@/features/round-three/asset-session").AssetDetail>(`/round-3/assets/${encodeURIComponent(assetId)}`, { signal }),
  investigate: (assetId: string) => apiRequest<{ asset_id: string; credit_consumed: boolean; investigation_credits_remaining: number; report: import("@/features/round-three/asset-session").InvestigationReport }>(`/round-3/assets/${encodeURIComponent(assetId)}/investigate`, { method: "POST" }),
  preview: (assetId: string) => apiRequest<import("@/features/round-three/asset-session").SalePreview>(`/round-3/assets/${encodeURIComponent(assetId)}/sale-preview`, { method: "POST", body: JSON.stringify({}) }),
  sell: (assetId: string, idempotencyKey: string) => apiRequest<import("@/features/round-three/asset-session").SaleReceipt>(`/round-3/assets/${encodeURIComponent(assetId)}/sell`, { method: "POST", body: JSON.stringify({ idempotency_key: idempotencyKey }) }),
  liquidity: (signal?: AbortSignal) => apiRequest<import("@/features/round-three/asset-session").LiquidationLiquidity>("/round-3/liquidity", { signal }),
  evaluation: (signal?: AbortSignal) => apiRequest<import("@/features/round-three/asset-session").LiquidationEvaluation>("/round-3/assets/evaluation", { signal }),
  complete: () => apiRequest<import("@/features/round-three/asset-session").LiquidationEvaluation>("/round-3/assets/complete", { method: "POST" }),
};

export const borrowerNegotiationApi = {
  inbox: (signal?: AbortSignal) => apiRequest<import("@/features/round-three/borrower-session").BorrowerInbox>("/round-3/borrowers", { signal }),
  scores: (signal?: AbortSignal) => apiRequest<import("@/features/round-three/borrower-session").TeamScoreReport>("/round-3/borrowers/scores", { signal }),
  profile: (borrowerId: string, signal?: AbortSignal) =>
    apiRequest<Record<string, unknown>>(`/round-3/borrowers/${encodeURIComponent(borrowerId)}`, { signal }),
  scene: (borrowerId: string, signal?: AbortSignal) =>
    apiRequest<Record<string, unknown>>(`/round-3/borrowers/${encodeURIComponent(borrowerId)}/scene`, { signal }),
  questions: (borrowerId: string, signal?: AbortSignal) =>
    apiRequest<Record<string, unknown>>(`/round-3/borrowers/${encodeURIComponent(borrowerId)}/questions`, { signal }),
  negotiationStatus: (borrowerId: string, signal?: AbortSignal) =>
    apiRequest<Record<string, unknown>>(`/round-3/borrowers/${encodeURIComponent(borrowerId)}/negotiation`, { signal }),
  counteroffer: (borrowerId: string, signal?: AbortSignal) =>
    apiRequest<Record<string, unknown>>(`/round-3/borrowers/${encodeURIComponent(borrowerId)}/counteroffer`, { signal }),
  outcome: (borrowerId: string, signal?: AbortSignal) =>
    apiRequest<Record<string, unknown>>(`/round-3/borrowers/${encodeURIComponent(borrowerId)}/outcome`, { signal }),
  score: (borrowerId: string, signal?: AbortSignal) =>
    apiRequest<import("@/features/round-three/borrower-session").BorrowerScore>(`/round-3/borrowers/${encodeURIComponent(borrowerId)}/score`, { signal }),
  open: (borrowerId: string) => apiRequest<import("@/features/round-three/borrower-session").BorrowerSession>(`/round-3/borrowers/${encodeURIComponent(borrowerId)}/conversations`, { method: "POST" }),
  greet: (borrowerId: string) => apiRequest<import("@/features/round-three/borrower-session").BorrowerSession>(`/round-3/borrowers/${encodeURIComponent(borrowerId)}/greeting`, { method: "POST" }),
  choose: (borrowerId: string, choiceId: string) => apiRequest<import("@/features/round-three/borrower-session").BorrowerSession>(`/round-3/borrowers/${encodeURIComponent(borrowerId)}/choices`, { method: "POST", body: JSON.stringify({ choice_id: choiceId }) }),
  ask: (borrowerId: string, questionId: string) => apiRequest<import("@/features/round-three/borrower-session").BorrowerSession>(`/round-3/borrowers/${encodeURIComponent(borrowerId)}/questions`, { method: "POST", body: JSON.stringify({ question_id: questionId }) }),
  proceed: (borrowerId: string) => apiRequest<import("@/features/round-three/borrower-session").BorrowerSession>(`/round-3/borrowers/${encodeURIComponent(borrowerId)}/proceed`, { method: "POST" }),
  offer: (borrowerId: string, payload: import("@/features/round-three/borrower-session").OfferDraft) => apiRequest<import("@/features/round-three/borrower-session").BorrowerSession>(`/round-3/borrowers/${encodeURIComponent(borrowerId)}/offers`, { method: "POST", body: JSON.stringify(payload) }),
  negotiate: (borrowerId: string, choiceId: string) => apiRequest<import("@/features/round-three/borrower-session").BorrowerSession>(`/round-3/borrowers/${encodeURIComponent(borrowerId)}/negotiation`, { method: "POST", body: JSON.stringify({ choice_id: choiceId }) }),
};

export interface EpisodeOption {
  id: string;
  text: string;
}

export interface EpisodeQuestion {
  id: string;
  text: string;
  asked: boolean;
}

export interface EpisodeView {
  episode_id: string;
  borrower_id: string;
  name: string;
  business_name: string;
  tone: string;
  current_state: string;
  opening_letter: string[];
  dialogue: { speaker: string; text: string; mood: "neutral" | "pleased" | "tense" };
  options: EpisodeOption[];
  questions: EpisodeQuestion[];
  questions_asked: number;
  questions_remaining: number;
  question_limit: number;
  can_ask: boolean;
  can_proceed: boolean;
  can_choose: boolean;
  outstanding: string;
  history: { id: string; speaker: string; kind: string; text: string }[];
  settlement: null | {
    status: string;
    recovered_amount: string;
    remaining_outstanding: string;
    narrative: string;
    contract_clause: string;
    bank_cash: string | null;
  };
}

export const episodeApi = {
  list: (signal?: AbortSignal) =>
    apiRequest<{ borrowers: { borrower_id: string; state: string; outstanding: string; recovered_amount: string | null }[] }>(
      "/round-3/episodes",
      { signal },
    ),
  open: (borrowerId: string) =>
    apiRequest<EpisodeView>(`/round-3/episodes/${encodeURIComponent(borrowerId)}`, { method: "POST" }),
  ask: (borrowerId: string, questionId: string) =>
    apiRequest<EpisodeView>(`/round-3/episodes/${encodeURIComponent(borrowerId)}/questions`, {
      method: "POST",
      body: JSON.stringify({ question_id: questionId }),
    }),
  proceed: (borrowerId: string) =>
    apiRequest<EpisodeView>(`/round-3/episodes/${encodeURIComponent(borrowerId)}/proceed`, { method: "POST" }),
  choose: (borrowerId: string, optionId: string) =>
    apiRequest<EpisodeView>(`/round-3/episodes/${encodeURIComponent(borrowerId)}/choices`, {
      method: "POST",
      body: JSON.stringify({ option_id: optionId }),
    }),
};

export const round3ScoringApi = {
  summary: (signal?: AbortSignal) =>
    apiRequest<import("@/features/round-three/score-session").ScoreSummary>("/round-3/score-summary", { signal }),
  breakdown: (signal?: AbortSignal) =>
    apiRequest<Record<string, unknown>>("/round-3/score-breakdown", { signal }),
};
