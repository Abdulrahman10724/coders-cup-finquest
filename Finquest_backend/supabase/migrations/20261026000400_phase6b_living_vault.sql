begin;

alter table public.round3_financial_states
  add column vault_balances jsonb not null default '{}'::jsonb check(jsonb_typeof(vault_balances)='object'),
  add column channel_usage jsonb not null default '{}'::jsonb check(jsonb_typeof(channel_usage)='object'),
  add column pending_transfers jsonb not null default '[]'::jsonb check(jsonb_typeof(pending_transfers)='array'),
  add column obligations jsonb not null default '[]'::jsonb check(jsonb_typeof(obligations)='array'),
  add column financing_facilities jsonb not null default '[]'::jsonb check(jsonb_typeof(financing_facilities)='array'),
  add column scheduled_collections jsonb not null default '[]'::jsonb check(jsonb_typeof(scheduled_collections)='array'),
  add column borrower_decisions jsonb not null default '{}'::jsonb check(jsonb_typeof(borrower_decisions)='object'),
  add column defense_resources jsonb not null default '[]'::jsonb check(jsonb_typeof(defense_resources)='array'),
  add column defense_deployments jsonb not null default '[]'::jsonb check(jsonb_typeof(defense_deployments)='array'),
  add column known_threats jsonb not null default '[]'::jsonb check(jsonb_typeof(known_threats)='array'),
  add column resolved_threats jsonb not null default '[]'::jsonb check(jsonb_typeof(resolved_threats)='array'),
  add column domain_events jsonb not null default '[]'::jsonb check(jsonb_typeof(domain_events)='array');

create table public.round3_chapter_results (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.round3_game_sessions(id),
  team_id uuid not null references public.teams(id),
  chapter_key text not null,
  turn_closed integer not null check(turn_closed >= 1),
  state_revision integer not null check(state_revision >= 1),
  objective_results jsonb not null check(jsonb_typeof(objective_results)='array'),
  closing_state jsonb not null check(jsonb_typeof(closing_state)='object'),
  completed_at timestamptz not null default now(),
  unique(session_id, chapter_key),
  foreign key(session_id,team_id) references public.round3_game_sessions(id,team_id)
);

alter table public.round3_chapter_results enable row level security;
revoke all on public.round3_chapter_results from anon,authenticated;
grant select on public.round3_chapter_results to authenticated;
create policy own_round3_chapter_results on public.round3_chapter_results for select to authenticated using(private.belongs_to_team(team_id));
create index round3_chapter_results_session_idx on public.round3_chapter_results(session_id,completed_at);
create trigger round3_chapter_result_immutable before update or delete on public.round3_chapter_results for each row execute function private.reject_round3_immutable_change();

commit;
