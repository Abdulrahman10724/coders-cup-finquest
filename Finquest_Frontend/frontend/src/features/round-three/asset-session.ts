export interface AssetCard {
  asset_id: string;
  name: string;
  category: string;
  description: string;
  book_value: string;
  net_selling_price: string;
  immediate_loss: string;
  indicators: string[];
  investigation_status: "locked" | "investigated";
  sale_status: "available" | "sold";
}

export interface InvestigationReport {
  financial_performance: {
    annual_income: string;
    annual_maintenance: string;
    annual_net_contribution: string;
  };
  operational_dependency: {
    operational_importance: string;
    consequences_of_selling: string;
    existing_obligations: string | null;
  };
  future_outlook: {
    expected_financial_direction: string;
    market_conditions: string;
    future_growth_rate: string;
    market_uncertainty: boolean;
  };
}

export interface AssetDetail extends AssetCard {
  investigation_report?: InvestigationReport;
}

export interface AssetMarketplace {
  assets: AssetCard[];
  investigation_credits_remaining: number;
  investigation_limit: number;
  assets_sold: number;
  sale_allowance_remaining: number;
  max_sales: number;
  minimum_sales_for_completion: number;
  subround_status: string;
}

export interface SalePreview {
  asset_id: string;
  book_value: string;
  net_proceeds: string;
  immediate_loss: string;
  state_changed: boolean;
}

export interface SaleReceipt {
  sale_id: string;
  asset_id: string;
  book_value: string;
  net_proceeds: string;
  immediate_loss: string;
  liquidity_before: string;
  liquidity_after: string;
  liquidity_credited: boolean;
  idempotent_replay: boolean;
  sale_status: string;
  assets_sold: number;
  sale_allowance_remaining: number;
}

export interface LiquidationLiquidity {
  current_liquidity: string;
  liquidity_target: string | null;
  remaining_liquidity_gap: string | null;
  assets_investigated: number;
  investigation_credits_remaining: number;
  investigation_limit: number;
  assets_sold: number;
  sale_allowance_remaining: number;
  max_sales: number;
  minimum_sales_for_completion: number;
  subround_status: string;
  evaluation_horizon_years: number;
  completed: boolean;
}

export interface LiquidationEvaluation {
  total_net_cash_raised: string;
  total_immediate_book_value_loss: string;
  annual_income_sacrificed: string;
  annual_maintenance_cost_saved: string;
  annual_net_contribution_sacrificed: string;
  horizon_years: number;
  horizon_net_contribution_sacrificed: string;
  operational_impact: string;
  assets_sold: number;
  remaining_liquidity_gap: string | null;
  completed: boolean;
  idempotent_replay?: boolean;
}

export const ASSET_IMAGES: Record<string, string> = {
  "golden-astrolabe": "/assets/vaults.jpg",
  "silver-bullion": "/assets/bank.jpg",
  "diagon-real-estate": "/assets/r2-hall.jpg",
  "dragon-egg": "/assets/r3-vault.jpg",
  "flamel-crucibles": "/assets/records.jpg",
  "ministry-bonds": "/assets/ledger.jpg",
  "phoenix-feathers": "/assets/r3-finale.jpg",
  "mine-cart-fleet": "/assets/r3-run.jpg",
  "ledger-presses": "/assets/gringotts-vault.webp",
  "knockturn-warehouse": "/assets/r2-shadow.jpg",
};

export function assetImage(assetId: string): string {
  return ASSET_IMAGES[assetId] ?? "/assets/r3-vault.jpg";
}
