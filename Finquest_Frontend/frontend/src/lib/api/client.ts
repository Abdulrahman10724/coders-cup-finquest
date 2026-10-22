"use client";

import { getPublicConfig } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";
import type { ApiErrorResponse } from "@/types/api";

export class ApiError extends Error {
  constructor(message: string, public status: number, public code = "request_failed") { super(message); }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { data: { session } } = await createClient().auth.getSession();
  if (!session?.access_token) throw new ApiError("Your session has expired. Sign in again.", 401, "session_expired");
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${session.access_token}`);
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const response = await fetch(`${getPublicConfig().apiBaseUrl}${path}`, { ...init, headers, cache: "no-store" });
  if (!response.ok) {
    let payload: ApiErrorResponse | undefined;
    try { payload = await response.json() as ApiErrorResponse; } catch { /* non-JSON upstream */ }
    throw new ApiError(payload?.error.message ?? "The request could not be completed.", response.status, payload?.error.code);
  }
  return response.json() as Promise<T>;
}

export const competitionApi = {
  me: () => apiRequest<import("@/types/api").MeResponse>("/me"),
  rounds: () => apiRequest<import("@/types/api").RoundSummary[]>("/rounds"),
  round: (id: string) => apiRequest<import("@/types/api").RoundDetail>(`/rounds/${id}`),
  challenges: () => apiRequest<import("@/types/api").Challenge[]>("/challenges"),
  challenge: (id: string) => apiRequest<import("@/types/api").Challenge>(`/challenges/${id}`),
  datasets: () => apiRequest<import("@/types/api").Dataset[]>("/datasets"),
  preview: (id: string, offset = 0, limit = 25) => apiRequest<import("@/types/api").DatasetPreview>(`/datasets/${id}/preview?offset=${offset}&limit=${limit}`),
  submissions: () => apiRequest<import("@/types/api").SubmissionsResponse>("/submissions"),
  story: () => apiRequest<import("@/types/api").StoryEvent[]>("/story-events"),
};
