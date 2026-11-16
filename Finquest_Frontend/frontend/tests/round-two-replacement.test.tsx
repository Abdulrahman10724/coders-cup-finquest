import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import RoundTwoReplacement from "@/features/round-two/replacement/round-two-replacement";
import { roundTwoApi } from "@/features/round-two/replacement/round-two-api";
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

    await waitFor(() => expect(roundTwoApi.saveDraft).toHaveBeenCalled());
    const latest = vi.mocked(roundTwoApi.saveDraft).mock.calls.at(-1)?.[0] as {
      interface_state?: { game_state?: { borrowers?: Record<string, { investigationAnswers?: Record<string, string> }> } };
    };
    expect(latest.interface_state?.game_state?.borrowers?.elara?.investigationAnswers?.["R2-ELARA-Q01"]).toBe("24");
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
});
