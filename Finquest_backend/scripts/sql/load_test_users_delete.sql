-- =============================================================================
-- Remove the FinQuest load-test users (test-team-N@teams.finquest.invalid, or the older
-- teamN@test.com emails), their
-- "Test Team N" teams and everything those teams created while testing
-- (drafts, submissions, Round 2 contracts, Round 3 sessions, scores, …).
-- Run in the Supabase SQL Editor. Safe to re-run. Touches nothing else.
--
-- Like the admin panel's "delete team", it switches off triggers and foreign-key
-- checks for this transaction only (several tables refuse deletes through triggers).
-- Files those teams uploaded to Storage are not deleted by this script.
-- =============================================================================
begin;

create temporary table lt_users on commit drop as
  select id from auth.users
  where email ~ '^team([1-9]|[1-5][0-9]|60)@test\.com$'
     or email ~ '^test-team-([1-9]|[1-5][0-9]|60)@teams\.finquest\.invalid$';

create temporary table lt_teams on commit drop as
  select team_id as id from public.team_members where user_id in (select id from lt_users)
  union
  select team_id from private.team_login_accounts where auth_user_id in (select id from lt_users)
  union
  select id from public.teams where name ~ '^Test Team ([1-9]|[1-5][0-9]|60)$';

set local session_replication_role = replica;

-- 1. Rows that belong to a team only through a parent row (they have no team_id).
do $$
declare
  child record;
begin
  for child in
    select * from (values
      ('round3_borrower_messages','session_id','round3_borrower_sessions'),
      ('round3_borrower_negotiation_turns','session_id','round3_borrower_sessions'),
      ('round3_borrower_offers','session_id','round3_borrower_sessions'),
      ('round3_borrower_counteroffers','session_id','round3_borrower_sessions'),
      ('round3_borrower_decisions','session_id','round3_borrower_sessions'),
      ('round3_borrower_agreements','session_id','round3_borrower_sessions'),
      ('round3_borrower_scheduled_payments','session_id','round3_borrower_sessions'),
      ('round3_borrower_scores','session_id','round3_borrower_sessions'),
      ('round3_borrower_questions','session_id','round3_borrower_sessions'),
      ('evaluation_jobs','submission_id','submissions'),
      ('evaluation_results','submission_id','submissions'),
      ('submission_files','submission_id','submissions'),
      ('submission_draft_files','draft_id','submission_drafts'),
      ('execution_results','execution_id','execution_jobs'),
      ('execution_job_datasets','execution_id','execution_jobs'),
      ('loan_contract_lines','contract_id','loan_contracts')
    ) as t(child_table, fk_column, parent_table)
  loop
    if to_regclass('public.' || child.child_table) is not null
       and to_regclass('public.' || child.parent_table) is not null then
      execute format(
        'delete from public.%I where %I in (select id from public.%I where team_id in (select id from lt_teams))',
        child.child_table, child.fk_column, child.parent_table);
    end if;
  end loop;
end $$;

-- 2. Every table with a team_id column (covers tables added later too).
do $$
declare
  tbl record;
begin
  for tbl in
    select c.table_schema, c.table_name
    from information_schema.columns c
    join information_schema.tables t
      on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
    where c.column_name = 'team_id' and c.table_schema in ('public', 'private')
  loop
    execute format('delete from %I.%I where team_id in (select id from lt_teams)', tbl.table_schema, tbl.table_name);
  end loop;
end $$;

delete from public.teams where id in (select id from lt_teams);

-- 3. Other references to these users in app tables: cleared when optional, else removed.
do $$
declare
  ref record;
begin
  for ref in
    select n.nspname as schema_name, cl.relname as table_name, a.attname as column_name, a.attnotnull as required
    from pg_constraint con
    join pg_class cl on cl.oid = con.conrelid
    join pg_namespace n on n.oid = cl.relnamespace
    join pg_attribute a on a.attrelid = con.conrelid and a.attnum = con.conkey[1]
    where con.contype = 'f' and con.confrelid = 'auth.users'::regclass
      and array_length(con.conkey, 1) = 1 and n.nspname in ('public', 'private')
  loop
    if ref.required then
      execute format('delete from %I.%I where %I in (select id from lt_users)', ref.schema_name, ref.table_name, ref.column_name);
    else
      execute format('update %I.%I set %I = null where %I in (select id from lt_users)',
                     ref.schema_name, ref.table_name, ref.column_name, ref.column_name);
    end if;
  end loop;
end $$;

-- 4. The users themselves, with normal rules again so Supabase Auth's own
--    cascades remove their identities, sessions and refresh tokens.
set local session_replication_role = origin;
delete from auth.users where id in (select id from lt_users);

commit;

-- Check: expect 0 and 0.
select
  (select count(*) from auth.users where email ~ '^team([1-9]|[1-5][0-9]|60)@test\.com$'
     or email ~ '^test-team-([1-9]|[1-5][0-9]|60)@teams\.finquest\.invalid$') as users_left,
  (select count(*) from public.teams where name ~ '^Test Team ([1-9]|[1-5][0-9]|60)$') as teams_left;
