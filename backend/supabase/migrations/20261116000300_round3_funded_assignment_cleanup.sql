-- Heal Round 3 borrower unlock eligibility.
-- Assignments must reflect positively funded APPROVED Round 2 contract lines only.
-- Does NOT delete sessions, messages, agreements, scores, or financial ledger rows.

begin;

-- Teams with a finalized contract: keep only APPROVED + approved_amount > 0 mappings.
with latest_contract as (
  select distinct on (team_id) id as contract_id, team_id
  from public.loan_contracts
  order by team_id, finalized_at desc
),
funded as (
  select
    lc.team_id,
    case fb.borrower_key
      when 'elara' then 'elara-vance'
      when 'rowan' then 'rowan-thorne'
      when 'mira' then 'mira-selwyn'
      when 'cassian' then 'cassian-vane'
      when 'lyra' then 'lyra-pendelton'
      when 'dorian' then 'dorian-blackwood'
      else null
    end as borrower_id
  from latest_contract lc
  join public.loan_contract_lines l on l.contract_id = lc.contract_id
  join public.financial_borrowers fb
    on fb.id = l.borrower_id and fb.scenario_id = l.scenario_id
  where upper(coalesce(l.decision, '')) = 'APPROVED'
    and coalesce(l.approved_amount, 0) > 0
)
delete from public.round3_borrower_assignments a
where exists (select 1 from latest_contract lc where lc.team_id = a.team_id)
  and not exists (
    select 1 from funded f
    where f.team_id = a.team_id and f.borrower_id = a.borrower_id
  );

-- Teams without any finalized contract: seed must not unlock the full catalog.
delete from public.round3_borrower_assignments a
where not exists (
  select 1 from public.loan_contracts c where c.team_id = a.team_id
);

-- Drop stale Round-2 import overrides for borrowers that are no longer assigned.
delete from public.round3_team_loan_overrides o
where o.source = 'round2_import'
  and not exists (
    select 1
    from public.round3_borrower_assignments a
    where a.team_id = o.team_id and a.borrower_id = o.borrower_id
  );

commit;
