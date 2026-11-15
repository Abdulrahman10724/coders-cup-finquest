-- Foundation only. Apply with an authorized database connection, never an anon key.
begin;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 1 and 100),
  status text not null default 'active' check (status in ('active','suspended','archived')),
  created_at timestamptz not null default now()
);
create table public.team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('member','captain')),
  created_at timestamptz not null default now(), unique(team_id, user_id)
);
create index team_members_team_idx on public.team_members(team_id);
create table private.organizer_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('organizer','judge')),
  created_at timestamptz not null default now()
);

create table public.rounds (
  id uuid primary key default gen_random_uuid(), slug text not null unique,
  title text not null, sequence smallint not null unique check (sequence between 1 and 3),
  status text not null default 'locked' check (status in ('locked','open','closed')),
  starts_at timestamptz, ends_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create table public.datasets (
  id uuid primary key default gen_random_uuid(), name text not null,
  round_id uuid not null references public.rounds(id),
  storage_path text not null unique, version integer not null default 1 check(version > 0),
  visibility text not null default 'private' check(visibility in ('private','released')),
  sha256 text check(sha256 ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  unique(id, round_id), unique(round_id, name, version)
);
create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.rounds(id), title text not null,
  description text not null, dataset_id uuid,
  -- Participant-safe instructions ONLY. Answer keys belong in private.challenge_secrets.
  configuration jsonb not null default '{}'::jsonb check(jsonb_typeof(configuration) = 'object'),
  published_at timestamptz, created_at timestamptz not null default now(),
  foreign key(dataset_id, round_id) references public.datasets(id, round_id)
);
create index challenges_round_idx on public.challenges(round_id);
create table private.challenge_secrets (
  challenge_id uuid primary key references public.challenges(id),
  answer_key jsonb not null default '{}'::jsonb,
  rubric jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id),
  challenge_id uuid not null references public.challenges(id),
  submission_type text not null check(submission_type in ('code','structured','file','combined')),
  file_path text, code text check(length(code) <= 100000),
  structured_answer jsonb not null default '{}'::jsonb,
  version integer not null check(version > 0), idempotency_key uuid not null,
  status text not null default 'submitted' check(status in ('submitted','evaluating','reviewed','failed')),
  submitted_at timestamptz not null default now(), created_at timestamptz not null default now(),
  unique(team_id, challenge_id, version), unique(team_id, idempotency_key), unique(id, team_id)
);
create index submissions_challenge_idx on public.submissions(challenge_id, submitted_at);
create table public.submission_files (
  id uuid primary key default gen_random_uuid(), submission_id uuid not null,
  team_id uuid not null, storage_path text not null unique, media_type text not null,
  size_bytes bigint not null check(size_bytes between 1 and 10485760),
  sha256 text not null check(sha256 ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  foreign key(submission_id, team_id) references public.submissions(id, team_id)
);
create index submission_files_team_idx on public.submission_files(team_id);
create table public.evaluation_jobs (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null unique references public.submissions(id),
  status text not null default 'queued' check(status in ('queued','running','completed','failed','timed_out')),
  error_message text, created_at timestamptz not null default now(), completed_at timestamptz
);
create table public.evaluation_results (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null unique references public.submissions(id),
  automated_score numeric(10,2) not null check(automated_score >= 0),
  evaluation_details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table public.judge_reviews (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id),
  judge_user_id uuid not null references auth.users(id),
  manual_score numeric(10,2) not null check(manual_score >= 0), feedback text not null,
  created_at timestamptz not null default now()
);
create index judge_reviews_submission_idx on public.judge_reviews(submission_id);
create table public.team_decisions (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references public.teams(id),
  round_id uuid not null references public.rounds(id), decision_type text not null,
  decision_payload jsonb not null check(jsonb_typeof(decision_payload) = 'object'),
  idempotency_key uuid not null, created_at timestamptz not null default now(),
  unique(team_id, idempotency_key)
);
create index team_decisions_replay_idx on public.team_decisions(team_id, round_id, created_at, id);
create table public.simulation_states (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references public.teams(id),
  round_id uuid not null references public.rounds(id),
  financial_state jsonb not null check(jsonb_typeof(financial_state) = 'object'),
  version integer not null default 1 check(version > 0),
  updated_at timestamptz not null default now(), unique(team_id, round_id)
);
create table public.scores (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references public.teams(id),
  round_id uuid not null references public.rounds(id),
  automated_score numeric(10,2) not null default 0 check(automated_score >= 0),
  manual_score numeric(10,2) not null default 0 check(manual_score >= 0),
  -- These are already rubric-weighted components; do not hardcode maxima here.
  total_score numeric(10,2) generated always as (automated_score + manual_score) stored,
  released_at timestamptz, updated_at timestamptz not null default now(), unique(team_id, round_id)
);
create table public.story_events (
  id uuid primary key default gen_random_uuid(), round_id uuid references public.rounds(id),
  event_type text not null check(event_type in ('warning','announcement','clue','security_alert','round_transition')),
  title text not null, content text not null,
  status text not null default 'draft' check(status in ('draft','published','archived')),
  published_at timestamptz, created_at timestamptz not null default now(),
  check(status <> 'published' or published_at is not null)
);
create index story_events_poll_idx on public.story_events(status, published_at, id);
create table public.clues (
  id uuid primary key default gen_random_uuid(), challenge_id uuid not null references public.challenges(id),
  title text not null, content text not null, created_at timestamptz not null default now(),
  unique(id, challenge_id)
);
create table public.clue_releases (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references public.teams(id),
  challenge_id uuid not null references public.challenges(id), clue_id uuid not null,
  released_at timestamptz not null default now(),
  foreign key(clue_id, challenge_id) references public.clues(id, challenge_id), unique(team_id, clue_id)
);
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(), actor_user_id uuid references auth.users(id) on delete set null,
  action text not null, resource_type text not null, resource_id uuid,
  metadata jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs(created_at desc);
create index audit_logs_resource_idx on public.audit_logs(resource_type, resource_id);

-- Immutable evidence: corrections append a new record instead of rewriting history.
create function private.reject_evidence_change() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Evidence is append-only; create a new version';
end;
$$;
do $$
declare t text;
begin
  foreach t in array array['team_decisions','judge_reviews','audit_logs','submission_files','datasets'] loop
    execute format('create trigger evidence_immutable before update or delete on public.%I for each row execute function private.reject_evidence_change()', t);
  end loop;
end;
$$;
-- Dataset release is updated separately from immutable file identity.
drop trigger evidence_immutable on public.datasets;
create function private.protect_dataset_identity() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception 'Dataset originals are immutable'; end if;
  if (new.id, new.round_id, new.storage_path, new.version, new.sha256)
     is distinct from (old.id, old.round_id, old.storage_path, old.version, old.sha256) then
    raise exception 'Create a new dataset version instead';
  end if;
  return new;
end;
$$;
create trigger dataset_identity_immutable before update or delete on public.datasets
  for each row execute function private.protect_dataset_identity();
commit;
