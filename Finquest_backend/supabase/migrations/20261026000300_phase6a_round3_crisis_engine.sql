begin;

alter table public.round3_financial_baselines
  add constraint round3_baselines_id_team_unique unique(id, team_id);

create table public.round3_crisis_scenarios (
  id uuid primary key references public.competition_content_versions(id),
  round_id uuid not null references public.rounds(id),
  challenge_id uuid not null references public.challenges(id),
  ruleset_version text not null,
  round2_contract_policy text not null check(round2_contract_policy in ('require_finalized','deny_without_contract')),
  configuration jsonb not null check(jsonb_typeof(configuration)='object'),
  created_at timestamptz not null default now()
);

create table public.round3_game_sessions (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id),
  baseline_id uuid not null references public.round3_financial_baselines(id),
  scenario_id uuid not null references public.round3_crisis_scenarios(id),
  source_contract_id uuid not null references public.loan_contracts(id),
  source_round2_scenario_id uuid not null references public.financial_scenarios(id),
  source_round2_content_version_id uuid not null references public.competition_content_versions(id),
  source_round2_ruleset_version text not null,
  round3_ruleset_version text not null,
  current_chapter_key text not null,
  current_turn integer not null default 1 check(current_turn >= 1),
  state_revision integer not null default 1 check(state_revision >= 1),
  turn_status text not null default 'open' check(turn_status in ('open','finalized')),
  finalized_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(team_id, scenario_id),
  unique(baseline_id, scenario_id),
  unique(id, team_id),
  foreign key(baseline_id, team_id) references public.round3_financial_baselines(id, team_id),
  check((turn_status='finalized') = (finalized_at is not null))
);

create table public.round3_financial_states (
  session_id uuid primary key references public.round3_game_sessions(id) on delete cascade,
  original_round2_treasury numeric(20,4) not null check(original_round2_treasury >= 0),
  unrestricted_cash numeric(20,4) not null check(unrestricted_cash >= 0),
  unallocated_round2_reserve numeric(20,4) not null check(unallocated_round2_reserve >= 0),
  restricted_cash numeric(20,4) not null check(restricted_cash >= 0),
  committed_liquidity numeric(20,4) not null default 0 check(committed_liquidity >= 0),
  minimum_required_reserves numeric(20,4) not null check(minimum_required_reserves >= 0),
  outstanding_withdrawals numeric(20,4) not null check(outstanding_withdrawals >= 0),
  paid_withdrawals numeric(20,4) not null default 0 check(paid_withdrawals >= 0),
  loan_exposure numeric(20,4) not null check(loan_exposure >= 0),
  principal_recovered numeric(20,4) not null default 0 check(principal_recovered >= 0),
  realized_losses numeric(20,4) not null default 0 check(realized_losses >= 0),
  financing_liabilities numeric(20,4) not null default 0 check(financing_liabilities >= 0),
  financing_costs numeric(20,4) not null default 0 check(financing_costs >= 0),
  maturity_obligations numeric(20,4) not null default 0 check(maturity_obligations >= 0),
  security_commitments numeric(20,4) not null default 0 check(security_commitments >= 0),
  borrower_exposures jsonb not null check(jsonb_typeof(borrower_exposures)='object'),
  assets jsonb not null check(jsonb_typeof(assets)='array'),
  liabilities jsonb not null check(jsonb_typeof(liabilities)='array'),
  pending_asset_settlements jsonb not null default '[]'::jsonb check(jsonb_typeof(pending_asset_settlements)='array'),
  collateral_commitments jsonb not null default '[]'::jsonb check(jsonb_typeof(collateral_commitments)='array'),
  released_event_keys jsonb not null default '[]'::jsonb check(jsonb_typeof(released_event_keys)='array'),
  pending_consequences jsonb not null default '[]'::jsonb check(jsonb_typeof(pending_consequences)='array'),
  updated_at timestamptz not null default now()
);

create table public.round3_action_receipts (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.round3_game_sessions(id),
  team_id uuid not null references public.teams(id),
  idempotency_key uuid not null,
  expected_revision integer not null,
  resulting_revision integer not null,
  action_plan jsonb not null check(jsonb_typeof(action_plan)='array'),
  before_state jsonb not null check(jsonb_typeof(before_state)='object'),
  after_state jsonb not null check(jsonb_typeof(after_state)='object'),
  actor_user_id uuid not null references public.profiles(user_id),
  committed_at timestamptz not null default now(),
  unique(team_id, idempotency_key),
  unique(id, session_id),
  foreign key(session_id, team_id) references public.round3_game_sessions(id, team_id),
  check(resulting_revision = expected_revision + 1)
);

create table public.round3_financial_ledger_entries (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.round3_game_sessions(id),
  receipt_id uuid not null,
  action_index integer not null check(action_index >= 0),
  entry_type text not null,
  resource_key text not null,
  amount numeric(20,4) not null check(amount >= 0),
  direction text not null check(direction in ('debit','credit','memo')),
  metadata jsonb not null default '{}'::jsonb check(jsonb_typeof(metadata)='object'),
  created_at timestamptz not null default now(),
  foreign key(receipt_id, session_id) references public.round3_action_receipts(id, session_id)
);

create index round3_sessions_team_idx on public.round3_game_sessions(team_id, scenario_id);
create index round3_receipts_session_idx on public.round3_action_receipts(session_id, committed_at);
create index round3_ledger_session_idx on public.round3_financial_ledger_entries(session_id, id);

alter table public.round3_crisis_scenarios enable row level security;
alter table public.round3_game_sessions enable row level security;
alter table public.round3_financial_states enable row level security;
alter table public.round3_action_receipts enable row level security;
alter table public.round3_financial_ledger_entries enable row level security;

revoke all on public.round3_crisis_scenarios, public.round3_game_sessions, public.round3_financial_states,
  public.round3_action_receipts, public.round3_financial_ledger_entries from anon, authenticated;
grant select on public.round3_game_sessions, public.round3_financial_states,
  public.round3_action_receipts, public.round3_financial_ledger_entries to authenticated;

create policy own_round3_sessions on public.round3_game_sessions for select to authenticated using(private.belongs_to_team(team_id));
create policy own_round3_states on public.round3_financial_states for select to authenticated using(exists(select 1 from public.round3_game_sessions s where s.id=session_id and private.belongs_to_team(s.team_id)));
create policy own_round3_receipts on public.round3_action_receipts for select to authenticated using(private.belongs_to_team(team_id));
create policy own_round3_ledger on public.round3_financial_ledger_entries for select to authenticated using(exists(select 1 from public.round3_game_sessions s where s.id=session_id and private.belongs_to_team(s.team_id)));
create policy released_round3_scenarios on public.round3_crisis_scenarios for select to authenticated using(exists(select 1 from public.competition_content_versions cv join public.rounds r on r.id=round3_crisis_scenarios.round_id where cv.id=round3_crisis_scenarios.id and cv.state='published' and cv.published_at<=now() and r.status in ('open','closed') and (r.starts_at is null or r.starts_at<=now())));

create function private.reject_round3_immutable_change() returns trigger language plpgsql set search_path='' as $$ begin raise exception 'Round 3 action history is immutable'; end $$;
create trigger round3_scenario_immutable before update or delete on public.round3_crisis_scenarios for each row execute function private.reject_round3_immutable_change();
create trigger round3_receipt_immutable before update or delete on public.round3_action_receipts for each row execute function private.reject_round3_immutable_change();
create trigger round3_ledger_immutable before update or delete on public.round3_financial_ledger_entries for each row execute function private.reject_round3_immutable_change();

commit;
