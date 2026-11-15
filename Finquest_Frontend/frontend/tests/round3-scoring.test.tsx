import { render, renderHook, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Round3ScoreOverview } from "@/features/round-three/score-overview";
import { formatPoints, type ScoreSummary } from "@/features/round-three/score-session";
import { useRound3Score } from "@/features/round-three/use-round3-score";

const summary: ScoreSummary = {
  round_1: { round_number: 1, points: "100.0000", is_placeholder: true, source: "organizer_placeholder", notes: null },
  round_2: { round_number: 2, points: "200.0000", is_placeholder: true, source: "organizer_placeholder", notes: null },
  asset_liquidation: {
    score: "72.0000",
    complete: true,
    scoring_status: "provisional_unapproved",
    components: {
      immediate_liquidity: { points: "20.0000", cash_raised: "320.0000" },
      book_value_loss: { points: "10.0000", loss: "60.0000" },
      future_net_contribution: { points: "18.0000", annual_net_sacrificed: "-12.0000" },
      operational_importance: { points: "12.0000", operational_impact: "1.0000" },
      metrics: { total_net_cash_raised: "320.0000" },
    },
  },
  borrower_recovery: {
    aggregate_score: "65.0000",
    complete: true,
    assigned_count: 6,
    scored_count: 6,
    expected_count: 6,
    individuals: [
      { borrower_id: "rowan-thorne", name: "Rowan Thorne", final_score: "89.5500", narrative_ending: "positive", collected_cash: "7000.0000", committed_recovery: "30000.0000", status: "accepted" },
    ],
    breakdown: {
      endings: { positive: 2, neutral: 3, negative: 1 },
      immediate_cash_collected: "12000.0000",
      future_committed_recovery: "40000.0000",
    },
  },
  round_3: {
    round3_score: "68.5000",
    asset_score: "72.0000",
    borrower_aggregate_score: "65.0000",
    asset_weighted_contribution: "36.0000",
    borrower_weighted_contribution: "32.5000",
    complete: true,
    scoring_config_version: "provisional-v1",
    breakdown: {},
  },
  overall_competition_points: "368.5000",
  overall_complete: true,
  notes: [],
};

const incomplete: ScoreSummary = {
  ...summary,
  borrower_recovery: { ...summary.borrower_recovery, complete: false, aggregate_score: null, scored_count: 2 },
  round_3: { ...summary.round_3, complete: false, round3_score: null },
  overall_complete: false,
  overall_competition_points: "300.0000",
};

const mocks = vi.hoisted(() => ({ summary: vi.fn(), breakdown: vi.fn() }));
vi.mock("@/lib/api/client", () => ({
  round3ScoringApi: mocks,
}));

describe("Round 3 unified scoring UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.summary.mockResolvedValue(summary);
  });

  it("formats overall points for the navbar", () => {
    expect(formatPoints("363.0000")).toBe("363");
    expect(formatPoints("68.5000")).toBe("68.5");
    expect(formatPoints(null, true)).toBe("—");
  });

  it("renders score breakdown with placeholder labels", () => {
    render(<Round3ScoreOverview summary={summary} />);
    expect(screen.getByText(/Overall:/)).toBeVisible();
    expect(screen.getByText(/368\.5/)).toBeVisible();
    expect(screen.getAllByText(/placeholder/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Asset Liquidation/)).toBeVisible();
    expect(screen.getByText(/Borrower Recovery/)).toBeVisible();
    expect(screen.getByText(/Rowan Thorne/)).toBeVisible();
  });

  it("shows incomplete Round 3 state without inventing a final grade", () => {
    render(<Round3ScoreOverview summary={incomplete} />);
    expect(screen.getByText(/Round 3 incomplete/i)).toBeVisible();
    expect(screen.getAllByText(/incomplete/i).length).toBeGreaterThan(0);
  });

  it("loads live summary through the score hook and surfaces API errors", async () => {
    const { result, rerender } = renderHook(({ active }) => useRound3Score(active), {
      initialProps: { active: true },
    });
    await waitFor(() => expect(result.current.summary?.overall_competition_points).toBe("368.5000"));
    expect(mocks.summary).toHaveBeenCalled();

    mocks.summary.mockRejectedValueOnce(new Error("score service down"));
    await result.current.reload();
    await waitFor(() => expect(result.current.error).toMatch(/score service down/));
    rerender({ active: false });
  });
});
