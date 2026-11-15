-- Phase 5A: versioned authored content and configurable Round 2 contracts.
begin;

create table public.competition_content_versions (
  id uuid primary key,
  content_key text not null,
  content_type text not null check(content_type in ('round','question','dataset','scenario')),
  version integer not null check(version > 0),
  state text not null check(state in ('draft','test','published','archived')),
  public_payload jsonb not null check(jsonb_typeof(public_payload)='object'),
  checksum text not null check(checksum ~ '^[a-f0-9]{64}$'),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  unique(content_key, version),
  check(state <> 'published' or published_at is not null)
);
create unique index competition_content_one_published_idx
  on public.competition_content_versions(content_key) where state='published';

create table private.competition_content_private (
  content_version_id uuid primary key references public.competition_content_versions(id) on delete cascade,
  private_payload jsonb not null check(jsonb_typeof(private_payload)='object')
);

create table public.financial_scenarios (
  id uuid primary key,
  content_version_id uuid not null unique references public.competition_content_versions(id),
  round_id uuid not null references public.rounds(id),
  challenge_id uuid not null references public.challenges(id),
  currency_unit text not null check(length(trim(currency_unit)) between 1 and 16),
  treasury_amount numeric(20,4) not null check(treasury_amount >= 0),
  amount_policy text not null check(amount_policy in ('integer','fractional')),
  allow_partial boolean not null default true,
  minimum_loan numeric(20,4) not null default 0 check(minimum_loan >= 0),
  maximum_loan numeric(20,4) check(maximum_loan is null or maximum_loan >= minimum_loan),
  reserve_requirement numeric(20,4) not null default 0 check(reserve_requirement >= 0),
  interest_policy jsonb not null default '{}'::jsonb,
  required_submission_fields jsonb not null default '[]'::jsonb check(jsonb_typeof(required_submission_fields)='array'),
  round3_handoff_rules jsonb not null default '{}'::jsonb,
  ruleset_version text not null,
  created_at timestamptz not null default now()
);

create table public.financial_borrowers (
  id uuid primary key,
  scenario_id uuid not null references public.financial_scenarios(id),
  borrower_key text not null,
  display_name text not null,
  requested_amount numeric(20,4) not null check(requested_amount >= 0),
  minimum_loan numeric(20,4) not null default 0 check(minimum_loan >= 0),
  maximum_loan numeric(20,4) check(maximum_loan is null or maximum_loan >= minimum_loan),
  dataset_id uuid references public.datasets(id),
  public_context jsonb not null default '{}'::jsonb,
  sort_order integer not null default 0,
  unique(scenario_id, borrower_key), unique(id, scenario_id)
);

create table public.financial_decision_drafts (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id),
  scenario_id uuid not null references public.financial_scenarios(id),
  content_version_id uuid not null references public.competition_content_versions(id),
  allocations jsonb not null default '{}'::jsonb check(jsonb_typeof(allocations)='object'),
  justification text not null default '',
  evidence_references jsonb not null default '[]'::jsonb check(jsonb_typeof(evidence_references)='array'),
  revision integer not null default 1 check(revision > 0),
  updated_at timestamptz not null default now(),
  unique(team_id, scenario_id)
);

create table public.loan_contracts (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id),
  scenario_id uuid not null references public.financial_scenarios(id),
  content_version_id uuid not null references public.competition_content_versions(id),
  draft_revision integer not null,
  idempotency_key uuid not null,
  currency_unit text not null,
  treasury_amount numeric(20,4) not null,
  total_allocated numeric(20,4) not null,
  remaining_treasury numeric(20,4) not null,
  treasury_utilization numeric(20,8) not null,
  justification text not null,
  evidence_references jsonb not null,
  evaluation_status text not null default 'pending' check(evaluation_status='pending'),
  finalized_at timestamptz not null default now(),
  unique(team_id, scenario_id), unique(team_id, idempotency_key)
);

create table public.loan_contract_lines (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.loan_contracts(id),
  borrower_id uuid not null,
  scenario_id uuid not null,
  requested_amount numeric(20,4) not null,
  approved_amount numeric(20,4) not null,
  shortfall numeric(20,4) not null,
  foreign key(borrower_id,scenario_id) references public.financial_borrowers(id,scenario_id),
  unique(contract_id, borrower_id)
);

create table public.round3_financial_baselines (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id),
  source_contract_id uuid not null unique references public.loan_contracts(id),
  scenario_id uuid not null references public.financial_scenarios(id),
  content_version_id uuid not null references public.competition_content_versions(id),
  ruleset_version text not null,
  treasury_amount numeric(20,4) not null,
  total_allocated numeric(20,4) not null,
  remaining_treasury numeric(20,4) not null,
  exposures jsonb not null check(jsonb_typeof(exposures)='object'),
  created_at timestamptz not null default now(),
  unique(team_id, scenario_id)
);

alter table public.competition_content_versions enable row level security;
alter table public.financial_scenarios enable row level security;
alter table public.financial_borrowers enable row level security;
alter table public.financial_decision_drafts enable row level security;
alter table public.loan_contracts enable row level security;
alter table public.loan_contract_lines enable row level security;
alter table public.round3_financial_baselines enable row level security;

revoke all on public.competition_content_versions, public.financial_scenarios,
  public.financial_borrowers, public.financial_decision_drafts, public.loan_contracts,
  public.loan_contract_lines, public.round3_financial_baselines from anon, authenticated;

grant select on public.competition_content_versions, public.financial_scenarios,
  public.financial_borrowers, public.financial_decision_drafts, public.loan_contracts,
  public.loan_contract_lines, public.round3_financial_baselines to authenticated;

create policy published_content_versions on public.competition_content_versions for select to authenticated
  using(state='published' and published_at<=now() and (select private.is_participant()));
create policy released_financial_scenarios on public.financial_scenarios for select to authenticated
  using(exists(select 1 from public.competition_content_versions cv join public.rounds r on r.id=financial_scenarios.round_id
    where cv.id=financial_scenarios.content_version_id and cv.state='published' and cv.published_at<=now()
      and r.status in ('open','closed') and (r.starts_at is null or r.starts_at<=now())));
create policy released_financial_borrowers on public.financial_borrowers for select to authenticated
  using(exists(select 1 from public.financial_scenarios fs where fs.id=financial_borrowers.scenario_id));
create policy own_financial_drafts on public.financial_decision_drafts for select to authenticated
  using(private.belongs_to_team(team_id));
create policy own_loan_contracts on public.loan_contracts for select to authenticated
  using(private.belongs_to_team(team_id));
create policy own_loan_contract_lines on public.loan_contract_lines for select to authenticated
  using(exists(select 1 from public.loan_contracts c where c.id=loan_contract_lines.contract_id and private.belongs_to_team(c.team_id)));
create policy own_round3_baselines on public.round3_financial_baselines for select to authenticated
  using(private.belongs_to_team(team_id));

create function private.reject_phase5a_immutable_change() returns trigger
language plpgsql set search_path='' as $$ begin
  raise exception 'Finalized financial records are immutable';
end $$;
create trigger loan_contract_immutable before update or delete on public.loan_contracts
  for each row execute function private.reject_phase5a_immutable_change();
create trigger loan_contract_line_immutable before update or delete on public.loan_contract_lines
  for each row execute function private.reject_phase5a_immutable_change();
create trigger round3_baseline_immutable before update or delete on public.round3_financial_baselines
  for each row execute function private.reject_phase5a_immutable_change();

commit;
