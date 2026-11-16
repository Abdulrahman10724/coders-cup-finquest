import { apiRequest } from "@/lib/api/client";
import type { RoundTwoBootstrap, RoundTwoBackendDraft, RoundTwoReceipt } from "./data/contracts";

export const roundTwoApi = {
  // Generous deadlines: the backend talks to a remote database, and a sealed
  // contract must never be reported as failed merely because it was slow.
  bootstrap: (signal?: AbortSignal) =>
    apiRequest<RoundTwoBootstrap>("/round-2/bootstrap", { signal, timeoutMs: 45_000 }),
  saveDraft: (payload: Record<string, unknown>) =>
    apiRequest<RoundTwoBackendDraft>("/round-2/draft", { method: "PUT", body: JSON.stringify(payload), timeoutMs: 60_000 }),
  finalize: (payload: { idempotency_key: string; expected_revision: number }) =>
    apiRequest<RoundTwoReceipt>("/round-2/finalize", { method: "POST", body: JSON.stringify(payload), timeoutMs: 120_000 }),
};
