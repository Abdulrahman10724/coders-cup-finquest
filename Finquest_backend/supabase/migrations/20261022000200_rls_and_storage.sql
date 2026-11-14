begin;
create function private.is_staff() returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from private.organizer_roles where user_id = (select auth.uid()));
$$;
create function private.belongs_to_team(target uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.team_members m join public.teams t on t.id = m.team_id
    where m.team_id = target and m.user_id = (select auth.uid()) and t.status = 'active');
$$;
create function private.is_participant() returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.team_members m join public.teams t on t.id = m.team_id
    where m.user_id = (select auth.uid()) and t.status = 'active');
$$;
revoke all on function private.is_staff(), private.belongs_to_team(uuid), private.is_participant(),
  private.reject_evidence_change(), private.protect_dataset_identity() from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.is_staff(), private.belongs_to_team(uuid), private.is_participant() to authenticated;
-- Private schema must NOT be added to PostgREST's exposed schemas.
revoke all on private.organizer_roles, private.challenge_secrets from public, anon, authenticated;
grant all on private.organizer_roles, private.challenge_secrets to service_role;
grant usage on schema private to service_role;
alter table private.organizer_roles enable row level security;
alter table private.challenge_secrets enable row level security;

do $$
declare t text;
begin
  foreach t in array array['teams','team_members','rounds','datasets','challenges','submissions',
    'submission_files','evaluation_jobs','evaluation_results','judge_reviews','team_decisions',
    'simulation_states','scores','story_events','clues','clue_releases','audit_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy staff_read on public.%I for select to authenticated using ((select private.is_staff()))', t);
  end loop;
end;
$$;
-- No direct browser mutations. Future API writes must perform JWT/role, deadline,
-- rubric and concurrency checks in a transaction before using server credentials.
create policy own_team on public.teams for select to authenticated using(private.belongs_to_team(id));
create policy own_members on public.team_members for select to authenticated using(private.belongs_to_team(team_id));
create policy participant_rounds on public.rounds for select to authenticated using((select private.is_participant()));
create policy released_datasets on public.datasets for select to authenticated using(
  (select private.is_participant()) and visibility = 'released'
  and exists(select 1 from public.rounds r where r.id = round_id and r.status in ('open','closed'))
);
create policy published_challenges on public.challenges for select to authenticated using(
  (select private.is_participant()) and published_at <= now()
  and exists(select 1 from public.rounds r where r.id = round_id and r.status in ('open','closed'))
);
do $$
declare t text;
begin
  foreach t in array array['submissions','submission_files','team_decisions','simulation_states'] loop
    execute format('create policy team_read on public.%I for select to authenticated using (private.belongs_to_team(team_id))', t);
  end loop;
end;
$$;
-- Evaluation internals remain staff-only. Public feedback will be explicitly projected by the API.
create policy released_scores on public.scores for select to authenticated using(private.belongs_to_team(team_id) and released_at <= now());
create policy released_events on public.story_events for select to authenticated using(
  (select private.is_participant()) and status = 'published' and published_at <= now()
  and (round_id is null or exists(select 1 from public.rounds r where r.id = round_id and r.status in ('open','closed')))
);
create policy own_releases on public.clue_releases for select to authenticated using(private.belongs_to_team(team_id) and released_at <= now());
create policy released_clues on public.clues for select to authenticated using(
  exists(select 1 from public.clue_releases cr where cr.clue_id = clues.id and private.belongs_to_team(cr.team_id) and cr.released_at <= now())
);

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types) values
 ('finquest-datasets','finquest-datasets',false,104857600,array['text/csv','application/json','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']),
 ('finquest-submissions','finquest-submissions',false,10485760,array['text/x-python','text/plain','text/csv','application/json','application/pdf']),
 ('finquest-story','finquest-story',false,10485760,array['image/webp','image/png','image/jpeg'])
on conflict(id) do nothing;
-- No upload, overwrite or delete policy. Future validated server uploads only.
create policy finquest_dataset_read on storage.objects for select to authenticated using(
  bucket_id = 'finquest-datasets' and exists(select 1 from public.datasets d where d.storage_path = storage.objects.name)
);
create policy finquest_submission_read on storage.objects for select to authenticated using(
  bucket_id = 'finquest-submissions' and exists(select 1 from public.submission_files f where f.storage_path = storage.objects.name)
);
create policy finquest_story_staff_read on storage.objects for select to authenticated using(
  bucket_id = 'finquest-story' and (select private.is_staff())
);
commit;
