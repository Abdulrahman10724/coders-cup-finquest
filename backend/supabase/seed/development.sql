-- DEVELOPMENT ONLY. No auth users, organizer credentials or final challenge data.
begin;
insert into public.teams(id, name) values
 ('10000000-0000-4000-8000-000000000001','DEMO — Team Phoenix'),
 ('10000000-0000-4000-8000-000000000002','DEMO — Team Dragon')
on conflict(id) do nothing;
insert into public.rounds(id, slug, title, sequence) values
 ('20000000-0000-4000-8000-000000000001','cursed-ledger','The Cursed Ledger',1),
 ('20000000-0000-4000-8000-000000000002','dark-lords-treasury','The Dark Lord''s Treasury',2),
 ('20000000-0000-4000-8000-000000000003','siege-of-gringotts','The Siege of Gringotts',3)
on conflict(id) do nothing;
commit;
