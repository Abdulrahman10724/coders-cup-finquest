-- Round 2 Credit Council: authoritative sessions, rich team drafts, immutable evaluation and handoff.
begin;

create table public.round2_team_sessions (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id),
  scenario_id uuid not null references public.financial_scenarios(id),
  content_version_id uuid not null references public.competition_content_versions(id),
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,
  status text not null default 'active' check(status in ('active','expired','finalized')),
  created_at timestamptz not null default now(),
  unique(team_id,scenario_id)
);

alter table public.financial_decision_drafts
  add column decisions jsonb not null default '[]'::jsonb check(jsonb_typeof(decisions)='array'),
  add column interface_state jsonb not null default '{}'::jsonb check(jsonb_typeof(interface_state)='object'),
  add column graph_progress jsonb not null default '{}'::jsonb check(jsonb_typeof(graph_progress)='object'),
  add column last_saved_by uuid references auth.users(id);

alter table public.loan_contracts
  add column schema_version text not null default 'round2-contract-v1',
  add column ruleset_version text not null default 'legacy',
  add column receipt_code text,
  add column participant_decisions jsonb not null default '[]'::jsonb check(jsonb_typeof(participant_decisions)='array'),
  add column portfolio_evaluation jsonb not null default '{}'::jsonb check(jsonb_typeof(portfolio_evaluation)='object');

create unique index loan_contract_receipt_code_idx on public.loan_contracts(receipt_code)
  where receipt_code is not null;

alter table public.loan_contract_lines
  add column decision text not null default 'APPROVED' check(decision in ('APPROVED','REJECTED')),
  add column annual_interest_rate numeric(7,4),
  add column duration_months integer,
  add column participant_calculations jsonb not null default '{}'::jsonb check(jsonb_typeof(participant_calculations)='object'),
  add column authoritative_calculations jsonb not null default '{}'::jsonb check(jsonb_typeof(authoritative_calculations)='object'),
  add column compliance_assessment text,
  add column evidence_citations jsonb not null default '[]'::jsonb check(jsonb_typeof(evidence_citations)='array'),
  add column attestation text not null default '';

create table private.round2_contract_evaluations (
  contract_id uuid primary key references public.loan_contracts(id),
  compliance_evaluation jsonb not null check(jsonb_typeof(compliance_evaluation)='object'),
  scoring_evaluation jsonb not null check(jsonb_typeof(scoring_evaluation)='object'),
  created_at timestamptz not null default now()
);

alter table public.round2_team_sessions enable row level security;
revoke all on public.round2_team_sessions from anon,authenticated;
grant select on public.round2_team_sessions to authenticated;
create policy own_round2_team_sessions on public.round2_team_sessions for select to authenticated
  using(private.belongs_to_team(team_id));

create function private.reject_round2_session_identity_change() returns trigger
language plpgsql set search_path='' as $$ begin
  if new.team_id <> old.team_id or new.scenario_id <> old.scenario_id
     or new.content_version_id <> old.content_version_id or new.started_at <> old.started_at
     or new.ends_at <> old.ends_at then
    raise exception 'Round 2 session identity and deadline are immutable';
  end if;
  return new;
end $$;
create trigger round2_session_identity_immutable before update on public.round2_team_sessions
  for each row execute function private.reject_round2_session_identity_change();

commit;
