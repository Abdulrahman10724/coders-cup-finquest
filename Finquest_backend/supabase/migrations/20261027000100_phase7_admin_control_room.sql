-- Phase 7: Headmaster's Control Room. Apply only through an authorized database connection.
begin;

alter table private.organizer_roles drop constraint organizer_roles_role_check;
alter table private.organizer_roles add constraint organizer_roles_role_check
  check (role in ('super_admin','organizer','judge','support'));

create table private.team_login_accounts (
  team_id uuid primary key references public.teams(id),
  auth_user_id uuid not null unique references auth.users(id) on delete restrict,
  login_id text not null unique check (login_id ~ '^[a-z0-9][a-z0-9-]{2,49}$'),
  status text not null default 'active' check (status in ('active','disabled')),
  issued_at timestamptz not null default now(),
  rotated_at timestamptz,
  issued_by uuid references auth.users(id) on delete set null
);
revoke all on private.team_login_accounts from public, anon, authenticated;
grant all on private.team_login_accounts to service_role;

create table public.team_roster (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id),
  display_name text not null check (length(trim(display_name)) between 1 and 100),
  designation text not null default 'member' check (designation in ('captain','member')),
  contact_email text,
  created_at timestamptz not null default now()
);
create index team_roster_team_idx on public.team_roster(team_id);

create table public.competition_schedules (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  total_minutes integer not null default 120 check (total_minutes > 0),
  revision integer not null default 1 check (revision > 0),
  published_at timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'published' or published_at is not null)
);
create unique index one_published_competition_schedule on public.competition_schedules(status)
  where status='published';

create table public.competition_schedule_rounds (
  schedule_id uuid not null references public.competition_schedules(id) on delete cascade,
  round_id uuid not null references public.rounds(id),
  allocated_minutes integer not null check (allocated_minutes > 0),
  primary key(schedule_id, round_id)
);

create table public.round_runtime_controls (
  round_id uuid primary key references public.rounds(id),
  state text not null default 'locked' check (state in ('locked','scheduled','open','paused','closed')),
  scheduled_start timestamptz,
  started_at timestamptz,
  paused_at timestamptz,
  accumulated_pause_seconds bigint not null default 0 check (accumulated_pause_seconds >= 0),
  extension_seconds bigint not null default 0 check (extension_seconds >= 0),
  revision integer not null default 1 check (revision > 0),
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);
insert into public.round_runtime_controls(round_id,state,scheduled_start,started_at,updated_at)
select id,
  case status when 'open' then 'open' when 'closed' then 'closed' else 'locked' end,
  starts_at, case when status='open' then starts_at end, now()
from public.rounds on conflict(round_id) do nothing;

create table public.round_timer_events (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.rounds(id),
  event_type text not null check (event_type in ('scheduled','opened','started','paused','resumed','extended','locked','closed')),
  previous_revision integer not null,
  new_revision integer not null,
  extension_seconds bigint,
  actor_user_id uuid not null references auth.users(id),
  reason text not null check (length(trim(reason)) between 3 and 500),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata)='object'),
  created_at timestamptz not null default now()
);
create index round_timer_events_round_idx on public.round_timer_events(round_id,created_at desc);

create table public.judging_rubrics (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.rounds(id),
  version integer not null check (version > 0),
  title text not null,
  categories jsonb not null check (jsonb_typeof(categories)='array'),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique(round_id,version)
);
create table public.judge_assignments (
  id uuid primary key default gen_random_uuid(),
  judge_user_id uuid not null references auth.users(id),
  team_id uuid not null references public.teams(id),
  round_id uuid not null references public.rounds(id),
  rubric_id uuid not null references public.judging_rubrics(id),
  assigned_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique(judge_user_id,team_id,round_id)
);
create table public.judge_evaluations (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null unique references public.judge_assignments(id),
  scores jsonb not null default '{}'::jsonb check (jsonb_typeof(scores)='object'),
  comments text not null default '',
  status text not null default 'draft' check (status in ('draft','submitted','approved')),
  revision integer not null default 1 check (revision > 0),
  submitted_at timestamptz,
  approved_at timestamptz,
  approved_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);
create table public.results_publications (
  id uuid primary key default gen_random_uuid(),
  snapshot jsonb not null check (jsonb_typeof(snapshot)='array'),
  status text not null default 'preview' check(status in ('preview','published','superseded')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  published_at timestamptz
);

do $$
declare t text;
begin
  foreach t in array array['team_roster','competition_schedules','competition_schedule_rounds',
    'round_runtime_controls','round_timer_events','judging_rubrics','judge_assignments',
    'judge_evaluations','results_publications'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant select on public.%I to authenticated',t);
    execute format('grant all on public.%I to service_role',t);
    execute format('create policy staff_read on public.%I for select to authenticated using ((select private.is_staff()))',t);
  end loop;
end;
$$;
create policy own_roster on public.team_roster for select to authenticated using(private.belongs_to_team(team_id));
create policy participant_runtime on public.round_runtime_controls for select to authenticated using((select private.is_participant()));

create trigger team_roster_immutable_delete before delete on public.team_roster
  for each row execute function private.reject_evidence_change();
create trigger timer_events_immutable before update or delete on public.round_timer_events
  for each row execute function private.reject_evidence_change();

commit;
