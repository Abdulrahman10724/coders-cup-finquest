"""One-shot writer for the asset-liquidation migration. Not part of the runtime."""

from pathlib import Path

from app.round3.liquidation_catalog import CATALOG, SCENARIO_KEY


ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / "supabase" / "migrations" / "20261112000100_round3_asset_liquidation.sql"


def quote(value: str | None) -> str:
    if value is None:
        return "null"
    return "'" + value.replace("'", "''") + "'"


def asset_uuid(sort_order: int) -> str:
    return f"71000000-0000-4000-8000-0000000000{sort_order:02d}"


def insert(asset) -> str:
    return f"""insert into public.round3_liquidation_assets(
  id, scenario_key, asset_key, name, category, description,
  book_value, net_selling_price, annual_income, annual_maintenance,
  operational_dependency, operational_impact, operational_importance, sale_consequences, obligations,
  expected_direction, market_conditions, future_growth_rate, market_uncertainty, active, sort_order
) values (
  '{asset_uuid(asset.sort_order)}', '{SCENARIO_KEY}', '{asset.asset_id}', {quote(asset.name)}, {quote(asset.category)}, {quote(asset.description)},
  {asset.book_value}, {asset.net_selling_price}, {asset.annual_income}, {asset.annual_maintenance},
  {asset.operational_dependency}, {asset.operational_impact}, {quote(asset.operational_importance)}, {quote(asset.consequences_of_selling)}, {quote(asset.obligations)},
  {quote(asset.expected_direction)}, {quote(asset.market_conditions)}, {asset.future_growth_rate}, {str(asset.market_uncertainty).lower()}, {str(asset.active).lower()}, {asset.sort_order}
);"""


DDL = r"""begin;

create table public.round3_liquidation_catalogs (
  scenario_key text primary key,
  status text not null default 'open' check (status in ('open', 'closed')),
  liquidity_target numeric(20,4) check (liquidity_target is null or liquidity_target >= 0),
  evaluation_horizon_years integer not null default 2 check (evaluation_horizon_years >= 1),
  investigation_limit integer not null default 5 check (investigation_limit >= 0),
  max_sales integer not null default 3 check (max_sales >= 0),
  min_sales_for_completion integer not null default 1 check (min_sales_for_completion >= 0),
  updated_at timestamptz not null default now(),
  check (min_sales_for_completion <= max_sales)
);

create table public.round3_liquidation_assets (
  id uuid primary key,
  scenario_key text not null references public.round3_liquidation_catalogs(scenario_key),
  asset_key text not null,
  name text not null,
  category text not null,
  description text not null,
  book_value numeric(20,4) not null check (book_value >= 0),
  net_selling_price numeric(20,4) not null check (net_selling_price >= 0),
  annual_income numeric(20,4) not null check (annual_income >= 0),
  annual_maintenance numeric(20,4) not null check (annual_maintenance >= 0),
  operational_dependency integer not null check (operational_dependency between 0 and 5),
  operational_impact integer not null check (operational_impact between 0 and 5),
  operational_importance text not null,
  sale_consequences text not null,
  obligations text,
  expected_direction text not null,
  market_conditions text not null,
  future_growth_rate numeric(12,4) not null,
  market_uncertainty boolean not null,
  active boolean not null default true,
  sort_order integer not null check (sort_order >= 1),
  created_at timestamptz not null default now(),
  unique (scenario_key, asset_key),
  unique (scenario_key, sort_order)
);

create table public.round3_team_asset_states (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id),
  asset_id uuid not null references public.round3_liquidation_assets(id),
  is_investigated boolean not null default false,
  investigated_at timestamptz,
  sale_status text not null default 'available' check (sale_status in ('available', 'sold')),
  sold_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (team_id, asset_id),
  check (is_investigated = (investigated_at is not null)),
  check ((sale_status = 'sold') = (sold_at is not null))
);

create table public.round3_asset_sales (
  id uuid primary key,
  team_id uuid not null references public.teams(id),
  asset_id uuid not null references public.round3_liquidation_assets(id),
  session_id uuid not null,
  receipt_id uuid not null,
  book_value_snapshot numeric(20,4) not null check (book_value_snapshot >= 0),
  sale_price_snapshot numeric(20,4) not null check (sale_price_snapshot >= 0),
  immediate_loss_snapshot numeric(20,4) not null,
  annual_income_snapshot numeric(20,4) not null check (annual_income_snapshot >= 0),
  annual_maintenance_snapshot numeric(20,4) not null check (annual_maintenance_snapshot >= 0),
  annual_net_contribution_snapshot numeric(20,4) not null,
  operational_impact_snapshot integer not null check (operational_impact_snapshot between 0 and 5),
  future_growth_rate_snapshot numeric(12,4) not null,
  idempotency_key uuid not null,
  sold_at timestamptz not null default now(),
  unique (team_id, asset_id),
  unique (team_id, idempotency_key),
  unique (id, session_id),
  foreign key (session_id, team_id) references public.round3_game_sessions(id, team_id),
  foreign key (receipt_id, session_id) references public.round3_action_receipts(id, session_id)
);

create table public.round3_asset_liquidation_evaluations (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id),
  scenario_id uuid not null references public.round3_crisis_scenarios(id),
  session_id uuid not null,
  total_net_cash_raised numeric(20,4) not null check (total_net_cash_raised >= 0),
  total_immediate_book_value_loss numeric(20,4) not null,
  annual_income_sacrificed numeric(20,4) not null check (annual_income_sacrificed >= 0),
  annual_maintenance_cost_saved numeric(20,4) not null check (annual_maintenance_cost_saved >= 0),
  annual_net_contribution_sacrificed numeric(20,4) not null,
  horizon_years integer not null check (horizon_years >= 1),
  horizon_net_contribution_sacrificed numeric(20,4) not null,
  operational_impact numeric(20,4) not null check (operational_impact >= 0),
  assets_sold integer not null check (assets_sold >= 0),
  remaining_liquidity_gap numeric(20,4) check (remaining_liquidity_gap is null or remaining_liquidity_gap >= 0),
  is_complete boolean not null default false,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (team_id, scenario_id),
  foreign key (session_id, team_id) references public.round3_game_sessions(id, team_id),
  check (is_complete = (completed_at is not null))
);

create index round3_liquidation_assets_order_idx on public.round3_liquidation_assets(scenario_key, sort_order);
create index round3_team_asset_states_team_idx on public.round3_team_asset_states(team_id);
create index round3_asset_sales_team_idx on public.round3_asset_sales(team_id, sold_at);
create index round3_asset_liquidation_evaluations_team_idx on public.round3_asset_liquidation_evaluations(team_id, scenario_id);

alter table public.round3_liquidation_catalogs enable row level security;
alter table public.round3_liquidation_assets enable row level security;
alter table public.round3_team_asset_states enable row level security;
alter table public.round3_asset_sales enable row level security;
alter table public.round3_asset_liquidation_evaluations enable row level security;

revoke all on public.round3_liquidation_catalogs, public.round3_liquidation_assets,
  public.round3_team_asset_states, public.round3_asset_sales,
  public.round3_asset_liquidation_evaluations from anon, authenticated;

create trigger round3_asset_sale_immutable
  before update or delete on public.round3_asset_sales
  for each row execute function private.reject_round3_immutable_change();

create function private.reject_asset_sale_reversal() returns trigger
language plpgsql set search_path='' as $$
begin
  if old.sale_status = 'sold' and (new.sale_status is distinct from 'sold' or new.sold_at is distinct from old.sold_at) then
    raise exception 'A sold asset cannot be restored';
  end if;
  return new;
end $$;

create trigger round3_asset_state_no_restore
  before update on public.round3_team_asset_states
  for each row execute function private.reject_asset_sale_reversal();

insert into public.round3_liquidation_catalogs(
  scenario_key, status, liquidity_target, evaluation_horizon_years,
  investigation_limit, max_sales, min_sales_for_completion
) values ('round-3-crisis-test', 'open', null, 2, 5, 3, 1);

"""


def main() -> None:
    body = DDL + "\n".join(insert(asset) for asset in CATALOG) + "\n\ncommit;\n"
    TARGET.write_text(body, encoding="utf-8")
    print(TARGET)


if __name__ == "__main__":
    main()
