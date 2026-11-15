begin;

create table public.round3_borrowers (
  borrower_id text primary key,
  name text not null,
  business_name text not null,
  profile_description text not null,
  personality_type text not null,
  communication_style text not null,
  tone text not null,
  cooperation_level text not null,
  resistance_level text not null,
  disclosure_tendency text not null,
  outstanding_debt numeric(14,4) not null check (outstanding_debt > 0),
  available_immediate_cash numeric(14,4) not null check (available_immediate_cash >= 0),
  admitted_immediate_cash numeric(14,4) not null check (admitted_immediate_cash >= 0),
  extra_immediate_cash numeric(14,4) not null check (extra_immediate_cash >= 0),
  expected_inflow numeric(14,4) not null check (expected_inflow >= 0),
  inflow_days integer not null check (inflow_days >= 0),
  obligation_amount numeric(14,4) not null check (obligation_amount >= 0),
  obligation_days integer not null check (obligation_days >= 0),
  minimum_viable_settlement numeric(14,4) not null check (minimum_viable_settlement >= 0),
  recovery_benchmark numeric(14,4) not null check (recovery_benchmark > 0),
  realistic_capacity numeric(14,4) not null check (realistic_capacity > 0),
  opening_line text not null,
  inflow_answer text not null,
  sort_order integer not null unique check (sort_order >= 1),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (available_immediate_cash = admitted_immediate_cash + extra_immediate_cash),
  check (realistic_capacity = available_immediate_cash + expected_inflow - obligation_amount),
  check (recovery_benchmark <= available_immediate_cash),
  check (available_immediate_cash <= outstanding_debt),
  check (realistic_capacity <= outstanding_debt)
);

create table public.round3_borrower_assignments (
  team_id uuid not null references public.teams(id),
  borrower_id text not null references public.round3_borrowers(borrower_id),
  assigned_at timestamptz not null default now(),
  primary key (team_id, borrower_id)
);

create table public.round3_borrower_sessions (
  id uuid primary key,
  team_id uuid not null references public.teams(id),
  borrower_id text not null references public.round3_borrowers(borrower_id),
  status text not null check (status in ('unopened', 'in_conversation', 'offer_stage', 'negotiating', 'accepted', 'rejected')),
  scene_id text not null,
  trust integer not null check (trust between 0 and 100),
  resistance integer not null check (resistance between 0 and 100),
  disclosure integer not null check (disclosure between 0 and 100),
  settlement_willingness integer not null check (settlement_willingness between 0 and 100),
  questions_asked integer not null default 0 check (questions_asked between 0 and 3),
  investigation_closed boolean not null default false,
  negotiation_turns_used integer not null default 0 check (negotiation_turns_used between 0 and 2),
  narrative_ending text check (narrative_ending is null or narrative_ending in ('positive', 'neutral', 'negative')),
  greeting_sent_at timestamptz,
  offer_submitted_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (team_id, borrower_id),
  unique (id, team_id),
  check ((status = 'unopened') = (greeting_sent_at is null)),
  check ((status in ('accepted', 'rejected')) = (closed_at is not null)),
  check ((status in ('offer_stage', 'negotiating', 'accepted', 'rejected')) = investigation_closed)
);

create table public.round3_borrower_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  team_id uuid not null,
  seq integer not null check (seq > 0),
  sender text not null check (sender in ('bank', 'borrower', 'system')),
  kind text not null,
  body text not null,
  choice_id text,
  question_id text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (session_id, seq),
  foreign key (session_id, team_id) references public.round3_borrower_sessions(id, team_id)
);

create table public.round3_borrower_questions (
  session_id uuid not null,
  team_id uuid not null,
  question_id text not null,
  answer text not null,
  disclosed jsonb not null,
  asked_at timestamptz not null default now(),
  primary key (session_id, question_id),
  foreign key (session_id, team_id) references public.round3_borrower_sessions(id, team_id)
);

create table public.round3_borrower_offers (
  session_id uuid primary key,
  team_id uuid not null,
  total_repayment numeric(14,4) not null check (total_repayment > 0),
  immediate_payment numeric(14,4) not null check (immediate_payment >= 0),
  installment_amount numeric(14,4) not null check (installment_amount >= 0),
  installment_count integer not null check (installment_count between 0 and 12),
  first_payment_date date,
  decision text not null check (decision in ('accepted', 'rejected', 'countered')),
  created_at timestamptz not null default now(),
  foreign key (session_id, team_id) references public.round3_borrower_sessions(id, team_id),
  check (immediate_payment <= total_repayment),
  check ((installment_count = 0) = (first_payment_date is null))
);

create table public.round3_borrower_counteroffers (
  session_id uuid primary key,
  team_id uuid not null,
  total_repayment numeric(14,4) not null check (total_repayment > 0),
  immediate_payment numeric(14,4) not null check (immediate_payment >= 0),
  installment_amount numeric(14,4) not null check (installment_amount >= 0),
  installment_count integer not null check (installment_count between 0 and 12),
  first_payment_date date not null,
  message text not null,
  created_at timestamptz not null default now(),
  foreign key (session_id, team_id) references public.round3_borrower_sessions(id, team_id)
);

create table public.round3_borrower_negotiation_turns (
  session_id uuid not null,
  team_id uuid not null,
  turn_number integer not null check (turn_number in (1, 2)),
  choice_id text not null,
  choice_text text not null,
  borrower_reply text not null,
  outcome text not null check (outcome in ('accepted', 'rejected', 'continue')),
  created_at timestamptz not null default now(),
  primary key (session_id, turn_number),
  unique (session_id, choice_id),
  foreign key (session_id, team_id) references public.round3_borrower_sessions(id, team_id)
);

create table public.round3_borrower_agreements (
  session_id uuid primary key,
  team_id uuid not null,
  borrower_id text not null,
  source text not null check (source in ('formal_offer', 'counteroffer', 'compromise')),
  total_repayment numeric(14,4) not null check (total_repayment > 0),
  immediate_payment numeric(14,4) not null check (immediate_payment >= 0),
  narrative_ending text not null check (narrative_ending in ('positive', 'neutral', 'negative')),
  created_at timestamptz not null default now(),
  foreign key (session_id, team_id) references public.round3_borrower_sessions(id, team_id)
);

create table public.round3_borrower_scheduled_payments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  team_id uuid not null,
  sequence_no integer not null check (sequence_no >= 1),
  amount numeric(14,4) not null check (amount > 0),
  due_date date not null,
  unique (session_id, sequence_no),
  foreign key (session_id, team_id) references public.round3_borrower_sessions(id, team_id)
);

create table public.round3_borrower_scores (
  session_id uuid primary key,
  team_id uuid not null,
  borrower_id text not null,
  financial_recovery numeric(8,4) not null check (financial_recovery between 0 and 100),
  deal_quality numeric(8,4) not null check (deal_quality between 0 and 100),
  negotiation_effectiveness numeric(8,4) not null check (negotiation_effectiveness between 0 and 100),
  final_score numeric(8,4) not null check (final_score between 0 and 100),
  collected_cash numeric(14,4) not null check (collected_cash >= 0),
  committed_recovery numeric(14,4) not null check (committed_recovery >= 0),
  breakdown jsonb not null,
  created_at timestamptz not null default now(),
  foreign key (session_id, team_id) references public.round3_borrower_sessions(id, team_id)
);

create table public.round3_borrower_decisions (
  session_id uuid not null references public.round3_borrower_sessions(id),
  action_key text not null,
  created_at timestamptz not null default now(),
  primary key (session_id, action_key)
);

create table public.round3_team_loan_overrides (
  team_id uuid not null references public.teams(id),
  borrower_id text not null references public.round3_borrowers(borrower_id),
  outstanding_balance numeric(14,4) not null check (outstanding_balance > 0),
  original_disbursed_amount numeric(14,4) check (original_disbursed_amount is null or original_disbursed_amount >= 0),
  source text not null default 'round2_import',
  updated_at timestamptz not null default now(),
  primary key (team_id, borrower_id)
);

create index round3_borrower_sessions_team_idx on public.round3_borrower_sessions(team_id, status);
create index round3_borrower_messages_session_idx on public.round3_borrower_messages(session_id, seq);
create index round3_borrower_questions_team_idx on public.round3_borrower_questions(team_id);
create index round3_borrower_scores_team_idx on public.round3_borrower_scores(team_id);

create function private.reject_borrower_reopen() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status in ('accepted', 'rejected') and (
    new.status is distinct from old.status
    or new.scene_id is distinct from old.scene_id
    or new.trust is distinct from old.trust
    or new.resistance is distinct from old.resistance
    or new.disclosure is distinct from old.disclosure
    or new.settlement_willingness is distinct from old.settlement_willingness
  ) then
    raise exception 'A closed borrower negotiation cannot be reopened';
  end if;
  return new;
end $$;

create trigger round3_borrower_session_no_reopen
  before update on public.round3_borrower_sessions
  for each row execute function private.reject_borrower_reopen();

create trigger round3_borrower_offer_immutable
  before update or delete on public.round3_borrower_offers
  for each row execute function private.reject_round3_immutable_change();

create trigger round3_borrower_decision_immutable
  before update or delete on public.round3_borrower_decisions
  for each row execute function private.reject_round3_immutable_change();

alter table public.round3_borrowers enable row level security;
alter table public.round3_borrower_assignments enable row level security;
alter table public.round3_borrower_sessions enable row level security;
alter table public.round3_borrower_messages enable row level security;
alter table public.round3_borrower_questions enable row level security;
alter table public.round3_borrower_offers enable row level security;
alter table public.round3_borrower_counteroffers enable row level security;
alter table public.round3_borrower_negotiation_turns enable row level security;
alter table public.round3_borrower_agreements enable row level security;
alter table public.round3_borrower_scheduled_payments enable row level security;
alter table public.round3_borrower_scores enable row level security;
alter table public.round3_borrower_decisions enable row level security;
alter table public.round3_team_loan_overrides enable row level security;

revoke all on public.round3_borrowers, public.round3_borrower_assignments,
  public.round3_borrower_sessions, public.round3_borrower_messages,
  public.round3_borrower_questions, public.round3_borrower_offers,
  public.round3_borrower_counteroffers, public.round3_borrower_negotiation_turns,
  public.round3_borrower_agreements, public.round3_borrower_scheduled_payments,
  public.round3_borrower_scores, public.round3_borrower_decisions,
  public.round3_team_loan_overrides
  from public, anon, authenticated;

grant all on public.round3_borrowers, public.round3_borrower_assignments,
  public.round3_borrower_sessions, public.round3_borrower_messages,
  public.round3_borrower_questions, public.round3_borrower_offers,
  public.round3_borrower_counteroffers, public.round3_borrower_negotiation_turns,
  public.round3_borrower_agreements, public.round3_borrower_scheduled_payments,
  public.round3_borrower_scores, public.round3_borrower_decisions,
  public.round3_team_loan_overrides
  to service_role;

create policy borrower_assignment_team_read on public.round3_borrower_assignments
  for select to authenticated using ((select private.belongs_to_team(team_id)) or (select private.is_staff()));
create policy borrower_session_team_read on public.round3_borrower_sessions
  for select to authenticated using ((select private.belongs_to_team(team_id)) or (select private.is_staff()));
create policy borrower_message_team_read on public.round3_borrower_messages
  for select to authenticated using ((select private.belongs_to_team(team_id)) or (select private.is_staff()));
create policy borrower_question_team_read on public.round3_borrower_questions
  for select to authenticated using ((select private.belongs_to_team(team_id)) or (select private.is_staff()));
create policy borrower_offer_team_read on public.round3_borrower_offers
  for select to authenticated using ((select private.belongs_to_team(team_id)) or (select private.is_staff()));
create policy borrower_counteroffer_team_read on public.round3_borrower_counteroffers
  for select to authenticated using ((select private.belongs_to_team(team_id)) or (select private.is_staff()));
create policy borrower_turn_team_read on public.round3_borrower_negotiation_turns
  for select to authenticated using ((select private.belongs_to_team(team_id)) or (select private.is_staff()));
create policy borrower_agreement_team_read on public.round3_borrower_agreements
  for select to authenticated using ((select private.belongs_to_team(team_id)) or (select private.is_staff()));
create policy borrower_payment_team_read on public.round3_borrower_scheduled_payments
  for select to authenticated using ((select private.belongs_to_team(team_id)) or (select private.is_staff()));
create policy borrower_score_team_read on public.round3_borrower_scores
  for select to authenticated using ((select private.belongs_to_team(team_id)) or (select private.is_staff()));

commit;
