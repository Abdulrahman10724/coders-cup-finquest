import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssetCatalogWorkspace } from "@/features/round-three/asset-catalog";
import { SiegeIntro } from "@/features/round-three/siege-intro";
import { StationPanel } from "@/features/round-three/stations";
import { useLivingVault } from "@/features/round-three/use-living-vault";
import type { CrisisState, RoundThreeScenario, StationContract } from "@/types/api";

vi.mock("next/image", () => ({ default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} /> }));

const scenario: RoundThreeScenario = { id: "scenario", content_version: 3, ruleset_version: "rules-v3", current_chapter: { key: "bells", title: "The Bells", stations: ["gold-flow", "bank-run"] }, allowed_action_categories: ["route_gold", "pay_obligation"], released_events: [] };
const state: CrisisState = { session_id: "session", scenario_id: "scenario", state_revision: 2, current_chapter_key: "bells", current_turn: 1, turn_status: "open", source_contract_id: "contract", source_round2_content_version_id: "version", source_round2_ruleset_version: "r2", round3_ruleset_version: "rules-v3", state: { unrestricted_cash: "300.0000", vault_balances: { "cash-vault": "300.0000", junction: "0" } }, available_liquidity: "225.0000", public_scenario: scenario };
const goldStation: StationContract = { scenario_id: "scenario", content_version: 3, chapter_id: "bells", turn_id: 1, state_revision: 2, station_id: "gold-flow", objects: { nodes: [{ key: "cash-vault", label: "Operating Vault", restricted: false }, { key: "junction", label: "Junction", restricted: false }], channels: [{ key: "cash-junction", label: "Fast channel", source: "cash-vault", target: "junction", capacity: "100", fixed_fee: "2", settlement_turns: 0 }], balances: { "cash-vault": "300.0000", junction: "0" }, usage: {} }, available_actions: ["route_gold"], constraints: ["Principal is conserved"], objectives: [], known_events: [], warnings: [], financial_summary: {} };

const mocks = vi.hoisted(() => ({ scenario: vi.fn(), state: vi.fn(), initialize: vi.fn(), history: vi.fn(), station: vi.fn(), preview: vi.fn(), commit: vi.fn(), advanceTurn: vi.fn(), closeChapter: vi.fn() }));
vi.mock("motion/react", () => ({ useReducedMotion: () => false }));
vi.mock("@/lib/api/client", () => {
  class ApiError extends Error { constructor(message: string, public status: number, public code = "request_failed") { super(message); } }
  return { ApiError, livingVaultApi: mocks };
});

describe("Round 3 opening and station interactions", () => {
  beforeEach(() => vi.clearAllMocks());
  it("advances the five-scene opening exactly once and supports skip", () => {
    vi.useFakeTimers(); const complete = vi.fn();
    render(<SiegeIntro state={state} onComplete={complete}/>);
    expect(screen.getByText(/Scene 1 of 5/)).toBeVisible();
    act(() => vi.advanceTimersByTime(6200));
    expect(screen.getByText(/Scene 2 of 5/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /Skip/ }));
    fireEvent.click(screen.getByRole("button", { name: /Skip/ }));
    expect(complete).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("creates a data-driven exact-string gold route without committing it", async () => {
    const user = userEvent.setup(); const add = vi.fn(); const close = vi.fn();
    render(<StationPanel data={goldStation} add={add} close={close}/>);
    expect(screen.getByText("Operating Vault")).toBeVisible();
    await user.type(screen.getByRole("textbox", { name: "Amount to route" }), "25.1250");
    await user.click(screen.getByRole("button", { name: /Add route.*review plan/ }));
    expect(add).toHaveBeenCalledWith({ kind: "route_gold", resource_id: "cash-junction", source_id: "cash-vault", target_id: "junction", amount: "25.1250" });
    expect(close).toHaveBeenCalledTimes(1);
  });
});

describe("Round 3 authoritative session hook", () => {
  beforeEach(() => {
    vi.clearAllMocks(); mocks.scenario.mockResolvedValue(scenario); mocks.state.mockResolvedValue(state); mocks.history.mockResolvedValue([]); mocks.station.mockResolvedValue(goldStation);
    mocks.preview.mockResolvedValue({ state: { ...state, available_liquidity: "198.8750" }, ledger_preview: [{ entry_type: "gold_transfer" }] });
    mocks.commit.mockResolvedValue({ receipt_id: "receipt", state: { ...state, state_revision: 3 }, idempotent_replay: false });
  });
  afterEach(() => vi.restoreAllMocks());

  it("loads canonical state, previews without replacing it, then commits the receipt", async () => {
    const { result } = renderHook(() => useLivingVault());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.addAction({ kind: "route_gold", resource_id: "cash-junction", source_id: "cash-vault", target_id: "junction", amount: "25.1250" }));
    await act(async () => result.current.previewPlan());
    expect(result.current.state?.state_revision).toBe(2);
    expect(result.current.preview?.state.available_liquidity).toBe("198.8750");
    await act(async () => result.current.commitPlan());
    expect(result.current.state?.state_revision).toBe(3);
    expect(result.current.plan).toHaveLength(0);
    expect(mocks.commit).toHaveBeenCalledWith(expect.objectContaining({ expected_revision: 2, idempotency_key: expect.any(String) }));
  });

  it("reuses the commit safety key after an interrupted response", async () => {
    mocks.commit.mockRejectedValueOnce(new Error("connection interrupted")).mockResolvedValueOnce({ receipt_id: "receipt", state: { ...state, state_revision: 3 }, idempotent_replay: true });
    const { result } = renderHook(() => useLivingVault());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.addAction({ kind: "route_gold", resource_id: "cash-junction", source_id: "cash-vault", target_id: "junction", amount: "10" }));
    await act(async () => result.current.previewPlan());
    await act(async () => result.current.commitPlan());
    const firstKey = mocks.commit.mock.calls[0][0].idempotency_key;
    await act(async () => result.current.commitPlan());
    expect(mocks.commit.mock.calls[1][0].idempotency_key).toBe(firstKey);
    expect(result.current.notice).toMatch(/receipt recovered safely/i);
  });
});

describe("Round 3 asset investigation record", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens INVESTIGATE as one banking document without selling", () => {
    const onActionStaged = vi.fn();
    render(
      <AssetCatalogWorkspace
        onReturnToDashboard={() => {}}
        onActionStaged={onActionStaged}
        stagedAssetKeys={[]}
      />,
    );

    fireEvent.click(screen.getAllByRole("button", { name: "INVESTIGATE" })[0]);

    expect(screen.getByRole("heading", { name: "ASSET INVESTIGATION RECORD" })).toBeVisible();
    expect(screen.getByText("GRINGOTTS BANKING CORPORATION")).toBeVisible();
    expect(screen.getByRole("heading", { name: "The Golden Astrolabe" })).toBeVisible();
    expect(screen.getByText("CLUE 01 — OWNERSHIP & LEGAL RECORD")).toBeVisible();
    expect(screen.getByText("CLUE 02 — MARKET INTELLIGENCE")).toBeVisible();
    expect(screen.getByText("CLUE 03 — FINANCIAL HISTORY")).toBeVisible();
    expect(screen.getByText(/INVESTIGATION CREDITS REMAINING/)).toBeVisible();
    expect(screen.queryByText("CONFIRM ASSET LIQUIDATION")).not.toBeInTheDocument();
    expect(onActionStaged).not.toHaveBeenCalled();
  });

  it("charges once, reveals clues sequentially, and keeps them on return", () => {
    vi.useFakeTimers();
    const onInvestigate = vi.fn();
    const onActionStaged = vi.fn();
    const { rerender } = render(
      <AssetCatalogWorkspace
        onReturnToDashboard={() => {}}
        onActionStaged={onActionStaged}
        stagedAssetKeys={[]}
        investigatedIds={[]}
        investigationCredits={5}
        onInvestigate={onInvestigate}
      />,
    );

    fireEvent.click(screen.getAllByRole("button", { name: "INVESTIGATE" })[0]);
    fireEvent.click(screen.getByRole("button", { name: /UNSEAL RECORD/ }));
    expect(onInvestigate).toHaveBeenCalledTimes(1);
    expect(onInvestigate).toHaveBeenCalledWith("golden-astrolabe");
    expect(onActionStaged).not.toHaveBeenCalled();

    rerender(
      <AssetCatalogWorkspace
        onReturnToDashboard={() => {}}
        onActionStaged={onActionStaged}
        stagedAssetKeys={[]}
        investigatedIds={["golden-astrolabe"]}
        investigationCredits={4}
        onInvestigate={onInvestigate}
      />,
    );

    expect(screen.queryByText("INVESTIGATION FINDINGS")).not.toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(screen.getByText("INVESTIGATION FINDINGS")).toBeVisible();
    expect(screen.getByText(/INVESTIGATION CREDITS REMAINING/)).toHaveTextContent("4");

    fireEvent.click(screen.getByRole("button", { name: /BACK TO ASSET CATALOGUE/ }));
    fireEvent.click(screen.getByRole("button", { name: "VIEW DOSSIER" }));
    expect(onInvestigate).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: /UNSEAL RECORD/ })).not.toBeInTheDocument();
    expect(screen.getByText("INVESTIGATION FINDINGS")).toBeVisible();
    expect(screen.getByText(/High immediate market liquidity/i)).toBeVisible();

    vi.useRealTimers();
  });

  it("opens liquidation as a separate confirmation step", () => {
    const onActionStaged = vi.fn();
    render(
      <AssetCatalogWorkspace
        onReturnToDashboard={() => {}}
        onActionStaged={onActionStaged}
        stagedAssetKeys={[]}
      />,
    );

    fireEvent.click(screen.getAllByRole("button", { name: "INVESTIGATE" })[0]);
    fireEvent.click(screen.getByRole("button", { name: /PROCEED TO LIQUIDATION DECISION/ }));
    expect(screen.getByRole("heading", { name: "CONFIRM ASSET LIQUIDATION" })).toBeVisible();
    expect(onActionStaged).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /CONFIRM & STAGE SALE/ }));
    expect(onActionStaged).toHaveBeenCalledWith({
      kind: "sell_asset",
      asset_key: "golden-astrolabe",
      amount: "320",
    });
  });
});
