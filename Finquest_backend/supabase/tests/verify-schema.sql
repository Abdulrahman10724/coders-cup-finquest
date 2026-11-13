-- Read-only assertions to run after migration, with an authorized SQL connection.
do $$
declare expected_tables text[] := array['teams','team_members','rounds','datasets','challenges',
  'submissions','submission_files','evaluation_jobs','evaluation_results','judge_reviews',
  'team_decisions','simulation_states','scores','story_events','clues','clue_releases','audit_logs',
  'profiles','submission_drafts','submission_draft_files','story_event_reads',
  'competition_content_versions','financial_scenarios','financial_borrowers',
  'financial_decision_drafts','loan_contracts','loan_contract_lines','round3_financial_baselines',
  'treasury_tool_definitions','treasury_evidence_catalog','treasury_tool_receipts',
  'investigation_notes','treasury_strategies','treasury_hearing_transcripts',
  'treasury_audit_progress','treasury_clue_receipts','round3_crisis_scenarios',
  'round3_game_sessions','round3_financial_states','round3_action_receipts',
  'round3_financial_ledger_entries','round3_chapter_results',
  'round3_liquidation_catalogs','round3_liquidation_assets','round3_team_asset_states',
  'round3_asset_sales','round3_asset_liquidation_evaluations',
  'round3_scoring_config','round3_team_scores','competition_round_scores'];
  t text;
begin
  foreach t in array expected_tables loop
    if not exists(select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = t and c.relrowsecurity) then
      raise exception 'Missing RLS-protected table: %', t;
    end if;
    if has_table_privilege('authenticated', format('public.%I', t), 'INSERT')
       or has_table_privilege('authenticated', format('public.%I', t), 'UPDATE')
       or has_table_privilege('authenticated', format('public.%I', t), 'DELETE') then
      raise exception 'Unexpected browser write privilege: %', t;
    end if;
  end loop;
  if (select count(*) from storage.buckets where id in
    ('finquest-datasets','finquest-submissions','finquest-story','finquest-treasury-records') and public = false) <> 4 then
    raise exception 'Expected four private FinQuest storage buckets';
  end if;
  if has_table_privilege('authenticated', 'private.challenge_secrets', 'SELECT') then
    raise exception 'Participant role can read private answer keys';
  end if;
  if has_table_privilege('authenticated', 'private.competition_content_private', 'SELECT') then
    raise exception 'Participant role can read private versioned content';
  end if;
  if not exists(select 1 from information_schema.columns where table_schema='public'
    and table_name='profiles' and column_name='intro_completed_at') then
    raise exception 'Missing durable participant intro state';
  end if;
  if has_table_privilege('authenticated','public.round3_crisis_scenarios','SELECT') then
    raise exception 'Participant role can bypass Round 3 scenario redaction';
  end if;
  if has_table_privilege('authenticated','public.round3_liquidation_assets','SELECT') then
    raise exception 'Participant role can read hidden asset liquidation reports';
  end if;
  if (select count(*) from pg_trigger where not tgisinternal and tgname in
    ('round3_scenario_immutable','round3_receipt_immutable','round3_ledger_immutable','round3_chapter_result_immutable',
     'round3_asset_sale_immutable','round3_asset_state_no_restore')) <> 6 then
    raise exception 'Missing immutable Round 3 history triggers';
  end if;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['execution_jobs','execution_job_datasets','execution_results','execution_artifacts'] loop
    if not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname=t and c.relrowsecurity) then
      raise exception 'Missing RLS-protected execution table: %',t;
    end if;
    if has_table_privilege('authenticated',format('public.%I',t),'INSERT')
       or has_table_privilege('authenticated',format('public.%I',t),'UPDATE')
       or has_table_privilege('authenticated',format('public.%I',t),'DELETE') then
      raise exception 'Unexpected browser execution write privilege: %',t;
    end if;
  end loop;
  if not exists(select 1 from storage.buckets where id='finquest-execution-artifacts' and public=false) then
    raise exception 'Missing private execution artifact bucket';
  end if;
  if not exists(select 1 from pg_indexes where schemaname='public' and indexname='execution_one_active_team_idx') then
    raise exception 'Missing cross-worker team concurrency constraint';
  end if;
end;
$$;
