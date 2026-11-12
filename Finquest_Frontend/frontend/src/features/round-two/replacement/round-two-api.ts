import { apiRequest } from "@/lib/api/client";
import type { RoundTwoBootstrap, RoundTwoBackendDraft, RoundTwoReceipt } from "./data/contracts";

export const roundTwoApi = {
  bootstrap: (signal?: AbortSignal) => apiRequest<RoundTwoBootstrap>("/round-2/bootstrap", { signal }),
  saveDraft: (payload: Record<string, unknown>) =>
    apiRequest<RoundTwoBackendDraft>("/round-2/draft", { method: "PUT", body: JSON.stringify(payload) }),
  finalize: (payload: { idempotency_key: string; expected_revision: number }) =>
    apiRequest<RoundTwoReceipt>("/round-2/finalize", { method: "POST", body: JSON.stringify(payload) }),
};
