begin;

-- Persist Round 3 public facility finance on the shared catalog (team decisions stay in team tables).
-- Safe additive columns; Python authored catalog remains the calculation source of truth for formulas.

alter table public.round3_liquidation_assets
  add column if not exists acquired_year integer,
  add column if not exists ownership_pct numeric(8,4),
  add column if not exists co_owner_name text,
  add column if not exists co_owner_pct numeric(8,4),
  add column if not exists co_owner_role text,
  add column if not exists buyer_offer numeric(20,4),
  add column if not exists disposal_deduction numeric(20,4) default 0,
  add column if not exists annual_facility_revenue numeric(20,4),
  add column if not exists annual_facility_expenses numeric(20,4),
  add column if not exists confidential_hint text,
  add column if not exists strategic_twist text;

-- Seed figures for the v2 facility catalog (idempotent updates by asset_key).
update public.round3_liquidation_assets set
  acquired_year = 1892, ownership_pct = 0.6000, co_owner_name = 'Dragon Conservation Trust', co_owner_pct = 0.4000,
  co_owner_role = 'The Trust manages animal welfare and daily conservation operations.',
  buyer_offer = 300.0000, disposal_deduction = 10.0000, annual_facility_revenue = 60.0000, annual_facility_expenses = 78.0000,
  confidential_hint = 'Two dragon enclosures have structural safety concerns. The Conservation Trust has requested emergency reinforcement funding. If Gringotts retains its ownership, additional capital may be required.',
  strategic_twist = 'The asset is currently loss-making and may require further investment. However, Gringotts cannot independently control every operational decision because of the co-owner.'
where scenario_key = 'round-3-crisis-test' and asset_key = 'dragon-reserve';

update public.round3_liquidation_assets set
  acquired_year = 1911, ownership_pct = 0.7500, co_owner_name = 'Goblin Industrial Guild', co_owner_pct = 0.2500,
  co_owner_role = 'The Guild manages specialist manufacturing operations.',
  buyer_offer = 240.0000, disposal_deduction = 20.0000, annual_facility_revenue = 96.0000, annual_facility_expenses = 108.0000,
  confidential_hint = 'The foundry''s largest remaining customer has not renewed its contract. Without new orders, production may fall further below break-even next year.',
  strategic_twist = 'The asset is currently losing money, but its machinery and production capabilities still have commercial value. New customers could potentially restore profitability.'
where scenario_key = 'round-3-crisis-test' and asset_key = 'goblin-foundry';

update public.round3_liquidation_assets set
  acquired_year = 1904, ownership_pct = 0.8000, co_owner_name = 'Northern Shipping Cooperative', co_owner_pct = 0.2000,
  co_owner_role = 'The Cooperative manages shipping relationships and port operations.',
  buyer_offer = 220.0000, disposal_deduction = 26.0000, annual_facility_revenue = 120.0000, annual_facility_expenses = 128.0000,
  confidential_hint = 'A proposed northern shipping route may pass through Black Lake. The Cooperative has approached Gringotts about a long-term freight agreement, but no agreement has been signed.',
  strategic_twist = 'The asset currently loses money but may become strategically valuable if the proposed shipping route becomes operational. The opportunity is uncertain, not guaranteed.'
where scenario_key = 'round-3-crisis-test' and asset_key = 'black-lake-port';

update public.round3_liquidation_assets set
  acquired_year = 1885, ownership_pct = 1.0000, co_owner_name = null, co_owner_pct = 0.0000, co_owner_role = null,
  buyer_offer = 190.0000, disposal_deduction = 55.0000, annual_facility_revenue = 108.0000, annual_facility_expenses = 78.0000,
  confidential_hint = 'Three major institutional clients have renewed their storage agreements for another five years. Early disposal would require alternative storage arrangements and could affect these relationships.',
  strategic_twist = 'The asset is profitable and provides stable recurring income. Selling it produces less than its book value and sacrifices an annual operating contribution of 30 G.'
where scenario_key = 'round-3-crisis-test' and asset_key = 'grand-vault-wing';

update public.round3_liquidation_assets set
  acquired_year = 1920, ownership_pct = 0.8000, co_owner_name = 'Floo Transit Authority', co_owner_pct = 0.2000,
  co_owner_role = 'The Authority controls network certification.',
  buyer_offer = 175.0000, disposal_deduction = 20.0000, annual_facility_revenue = 96.0000, annual_facility_expenses = 60.0000,
  confidential_hint = 'The hall has guaranteed minimum annual access payments for another four years, even during periods of reduced customer activity. The agreement may be renegotiated if ownership changes.',
  strategic_twist = 'The asset has stable recurring income and contractual protection. Selling sacrifices a profitable income stream.'
where scenario_key = 'round-3-crisis-test' and asset_key = 'floo-exchange-hall';

update public.round3_liquidation_assets set
  acquired_year = 1938, ownership_pct = 0.7500, co_owner_name = 'Diagon Property Partnership', co_owner_pct = 0.2500,
  co_owner_role = 'The Partnership shares property management.',
  buyer_offer = 160.0000, disposal_deduction = 10.0000, annual_facility_revenue = 84.0000, annual_facility_expenses = 60.0000,
  confidential_hint = 'Several tenants have requested lease renewals at higher rental rates. Current forecasts suggest rental income could increase.',
  strategic_twist = 'The arcade is profitable and has potential rental growth. Selling it sacrifices future income and potentially valuable commercial relationships.'
where scenario_key = 'round-3-crisis-test' and asset_key = 'diagon-arcade';

update public.round3_liquidation_assets set
  acquired_year = 1876, ownership_pct = 0.7000, co_owner_name = 'Silver Extraction Consortium', co_owner_pct = 0.3000,
  co_owner_role = 'The Consortium manages extraction.',
  buyer_offer = 180.0000, disposal_deduction = 21.0000, annual_facility_revenue = 60.0000, annual_facility_expenses = 36.0000,
  confidential_hint = 'Substantial reserves remain underground. A new extraction system could improve production and reduce costs. The Consortium is willing to contribute towards the upgrade if Gringotts retains its ownership.',
  strategic_twist = 'The mine is profitable and has an investment opportunity, but improving it requires capital and cooperation with the minority owner.'
where scenario_key = 'round-3-crisis-test' and asset_key = 'enchanted-silver-mine';

update public.round3_liquidation_assets set
  acquired_year = 1945, ownership_pct = 0.8000, co_owner_name = 'Hogsmeade Commercial Trust', co_owner_pct = 0.2000,
  co_owner_role = 'Regional commercial co-stewardship.',
  buyer_offer = 130.0000, disposal_deduction = 9.0000, annual_facility_revenue = 48.0000, annual_facility_expenses = 30.0000,
  confidential_hint = 'Several established commercial customers maintain substantial deposits at this branch. Closing it may cause these customers to transfer their deposits to competing banks.',
  strategic_twist = 'Its direct operating profit does not fully reflect the strategic value of its deposit base, customer relationships, and connection to borrower activity.'
where scenario_key = 'round-3-crisis-test' and asset_key = 'hogsmeade-branch';

update public.round3_liquidation_assets set
  acquired_year = 1810, ownership_pct = 0.9000, co_owner_name = 'Magical Records Foundation', co_owner_pct = 0.1000,
  co_owner_role = 'The Foundation oversees historical preservation.',
  buyer_offer = 100.0000, disposal_deduction = 15.0000, annual_facility_revenue = 36.0000, annual_facility_expenses = 33.0000,
  confidential_hint = 'Several defaulted borrower accounts currently under investigation have original agreements stored exclusively in this archive. Transferring ownership could delay access to those records and slow down recovery.',
  strategic_twist = 'The archive generates very little direct profit, but it directly supports the Round 3 borrower recovery process. Its strategic value may exceed its operating profit.'
where scenario_key = 'round-3-crisis-test' and asset_key = 'enchanted-ledger-archive';

update public.round3_liquidation_assets set
  acquired_year = 1952, ownership_pct = 0.8000, co_owner_name = 'Independent Courier Guild', co_owner_pct = 0.2000,
  co_owner_role = 'The Guild manages the delivery workforce.',
  buyer_offer = 90.0000, disposal_deduction = 7.0000, annual_facility_revenue = 42.0000, annual_facility_expenses = 40.0000,
  confidential_hint = 'An external company has offered to replace the courier network. However, its annual service contract would cost more than the current network''s operating expenses. Sensitive document handling would also need to be transitioned.',
  strategic_twist = 'The asset generates very little profit, but selling and outsourcing its operations may actually increase future expenses.'
where scenario_key = 'round-3-crisis-test' and asset_key = 'magical-courier-network';

commit;
