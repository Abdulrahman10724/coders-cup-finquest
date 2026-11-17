-- Store server-encrypted team password on private.team_login_accounts so organizers can view/copy credentials in Team Details.
begin;

alter table private.team_login_accounts
  add column if not exists issued_password_enc text;

commit;

