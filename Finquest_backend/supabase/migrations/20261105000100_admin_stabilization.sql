-- Admin stabilization: explicit, audited reopening plus indexes for admin projections.
begin;

alter table public.round_timer_events
  drop constraint if exists round_timer_events_event_type_check;
alter table public.round_timer_events
  add constraint round_timer_events_event_type_check
  check (event_type in ('scheduled','opened','started','paused','resumed','extended','locked','unlocked','closed'));

create index if not exists teams_status_created_idx on public.teams(status,created_at desc);
create index if not exists submissions_team_submitted_idx on public.submissions(team_id,submitted_at desc);
create index if not exists loan_contracts_team_finalized_idx on public.loan_contracts(team_id,finalized_at desc);
create index if not exists round3_sessions_team_updated_idx on public.round3_game_sessions(team_id,updated_at desc);
create index if not exists judge_assignments_team_round_idx on public.judge_assignments(team_id,round_id);

commit;
