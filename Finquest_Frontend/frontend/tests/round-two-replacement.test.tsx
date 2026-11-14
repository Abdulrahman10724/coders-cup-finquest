import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import RoundTwoReplacement from "@/features/round-two/replacement/round-two-replacement";
import { roundTwoApi } from "@/features/round-two/replacement/round-two-api";
import scenarioContent from "../../../competition-content/round-2/scenarios/credit-council-v2.json";

vi.mock("@/features/round-two/replacement/round-two-api", () => ({
  roundTwoApi: { bootstrap: vi.fn(), saveDraft: vi.fn(), finalize: vi.fn() },
}));

const bootstrap = {
  schema_version: "round2-bootstrap-v1" as const,
  scenario: { content_version: 2, ruleset_version: "r2-financial-v1", public_content: scenarioContent.public },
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
    expect(screen.getByRole("button", { name: "Accessible List View" })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Decision Slip" }));
    expect(screen.getByRole("heading", { name: /Elara Vance/i })).toBeVisible();
    expect(screen.getByLabelText("Annual Interest Rate Dial (5% to 20%)")).toBeVisible();

    await waitFor(() => expect(roundTwoApi.bootstrap).toHaveBeenCalled());
  });

  it("opens the treasury ledger from the backend bootstrap", async () => {
    render(<RoundTwoReplacement />);
    await screen.findByRole("heading", { name: "THE CREDIT COUNCIL" });

    fireEvent.click(screen.getByRole("button", { name: "Treasury" }));
    expect(await screen.findByRole("heading", { name: /Chamber Reserve & Portfolio Ledger/i })).toBeVisible();
    expect(screen.getByLabelText("Six Borrower Petitions Ledger")).toBeVisible();
  });
});
