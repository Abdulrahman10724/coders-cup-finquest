-- Phase 3 participant identity, recoverable drafts, story reads and richer mission metadata.
begin;

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check(length(trim(display_name)) between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.rounds
  add column story_summary text not null default '',
  add column objective text not null default '';

alter table public.datasets
  add column description text not null default '',
  add column original_filename text not null default '',
  add column media_type text not null default 'text/csv',
  add column size_bytes bigint check(size_bytes is null or size_bytes between 1 and 104857600),
  add column row_count bigint check(row_count is null or row_count >= 0),
  add column column_count integer check(column_count is null or column_count >= 0);

alter table public.challenges
  add column slug text,
  add column provider text not null default 'Gringotts Investigation Office',
  add column briefing text not null default '',
  add column deliverables jsonb not null default '[]'::jsonb check(jsonb_typeof(deliverables) = 'array'),
  add column evaluation_criteria jsonb not null default '[]'::jsonb check(jsonb_typeof(evaluation_criteria) = 'array');
create unique index challenges_slug_idx on public.challenges(slug) where slug is not null;

create table public.submission_drafts (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id),
  challenge_id uuid not null references public.challenges(id),
  structured_answer jsonb not null default '{}'::jsonb check(jsonb_typeof(structured_answer) = 'object'),
  code text check(length(code) <= 100000),
  revision integer not null default 1 check(revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(team_id, challenge_id), unique(id, team_id)
);
create index submission_drafts_team_idx on public.submission_drafts(team_id, updated_at desc);

create table public.submission_draft_files (
  id uuid primary key default gen_random_uuid(),
  draft_id uuid not null,
  team_id uuid not null,
  storage_path text not null unique,
  original_filename text not null,
  media_type text not null,
  size_bytes bigint not null check(size_bytes between 1 and 10485760),
  sha256 text not null check(sha256 ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  foreign key(draft_id, team_id) references public.submission_drafts(id, team_id) on delete cascade
);
create index submission_draft_files_team_idx on public.submission_draft_files(team_id, draft_id);

create table public.story_event_reads (
  event_id uuid not null references public.story_events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key(event_id, user_id)
);
create index story_event_reads_user_idx on public.story_event_reads(user_id, read_at desc);

alter table public.story_events
  add column speaker text not null default 'Gringotts',
  add column visibility text not null default 'public' check(visibility in ('public','confidential'));

alter table public.submissions add column finalized_at timestamptz;
update public.submissions set finalized_at = submitted_at where finalized_at is null;
alter table public.submissions alter column finalized_at set not null;
alter table public.submission_files add column original_filename text not null default 'evidence-file';

do $$
declare t text;
begin
  foreach t in array array['profiles','submission_drafts','submission_draft_files','story_event_reads'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy staff_read on public.%I for select to authenticated using ((select private.is_staff()))', t);
  end loop;
end;
$$;

create policy own_profile on public.profiles for select to authenticated
  using(user_id = (select auth.uid()) or exists(
    select 1 from public.team_members mine join public.team_members theirs on theirs.team_id = mine.team_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = profiles.user_id
  ));
create policy own_drafts on public.submission_drafts for select to authenticated
  using(private.belongs_to_team(team_id));
create policy own_draft_files on public.submission_draft_files for select to authenticated
  using(private.belongs_to_team(team_id));
create policy own_story_reads on public.story_event_reads for select to authenticated
  using(user_id = (select auth.uid()));

update storage.buckets set allowed_mime_types = array[
  'text/x-python','text/plain','text/csv','application/json','application/x-ipynb+json','application/pdf'
] where id = 'finquest-submissions';

commit;
