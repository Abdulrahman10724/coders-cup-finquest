import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import RoundTwoReplacement from "@/features/round-two/replacement/round-two-replacement";
import { roundTwoApi } from "@/features/round-two/replacement/round-two-api";
import { ApiError, apiRequest } from "@/lib/api/client";
import scenarioContent from "../../../competition-content/round-2/scenarios/credit-council-v2.json";
import {
  createInitialGameState,
} from "@/features/round-two/replacement/types/gameState";
import type { BorrowerScenario } from "@/features/round-two/replacement/data/contracts";

vi.mock("@/features/round-two/replacement/round-two-api", () => ({
  roundTwoApi: { bootstrap: vi.fn(), saveDraft: vi.fn(), finalize: vi.fn() },
}));

const competition = vi.hoisted(() => ({ teamName: "Team Phoenix" as string | null }));
vi.mock("@/features/competition/competition-provider", () => ({
  useOptionalCompetition: () =>
    competition.teamName === null ? null : { me: { team: { name: competition.teamName } } },
}));

vi.mock("@/lib/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/client")>();
  return { ...actual, apiRequest: vi.fn() };
});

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
    competition.teamName = "Team Phoenix";
    window.localStorage.clear();
    vi.mocked(roundTwoApi.bootstrap).mockReset();
    vi.mocked(roundTwoApi.saveDraft).mockReset();
    vi.mocked(roundTwoApi.finalize).mockReset();
    vi.mocked(apiRequest).mockReset();
    vi.mocked(apiRequest).mockResolvedValue({ can_access: false } as never);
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
    const background = screen.getByRole("region", { name: "Background: Elara Vance" });
    expect(background).toHaveTextContent("Weasleys' Wizard Wheezes");
    expect(background).toHaveTextContent("110 G");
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

    fireEvent.click(screen.getByRole("button", { name: /ENTER THE COUNCIL/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Open Treasury/i }));
    expect(screen.queryByRole("button", { name: /More options/i })).not.toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: /Chamber Reserve & Portfolio Ledger/i })).toBeVisible();
    expect(screen.getByLabelText("Six Borrower Petitions Ledger")).toBeVisible();
  });

  async function openElaraSlip() {
    render(<RoundTwoReplacement />);
    await screen.findByRole("heading", { name: "THE CREDIT COUNCIL" });
    fireEvent.click(screen.getByRole("button", { name: /ENTER THE COUNCIL/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Elara Vance, requested 110 Galleons/i }));
    await screen.findByRole("navigation", { name: "Borrower investigation views" });
    fireEvent.click(screen.getByRole("button", { name: "Decision Slip" }));
  }

  it("offers exactly Dossier, Map and Decision Slip — no Questions module", async () => {
    render(<RoundTwoReplacement />);
    await screen.findByRole("heading", { name: "THE CREDIT COUNCIL" });
    fireEvent.click(screen.getByRole("button", { name: /ENTER THE COUNCIL/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Elara Vance, requested 110 Galleons/i }));
    const nav = await screen.findByRole("navigation", { name: "Borrower investigation views" });
    const tabs = Array.from(nav.querySelectorAll("button")).map((item) => item.textContent?.trim());
    expect(tabs).toEqual(["Dossier", "Map", "Decision Slip"]);
    expect(screen.queryByRole("button", { name: "Questions" })).not.toBeInTheDocument();
  });

  it("reopens a legacy draft saved on the retired Questions tab on the dossier, keeping its decisions", async () => {
    const scenarios = scenarioContent.public.borrowers.map((item) => item.context) as BorrowerScenario[];
    const legacy = createInitialGameState(scenarios) as unknown as Record<string, unknown> & {
      borrowers: Record<string, Record<string, unknown>>;
    };
    legacy.screen = "borrower_workspace";
    legacy.activeBorrowerId = "elara";
    legacy.activeBorrowerTab = "investigation";
    legacy.borrowers.elara = { ...legacy.borrowers.elara, allocationInput: "55",
      investigationAnswers: { "R2-ELARA-Q01": "24" } };
    vi.mocked(roundTwoApi.bootstrap).mockResolvedValueOnce({
      ...bootstrap, draft: { ...bootstrap.draft, interface_state: { game_state: legacy } },
    } as never);
    render(<RoundTwoReplacement />);
    const nav = await screen.findByRole("navigation", { name: "Borrower investigation views" });
    expect(nav.querySelector("button.font-bold")?.textContent).toBe("Dossier");
    fireEvent.click(screen.getByRole("button", { name: "Decision Slip" }));
    expect(screen.getByLabelText("Allocation")).toHaveValue("55");
  });

  it("never warns about compliance versus allocation for any classification", async () => {
    await openElaraSlip();
    const allocation = screen.getByLabelText("Allocation");
    for (const label of ["Restricted", "Needs Investigation", "Eligible"]) {
      fireEvent.click(screen.getByRole("button", { name: label }));
      for (const amount of ["100", "0"]) {
        fireEvent.change(allocation, { target: { value: amount } });
        expect(screen.queryByText(/but allocated/i)).not.toBeInTheDocument();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      }
    }
  }, 10_000);

  it("pre-fills the signature with the authenticated team name and never requires it", async () => {
    await openElaraSlip();
    const signature = screen.getByLabelText(/Signature/);
    expect(signature).toHaveValue("Team Phoenix");
    const checklist = screen.getByLabelText("To seal checklist");
    expect(checklist).not.toHaveTextContent(/Signature/);
    fireEvent.change(signature, { target: { value: "Phoenix Underwriters" } });
    expect(signature).toHaveValue("Phoenix Underwriters");
  });

  it("keeps each borrower's custom signature across borrower switches and reloads", async () => {
    await openElaraSlip();
    fireEvent.change(screen.getByLabelText(/Signature/), { target: { value: "Phoenix Underwriters" } });
    fireEvent.click(screen.getByTitle("Back to Council Table"));
    fireEvent.click(await screen.findByRole("button", { name: /Rowan Thorne, requested 140 Galleons/i }));
    fireEvent.click(await screen.findByRole("button", { name: "Decision Slip" }));
    expect(screen.getByLabelText(/Signature/)).toHaveValue("Team Phoenix");
    await waitFor(() => {
      const last = vi.mocked(roundTwoApi.saveDraft).mock.calls.at(-1)?.[0] as {
        interface_state: { game_state: { borrowers: Record<string, { signature: string }> } };
      };
      expect(last.interface_state.game_state.borrowers.elara.signature).toBe("Phoenix Underwriters");
      expect(last.interface_state.game_state.borrowers.rowan.signature).toBe("");
    }, { timeout: 3000 });
  });

  it("restores a saved custom signature after a reload", async () => {
    const scenarios = scenarioContent.public.borrowers.map((item) => item.context) as BorrowerScenario[];
    const state = createInitialGameState(scenarios);
    state.screen = "borrower_workspace";
    state.activeBorrowerId = "elara";
    state.activeBorrowerTab = "decision_slip";
    state.borrowers.elara = { ...state.borrowers.elara, signature: "Phoenix Underwriters" };
    vi.mocked(roundTwoApi.bootstrap).mockResolvedValueOnce({
      ...bootstrap, draft: { ...bootstrap.draft, interface_state: { game_state: state } },
    } as never);
    render(<RoundTwoReplacement />);
    expect(await screen.findByLabelText(/Signature/)).toHaveValue("Phoenix Underwriters");
  });

  it("leaves the signature empty (server signs with the team) when no team name is known", async () => {
    competition.teamName = null;
    await openElaraSlip();
    expect(screen.getByLabelText(/Signature/)).toHaveValue("");
    expect(screen.queryByRole("button", { name: "Quick Sign" })).not.toBeInTheDocument();
  });

  it("rejects a loan: compliance stays selectable and a written justification is required", async () => {
    await openElaraSlip();
    fireEvent.click(screen.getByRole("button", { name: /Reject this loan/i }));
    // No intermediate rejection stamp/animation before Save & Seal.
    expect(screen.queryByText("REJECTED")).not.toBeInTheDocument();
    const seal = screen.getByRole("button", { name: /SEAL & SAVE SLIP/i });
    const checklist = screen.getByLabelText("To seal checklist");
    // Rejecting no longer picks a classification: Compliance and Justification remain.
    expect([...checklist.querySelectorAll("button")].map((item) => item.textContent)).toEqual(
      [expect.stringMatching(/Compliance/), expect.stringMatching(/Justification/)],
    );
    expect(seal).toBeDisabled();
    // A loan can be rejected on affordability alone and still be classified Eligible.
    const eligible = screen.getByRole("button", { name: "Eligible" });
    fireEvent.click(eligible);
    expect(eligible).toHaveAttribute("aria-pressed", "true");
    const justification = screen.getByRole("textbox", { name: /Justification/i });
    fireEvent.change(justification, { target: { value: "Too short" } });
    expect(seal).toBeDisabled();
    fireEvent.change(justification, {
      target: { value: "Real FCF is too small for any 110 G instalment under the 40% limit." },
    });
    expect(seal).toBeEnabled();
    fireEvent.click(seal);
    expect(await screen.findByText(/ELARA VANCE · LOAN REJECTED/i, {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getAllByText(/ELARA VANCE · LOAN REJECTED/i)).toHaveLength(1);
    await waitFor(() => {
      const saved = vi.mocked(roundTwoApi.saveDraft).mock.calls.at(-1)?.[0] as {
        decisions: Array<Record<string, unknown>>;
      };
      const elara = saved.decisions.find((item) => item.borrower_id === "elara");
      expect(elara).toMatchObject({
        rejected: true, allocation: "0", annual_interest_rate: null, duration_months: null,
        compliance_assessment: "Eligible under the published policy", attestation: "Team Phoenix", saved: true,
        justification: "Real FCF is too small for any 110 G instalment under the 40% limit.",
      });
    });
  }, 15_000);

  it("Undo Reject restores the earlier classification and editable terms", async () => {
    await openElaraSlip();
    fireEvent.click(screen.getByRole("button", { name: "Eligible" }));
    fireEvent.click(screen.getByRole("button", { name: /Reject this loan/i }));
    expect(screen.getByLabelText("Allocation")).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /Undo reject/i }));
    expect(screen.getByLabelText("Allocation")).toBeEnabled();
    expect(screen.getByRole("button", { name: "Eligible" })).toHaveAttribute("aria-pressed", "true");
  });

  it("only allows rejecting once the allocated amount is cleared", async () => {
    await openElaraSlip();
    const allocation = screen.getByLabelText("Allocation");
    fireEvent.change(allocation, { target: { value: "55" } });
    const reject = screen.getByRole("button", { name: /Reject this loan/i });
    expect(reject).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(reject);
    expect(screen.getByRole("alert")).toHaveTextContent("Clear the allocated amount before rejecting this loan.");
    expect(screen.queryByRole("button", { name: /Undo reject/i })).not.toBeInTheDocument();
    // Clearing the amount removes the notice and allows the rejection.
    fireEvent.change(allocation, { target: { value: "" } });
    expect(screen.queryByText("Clear the allocated amount before rejecting this loan.")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Reject this loan/i }));
    expect(screen.getByRole("button", { name: /Undo reject/i })).toBeInTheDocument();
  });

  it("opens Council Rules from the top bar, outside the menu, without private answers", async () => {
    render(<RoundTwoReplacement />);
    await screen.findByRole("heading", { name: "THE CREDIT COUNCIL" });
    fireEvent.click(screen.getByRole("button", { name: "Council Rules" }));
    const dialog = screen.getByRole("dialog", { name: "Council Rules" });
    expect(dialog).toHaveTextContent("Points system (out of 100)");
    expect(dialog).toHaveTextContent("−10 points for every policy-restricted borrower you fund");
    expect(dialog).toHaveTextContent("Clause II");
    // Private organizer data never appears.
    expect(dialog.textContent).not.toMatch(/organizer_benchmarks|prohibitedRouteExists|55 G|64 G/);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Council Rules" })).not.toBeInTheDocument();
    // The old "⋯" menu (Treasury & Settings, Lending Policy) is gone.
    expect(screen.queryByRole("button", { name: /More options/i })).not.toBeInTheDocument();
    expect(screen.queryByText("Lending Policy")).not.toBeInTheDocument();
  });

  it("Formula Sheet downloads the PDF when published, otherwise says it is coming", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(null, { status: 404 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<RoundTwoReplacement />);
    await screen.findByRole("heading", { name: "THE CREDIT COUNCIL" });
    fireEvent.click(screen.getByRole("button", { name: "Formula Sheet" }));
    expect(await screen.findByText("The formula sheet will be available soon.")).toBeInTheDocument();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200, headers: { "content-type": "application/pdf" } }));
    fireEvent.click(screen.getByRole("button", { name: "Formula Sheet" }));
    expect(await screen.findByText("Formula sheet downloaded.")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith("/downloads/finquest-round2-formula-sheet.pdf", expect.anything());
    expect(click).toHaveBeenCalledTimes(1);
    click.mockRestore();
    vi.unstubAllGlobals();
  });

  it("shows no compliance warnings in the final confirmation dialog", async () => {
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
    expect(dialog).not.toHaveTextContent(/but allocated|Review compliance decisions/i);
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

  async function openSealConfirm(finalize: (payload: { idempotency_key: string }) => Promise<unknown>) {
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

  const receipt = () => ({
    id: "contract-1", receipt_code: "R2-TEST", finalized_at: new Date().toISOString(),
  });

  function sealedBootstrap() {
    const gameState = sealedRejectedPortfolio();
    return {
      ...bootstrap,
      session: { ...bootstrap.session, status: "finalized" as const },
      draft: { ...bootstrap.draft, revision: 2, interface_state: { game_state: gameState } },
      contract: receipt(),
    };
  }

  it.each([
    [422, "validation_error", "Elara's interest rate must be confirmed."],
    [409, "DRAFT_CONFLICT", "The saved draft is outdated. Refresh your data and retry."],
    [409, "SCENARIO_VERSION_UNSUPPORTED", "Round 2 content v3 (round2-40-40-20-benchmark-v1) must be published by the organizer before contracts can be sealed. Your saved decisions are kept."],
    [403, "UNAUTHORIZED", "This account is not assigned to an active competition team."],
  ])("ends the seal spinner after HTTP %s %s and allows a retry", async (status, code, expected) => {
    const messages: Record<string, string> = {
      validation_error: "Elara's interest rate must be confirmed.",
      DRAFT_CONFLICT: "The team draft changed before finalization. Reload and review it.",
      SCENARIO_VERSION_UNSUPPORTED: expected,
      UNAUTHORIZED: expected,
    };
    await openSealConfirm(async () => {
      throw new ApiError(messages[code], status, code);
    });
    expect(await screen.findAllByText(expected)).not.toHaveLength(0);
    expect(screen.queryByText("Sealing...")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /SEAL THE TREASURY PORTFOLIO/i })).toBeEnabled();
    // Decisions are preserved: the treasury still lists every borrower as reviewed.
    expect(screen.queryByText(/not yet reviewed/i)).not.toBeInTheDocument();
  });

  it.each([
    ["HTTP 500", () => new ApiError("Internal error.", 500, "internal_error")],
    ["network failure", () => new ApiError("The server could not be reached. Check your connection and retry.", 0, "network_error")],
    ["timeout", () => new ApiError("The server did not respond in time. Check your connection and retry.", 408, "timeout")],
  ])("after an uncertain %s with no server contract, stops loading and retries with the same key", async (_label, makeError) => {
    const keys: string[] = [];
    let attempt = 0;
    await openSealConfirm(async (payload: { idempotency_key: string }) => {
      keys.push(payload.idempotency_key);
      attempt += 1;
      if (attempt === 1) throw makeError();
      return receipt();
    });
    // The server is asked several times (it may still be committing) before a retry is offered.
    expect(await screen.findAllByText(/select Seal again to retry/i, {}, { timeout: 20000 })).not.toHaveLength(0);
    expect(screen.queryByText("Sealing...")).not.toBeInTheDocument();
    // The authoritative status was queried before offering a retry.
    expect(vi.mocked(roundTwoApi.bootstrap).mock.calls.length).toBeGreaterThanOrEqual(2);
    fireEvent.click(screen.getByRole("button", { name: /SEAL THE TREASURY PORTFOLIO/i }));
    fireEvent.click(screen.getByRole("button", { name: /Confirm & Seal Portfolio/i }));
    expect(await screen.findAllByText(/PORTFOLIO SEALED/)).not.toHaveLength(0);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  }, 30000);

  it("restores the sealed state when a timed-out finalize actually committed", async () => {
    await openSealConfirm(async () => {
      vi.mocked(roundTwoApi.bootstrap).mockResolvedValue(sealedBootstrap() as never);
      throw new ApiError("The server did not respond in time. Check your connection and retry.", 408, "timeout");
    });
    expect(await screen.findAllByText(/PORTFOLIO SEALED/)).not.toHaveLength(0);
    expect(screen.queryByText("Sealing...")).not.toBeInTheDocument();
    expect(roundTwoApi.finalize).toHaveBeenCalledTimes(1);
  });

  it("stops the spinner immediately on success even while Round 3 access is still pending", async () => {
    let resolveAccess: (value: unknown) => void = () => undefined;
    vi.mocked(apiRequest).mockImplementation(
      () => new Promise((resolve) => { resolveAccess = resolve; }) as never,
    );
    await openSealConfirm(async () => receipt());
    expect(await screen.findAllByText(/PORTFOLIO SEALED/)).not.toHaveLength(0);
    expect(screen.queryByText("Sealing...")).not.toBeInTheDocument();
    expect(await screen.findAllByText(/Checking Round 3 access/i)).not.toHaveLength(0);
    expect(screen.queryByText("Sealing...")).not.toBeInTheDocument();
    resolveAccess({ can_access: true });
    expect((await screen.findAllByRole("link", { name: /PROCEED TO ROUND 3/i })).length).toBeGreaterThan(0);
  });

  it("shows a retry when Round 3 access verification fails, and links only once authorized", async () => {
    vi.mocked(apiRequest).mockRejectedValueOnce(new ApiError("down", 503, "unavailable"));
    await openSealConfirm(async () => receipt());
    const retries = await screen.findAllByRole("button", { name: /Retry access check/i });
    expect(screen.queryByRole("link", { name: /PROCEED TO ROUND 3/i })).not.toBeInTheDocument();
    vi.mocked(apiRequest).mockResolvedValueOnce({ can_access: true } as never);
    fireEvent.click(retries[0]);
    expect((await screen.findAllByRole("link", { name: /PROCEED TO ROUND 3/i })).length).toBeGreaterThan(0);
  });

  it("shows awaiting Round 3 when the organizer gate is still locked", async () => {
    await openSealConfirm(async () => receipt());
    expect(await screen.findAllByText(/Round 2 completed — awaiting Round 3/i)).not.toHaveLength(0);
    expect(screen.queryByRole("link", { name: /PROCEED TO ROUND 3/i })).not.toBeInTheDocument();
  });

  it("does not send a second finalize request from a double click", async () => {
    let calls = 0;
    await openSealConfirm(async () => {
      calls += 1;
      return receipt();
    });
    fireEvent.click(screen.getByRole("button", { name: /SEAL/i, hidden: true }));
    await waitFor(() => expect(calls).toBe(1));
    expect(await screen.findAllByText(/Round 2 completed — awaiting Round 3/i)).not.toHaveLength(0);
    expect(calls).toBe(1);
  });

  it("waits for an in-flight autosave before the final save — never two concurrent writes", async () => {
    let active = 0;
    let maxActive = 0;
    let releaseFirst: () => void = () => undefined;
    let call = 0;
    const gameState = sealedRejectedPortfolio();
    vi.mocked(roundTwoApi.bootstrap).mockResolvedValueOnce({
      ...bootstrap,
      draft: { ...bootstrap.draft, interface_state: { game_state: gameState } },
    } as never);
    vi.mocked(roundTwoApi.saveDraft).mockImplementation(async () => {
      call += 1;
      active += 1;
      maxActive = Math.max(maxActive, active);
      try {
        if (call === 1) await new Promise<void>((resolve) => { releaseFirst = resolve; });
        return { ...bootstrap.draft, revision: 1 + call } as never;
      } finally {
        active -= 1;
      }
    });
    vi.mocked(roundTwoApi.finalize).mockResolvedValue(receipt() as never);
    render(<RoundTwoReplacement />);
    await screen.findByRole("heading", { name: /Chamber Reserve & Portfolio Ledger/i });
    // Trigger an autosave (any state change) and let its debounce fire.
    fireEvent.click(screen.getByRole("button", { name: /Council Table/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Open Treasury/i }));
    await waitFor(() => expect(call).toBe(1), { timeout: 3000 });
    fireEvent.click(screen.getByRole("button", { name: /SEAL THE TREASURY PORTFOLIO/i }));
    fireEvent.click(screen.getByRole("button", { name: /Confirm & Seal Portfolio/i }));
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(call).toBe(1);
    expect(roundTwoApi.finalize).not.toHaveBeenCalled();
    releaseFirst();
    expect(await screen.findAllByText(/PORTFOLIO SEALED/)).not.toHaveLength(0);
    expect(maxActive).toBe(1);
    // The autosave already confirmed exactly this state, so the seal reuses its
    // revision instead of sending a redundant second save.
    expect(call).toBe(1);
    expect(vi.mocked(roundTwoApi.finalize).mock.calls[0][0].expected_revision).toBe(2);
  });

  it("reconciles a DRAFT_CONFLICT on autosave against the server revision, then seals with it", async () => {
    let call = 0;
    const revisions: Array<number | undefined> = [];
    const gameState = sealedRejectedPortfolio();
    vi.mocked(roundTwoApi.bootstrap)
      .mockResolvedValueOnce({
        ...bootstrap,
        draft: { ...bootstrap.draft, interface_state: { game_state: gameState } },
      } as never)
      .mockResolvedValue({ ...bootstrap, draft: { ...bootstrap.draft, revision: 7 } } as never);
    vi.mocked(roundTwoApi.saveDraft).mockImplementation(async (payload) => {
      call += 1;
      revisions.push(payload.expected_revision as number | undefined);
      if (call === 1) throw new ApiError("The team draft was updated elsewhere. Reload before saving.", 409, "DRAFT_CONFLICT");
      return { ...bootstrap.draft, revision: 8 } as never;
    });
    vi.mocked(roundTwoApi.finalize).mockResolvedValue(receipt() as never);
    render(<RoundTwoReplacement />);
    await screen.findByRole("heading", { name: /Chamber Reserve & Portfolio Ledger/i });
    fireEvent.click(screen.getByRole("button", { name: /Council Table/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Open Treasury/i }));
    await waitFor(() => expect(call).toBe(2), { timeout: 3000 });
    expect(revisions).toEqual([1, 7]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /SEAL THE TREASURY PORTFOLIO/i }));
    fireEvent.click(screen.getByRole("button", { name: /Confirm & Seal Portfolio/i }));
    expect(await screen.findAllByText(/PORTFOLIO SEALED/)).not.toHaveLength(0);
    expect(vi.mocked(roundTwoApi.finalize).mock.calls[0][0].expected_revision).toBe(8);
  });

  it("disables sealing on load when the server reports the content cannot be sealed", async () => {
    const gameState = sealedRejectedPortfolio();
    const message = "Round 2 content v3 (round2-40-40-20-benchmark-v1) must be published by the organizer before contracts can be sealed. Your saved decisions are kept.";
    vi.mocked(roundTwoApi.bootstrap).mockResolvedValueOnce({
      ...bootstrap,
      draft: { ...bootstrap.draft, interface_state: { game_state: gameState } },
      sealing: { available: false, code: "SCENARIO_VERSION_UNSUPPORTED", message },
    } as never);
    render(<RoundTwoReplacement />);
    await screen.findByRole("heading", { name: /Chamber Reserve & Portfolio Ledger/i });
    expect(screen.getByText(/Sealing unavailable:/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /SEAL THE TREASURY PORTFOLIO/i })).toBeDisabled();
    expect(roundTwoApi.finalize).not.toHaveBeenCalled();
  });

  it("always saves the on-screen decisions before sealing a freshly loaded page", async () => {
    await openSealConfirm(async () => receipt());
    expect(await screen.findAllByText(/PORTFOLIO SEALED/)).not.toHaveLength(0);
    expect(roundTwoApi.saveDraft).toHaveBeenCalledTimes(1);
    const saved = vi.mocked(roundTwoApi.saveDraft).mock.calls[0][0] as { decisions: unknown[] };
    expect(saved.decisions).toHaveLength(6);
    expect(vi.mocked(roundTwoApi.saveDraft).mock.invocationCallOrder[0])
      .toBeLessThan(vi.mocked(roundTwoApi.finalize).mock.invocationCallOrder[0]);
  });
});
