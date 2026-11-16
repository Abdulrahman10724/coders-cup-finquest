begin;

create table public.round3_episode_runs (
  id uuid primary key,
  team_id uuid not null references public.teams(id) on delete cascade,
  borrower_id text not null references public.round3_borrowers(borrower_id),
  round2_contract_id uuid references public.loan_contracts(id),
  scenario_version text not null,
  episode_script_version text not null,
  current_state text not null check (current_state in (
    'NOT_STARTED', 'ACTIVE_QUESTIONING', 'AWAITING_B1_CHOICE', 'AWAITING_B2_CHOICE', 'SETTLED'
  )),
  active_branch text,
  asked_question_ids jsonb not null default '[]'::jsonb,
  chosen_b1_option text,
  chosen_b2_option text,
  trust integer not null default 0,
  pressure integer not null default 0,
  flags jsonb not null default '[]'::jsonb,
  hidden_choice_used boolean not null default false,
  ending_type text,
  ending_position numeric(12,8),
  recovery_ratio numeric(12,8),
  initial_outstanding numeric(20,4) not null check (initial_outstanding >= 0),
  recovery_capacity numeric(20,4) not null check (recovery_capacity >= 0),
  recovered_amount numeric(20,4) check (recovered_amount is null or recovered_amount >= 0),
  remaining_outstanding numeric(20,4) check (remaining_outstanding is null or remaining_outstanding >= 0),
  principal numeric(20,4) not null check (principal > 0),
  annual_interest_rate numeric(12,6) not null,
  accrued_interest numeric(20,4) not null,
  payments_received numeric(20,4) not null default 0,
  calculation jsonb not null default '{}'::jsonb,
  public_history jsonb not null default '[]'::jsonb,
  completion_timestamp timestamptz,
  cash_credited boolean not null default false,
  compatibility_score numeric(8,4),
  capacity_version text not null default 'catalog-scaled-capacity-v1',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (team_id, borrower_id),
  check ((current_state = 'SETTLED') = (completion_timestamp is not null)),
  check (recovered_amount is null or recovered_amount <= initial_outstanding),
  check (recovered_amount is null or recovered_amount <= recovery_capacity)
);

create table public.round3_episode_events (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.round3_episode_runs(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  seq integer not null check (seq > 0),
  event_type text not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  unique (episode_id, seq)
);

create index round3_episode_runs_team_idx on public.round3_episode_runs(team_id, current_state);
create index round3_episode_events_episode_idx on public.round3_episode_events(episode_id, seq);

alter table public.round3_episode_runs enable row level security;
alter table public.round3_episode_events enable row level security;

revoke all on public.round3_episode_runs, public.round3_episode_events
  from public, anon, authenticated;

grant all on public.round3_episode_runs, public.round3_episode_events to service_role;

commit;
