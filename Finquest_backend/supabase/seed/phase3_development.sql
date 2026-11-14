-- Development-only participant content. No auth users or answer keys are created.
begin;

insert into public.teams(id, name) values
  ('10000000-0000-0000-0000-000000000001','Aurum Analysts'),
  ('10000000-0000-0000-0000-000000000002','Archived Fixture Unit')
on conflict(id) do update set name = excluded.name;

insert into public.rounds(id, slug, title, sequence, status, starts_at, ends_at, story_summary, objective) values
  ('20000000-0000-4000-8000-000000000001','cursed-ledger','The Cursed Ledger',1,'open','2026-10-01T09:00:00Z','2026-11-15T18:00:00Z','Hermione has isolated a corrupted ledger whose balances conceal a suspicious transfer pattern.','Clean the supplied ledger, document anomalies and support every finding with evidence.'),
  ('20000000-0000-4000-8000-000000000002','dark-lords-treasury','The Dark Lord''s Treasury',2,'locked',null,null,'A restricted lending dossier awaits the conclusion of the ledger investigation.','Allocate scarce capital using transparent credit-risk reasoning.'),
  ('20000000-0000-4000-8000-000000000003','siege-of-gringotts','The Siege of Gringotts',3,'locked',null,null,'Emergency protocols remain sealed beneath the bank.','Protect liquidity and restore confidence under crisis constraints.')
on conflict(id) do update set title=excluded.title, status=excluded.status, starts_at=excluded.starts_at,
  ends_at=excluded.ends_at, story_summary=excluded.story_summary, objective=excluded.objective;

insert into public.datasets(id,name,round_id,storage_path,version,visibility,description,original_filename,media_type,size_bytes,row_count,column_count,sha256) values
  ('30000000-0000-0000-0000-000000000001','Corrupted transaction ledger','20000000-0000-4000-8000-000000000001','round-1/gringotts-transactions.csv',1,'released','A compact development ledger containing missing values, duplicates and suspicious transfers.','gringotts-transactions.csv','text/csv',840,12,7,'2254010f87bf27bfd897c8a905fd67f30b79d3e3c620843c3cf8bbf24174f827')
on conflict(id) do update set visibility=excluded.visibility, description=excluded.description,
  original_filename=excluded.original_filename, media_type=excluded.media_type, size_bytes=excluded.size_bytes,
  row_count=excluded.row_count, column_count=excluded.column_count, sha256=excluded.sha256;

insert into public.challenges(id,round_id,slug,title,description,dataset_id,published_at,provider,briefing,deliverables,evaluation_criteria,configuration) values
  ('40000000-0000-0000-0000-000000000001','20000000-0000-4000-8000-000000000001','ledger-integrity-review','Ledger Integrity Review','Identify data-quality failures and suspicious transaction patterns without altering the original evidence.','30000000-0000-0000-0000-000000000001','2026-10-01T09:00:00Z','Hermione Granger — Special Investigations','Several totals no longer reconcile. Establish a defensible cleaned record set, then cite the transaction references that warrant escalation.',
   '["Structured anomaly summary","Evidence references","Optional Python or notebook analysis","Short investigation rationale"]'::jsonb,
   '["Data-cleaning accuracy","Traceable evidence","Financial reasoning","Clarity and reproducibility"]'::jsonb,
   '{"answer_schema":{"anomaly_count":"integer","evidence_references":"string[]","summary":"string"},"accepted_files":[".py",".ipynb",".csv",".pdf"]}'::jsonb)
on conflict(id) do update set published_at=excluded.published_at, description=excluded.description,
  briefing=excluded.briefing, deliverables=excluded.deliverables, evaluation_criteria=excluded.evaluation_criteria,
  configuration=excluded.configuration;

-- A fixture owned by a separate demo team keeps the Aurum participant workflow empty and editable.
insert into public.submissions(id,team_id,challenge_id,submission_type,structured_answer,version,idempotency_key,status,submitted_at,finalized_at) values
  ('60000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000001','structured','{"summary":"Development fixture only; no judging answer is included."}'::jsonb,1,'60000000-0000-0000-0000-000000000002','submitted','2026-10-03T10:00:00Z','2026-10-03T10:00:00Z')
on conflict(id) do update set structured_answer=excluded.structured_answer;

insert into public.story_events(id,round_id,event_type,title,content,status,published_at,speaker,visibility) values
  ('50000000-0000-0000-0000-000000000001','20000000-0000-4000-8000-000000000001','announcement','The ledger is released','The original ledger is now available. Preserve it unchanged and record every transformation you make.','published','2026-10-01T09:00:00Z','Hermione','public'),
  ('50000000-0000-0000-0000-000000000002','20000000-0000-4000-8000-000000000001','warning','A pattern beneath the totals','Do not assume that every repeated transaction is accidental. Trace the parties and timing before drawing a conclusion.','published','2026-10-02T12:00:00Z','Snape','confidential'),
  ('50000000-0000-0000-0000-000000000003',null,'announcement','Authority granted','Your team is authorized to investigate the released records. Findings must remain within your unit until officially submitted.','published','2026-10-01T08:45:00Z','Dumbledore','public')
on conflict(id) do update set content=excluded.content, status=excluded.status, published_at=excluded.published_at,
  speaker=excluded.speaker, visibility=excluded.visibility;

commit;
