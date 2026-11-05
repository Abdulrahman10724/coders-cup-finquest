import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RoundTwoCinematic } from "@/features/round-two/round-two-cinematic";
import { TreasuryWorkspace } from "@/features/round-two/treasury-workspace";

const scenario = {
  id: "scenario", content_version_id: "version", content_key: "test", content_version: 2,
  ruleset_version: "test-v2", round_id: "round-2", challenge_id: "challenge", currency_unit: "G",
  treasury_amount: "600.0000", amount_policy: "fractional" as const, allow_partial: true,
  minimum_loan: "0", maximum_loan: "350", reserve_requirement: "50",
  interest_policy: { kind: "fixed", rate: "0" }, required_submission_fields: ["allocations", "justification"],
  borrowers: [
    { id: "a", key: "borrower-x", name: "Borrower X", requested_amount: "275.50", minimum_loan: "0", maximum_loan: "350", dataset_id: null, context: {} },
    { id: "b", key: "borrower-y", name: "Borrower Y", requested_amount: "410.25", minimum_loan: "0", maximum_loan: "350", dataset_id: null, context: {} },
  ],
};
const draft = {
  id: "draft", team_id: "team", scenario_id: "scenario", content_version_id: "version",
  allocations: { "borrower-x": "100", "borrower-y": "200" }, justification: "Evidence reviewed",
  evidence_references: [], revision: 3, updated_at: "2026-10-26T00:00:00Z",
  calculations: { total_allocated: "300", remaining_treasury: "300", treasury_utilization: "50", borrower_shortfalls: { "borrower-x": "175.50", "borrower-y": "210.25" } },
};
const tools = [{ id: "tool", key: "veritaserum", title: "Veritaserum Desk", status: "available" as const, interaction_type: "record_comparison", description: "Compare official records.", icon_key: "vial", content_version: 2, capabilities: ["compare"], available_actions: ["open"] }];

const mocks = vi.hoisted(() => ({
  saveDraft: vi.fn(), finalize: vi.fn(), receipt: vi.fn(), comparisons: vi.fn(),
  setDraft: vi.fn(), setContract: vi.fn(), setNotes: vi.fn(), setStrategies: vi.fn(), reload: vi.fn(),
}));

vi.mock("next/image", () => ({ default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt || "cinematic background"}/> }));
vi.mock("motion/react", () => ({ useReducedMotion: () => false }));
vi.mock("@/lib/api/client", () => ({
  ApiError: class extends Error { constructor(message: string, public status: number) { super(message); } },
  financeApi: { saveDraft: mocks.saveDraft, finalize: mocks.finalize },
  treasuryApi: { receipt: mocks.receipt, comparisons: mocks.comparisons },
}));
vi.mock("@/features/round-two/use-treasury-workspace", () => ({ useTreasuryWorkspace: () => ({
  scenario, draft, contract: undefined, registry: { scenario_id: "scenario", content_version_id: "version", content_version: 2, tools },
  evidence: [], notes: [], strategies: [], loading: false, error: "", setDraft: mocks.setDraft,
  setContract: mocks.setContract, setNotes: mocks.setNotes, setStrategies: mocks.setStrategies, reload: mocks.reload,
}) }));

describe("Round 2 treasury workspace", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.comparisons.mockResolvedValue({ tool_id: "tool", tool_key: "veritaserum", scenario_id: "scenario", content_version_id: "version", content_version: 2, subject_id: "borrower-x", data: { records: [] }, evidence_references: [], warnings: [] });
    mocks.receipt.mockResolvedValue({});
    mocks.saveDraft.mockResolvedValue({ ...draft, revision: 4 });
  });

  it("renders configured treasury and borrower stations without assuming four borrowers or 400 G", async () => {
    const user = userEvent.setup();
    render(<TreasuryWorkspace/>);
    expect(screen.getAllByText("600 G")[0]).toBeVisible();
    expect(screen.getByRole("tab", { name: /Borrower X/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: /Borrower Y/ })).toHaveAttribute("aria-selected", "false");
    expect(screen.queryByText("400 G")).not.toBeInTheDocument();
    expect(mocks.comparisons).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /01 Veritaserum Desk/ }));
    await waitFor(() => expect(mocks.comparisons).toHaveBeenCalledWith("borrower-x", expect.any(AbortSignal)));
    expect(mocks.receipt).toHaveBeenCalledWith("veritaserum", "opened", "borrower-x");
  });

  it("moves between stations with the arrow keys (tabs pattern)", async () => {
    const user = userEvent.setup();
    render(<TreasuryWorkspace/>);
    screen.getByRole("tab", { name: /Borrower X/ }).focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: /Borrower Y/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("textbox", { name: "Allocation for Borrower Y" })).toBeVisible();
  });

  it("keeps edited totals out of date until the backend validates a draft save", async () => {
    const user = userEvent.setup();
    render(<TreasuryWorkspace/>);
    const input = screen.getByRole("textbox", { name: "Allocation for Borrower X" });
    await user.clear(input); await user.type(input, "125.25");
    expect(screen.getByText(/out of date/)).toBeVisible();
    expect(screen.getByRole("button", { name: /Finalize/ })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: /Save & validate/ }));
    await waitFor(() => expect(mocks.saveDraft).toHaveBeenCalledWith(expect.objectContaining({ allocations: { "borrower-x": "125.25", "borrower-y": "200" }, expected_revision: 3 })));
  });

  it("shows a backend limit error on the borrower's gold ticket", async () => {
    const user = userEvent.setup();
    mocks.saveDraft.mockRejectedValue(Object.assign(new Error("allocation for borrower-x exceeds its configured maximum/request"), { status: 422 }));
    render(<TreasuryWorkspace/>);
    await user.click(screen.getByRole("button", { name: /Save & validate/ }));
    expect(await screen.findByText(/Over the request or maximum. The most this station can receive is 275.5 G/)).toBeVisible();
  });

  it("explains a revision conflict and offers a reload", async () => {
    const user = userEvent.setup();
    const { ApiError } = await import("@/lib/api/client");
    mocks.saveDraft.mockRejectedValue(new ApiError("The team draft was updated elsewhere. Reload before saving.", 409));
    render(<TreasuryWorkspace/>);
    await user.click(screen.getByRole("button", { name: /Save & validate/ }));
    expect(await screen.findByText("Another team member saved first. Reload the ledger.")).toBeVisible();
    expect(screen.getByRole("button", { name: /Reload the ledger/ })).toBeVisible();
  });
});

describe("Round 2 five-scene cinematic", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  it("uses backend scenario values and advances exactly one scene", () => {
    const complete = vi.fn();
    render(<RoundTwoCinematic scenario={scenario} onComplete={complete}/>);
    expect(screen.getByText(/Scene 1 of 5/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText(/Scene 2 of 5/)).toBeVisible();
    expect(screen.getByText(/600.0000 G/)).toBeVisible();
    act(() => vi.advanceTimersByTime(180));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText(/Scene 3 of 5/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /Skip to workspace/ }));
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it("auto-advances once per deadline, replays, and cleans up on unmount", () => {
    const complete = vi.fn();
    const view = render(<RoundTwoCinematic scenario={scenario} onComplete={complete}/>);
    act(() => vi.advanceTimersByTime(7_000));
    expect(screen.getByText(/Scene 2 of 5/)).toBeVisible();
    act(() => vi.advanceTimersByTime(8_000));
    expect(screen.getByText(/Scene 3 of 5/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /Replay/ }));
    expect(screen.getByText(/Scene 1 of 5/)).toBeVisible();
    view.unmount();
    act(() => vi.runAllTimers());
    expect(complete).not.toHaveBeenCalled();
  });

  it("exits automatically only after the fifth scene deadline", () => {
    const complete = vi.fn();
    render(<RoundTwoCinematic scenario={scenario} onComplete={complete}/>);
    [7_000, 8_000, 9_000, 8_000, 7_000].forEach((duration, index) => {
      act(() => vi.advanceTimersByTime(duration));
      if (index < 4) expect(screen.getByText(new RegExp(`Scene ${index + 2} of 5`))).toBeVisible();
    });
    expect(complete).toHaveBeenCalledTimes(1);
  });
});
