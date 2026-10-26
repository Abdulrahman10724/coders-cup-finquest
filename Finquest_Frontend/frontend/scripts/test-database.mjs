// Embedded PostgreSQL tests. Supabase auth/storage integration still needs a real instance.
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const db = new PGlite();
const sql = async (path) => readFile(new URL(`../../../Finquest_backend/supabase/${path}`, import.meta.url), "utf8");
const alice = "30000000-0000-4000-8000-000000000001";
const bob = "30000000-0000-4000-8000-000000000002";
const staff = "30000000-0000-4000-8000-000000000003";
const teamA = "10000000-0000-4000-8000-000000000001";
const teamB = "10000000-0000-4000-8000-000000000002";
const round = "20000000-0000-4000-8000-000000000001";
let passed = 0;
async function check(name, run) { await run(); passed++; console.log(`PASS ${name}`); }
async function asUser(user, run) {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
  await db.exec("set role authenticated");
  try { await run(); } finally { await db.exec("reset role"); }
}
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;
    grant usage on schema auth, storage to authenticated;
    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text);
    alter table storage.objects enable row level security;
    grant select on storage.objects to authenticated;
  `);
  await check("all migrations apply to PostgreSQL", async () => {
    await db.exec(await sql("migrations/20261022000100_initial_schema.sql"));
    await db.exec(await sql("migrations/20261022000200_rls_and_storage.sql"));
    await db.exec(await sql("migrations/20261022000300_phase3_competition.sql"));
    await db.exec(await sql("migrations/20261024000100_participant_intro.sql"));
    await db.exec(await sql("migrations/20261025000100_execution_engine.sql"));
    await db.exec(await sql("migrations/20261026000100_phase5a_content_finance.sql"));
    await db.exec(await sql("migrations/20261026000200_phase5b_treasury_tools.sql"));
  });
  await check("schema security assertions pass", async () => db.exec(await sql("tests/verify-schema.sql")));
  await check("development seed is repeatable", async () => {
    await db.exec(await sql("seed/development.sql")); await db.exec(await sql("seed/development.sql"));
    await db.exec(await sql("seed/phase3_development.sql")); await db.exec(await sql("seed/phase3_development.sql"));
    assert.equal((await db.query("select count(*)::int as n from public.teams")).rows[0].n, 4);
  });
  await db.query("insert into auth.users(id) values ($1),($2),($3)", [alice,bob,staff]);
  await db.query("insert into public.team_members(team_id,user_id) values ($1,$2),($3,$4)", [teamA,alice,teamB,bob]);
  await db.query("insert into private.organizer_roles(user_id,role) values ($1,'organizer')", [staff]);
  await db.query("update public.rounds set status='open' where id=$1", [round]);
  await db.query("insert into public.datasets(name,round_id,storage_path,visibility) values ('Released',$1,'released.csv','released'),('Secret',$1,'secret.csv','private')", [round]);
  await db.exec("insert into storage.objects(bucket_id,name) values ('finquest-datasets','released.csv'),('finquest-datasets','secret.csv')");
  const challenge = (await db.query("insert into public.challenges(round_id,title,description,published_at) values ($1,'Demo','Demo',now()) returning id", [round])).rows[0].id;
  await db.query("insert into private.challenge_secrets(challenge_id,answer_key) values ($1,'{\"answer\":42}')", [challenge]);
  for (const team of [teamA,teamB]) {
    await db.query("insert into public.submissions(team_id,challenge_id,submission_type,version,idempotency_key,finalized_at) values ($1,$2,'structured',1,gen_random_uuid(),now())", [team,challenge]);
    await db.query("insert into public.simulation_states(team_id,round_id,financial_state) values ($1,$2,'{}')", [team,round]);
  }
  await db.query("insert into public.story_events(round_id,event_type,title,content,status,published_at) values ($1,'warning','Released','Hello','published',now()),($1,'clue','Secret','Hidden','draft',null)", [round]);
  await check("two participants see only their own team, submissions and state", async () => {
    for (const [user, team] of [[alice,teamA],[bob,teamB]]) await asUser(user, async () => {
      assert.deepEqual((await db.query("select id from public.teams")).rows, [{ id: team }]);
      const submissions = (await db.query("select team_id from public.submissions")).rows;
      assert.ok(submissions.length >= 1);
      assert.ok(submissions.every(({ team_id }) => team_id === team));
      assert.deepEqual((await db.query("select team_id from public.simulation_states")).rows, [{ team_id: team }]);
    });
  });
  await check("unreleased datasets, storage objects and story events remain hidden", () => asUser(alice, async () => {
    const datasets = (await db.query("select name from public.datasets")).rows.map(({ name }) => name);
    assert.ok(datasets.includes("Corrupted transaction ledger"));
    assert.ok(datasets.includes("Released"));
    assert.ok(!datasets.includes("Secret"));
    assert.deepEqual((await db.query("select name from storage.objects")).rows, [{ name:"released.csv" }]);
    const events = (await db.query("select title from public.story_events")).rows.map(({ title }) => title);
    assert.ok(events.includes("The ledger is released"));
    assert.ok(events.includes("Released"));
    assert.ok(!events.includes("Secret"));
  }));
  await check("participants cannot read answer keys or write roles/submissions", () => asUser(alice, async () => {
    await assert.rejects(db.query("select * from private.challenge_secrets"), /permission denied/);
    await assert.rejects(db.query("insert into private.organizer_roles(user_id,role) values ($1,'organizer')", [alice]), /permission denied/);
    await assert.rejects(db.query("update public.submissions set structured_answer='{}'"), /permission denied/);
  }));
  await check("staff can review both teams without exposing secrets to participants", () => asUser(staff, async () => {
    assert.equal((await db.query("select count(*)::int as n from public.submissions")).rows[0].n,3);
    assert.equal((await db.query("select count(*)::int as n from public.datasets")).rows[0].n,3);
  }));
  await check("duplicate official versions and invalid deadlines are rejected", async () => {
    await assert.rejects(db.query("insert into public.submissions(team_id,challenge_id,submission_type,version,idempotency_key,finalized_at) values ($1,$2,'structured',1,gen_random_uuid(),now())",[teamA,challenge]), /unique constraint/);
    await assert.rejects(db.query("update public.rounds set starts_at='2026-10-22T12:00:00Z',ends_at='2026-10-22T11:00:00Z' where id=$1",[round]), /check constraint/);
  });
  await check("original dataset paths cannot be replaced", async () => {
    await assert.rejects(db.exec("update public.datasets set storage_path='replaced.csv' where name='Released'"), /new dataset version/);
  });
  await check("suspended teams lose access", async () => {
    await db.query("update public.teams set status='suspended' where id=$1",[teamA]);
    await asUser(alice, async () => assert.equal((await db.query("select count(*)::int as n from public.submissions")).rows[0].n,0));
  });
  await check("execution queue enforces one active job per team", async () => {
    await db.query("update public.teams set status='active' where id=$1",[teamA]);
    const job = (await db.query(`insert into public.execution_jobs
      (team_id,user_id,challenge_id,round_id,source_code,runtime_identifier)
      values($1,$2,$3,$4,'print(1)','test-runtime') returning id`,[teamA,alice,challenge,round])).rows[0].id;
    await assert.rejects(db.query(`insert into public.execution_jobs
      (team_id,user_id,challenge_id,round_id,source_code,runtime_identifier)
      values($1,$2,$3,$4,'print(2)','test-runtime')`,[teamA,alice,challenge,round]), /unique constraint/);
    await db.query("update public.execution_jobs set status='cancelled',finished_at=now(),error_category='cancelled' where id=$1",[job]);
  });
  await check("execution state and terminal results are immutable", async () => {
    const job = (await db.query(`insert into public.execution_jobs
      (team_id,user_id,challenge_id,round_id,source_code,runtime_identifier)
      values($1,$2,$3,$4,'print(3)','test-runtime') returning id`,[teamA,alice,challenge,round])).rows[0].id;
    await assert.rejects(db.query("update public.execution_jobs set status='succeeded',finished_at=now() where id=$1",[job]), /Invalid execution state transition/);
    await db.query("update public.execution_jobs set status='cancelled',finished_at=now(),error_category='cancelled' where id=$1",[job]);
    await assert.rejects(db.query("update public.execution_jobs set error_category=null where id=$1",[job]), /Terminal execution jobs are immutable/);
    await db.query(`insert into public.execution_results(execution_id,duration_ms,runtime_identifier)
      values($1,0,'test-runtime')`,[job]);
    await assert.rejects(db.query("update public.execution_results set stdout='changed' where execution_id=$1",[job]), /immutable/);
    await assert.rejects(db.query(`insert into public.execution_results(execution_id,duration_ms,runtime_identifier)
      values($1,0,'test-runtime')`,[job]), /unique constraint/);
  });
  await check("execution records are isolated by team RLS", async () => {
    const bobJob = (await db.query(`insert into public.execution_jobs
      (team_id,user_id,challenge_id,round_id,source_code,runtime_identifier,status,finished_at,error_category)
      values($1,$2,$3,$4,'print(4)','test-runtime','cancelled',now(),'cancelled') returning id`,[teamB,bob,challenge,round])).rows[0].id;
    await asUser(alice, async () => assert.equal((await db.query("select count(*)::int n from public.execution_jobs where id=$1",[bobJob])).rows[0].n,0));
    await asUser(bob, async () => assert.equal((await db.query("select count(*)::int n from public.execution_jobs where id=$1",[bobJob])).rows[0].n,1));
  });
  await check("Phase 5A drafts, contracts and baselines enforce ownership and immutability", async () => {
    const round2 = "20000000-0000-4000-8000-000000000002";
    const challenge2 = "47000000-0000-4000-8000-000000000001";
    const scenario = "49000000-0000-4000-8000-000000000001";
    const borrowerA = "4a000000-0000-4000-8000-000000000001";
    const borrowerB = "4a000000-0000-4000-8000-000000000002";
    await db.query("update public.rounds set status='open',starts_at=now(),ends_at=now()+interval '1 day' where id=$1",[round2]);
    await db.query("insert into public.challenges(id,round_id,slug,title,description,published_at) values($1,$2,'phase5a-test','Phase 5A TEST','TEST',now())",[challenge2,round2]);
    await db.query(`insert into public.competition_content_versions
      (id,content_key,content_type,version,state,public_payload,checksum,published_at)
      values($1,'phase5a-scenario','scenario',1,'published','{}',$2,now())`,[scenario,"a".repeat(64)]);
    await db.query(`insert into public.financial_scenarios
      (id,content_version_id,round_id,challenge_id,currency_unit,treasury_amount,amount_policy,
       allow_partial,reserve_requirement,ruleset_version)
      values($1,$1,$2,$3,'G',400,'integer',true,0,'test-v1')`,[scenario,round2,challenge2]);
    await db.query(`insert into public.financial_borrowers
      (id,scenario_id,borrower_key,display_name,requested_amount,sort_order)
      values($1,$3,'a','Borrower A',100,1),($2,$3,'b','Borrower B',300,2)`,[borrowerA,borrowerB,scenario]);
    await db.query(`insert into public.financial_decision_drafts
      (team_id,scenario_id,content_version_id,allocations,justification,revision)
      values($1,$3,$3,'{"a":"100","b":"200"}','Team A',2),
            ($2,$3,$3,'{"a":"0","b":"100"}','Team B',1)`,[teamA,teamB,scenario]);
    await asUser(alice, async () => {
      assert.deepEqual((await db.query("select team_id,revision from public.financial_decision_drafts")).rows,[{team_id:teamA,revision:2}]);
      assert.equal((await db.query("select count(*)::int n from public.financial_scenarios")).rows[0].n,1);
      await assert.rejects(db.query("update public.financial_decision_drafts set revision=99"),/permission denied/);
    });
    const contract = (await db.query(`insert into public.loan_contracts
      (team_id,scenario_id,content_version_id,draft_revision,idempotency_key,currency_unit,
       treasury_amount,total_allocated,remaining_treasury,treasury_utilization,justification,evidence_references)
      values($1,$2,$2,2,$3,'G',400,300,100,.75,'Team A','[]') returning id`,
      [teamA,scenario,"4b000000-0000-4000-8000-000000000001"])).rows[0].id;
    await db.query(`insert into public.loan_contract_lines
      (contract_id,borrower_id,scenario_id,requested_amount,approved_amount,shortfall)
      values($1,$2,$4,100,100,0),($1,$3,$4,300,200,100)`,[contract,borrowerA,borrowerB,scenario]);
    const baseline = (await db.query(`insert into public.round3_financial_baselines
      (team_id,source_contract_id,scenario_id,content_version_id,ruleset_version,
       treasury_amount,total_allocated,remaining_treasury,exposures)
      values($1,$2,$3,$3,'test-v1',400,300,100,$4) returning id`,
      [teamA,contract,scenario,JSON.stringify({[borrowerA]:"100",[borrowerB]:"200"})])).rows[0].id;
    await db.query("insert into public.audit_logs(action,resource_type,resource_id,metadata) values('round2_contract_finalized','loan_contract',$1,'{}')",[contract]);
    await asUser(alice, async () => {
      assert.equal((await db.query("select count(*)::int n from public.loan_contracts")).rows[0].n,1);
      assert.equal((await db.query("select count(*)::int n from public.round3_financial_baselines where id=$1",[baseline])).rows[0].n,1);
    });
    await asUser(bob, async () => assert.equal((await db.query("select count(*)::int n from public.loan_contracts where id=$1",[contract])).rows[0].n,0));
    await assert.rejects(db.query("update public.loan_contracts set justification='changed' where id=$1",[contract]),/immutable/);
    await assert.rejects(db.query("delete from public.round3_financial_baselines where id=$1",[baseline]),/immutable/);
    await assert.rejects(db.query(`insert into public.loan_contracts
      (team_id,scenario_id,content_version_id,draft_revision,idempotency_key,currency_unit,
       treasury_amount,total_allocated,remaining_treasury,treasury_utilization,justification,evidence_references)
      values($1,$2,$2,2,$3,'G',400,300,100,.75,'duplicate','[]')`,
      [teamA,scenario,"4b000000-0000-4000-8000-000000000001"]),/unique constraint/);
  });
  await check("Phase 5A failed finalization transaction rolls back", async () => {
    const scenario = "49000000-0000-4000-8000-000000000001";
    const key = "4b000000-0000-4000-8000-000000000002";
    await db.exec("begin");
    try {
      const contract = (await db.query(`insert into public.loan_contracts
        (team_id,scenario_id,content_version_id,draft_revision,idempotency_key,currency_unit,
         treasury_amount,total_allocated,remaining_treasury,treasury_utilization,justification,evidence_references)
        values($1,$2,$2,1,$3,'G',400,100,300,.25,'Team B','[]') returning id`,[teamB,scenario,key])).rows[0].id;
      await db.query(`insert into public.loan_contract_lines
        (contract_id,borrower_id,scenario_id,requested_amount,approved_amount,shortfall)
        values($1,'ffffffff-ffff-4fff-8fff-ffffffffffff',$2,100,100,0)`,[contract,scenario]);
      assert.fail("foreign-key failure expected");
    } catch {
      await db.exec("rollback");
    }
    assert.equal((await db.query("select count(*)::int n from public.loan_contracts where team_id=$1",[teamB])).rows[0].n,0);
  });
  await check("Phase 5B investigation workspaces enforce team isolation and revision constraints", async () => {
    const scenario = "49000000-0000-4000-8000-000000000001";
    const toolVersion = "4c000000-0000-4000-8000-000000000001";
    const tool = "4d000000-0000-4000-8000-000000000001";
    const evidence = "4e000000-0000-4000-8000-000000000001";
    await db.query(`insert into public.competition_content_versions
      (id,content_key,content_type,version,state,public_payload,checksum,published_at)
      values($1,'phase5b-tools','treasury_toolset',1,'published','{}',$2,now())`,[toolVersion,"b".repeat(64)]);
    await db.query(`insert into public.treasury_tool_definitions
      (id,content_version_id,scenario_id,tool_key,title,interaction_type,description,icon_key,configuration)
      values($1,$2,$3,'veritaserum','TEST Tool','record_comparison','TEST','vial','{}')`,[tool,toolVersion,scenario]);
    await db.query(`insert into public.treasury_evidence_catalog
      (id,content_version_id,scenario_id,tool_id,evidence_key,evidence_type,title,provenance,verification_status)
      values($1,$2,$3,$4,'evidence-test','official_record','TEST Evidence','TEST','official')`,[evidence,toolVersion,scenario,tool]);
    const noteA = (await db.query(`insert into public.investigation_notes
      (team_id,scenario_id,content_version_id,tool_key,observation,evidence_references,author_user_id)
      values($1,$2,$3,'veritaserum','Team A note',$4,$5) returning id`,[teamA,scenario,toolVersion,JSON.stringify([evidence]),alice])).rows[0].id;
    await db.query(`insert into public.investigation_notes
      (team_id,scenario_id,content_version_id,tool_key,observation,author_user_id)
      values($1,$2,$3,'veritaserum','Team B note',$4)`,[teamB,scenario,toolVersion,bob]);
    await db.query(`insert into public.treasury_strategies
      (team_id,scenario_id,content_version_id,name,allocations)
      values($1,$2,$3,'Plan A','{"a":"50"}'),($4,$2,$3,'Plan B','{"a":"25"}')`,[teamA,scenario,toolVersion,teamB]);
    await asUser(alice, async () => {
      assert.deepEqual((await db.query("select observation from public.investigation_notes")).rows,[{observation:"Team A note"}]);
      assert.deepEqual((await db.query("select name from public.treasury_strategies")).rows,[{name:"Plan A"}]);
      await assert.rejects(db.query("update public.investigation_notes set observation='tamper' where id=$1",[noteA]),/permission denied/);
    });
  });
  console.log(`${passed} database checks passed. Embedded PostgreSQL only; remote Supabase is not verified.`);
} finally { await db.close(); }
