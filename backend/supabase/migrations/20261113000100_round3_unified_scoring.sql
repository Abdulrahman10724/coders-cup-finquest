begin;

-- Unified Round 3 scoring: configurable thresholds, team component scores,
-- and competition-round placeholder points for Rounds 1 and 2.
-- Unapproved provisional defaults — organizers adjust via round3_scoring_config.

create table public.round3_scoring_config (
  config_key text primary key,
  version text not null,
  is_active boolean not null default false,
  asset_weights jsonb not null,
  asset_thresholds jsonb not null,
  borrower_adequacy_thresholds jsonb not null,
  round3_weights jsonb not null,
  notes text not null default 'Unapproved provisional defaults.',
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(asset_weights) = 'object'),
  check (jsonb_typeof(asset_thresholds) = 'object'),
  check (jsonb_typeof(borrower_adequacy_thresholds) = 'object'),
  check (jsonb_typeof(round3_weights) = 'object'),
  check (
    (round3_weights->>'asset_liquidation')::numeric >= 0
    and (round3_weights->>'borrower_recovery')::numeric >= 0
    and (round3_weights->>'asset_liquidation')::numeric
      + (round3_weights->>'borrower_recovery')::numeric = 1.00
  )
);

create unique index round3_scoring_config_one_active
  on public.round3_scoring_config ((is_active))
  where is_active;

create table public.round3_team_scores (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id),
  asset_score numeric(7,4) check (asset_score is null or (asset_score >= 0 and asset_score <= 100)),
  borrower_aggregate_score numeric(7,4)
    check (borrower_aggregate_score is null or (borrower_aggregate_score >= 0 and borrower_aggregate_score <= 100)),
  asset_weighted_contribution numeric(7,4)
    check (asset_weighted_contribution is null or asset_weighted_contribution >= 0),
  borrower_weighted_contribution numeric(7,4)
    check (borrower_weighted_contribution is null or borrower_weighted_contribution >= 0),
  round3_score numeric(7,4)
    check (round3_score is null or (round3_score >= 0 and round3_score <= 100)),
  asset_complete boolean not null default false,
  borrower_complete boolean not null default false,
  round3_complete boolean not null default false,
  scoring_config_version text not null,
  asset_breakdown jsonb not null default '{}'::jsonb,
  borrower_breakdown jsonb not null default '{}'::jsonb,
  round3_breakdown jsonb not null default '{}'::jsonb,
  finalized_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (team_id),
  check (round3_complete = (asset_complete and borrower_complete and round3_score is not null)),
  check ((finalized_at is not null) = round3_complete)
);

create index round3_team_scores_complete_idx
  on public.round3_team_scores(round3_complete, updated_at desc);

create table public.competition_round_scores (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id),
  round_number integer not null check (round_number between 1 and 10),
  points numeric(10,4) not null check (points >= 0),
  is_placeholder boolean not null default true,
  source text not null default 'organizer_placeholder'
    check (char_length(trim(source)) > 0),
  notes text,
  updated_at timestamptz not null default now(),
  unique (team_id, round_number)
);

create index competition_round_scores_team_idx
  on public.competition_round_scores(team_id, round_number);

-- Provisional active config (unapproved defaults documented in ROUND3_UNIFIED_SCORING.md).
insert into public.round3_scoring_config (
  config_key, version, is_active, asset_weights, asset_thresholds,
  borrower_adequacy_thresholds, round3_weights, notes
) values (
  'default',
  'provisional-v1',
  true,
  '{
    "immediate_liquidity": 25,
    "book_value_loss": 15,
    "future_net_contribution": 25,
    "maintenance_savings": 10,
    "operational_importance": 15,
    "liquidity_target": 10
  }'::jsonb,
  '{
    "liquidity_target_full_band": 1.00,
    "liquidity_target_partial_floor": 0.50,
    "book_loss_ratio_excellent": 0.05,
    "book_loss_ratio_acceptable": 0.15,
    "book_loss_ratio_poor": 0.30,
    "positive_net_contribution_penalty_per_g": 0.05,
    "negative_net_contribution_reward_per_g": 0.04,
    "future_net_max_points_reference": 100,
    "growth_sacrifice_rate_threshold": 0.05,
    "growth_sacrifice_penalty_per_point": 2.0,
    "growth_sacrifice_max_penalty": 10.0,
    "maintenance_cost_center_income_ceiling": 1.0,
    "maintenance_excellent": 20,
    "maintenance_good": 8,
    "operational_impact_full_penalty": 5,
    "operational_impact_soft": 2,
    "absolute_liquidity_excellent": 500,
    "absolute_liquidity_good": 200,
    "absolute_liquidity_fair": 50,
    "horizon_years_for_growth": 2
  }'::jsonb,
  '{
    "capacity_ratio_strong": 0.85,
    "capacity_ratio_adequate": 0.55,
    "capacity_ratio_weak": 0.25,
    "benchmark_ratio_strong": 0.90,
    "benchmark_ratio_adequate": 0.50,
    "benchmark_ratio_weak": 0.20,
    "under_settlement_capacity_gap": 0.40,
    "adequacy_strong_points": 15,
    "adequacy_adequate_points": 10,
    "adequacy_weak_points": 4,
    "adequacy_poor_points": 0
  }'::jsonb,
  '{
    "asset_liquidation": 0.50,
    "borrower_recovery": 0.50
  }'::jsonb,
  'Unapproved provisional defaults for Round 3 unified scoring.'
);

-- Default placeholder Round 1 / Round 2 points are not auto-inserted per team.
-- Organizers set them via admin endpoints; missing rows mean 0 with is_placeholder implied.

alter table public.round3_scoring_config enable row level security;
alter table public.round3_team_scores enable row level security;
alter table public.competition_round_scores enable row level security;

revoke all on public.round3_scoring_config,
  public.round3_team_scores,
  public.competition_round_scores from public, anon, authenticated;
grant all on public.round3_scoring_config,
  public.round3_team_scores,
  public.competition_round_scores to service_role;

-- Participants may read their own score rows and released-style competition points.
-- They cannot insert/update/delete scores or thresholds (no write policies for authenticated).
create policy round3_team_scores_team_read on public.round3_team_scores
  for select to authenticated
  using ((select private.belongs_to_team(team_id)));

create policy competition_round_scores_team_read on public.competition_round_scores
  for select to authenticated
  using ((select private.belongs_to_team(team_id)));

create policy round3_scoring_config_staff_read on public.round3_scoring_config
  for select to authenticated
  using ((select private.is_staff()));

create policy round3_team_scores_staff_read on public.round3_team_scores
  for select to authenticated
  using ((select private.is_staff()));

create policy competition_round_scores_staff_read on public.competition_round_scores
  for select to authenticated
  using ((select private.is_staff()));

-- Prevent participants from mutating finalized Round 3 scores through any path
-- that accidentally grants write access later.
create function private.reject_round3_score_participant_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Round 3 competition scores are server-calculated and immutable to participants';
end $$;

create trigger round3_team_scores_no_client_write
  before insert or update or delete on public.round3_team_scores
  for each row
  when (current_setting('role', true) = 'authenticated')
  execute function private.reject_round3_score_participant_write();

create trigger competition_round_scores_no_client_write
  before insert or update or delete on public.competition_round_scores
  for each row
  when (current_setting('role', true) = 'authenticated')
  execute function private.reject_round3_score_participant_write();

create trigger round3_scoring_config_no_client_write
  before insert or update or delete on public.round3_scoring_config
  for each row
  when (current_setting('role', true) = 'authenticated')
  execute function private.reject_round3_score_participant_write();

commit;
