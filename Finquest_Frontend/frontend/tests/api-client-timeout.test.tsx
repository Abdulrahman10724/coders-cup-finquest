import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({
        data: { session: { access_token: "token", user: { id: "user-1" }, expires_at: Date.now() / 1000 + 3600 } },
      }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
  }),
}));

import { ApiError, apiRequest, isUncertainApiFailure } from "@/lib/api/client";

describe("apiRequest deadline and error typing", () => {
  const realFetch = globalThis.fetch;
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => {
    vi.useRealTimers();
    globalThis.fetch = realFetch;
  });

  it("rejects a hung request with a 408 timeout instead of hanging forever", async () => {
    globalThis.fetch = vi.fn((_url, init?: RequestInit) => new Promise((_resolve, reject) => {
      const fail = () => reject(new DOMException("aborted", "AbortError"));
      if (init?.signal?.aborted) fail();
      init?.signal?.addEventListener("abort", fail);
    })) as typeof fetch;
    const pending = apiRequest("/round-2/finalize", { method: "POST", body: "{}", timeoutMs: 5_000 });
    const assertion = expect(pending).rejects.toMatchObject({ status: 408, code: "timeout" });
    await vi.advanceTimersByTimeAsync(5_001);
    await assertion;
  });

  it("types a dropped connection as an uncertain network_error", async () => {
    globalThis.fetch = vi.fn(async () => { throw new TypeError("Failed to fetch"); }) as typeof fetch;
    const error = await apiRequest<never>("/round-2/finalize", { method: "POST", body: "{}" }).catch((e: unknown) => e as ApiError & DOMException);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe("network_error");
    expect(isUncertainApiFailure(error)).toBe(true);
  });

  it("keeps caller aborts as AbortError and treats 4xx as definitive", async () => {
    globalThis.fetch = vi.fn((_url, init?: RequestInit) => new Promise((_resolve, reject) => {
      const fail = () => reject(new DOMException("aborted", "AbortError"));
      if (init?.signal?.aborted) fail();
      init?.signal?.addEventListener("abort", fail);
    })) as typeof fetch;
    const controller = new AbortController();
    const pending = apiRequest<never>("/round-2/bootstrap", { signal: controller.signal }).catch((e: unknown) => e as ApiError & DOMException);
    controller.abort();
    const error = await pending;
    expect(error).toBeInstanceOf(DOMException);
    expect(error.name).toBe("AbortError");
    expect(isUncertainApiFailure(new ApiError("bad", 422, "INVALID_ALLOCATION"))).toBe(false);
    expect(isUncertainApiFailure(new ApiError("boom", 500, "internal_error"))).toBe(true);
  });
});
