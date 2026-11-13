/** Types for unified Round 3 / competition score APIs. */

export interface PlaceholderRoundPoints {
  round_number: number;
  points: string;
  is_placeholder: boolean;
  source: string;
  notes: string | null;
}

export interface AssetScorePayload {
  score: string;
  complete: boolean;
  components: Record<string, unknown>;
  scoring_status: string;
}

export interface BorrowerIndividualScore {
  borrower_id: string;
  name: string;
  final_score: string | null;
  narrative_ending: string | null;
  collected_cash: string | null;
  committed_recovery: string | null;
  status: string | null;
}

export interface BorrowerAggregatePayload {
  aggregate_score: string | null;
  complete: boolean;
  assigned_count: number;
  scored_count: number;
  expected_count: number;
  individuals: BorrowerIndividualScore[];
  breakdown: Record<string, unknown>;
}

export interface Round3CombinedPayload {
  round3_score: string | null;
  asset_score: string | null;
  borrower_aggregate_score: string | null;
  asset_weighted_contribution: string | null;
  borrower_weighted_contribution: string | null;
  complete: boolean;
  scoring_config_version: string;
  breakdown: Record<string, unknown>;
}

export interface ScoreSummary {
  round_1: PlaceholderRoundPoints;
  round_2: PlaceholderRoundPoints;
  asset_liquidation: AssetScorePayload;
  borrower_recovery: BorrowerAggregatePayload;
  round_3: Round3CombinedPayload;
  overall_competition_points: string;
  overall_complete: boolean;
  notes: string[];
}

export function formatPoints(value: string | null | undefined, incomplete = false): string {
  if (value == null || value === "") return incomplete ? "—" : "0";
  const n = Number(value);
  if (Number.isNaN(n)) return value;
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}
