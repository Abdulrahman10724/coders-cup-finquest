begin;

create table public.execution_jobs (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id),
  user_id uuid not null references auth.users(id),
  challenge_id uuid not null references public.challenges(id),
  round_id uuid not null references public.rounds(id),
  language text not null default 'python' check(language = 'python'),
  source_code text not null check(octet_length(source_code) between 1 and 65536),
  status text not null default 'queued' check(status in (
    'queued','preparing','running','succeeded','failed','timed_out','cancelled','infrastructure_error'
  )),
  runtime_identifier text not null,
  error_category text check(error_category is null or error_category in (
    'syntax_error','runtime_error','output_limit','timeout','out_of_memory','cancelled',
    'dataset_preparation','sandbox_unavailable','sandbox_startup','persistence_error','worker_interrupted'
  )),
  worker_id text,
  claim_token uuid,
  attempt_count smallint not null default 0 check(attempt_count between 0 and 1),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  heartbeat_at timestamptz,
  lease_expires_at timestamptz,
  cancel_requested_at timestamptz,
  updated_at timestamptz not null default now(),
  check((status in ('succeeded','failed','timed_out','cancelled','infrastructure_error')) = (finished_at is not null)),
  check(status not in ('preparing','running') or (worker_id is not null and claim_token is not null and lease_expires_at is not null))
);

create unique index execution_one_active_team_idx on public.execution_jobs(team_id)
  where status in ('queued','preparing','running');
create index execution_queue_idx on public.execution_jobs(created_at,id) where status='queued';
create index execution_team_history_idx on public.execution_jobs(team_id,created_at desc,id desc);
create index execution_lease_idx on public.execution_jobs(lease_expires_at)
  where status in ('preparing','running');

create table public.execution_job_datasets (
  execution_id uuid not null references public.execution_jobs(id) on delete cascade,
  dataset_id uuid not null references public.datasets(id),
  storage_path text not null,
  alias text not null check(alias ~ '^dataset_[1-9][0-9]*\.(csv|json|xlsx)$'),
  expected_sha256 text check(expected_sha256 is null or expected_sha256 ~ '^[a-f0-9]{64}$'),
  expected_size_bytes bigint check(expected_size_bytes is null or expected_size_bytes between 1 and 104857600),
  primary key(execution_id,dataset_id),
  unique(execution_id,alias)
);

create table public.execution_results (
  execution_id uuid primary key references public.execution_jobs(id) on delete cascade,
  stdout text not null default '',
  stderr text not null default '',
  exit_code integer,
  duration_ms integer not null check(duration_ms >= 0),
  runtime_identifier text not null,
  output_truncated boolean not null default false,
  resource_usage jsonb not null default '{}'::jsonb check(jsonb_typeof(resource_usage)='object'),
  created_at timestamptz not null default now()
);

create table public.execution_artifacts (
  id uuid primary key default gen_random_uuid(),
  execution_id uuid not null references public.execution_jobs(id) on delete cascade,
  team_id uuid not null references public.teams(id),
  filename text not null check(filename ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$'),
  storage_path text not null unique,
  media_type text not null check(media_type in ('text/csv','application/json','text/plain')),
  size_bytes bigint not null check(size_bytes between 1 and 10485760),
  sha256 text not null check(sha256 ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  unique(execution_id,filename)
);
create index execution_artifacts_job_idx on public.execution_artifacts(execution_id);

create table private.execution_workers (
  worker_id text primary key,
  runtime_identifier text not null,
  status text not null check(status in ('ready','busy','unavailable','stopping')),
  current_execution_id uuid references public.execution_jobs(id) on delete set null,
  diagnostic text,
  last_seen_at timestamptz not null default now()
);

create function private.enforce_execution_job_transition() returns trigger
language plpgsql set search_path='' as $$
begin
  if old.status in ('succeeded','failed','timed_out','cancelled','infrastructure_error') then
    raise exception 'Terminal execution jobs are immutable';
  end if;
  if old.status <> new.status and not (
    (old.status='queued' and new.status in ('preparing','cancelled')) or
    (old.status='preparing' and new.status in ('running','cancelled','infrastructure_error')) or
    (old.status='running' and new.status in ('succeeded','failed','timed_out','cancelled','infrastructure_error'))
  ) then
    raise exception 'Invalid execution state transition: % to %', old.status, new.status;
  end if;
  new.updated_at=now();
  return new;
end;
$$;
create trigger execution_job_transition before update on public.execution_jobs
  for each row execute function private.enforce_execution_job_transition();

create function private.reject_execution_evidence_change() returns trigger
language plpgsql set search_path='' as $$
begin
  raise exception 'Execution results and artifacts are immutable';
end;
$$;
create trigger execution_results_immutable before update or delete on public.execution_results
  for each row execute function private.reject_execution_evidence_change();
create trigger execution_artifacts_immutable before update or delete on public.execution_artifacts
  for each row execute function private.reject_execution_evidence_change();
create trigger execution_datasets_immutable before update or delete on public.execution_job_datasets
  for each row execute function private.reject_execution_evidence_change();

do $$
declare t text;
begin
  foreach t in array array['execution_jobs','execution_job_datasets','execution_results','execution_artifacts'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant select on public.%I to authenticated',t);
    execute format('grant all on public.%I to service_role',t);
    execute format('create policy staff_read on public.%I for select to authenticated using ((select private.is_staff()))',t);
  end loop;
end;
$$;
create policy own_execution_jobs on public.execution_jobs for select to authenticated
  using(private.belongs_to_team(team_id));
create policy own_execution_datasets on public.execution_job_datasets for select to authenticated
  using(exists(select 1 from public.execution_jobs j where j.id=execution_id and private.belongs_to_team(j.team_id)));
create policy own_execution_results on public.execution_results for select to authenticated
  using(exists(select 1 from public.execution_jobs j where j.id=execution_id and private.belongs_to_team(j.team_id)));
create policy own_execution_artifacts on public.execution_artifacts for select to authenticated
  using(private.belongs_to_team(team_id));

revoke all on private.execution_workers from public,anon,authenticated;
grant all on private.execution_workers to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
  ('finquest-execution-artifacts','finquest-execution-artifacts',false,10485760,
   array['text/csv','application/json','text/plain'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,
  allowed_mime_types=excluded.allowed_mime_types;

commit;
