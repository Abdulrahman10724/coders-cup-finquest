import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import RoundTwoReplacement from "@/features/round-two/replacement/round-two-replacement";
import { DecisionSlipScreen } from "@/features/round-two/replacement/components/DecisionSlipScreen";
import { roundTwoApi } from "@/features/round-two/replacement/round-two-api";
import { apiRequest } from "@/lib/api/client";
import { writeDraftBackup } from "@/features/round-two/replacement/lib/draftBackup";
import { createInitialGameState } from "@/features/round-two/replacement/types/gameState";
import type { BorrowerScenario } from "@/features/round-two/replacement/data/contracts";
import scenarioContent from "../../../competition-content/round-2/scenarios/credit-council-v2.json";

vi.mock("@/features/round-two/replacement/round-two-api", () => ({
  roundTwoApi: { bootstrap: vi.fn(), saveDraft: vi.fn(), finalize: vi.fn() },
}));
vi.mock("@/lib/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/client")>();
  return { ...actual, apiRequest: vi.fn() };
});

const scenarios = scenarioContent.public.borrowers.map((item) => item.context) as BorrowerScenario[];
const draftId = "draft-under-test";
const bootstrap = (revision: number, gameState?: unknown) => ({
  schema_version: "round2-bootstrap-v1" as const,
  scenario: { content_version: 3, ruleset_version: "r2", public_content: scenarioContent.public },
  session: { id: "s", started_at: new Date().toISOString(), ends_at: new Date(Date.now() + 2_700_000).toISOString(),
    status: "active" as const, server_now: new Date().toISOString() },
  draft: { id: draftId, revision, allocations: {}, decisions: [],
    interface_state: gameState ? { game_state: gameState } : {}, graph_progress: {}, updated_at: new Date().toISOString() },
  contract: null,
  sealing: { available: true, code: null, message: null },
});

/** Elara approved at 55 G on this device, not yet saved to the server. */
function locallyEditedState() {
  const state = createInitialGameState(scenarios);
  state.screen = "treasury";
  state.borrowers.elara = {
    ...state.borrowers.elara, isRejected: false, allocationInput: "55", ratePercent: 8, durationMonths: 6,
    rateLocked: true, complianceStamp: "Eligible under the published policy", signature: "Team seal", slipSaved: true,
    savedDecision: { status: "Approved", allocation: 55, ratePercent: 8, durationMonths: 6,
      complianceStamp: "Eligible under the published policy", savedAt: "12:00" },
  } as never;
  return state;
}

describe("Round 2 reload safety", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.mocked(roundTwoApi.bootstrap).mockReset();
    vi.mocked(roundTwoApi.saveDraft).mockReset();
    vi.mocked(apiRequest).mockReset();
    vi.mocked(apiRequest).mockResolvedValue({ can_access: false } as never);
    vi.mocked(roundTwoApi.saveDraft).mockImplementation(async (payload) =>
      ({ ...bootstrap(1).draft, revision: Number(payload.expected_revision) + 1 }) as never);
  });

  it("restores decisions that had not reached the server when the page reloaded, and saves them", async () => {
    writeDraftBackup(draftId, { baseRevision: 1, dirty: true, state: locallyEditedState() });
    vi.mocked(roundTwoApi.bootstrap).mockResolvedValue(bootstrap(1) as never);
    render(<RoundTwoReplacement />);
    await screen.findByRole("heading", { name: /Chamber Reserve & Portfolio Ledger/i });
    expect(screen.getAllByText("APPROVED").length).toBeGreaterThan(0);
    await waitFor(() => expect(roundTwoApi.saveDraft).toHaveBeenCalled());
    const payload = vi.mocked(roundTwoApi.saveDraft).mock.calls[0][0] as { decisions: Array<{ borrower_id: string; allocation: string }>; expected_revision: number };
    expect(payload.expected_revision).toBe(1);
    expect(payload.decisions.find((item) => item.borrower_id === "elara")?.allocation).toBe("55");
  });

  it("ignores the local copy when the server already holds newer saves", async () => {
    writeDraftBackup(draftId, { baseRevision: 1, dirty: true, state: locallyEditedState() });
    vi.mocked(roundTwoApi.bootstrap).mockResolvedValue(bootstrap(4, { screen: "treasury" }) as never);
    render(<RoundTwoReplacement />);
    await screen.findByRole("heading", { name: /Chamber Reserve & Portfolio Ledger/i });
    expect(screen.queryAllByText("APPROVED")).toHaveLength(0);
    await new Promise((resolve) => setTimeout(resolve, 1000));
    expect(roundTwoApi.saveDraft).not.toHaveBeenCalled();
  });
});

describe("Decision Slip seal targets the sealed borrower", () => {
  function slipProps(borrower: BorrowerScenario, onSaveSlip: (id: string) => void) {
    const state = createInitialGameState(scenarios);
    const borrowerState = { ...state.borrowers[borrower.id], isRejected: true,
      complianceStamp: "Insufficient evidence for a definitive conclusion", signature: "Team seal",
      justification: "Rejected: FCF cannot carry any instalment." } as never;
    const noop = () => undefined;
    return {
      borrower, borrowers: scenarios, treasuryTotal: 400, borrowerState,
      allBorrowers: { ...state.borrowers, [borrower.id]: borrowerState }, portfolioSealed: false,
      hasPlayedFullSlipSealInSession: false, reducedMotion: true, onUpdateCalculation: noop, onToggleRecheckFlag: noop,
      onSelectComplianceStamp: noop, onToggleCiteDoc: noop, onUpdateCiteWhy: noop, onSelectRate: noop,
      onToggleRateLock: noop, onSelectDuration: noop, onUpdateAllocation: noop, onToggleReject: noop,
      onUpdateSignature: noop, onUpdateJustification: noop, onSaveSlip, onBackToCouncil: noop, soundEnabled: false,
    };
  }

  it("saves the sealed borrower even if the slip closes before the seal animation ends", () => {
    vi.useFakeTimers();
    const onSaveSlip = vi.fn();
    const view = render(<DecisionSlipScreen {...slipProps(scenarios[1], onSaveSlip)} />);
    fireEvent.click(screen.getByRole("button", { name: /SEAL & SAVE SLIP/i }));
    view.unmount();
    expect(onSaveSlip).toHaveBeenCalledTimes(1);
    expect(onSaveSlip).toHaveBeenCalledWith(scenarios[1].id);
    vi.useRealTimers();
  });

  it("saves the sealed borrower, not whichever borrower is open when the animation ends", () => {
    vi.useFakeTimers();
    const onSaveSlip = vi.fn();
    const view = render(<DecisionSlipScreen {...slipProps(scenarios[1], onSaveSlip)} />);
    fireEvent.click(screen.getByRole("button", { name: /SEAL & SAVE SLIP/i }));
    view.rerender(<DecisionSlipScreen {...slipProps(scenarios[2], onSaveSlip)} />);
    act(() => { vi.advanceTimersByTime(2000); });
    expect(onSaveSlip).toHaveBeenCalledTimes(1);
    expect(onSaveSlip).toHaveBeenCalledWith(scenarios[1].id);
    vi.useRealTimers();
  });
});
