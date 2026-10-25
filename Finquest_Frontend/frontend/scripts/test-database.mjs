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
  console.log(`${passed} database checks passed. Embedded PostgreSQL only; remote Supabase is not verified.`);
} finally { await db.close(); }
