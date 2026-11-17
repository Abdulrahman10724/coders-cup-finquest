-- =============================================================================
-- FinQuest load-test teams: login IDs test-team-1 … test-team-60, password test1234
-- Run in the Supabase SQL Editor. Safe to re-run: anything that exists is skipped.
--
-- Creates, for every N in 1..60:
--   auth.users / auth.identities   email+password login, email already confirmed
--   public.teams                   "Test Team N" (active)
--   public.team_members            the user as the team's captain (this is what lets
--                                  the app treat the login as a participant team)
--   public.profiles, team_roster   display name "Test Team N Captain"
--   private.team_login_accounts    login ID "test-team-N", so the team shows in the admin panel
--
-- Teams log in with the login ID (test-team-1) and test1234: the login page turns a login
-- ID into the email test-team-N@teams.finquest.invalid, which is the email created here.
-- The admin panel shows the password only after scripts/set_team_passwords.py has run
-- (the panel keeps an encrypted copy that only the API can write).
-- Remove everything afterwards with load_test_users_delete.sql.
-- =============================================================================
begin;

-- 1. Auth users. The empty strings matter: NULL token columns make Supabase Auth
--    fail at login with "Database error querying schema".
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
  format('test-team-%s@teams.finquest.invalid', n),
  extensions.crypt('test1234', extensions.gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{"load_test":true}'::jsonb,
  now(), now(), '', '', '', ''
from generate_series(1, 60) as n
where not exists (
  select 1 from auth.users u where lower(u.email) = format('test-team-%s@teams.finquest.invalid', n)
);

-- 2. Email identity for each user (required for email/password sign-in).
insert into auth.identities (
  id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at
)
select
  gen_random_uuid(), u.id, u.id::text, 'email',
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true, 'phone_verified', false),
  now(), now(), now()
from generate_series(1, 60) as n
join auth.users u on lower(u.email) = format('test-team-%s@teams.finquest.invalid', n)
where not exists (
  select 1 from auth.identities i where i.user_id = u.id and i.provider = 'email'
);

-- 3. One team per user.
insert into public.teams (name, status)
select format('Test Team %s', n), 'active'
from generate_series(1, 60) as n
where not exists (select 1 from public.teams t where t.name = format('Test Team %s', n));

-- 4. The user is the team's captain.
insert into public.team_members (team_id, user_id, role)
select t.id, u.id, 'captain'
from generate_series(1, 60) as n
join auth.users u on lower(u.email) = format('test-team-%s@teams.finquest.invalid', n)
join public.teams t on t.name = format('Test Team %s', n)
where not exists (select 1 from public.team_members m where m.user_id = u.id);

-- 5. Display names.
insert into public.profiles (user_id, display_name)
select u.id, format('Test Team %s Captain', n)
from generate_series(1, 60) as n
join auth.users u on lower(u.email) = format('test-team-%s@teams.finquest.invalid', n)
on conflict (user_id) do nothing;

insert into public.team_roster (team_id, display_name, designation, contact_email)
select t.id, format('Test Team %s Captain', n), 'captain', format('test-team-%s@teams.finquest.invalid', n)
from generate_series(1, 60) as n
join public.teams t on t.name = format('Test Team %s', n)
where not exists (select 1 from public.team_roster r where r.team_id = t.id);

-- 6. Login record so the team appears in the admin panel.
insert into private.team_login_accounts (team_id, auth_user_id, login_id)
select t.id, u.id, format('test-team-%s', n)
from generate_series(1, 60) as n
join auth.users u on lower(u.email) = format('test-team-%s@teams.finquest.invalid', n)
join public.teams t on t.name = format('Test Team %s', n)
on conflict do nothing;

commit;

-- Check: expect 60 in every column.
select
  (select count(*) from auth.users where email ~ '^test-team-([1-9]|[1-5][0-9]|60)@teams\.finquest\.invalid$') as users,
  (select count(*) from auth.identities i join auth.users u on u.id = i.user_id
     where u.email ~ '^test-team-([1-9]|[1-5][0-9]|60)@teams\.finquest\.invalid$' and i.provider = 'email') as identities,
  (select count(*) from public.teams where name ~ '^Test Team ([1-9]|[1-5][0-9]|60)$') as teams,
  (select count(*) from public.team_members m join auth.users u on u.id = m.user_id
     where u.email ~ '^test-team-([1-9]|[1-5][0-9]|60)@teams\.finquest\.invalid$') as members;
