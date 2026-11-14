-- Unified 2-Hour Competition Timer & High-Concurrency Performance Indexes
begin;

alter table public.round_timer_events
  drop constraint if exists round_timer_events_event_type_check;
alter table public.round_timer_events
  add constraint round_timer_events_event_type_check
  check (event_type in ('scheduled','opened','started','paused','resumed','extended','locked','unlocked','closed'));

create index if not exists team_members_user_team_idx on public.team_members(user_id, team_id);
create index if not exists scores_team_round_idx on public.scores(team_id, round_id);
create index if not exists evaluation_results_submission_idx on public.evaluation_results(submission_id);
create index if not exists submission_drafts_team_challenge_idx on public.submission_drafts(team_id, challenge_id);
create index if not exists submission_files_submission_idx on public.submission_files(submission_id, created_at);
create index if not exists submission_draft_files_draft_idx on public.submission_draft_files(draft_id, created_at);
create index if not exists execution_job_datasets_exec_idx on public.execution_job_datasets(execution_id, alias);
create index if not exists execution_jobs_team_created_idx on public.execution_jobs(team_id, created_at desc);
create index if not exists story_events_published_idx on public.story_events(status, published_at desc);

commit;
