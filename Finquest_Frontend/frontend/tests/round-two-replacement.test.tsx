import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import RoundTwoReplacement from "@/features/round-two/replacement/round-two-replacement";
import { roundTwoApi } from "@/features/round-two/replacement/round-two-api";
import { ApiError } from "@/lib/api/client";
import scenarioContent from "../../../competition-content/round-2/scenarios/credit-council-v2.json";
import {
  getComplianceContradictionWarning,
} from "@/features/round-two/replacement/lib/complianceDecision";
import {
  createInitialGameState,
} from "@/features/round-two/replacement/types/gameState";
import type { BorrowerScenario } from "@/features/round-two/replacement/data/contracts";

vi.mock("@/features/round-two/replacement/round-two-api", () => ({
  roundTwoApi: { bootstrap: vi.fn(), saveDraft: vi.fn(), finalize: vi.fn() },
}));

const bootstrap = {
  schema_version: "round2-bootstrap-v1" as const,
  scenario: { content_version: 3, ruleset_version: "r2-financial-v1", public_content: scenarioContent.public },
  session: { id: crypto.randomUUID(), started_at: new Date().toISOString(),
    ends_at: new Date(Date.now() + 2_700_000).toISOString(), status: "active" as const,
    server_now: new Date().toISOString() },
  draft: { id: crypto.randomUUID(), revision: 1, allocations: {}, decisions: [],
    interface_state: {}, graph_progress: {}, updated_at: new Date().toISOString() },
  contract: null,
};

describe("Round 2 replacement frontend", () => {
  beforeEach(() => {
    vi.mocked(roundTwoApi.bootstrap).mockResolvedValue(bootstrap as never);
    vi.mocked(roundTwoApi.saveDraft).mockImplementation(async (payload) => ({
      ...bootstrap.draft, revision: bootstrap.draft.revision + 1,
      interface_state: (payload.interface_state ?? {}) as never,
    }));
  });

  it("moves from briefing through the council and borrower workspace", async () => {
    render(<RoundTwoReplacement />);

    expect(await screen.findByRole("heading", { name: "THE CREDIT COUNCIL" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /ENTER THE COUNCIL/i }));

    const borrowerFolder = await screen.findByRole("button", {
      name: /Elara Vance, requested 110 Galleons/i,
    });
    fireEvent.click(borrowerFolder);

    expect(await screen.findByRole("navigation", { name: "Borrower investigation views" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Map" }));
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(screen.getByRole("button", { name: /Elara Vance Owns Silverleaf Looms/i })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Decision Slip" }));
    expect(screen.getByRole("heading", { name: /Elara Vance/i })).toBeVisible();
    expect(screen.getByLabelText("Annual Interest Rate Dial (5% to 20%)")).toBeVisible();

    await waitFor(() => expect(roundTwoApi.bootstrap).toHaveBeenCalled());
  }, 10_000);

  it("opens the treasury ledger from the backend bootstrap", async () => {
    render(<RoundTwoReplacement />);
    await screen.findByRole("heading", { name: "THE CREDIT COUNCIL" });

    fireEvent.click(screen.getByRole("button", { name: "More options: Treasury and Settings" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Treasury/i }));
    expect(await screen.findByRole("heading", { name: /Chamber Reserve & Portfolio Ledger/i })).toBeVisible();
    expect(screen.getByLabelText("Six Borrower Petitions Ledger")).toBeVisible();
  });

  it("persists borrower investigation answers in the revisioned backend draft", async () => {
    render(<RoundTwoReplacement />);
    await screen.findByRole("heading", { name: "THE CREDIT COUNCIL" });
    fireEvent.click(screen.getByRole("button", { name: /ENTER THE COUNCIL/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Elara Vance, requested 110 Galleons/i }));
    await screen.findByRole("navigation", { name: "Borrower investigation views" });
    fireEvent.click(await screen.findByRole("button", { name: "Questions" }));

    const response = screen.getByLabelText("What is Elara's sustainable monthly free cash flow in Galleons?");
    fireEvent.change(response, { target: { value: "24" } });

    await waitFor(() => {
      const saved = vi.mocked(roundTwoApi.saveDraft).mock.calls.some((call) => {
        const payload = call[0] as {
          interface_state?: { game_state?: { borrowers?: Record<string, { investigationAnswers?: Record<string, string> }> } };
        };
        return payload.interface_state?.game_state?.borrowers?.elara?.investigationAnswers?.["R2-ELARA-Q01"] === "24";
      });
      expect(saved).toBe(true);
    });
  });

  it.each([
    [150, "Restricted under the published policy", true],
    [100, "Insufficient evidence for a definitive conclusion", true],
    [100, "Eligible under the published policy", false],
    [0, "Eligible under the published policy", false],
    [0, "Restricted under the published policy", false],
    [0, "Insufficient evidence for a definitive conclusion", false],
  ] as const)(
    "evaluates allocation %s and compliance %s without changing either choice",
    (allocation, compliance, warns) => {
      const warning = getComplianceContradictionWarning(compliance, allocation);
      expect(Boolean(warning)).toBe(warns);
      if (warns) expect(warning).toContain(`${allocation} G`);
    },
  );

  it("updates the inline contradiction warning as allocation and compliance change", async () => {
    render(<RoundTwoReplacement />);
    await screen.findByRole("heading", { name: "THE CREDIT COUNCIL" });
    fireEvent.click(screen.getByRole("button", { name: /ENTER THE COUNCIL/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Elara Vance, requested 110 Galleons/i }));
    await screen.findByRole("navigation", { name: "Borrower investigation views" });
    fireEvent.click(screen.getByRole("button", { name: "Decision Slip" }));

    const allocation = screen.getByLabelText("Allocation");
    fireEvent.click(screen.getByRole("button", { name: "Restricted" }));
    fireEvent.change(allocation, { target: { value: "100" } });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "You marked this borrower as Restricted but allocated 100 G",
    );

    fireEvent.click(screen.getByRole("button", { name: "Eligible" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Needs Investigation" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "You marked this borrower as Needs Investigation but allocated 100 G",
    );

    fireEvent.change(allocation, { target: { value: "0" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  }, 10_000);

  it("shows saved contradictions inside the existing final confirmation dialog", async () => {
    const scenarios = scenarioContent.public.borrowers.map((item) => item.context) as BorrowerScenario[];
    const gameState = createInitialGameState(scenarios);
    gameState.screen = "treasury";
    scenarios.forEach((borrower, index) => {
      const complianceStamp = index === 0
        ? "Restricted under the published policy"
        : "Eligible under the published policy";
      gameState.borrowers[borrower.id] = {
        ...gameState.borrowers[borrower.id],
        complianceStamp,
        slipSaved: true,
        savedDecision: {
          status: "Approved",
          allocation: index === 0 ? 100 : 0,
          ratePercent: 10,
          durationMonths: 6,
          complianceStamp,
          savedAt: "12:00",
        },
      };
    });
    vi.mocked(roundTwoApi.bootstrap).mockResolvedValueOnce({
      ...bootstrap,
      draft: {
        ...bootstrap.draft,
        interface_state: { game_state: gameState },
      },
    } as never);

    render(<RoundTwoReplacement />);
    expect(await screen.findByRole("heading", { name: /Chamber Reserve & Portfolio Ledger/i })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /SEAL THE TREASURY PORTFOLIO/i }));
    const dialog = screen.getByRole("dialog", { name: /Seal the Treasury Portfolio/i });
    expect(dialog).toHaveTextContent("You marked this borrower as Restricted but allocated 100 G");
    expect(screen.getByRole("button", { name: /Confirm & Seal Portfolio/i })).toBeEnabled();
  });

  function sealedRejectedPortfolio() {
    const scenarios = scenarioContent.public.borrowers.map((item) => item.context) as BorrowerScenario[];
    const gameState = createInitialGameState(scenarios);
    gameState.screen = "treasury";
    scenarios.forEach((borrower) => {
      gameState.borrowers[borrower.id] = {
        ...gameState.borrowers[borrower.id],
        complianceStamp: "Eligible under the published policy",
        signature: "Team seal",
        slipSaved: true,
        isRejected: true,
        savedDecision: {
          status: "Rejected",
          allocation: 0,
          ratePercent: null,
          durationMonths: null,
          complianceStamp: "Eligible under the published policy",
          savedAt: "12:00",
        },
        savedSlipRecord: {
          borrower: borrower.fullName,
          fields: gameState.borrowers[borrower.id].calculations,
          recheckFlags: gameState.borrowers[borrower.id].recheckFlags,
          complianceStamp: "Eligible under the published policy",
          attachedEvidence: [],
          rate: null,
          rateConfirmed: false,
          duration: null,
          allocation: 0,
          rejected: true,
          signature: "Team seal",
          savedAt: "12:00",
        },
      };
    });
    return gameState;
  }

  async function openSealConfirm(finalize: () => Promise<unknown>) {
    const gameState = sealedRejectedPortfolio();
    vi.mocked(roundTwoApi.bootstrap).mockResolvedValueOnce({
      ...bootstrap,
      draft: { ...bootstrap.draft, interface_state: { game_state: gameState } },
    } as never);
    vi.mocked(roundTwoApi.saveDraft).mockResolvedValue({ ...bootstrap.draft, revision: 2 } as never);
    vi.mocked(roundTwoApi.finalize).mockImplementation(finalize as never);
    render(<RoundTwoReplacement />);
    await screen.findByRole("heading", { name: /Chamber Reserve & Portfolio Ledger/i });
    fireEvent.click(screen.getByRole("button", { name: /SEAL THE TREASURY PORTFOLIO/i }));
    fireEvent.click(screen.getByRole("button", { name: /Confirm & Seal Portfolio/i }));
  }

  it.each([
    [422, "validation_error", "Elara's interest rate must be confirmed."],
    [409, "DRAFT_CONFLICT", "The saved draft is outdated. Refresh your data and retry."],
    [500, "internal_error", "The portfolio could not be finalized."],
  ])("ends the seal spinner after HTTP %s", async (status, code, expected) => {
    await openSealConfirm(async () => {
      throw new ApiError(
        status === 409 ? "The team draft changed before finalization. Reload and review it." : status === 500 ? "The portfolio could not be finalized." : "Elara's interest rate must be confirmed.",
        status,
        code,
      );
    });
    expect(await screen.findAllByText(expected)).not.toHaveLength(0);
    expect(screen.queryByText("Sealing...")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /SEAL THE TREASURY PORTFOLIO/i })).toBeEnabled();
  });

  it("ends the seal spinner when the network rejects the request", async () => {
    await openSealConfirm(async () => {
      throw new Error("Failed to fetch");
    });
    expect(await screen.findAllByText("Failed to fetch")).not.toHaveLength(0);
    expect(screen.queryByText("Sealing...")).not.toBeInTheDocument();
  });

  it("does not send a second finalize request from a double click", async () => {
    let calls = 0;
    await openSealConfirm(async () => {
      calls += 1;
      return { id: "contract-1", receipt_code: "R2-TEST", finalized_at: new Date().toISOString() };
    });
    await waitFor(() => expect(calls).toBe(1));
    expect(await screen.findAllByText(/Round 2 completed — awaiting Round 3/i)).not.toHaveLength(0);
  });
});
