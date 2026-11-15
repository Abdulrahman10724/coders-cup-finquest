import { describe, expect, it } from "vitest";
import {
  contractsFromHandoff,
  filterBorrowersByUnlock,
  scaleEpisodeForContract,
  type Round2Handoff,
} from "@/features/round-three/studio/round2-bridge";

const handoff = (allocations: Record<string, number>): Round2Handoff => ({
  teamId: "team-a",
  totalAllocated: String(Object.values(allocations).reduce((a, b) => a + b, 0)),
  remainingTreasury: String(400 - Object.values(allocations).reduce((a, b) => a + b, 0)),
  borrowers: Object.entries(allocations).map(([borrowerId, allocatedAmount]) => ({
    borrowerId,
    borrowerName: borrowerId,
    decision: allocatedAmount > 0 ? "APPROVED" : "REJECTED",
    allocatedAmount,
    totalRepayment: allocatedAmount,
    outstandingBalance: allocatedAmount,
  })),
});

describe("round2 bridge", () => {
  it("unlocks only positively funded borrowers (TEST D)", () => {
    const contracts = contractsFromHandoff(
      handoff({ elara: 55, rowan: 0, mira: 40, cassian: 0, lyra: 70, dorian: 0 }),
    );
    expect(contracts.map((c) => c.slug)).toEqual([
      "elara-vance",
      "mira-selwyn",
      "lyra-pendelton",
    ]);
    const visible = filterBorrowersByUnlock(
      contracts.map((c) => c.slug),
      false,
    );
    expect(visible.map((b) => b.slug)).toEqual([
      "elara-vance",
      "mira-selwyn",
      "lyra-pendelton",
    ]);
  });

  it("shows no borrowers when Round 2 allocated nothing (TEST C)", () => {
    const contracts = contractsFromHandoff(
      handoff({ elara: 0, rowan: 0, mira: 0, cassian: 0, lyra: 0, dorian: 0 }),
    );
    expect(contracts).toEqual([]);
    expect(filterBorrowersByUnlock([], false)).toEqual([]);
  });

  it("does not unlock all six when handoff unlock state is unknown", () => {
    expect(filterBorrowersByUnlock(null)).toEqual([]);
    expect(filterBorrowersByUnlock(undefined)).toEqual([]);
  });

  it("hides rejected borrowers even if allocatedAmount is positive", () => {
    const contracts = contractsFromHandoff({
      teamId: "team-a",
      totalAllocated: "500",
      remainingTreasury: "0",
      borrowers: [
        {
          borrowerId: "elara",
          borrowerName: "Elara",
          decision: "REJECTED",
          allocatedAmount: 500,
          outstandingBalance: 500,
        },
        {
          borrowerId: "rowan",
          borrowerName: "Rowan",
          decision: "APPROVED",
          allocatedAmount: 200,
          outstandingBalance: 200,
        },
      ],
    });
    expect(contracts.map((c) => c.slug)).toEqual(["rowan-thorne"]);
  });

  it("API failure path must not fall back to the full catalog", () => {
    expect(filterBorrowersByUnlock([], false)).toEqual([]);
    expect(filterBorrowersByUnlock(null, false)).toEqual([]);
  });

  it("scales episode recovery cash from the actual outstanding (TEST F)", () => {
    const episode = scaleEpisodeForContract("rowan-thorne", 45);
    expect(episode.endings.good.immediateCash).toBe(23);
    expect(episode.endings.good.futureCommitted).toBe(13);
  });
});
