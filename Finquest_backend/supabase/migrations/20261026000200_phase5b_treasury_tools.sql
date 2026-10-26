-- Phase 5B: versioned Round 2 investigation tools and team-private workspaces.
begin;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('finquest-treasury-records','finquest-treasury-records',false,10485760,
       array['text/csv','application/pdf','text/plain'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,
  allowed_mime_types=excluded.allowed_mime_types;

alter table public.competition_content_versions drop constraint competition_content_versions_content_type_check;
alter table public.competition_content_versions add constraint competition_content_versions_content_type_check
  check(content_type in ('round','question','dataset','scenario','treasury_toolset'));

create table public.treasury_tool_definitions (
  id uuid primary key,
  content_version_id uuid not null references public.competition_content_versions(id),
  scenario_id uuid not null references public.financial_scenarios(id),
  tool_key text not null,
  title text not null,
  interaction_type text not null,
  description text not null,
  icon_key text not null,
  capabilities jsonb not null default '[]'::jsonb check(jsonb_typeof(capabilities)='array'),
  available_actions jsonb not null default '[]'::jsonb check(jsonb_typeof(available_actions)='array'),
  access_policy jsonb not null default '{"type":"round_open"}'::jsonb check(jsonb_typeof(access_policy)='object'),
  configuration jsonb not null check(jsonb_typeof(configuration)='object'),
  sort_order integer not null default 0,
  unique(content_version_id,tool_key), unique(id,scenario_id)
);

create table public.treasury_evidence_catalog (
  id uuid primary key,
  content_version_id uuid not null references public.competition_content_versions(id),
  scenario_id uuid not null references public.financial_scenarios(id),
  tool_id uuid not null,
  evidence_key text not null,
  evidence_type text not null,
  subject_key text,
  title text not null,
  provenance text not null,
  verification_status text not null check(verification_status in ('official','verified','unverified','participant_authored')),
  release_policy jsonb not null default '{"type":"round_open"}'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  foreign key(tool_id,scenario_id) references public.treasury_tool_definitions(id,scenario_id),
  unique(content_version_id,evidence_key)
);

create table public.treasury_tool_receipts (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id),
  scenario_id uuid not null references public.financial_scenarios(id),
  tool_id uuid not null,
  subject_key text not null default '',
  action text not null,
  actor_user_id uuid not null,
  created_at timestamptz not null default now(),
  foreign key(tool_id,scenario_id) references public.treasury_tool_definitions(id,scenario_id),
  unique(team_id,tool_id,subject_key,action)
);

create table public.investigation_notes (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id),
  scenario_id uuid not null references public.financial_scenarios(id),
  content_version_id uuid not null references public.competition_content_versions(id),
  tool_key text not null,
  subject_key text,
  observation text not null check(length(observation) between 1 and 10000),
  evidence_references jsonb not null default '[]'::jsonb check(jsonb_typeof(evidence_references)='array'),
  author_user_id uuid not null,
  revision integer not null default 1 check(revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index investigation_notes_team_filter_idx on public.investigation_notes(team_id,scenario_id,tool_key,subject_key,updated_at desc);

create table public.treasury_strategies (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id),
  scenario_id uuid not null references public.financial_scenarios(id),
  content_version_id uuid not null references public.competition_content_versions(id),
  name text not null check(length(trim(name)) between 1 and 100),
  allocations jsonb not null default '{}'::jsonb check(jsonb_typeof(allocations)='object'),
  assumptions jsonb not null default '{}'::jsonb check(jsonb_typeof(assumptions)='object'),
  revision integer not null default 1 check(revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(team_id,scenario_id,name)
);
create index treasury_strategies_team_idx on public.treasury_strategies(team_id,scenario_id,updated_at desc);

create table public.treasury_hearing_transcripts (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id),
  scenario_id uuid not null references public.financial_scenarios(id),
  content_version_id uuid not null references public.competition_content_versions(id),
  question_key text not null,
  borrower_key text not null,
  response_snapshot jsonb not null check(jsonb_typeof(response_snapshot)='object'),
  evidence_references jsonb not null default '[]'::jsonb,
  idempotency_key uuid not null,
  asked_by uuid not null,
  asked_at timestamptz not null default now(),
  unique(team_id,scenario_id,question_key), unique(team_id,idempotency_key)
);

create table public.treasury_audit_progress (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id),
  scenario_id uuid not null references public.financial_scenarios(id),
  content_version_id uuid not null references public.competition_content_versions(id),
  checklist_item_key text not null,
  response text not null check(response in ('unreviewed','confirmed','concern','not_applicable')),
  finding text not null default '' check(length(finding)<=5000),
  evidence_references jsonb not null default '[]'::jsonb,
  revision integer not null default 1 check(revision > 0),
  updated_by uuid not null,
  updated_at timestamptz not null default now(),
  unique(team_id,scenario_id,checklist_item_key)
);

create table public.treasury_clue_receipts (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id),
  scenario_id uuid not null references public.financial_scenarios(id),
  content_version_id uuid not null references public.competition_content_versions(id),
  clue_key text not null,
  idempotency_key uuid not null,
  read_by uuid not null,
  read_at timestamptz not null default now(),
  unique(team_id,scenario_id,clue_key), unique(team_id,idempotency_key)
);

alter table public.treasury_tool_definitions enable row level security;
alter table public.treasury_evidence_catalog enable row level security;
alter table public.treasury_tool_receipts enable row level security;
alter table public.investigation_notes enable row level security;
alter table public.treasury_strategies enable row level security;
alter table public.treasury_hearing_transcripts enable row level security;
alter table public.treasury_audit_progress enable row level security;
alter table public.treasury_clue_receipts enable row level security;

revoke all on public.treasury_tool_definitions,public.treasury_evidence_catalog,
  public.treasury_tool_receipts,public.investigation_notes,public.treasury_strategies,
  public.treasury_hearing_transcripts,public.treasury_audit_progress,public.treasury_clue_receipts
  from anon,authenticated;
grant select on public.treasury_tool_receipts,public.investigation_notes,public.treasury_strategies,
  public.treasury_hearing_transcripts,public.treasury_audit_progress,public.treasury_clue_receipts
  to authenticated;

create policy own_treasury_receipts on public.treasury_tool_receipts for select to authenticated using(private.belongs_to_team(team_id));
create policy own_investigation_notes on public.investigation_notes for select to authenticated using(private.belongs_to_team(team_id));
create policy own_treasury_strategies on public.treasury_strategies for select to authenticated using(private.belongs_to_team(team_id));
create policy own_hearing_transcripts on public.treasury_hearing_transcripts for select to authenticated using(private.belongs_to_team(team_id));
create policy own_audit_progress on public.treasury_audit_progress for select to authenticated using(private.belongs_to_team(team_id));
create policy own_clue_receipts on public.treasury_clue_receipts for select to authenticated using(private.belongs_to_team(team_id));

commit;
