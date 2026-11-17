import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  marketplace: vi.fn(), sell: vi.fn(), complete: vi.fn(), liquidity: vi.fn(), evaluation: vi.fn(),
}));
vi.mock("@/lib/api/client", () => {
  class ApiError extends Error { constructor(message: string, public status: number, public code = "request_failed") { super(message); } }
  return { ApiError, assetLiquidationApi: api, episodeApi: { list: vi.fn() } };
});

const { syncBorrowerResultsFromEpisodes, readBorrowerResults, writeBorrowerResultsMap } = await import(
  "@/features/round-three/studio/state/borrowerResults"
);
const { confirmSalesOnBackend, readAuctionState } = await import("@/features/round-three/studio/state/auctionStore");
const finalState = await import("@/features/round-three/studio/state/finalSubmission");
const { REQUIRED_ASSET_SALES } = await import("@/features/round-three/studio/constants");
const { UNLOCKED_BORROWERS_STORAGE_KEY } = await import("@/features/round-three/studio/round2-bridge");

const market = (sold: string[]) => ({
  assets: ["dragon-reserve", "goblin-foundry", "black-lake-port", "grand-vault-wing"].map((id) => ({
    asset_id: id, sale_status: sold.includes(id) ? "sold" : "available", investigation_status: "none", net_selling_price: "10",
  })),
});

describe("Round 3 tracks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it("counts a borrower as settled from the episode engine, with recovered cash", () => {
    writeBorrowerResultsMap({ "rowan-thorne": { status: "finished", type: "good" } });
    syncBorrowerResultsFromEpisodes([
      { borrower_id: "elara-vance", state: "SETTLED", recovered_amount: "48.0073" },
      { borrower_id: "mira-selwyn", state: "AWAITING_B1_CHOICE", recovered_amount: null },
      { borrower_id: "rowan-thorne", state: "NOT_STARTED", recovered_amount: null },
    ]);
    const results = readBorrowerResults();
    expect(results["elara-vance"]).toEqual({ status: "finished", immediateCash: 48.0073, futureCommitted: 0 });
    expect(results["mira-selwyn"].status).toBe("in_progress");
    expect(results["rowan-thorne"]).toBeUndefined();
  });

  it("requires three assets and never completes the asset track when selling", async () => {
    expect(REQUIRED_ASSET_SALES).toBe(3);
    const refused = await confirmSalesOnBackend(["dragon-reserve", "goblin-foundry"]);
    expect(refused.ok).toBe(false);
    expect(api.sell).not.toHaveBeenCalled();

    api.marketplace.mockResolvedValueOnce(market([])).mockResolvedValue(market(["dragon-reserve", "goblin-foundry", "black-lake-port"]));
    api.sell.mockResolvedValue({});
    api.liquidity.mockResolvedValue({ completed: false });
    api.evaluation.mockResolvedValue({ completed: false, total_net_cash_raised: "30" });
    const sold = await confirmSalesOnBackend(["dragon-reserve", "goblin-foundry", "black-lake-port"]);
    expect(sold.ok).toBe(true);
    expect(api.sell).toHaveBeenCalledTimes(3);
    expect(api.complete).not.toHaveBeenCalled();
    expect(readAuctionState().soldSlugs).toHaveLength(3);
  });

  it("does not invent a final submission before the vault could be unlocked", async () => {
    // Backend says the asset desk is complete (old builds completed it at sale time)...
    api.marketplace.mockResolvedValue(market(["dragon-reserve", "goblin-foundry", "black-lake-port"]));
    api.liquidity.mockResolvedValue({ completed: true });
    api.evaluation.mockResolvedValue({ completed: true, total_net_cash_raised: "30" });
    window.localStorage.setItem(UNLOCKED_BORROWERS_STORAGE_KEY, JSON.stringify(["elara-vance", "mira-selwyn"]));
    syncBorrowerResultsFromEpisodes([
      { borrower_id: "elara-vance", state: "SETTLED", recovered_amount: "40" },
      { borrower_id: "mira-selwyn", state: "AWAITING_B1_CHOICE", recovered_amount: null },
    ]);
    // ...but a borrower is still open, so no submission is restored and the ledger stays available.
    expect(await finalState.hydrateFinalSubmissionFromBackend()).toBeNull();
    expect(finalState.readFinalSubmission()).toBeNull();

    syncBorrowerResultsFromEpisodes([{ borrower_id: "mira-selwyn", state: "SETTLED", recovered_amount: "20" }]);
    expect(finalState.isFinalUnlocked(2, ["elara-vance", "mira-selwyn"])).toBe(true);
    expect(await finalState.hydrateFinalSubmissionFromBackend()).not.toBeNull();
  });

  it("ignores submission records cached by the old build", () => {
    window.localStorage.setItem("r3_final_submission", JSON.stringify({
      submittedAt: "2026-11-16T00:00:00Z", borrowerCash: 0, futureInstalments: 0, assetProceeds: 10, total: 10, soldSlugs: [],
    }));
    expect(finalState.readFinalSubmission()).toBeNull();
    expect(finalState.FINAL_SUBMISSION_STORAGE_KEY).toBe("r3_final_submission_v2");
  });

  it("keeps the vault locked until every funded borrower is settled and three assets are sold", () => {
    window.localStorage.setItem(UNLOCKED_BORROWERS_STORAGE_KEY, JSON.stringify(["elara-vance"]));
    syncBorrowerResultsFromEpisodes([{ borrower_id: "elara-vance", state: "SETTLED", recovered_amount: "40" }]);
    window.localStorage.setItem("r3_auction_state", JSON.stringify({ status: "sold", selectedSlugs: ["dragon-reserve", "goblin-foundry"], soldSlugs: ["dragon-reserve", "goblin-foundry"], cashRaised: 20, appraisedSlugs: [] }));
    expect(finalState.isFinalUnlocked(1, ["elara-vance"])).toBe(false);
    window.localStorage.setItem("r3_auction_state", JSON.stringify({ status: "sold", selectedSlugs: ["dragon-reserve", "goblin-foundry", "black-lake-port"], soldSlugs: ["dragon-reserve", "goblin-foundry", "black-lake-port"], cashRaised: 30, appraisedSlugs: [] }));
    expect(finalState.isFinalUnlocked(1, ["elara-vance"])).toBe(true);
  });
});
