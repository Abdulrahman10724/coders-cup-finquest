begin;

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

insert into public.round3_liquidation_assets(
  id, scenario_key, asset_key, name, category, description,
  book_value, net_selling_price, annual_income, annual_maintenance,
  operational_dependency, operational_impact, operational_importance, sale_consequences, obligations,
  expected_direction, market_conditions, future_growth_rate, market_uncertainty, active, sort_order
) values (
  '71000000-0000-4000-8000-000000000001', 'round-3-crisis-test', 'golden-astrolabe', 'The Golden Astrolabe', 'Magical Artefacts', 'A sealed celestial instrument held since a nineteenth-century estate foreclosure. It is a display asset and is not used to move or count customer gold.',
  380.0000, 320.0000, 0.0000, 12.0000,
  1, 1, 'Low. The astrolabe is a custody exhibit. Daily withdrawals, vault transfers, and statement certification do not use it.', 'Gringotts loses the exhibit and its 12 G annual storage cost. No vault, payment hall, or certification process stops.', null,
  'Flat. The instrument earns no income. Storage continues at 12 G a year if the bank keeps it.', 'Collector demand is active. The authored sale price is 320 G against a 380 G book, and the buyer pool is not marked uncertain.', 0.0000, false, true, 1
);
insert into public.round3_liquidation_assets(
  id, scenario_key, asset_key, name, category, description,
  book_value, net_selling_price, annual_income, annual_maintenance,
  operational_dependency, operational_impact, operational_importance, sale_consequences, obligations,
  expected_direction, market_conditions, future_growth_rate, market_uncertainty, active, sort_order
) values (
  '71000000-0000-4000-8000-000000000002', 'round-3-crisis-test', 'silver-bullion', 'Goblin-Forged Silver Bullion', 'Collectibles', 'Certified goblin-silver reserve ingots in the central reserve. They are not required to move customer deposits.',
  200.0000, 185.0000, 0.0000, 2.0000,
  2, 1, 'Limited. The ingots sit in the reserve book. An equivalent weight can be bought back in the bullion market.', 'The bank exchanges 200 G of book reserves for 185 G of cash. Custody is only 2 G a year. Customer withdrawals do not depend on these specific ingots.', null,
  'No coupon is paid. The authored price path is 1% expected annual appreciation, which is below the future-growth indicator threshold.', 'Settlement is immediate at 185 G, a 15 G discount to the 200 G book. The sale price is not marked uncertain.', 0.0100, false, true, 2
);
insert into public.round3_liquidation_assets(
  id, scenario_key, asset_key, name, category, description,
  book_value, net_selling_price, annual_income, annual_maintenance,
  operational_dependency, operational_impact, operational_importance, sale_consequences, obligations,
  expected_direction, market_conditions, future_growth_rate, market_uncertainty, active, sort_order
) values (
  '71000000-0000-4000-8000-000000000003', 'round-3-crisis-test', 'diagon-real-estate', 'Commercial Deed — #12 Horizont Alley', 'Real Estate', 'The freehold of a leased shop at 12 Horizont Alley. Tenants occupy the building.',
  450.0000, 360.0000, 48.0000, 18.0000,
  2, 2, 'Limited. This is an investment property. Branch operations do not run from the shop.', 'The bank stops receiving 48 G of annual rent and stops spending 18 G on upkeep. Net rent given up is 30 G a year. The tenant stays under the transferred lease.', 'A five-year shop lease has three years left. The lease transfers to the buyer, and Gringotts must give the tenant 30 days'' notice.',
  'Rent is expected to rise by 6% a year from the current 48 G. That growth is lost if the freehold is sold.', 'The authored crisis price is 360 G against a 450 G book. Demand for the alley shop is treated as stable.', 0.0600, false, true, 3
);
insert into public.round3_liquidation_assets(
  id, scenario_key, asset_key, name, category, description,
  book_value, net_selling_price, annual_income, annual_maintenance,
  operational_dependency, operational_impact, operational_importance, sale_consequences, obligations,
  expected_direction, market_conditions, future_growth_rate, market_uncertainty, active, sort_order
) values (
  '71000000-0000-4000-8000-000000000004', 'round-3-crisis-test', 'dragon-egg', 'Hungarian Horntail Unhatched Egg', 'Magical Artefacts', 'A viable dragon egg kept under stasis in a flame-warded cell. Removal needs a creature permit.',
  320.0000, 250.0000, 0.0000, 36.0000,
  1, 2, 'Minimal for banking operations. The egg is impounded collateral, not equipment the payment hall uses.', 'Containment costs of 36 G a year stop, and the egg earns no income. Annual net contribution sacrificed is -36 G, so keeping it loses 36 G a year. The creature permit must still transfer.', 'A Department for the Regulation of Magical Creatures permit must be transferred before the buyer can remove the egg.',
  'No income growth is authored. Until sale or hatching, the position remains a 36 G annual cost.', 'Licensed buyers exist, but the 250 G price against a 320 G book depends on an uncertain hatch. The market is marked uncertain.', 0.0000, true, true, 4
);
insert into public.round3_liquidation_assets(
  id, scenario_key, asset_key, name, category, description,
  book_value, net_selling_price, annual_income, annual_maintenance,
  operational_dependency, operational_impact, operational_importance, sale_consequences, obligations,
  expected_direction, market_conditions, future_growth_rate, market_uncertainty, active, sort_order
) values (
  '71000000-0000-4000-8000-000000000005', 'round-3-crisis-test', 'flamel-crucibles', 'Nicolas Flamel Tribute Alchemical Vats', 'Banking Equipment', 'Alchemical vats used for contracted refining. They sit in the workshop wing, not on the payment hall.',
  260.0000, 215.0000, 36.0000, 22.0000,
  3, 3, 'Moderate. The vats earn contracted fees. Tellers and vault rails do not depend on them.', 'Refining income of 36 G and maintenance of 22 G both leave the bank. Net contribution sacrificed is 14 G a year. The St Mungo''s contract moves with the vats.', 'A two-year potion-supply contract with St Mungo''s has 14 months remaining and moves with the vats.',
  'Fees are expected to grow by 2% a year, below the 5% future-growth indicator threshold.', 'The authored sale price is 215 G against a 260 G book. The buyer market is not marked uncertain.', 0.0200, false, true, 5
);
insert into public.round3_liquidation_assets(
  id, scenario_key, asset_key, name, category, description,
  book_value, net_selling_price, annual_income, annual_maintenance,
  operational_dependency, operational_impact, operational_importance, sale_consequences, obligations,
  expected_direction, market_conditions, future_growth_rate, market_uncertainty, active, sort_order
) values (
  '71000000-0000-4000-8000-000000000006', 'round-3-crisis-test', 'ministry-bonds', 'Ministry of Magic 4% Perpetual Consols', 'Investments', 'Perpetual Ministry consols carried in the investment book. They are freely transferable securities.',
  280.0000, 230.0000, 11.2000, 0.0000,
  1, 1, 'Minimal. The consols are an investment. No vault process uses them as equipment.', 'The bank gives up the 11.20 G annual coupon, which is 4% of the 280 G book, and pays no maintenance. Net contribution sacrificed is 11.20 G a year.', null,
  'The coupon stays fixed. No growth in the annual income is authored.', 'The crisis sale price is 230 G against a 280 G book. Ministry payment of the coupon is treated as stable.', 0.0000, false, true, 6
);
insert into public.round3_liquidation_assets(
  id, scenario_key, asset_key, name, category, description,
  book_value, net_selling_price, annual_income, annual_maintenance,
  operational_dependency, operational_impact, operational_importance, sale_consequences, obligations,
  expected_direction, market_conditions, future_growth_rate, market_uncertainty, active, sort_order
) values (
  '71000000-0000-4000-8000-000000000007', 'round-3-crisis-test', 'phoenix-feathers', 'Parcel of Fawkes Ancestral Feathers', 'Collectibles', 'A finite parcel of ancestral phoenix feathers held for licensed wandcraft supply.',
  160.0000, 140.0000, 8.0000, 4.0000,
  1, 1, 'Minimal. Wandmaker supply is not part of deposit taking or vault transport.', 'Licensing income of 8 G and preservation cost of 4 G both end. Net contribution sacrificed is 4 G a year. The bank has no breeding stock that can replace the parcel.', null,
  'A 3% annual rise in licensing income is authored. That rate is below the 5% future-growth indicator threshold.', 'The sale price is 140 G against a 160 G book. Because the supply cannot be replaced, the resale market is marked uncertain.', 0.0300, true, true, 7
);
insert into public.round3_liquidation_assets(
  id, scenario_key, asset_key, name, category, description,
  book_value, net_selling_price, annual_income, annual_maintenance,
  operational_dependency, operational_impact, operational_importance, sale_consequences, obligations,
  expected_direction, market_conditions, future_growth_rate, market_uncertainty, active, sort_order
) values (
  '71000000-0000-4000-8000-000000000008', 'round-3-crisis-test', 'mine-cart-fleet', 'Subterranean Vault Mine Carts (x6)', 'Banking Equipment', 'Six rail carts that run between the lower vaults and the payment hall.',
  120.0000, 90.0000, 0.0000, 24.0000,
  5, 5, 'Critical. These six carts are the only fleet that moves gold between the lower vaults and the payment hall.', 'Vault transfers stop until a replacement fleet exists. No spare fleet is on the books, and replacement takes 11 months. Annual upkeep of 24 G also stops. The carts earn no rental income.', 'The Gringotts engineering guild service contract covers these carts through next winter and is not transferable.',
  'The carts are not expected to start earning income. Upkeep stays about 24 G a year if they are kept.', 'A mining buyer will pay the authored 90 G against a 120 G book. Buyer demand is not marked uncertain. The operational loss is separate from that price.', 0.0000, false, true, 8
);
insert into public.round3_liquidation_assets(
  id, scenario_key, asset_key, name, category, description,
  book_value, net_selling_price, annual_income, annual_maintenance,
  operational_dependency, operational_impact, operational_importance, sale_consequences, obligations,
  expected_direction, market_conditions, future_growth_rate, market_uncertainty, active, sort_order
) values (
  '71000000-0000-4000-8000-000000000009', 'round-3-crisis-test', 'ledger-presses', 'Goblin Certified Ledger Press Battery', 'Banking Equipment', 'The presses that stamp certified Gringotts statements and vault seals.',
  540.0000, 410.0000, 22.0000, 35.0000,
  5, 5, 'Critical. Certified statements and vault seals are produced only on this press battery.', 'The bank cannot issue certified statements until a new battery is commissioned. No second battery is on the books. Fees of 22 G a year stop and Foundry maintenance of 35 G a year stops, so annual net contribution sacrificed is -13 G.', 'The Foundry maintenance covenant forbids transfer for 18 months. Selling now breaks that covenant.',
  'Fee income is authored to grow by 1% a year. Maintenance stays larger than income, so the presses remain a net annual cost if they are kept.', 'The authored sale price is 410 G against a 540 G book. The price is not marked uncertain. The covenant breach and the certification outage are the material risks.', 0.0100, false, true, 9
);
insert into public.round3_liquidation_assets(
  id, scenario_key, asset_key, name, category, description,
  book_value, net_selling_price, annual_income, annual_maintenance,
  operational_dependency, operational_impact, operational_importance, sale_consequences, obligations,
  expected_direction, market_conditions, future_growth_rate, market_uncertainty, active, sort_order
) values (
  '71000000-0000-4000-8000-000000000010', 'round-3-crisis-test', 'knockturn-warehouse', 'Knockturn Warehouse Leasehold', 'Real Estate', 'A leasehold storehouse on Knockturn Alley with no current tenant.',
  190.0000, 150.0000, 6.0000, 31.0000,
  1, 1, 'Minimal. No deposit, vault-rail, or certification process uses this warehouse.', 'Stall income of 6 G stops and ward-tax plus rates of 31 G stop. Annual net contribution sacrificed is -25 G, so the sale removes a loss-making site. There is no tenant to relocate.', 'Ward-tax is prepaid only through the current quarter. No tenant is in occupation.',
  'Income is expected to fall by 8% a year from the current 6 G. The site is not a growth asset.', 'Knockturn demand is marked uncertain. The authored sale price is 150 G against a 190 G book.', -0.0800, true, true, 10
);

commit;
