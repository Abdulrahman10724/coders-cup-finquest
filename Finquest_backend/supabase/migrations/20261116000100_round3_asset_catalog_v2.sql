begin;

-- Round 3 asset catalog v2: facility ownership model + 800 G liquidity target.
-- Clears prior team asset desk state for the crisis-test scenario so keys can be replaced.

delete from public.round3_asset_sales s
 using public.round3_liquidation_assets a
 where s.asset_id = a.id and a.scenario_key = 'round-3-crisis-test';

delete from public.round3_team_asset_states st
 using public.round3_liquidation_assets a
 where st.asset_id = a.id and a.scenario_key = 'round-3-crisis-test';

delete from public.round3_asset_liquidation_evaluations e
 using public.round3_crisis_scenarios s
 join public.competition_content_versions cv on cv.id = s.id
 where e.scenario_id = s.id and cv.content_key = 'round-3-crisis-test';

delete from public.round3_liquidation_assets where scenario_key = 'round-3-crisis-test';

update public.round3_liquidation_catalogs
set liquidity_target = 800.0000,
    investigation_limit = 5,
    max_sales = 3,
    min_sales_for_completion = 1,
    evaluation_horizon_years = 2,
    updated_at = now()
where scenario_key = 'round-3-crisis-test';

-- Stored annual_income / annual_maintenance are Gringotts ownership shares of facility flows.
-- net_selling_price = buyer_offer * ownership_pct - disposal_deduction.

insert into public.round3_liquidation_assets(
  id, scenario_key, asset_key, name, category, description,
  book_value, net_selling_price, annual_income, annual_maintenance,
  operational_dependency, operational_impact, operational_importance, sale_consequences, obligations,
  expected_direction, market_conditions, future_growth_rate, market_uncertainty, active, sort_order
) values
(
  '71000000-0000-4000-8000-000000000001', 'round-3-crisis-test', 'dragon-reserve',
  'Dragon Reserve & Containment Grounds', 'Magical Wildlife & Conservation',
  'The reserve maintains dragon habitats, feeding facilities, medical care, and containment systems. It earns revenue through conservation and containment agreements, but increasing maintenance and medical expenses have made operations unprofitable.',
  320.0000, 170.0000, 36.0000, 46.8000,
  2, 2,
  'Limited. Conservation operations are co-managed; retail banking does not depend on the reserve.',
  'Gringotts exits a loss-making wildlife stake and avoids further capital calls, but loses co-governance influence.',
  'Co-ownership covenant with the Dragon Conservation Trust.',
  'Loss-making without further capital; Trust may request emergency reinforcement funding.',
  'Buyer offer 300 G for the whole facility; Gringotts 60% share nets 170 G after a 10 G disposal deduction.',
  0.0000, false, true, 1
),
(
  '71000000-0000-4000-8000-000000000002', 'round-3-crisis-test', 'goblin-foundry',
  'Abandoned Goblin Foundry', 'Industrial Manufacturing',
  'The foundry manufactures enchanted metal components and specialised vault mechanisms. Customer orders have declined, machinery is ageing, and a significant amount of production capacity is unused. Gringotts finances part of the machinery.',
  270.0000, 160.0000, 72.0000, 81.0000,
  2, 2,
  'Limited. Specialist manufacturing is separate from deposit halls and vault rails.',
  'Exits a loss-making foundry stake; machinery value transfers with the sale.',
  'Machinery financing shared with the Goblin Industrial Guild.',
  'Currently below break-even; further decline possible without new orders.',
  'Buyer offer 240 G; Gringotts 75% share nets 160 G after a 20 G disposal deduction.',
  0.0000, true, true, 2
),
(
  '71000000-0000-4000-8000-000000000003', 'round-3-crisis-test', 'black-lake-port',
  'Black Lake Freight Port', 'Transport & Logistics',
  'The port handles magical cargo and industrial materials and connects northern trading markets. Freight activity has declined, while maintenance and access costs remain high.',
  250.0000, 150.0000, 96.0000, 102.4000,
  2, 2,
  'Limited for day-to-day banking; strategic for northern freight optionality.',
  'Raises immediate liquidity from a loss-making port; forgoes uncertain northern route upside.',
  'Operations shared with the Northern Shipping Cooperative.',
  'Currently loss-making; proposed northern route is unsigned and uncertain.',
  'Buyer offer 220 G; Gringotts 80% share nets 150 G after a 26 G disposal deduction.',
  0.0500, true, true, 3
),
(
  '71000000-0000-4000-8000-000000000004', 'round-3-crisis-test', 'grand-vault-wing',
  'Grand Vault Wing', 'Banking Infrastructure',
  'The Grand Vault Wing provides premium underground storage for institutions and wealthy magical families. It operates through long-term storage agreements. Its customers also maintain wider banking relationships with Gringotts.',
  210.0000, 135.0000, 108.0000, 78.0000,
  4, 4,
  'High. Premium storage underpins institutional banking relationships.',
  'Sacrifices 30 G annual operating share and may disrupt institutional clients.',
  'Long-term storage agreements with institutional clients.',
  'Stable profitable storage income with multi-year renewals.',
  'Buyer offer 190 G; 100% ownership nets 135 G after a 55 G disposal deduction.',
  0.0000, false, true, 4
),
(
  '71000000-0000-4000-8000-000000000005', 'round-3-crisis-test', 'floo-exchange-hall',
  'Floo Network Exchange Hall', 'Magical Transportation',
  'The Exchange Hall provides regulated Floo access to merchants, institutions, and travellers. It earns access and service fees and connects important banking and trading locations.',
  190.0000, 120.0000, 76.8000, 48.0000,
  3, 3,
  'Moderate. Connects banking and trading locations via regulated Floo access.',
  'Gives up a profitable fee stream with guaranteed minimum payments.',
  'Network certification controlled by the Floo Transit Authority.',
  'Stable fee income with four years of guaranteed minimum access payments.',
  'Buyer offer 175 G; Gringotts 80% share nets 120 G after a 20 G disposal deduction.',
  0.0000, false, true, 5
),
(
  '71000000-0000-4000-8000-000000000006', 'round-3-crisis-test', 'diagon-arcade',
  'Diagon Alley Commercial Arcade', 'Commercial Real Estate',
  'The arcade contains retail units rented to apothecaries, robe makers, and specialist merchants. It benefits from diversified rental income, high occupancy, and its location near important banking services.',
  180.0000, 110.0000, 63.0000, 45.0000,
  2, 2,
  'Limited for vault operations; commercially valuable near banking services.',
  'Sacrifices diversified rental income and potential rent growth.',
  'Shared property management with the Diagon Property Partnership.',
  'Profitable with potential rental growth on renewals.',
  'Buyer offer 160 G; Gringotts 75% share nets 110 G after a 10 G disposal deduction.',
  0.0600, false, true, 6
),
(
  '71000000-0000-4000-8000-000000000007', 'round-3-crisis-test', 'enchanted-silver-mine',
  'Enchanted Silver Mine', 'Mining & Natural Resources',
  'The mine supplies silver to potion laboratories and magical manufacturers. It is profitable, but its extraction machinery is becoming less efficient.',
  200.0000, 105.0000, 42.0000, 25.2000,
  2, 2,
  'Limited for banking halls; profitable natural-resource stake.',
  'Exits a profitable mine and forgoes a co-funded upgrade option.',
  'Extraction managed by the Silver Extraction Consortium.',
  'Profitable; upgrade option available if ownership is retained.',
  'Buyer offer 180 G; Gringotts 70% share nets 105 G after a 21 G disposal deduction.',
  0.0500, false, true, 7
),
(
  '71000000-0000-4000-8000-000000000008', 'round-3-crisis-test', 'hogsmeade-branch',
  'Hogsmeade Banking Branch', 'Retail Banking Infrastructure',
  'The branch serves local residents and merchants through deposits, withdrawals, and small loans. It maintains important customer relationships and supports regional lending activity.',
  145.0000, 95.0000, 38.4000, 24.0000,
  4, 4,
  'High for regional deposits, customer relationships, and lending links.',
  'Risk of deposit flight and weaker regional borrower relationships.',
  'Co-ownership with the Hogsmeade Commercial Trust.',
  'Modest direct profit; strategic deposit and lending franchise.',
  'Buyer offer 130 G; Gringotts 80% share nets 95 G after a 9 G disposal deduction.',
  0.0000, false, true, 8
),
(
  '71000000-0000-4000-8000-000000000009', 'round-3-crisis-test', 'enchanted-ledger-archive',
  'Enchanted Ledger Archive', 'Information & Records Infrastructure',
  'The archive stores historical banking ledgers, loan agreements, and transaction records. These records support audits, legal investigations, and borrower recovery.',
  115.0000, 75.0000, 32.4000, 29.7000,
  5, 5,
  'Critical for audits, legal investigations, and borrower recovery documentation.',
  'May delay access to defaulted-borrower agreements and slow recovery efficiency.',
  'Historical preservation oversight by the Magical Records Foundation.',
  'Thin direct profit; strategic support for borrower recovery.',
  'Buyer offer 100 G; Gringotts 90% share nets 75 G after a 15 G disposal deduction.',
  0.0000, false, true, 9
),
(
  '71000000-0000-4000-8000-000000000010', 'round-3-crisis-test', 'magical-courier-network',
  'Magical Courier Network', 'Communication & Delivery Services',
  'The network transports correspondence, financial documents, and packages between branches and commercial partners. It is integrated into Gringotts'' internal document-handling operations.',
  105.0000, 65.0000, 33.6000, 32.0000,
  3, 3,
  'Moderate. Integrated into internal document-handling between branches.',
  'May force a more expensive outsourced courier contract after transition.',
  'Delivery workforce managed by the Independent Courier Guild.',
  'Thin profit; outsourcing replacement would cost more than current expenses.',
  'Buyer offer 90 G; Gringotts 80% share nets 65 G after a 7 G disposal deduction.',
  0.0000, false, true, 10
);

-- Prefer Python defaults when the active scoring row still uses legacy /100 weights.
update public.round3_scoring_config
set version = 'asset-v2-selection-value-hint',
    asset_weights = jsonb_build_object(
      'selection_quality', 25,
      'financial_value_preservation', 15,
      'hint_interpretation', 10
    ),
    asset_thresholds = coalesce(asset_thresholds, '{}'::jsonb) || jsonb_build_object(
      'book_loss_ratio_excellent', 0.20,
      'book_loss_ratio_acceptable', 0.40,
      'book_loss_ratio_poor', 0.60,
      'public_only_hint_cap', 7
    ),
    notes = 'Asset score out of 50 (25+15+10). Borrower half remains 50 of Round 3.',
    updated_at = now()
where is_active = true;

commit;
