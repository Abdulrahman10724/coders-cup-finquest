-- Allow underscores and hyphens in team login IDs
begin;

alter table private.team_login_accounts drop constraint if exists team_login_accounts_login_id_check;
alter table private.team_login_accounts add constraint team_login_accounts_login_id_check
  check (login_id ~ '^[a-z0-9][a-z0-9_-]{1,49}$');

commit;

