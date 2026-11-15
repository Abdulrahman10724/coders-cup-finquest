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
const assetMocks = vi.hoisted(() => ({
  marketplace: vi.fn(),
  detail: vi.fn(),
  investigate: vi.fn(),
  preview: vi.fn(),
  sell: vi.fn(),
  liquidity: vi.fn(),
  evaluation: vi.fn(),
  complete: vi.fn(),
}));
vi.mock("motion/react", () => ({ useReducedMotion: () => false }));
vi.mock("@/lib/api/client", () => {
  class ApiError extends Error { constructor(message: string, public status: number, public code = "request_failed") { super(message); } }
  return { ApiError, livingVaultApi: mocks, assetLiquidationApi: assetMocks };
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

const tenAssets = ["golden-astrolabe", "silver-bullion", "diagon-real-estate", "dragon-egg", "flamel-crucibles", "ministry-bonds", "phoenix-feathers", "mine-cart-fleet", "ledger-presses", "knockturn-warehouse"].map((asset_id, index) => ({
  asset_id,
  name: asset_id === "knockturn-warehouse" ? "Knockturn Warehouse Leasehold" : asset_id === "golden-astrolabe" ? "The Golden Astrolabe" : asset_id,
  category: "Banking Equipment",
  description: "Public description only.",
  book_value: "100.0000",
  net_selling_price: "80.0000",
  immediate_loss: "20.0000",
  indicators: index === 0 ? [] : ["Income-generating"],
  investigation_status: "locked" as const,
  sale_status: "available" as const,
}));

describe("Round 3 asset investigation record", () => {
  beforeEach(() => {
    assetMocks.marketplace.mockResolvedValue({
      assets: tenAssets,
      investigation_credits_remaining: 5,
      investigation_limit: 5,
      assets_sold: 0,
      sale_allowance_remaining: 3,
      max_sales: 3,
      minimum_sales_for_completion: 1,
      subround_status: "open",
    });
    assetMocks.evaluation.mockResolvedValue({
      total_net_cash_raised: "0.0000",
      total_immediate_book_value_loss: "0.0000",
      annual_income_sacrificed: "0.0000",
      annual_maintenance_cost_saved: "0.0000",
      annual_net_contribution_sacrificed: "0.0000",
      horizon_years: 2,
      horizon_net_contribution_sacrificed: "0.0000",
      operational_impact: "0.0000",
      assets_sold: 0,
      remaining_liquidity_gap: null,
      completed: false,
    });
    assetMocks.detail.mockResolvedValue({
      ...tenAssets[0],
    });
    assetMocks.investigate.mockResolvedValue({
      asset_id: "golden-astrolabe",
      credit_consumed: true,
      investigation_credits_remaining: 4,
      report: {
        financial_performance: { annual_income: "0.0000", annual_maintenance: "12.0000", annual_net_contribution: "-12.0000" },
        operational_dependency: { operational_importance: "Low.", consequences_of_selling: "Storage stops.", existing_obligations: null },
        future_outlook: { expected_financial_direction: "Flat.", market_conditions: "Collector demand is active.", future_growth_rate: "0.0000", market_uncertainty: false },
      },
    });
    assetMocks.preview.mockResolvedValue({
      asset_id: "golden-astrolabe",
      book_value: "380.0000",
      net_proceeds: "320.0000",
      immediate_loss: "60.0000",
      state_changed: false,
    });
    assetMocks.sell.mockResolvedValue({
      sale_id: "sale",
      asset_id: "golden-astrolabe",
      book_value: "380.0000",
      net_proceeds: "320.0000",
      immediate_loss: "60.0000",
      liquidity_before: "1000.0000",
      liquidity_after: "1320.0000",
      liquidity_credited: true,
      idempotent_replay: false,
      sale_status: "sold",
      assets_sold: 1,
      sale_allowance_remaining: 2,
    });
  });

  it("lists all ten backend assets and hides the investigation report", async () => {
    render(<AssetCatalogWorkspace onReturnToDashboard={() => {}} />);
    expect(await screen.findByRole("heading", { name: "The Golden Astrolabe" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Knockturn Warehouse Leasehold" })).toBeVisible();
    expect(screen.getAllByRole("button", { name: "INVESTIGATE" })).toHaveLength(10);
    expect(screen.queryByText(/annual income/i)).not.toBeInTheDocument();
    expect(screen.queryByText("CONFIRM ASSET LIQUIDATION")).not.toBeInTheDocument();
  });

  it("investigates through the API and keeps the sale preview read-only", async () => {
    const user = userEvent.setup();
    render(<AssetCatalogWorkspace onReturnToDashboard={() => {}} />);
    await user.click((await screen.findAllByRole("button", { name: "INVESTIGATE" }))[0]);
    expect(await screen.findByRole("heading", { name: "Asset Investigation Record" })).toBeVisible();
    expect(screen.queryByText("INVESTIGATION FINDINGS")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /UNSEAL RECORD/ }));
    expect(await screen.findByText("INVESTIGATION FINDINGS")).toBeVisible();
    expect(assetMocks.investigate).toHaveBeenCalledWith("golden-astrolabe");
    expect(screen.getByText(/INVESTIGATION CREDITS REMAINING/)).toHaveTextContent("4");
    await user.click(screen.getByRole("button", { name: /PROCEED TO LIQUIDATION DECISION/ }));
    expect(await screen.findByRole("heading", { name: "CONFIRM ASSET LIQUIDATION" })).toBeVisible();
    expect(screen.getByText("320 G")).toBeVisible();
    expect(assetMocks.sell).not.toHaveBeenCalled();
    expect(assetMocks.preview).toHaveBeenCalledWith("golden-astrolabe");
  });

  it("confirms the quoted sale and shows the backend liquidity balance", async () => {
    const user = userEvent.setup();
    render(<AssetCatalogWorkspace onReturnToDashboard={() => {}} />);
    await user.click((await screen.findAllByRole("button", { name: "INVESTIGATE" }))[0]);
    await user.click(await screen.findByRole("button", { name: /PROCEED TO LIQUIDATION DECISION/ }));
    await user.click(await screen.findByRole("button", { name: "CONFIRM SALE" }));
    expect(assetMocks.sell).toHaveBeenCalledWith("golden-astrolabe", expect.any(String));
    expect(JSON.stringify(assetMocks.sell.mock.calls[0])).not.toMatch(/offered_price|book_value/);
    expect(await screen.findByText(/Shared liquidity is now 1,320 G/)).toBeVisible();
  });
});
